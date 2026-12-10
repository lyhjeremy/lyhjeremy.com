/* Sunrise and sunset from the NOAA solar position equations.
   sunTimes(isoDate, lat, lon, utcOffsetHours) -> {rise, set, daylight} in local decimal hours. */
(function () {
  const rad = Math.PI / 180;
  function dayOfYear(y, m, d) { return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5); }
  function sunTimes(iso, lat, lon, tz) {
    const [y, m, d] = iso.split("-").map(Number);
    const N = dayOfYear(y, m, d);
    const g = 2 * Math.PI / 365 * (N - 1);
    const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const cosH = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
    const ha = Math.acos(Math.min(1, Math.max(-1, cosH))) / rad;
    const rise = (720 - 4 * (lon + ha) - eqt) / 60 + tz;
    const set = (720 - 4 * (lon - ha) - eqt) / 60 + tz;
    return { rise, set, daylight: set - rise };
  }
  function fmt(h) {
    let hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    if (mm === 60) { hh += 1; mm = 0; }
    const ap = hh >= 12 ? "pm" : "am";
    const h12 = ((hh + 11) % 12) + 1;
    return h12 + ":" + String(mm).padStart(2, "0") + ap;
  }
  window.Sun = { sunTimes, fmt };
})();
