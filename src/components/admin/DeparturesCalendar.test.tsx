import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { departureIsOpen, guestsByDeparture, monthGrid } from "./DeparturesCalendar";

const update = vi.fn(async () => ({}));
const remove = vi.fn(async () => ({ ok: true }));
const toastError = vi.fn();
const toastSuccess = vi.fn();

const trips = [
  { id: "t-vie", code: "VIE7", name: "Vietnam Essentials", slug: "vietnam-7", default_price: 360 },
  { id: "t-lao", code: "LAO", name: "Laos Ultimate", slug: "laos", default_price: 460 },
];
const departures = [
  { id: "d1", trip_id: "t-vie", departure_code: "VIE7-2026-12-21", departure_date: "2026-12-21", total_spots: 20, bookable: true, visibility: "public", price: null },
  { id: "d2", trip_id: "t-lao", departure_code: "LAO-2026-12-21", departure_date: "2026-12-21", total_spots: 20, bookable: false, visibility: "public", price: 399 },
];
const bookings = [
  { id: "b1", departure_id: "d1", status: "Confirmed" },
  { id: "b2", departure_id: "d1", status: "Confirmed" },
  { id: "b3", departure_id: "d1", status: "Cancelled" },
];

vi.mock("sonner", () => ({ toast: { error: (...a: unknown[]) => toastError(...a), success: (...a: unknown[]) => toastSuccess(...a) } }));
vi.mock("@/lib/admin", () => ({
  adminApi: {
    list: vi.fn(async (table: string) => (table === "departures" ? departures : table === "trips" ? trips : bookings)),
    update: (...a: unknown[]) => update(...(a as [])),
    remove: (...a: unknown[]) => remove(...(a as [])),
  },
}));

import { DeparturesCalendar } from "./DeparturesCalendar";

describe("departures calendar helpers", () => {
  it("lays a month out Monday first in whole weeks", () => {
    const dec = monthGrid(2026, 11); // December 2026 starts on a Tuesday
    expect(dec[0]).toBe("2026-11-30");
    expect(dec.length % 7).toBe(0);
    expect(dec).toContain("2026-12-31");
    expect(dec[dec.length - 1]).toBe("2027-01-03");
  });

  it("counts every booked spot and skips cancelled ones", () => {
    expect(guestsByDeparture(bookings)).toEqual({ d1: 2 });
  });

  it("only calls a public, bookable, live departure open", () => {
    expect(departureIsOpen({ bookable: true, visibility: "public" })).toBe(true);
    expect(departureIsOpen({ bookable: false, visibility: "public" })).toBe(false);
    expect(departureIsOpen({ bookable: true, visibility: "private" })).toBe(false);
    expect(departureIsOpen({ bookable: true, status: "cancelled" })).toBe(false);
  });
});

describe("DeparturesCalendar", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 19, 12));
  });
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.clearAllMocks();
  });

  it("shows departures as chips and changes one date's price", async () => {
    render(<DeparturesCalendar toolbar={<button>+ ADD RUN DATE</button>} />);
    expect(await screen.findByText("DECEMBER 2026")).toBeTruthy();
    expect(screen.getByText("+ ADD RUN DATE")).toBeTruthy();

    const chip = await screen.findByTitle(/Vietnam Essentials · Mon,? 21 Dec 2026 · 2 guests · Open/);
    fireEvent.click(chip);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("(month price)")).toBeTruthy();

    fireEvent.click(screen.getByText("CHANGE PRICE"));
    fireEvent.change(screen.getByLabelText("PRICE PER PERSON (USD)"), { target: { value: "325" } });
    fireEvent.click(screen.getByText("SAVE PRICE"));
    await waitFor(() => expect(update).toHaveBeenCalledWith("departures", "d1", { price: 325 }));
  });

  it("puts a date back on the month price", async () => {
    render(<DeparturesCalendar />);
    fireEvent.click(await screen.findByTitle(/Laos Ultimate · Mon,? 21 Dec 2026 · 0 guests · Not bookable/));
    expect(screen.getByText("(this date only)")).toBeTruthy();
    fireEvent.click(screen.getByText("CHANGE PRICE"));
    fireEvent.click(screen.getByText("USE THE MONTH PRICE"));
    await waitFor(() => expect(update).toHaveBeenCalledWith("departures", "d2", { price: null }));
  });

  it("warns before deleting a date with guests and shows the server's refusal", async () => {
    remove.mockRejectedValueOnce(new Error("This departure has 2 bookings, so it can't be deleted."));
    render(<DeparturesCalendar />);
    fireEvent.click(await screen.findByTitle(/Vietnam Essentials · Mon,? 21 Dec 2026/));
    fireEvent.click(screen.getByText("DELETE"));
    expect(screen.getByRole("alert").textContent).toContain("2 guests are booked");
    fireEvent.click(screen.getByText("DELETE"));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("This departure has 2 bookings, so it can't be deleted."));
    expect(remove).toHaveBeenCalledWith("departures", "d1");
  });

  it("saves only the fields that changed", async () => {
    render(<DeparturesCalendar />);
    fireEvent.click(await screen.findByTitle(/Laos Ultimate · Mon,? 21 Dec 2026/));
    fireEvent.click(screen.getByText("EDIT"));
    fireEvent.click(screen.getByLabelText(/Bookable/));
    fireEvent.click(screen.getByText("SAVE"));
    await waitFor(() => expect(update).toHaveBeenCalledWith("departures", "d2", { bookable: true }));
  });
});
