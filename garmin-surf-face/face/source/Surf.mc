import Toybox.Lang;
import Toybox.Math;

// Surf height at the spot, estimated from offshore swell when the forecast
// source gives swell only (Stormglass). Komar and Gaughan's breaking-wave
// formula: Hb = 0.39 g^0.2 (T H0^2)^0.4, with H0 the deep-water swell height
// in metres and T its period in seconds. It assumes a fully exposed break with
// the swell coming straight in, so the result is multiplied by a spot factor.
module Surf {

    // Breaking wave face height in feet, or null without swell data.
    function faceFeet(swellM, periodS, spotFactor) {
        if (swellM == null || periodS == null || swellM <= 0 || periodS <= 0) {
            return null;
        }
        var hb = 0.39 * Math.pow(9.81, 0.2) * Math.pow(periodS * swellM * swellM, 0.4);
        return hb * spotFactor * 3.2808;
    }

    // 4.6 -> "4-5" (en dash). One-foot ranges up to 6 ft, then two-foot ranges.
    function rangeText(ft) {
        if (ft == null) {
            return null;
        }
        var lo = ft.toNumber();
        var hi = ft < 6 ? lo + 1 : lo + 2;
        return lo.toString() + (0x2013).toChar().toString() + hi.toString();
    }
}
