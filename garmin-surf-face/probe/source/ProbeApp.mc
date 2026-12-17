import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

// Throwaway watch face that reports what this watch lets a face read:
// complications published by other apps (Dawn Patrol), heart rate, calories,
// burn-in rules, vector fonts for sideways text, and memory.
class ProbeApp extends Application.AppBase {

    function initialize() {
        AppBase.initialize();
    }

    function onStart(state) {
    }

    function onStop(state) {
    }

    function getInitialView() {
        return [new ProbeView()];
    }
}
