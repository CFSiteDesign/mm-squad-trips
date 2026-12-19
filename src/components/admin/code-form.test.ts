import { describe, expect, it } from "vitest";
import { EMPTY_CODE, codeFormFrom, codeValues } from "./code-form";

describe("codeValues", () => {
  it("saves a new $ off code for every trip and month", () => {
    const { values, problem } = codeValues({ ...EMPTY_CODE, code: "summer50", amount: "50", stackable: true }, true);
    expect(problem).toBeUndefined();
    expect(values).toMatchObject({ code: "SUMMER50", is_creator: false, discount_type: "fixed", discount_amount: 50, stackable: true, active: true, applicable_to: ["All"], applicable_months: [], usage_limit: null, expiry_date: null });
  });

  it("saves a creator code as $0 off with commission, never stackable", () => {
    const { values } = codeValues({ ...EMPTY_CODE, code: "JESS", kind: "creator", creatorName: " Jess ", c7: "25", c12: "50", stackable: true }, true);
    expect(values).toMatchObject({ is_creator: true, discount_type: "fixed", discount_amount: 0, stackable: false, creator_name: "Jess", commission_7day: 25, commission_12day: 50 });
  });

  it("leaves an old code's trips and months alone when editing", () => {
    const f = codeFormFrom({ code: "OLD", discount_type: "percent", discount_amount: 10, active: true, applicable_to: ["Vietnam"], applicable_months: [9] });
    expect(f.kind).toBe("percent");
    const { values } = codeValues(f, false);
    expect(values).not.toHaveProperty("applicable_to");
    expect(values).not.toHaveProperty("applicable_months");
  });

  it("says what's wrong", () => {
    expect(codeValues({ ...EMPTY_CODE, code: "A" }, true).problem).toMatch(/2 to 40/);
    expect(codeValues({ ...EMPTY_CODE, code: "NOAMT" }, true).problem).toMatch(/how much/);
    expect(codeValues({ ...EMPTY_CODE, code: "PCT", kind: "percent", amount: "120" }, true).problem).toMatch(/100%/);
    expect(codeValues({ ...EMPTY_CODE, code: "CRE", kind: "creator" }, true).problem).toMatch(/creator's name/);
    expect(codeValues({ ...EMPTY_CODE, code: "LIM", amount: "5", usageLimit: "1.5" }, true).problem).toMatch(/whole number/);
  });
});
