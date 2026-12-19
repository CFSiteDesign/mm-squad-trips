import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { squadJourneyEmails, squadRewardMoney, SQUAD_TIER_FREE, SQUAD_TIER_HALF } from "./journey-emails";
import { SQUAD_SAMPLE, squadSteps } from "./GuestJourneys";

describe("Guest journeys, Route 3 (squad leader)", () => {
  it("uses the same reward thresholds as the backend", () => {
    const src = readFileSync(resolve(__dirname, "../../../supabase/functions/_shared/squad-reward.ts"), "utf8");
    expect(src).toContain(`export const TIER_HALF = ${SQUAD_TIER_HALF};`);
    expect(src).toContain(`export const TIER_FREE = ${SQUAD_TIER_FREE};`);
  });

  it("splits the sample reward the way squad-reward.ts does: balance first, then a refund", () => {
    const r = squadRewardMoney(SQUAD_SAMPLE);
    expect(r.step).toBe(425);
    expect(r.halfCut).toBe(425);
    expect(r.afterHalf).toBe(326);
    expect(r.freeCut).toBe(326);
    expect(r.afterFree).toBe(0);
    expect(r.freeRefund).toBe(99);
  });

  it("renders every squad email from the real templates", async () => {
    const s = SQUAD_SAMPLE;
    const mails = await Promise.all([
      squadJourneyEmails.created(s),
      squadJourneyEmails.passwordSet(s),
      squadJourneyEmails.memberJoined(s, 1, "Alex Morgan"),
      squadJourneyEmails.milestone(s, "half"),
      squadJourneyEmails.milestone(s, "free"),
      squadJourneyEmails.reward(s, "half-balance"),
      squadJourneyEmails.reward(s, "free-balance-refund-pending"),
      squadJourneyEmails.reward(s, "free-refund-sent"),
      squadJourneyEmails.ops(s, "half-applied"),
      squadJourneyEmails.ops(s, "free-approval"),
      squadJourneyEmails.ops(s, "free-refunded"),
      squadJourneyEmails.ops(s, "waiting"),
    ]);
    expect(mails.map((m) => m.subject)).toEqual([
      "Your squad is live 🎉",
      "Password locked in 🔒",
      "Squad just grew: 1/6",
      "50% off unlocked 🎉",
      "Free trip unlocked 🎉",
      "Your squad reward: 50% off is on your booking",
      "Your squad reward: your trip is on us",
      "Your squad reward refund is on its way",
      "Squad reward: Jess Rivera, 50% off",
      "Squad reward: Jess Rivera, a free trip (approve refund)",
      "Squad reward: Jess Rivera, a free trip",
      "Squad reward: Jess Rivera, 50% off",
    ]);
    expect(mails[2].html).toContain("2 to go until 50% off your trip");
    expect(mails[5].html).toContain("$425.00");
    expect(mails[5].html).toContain("$326.00");
    expect(mails[6].html).toContain("$99.00");
    expect(mails[9].html).toContain("approve it in Admin &gt; Squad leaders");
  });

  it("has every step's previews build without errors", async () => {
    const renders = squadSteps().flatMap((st) => st.messages).filter((m) => m.render);
    expect(renders.length).toBeGreaterThanOrEqual(10);
    for (const m of renders) {
      const out = await m.render!();
      expect(out.subject.length).toBeGreaterThan(0);
      expect(out.html).toContain("<");
    }
  });
});
