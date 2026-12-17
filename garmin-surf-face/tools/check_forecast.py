#!/usr/bin/env python3
"""Check the forecast the face would show, for each spot, from Open-Meteo's free marine API.

    python3 tools/check_forecast.py            # today and tomorrow, every 3 hours
    python3 tools/check_forecast.py --raw      # also print the hourly values behind them

Uses the same formulas as the watch: Komar-Gaughan breaking height x spot factor
(face/source/Surf.mc), the 1 ft / 2 ft range rule, and the NOAA sunrise formula
(face/source/Sun.mc). Tide turns are the highs and lows of Open-Meteo's
sea_level_height_msl, found from the hourly series. Open-Meteo's free API is for
non-commercial use: fine for testing, not for a paid face (docs/06-selling.md).
"""
import json, math, sys, urllib.request
from datetime import datetime, timedelta, timezone

WITA = timezone(timedelta(hours=8))
# name, tide/sun point, swell point, spot factor (docs/01-brief.md, face/source/Spots.mc)
SPOTS = [
    ("PLAYGROUNDS", (-8.672, 115.441), (-8.75, 115.40), 0.8),
    ("CENINGAN",    (-8.695, 115.443), (-8.75, 115.40), 0.8),
    ("ULUWATU",     (-8.815, 115.087), (-8.85, 115.05), 0.8),
]
COMPASS = "N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW".split()


def fetch(lat, lon, hourly):
    url = ("https://marine-api.open-meteo.com/v1/marine?latitude=%s&longitude=%s&hourly=%s"
           "&timezone=Asia%%2FMakassar&forecast_days=3&timeformat=unixtime" % (lat, lon, ",".join(hourly)))
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.load(r)


def face_feet(swell_m, period_s, factor):
    if not swell_m or not period_s or swell_m <= 0 or period_s <= 0:
        return None
    hb = 0.39 * 9.81 ** 0.2 * (period_s * swell_m * swell_m) ** 0.4
    return hb * factor * 3.2808


def range_text(ft):
    if ft is None:
        return "—"
    lo = int(ft)
    return "%d–%d" % (lo, lo + 1 if ft < 6 else lo + 2)


def compass(deg):
    return "—" if deg is None else COMPASS[int((deg % 360) / 22.5 + 0.5) % 16]


def extremes(times, levels):
    """Highs and lows of an hourly series, refined with a parabola through the three hours around each."""
    out = []
    for i in range(1, len(levels) - 1):
        a, b, c = levels[i - 1], levels[i], levels[i + 1]
        if None in (a, b, c):
            continue
        if (b > a and b >= c) or (b < a and b <= c):
            den = a - 2 * b + c
            off = 0.5 * (a - c) / den if den else 0.0
            t = times[i] + off * 3600
            h = b - 0.25 * (a - c) * off
            out.append((t, "HIGH" if b > a else "LOW", h))
    return out


def sun(lat, lng, d, rising):
    """NOAA 'Almanac for Computers' sunrise/sunset in WITA, as face/source/Sun.mc."""
    rad = math.pi / 180
    n = d.timetuple().tm_yday
    lng_hour = lng / 15
    t = n + ((6 if rising else 18) - lng_hour) / 24
    m = 0.9856 * t - 3.289
    l = (m + 1.916 * math.sin(m * rad) + 0.020 * math.sin(2 * m * rad) + 282.634) % 360
    ra = (math.atan(0.91764 * math.tan(l * rad)) / rad) % 360
    ra = (ra + (math.floor(l / 90) - math.floor(ra / 90)) * 90) / 15
    sin_dec = 0.39782 * math.sin(l * rad)
    cos_dec = math.cos(math.asin(sin_dec))
    cos_h = (math.cos(90.833 * rad) - sin_dec * math.sin(lat * rad)) / (cos_dec * math.cos(lat * rad))
    h = (360 - math.acos(cos_h) / rad if rising else math.acos(cos_h) / rad) / 15
    ut = (h + ra - 0.06571 * t - 6.622 - lng_hour) % 24
    mins = round((ut + 8) * 60) % 1440
    return "%02d:%02d" % (mins // 60, mins % 60)


def hhmm(ts):
    return datetime.fromtimestamp(ts, WITA).strftime("%H:%M")


def main():
    raw = "--raw" in sys.argv
    now = datetime.now(WITA)
    for name, (tlat, tlon), (slat, slon), factor in SPOTS:
        sw = fetch(slat, slon, ["swell_wave_height", "swell_wave_period", "swell_wave_direction", "wave_height"])
        td = fetch(tlat, tlon, ["sea_level_height_msl"])
        h = sw["hourly"]
        times = h["time"]
        tide_t, tide_l = td["hourly"]["time"], td["hourly"]["sea_level_height_msl"]
        ex = extremes(tide_t, tide_l)
        print("\n%s  swell grid cell %.3f, %.3f   tide grid cell %.3f, %.3f   spot factor %.2f" % (
            name, sw["latitude"], sw["longitude"], td["latitude"], td["longitude"], factor))
        missing = sum(v is None for v in h["swell_wave_height"]) + sum(v is None for v in tide_l)
        if missing:
            print("  WARNING: %d hourly values missing (grid cell may be on land)" % missing)
        print("  sunrise %s  sunset %s (today, WITA)" % (sun(tlat, tlon, now, True), sun(tlat, tlon, now, False)))
        print("  tide turns: " + ", ".join("%s %s %s (%+.2f m)" % (
            datetime.fromtimestamp(t, WITA).strftime("%a"), k, hhmm(t), lv) for t, k, lv in ex[:8]))
        print("  %-15s %-28s %-18s %s" % ("time (WITA)", "SURF row", "TIDE row", "behind it"))
        for i, t in enumerate(times):
            dt = datetime.fromtimestamp(t, WITA)
            if dt < now.replace(minute=0, second=0, microsecond=0) or dt.hour % 3 or dt > now + timedelta(days=2):
                continue
            s, p, dr, wh = h["swell_wave_height"][i], h["swell_wave_period"][i], h["swell_wave_direction"][i], h["wave_height"][i]
            ft = face_feet(s, p, factor)
            surf = "SURF ≈%s ft · %s s · %s" % (range_text(ft), "—" if p is None else round(p), compass(dr))
            nxt = next(((tt, k) for tt, k, _ in ex if tt > t), None)
            tide = "%s %s %s" % ("▲" if nxt and nxt[1] == "HIGH" else "▼", nxt[1], hhmm(nxt[0])) if nxt else "TIDE —"
            behind = "swell %.1f ft @ %.0f s from %s°, all waves %.1f ft, estimate %.1f ft" % (
                s * 3.2808, p, round(dr), wh * 3.2808, ft) if ft else "no swell data"
            print("  %-15s %-28s %-18s %s" % (dt.strftime("%a %H:%M"), surf, tide, behind))
        if raw:
            for i, t in enumerate(times[:48]):
                print("   ", hhmm(t), h["swell_wave_height"][i], h["swell_wave_period"][i],
                      h["swell_wave_direction"][i], tide_l[i] if i < len(tide_l) else None)


if __name__ == "__main__":
    main()
