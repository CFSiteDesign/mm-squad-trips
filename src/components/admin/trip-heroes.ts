// The header photo each trip page opens with, for the admin Trips grid (admin brief, 19 Dec 2026).
// Same files getTripContent (src/data/trip-content.ts) and the Koh Rong package page use: change both together.
import indoHero from "@/assets/preview-indo-hero.jpg";
import indo7Hero from "@/assets/preview-indo7-hero.jpg";
import vnPreviewHero from "@/assets/preview-vn-hero.jpg";
import vnHero from "@/assets/vn-hero.jpg";
import khPreviewHero from "@/assets/preview-kh-hero.jpg";
import thHero from "@/assets/preview-th-hero.jpg";
import laHero from "@/assets/preview-la-hero.jpg";
import heroBoatParty from "@/assets/koh-rong-package/hero-boat-party.jpg";

export const TRIP_HEROES: Record<string, string> = {
  indonesia: indoHero,
  "indonesia-7": indo7Hero,
  vietnam: vnPreviewHero,
  "vietnam-7": vnHero,
  cambodia: khPreviewHero,
  thailand: thHero,
  laos: laHero,
  "cambodia-post-festival": heroBoatParty,
};
