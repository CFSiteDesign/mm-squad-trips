import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;

// Layout B from the mock-up (garmin-surf-face/mockup). All positions are on a
// 390 px grid and scaled to the screen (416 px on the 50 mm watch). Text is
// placed by its baseline, as in the mock-up.
class SurfFaceView extends WatchUi.WatchFace {

    // colours
    const ACC = 0x2BD9EA;      // the one accent colour
    const WHITE = 0xFFFFFF;
    const GREY = 0x9AA6AB;
    const TRACK = 0x2A3337;    // step goal arc background
    const AOD_GREY = 0xCFD6D8; // always-on time

    // font indices (order of Metrics.fontBase)
    const F_TIME = 0;
    const F_AOD = 1;
    const F_BIG = 2;
    const F_NUM = 3;
    const F_MED = 4;
    const F_SMALL = 5;
    const F_AODTIDE = 6;

    var mW = 416;
    var mS = 1.0;
    var mFonts = [];
    var mBase = [];
    var mSide = [];
    var mSideAdv = [];
    var mSideAsc = 0;
    var mIcoHeart = null;
    var mIcoFlame = null;
    var mIcoSun = null;
    var mIcoSteps = null;

    var mAwake = true;
    var mDash = "-";
    var mDot = ".";

    // sunrise and sunset cache: one calculation per spot per day
    var mSunKey = "";
    var mRise = "--:--";
    var mSet = "--:--";

    function initialize() {
        WatchFace.initialize();
        mDash = (0x2014).toChar().toString();
        mDot = (0x00B7).toChar().toString();
    }

    function onLayout(dc) {
        mW = dc.getWidth();
        mS = mW / 390.0;
        mFonts = [
            WatchUi.loadResource(Rez.Fonts.FontTime),
            WatchUi.loadResource(Rez.Fonts.FontAodTime),
            WatchUi.loadResource(Rez.Fonts.FontBig),
            WatchUi.loadResource(Rez.Fonts.FontNum),
            WatchUi.loadResource(Rez.Fonts.FontMed),
            WatchUi.loadResource(Rez.Fonts.FontSmall),
            WatchUi.loadResource(Rez.Fonts.FontAodTide)
        ];
        mBase = Metrics.fontBase(mW);
        mSideAsc = Metrics.sideAscent(mW);
        mSideAdv = Metrics.sideAdvance(mW);
        mSide = [
            WatchUi.loadResource(Rez.Drawables.Side0),
            WatchUi.loadResource(Rez.Drawables.Side1),
            WatchUi.loadResource(Rez.Drawables.Side2),
            WatchUi.loadResource(Rez.Drawables.Side3),
            WatchUi.loadResource(Rez.Drawables.Side4),
            WatchUi.loadResource(Rez.Drawables.Side5),
            WatchUi.loadResource(Rez.Drawables.Side6),
            WatchUi.loadResource(Rez.Drawables.Side7),
            WatchUi.loadResource(Rez.Drawables.Side8),
            WatchUi.loadResource(Rez.Drawables.Side9),
            WatchUi.loadResource(Rez.Drawables.Side10),
            WatchUi.loadResource(Rez.Drawables.Side11)
        ];
        mIcoHeart = WatchUi.loadResource(Rez.Drawables.IconHeart);
        mIcoFlame = WatchUi.loadResource(Rez.Drawables.IconFlame);
        mIcoSun = WatchUi.loadResource(Rez.Drawables.IconSun);
        mIcoSteps = WatchUi.loadResource(Rez.Drawables.IconSteps);
    }

    function onShow() {
    }

    function onHide() {
    }

    function onExitSleep() {
        mAwake = true;
        WatchUi.requestUpdate();
    }

    function onEnterSleep() {
        mAwake = false;
        WatchUi.requestUpdate();
    }

    function resetCaches() {
        mSunKey = "";
    }

    function onUpdate(dc) {
        if (dc has :setAntiAlias) {
            dc.setAntiAlias(true);
        }
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();

        var clock = System.getClockTime();
        var time = hhmm(clock.hour, clock.min, true);

        if (!mAwake) {
            drawAlwaysOn(dc, time, clock.min);
            return;
        }

        var spot = Spots.current();
        updateSun(spot);
        var cx = mW / 2;
        var tx = p(205);   // time, swell and status sit a little right of centre

        // spot name
        text(dc, cx, p(60), F_MED, Spots.name(spot), ACC, Graphics.TEXT_JUSTIFY_CENTER);

        // tide: no source yet, so a dash
        row(dc, cx, p(103), [["TIDE", F_MED, ACC], [mDash, F_BIG, WHITE]], 10);

        // time
        text(dc, tx, p(220), F_TIME, time, WHITE, Graphics.TEXT_JUSTIFY_CENTER);

        // surf height at the spot, then swell period and direction. No source
        // yet, so dashes. With a forecast: SURF 4-5 ft (Dawn Patrol), or
        // SURF ~4-5 ft estimated from swell by Surf.faceFeet (Stormglass).
        row(dc, tx, p(255), [
            ["SURF", F_MED, ACC], [mDash, F_NUM, WHITE], ["ft", F_MED, GREY],
            [mDot, F_NUM, GREY], [mDash, F_NUM, WHITE], ["s", F_MED, GREY],
            [mDot, F_NUM, GREY], [mDash, F_NUM, WHITE]
        ], 5);

        // forecast source and age
        row(dc, tx, p(279), [["NO FORECAST YET", F_SMALL, GREY]], 0);

        // steps sideways on the left, goal as an arc along the edge
        var steps = Fitness.steps();
        var goal = Fitness.stepGoal();
        var pct = 0.0;
        if (steps != null && goal != null && goal > 0) {
            pct = steps.toFloat() / goal;
            if (pct > 1.0) {
                pct = 1.0;
            }
        }
        drawGoalArc(dc, pct);
        drawSideways(dc, steps != null ? Fitness.group(steps) : "-");

        // heart rate and total kcal
        var hr = Fitness.heartRate();
        var kcal = Fitness.totalKcal();
        row(dc, p(132), p(304), [[mIcoHeart, 18, 17], ["BPM", F_MED, ACC]], 5);
        row(dc, p(266), p(304), [[mIcoFlame, 16, 19], ["TOTAL KCAL", F_MED, ACC]], 5);
        text(dc, p(132), p(338), F_BIG, hr != null ? hr.toString() : mDash, WHITE, Graphics.TEXT_JUSTIFY_CENTER);
        text(dc, p(266), p(338), F_BIG, kcal != null ? Fitness.group(kcal) : mDash, WHITE, Graphics.TEXT_JUSTIFY_CENTER);

        // sunrise and sunset at the spot, in spot time
        row(dc, cx, p(370), [[mRise, F_MED, WHITE], [mIcoSun, 28, 17], [mSet, F_MED, WHITE]], 8);
    }

    // Always-on: thin time only (tide joins it once there is a source), moved a
    // few pixels each minute so no pixel stays lit for long. About 5% lit.
    function drawAlwaysOn(dc, time, minute) {
        var shifts = [[0, 0], [5, -4], [-5, 4], [4, 5], [-4, -5], [6, 0], [-6, 0], [0, 6]];
        var o = shifts[minute % 8];
        text(dc, mW / 2 + p(o[0]), p(222) + p(o[1]), F_AOD, time, AOD_GREY, Graphics.TEXT_JUSTIFY_CENTER);
    }

    // ---- drawing helpers ----

    // scale a 390-grid value to this screen
    function p(v) {
        return (v * mS + 0.5).toNumber();
    }

    // draw text with its baseline at yBase
    function text(dc, x, yBase, f, str, colour, justify) {
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, yBase - mBase[f], mFonts[f], str, justify);
    }

    // A row of pieces centred on cx, sitting on the baseline yBase.
    // Text piece: [string, font index, colour]. Icon piece: [bitmap, box w, box h]
    // (box size on the 390 grid; icons are drawn with a 2-unit margin).
    function row(dc, cx, yBase, parts, gap) {
        var n = parts.size();
        var widths = new [n];
        var g = p(gap);
        var total = g * (n - 1);
        for (var i = 0; i < n; i++) {
            var pt = parts[i];
            var w;
            if (pt[0] instanceof String) {
                w = dc.getTextWidthInPixels(pt[0], mFonts[pt[1]]);
            } else {
                w = p(pt[1]);
            }
            widths[i] = w;
            total += w;
        }
        var x = cx - total / 2;
        for (var i = 0; i < n; i++) {
            var pt = parts[i];
            if (pt[0] instanceof String) {
                text(dc, x, yBase, pt[1], pt[0], pt[2], Graphics.TEXT_JUSTIFY_LEFT);
            } else if (pt[0] != null) {
                dc.drawBitmap(x - p(2), yBase - p(pt[2]) - p(2), pt[0]);
            }
            x += widths[i] + g;
        }
        return total;
    }

    // Steps icon and number on the left edge, reading bottom to top, centred
    // on (45, 200) of the 390 grid. Each character is a pre-turned bitmap.
    function drawSideways(dc, str) {
        var sx = p(45);
        var sy = p(200);
        var chars = str.toCharArray();
        var idx = new [chars.size()];
        var total = p(22) + p(7);
        for (var i = 0; i < chars.size(); i++) {
            var code = chars[i].toNumber();
            var k = -1;
            if (code >= 48 && code <= 57) {        // 0-9
                k = code - 48;
            } else if (code == 44) {               // ,
                k = 10;
            } else if (code == 45) {               // -
                k = 11;
            }
            idx[i] = k;
            if (k >= 0) {
                total += mSideAdv[k];
            }
        }
        var pos = -total / 2;   // distance along the reading direction (upwards)
        if (mIcoSteps != null) {
            dc.drawBitmap(sx - p(16) - p(2), sy - pos + p(2) - mIcoSteps.getHeight(), mIcoSteps);
        }
        pos += p(22) + p(7);
        for (var i = 0; i < idx.size(); i++) {
            var k = idx[i];
            if (k < 0) {
                continue;
            }
            var adv = mSideAdv[k];
            dc.drawBitmap(sx - mSideAsc, sy - pos - adv - 2, mSide[k]);
            pos += adv;
        }
    }

    // Arc along the left edge from 214 to 146 degrees (0 = 3 o'clock,
    // anticlockwise), filled clockwise from the bottom as steps grow.
    function drawGoalArc(dc, pct) {
        var c = mW / 2;
        var r = p(184);
        var pen = p(6);
        dc.setPenWidth(pen);
        dc.setColor(TRACK, Graphics.COLOR_TRANSPARENT);
        dc.drawArc(c, c, r, Graphics.ARC_CLOCKWISE, 214, 146);
        capDot(dc, r, 214, pen);
        capDot(dc, r, 146, pen);
        var sweep = (68 * pct + 0.5).toNumber();
        if (sweep >= 1) {
            dc.setColor(ACC, Graphics.COLOR_TRANSPARENT);
            dc.drawArc(c, c, r, Graphics.ARC_CLOCKWISE, 214, 214 - sweep);
            capDot(dc, r, 214, pen);
            capDot(dc, r, 214 - sweep, pen);
        }
        dc.setPenWidth(1);
    }

    // round end on the arc (uses the current colour)
    function capDot(dc, r, deg, pen) {
        var c = mW / 2;
        var a = deg * Math.PI / 180.0;
        var x = (c + r * Math.cos(a) + 0.5).toNumber();
        var y = (c - r * Math.sin(a) + 0.5).toNumber();
        dc.fillCircle(x, y, pen / 2);
    }

    // ---- values ----

    function hhmm(h, m, padHour) {
        if (!System.getDeviceSettings().is24Hour) {
            h = h % 12;
            if (h == 0) {
                h = 12;
            }
            return h.format("%d") + ":" + m.format("%02d");
        }
        return h.format(padHour ? "%02d" : "%d") + ":" + m.format("%02d");
    }

    // Sunrise and sunset for the spot's date in spot time, worked out once a day.
    function updateSun(spot) {
        var offset = Spots.UTC_OFFSET_MIN;
        var spotNow = Time.now().add(new Time.Duration(offset * 60));
        var d = Gregorian.utcInfo(spotNow, Time.FORMAT_SHORT);
        var key = spot.toString() + "/" + d.year.toString() + "/" + d.month.toString() + "/" + d.day.toString();
        if (key.equals(mSunKey)) {
            return;
        }
        var lat = Spots.lat(spot);
        var lon = Spots.lon(spot);
        var sunrise = Sun.minutes(lat, lon, d.year, d.month, d.day, true, offset);
        var sunset = Sun.minutes(lat, lon, d.year, d.month, d.day, false, offset);
        mRise = sunrise >= 0 ? hhmm(sunrise / 60, sunrise % 60, true) : "--:--";
        mSet = sunset >= 0 ? hhmm(sunset / 60, sunset % 60, true) : "--:--";
        mSunKey = key;
    }
}
