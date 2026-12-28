# Feasibility check: data sources

Checked on 15 Dec 2026. The cloud session that did this research could not open developer.garmin.com, dawnpatrol.cloud, stormglass.io or apps.garmin.com directly. Each finding below therefore comes from search results that quote those pages, from Garmin's developer forum, or from known Connect IQ APIs. Anything that still needs a test on your watch is marked **Test**. The probe build (`../probe/`) covers the watch-side tests.

## Summary

- **Fitness fields work** with documented Garmin APIs. **Active kcal is not available** to watch faces, so that setting stays disabled.
- **Sunrise and sunset work offline.** The face works them out from the spot's coordinates.
- **Dawn Patrol may not be readable by another face.** It does put Surfline forecasts on Garmin watches, but nothing documents a way for a third-party watch face to read them. The probe is the test.
- **Fallback: Stormglass.io.** It is one documented API with swell and tide, and its free tier is enough for personal use. It gives **offshore swell only**, so the watch estimates surf height at the spot from swell height and period, marked `≈`.

## Field table

| Field | Source on the watch | Subscription | Status |
|---|---|---|---|
| Time | System clock | None | Confirmed |
| Steps and step goal | `ActivityMonitor.getInfo().steps` / `.stepGoal` | None | Confirmed |
| Heart rate | `Activity.getActivityInfo().currentHeartRate`, falling back to the latest `ActivityMonitor.getHeartRateHistory` sample. Dash if both are empty | None | **Test**: can be empty between sensor readings on a watch face |
| Total kcal | `ActivityMonitor.getInfo().calories`: calories so far today, resting plus active | None | Documented. **Test**: compare once with the Garmin Connect daily total |
| Active kcal | Not exposed: no `ActivityMonitor.Info` field and no complication type | — | **Not available**: setting disabled |
| Sunrise and sunset | Worked out on the watch from the spot coordinates (NOAA formula). `Weather.getSunrise`/`getSunset` (API 3.3+) as a cross-check | None | The formula is ours. **Test** once against a published table |
| Sideways text | `Dc.drawAngledText` with a vector font, if available. Otherwise a pre-rotated bitmap digit font | None | **Test**: probe checks for vector fonts and draws a sample |
| Tide: rising or falling, next high or low | A: Dawn Patrol complication, if published (Surfline tide, port "Shipwrecks – Lembongan"). B: Stormglass tide extremes, nearest station picked automatically | A: Soul Surfer + iPhone app. B: free tier | A: **Test** (probe). B: documented. **Test**: station name on the first call |
| Surf height at the spot | A: Dawn Patrol complication, if it publishes Surfline's surf height. B: estimated on the watch from Stormglass `swellHeight` and `swellPeriod` (Komar–Gaughan × spot factor), shown with `≈` | A: Soul Surfer + iPhone app. B: free tier | A: **Test** (probe). B: estimate; tune the spot factor against real sessions |
| Swell period and direction | A: Dawn Patrol complication. B: Stormglass `swellPeriod`, `swellDirection` | As above | A: **Test** (probe). B: documented |
| Forecast source and last update | Stored by the face with every fetch | None | Our own data |
| Phone connected | `System.getDeviceSettings().phoneConnected` | None | Confirmed |
| Last session waves and top speed | The watch's surf activity records them, but Connect IQ activity history (`UserProfile.getUserActivityHistory`) only gives type, start, duration and distance | Soul Surfer, if Dawn Patrol publishes them | **Not available** unless the probe finds a Dawn Patrol complication |

## Device

- The Instinct 3 AMOLED 45 mm is 390 × 390 px and the 50 mm is 416 × 416 px. Both are round AMOLED screens at Connect IQ API level 5.1, according to Garmin's compatible-devices list. Your watch is the 50 mm.
- It has 5 buttons and no touchscreen. Several reviews confirm this, although one retailer listing says otherwise.
- **AMOLED always-on rules**, from Garmin's watch-face guidelines: in always-on mode a face updates once a minute and may light at most 10% of the pixels. Some devices add burn-in protection, which faces can detect with `DeviceSettings.requiresBurnInProtection`. Developer forum posts mention an extra rule on some devices: no pixel may stay on for more than 3 minutes. The simulator's screen heat map is the check. The mock-up's always-on view lights about 6% of pixels and shifts every minute.
- AMOLED faces can't use per-second partial updates.

## Calories

- `ActivityMonitor.Info.calories` is the day's calories so far. Garmin's `COMPLICATION_TYPE_CALORIES` is described the same way, as calories burned for the current day.
- There is no active-calories field and no active-calories complication. A Garmin developer forum thread, "Active Calories on a watch face – are they available?", reaches the same conclusion.
- Some faces estimate active calories by subtracting a resting rate from the total. That isn't Garmin's number, so it's left out. It could be added later as a clearly labelled "est." option if you want it.

## Dawn Patrol

What exists:

- **Dawn Patrol Surf Tracking**, a Connect IQ app. It shows Surfline forecasts for your favourite beaches on the watch. Surf sessions recorded with the watch's own surf activity sync to Dawn Patrol through Garmin Connect.
- **Dawn Patrol Chronograph**, a Connect IQ watch face marked as beta. It shows swell, wind and tide. Its store listing says it needs the Dawn Patrol iPhone app and an active **Soul Surfer** subscription, and that "the complications don't work without one".
- Dawn Patrol's own compatibility page lists the Instinct 3 AMOLED and Solar, in both 45 and 50 mm.
- The forecasts are powered by Surfline. Soul Surfer doesn't include a Surfline subscription.
- The price is set in the iPhone app; Dawn Patrol's site describes the monthly price as about the cost of a block of surf wax. **Test**: check the price in the app.

What is not documented:

- Nothing says whether Dawn Patrol publishes Connect IQ complications that another developer's watch face can read.
- In Connect IQ, only device apps can publish complications, up to 4 each. Watch faces can only subscribe. So if anything is readable, it comes from the Surf Tracking app, not the Chronograph face.
- A complication can be public, protected or private. According to Garmin's docs and developer forum posts:
  - A face from another developer can read a **public** one.
  - A **protected** one is only reachable through Garmin's Face It.
  - A **private** one is only readable by the publisher's own apps.
- One Dawn Patrol page in search results says "all complication types are supported, so you can keep using your favourite Watch Face". I couldn't open it to tell whether it means Garmin or Apple Watch.
- One developer forum report says custom complications stopped reaching a face after compiling with SDK 7.x.

**The test (probe, step 0):**

1. Install Dawn Patrol Surf Tracking and open it once.
2. Run the probe face.
3. Any Connect IQ complication it can see is listed as `CIQ: <label> = <value>`.

If tide or swell values appear with readable labels, use path A. Otherwise use path B, Stormglass.

## Recommended documented alternative: Stormglass.io

- **What it gives:**
  - Hourly marine weather for a point, including `swellHeight`, `swellPeriod`, `swellDirection`, `waveHeight` and secondary swell. Use `source=sg` for one blended value.
  - Tide extremes (high and low times and heights) from the tide station nearest to the coordinates, chosen automatically. The datum is MSL by default, or MLLW.
- **Offshore or break-specific:** offshore. These are model values for a point, not breaking height at Playgrounds. The face turns them into an estimated surf height (`SURF ≈`) with `Surf.faceFeet`.
- **Coverage:** global, including Bali.
- **Tide station:** picked automatically. My recollection of the API reference is that the response `meta` includes a `station` object with name, distance and source. I couldn't open the docs from here to confirm it. **Test**: log the station on the first call for each spot.
  - If it is named, show it under "About forecast".
  - If not, show "nearest station (auto)" with the coordinates.
  - For Playgrounds and Ceningan, expect a Lembongan/Ceningan or Benoa reference. For comparison, Surfline uses "Shipwrecks – Lembongan" and surf-forecast.com uses "Ceningan Point", 3 km away.
- **Cost:**

  | Plan | Price | Requests |
  |---|---|---|
  | Free | €0 | 10 a day, not for commercial use |
  | Small | €19 a month | 500 a day |
  | Medium | €49 a month | 5,000 a day |
  | Large | €129 a month | 25,000 a day |

  The free tier is enough with this budget:
  - 1 tide request a day, covering 3 days of extremes.
  - 1 swell request every 4 h (6 a day), covering 48 h hourly.
  - That leaves 3 requests for spot changes and retries.
- **API key:** you sign up for a free key and enter it in the face's phone settings.
- **Watch-side limits** (from developer forum reports, as Garmin's docs couldn't be opened):
  - Background fetches run at most every 5 minutes.
  - Each fetch has about 30 seconds.
  - Background memory can be as small as 32–64 KB, and a large JSON reply fails with error -403 (out of memory).
  - To stay within that, ask only for the needed parameters, `source=sg`, and a 48 h window. If replies are still too big, add a tiny proxy, such as a Cloudflare Worker, that trims the reply to a few hundred bytes.

### Other options considered

| Option | Swell | Tide | Notes |
|---|---|---|---|
| Open-Meteo Marine | Yes, offshore model, free without a key for non-commercial use | Only modelled sea level on an ~8 km grid. Open-Meteo warns coastal accuracy is limited, and there is no station | Good free swell backup, but not for tides |
| WorldTides | No | Yes, station-based | Tide-only, so it would be a second provider. Pricing not checked |
| Surfline | Breaking height at the break | Yes | **No public developer API**, only unofficial reverse-engineered endpoints. Use it only through Dawn Patrol |

## Sources

- Garmin, Connect IQ compatible devices: https://developer.garmin.com/connect-iq/compatible-devices/
- Garmin, Complications (core topic): https://developer.garmin.com/connect-iq/articles/core-topics/Complications.html
- Garmin, `Complications.Complication` API: https://developer.garmin.com/connect-iq/api-docs/Toybox/Complications/Complication.html
- Garmin, `ActivityMonitor.Info`: https://developer.garmin.com/connect-iq/api-docs/Toybox/ActivityMonitor/Info.html
- Garmin, Watch Faces UX guidelines (AMOLED always-on): https://developer.garmin.com/connect-iq/articles/user-experience-guidelines/Watch_Faces.html
- Garmin, `Toybox.Weather` (`getSunrise`/`getSunset`): https://developer.garmin.com/connect-iq/api-docs/Toybox/Weather.html
- Forum, active calories on a watch face: https://forums.garmin.com/developer/connect-iq/f/discussion/432377/active-calories-on-a-watch-face---are-they-available
- Forum, custom complications visibility: https://forums.garmin.com/developer/connect-iq/f/discussion/378515/has-something-changed-in-a-recent-ciq-regarding-passing-custom-complications-to-watch-faces
- Forum, background memory -403: https://forums.garmin.com/developer/connect-iq/f/discussion/388992/background-memory-error--403
- Dawn Patrol, Garmin watch face setup: https://www.dawnpatrol.cloud/blog/surf-forecast-at-a-glance-how-to-setup-the-dawn-patrol-watch-face-on-your-garmin-watch
- Dawn Patrol, Garmin page: https://www.dawnpatrol.cloud/garmin
- Dawn Patrol, Garmin compatibility: https://www.dawnpatrol.cloud/blog/dawn-patrol-surf-app-garmin-compatibilty
- Dawn Patrol, subscription: https://www.dawnpatrol.cloud/subscription
- Dawn Patrol Chronograph on the Connect IQ store: https://apps.garmin.com/apps/8ebccab6-be81-4e39-a7eb-cea6b2851651
- Stormglass: https://stormglass.io/ (pricing and FAQ: https://stormglass.io/faq/)
- Open-Meteo Marine API: https://open-meteo.com/en/docs/marine-weather-api
- Surfline Nusa Lembongan tide calendar: https://www.surfline.com/tide-charts/nusa-lembongan/5b9c2c2f35d4660001841961
- surf-forecast.com Playgrounds tides: https://www.surf-forecast.com/breaks/Playgrounds/tides/latest
