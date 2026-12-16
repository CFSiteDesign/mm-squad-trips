import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { hostelInbox, teamRecipientsForStops, type HubProperty } from "./team-recipients.ts";

const p = (country: string, location: string, gm_email: string | null, is_active = true): HubProperty => ({ country, location, gm_email, is_active });
const HUB: HubProperty[] = [
  p("Cambodia", "Koh Rong", "Rafe@madmonkeyhostels.com, senghakk@madmonkeyhostels.com"),
  p("Cambodia", "Kampot", "johan@madmonkeyhostels.com"),
  p("Indonesia", "Kuta Lombok", "kylewalters@madmonkeyhostels.com"),
  p("Indonesia", "Gili Trawangan", "dominic@madmonkeyhostels.com"),
  p("Indonesia", "Uluwatu", "josh@madmonkeyhostels.com"),
  p("Vietnam", "Ha Giang", null),
  p("Vietnam", "Hanoi", "hue@madmonkeyhostels.com"),
  p("Thailand", "Pai", "doonyathat@madmonkeyhostels.com"),
  p("Thailand", "Phuket", "kurt@madmonkeyhostels.com", false),
];

Deno.test("the hostel inbox is the hostel name with letters and digits only", () => {
  assertEquals(hostelInbox("Siem Reap"), "siemreap@madmonkeyhostels.com");
});

Deno.test("a trip's team is the GMs and inboxes of the hostels it stays at, not the whole country", () => {
  assertEquals(teamRecipientsForStops(["Koh Rong"], "Cambodia", HUB).sort(), [
    "kohrong@madmonkeyhostels.com",
    "rafe@madmonkeyhostels.com",
    "senghakk@madmonkeyhostels.com",
  ]);
});

Deno.test("stop names written differently still find their hostel", () => {
  assertEquals(teamRecipientsForStops(["Bali (Canggu)", "Gili Trawangan", "Lombok (Kuta)"], "Indonesia", HUB).sort(), [
    "dominic@madmonkeyhostels.com",
    "gilitrawangan@madmonkeyhostels.com",
    "kutalombok@madmonkeyhostels.com",
    "kylewalters@madmonkeyhostels.com",
  ]);
});

Deno.test("a hostel with no GM listed still gets its inbox", () => {
  assertEquals(teamRecipientsForStops(["Hanoi", "Ha Giang Loop", "Halong Bay"], "Vietnam", HUB).sort(), [
    "hagiang@madmonkeyhostels.com",
    "hanoi@madmonkeyhostels.com",
    "hue@madmonkeyhostels.com",
  ]);
});

Deno.test("no matching hostel gives an empty list, so the caller falls back", () => {
  assertEquals(teamRecipientsForStops(["Nong Khiaw"], "Laos", HUB), []);
  assertEquals(teamRecipientsForStops(["Phuket"], "Thailand", HUB), []);
  assertEquals(teamRecipientsForStops(["Pai"], "Cambodia", HUB), []);
});
