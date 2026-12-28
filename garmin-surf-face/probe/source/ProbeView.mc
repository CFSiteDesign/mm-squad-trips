import Toybox.Activity;
import Toybox.ActivityMonitor;
import Toybox.Complications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

// Shows one page of findings per minute and prints everything to the log
// (GARMIN/APPS/LOGS/SurfProbe.txt, if that file exists when the face starts).
class ProbeView extends WatchUi.WatchFace {

    var mLines = [];
    var mLogged = false;
    var mCiq = [];          // one line per complication published by a Connect IQ app
    var mVector = null;

    function initialize() {
        WatchFace.initialize();
    }

    function onLayout(dc) {
        if (Graphics has :getVectorFont) {
            mVector = Graphics.getVectorFont({
                :face => ["RobotoCondensedBold", "RobotoRegular", "BionicBold", "NotoSansSCMedium"],
                :size => 30
            });
        }
        subscribeAll();
    }

    // Subscribe to every complication from another Connect IQ app.
    function subscribeAll() {
        if (!(Toybox has :Complications)) {
            return;
        }
        try {
            Complications.registerComplicationChangeCallback(method(:onComplication));
            var it = Complications.getComplications();
            var c = it.next();
            while (c != null) {
                if (c.getType() == Complications.COMPLICATION_TYPE_INVALID) {
                    Complications.subscribeToUpdates(c.complicationId);
                }
                c = it.next();
            }
        } catch (e) {
            System.println("Complications error: " + e.getErrorMessage());
        }
        rescan();
    }

    // Read the current label and value of every Connect IQ complication.
    function rescan() {
        var lines = [];
        try {
            var it = Complications.getComplications();
            var c = it.next();
            while (c != null) {
                if (c.getType() == Complications.COMPLICATION_TYPE_INVALID) {
                    lines.add(describe(c));
                }
                c = it.next();
            }
        } catch (e) {
        }
        mCiq = lines;
    }

    function onComplication(id) {
        rescan();
        for (var i = 0; i < mCiq.size(); i++) {
            System.println("Update " + mCiq[i]);
        }
        WatchUi.requestUpdate();
    }

    function describe(c) {
        var label = c.longLabel != null ? c.longLabel : (c.shortLabel != null ? c.shortLabel : "?");
        var value = c.value != null ? c.value.toString() : "null";
        var unit = c.unit != null ? (" " + c.unit.toString()) : "";
        return "CIQ: " + label + " = " + value + unit;
    }

    function gather() {
        var out = [];
        var total = 0;
        if (Toybox has :Complications) {
            try {
                var it = Complications.getComplications();
                var c = it.next();
                while (c != null) {
                    total += 1;
                    c = it.next();
                }
            } catch (e) {
                out.add("Complications error");
            }
            out.add("Complications " + total + ", Connect IQ " + mCiq.size());
            for (var i = 0; i < mCiq.size(); i++) {
                out.add(mCiq[i]);
            }
        } else {
            out.add("Complications: not supported");
        }

        var ds = System.getDeviceSettings();
        out.add("Burn-in prot " + ((ds has :requiresBurnInProtection) ? ds.requiresBurnInProtection.toString() : "n/a"));
        out.add("Screen " + ds.screenWidth + "x" + ds.screenHeight + ", API " + ds.monkeyVersion.toString());

        var act = Activity.getActivityInfo();
        out.add("HR current " + ((act != null && act.currentHeartRate != null) ? act.currentHeartRate.toString() : "null"));
        var hrh = "n/a";
        if (ActivityMonitor has :getHeartRateHistory) {
            var s = ActivityMonitor.getHeartRateHistory(1, true).next();
            hrh = (s != null && s.heartRate != null) ? s.heartRate.toString() : "null";
        }
        out.add("HR history " + hrh);

        var info = ActivityMonitor.getInfo();
        out.add("Kcal " + info.calories + ", steps " + info.steps + "/" + info.stepGoal);
        out.add("Active kcal field: " + ((info has :activeCalories) ? "yes" : "no"));
        out.add("Vector font " + (mVector != null ? "yes" : "no"));
        out.add("Free mem " + System.getSystemStats().freeMemory + " of " + System.getSystemStats().totalMemory);
        return out;
    }

    function onUpdate(dc) {
        dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_BLACK);
        dc.clear();
        mLines = gather();
        if (!mLogged) {
            for (var i = 0; i < mLines.size(); i++) {
                System.println(mLines[i]);
            }
            mLogged = true;
        }

        // one page of 6 lines per minute
        var per = 6;
        var pages = (mLines.size() + per - 1) / per;
        var page = System.getClockTime().min % pages;
        var w = dc.getWidth();
        var lh = dc.getFontHeight(Graphics.FONT_XTINY) + 4;
        var y = w / 5;
        dc.setColor(0x2BD9EA, Graphics.COLOR_TRANSPARENT);
        dc.drawText(w / 2, y - lh, Graphics.FONT_XTINY, "PROBE " + (page + 1) + "/" + pages, Graphics.TEXT_JUSTIFY_CENTER);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        for (var i = page * per; i < mLines.size() && i < (page + 1) * per; i++) {
            dc.drawText(w / 2 + 14, y, Graphics.FONT_XTINY, mLines[i], Graphics.TEXT_JUSTIFY_CENTER);
            y += lh;
        }

        // sideways sample on the left edge, if vector fonts exist
        if (mVector != null && (dc has :drawAngledText)) {
            dc.setColor(0x2BD9EA, Graphics.COLOR_TRANSPARENT);
            dc.drawAngledText(40, w / 2, mVector, "8,412", Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER, 90);
        }
    }
}
