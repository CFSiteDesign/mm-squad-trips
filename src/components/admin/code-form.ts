// The short "new code" form in Admin > Discounts + Creators (admin brief, 19 Dec 2026).
// The trip and month JSON fields are gone: every code in use is "All" trips and none limits months,
// so new codes are saved that way and editing an old code never touches them.

type Row = Record<string, unknown>;
export type CodeKind = "creator" | "fixed" | "percent";
export type CodeForm = {
  code: string; kind: CodeKind; amount: string; creatorName: string; c7: string; c12: string;
  stackable: boolean; usageLimit: string; expiry: string; active: boolean;
};
export const EMPTY_CODE: CodeForm = { code: "", kind: "fixed", amount: "", creatorName: "", c7: "25", c12: "50", stackable: false, usageLimit: "", expiry: "", active: true };

export function codeFormFrom(r: Row): CodeForm {
  return {
    code: String(r.code ?? ""),
    kind: r.is_creator ? "creator" : r.discount_type === "percent" ? "percent" : "fixed",
    amount: r.discount_amount == null ? "" : String(r.discount_amount),
    creatorName: String(r.creator_name ?? ""),
    c7: r.commission_7day == null ? "" : String(r.commission_7day),
    c12: r.commission_12day == null ? "" : String(r.commission_12day),
    stackable: r.stackable === true,
    usageLimit: r.usage_limit == null ? "" : String(r.usage_limit),
    expiry: r.expiry_date ? String(r.expiry_date).slice(0, 10) : "",
    active: r.active !== false,
  };
}

/** What gets saved. Null fields clear; new codes work on every trip and every month. */
export function codeValues(f: CodeForm, isNew: boolean): { values?: Record<string, unknown>; problem?: string } {
  const code = f.code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,40}$/.test(code)) return { problem: "Codes are 2 to 40 letters, numbers, - or _" };
  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  const values: Record<string, unknown> = {
    code,
    active: f.active,
    usage_limit: num(f.usageLimit),
    expiry_date: f.expiry || null,
  };
  if (values.usage_limit !== null && !(Number.isInteger(values.usage_limit) && Number(values.usage_limit) > 0)) return { problem: "Usage limit must be a whole number above 0, or empty" };
  if (f.kind === "creator") {
    if (!f.creatorName.trim()) return { problem: "Add the creator's name" };
    const c7 = num(f.c7), c12 = num(f.c12);
    if ((c7 !== null && !(c7 >= 0)) || (c12 !== null && !(c12 >= 0))) return { problem: "Commission must be $0 or more" };
    Object.assign(values, { is_creator: true, discount_type: "fixed", discount_amount: 0, stackable: false, creator_name: f.creatorName.trim(), commission_7day: c7, commission_12day: c12 });
  } else {
    const amount = num(f.amount);
    if (amount === null || !(amount > 0)) return { problem: "Add how much the code takes off" };
    if (f.kind === "percent" && amount > 100) return { problem: "A percent code can't take off more than 100%" };
    Object.assign(values, { is_creator: false, discount_type: f.kind, discount_amount: amount, stackable: f.stackable });
  }
  if (isNew) Object.assign(values, { applicable_to: ["All"], applicable_months: [] });
  return { values };
}

