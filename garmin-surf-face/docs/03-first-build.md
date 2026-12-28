# First build plan

The plan is to start with what is certain (Garmin's fitness fields), test the uncertain parts on your wrist early (Dawn Patrol, sideways text, heart rate on a face), and only then build the surf data path.

## Step 0: probe (one evening)

`../probe/` is a throwaway watch face. Each minute it shows one page of findings, and the first time it runs it writes everything to a log file.

1. Build it for `instinct3amoled50mm` and sideload it (`04-mac-setup.md`). Before unplugging, create the empty log file `GARMIN/APPS/LOGS/SurfProbe.txt`.
2. If you have or can trial Soul Surfer, install **Dawn Patrol Surf Tracking** from the Connect IQ store and open it once on the watch.
3. Select the probe as your watch face. Turn always-on off while probing, since the probe doesn't follow the always-on rules. Read each page; pages change every minute.
4. Reconnect the watch and read `GARMIN/APPS/LOGS/SurfProbe.txt`. On newer watches this log may not appear. If it doesn't, photograph the pages instead.

**What to note:**

| Probe line | Tells us |
|---|---|
| `CIQ: … = …` lines | Dawn Patrol (or any app) publishes complications this face can read. Note the labels and values |
| `Complications N, Connect IQ M` | M = 0 means nothing third-party is readable: use Stormglass |
| `Burn-in prot true/false` | Whether the stricter always-on rules apply to your watch |
| `HR current` / `HR history` | Which heart-rate source works on a face |
| `Kcal` | Compare with the Garmin Connect daily total |
| `Vector font yes/no` + the sideways sample on the left edge | Whether sideways text can use Garmin's fonts, or needs a pre-rotated font |
| `Free mem` | Memory budget for the face |

**Decision gate:** if a Dawn Patrol complication gives tide or swell with a value, use **path A**. Otherwise use **path B**, Stormglass.

## Step 1: first useful build, the fitness face (1–2 days)

**Scope:**

- Layout B at 416 px: time, tide row, surf row, status row, steps sideways with goal arc, HR and total kcal, sunrise and sunset along the bottom.
- With no forecast yet, the surf rows show dashes and `NO FORECAST YET`.
- Sunrise and sunset come from the NOAA formula for the selected spot, cached per day.
- Always-on mode: thin time and tide line, 8-step pixel shift, under 10% lit.
- Settings (`resources/settings/`):
  - Spot list, which sets the name and the sun coordinates.
  - Calories: Total kcal, plus Active kcal shown disabled with its explanation.
  - Units.
  - Layout A or B.
- Fonts: Barlow Condensed (SIL Open Font License) bitmap fonts at the mock-up sizes. Sideways steps use pre-turned digit bitmaps.

**Files** (now written, in `../face/`):

```
face/
  manifest.xml            instinct3amoled50mm + 45mm
  monkey.jungle
  source/
    SurfFaceApp.mc        app, on-watch settings menu (spot), settings change handling
    SurfFaceView.mc       layout B on the 390 grid scaled to the screen, always-on shift,
                          sideways steps, goal arc, text placed by baseline
    Sun.mc                sunrise/sunset for lat/lon/date, spot time (+8)
    Fitness.mc            steps, goal, HR with fallback, total kcal, 8,412 formatting
    Spots.mc              spot names and coordinates
    Metrics.mc            generated: font baselines, sideways digit advances
  resources/              strings, settings (spot, calories note), launcher icon
  resources-instinct3amoled50mm/, resources-instinct3amoled45mm/
                          generated Barlow Condensed bitmap fonts, icons, sideways digits
```

Fonts are Barlow Condensed rendered to bitmap fonts at the mock-up's exact sizes (`../tools/make_assets.py`), so the watch matches the mock-up without depending on which system fonts the watch has. Sideways digits are pre-turned bitmaps, which works whatever the probe finds about vector fonts.

**Tests in the simulator** (device `instinct3amoled50mm`, and also 45 mm to check scaling):

- Values:
  - Steps at 5 digits (`12,480`) and 0.
  - HR at 3 digits (`148`) and null (dash).
  - kcal at 4 digits (`2,840`).
  - Goal reached (arc full, not overflowing).
- Low-power mode on, then *File > View Screen Heat Map* for the burn-in check.
- Each spot: sun times match a published table to within a minute or two.
- 12 h and 24 h time; the watch in a non-WITA time zone (tide time gets `WITA`).

**Tests on the watch:**

- Wear it for a day.
- Compare steps and kcal with Garmin Connect.
- Sunlight test: can you read time, tide, steps, HR and kcal in one second at arm's length outdoors?
- Battery over 24 h against your current face.

## Step 2: surf data (2–3 days)

**Path A, Dawn Patrol complications:**

- Subscribe to the complications by their labels, as found by the probe.
- Map each to the tide, swell or surf fields; missing values show a dash.
- Store the last value and time per field, so the age and offline display still work.

**Path B, Stormglass:**

- Background service with a temporal event every 4 h, skipped when the phone isn't connected.
- Requests:
  - Weather point at the spot's swell point: `swellHeight`, `swellPeriod`, `swellDirection`, `source=sg`, next 48 h.
  - Tide extremes at the tide point: next 3 days, once a day.
- Trim the replies to `{fetchedAt, src, station, tides:[[t,isHigh,h]...], swell:[[t,h,p,dir]...]}` and save them to `Application.Storage`.
- The face reads the cache:
  - Surf height: the current hour's swell, through `Surf.faceFeet` × `Spots.surfFactor`, shown as `SURF ≈4–5 ft`.
  - Tide direction: from the next turn.
  - Age: now − fetchedAt.
- API key and spot are set in phone settings. That needs the face installed as a **beta** from the Connect IQ store (`04-mac-setup.md`).
- If replies hit the background memory limit (error -403), add a tiny proxy that trims them.

**Tests:**

- Phone off for 3 h and for 50 h (forecast runs out, so dashes).
- Changing spot.
- Missing key: the status row reads `ADD KEY IN SETTINGS`.
- First run with no network.

## Step 3: polish

- On-watch Customize menu, so you can switch spot with the buttons.
- `SURF` variant, if path A gives breaking height.
- Last-session waves and top speed, only if Dawn Patrol publishes them.
- Optional first-light setting.
- Battery profiling, then a public or private store release.
