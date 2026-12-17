import Toybox.Application;
import Toybox.Lang;

// Surf spots. Coordinates are approximate and are only used for sunrise and
// sunset; all three spots are on Bali time (WITA, UTC+8).
module Spots {

    const COUNT = 3;
    const UTC_OFFSET_MIN = 480;

    function current() as Number {
        var v = null;
        try {
            v = Application.Properties.getValue("Spot");
        } catch (e) {
            v = null;
        }
        if (v instanceof Number && v >= 0 && v < COUNT) {
            return v;
        }
        return 0;
    }

    // Name shown on the face.
    function name(i as Number) as String {
        var names = ["PLAYGROUNDS", "CENINGAN", "ULUWATU"];
        return names[i];
    }

    // Name shown in the settings menu.
    function label(i as Number) as String {
        var names = ["Playgrounds", "Ceningan", "Uluwatu"];
        return names[i];
    }

    function lat(i as Number) as Float {
        var v = [-8.672, -8.695, -8.815];
        return v[i];
    }

    function lon(i as Number) as Float {
        var v = [115.441, 115.443, 115.087];
        return v[i];
    }

    // Multiplies the breaking-wave estimate in Surf.faceFeet. A starting guess:
    // tune each spot after comparing the face with what you actually surfed.
    function surfFactor(i as Number) as Float {
        var v = [0.8, 0.8, 0.8];
        return v[i];
    }
}
