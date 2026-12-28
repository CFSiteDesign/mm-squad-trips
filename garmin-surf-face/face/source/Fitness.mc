import Toybox.Activity;
import Toybox.ActivityMonitor;
import Toybox.Lang;

// Garmin's own fitness values. Every function returns null when the watch has
// no value, and the face shows a dash.
module Fitness {

    function steps() {
        var info = ActivityMonitor.getInfo();
        return info != null ? info.steps : null;
    }

    function stepGoal() {
        var info = ActivityMonitor.getInfo();
        return info != null ? info.stepGoal : null;
    }

    // Garmin's daily total: resting + active. Active kcal is not available to faces.
    function totalKcal() {
        var info = ActivityMonitor.getInfo();
        return info != null ? info.calories : null;
    }

    // Live heart rate, falling back to the most recent sample in the history.
    function heartRate() {
        var act = Activity.getActivityInfo();
        if (act != null && act.currentHeartRate != null) {
            return act.currentHeartRate;
        }
        if (ActivityMonitor has :getHeartRateHistory) {
            var hist = ActivityMonitor.getHeartRateHistory(1, true);
            if (hist != null) {
                var sample = hist.next();
                if (sample != null && sample.heartRate != null
                        && sample.heartRate != ActivityMonitor.INVALID_HR_SAMPLE) {
                    return sample.heartRate;
                }
            }
        }
        return null;
    }

    // 8412 -> "8,412"
    function group(n as Number) as String {
        var s = n.toString();
        var len = s.length();
        if (len <= 3) {
            return s;
        }
        var out = "";
        for (var i = 0; i < len; i++) {
            if (i > 0 && (len - i) % 3 == 0) {
                out += ",";
            }
            out += s.substring(i, i + 1);
        }
        return out;
    }
}
