import { describe, expect, it } from "vitest";
import { bookingMoney, buildBookings, dayDiff, filterBookings, groupRows, niceDate, phaseFor, sectionBookings, whenLabel, type BookingFilters } from "./bookings-view";

const TODAY = "2026-12-19";
const trips = { t10: { name: "Laos Ultimate", code: "LAO", slug: "laos", days: 10 }, t7: { name: "Vietnam Essentials", code: "VIE7", slug: "vietnam-7", days: 7 } };
const deps = { onTrip: "2026-12-14", soon: "2026-12-24", month: "2027-01-10", later: "2027-03-01", done: "2026-11-01" };
const row = (id: string, extra: Record<string, unknown>) => ({ id, status: "Confirmed", booking_type: "Solo", trip_id: "t10", departure_id: "soon", created_at: "2026-12-01T00:00:00Z", ...extra });
const ALL: BookingFilters = { trip: "", from: "", to: "", status: "all", search: "" };

describe("phaseFor", () => {
  it("puts departures in the brief's groups", () => {
    expect(phaseFor("2026-12-14", 10, TODAY)).toBe("on"); // day 6 of 10
    expect(phaseFor("2026-12-19", 7, TODAY)).toBe("on"); // leaves today
    expect(phaseFor("2026-12-20", 7, TODAY)).toBe("7");
    expect(phaseFor("2026-12-26", 7, TODAY)).toBe("7"); // 7 days out
    expect(phaseFor("2026-12-27", 7, TODAY)).toBe("30");
    expect(phaseFor("2027-01-18", 7, TODAY)).toBe("30"); // 30 days out
    expect(phaseFor("2027-01-19", 7, TODAY)).toBe("later");
    expect(phaseFor("2026-12-10", 10, TODAY)).toBe("on"); // last day (day 10)
    expect(phaseFor("2026-12-09", 10, TODAY)).toBe("done");
    expect(phaseFor(null, 10, TODAY)).toBe("none");
  });
  it("labels how far away a departure is", () => {
    expect(whenLabel("2026-12-24", 7, TODAY)).toBe("in 5 days");
    expect(whenLabel("2026-12-20", 7, TODAY)).toBe("tomorrow");
    expect(whenLabel("2026-12-19", 7, TODAY)).toBe("leaves today");
    expect(whenLabel("2026-12-14", 10, TODAY)).toBe("day 6 of 10");
    expect(whenLabel("2026-11-01", 10, TODAY)).toBe("finished");
    expect(dayDiff("2026-12-31", "2027-01-01")).toBe(1);
    expect(niceDate("2026-12-20")).toMatch(/Sun,? 20 Dec 2026/);
  });
});

describe("bookings", () => {
  const rows = [
    row("m2", { booking_ref: "GRP-LAO-001", booking_type: "Group member", spot_number: 2, group_size: 3, final_price: 460, amount_paid: 99, original_price: 460 }),
    row("lead", { booking_ref: "GRP-LAO-001", booking_type: "Group lead", spot_number: 1, group_size: 3, final_price: 460, amount_paid: 99, original_price: 460, lead_email: "lead@example.com" }),
    row("m3", { booking_ref: "GRP-LAO-001", booking_type: "Group member", spot_number: 3, group_size: 3, final_price: 360, amount_paid: 360, original_price: 460, discount_amount: 100 }),
    row("solo1", { booking_ref: "SOL-LAO-001", departure_id: "onTrip" }),
    row("solo2", { booking_ref: "SOL-VIE7-001", trip_id: "t7", departure_id: "later", status: "Cancelled" }),
    row("solo3", { booking_ref: "SOL-VIE7-002", trip_id: "t7", departure_id: "month", created_at: "2026-12-02T00:00:00Z" }),
    row("solo4", { booking_ref: "SOL-LAO-002", departure_id: "done" }),
    row("solo5", { booking_ref: "SOL-LAO-003", departure_id: "missing" }),
  ];

  it("folds a group into one booking with the lead first", () => {
    const g = groupRows(rows).find((x) => x.key === "GRP-LAO-001")!;
    expect(g.lead.id).toBe("lead");
    expect(g.all.map((r) => r.id)).toEqual(["lead", "m2", "m3"]);
  });

  it("sections in brief order, soonest first, finished last", () => {
    const list = buildBookings(rows, trips, deps, TODAY);
    const sections = sectionBookings(filterBookings(list, ALL));
    expect(sections.map((s) => s.label)).toEqual(["On trip", "7 days to go", "30 days to go", "30+ days out", "No departure date", "Finished"]);
    expect(sections.find((s) => s.phase === "done")!.startOpen).toBe(false);
    expect(list.find((b) => b.key === "GRP-LAO-001")!.guests).toBe(3);
  });

  it("filters by status, trip, departure dates and search", () => {
    const list = buildBookings(rows, trips, deps, TODAY);
    const keys = (f: Partial<BookingFilters>) => filterBookings(list, { ...ALL, ...f }).map((b) => b.key).sort();
    expect(keys({ status: "Cancelled" })).toEqual(["SOL-VIE7-001"]);
    expect(keys({ status: "Confirmed" })).not.toContain("SOL-VIE7-001");
    expect(keys({ trip: "t7" })).toEqual(["SOL-VIE7-001", "SOL-VIE7-002"]);
    expect(keys({ from: "2026-12-20", to: "2027-01-31" })).toEqual(["GRP-LAO-001", "SOL-VIE7-002"]);
    expect(keys({ search: "lead@example" })).toEqual(["GRP-LAO-001"]);
    expect(keys({ search: "vietnam essentials" })).toEqual(["SOL-VIE7-001", "SOL-VIE7-002"]);
  });

  it("adds up the money across every spot", () => {
    const b = buildBookings(rows, trips, deps, TODAY).find((x) => x.key === "GRP-LAO-001")!;
    expect(bookingMoney(b)).toEqual({ price: 1280, original: 1380, paid: 558, discount: 100, due: 722 });
  });
});
