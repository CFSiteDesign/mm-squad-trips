# Surf and fitness watch face (Instinct 3 AMOLED)

A custom watch face for the Garmin Instinct 3 AMOLED 50 mm: spot, tide, surf height, big time, steps sideways with a goal arc, heart rate, total kcal, and sunrise and sunset at the spot.

| Folder | What it is |
|---|---|
| `mockup/index.html` | Labelled mock-up at real watch size, both layouts, all states |
| `docs/01-brief.md` | Improved brief and layout spec |
| `docs/02-feasibility.md` | Field-by-field sources, subscriptions and what still needs an on-watch test |
| `docs/03-first-build.md` | Build plan: probe, fitness face, surf data, polish |
| `docs/04-mac-setup.md` | Mac setup: SDK, key, simulator, installing on the watch |
| `docs/05-phone-install.md` | Phone-only install: GitHub builds it, you upload a store beta from your phone |
| `../.github/workflows/garmin-face.yml` | The cloud build (needs two Garmin login secrets) |
| `face/` | The watch face (Monkey C). First build: layout B |
| `probe/` | Throwaway face that tests what the watch lets a face read (Dawn Patrol, heart rate, burn-in rules) |
| `tools/` | Generators for the bitmap fonts and icons; Barlow Condensed fonts and their licence |
| `build.sh` | `./build.sh`, `./build.sh sim`, `./build.sh probe`, `./build.sh store` |

## What the first build shows

- **Live:** time, spot name, steps with goal arc, heart rate, Garmin total kcal, and sunrise and sunset at the spot in Bali time.
- **Dashes:** tide and surf height, with `NO FORECAST YET`, until the forecast source is chosen (the probe decides between Dawn Patrol and Stormglass).
- **Always-on:** thin time only, shifted a few pixels each minute; about 5% of pixels lit.

## Not yet tested on a real build

This code was written without the Connect IQ compiler, which needs a Garmin login to download. The first cloud build (or Mac build) may show small compile errors to fix. The layout was checked by drawing the face in Python from the same generated fonts and coordinates.
