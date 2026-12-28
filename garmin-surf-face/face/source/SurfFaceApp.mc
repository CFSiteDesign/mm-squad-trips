import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

// Surf and fitness watch face for the Instinct 3 AMOLED.
// First build: time, spot, sunrise/sunset, steps with goal arc, heart rate and
// total kcal. Tide and swell show dashes until a forecast source is added.
class SurfFaceApp extends Application.AppBase {

    var mView = null;

    function initialize() {
        AppBase.initialize();
    }

    function onStart(state) {
    }

    function onStop(state) {
    }

    function getInitialView() {
        mView = new SurfFaceView();
        return [mView];
    }

    // On the watch: hold MENU/UP > Watch Face > Customize (wording varies by firmware).
    function getSettingsView() {
        var menu = new WatchUi.Menu2({:title => "Surf face"});
        menu.addItem(new WatchUi.MenuItem("Spot", Spots.label(Spots.current()), :spot, null));
        menu.addItem(new WatchUi.MenuItem("Calories", "Total kcal (active n/a)", :kcal, null));
        return [menu, new SurfSettingsDelegate()];
    }

    function onSettingsChanged() {
        if (mView != null) {
            mView.resetCaches();
        }
        WatchUi.requestUpdate();
    }
}

class SurfSettingsDelegate extends WatchUi.Menu2InputDelegate {

    function initialize() {
        Menu2InputDelegate.initialize();
    }

    // Select on "Spot" steps through the spots.
    function onSelect(item) {
        if (item.getId() == :spot) {
            var next = (Spots.current() + 1) % Spots.COUNT;
            Application.Properties.setValue("Spot", next);
            item.setSubLabel(Spots.label(next));
            WatchUi.requestUpdate();
        }
    }
}
