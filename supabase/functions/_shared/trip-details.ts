// Per-trip "final details" block injected into the 7-day reminder emails.
// WhatsApp links are placeholders — swap in real ones when provided.

type TripFinalDetails = {
  whatsappUrl: string;
  finalDetailsHtml: string;
};

function block(title: string, items: string[]): string {
  return `<div style="margin:18px 0;padding:16px;border:2px solid #0a0a0a;background:#ffffff">
<div style="font-size:13px;font-weight:900;text-transform:uppercase;letter-spacing:.12em;margin-bottom:10px">${title}</div>
<ul style="margin:0;padding:0 0 0 18px;font-size:14px;line-height:1.6">
${items.map((i) => `<li style="margin-bottom:6px">${i}</li>`).join("")}
</ul>
</div>`;
}

type PropertyChat = { property: string; url: string };

function chatsBlock(chats: PropertyChat[]): string {
  return `<div style="margin:18px 0;padding:16px;border:2px solid #0a0a0a;background:#f6fff4">
<div style="font-size:13px;font-weight:900;text-transform:uppercase;letter-spacing:.12em;margin-bottom:10px">Join your squad WhatsApp chats</div>
<div style="font-size:14px;line-height:1.6;margin-bottom:10px">One group chat per stop: join them all so you're plugged in before you land.</div>
<ul style="margin:0;padding:0 0 0 18px;font-size:14px;line-height:1.7">
${chats
  .map(
    (c) =>
      `<li style="margin-bottom:6px"><strong>${c.property}:</strong> <a href="${c.url}" style="color:#0a0a0a;word-break:break-all">${c.url}</a></li>`,
  )
  .join("")}
</ul>
</div>`;
}

const VIETNAM_CHATS: PropertyChat[] = [
  { property: "Hanoi", url: "https://chat.whatsapp.com/DpI7WUmVDizAfacDxXwzmw?mode=ac_t" },
  { property: "Hoi An", url: "https://chat.whatsapp.com/LR00FjfBvZw9PWpA8v2N5L?mode=ac_t" },
];

const INDONESIA_CHATS: PropertyChat[] = [
  { property: "Uluwatu", url: "https://chat.whatsapp.com/Ke4ZrqDQGnFEXMNNlkuJsT" },
  { property: "Kuta Lombok", url: "https://chat.whatsapp.com/FuOjWvIRMwBFFyoB0mKYDk" },
  // Nusa Lembongan + Gili Trawangan chats: pending verification
];

const CAMBODIA_CHATS: PropertyChat[] = [
  { property: "Phnom Penh", url: "https://chat.whatsapp.com/ISFzdY6OEfPEnfhG6N8Jsa" },
  { property: "Siem Reap", url: "https://chat.whatsapp.com/BYBQOX249Ok3kCmtQEbLo4" },
  { property: "Koh Rong", url: "https://chat.whatsapp.com/JeLfnmqOC5vEkU1JzOxerU" },
  { property: "Koh Sdach", url: "https://chat.whatsapp.com/KcCxhxFGWISBS8qL6ZQ3Gw" },
];

const KOH_RONG_CHAT: PropertyChat[] = CAMBODIA_CHATS.filter((c) => c.property === "Koh Rong");

const INDONESIA7_CHATS: PropertyChat[] = [
  { property: "Kuta Lombok", url: "https://chat.whatsapp.com/FuOjWvIRMwBFFyoB0mKYDk" },
  // Gili Trawangan chat: pending verification
];

const VIETNAM7_CHATS: PropertyChat[] = [
  { property: "Hanoi", url: "https://chat.whatsapp.com/DpI7WUmVDizAfacDxXwzmw?mode=ac_t" },
  // Ha Giang Loop chat: pending verification
];

// Bangkok / Chiang Mai / Pai chats: none verified yet, so the chats block is
// left out of the Thailand email until they are.
const THAILAND_CHATS: PropertyChat[] = [];

const TRIP_DETAILS: Record<string, TripFinalDetails> = {
  // Laos Ultimate, from the 15 Oct 2026 dev spec. No WhatsApp chats verified
  // yet, and only what the spec states: no packing or cash advice until ops
  // supply it.
  laos: {
    whatsappUrl: "",
    finalDetailsHtml:
      block("Final details: Laos Ultimate", [
        "<strong>Meeting point:</strong> Mad Monkey Luang Prabang on departure day (a Sunday). Free pre-trip night included: arrive the night before.",
        "<strong>Day 1:</strong> roam the Old Town, riverside cafés or the pool, then dinner at the night market.",
        "<strong>Nights 4 and 5:</strong> a mountain-top camp above Nong Khiaw, then a village homestay in car-free Muang Ngoi. Every other night is at Mad Monkey.",
        "<strong>Heading south:</strong> Day 7 is the high-speed train to Vang Vieng, about 55 minutes.",
        "<strong>Add-ons:</strong> a hot air balloon ride (+$110) and the ethical elephant experience at MandaLao (+$99). Ask us online or at the hostel for times and booking.",
        "<strong>Trip ends:</strong> Vang Vieng, with checkout on Day 10.",
      ]),
  },
  // Koh Rong Ultimate Party Package (briefs 9 + 27 Nov 2026): weekly from a
  // Wednesday, so weekdays rather than dates. Only what the brief and its
  // itinerary sheet state.
  "cambodia-post-festival": {
    whatsappUrl: KOH_RONG_CHAT[0].url,
    finalDetailsHtml:
      block("Final details: Koh Rong Ultimate Party Package", [
        "<strong>Wednesday:</strong> arrive on Koh Rong and join the Mad Monkey Meet Up for a welcome cocktail, then 2 hours of free-flow beer, spirits and cocktails and the hostel's social activities.",
        "<strong>Where you're staying:</strong> 5 nights at Mad Monkey Koh Rong, with breakfast every day and a free drink every night at the Meet Up.",
        "<strong>Friday:</strong> pre-party at Treehouse, the Koh Rong Boat Party with $10 of bar credit, then the after party at Soundgarden.",
        "<strong>Saturday:</strong> Nestival. Doors open at midday, with free-flow beer from 1-3pm.",
        "<strong>Check out:</strong> Monday.",
      ]) + chatsBlock(KOH_RONG_CHAT),
  },
  thailand: {
    // No verified Thailand chat yet; the old value was the Phnom Penh group.
    whatsappUrl: "",
    finalDetailsHtml:
      block("Final details: Thailand Ultimate", [
        "<strong>Meeting point:</strong> Mad Monkey Bangkok. Check-in from 2pm on departure day (a Tuesday).",
        "<strong>Day-1 kick-off:</strong> Beats + Bingo at 8pm at the hostel. Don't miss it, that's where you meet your crew.",
        "<strong>Heading north:</strong> Day 3 is the overnight bus to Chiang Mai (departs 5pm), then minivans to Pai and back. 762 bends on the Pai road, so pack motion sickness tablets if that's you.",
        "<strong>What to pack:</strong> swimwear for the water park and tubing, sandals + trainers, a light layer for the mountains at night, a dry bag, and a small day bag for the bus.",
        "<strong>Cash:</strong> bring ~$150 USD or equivalent THB for drinks, street food, tips and anything not in the plan. Pai has fewer ATMs.",
        "<strong>Airports:</strong> arrive into BKK or DMK (Bangkok). The trip ends in Chiang Mai, so depart from CNX or take the bus back to Bangkok.",
      ]) + (THAILAND_CHATS.length ? chatsBlock(THAILAND_CHATS) : ""),
  },
  vietnam: {
    whatsappUrl: VIETNAM_CHATS[0].url,
    finalDetailsHtml:
      block("Final details: Vietnam Ultimate", [
        "<strong>Meeting point:</strong> Mad Monkey Hanoi (Old Quarter). Free pre-trip night included: arrive the day before your departure date.",
        "<strong>Day 1:</strong> settle into Hanoi, then a welcome drink at the hostel to meet your crew, with optional free karaoke and a pub crawl.",
        "<strong>What to pack:</strong> light layers + warm jacket for Ha Giang (cold at altitude), swimwear for Lan Ha Bay, sturdy shoes, rain shell, reef-safe sunscreen.",
        "<strong>Cash:</strong> bring ~$150 USD or equivalent VND for tips, optional add-ons and street food.",
        "<strong>Weather right now:</strong> mixed, so check the forecast for Hanoi + Ha Giang the day before you fly.",
        "<strong>Nearest airport:</strong> arrive into HAN (Hanoi). Depart from DAD (Da Nang), and we can help with transfers.",
      ]) + chatsBlock(VIETNAM_CHATS),
  },
  indonesia: {
    whatsappUrl: INDONESIA_CHATS[0].url,
    finalDetailsHtml:
      block("Final details: Indonesia Ultimate", [
        "<strong>Meeting point:</strong> Mad Monkey Uluwatu. Free pre-trip night included: arrive the day before your departure date.",
        "<strong>Day 1:</strong> a Welcome Sunset session at Panorama Point with your crew, and a welcome drink to kick things off.",
        "<strong>What to pack:</strong> swimwear x3, reef-safe sunscreen, light layers, sandals + closed shoes for hikes, dry bag for boats.",
        "<strong>Cash:</strong> bring ~$200 USD or equivalent IDR for boats, scooters, tips and warungs.",
        "<strong>Weather right now:</strong> hot + humid; possible afternoon showers. Pack a light rain shell.",
        "<strong>Nearest airport:</strong> arrive into DPS (Bali Denpasar). Depart from LOP (Lombok), a 30-minute shuttle from Kuta Lombok.",
      ]) + chatsBlock(INDONESIA_CHATS),
  },
  cambodia: {
    whatsappUrl: CAMBODIA_CHATS[0].url,
    finalDetailsHtml:
      block("Final details: Cambodia Ultimate", [
        "<strong>Meeting point:</strong> Mad Monkey Phnom Penh. Free pre-trip night included: arrive the day before your departure date.",
        "<strong>Day 1:</strong> a Welcome Khmer Family Dinner with your crew, 6:30pm to 8pm.",
        "<strong>What to pack:</strong> light cotton clothes, modest cover-up for temples (shoulders + knees), trainers for Angkor, swimwear for Koh Rong and Koh Sdach, mozzy spray.",
        "<strong>Cash:</strong> USD is widely accepted. Bring small bills (~$150) for tips, tuk-tuks and markets.",
        "<strong>Weather right now:</strong> hot, occasional rain. Stay hydrated.",
        "<strong>Nearest airport:</strong> arrive into PNH (Phnom Penh). The trip ends with the bus back to Phnom Penh, so you fly home from PNH too.",
      ]) + chatsBlock(CAMBODIA_CHATS),
  },
  "indonesia-7": {
    whatsappUrl: INDONESIA7_CHATS[0].url,
    finalDetailsHtml:
      block("Final details: Indonesia Essentials", [
        "<strong>Meeting point:</strong> Mad Monkey Gili Trawangan. Free pre-trip night included: arrive the day before your departure date.",
        "<strong>Welcome dinner:</strong> traditional Mexican family dinner at the hostel on arrival night.",
        "<strong>Day 1:</strong> settle into Gili T, with the beach, the pool and meeting the crew before dinner.",
        "<strong>Getting there:</strong> most fly into Bali (DPS) or Lombok (LOP), then a fast boat over to Gili Trawangan, and we can help arrange the transfer.",
        "<strong>What to pack:</strong> swimwear x3, reef-safe sunscreen, sandals + trainers, a dry bag for the boats, and board shorts / rash vest for surf camp at Kuta Lombok.",
        "<strong>Cash:</strong> bring ~$200 USD or equivalent IDR for boats, drinks, tips and warungs.",
        "<strong>Weather right now:</strong> hot + humid with the odd afternoon shower, so pack a light rain layer.",
        "<strong>Nearest airport:</strong> depart from Lombok (LOP) after surf camp in Kuta Lombok.",
      ]) + chatsBlock(INDONESIA7_CHATS),
  },
  "vietnam-7": {
    whatsappUrl: VIETNAM7_CHATS[0].url,
    finalDetailsHtml:
      block("Final details: Vietnam Essentials", [
        "<strong>Meeting point:</strong> Mad Monkey Hanoi (Old Quarter). Free pre-trip night included: arrive the day before your departure date.",
        "<strong>Welcome drinks:</strong> at the hostel bar on arrival night.",
        "<strong>Day 1:</strong> settle into Hanoi, then a welcome drink at the hostel to meet your crew, with optional free karaoke and a pub crawl.",
        "<strong>What to pack:</strong> warm layers + a proper jacket and gloves for the Ha Giang Loop (cold at altitude on the bikes), rain shell, sturdy shoes, swimwear.",
        "<strong>Cash:</strong> bring ~$150 USD or equivalent VND for tips, optional add-ons and street food.",
        "<strong>Weather right now:</strong> Ha Giang can be cold and wet, so check the Hanoi + Ha Giang forecast the day before you fly.",
        "<strong>Nearest airport:</strong> arrive into HAN (Hanoi Noi Bai). The loop returns to Hanoi, so you also depart from HAN.",
      ]) + chatsBlock(VIETNAM7_CHATS),
  },
};

const DEFAULT_DETAILS: TripFinalDetails = {
  whatsappUrl: "",
  finalDetailsHtml: block("Final details", [
    "Your local crew will meet you at the Mad Monkey hostel for arrival check-in.",
    "Pack light layers, swimwear, reef-safe sunscreen, sturdy shoes, and a rain shell.",
    "Bring some local currency for tips, optional add-ons and street food.",
  ]),
};

// One departure's own final details, when its days differ from the usual week (key: slug@date). Koh Rong package,
// New Year's Eve (brief 17 Dec 2026): the boat party moves to Thursday 31 Dec with the after party at Mad Monkey
// instead of Soundgarden, and the beach day moves to Friday 1 Jan.
const DEPARTURE_DETAILS: Record<string, TripFinalDetails> = {
  "cambodia-post-festival@2026-12-30": {
    whatsappUrl: KOH_RONG_CHAT[0].url,
    finalDetailsHtml:
      block("Final details: Koh Rong Ultimate Party Package", [
        "<strong>Heads up:</strong> your itinerary is slightly different on this departure date because of New Year's Eve.",
        "<strong>Wednesday 30 Dec:</strong> arrive on Koh Rong and join the Mad Monkey Meet Up for a welcome cocktail, then 2 hours of free-flow beer, spirits and cocktails and the hostel's social activities.",
        "<strong>Where you're staying:</strong> 5 nights at Mad Monkey Koh Rong, with breakfast every day and a free drink every night at the Meet Up.",
        "<strong>Thursday 31 Dec, New Year's Eve:</strong> pre-party at Treehouse, the Koh Rong Boat Party with $10 of bar credit, then the after party at Mad Monkey instead of Soundgarden.",
        "<strong>Friday 1 Jan:</strong> beach day.",
        "<strong>Saturday 2 Jan:</strong> Nestival. Doors open at midday, with free-flow beer from 1-3pm.",
        "<strong>Check out:</strong> Monday 4 Jan.",
      ]) + chatsBlock(KOH_RONG_CHAT),
  },
};

/** The trip's final details for the countdown email. A departure with its own (DEPARTURE_DETAILS) gets those. */
export function tripFinalDetails(slug: string | null | undefined, departureDate?: string | null): TripFinalDetails {
  if (!slug) return DEFAULT_DETAILS;
  const own = departureDate ? DEPARTURE_DETAILS[`${slug.toLowerCase()}@${departureDate.slice(0, 10)}`] : undefined;
  return own ?? TRIP_DETAILS[slug.toLowerCase()] ?? DEFAULT_DETAILS;
}

export function tripCountryFromSlug(slug: string | null | undefined): string {
  if (!slug) return "your trip";
  const map: Record<string, string> = {
    vietnam: "Vietnam",
    "vietnam-7": "Vietnam",
    thailand: "Thailand",
    laos: "Laos",
    indonesia: "Indonesia",
    "indonesia-7": "Indonesia",
    cambodia: "Cambodia",
    "cambodia-post-festival": "Cambodia",
  };
  return map[slug.toLowerCase()] ?? slug;
}
