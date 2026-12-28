import Toybox.Lang;
import Toybox.Math;

// Sunrise and sunset from the spot's coordinates (the US Naval Observatory /
// NOAA "Almanac for Computers" method, official zenith 90.833 degrees).
// Accurate to about a minute at these latitudes.
module Sun {

    // Minutes after midnight in local time (utcOffsetMin), or -1 if the sun
    // does not rise or set that day.
    function minutes(lat, lng, year, month, day, rising, utcOffsetMin) {
        var n1 = (275 * month) / 9;
        var n2 = (month + 9) / 12;
        var n3 = 1 + (year - 4 * (year / 4) + 2) / 3;
        var n = n1 - n2 * n3 + day - 30;

        var lngHour = lng / 15.0;
        var t = n + ((rising ? 6.0 : 18.0) - lngHour) / 24.0;
        var m = 0.9856 * t - 3.289;
        var l = norm(m + 1.916 * sinD(m) + 0.020 * sinD(2 * m) + 282.634, 360.0);

        var ra = norm(Math.atan(0.91764 * Math.tan(rad(l))) * 180.0 / Math.PI, 360.0);
        ra = ra + ((l / 90.0).toNumber() * 90 - (ra / 90.0).toNumber() * 90);
        ra = ra / 15.0;

        var sinDec = 0.39782 * sinD(l);
        var cosDec = Math.cos(Math.asin(sinDec));
        var cosH = (Math.cos(rad(90.833)) - sinDec * sinD(lat)) / (cosDec * Math.cos(rad(lat)));
        if (cosH > 1.0 || cosH < -1.0) {
            return -1;
        }
        var h = Math.acos(cosH) * 180.0 / Math.PI;
        if (rising) {
            h = 360.0 - h;
        }
        h = h / 15.0;

        var localT = h + ra - 0.06571 * t - 6.622;
        var ut = norm(localT - lngHour, 24.0);
        var hours = norm(ut + utcOffsetMin / 60.0, 24.0);
        return (hours * 60.0 + 0.5).toNumber() % 1440;
    }

    function rad(d) {
        return d * Math.PI / 180.0;
    }

    function sinD(d) {
        return Math.sin(d * Math.PI / 180.0);
    }

    function norm(x, range) {
        while (x < 0) {
            x += range;
        }
        while (x >= range) {
            x -= range;
        }
        return x;
    }
}
