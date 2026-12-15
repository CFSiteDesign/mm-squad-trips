# Surf and fitness watch face: brief v2

Improved from the original brief. The mock-up is `../mockup/index.html`, and the native-resolution renders are in `../mockup/renders/` (`B-*` is the recommended layout, `A-*` the alternative; `-416` files are your 50 mm screen).

## Goal

A single glance answers three questions:

1. What time is it?
2. Is it worth checking the surf? This covers tide direction, the next tide turn, swell and how fresh the forecast is.
3. How is the day going? This covers steps against the goal, heart rate and total calories.

Sunrise and sunset are always on screen. Everything must be readable in direct Bali sun, at arm's length, without stopping.

## Device (confirmed: 50 mm)

| | **Your watch: 50 mm** | 45 mm (reference only) |
|---|---|---|
| Connect IQ device id | `instinct3amoled50mm` | `instinct3amoled45mm` |
| Display | 416 × 416 px, round AMOLED, 1.3 in (33.0 mm) | 390 × 390 px, 1.2 in (30.5 mm) |
| Pixel density | 12.6 px/mm | 12.8 px/mm |
| Connect IQ API level | 5.1 | 5.1 |
| Input | 5 buttons, no touchscreen | same |

The bezel labels on your watch are, on the left from top: CTRL/LIGHT, MENU/UP and ABC/DOWN. On the right they are GPS/START-STOP and SET/BACK.

The layout below is given on a 390 px design grid, the same one the mock-up uses. **For your watch, multiply every coordinate and font size by 1.0667** (416/390). The 416 px column in the mock-up's "Type sizes" table already does this.

## Priorities

These are protected in this order. When space runs out, cut from the bottom of the list first.

1. Time
2. Tide: rising or falling, and the next high or low
3. Steps, heart rate and total kcal (number **and** label)
4. Surf height at the spot, with the swell's period and direction
5. Sunrise and sunset
6. Spot name, forecast source and age, step-goal progress

## Recommended layout: B, steps sideways

B mirrors your current face: steps read sideways up the left edge, and sunrise and sunset run along the bottom. On the 390 grid, the time, swell and status rows are centred at x 205, 10 px right of centre, to keep clear of the left strip.

| Zone | Content | Spec (390 grid; ×1.0667 for your 416 px screen) |
|---|---|---|
| Top | Spot name, e.g. `PLAYGROUNDS` | 24 px semibold, accent, centred at x 195, y 60 |
| Top | Tide: arrow-and-wave icon + `HIGH`/`LOW` + time, e.g. `▲ HIGH 10:42` | 38 px bold, white, centred at x 195, y 103 |
| Centre | Time `HH:MM` | 146 px bold, white, centred at x 205, y 220 (≈ 8.5 mm digits on 50 mm) |
| Left edge | Steps, sideways (reads upwards), shoe icon at the bottom | 34 px bold, white, baseline at x 45, centred at y 200 |
| Left rim | Step-goal arc | radius 184, 6 px stroke, from 214° (bottom) to 146° (top); fills upwards in accent over a dark track |
| Below time | `SURF ≈4–5 ft · 14 s · SSW` (estimate from swell), or `SURF 4–5 ft · 14 s · SSW` (Surfline forecast via Dawn Patrol) | label 23 px accent, values 34 px white, units 23 px grey, centred at x 205, y 255 |
| Status | Source · age, e.g. `SG · 25m`; a phone-off icon when disconnected | 21 px grey (white when stale or offline), x 205, y 279 |
| Lower row | `♥ BPM` and `🔥 TOTAL KCAL` labels, with numbers below | labels 23 px accent (y 304), numbers 38 px white (y 338), columns at x 132 and 266 |
| Bottom | `05:54 ☀ 18:32`: sunrise, sun icon, sunset | 24 px semibold white, icon accent, centred at x 195, y 370 |

Colours: a pure black background, with white for every value. A single accent, aqua `#2BD9EA`, is used for labels, icons and the goal arc. Grey `#9AA6AB` is used for units and the forecast age.

### Alternative: A, sun times sideways

In layout A, sunrise and sunset read upwards along the left edge (`05:54 ☀ 18:32`, 24 px). Steps, total kcal and heart rate stay upright in the lower part of the face: steps and kcal columns with a small step-goal bar under the steps, and heart rate at the bottom centre. Both layouts are in the mock-up (use the Layout toggle).

**Why B is recommended:**

- It matches the face you already read every day, so steps sideways costs you nothing.
- The sun times stay upright.
- Heart rate and kcal get larger numbers.
- The goal arc shows step progress without reading digits.

### Option C: Calm (fewer rows, more black)

C keeps B's edges (steps sideways with the goal arc on the left, the tide gauge on the right) and the same time, tide and surf rows. It takes out what makes B busy:

| Change from B | Why it feels calmer |
|---|---|
| The spot name moves from the top to a grey caption under the surf row (`PLAYGROUNDS`, letter-spaced) | The top holds one line (the tide), and the spot now labels the surf it belongs to |
| The source · age line goes; it comes back beside the spot only when the forecast is over an hour old or the phone is off (`⊘ PLAYGROUNDS · 3h old`), or as `PLAYGROUNDS · NO FORECAST YET` | One fewer line most of the time; the source and fetch time live in settings |
| The `♥ BPM` / `🔥 TOTAL KCAL` label row goes: each reads icon, number, small grey unit (`♥ 72 bpm`, `🔥 1,486 kcal`) | One fewer row, and no capital labels competing with the numbers |
| Luxury finish: the 60 minute ticks become 12 hour marks, and the gauge loses its `H` / `L` letters (high is at the top, low at the bottom) | Quieter edge |

Text rows go from 8 in B to 6. Spec on the 390 grid: tide y 96, time y 216, surf y 256, spot caption y 284 (21 px), heart rate and kcal y 328 (numbers 38 px bold, units 21 px grey, groups centred at x 124 and x 262), sun row y 370.

**The trade-off:** the kcal label shortens from `TOTAL KCAL` to `kcal`. It is still Garmin's daily total (resting + active), and the Calories setting says so. If you want the word TOTAL on the face, B keeps it.

The face code in `face/` draws B today. Moving it to C is a small change to `onUpdate`: different y values, and two rows removed.

## Sideways text on the watch

Garmin's standard text drawing doesn't rotate, so sideways text needs one of these:

1. `Dc.drawAngledText` with one of Garmin's vector fonts, if the watch offers them (`Graphics.getVectorFont`). This is the simplest option.
2. Otherwise, a small custom bitmap font whose glyphs (digits, comma, colon) are pre-rotated by 90°, drawn one character at a time up the strip. This works on any watch, and with about 12 glyphs it costs only a few KB.

The probe build checks which of these your watch supports.

## Rules

- **Tide without colour.** A rising tide reads `▲ HIGH hh:mm` and a falling tide reads `▼ LOW hh:mm`. The arrow shape and the word both carry the direction, so colour is never needed.
- **Spot time.** Tide, sunrise and sunset are shown in the selected spot's local time. All three default spots are on WITA (UTC+8, no daylight saving). If the watch's own time zone is different, append `WITA` to the tide time.
- **Sunrise and sunset.** Work them out on the watch from the spot's coordinates, using the standard NOAA solar formula (zenith 90.833°). This needs no phone, GPS or network, works in the simulator, and the result only changes once a day. Garmin's `Weather.getSunrise`/`getSunset` can return nothing when the phone hasn't supplied a location, so it's only used as a cross-check. As a sanity check, the formula gives 05:54 and 18:32 for Playgrounds on 15 Dec 2026, and your current Garmin face showed 05:55 and 18:33. **Optional:** a "first light" setting (civil dawn, about 23 min before sunrise) for dawn sessions.
- **Missing data is a dash.** Show `—`, never `0` or `0.0`. This applies to swell, tide, heart rate and any other value.
- **Surf height, not swell.** The row shows `SURF`: the height of the breaking wave faces at the spot, then the swell's period and direction.
  - **From Dawn Patrol:** it's Surfline's forecast for the break, shown as is.
  - **From Stormglass (swell only):** the watch estimates it with Komar and Gaughan's breaking-wave formula, Hb = 0.39 g^0.2 (T H0²)^0.4, times a factor for each spot, and marks it `≈`. 3.2 ft at 14 s gives 5.7 ft at a fully exposed break, so `≈4–5 ft` with the starting factor of 0.8.
  - **Spot factor:** the 0.8 is a guess. Tune each spot after comparing the face with real sessions.
  - **Ranges:** shown in 1 ft steps up to 6 ft, then 2 ft steps.
- **Offline first.** Each fetch stores 72 h of tide turns and 48 h of hourly swell. The face always shows the cached value for the current hour, so a disconnected watch keeps moving through the forecast. Tide turns are predictions and stay correct offline. When the cache no longer covers the current hour, the value becomes a dash.
- **Forecast age.** The status row shows the source and the time since the last fetch, e.g. `SG · 25m` means Stormglass, fetched 25 minutes ago. It turns white once the forecast is more than 6 h old, and when the phone is disconnected it also shows a phone-off icon. The full source name, last update time (spot time) and tide station are listed under "About forecast" in settings.
- **Calories.** The default is `TOTAL KCAL`, Garmin's daily total of resting plus active. The `Active kcal` option is shown disabled with this text: *"Not available: Garmin only shares the day's total calories with watch faces on Instinct 3 AMOLED."*

## Luxury finish and wake sequence (proposed)

These add character without costing readability. The time never moves or hides, and always-on mode stays still. See it in the mock-up (Finish: Luxury, then *Raise wrist*) or in `wake-sequence.gif`.

**Static details, while awake:**

| Element | Spec (390 grid) |
|---|---|
| Minute track | 60 ticks from r 190.5 to 194 (1.4 px, `#353f43`). Every fifth tick runs from r 188 (2.4 px, `#6b787e`). They double as the scale for both edge gauges |
| Seconds bead | 3.3 px accent dot on r 191, stepping each second (the face redraws every second while awake) |
| Tide gauge | Right-edge arc, -34° to 34°, r 184, 6 px, mirroring the steps arc. `L` at the bottom, `H` at the top. Filled in deep accent `#1b8792` up to the current level, with a white needle (r 176–191). Level = cosine interpolation between the last and next tide turn |
| Moon phase | 9 px disc at 12 o'clock (195, 27), drawn as seen from the southern hemisphere. Worked out from the date. Tides run bigger near full and new moon |
| Time | Dark relief shadow (`#2c3538`, 3 px down) under the white digits, for an applied-numeral look |
| Always-on | Same thin time, in a soft lume tint (`#c4eef2`) instead of grey |

**Wake sequence:** plays on each wrist raise (`onExitSleep`) and lasts about 1.1 s.

| Time | What moves |
|---|---|
| 0–0.9 s | Seconds bead flies a full lap from 12 o'clock and lands on the current second (ease in-out) |
| 0–0.45 s | Steps arc and tide gauge sweep to full (ease out), like a car's instrument needles on start-up |
| 0.45–0.95 s | Both gauges settle back to their real values |
| 0.1–0.8 s | Steps and kcal count up from 0 |
| 0.08–0.7 s | One thin accent line (1.6 px) draws in under the surf row from left to right, with a low swell crest (4 px high) at its leading edge. The surf values appear behind the crest, as if it writes them in |
| 0.7–1.0 s | The line fades out, leaving the surf row as normal |
| 0.35–0.75 s | Source/age (B) or the spot caption (C) fades in |

On the watch the reveal is a plain `setClip` that widens each frame, and the line is about 60 short `drawLine` segments; dimming it means drawing in a darker shade of the accent, as the background is black.

**On the watch:**
- **Animation window:** watch faces may use timers and animations only in high-power mode, about 10 s after a wrist raise or button press.
- **How it runs:** start a timer in `onExitSleep`, redraw about every 50 ms for 1.1 s, then stop.
- **Speed:** to keep frames fast, draw the parts that don't move once into a buffered bitmap, then each frame draw that plus the moving parts.
- **When it skips:** if you wake the watch again within 30 s, the sequence doesn't repeat. A setting turns it off.
- **Still to test:** the frame rate on the watch.

## Colour options

One accent colour carries the labels, icons, step arc, seconds bead and swell line. Values stay white and units stay grey, so the face reads the same in every colour. Each option also sets a deeper shade for the tide-gauge fill (about 62% of the accent), a pale lume tint for the always-on time, and a dark track for the empty part of the arcs. See `colour-options.png`.

| # | Name | Accent | Contrast on black | Gauge fill | Always-on lume | Feel |
|---|---|---|---|---|---|---|
| 1 | Aqua (current) | `#2BD9EA` | 12.2:1 | `#1B8792` | `#C4EEF2` | cool, sea |
| 2 | Coral | `#FF7A5C` | 8.2:1 | `#9E4C39` | `#FFDAD1` | sunset |
| 3 | Gold | `#E5C06E` | 12.1:1 | `#8E7744` | `#F8EDD6` | champagne, the most "luxury" |
| 4 | Volt | `#C8F03C` | 16.0:1 | `#7C9525` | `#F0FBC8` | sport, high visibility |
| 5 | Glacier | `#8AB8FF` | 10.4:1 | `#56729E` | `#DEEBFF` | soft blue |
| 6 | Twilight | `#B294FF` | 8.6:1 | `#6E5C9E` | `#E9E1FF` | dusk violet |
| 7 | Hibiscus | `#FF5F9E` | 7.4:1 | `#9E3B62` | `#FFD2E4` | island pink |
| 8 | Silver | `#C3CCD0` | 12.9:1 | `#797E81` | `#EEF1F2` | monochrome steel |

Every accent clears 7:1 against black, above the 4.5:1 that small text needs. Every gauge fill clears 3:1, the level for graphics. Tide direction never depends on colour, because the arrow and the word HIGH/LOW carry it.

## Dial colourways

A dial changes the whole face: background, numbers, units and accent together. **Black** is the AMOLED default and takes its accent from the Colour options above; the others set their own accent. See `dial-options.png` and `ocean-dials.png`.

Derived from each dial, the same way for all of them:
- **Gauge fill:** 62% of the way from background to accent on dark dials, 80% on light ones.
- **Arc track:** a faint step from the background.
- **Time relief shadow and moon:** adjusted per dial. Light dials get a dark moon disc with a pale lit part, like a moon-phase window on a white watch dial.

**Always-on mode stays black on every dial.** Garmin allows at most 10% of pixels lit in always-on mode, so a coloured background is only possible while the screen is awake. The always-on time takes each dial's pale lume tint.

| # | Dial | Background | Numbers | Units | Accent | Feel |
|---|---|---|---|---|---|---|
| 1 | Midnight | `#0B1A2E` | `#F5F1E8` | `#8E9DB3` | `#E2BD6A` | navy and gold |
| 2 | Reef | `#05363E` | `#FFFFFF` | `#8FB9BE` | `#FFD45C` | deep teal and sun yellow |
| 3 | Kelp | `#0E2A1F` | `#F1EEE2` | `#93AB9C` | `#E8955C` | racing green, cream and copper |
| 4 | Dusk | `#24112A` | `#FFF3EE` | `#B59CB0` | `#FF7A5C` | aubergine and coral |
| 5 | Graphite | `#1C2023` | `#FFFFFF` | `#8F999E` | `#C8F03C` | tactical grey and volt |
| 6 | Sand (light) | `#EBE2CF` | `#1B1712` | `#665C4D` | `#AD3A18` | sand, ink and rust |
| 7 | Shell (light) | `#F3F1EC` | `#0E2230` | `#5F6D76` | `#08707B` | white ceramic, navy and teal |

### Ocean dials

| # | Dial | Background | Numbers | Units | Accent | Feel |
|---|---|---|---|---|---|---|
| 8 | Abyss | `#050F22` | `#FFFFFF` | `#8095B3` | `#4FF5D8` | deep water and bioluminescence |
| 9 | Lagoon | `#06505C` | `#FFFFFF` | `#A8D3D8` | `#F4D38F` | turquoise lagoon and white sand |
| 10 | Coral Sea | `#0B2F5C` | `#FFFFFF` | `#9DB4D1` | `#FF8A70` | open-ocean blue and coral |
| 11 | Storm | `#1F2C36` | `#F2F6F8` | `#93A3AD` | `#8FE3C8` | stormy slate and sea glass |
| 12 | Golden Hour | `#161A3D` | `#FFF6EE` | `#A3A6C6` | `#FFB347` | evening sea and sunset amber |
| 13 | Sea Glass (light) | `#D9EEE8` | `#0B2A36` | `#4F6B70` | `#0B6A72` | pale seafoam and deep teal |
| 14 | Sandbar (light) | `#ECE2CC` | `#0D2A3F` | `#615C50` | `#0F5D8A` | wet sand and ocean blue |

**Contrast:** every dial clears 4.5:1 for units and accent text against its background, and 9:1 for numbers. Every gauge fill clears 3:1.

**On the watch:**
- **Background:** `dc.clear()` with the dial's colour. It costs nothing extra to draw.
- **Battery:** a lit background uses more power while the screen is awake. Light dials (Sand, Shell, Sea Glass, Sandbar) use the most; dark dials only a little more than black. In gesture mode the screen is awake for about 10 s per wrist raise, so the cost scales with how often you look.
- **Icons:** draw them with `fillPolygon` rather than as bitmaps, so one set takes any colour.
- **Sideways step digits:** these are bitmaps today. They need one set per number colour (white, cream and dark ink), or rotated vector text if the probe finds vector fonts.

## Always-on mode

- Shows the time in thin type at about 124 px, and the tide line in light grey. Nothing else is shown.
- On the mock-up, about **6% of pixels** are lit. Garmin's limit for AMOLED always-on mode is 10%.
- The whole layout moves by a few pixels each minute, cycling through 8 offsets within ±6 px, to avoid burn-in.
- It updates once a minute, like every watch face in low power. It has no seconds and never triggers a fetch.

## Settings

The same settings are available in the Garmin Connect app (once the face is installed from the store as a beta) and on the watch.

- **Layout:** B, steps sideways (default), or A, sun times sideways.
- **Dial:** Black (default), Midnight, Reef, Kelp, Dusk, Graphite, Sand, Shell, or the ocean dials: Abyss, Lagoon, Coral Sea, Storm, Golden Hour, Sea Glass, Sandbar.
- **Colour** (Black dial only): Aqua (default), Coral, Gold, Volt, Glacier, Twilight, Hibiscus or Silver.
- **Spot:** Playgrounds (default), Ceningan, Uluwatu – The Peak, Uluwatu – Racetracks, Uluwatu – Outside Corner, Uluwatu – Temples, or Custom (name, latitude, longitude).
- **Forecast source:** Auto (Dawn Patrol if the probe finds it, otherwise Stormglass), Dawn Patrol, Stormglass or Off.
- **Stormglass API key:** phone settings only.
- **Calories:** Total kcal, or Active kcal (disabled, with the explanation above).
- **Units:** ft or m.
- **Sun:** sunrise/sunset (default), or first light/sunset.
- **Status row:** On, or Off. When Off, the forecast age only appears once it is stale (more than 6 h old) or the phone is off.
- **About forecast** (read-only): source, last update, tide station name and distance.

**Button path on the watch.** The face itself takes no input. Settings open like this, though the exact wording needs checking on your watch:

1. Hold **MENU** (left middle button, also labelled UP).
2. Choose **Watch Face**.
3. Choose this face, then **Customize**.
4. Use UP/DOWN to move, **GPS** (START/STOP) to select and **SET** (BACK) to exit.

## Spots

The coordinates are approximate starting points: confirm them on a map. The swell point sits in open water upwind of the break, so a coarse wave model doesn't treat it as land or as the sheltered Badung Strait. The tide and sun point is the break itself.

| Spot | Tide and sun point | Swell point | Time zone |
|---|---|---|---|
| Playgrounds, Nusa Lembongan | −8.672, 115.441 | −8.75, 115.40 | WITA, UTC+8 |
| Ceningan | −8.695, 115.443 | −8.75, 115.40 | WITA, UTC+8 |
| Uluwatu (The Peak, Racetracks, Outside Corner, Temples) | −8.815, 115.087 | −8.85, 115.05 | WITA, UTC+8 |

## Battery

- No seconds, and no partial updates (Garmin doesn't allow them on AMOLED).
- Sunrise and sunset are calculated once per day per spot, then cached.
- At most one background fetch every 4 h, skipped while the phone is disconnected. This also fits the Stormglass free tier (see `02-feasibility.md`).
- Always-on mode is minimal (see above).

## If it gets crowded

Remove or shrink items in this order:

1. The forecast source and age move to settings and only appear when stale or offline.
2. The spot name is shortened (`PLAYGRNDS`) or hidden. It is always in settings.
3. The step-goal arc gets shorter or thinner.
4. The swell direction is dropped before surf height and period.

Never removed: the time, the tide line, and the steps, heart rate and kcal numbers, plus a kcal label, and sunrise and sunset. B spells it `TOTAL KCAL`; C, the calm layout, already applies steps 1 and 2 above and shortens the label to `kcal`.
