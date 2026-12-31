import { describe, expect, it } from "vitest";
import { getLocalPrice } from "./pricingCalendar";
import { TRIPS } from "./trips";

describe("Kyle’s Cambodia Ultimate $90 increase", () => {
  it("raises the standard advertised price from $650 to $740", () => {
    expect(TRIPS.find((trip) => trip.slug === "cambodia")?.price).toBe(740);
  });

  it.each([
    ["2026-06", 740],
    ["2026-07", 790],
    ["2026-08", 790],
    ["2026-09", 740],
    ["2026-10", 690],
    ["2026-11", 690],
    ["2026-12", 790],
  ])("adds $90 to the existing %s seasonal price", (month, price) => {
    expect(getLocalPrice("cambodia", `${month}-15`)?.price).toBe(price);
  });

  it("leaves January without a local override so the server’s standard price applies", () => {
    expect(getLocalPrice("cambodia", "2027-01-07")).toBeNull();
  });
});