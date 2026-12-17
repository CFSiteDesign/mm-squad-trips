import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Departure, Trip } from "@/types/trip";
import KohRongPackage from "./KohRongPackage";

// Koh Rong Ultimate Party Package (brief 27 Nov 2026): weekly, every Wednesday.
const wed = (date: string, extra: Partial<Departure> = {}): Departure => ({
  id: `dep-${date}`, departureId: `KRP-${date}`, date, spotsRemaining: 50, bookable: true, price: 220, strikethrough: null, ...extra,
});
const trip = {
  slug: "cambodia-post-festival",
  name: "Koh Rong Ultimate Party Package",
  days: 5,
  defaultPrice: 220,
  departures: [wed("2027-01-06"), wed("2026-12-09"), wed("2026-12-02"), wed("2026-12-16", { isPrivate: true }), wed("2026-12-23", { bookable: false })],
} as unknown as Trip;

vi.mock("@/lib/api", () => ({ fetchTrip: vi.fn(async () => trip) }));
vi.mock("@/lib/use-checkout", () => ({ useCheckout: () => ({}) }));
vi.mock("@/components/allin/CheckoutPanel", () => ({
  CheckoutPanel: ({ departure }: { departure: Departure }) => <div data-testid="checkout">{departure.date}</div>,
}));

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/koh-rong-party-package"]}>
        <KohRongPackage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Koh Rong Ultimate Party Package page", () => {
  it("offers every public bookable Wednesday, soonest first, and books the one picked", async () => {
    renderPage();
    expect(await screen.findByText("PICK YOUR WEDNESDAY CHECK-IN")).toBeTruthy();
    const chips = screen.getAllByRole("button", { pressed: false }).concat(screen.getAllByRole("button", { pressed: true }))
      .map((b) => b.textContent ?? "")
      .filter((t) => /^(MON|TUE|WED|THU|FRI|SAT|SUN) /.test(t))
      .sort();
    expect(chips).toEqual(["WED 2 DEC", "WED 6 JAN", "WED 9 DEC"].sort());
    // Private and closed weeks aren't offered.
    expect(screen.queryByText("WED 16 DEC")).toBeNull();
    expect(screen.queryByText("WED 23 DEC")).toBeNull();

    // The soonest week is picked to start with.
    expect(screen.getByTestId("checkout").textContent).toBe("2026-12-02");
    expect(screen.getByRole("button", { name: "WED 2 DEC" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "WED 6 JAN" }));
    expect(screen.getByTestId("checkout").textContent).toBe("2027-01-06");
    expect(screen.getByRole("button", { name: "WED 6 JAN" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("has the new name and no festival or December dates in the day plan", async () => {
    renderPage();
    await screen.findByText("PICK YOUR WEDNESDAY CHECK-IN");
    const hero = screen.getByRole("heading", { level: 1 });
    expect(hero.textContent).toBe("KOH RONGULTIMATE PARTYPACKAGE");
    const plan = screen.getByText("DAY BY DAY").parentElement as HTMLElement;
    expect(within(plan).getByText("WELCOME TO KOH RONG!")).toBeTruthy();
    expect(plan.textContent).not.toMatch(/festival|Dec\b|December/i);
    expect(document.body.textContent).not.toMatch(/post-festival|Transfer from Koh Sdach/i);
  });

  // Brief 17 Dec 2026: the 30 Dec departure has New Year's Eve on day 2, so picking it pops up a heads-up.
  it("pops up the New Year's Eve heads-up when 30 Dec is picked, and not for other dates", async () => {
    trip.departures.push(wed("2026-12-30"));
    try {
      renderPage();
      await screen.findByText("PICK YOUR WEDNESDAY CHECK-IN");
      expect(screen.queryByRole("dialog")).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "WED 6 JAN" }));
      expect(screen.queryByRole("dialog")).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "WED 30 DEC" }));
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByText("HEADS UP!")).toBeTruthy();
      expect(dialog.textContent).toContain("New Year's Eve will be Koh Rong Boat Party with the after party at Mad Monkey instead of Soundgarden, and your beach day will be Day 3. It's gonna be epic!");
      // The same words stay on the booking for that date after closing it.
      fireEvent.click(within(dialog).getByRole("button", { name: /GOT IT/ }));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.getByTestId("checkout").textContent).toBe("2026-12-30");
      expect(document.body.textContent).toContain("your beach day will be Day 3");

      fireEvent.click(screen.getByRole("button", { name: "WED 6 JAN" }));
      expect(document.body.textContent).not.toContain("your beach day will be Day 3");
    } finally {
      trip.departures.pop();
    }
  });
});
