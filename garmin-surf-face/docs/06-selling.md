# Selling the face on the Connect IQ Store

Selling is realistic, but three things have to change before a paid launch. The forecast data must come from a source licensed for commercial use. The source code should move out of this public repository. And you need to check whether Garmin will pay you where you live.

Figures below come from searches on 15 December 2026, mostly from secondary sources (news sites, forum posts). Check each one on Garmin's and the data provider's own pages before you pay for anything.

## How Garmin sells watch faces

- **Built-in payments:** since August 2024, the Connect IQ Store sells paid apps and watch faces through Garmin Pay.
- **Fees:** you enrol as a merchant for about **US$100 a year**, non-refundable. Garmin keeps **15%** of the price before tax, adds sales tax itself and covers card fees.
- **Price:** reported minimum about US$2; Garmin's launch material suggested US$4.99 and up for premium faces.
- **Who can enrol:** reportedly residents or businesses in the US, Canada, Australia, Singapore and most of the EU. Individuals without a registered business have been accepted in some countries. There is an identity check, and payouts go by bank transfer.
- **Watches:** paid apps run on Connect IQ 3.4 and later. The Instinct 3 AMOLED (API 5.1) qualifies.
- **Review:** every paid listing is reviewed. Adding a price to an approved free app takes it down for re-review.
- **Third-party payments:** Garmin still allows them, for example a service that sells an unlock code which the buyer enters in the face's settings. This is the fallback if your country isn't on Garmin's list.

**Decision 1:** where you, or your business, are based. That decides between Garmin's payments and a third-party unlock.

## Forecast data you can sell

The current plan uses the free Stormglass tier, which is for evaluation and **non-commercial use only**. A paid face needs a commercial licence:

| Option | Cost | Notes |
|---|---|---|
| **Open-Meteo, commercial (recommended)** | about US$29/month for 1 million calls | Global swell height, period and direction. `sea_level_height_msl` includes tides, so high and low times can be found from it. It is measured from mean sea level, not chart datum, which doesn't matter for "next high at 10:42". Coastal accuracy is limited. |
| Stormglass, paid | from €19/month (500 requests a day) | The pricing page lists commercial use from the €19 Small plan, but the FAQ says Medium (€49) or higher. Confirm with them first. Tide extremes come ready-made. |
| Buyer brings their own key | free to you | Every buyer has to sign up for an API key and paste it into settings. Too much friction for a paid product. |

**A small server is needed whichever source you choose.** A paid API key cannot go inside the face: anyone could extract it from the file. Instead:
1. The watch asks your server for "forecast for spot X".
2. The server fetches each spot from the API every few hours and caches it, so 1,000 buyers at Playgrounds cost one call, not 1,000.
3. The server holds the key.

A Cloudflare Worker or similar does this, likely within a free tier at first.

Dawn Patrol stays an optional extra for buyers who have it. The face must not use the Dawn Patrol or Surfline names in its title or imply any link to them. A factual "works with Dawn Patrol" line is a question to check with Garmin's review.

## Product changes for strangers' wrists

1. **Spots worldwide:** a short built-in list, plus a custom spot set by name and coordinates in the Connect app.
2. **Surf estimate:** stays marked ≈. The spot factor defaults to 0.8 and can be set per spot. The store description should say it is an estimate from offshore swell.
3. **More watches:** Instinct 3 AMOLED alone is a small market. Most Garmin AMOLED watches use 390, 416 or 454 px round screens (Forerunner 265/965, fēnix 8 AMOLED, epix Pro, Venu, vívoactive). The layout already scales between 390 and 416. Adding 454 px covers most of the rest. Memory-in-pixel watches (Instinct 2, fēnix 7) need a separate simpler look; leave them for later.
4. **Settings in the Connect app:** layout, dial, colour, spot, units, calories, wake animation on or off.
5. **Trial:** let the face run fully for a set time (for example 24 hours or 3 days) before asking for payment, if Garmin's system or the third-party service supports it.

## Protecting the work

- **Private repository:** the face's source currently sits in a public repository, so anyone can copy it and publish it under another name. Move it to its own private repository before launch.
- **Permanent signing key:** every store update must be signed with the same developer key as the first upload. Lose the key and buyers can't update; you'd have to publish a new app. Make one key now, keep two offline copies, and store it as the `CIQ_DEVELOPER_KEY` secret so the cloud build always uses it. Today the build uses a throwaway key when that secret is missing, which is fine for tests but must not reach the store.
- **Fonts:** Barlow Condensed is under the SIL Open Font License, which allows selling. Credit it in the store description and the face's About screen.
- **Name:** pick a name that is not someone else's trademark. Check it in the store and with a quick trademark search.

## Running costs and break-even

| Item | Cost per year |
|---|---|
| Garmin merchant fee | about US$100 |
| Open-Meteo commercial | about US$350 |
| Server (Cloudflare Worker or similar) | likely US$0 at first |
| **Total** | **about US$450** |

At US$4.99, you keep about US$4.24 per sale after Garmin's 15%. About **110 sales a year** covers the costs. Third-party payment services take their own cut instead of Garmin's.

## Steps, in order

1. **Get a working build**, either by adding the GitHub secrets for the cloud build or by building on your Mac (`04-mac-setup.md`). Wear it for two weeks: check the tide times against a tide table, and the surf estimate against what you actually surf.
2. **Decide the product:** which layout, dials and colours ship, the name, and the price.
3. **Check eligibility:** confirm your country on Garmin's monetization page. If it isn't supported, choose a third-party unlock service.
4. **Set up:** the private repository, the permanent signing key, the Open-Meteo commercial plan and the forecast server.
5. **Build for sale:** worldwide spots, more watches, Connect app settings, trial, About screen.
6. **Beta:** upload as a private beta, test on your watch and on a friend's different Garmin.
7. **Store listing:**
   - an icon and screenshots (the mock-up's renders work as a starting point)
   - a description that says the surf height is an estimate
   - a support email
   - a short privacy statement: the face sends spot coordinates to your server, and no personal data
8. **Merchant enrolment and submission:** pay the fee, pass the identity check, submit, set the price.
