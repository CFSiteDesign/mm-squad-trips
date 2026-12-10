import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { Departure, Trip } from "@/types/trip";
import { Booking } from "./Booking";

// Nothing here should reach the network: typing details never calls the API.
vi.mock("@/lib/api", () => ({
  createCheckoutSession: vi.fn(), validateDiscount: vi.fn(async () => ({ valid: false })), fetchTrip: vi.fn(),
}));

const thu = (date: string): Departure => ({
  id: `dep-${date}`, departureId: `IND07-${date}`, date, spotsRemaining: 20, bookable: true, price: 450, strikethrough: null,
} as Departure);

const trip = {
  slug: "indonesia-7", name: "Indonesia Essentials", days: 7, defaultPrice: 450, startWeekday: 4,
  departures: [thu("2026-12-17"), thu("2026-12-24"), thu("2026-12-31")],
} as unknown as Trip;

describe("Booking section", () => {
  // 10 Dec 2026: on a date picked from the list (not the promoted next
  // departure) the form was rebuilt on every keystroke, so each box lost focus
  // after one character.
  it("keeps the same phone box while typing on a date picked from the list", () => {
    render(<Booking trip={trip} />);
    fireEvent.click(screen.getAllByRole("button", { name: /BOOK NOW/ })[0]);

    const box = () => document.querySelector('input[autocomplete="tel"]') as HTMLInputElement;
    const phone = box();
    phone.focus();
    for (const ch of "+61412") fireEvent.change(box(), { target: { value: box().value + ch } });

    const after = box();
    expect(after).toBe(phone);
    expect(after.value).toBe("+61412");
    expect(document.activeElement).toBe(phone);
  });
});
