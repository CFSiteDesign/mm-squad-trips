import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ITINERARY_NOTE } from "./itinerary-note";

describe("itinerary note", () => {
  it("is word for word the same in the confirmation email", () => {
    const email = readFileSync("supabase/functions/_shared/email.ts", "utf8");
    expect(email).toContain(`export const ITINERARY_NOTE =\n  "${ITINERARY_NOTE}";`);
  });
});
