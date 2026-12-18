/* Small SVG charts for the "trip in numbers" section. No libraries. */
(function () {
  "use strict";
  const toC = f => { const c = Math.round((f - 32) * 5 / 9); return c < 0 ? "\u2212" + (-c) : String(c); };
  const NS = "http://www.w3.org/2000/svg";
  const s = (tag, attrs, ...kids) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, v);
    kids.flat().forEach(k => k != null && el.append(k.nodeType ? k : document.createTextNode(k)));
    return el;
  };
  const tip = () => document.getElementById("tip");
  function showTip(evt, html) {
    const t = tip(); t.innerHTML = html; t.hidden = false;
    const r = t.getBoundingClientRect();
    let x = evt.clientX + 14, y = evt.clientY - r.height - 12;
    if (x + r.width > window.innerWidth - 8) x = evt.clientX - r.width - 14;
    if (y < 8) y = evt.clientY + 18;
    t.style.left = x + "px"; t.style.top = y + "px";
  }
  const hideTip = () => { tip().hidden = true; };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const d8 = iso => { const [y, m, d] = iso.split("-").map(Number); return { m: MON[m - 1], d }; };
  const fmtMin = m => { const hh = Math.floor(m / 60), mm = Math.round(m % 60); return hh ? `${hh}h${mm ? String(mm).padStart(2, "0") : ""}` : `${mm} min`; };

  function head(fig, title, sub) {
    fig.append(Object.assign(document.createElement("h3"), { textContent: title }));
    if (sub) fig.append(Object.assign(document.createElement("p"), { className: "sub", textContent: sub }));
  }
  function tableView(fig, cols, rows) {
    const det = document.createElement("details");
    det.innerHTML = `<summary>Show as a table</summary>`;
    const tb = document.createElement("table");
    tb.innerHTML = `<thead><tr>${cols.map(c => `<th class="${c.n ? "n" : ""}">${c.label}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((v, i) => `<td class="${cols[i].n ? "n" : ""}">${v}</td>`).join("")}</tr>`).join("")}</tbody>`;
    det.append(tb); fig.append(det);
  }
  function hitEvents(el, html, onClick) {
    el.addEventListener("pointerenter", e => showTip(e, html));
    el.addEventListener("pointermove", e => showTip(e, html));
    el.addEventListener("pointerleave", hideTip);
    if (onClick) { el.style.cursor = "pointer"; el.addEventListener("click", onClick); el.setAttribute("tabindex", "0"); el.setAttribute("role", "button");
      el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }); }
  }
  function xDays(g, days, x, y0, bw) {
    days.forEach((d, i) => {
      const dd = d8(d.date);
      const every = bw < 24 ? 7 : 2;
      const lab = i === 0 || dd.d === 1 ? `${dd.m} ${dd.d}` : (i % every === 0 && i > 1 && days.length - i > 1 ? String(dd.d) : "");
      if (lab) g.append(s("text", { x: x(i) + bw / 2, y: y0 + 16, "text-anchor": "middle" }, lab));
    });
  }

  /* 1. miles per day */
  function miles(T) {
    const fig = document.getElementById("chart-miles"); if (!fig) return;
    const days = T.days;
    head(fig, "Miles driven each day", `${T.stats.miles.toLocaleString()} miles in total. The longest days are Dec 29, from the cabin to Roanoke, and the run into Boston. Tap a bar to open that day.`);
    const W = cw(fig), narrow = W < 600, H = narrow ? 220 : 260, m = { t: 22, r: 8, b: 28, l: 34 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const max = Math.ceil(Math.max(...days.map(d => d.drive ? d.drive.mi : 0)) / 50) * 50;
    const step = iw / days.length, bw = Math.max(6, step - 8);
    const x = i => m.l + i * step + (step - bw) / 2, y = v => m.t + ih - v / max * ih;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Bar chart of miles driven per day" });
    const grid = s("g", { class: "grid" }), ax = s("g", { class: "ax" });
    for (let v = 0; v <= max; v += 100) {
      grid.append(s("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }));
      ax.append(s("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end" }, String(v)));
    }
    ax.append(s("text", { x: m.l - 6, y: m.t - 8, "text-anchor": "end" }, "mi"));
    svg.append(grid, ax);
    const bars = s("g");
    days.forEach((d, i) => {
      const dd = d8(d.date);
      if (d.drive) {
        const v = d.drive.mi, top = y(v), hgt = m.t + ih - top;
        const r = Math.min(4, bw / 2);
        const p = s("path", { class: "bar", fill: "#2F5E9E", d: `M${x(i)},${m.t + ih} V${top + r} Q${x(i)},${top} ${x(i) + r},${top} H${x(i) + bw - r} Q${x(i) + bw},${top} ${x(i) + bw},${top + r} V${m.t + ih} Z` });
        hitEvents(p, `<b>Day ${d.n}, ${dd.m} ${dd.d}</b>${d.drive.from} to ${d.drive.to}<br>${Math.round(v)} mi, ${fmtMin(d.drive.lo)} to ${fmtMin(d.drive.hi)}`, () => window.goDay(d.n));
        p.setAttribute("aria-label", `Day ${d.n}: ${Math.round(v)} miles, ${d.drive.from} to ${d.drive.to}`);
        bars.append(p);
        if (!narrow || v >= 260) bars.append(s("text", { class: "vlabel", x: x(i) + bw / 2, y: top - 5, "text-anchor": "middle" }, String(Math.round(v))));
      } else {
        const hit = s("rect", { x: x(i), y: m.t, width: bw, height: ih, fill: "transparent" });
        const label = d.fly ? "Flight day" : (d.tags || []).includes("disney") ? "Disneyland" : "No long drive";
        hitEvents(hit, `<b>Day ${d.n}, ${dd.m} ${dd.d}</b>${label}`, () => window.goDay(d.n));
        bars.append(hit);
        if (d.fly) bars.append(s("text", { class: "vlabel", x: x(i) + bw / 2, y: m.t + ih - 6, "text-anchor": "middle" }, "fly"));
      }
    });
    svg.append(bars);
    const xa = s("g", { class: "ax" }); xa.append(s("line", { x1: m.l, x2: W - m.r, y1: m.t + ih, y2: m.t + ih }));
    xDays(xa, days, x, m.t + ih, bw); svg.append(xa);
    fig.append(svg);
    tableView(fig, [{ label: "Day" }, { label: "Date" }, { label: "Drive" }, { label: "Miles", n: 1 }, { label: "Time", n: 1 }],
      days.filter(d => d.drive).map(d => { const dd = d8(d.date); return [d.n, `${dd.m} ${dd.d}`, `${d.drive.from} to ${d.drive.to}`, Math.round(d.drive.mi), `${fmtMin(d.drive.lo)}–${fmtMin(d.drive.hi)}`]; }));
  }

  /* 2. temperature dumbbells */
  function temps(T) {
    const fig = document.getElementById("chart-temp"); if (!fig) return;
    const days = T.days.filter(d => d.wx);
    head(fig, "Typical high and low where we sleep each night", "Long-term averages, in °F on the left and °C on the right; the dashed line is freezing (32°F, 0°C). It gets colder almost every day after Christmas. Boston is the coldest stop.");
    const lg = document.createElement("div"); lg.className = "legend";
    lg.innerHTML = `<span><i style="background:#C2661A"></i>Typical high</span><span><i style="background:#2F5E9E"></i>Typical low</span>`;
    fig.append(lg);
    const W = cw(fig), narrow = W < 600, H = narrow ? 240 : 280, m = { t: 30, r: 34, b: 28, l: 34 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const lo = 8, hi = 75;
    const step = iw / days.length, bw = step;
    const x = i => m.l + i * step, cx = i => x(i) + step / 2, y = v => m.t + ih - (v - lo) / (hi - lo) * ih;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Typical high and low temperature per night of the trip" });
    const grid = s("g", { class: "grid" }), ax = s("g", { class: "ax" });
    for (let v = 20; v <= 70; v += 10) {
      grid.append(s("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }));
      ax.append(s("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end" }, `${v}°${v === 70 ? "F" : ""}`));
    }
    for (let c = -10; c <= 20; c += 5) ax.append(s("text", { x: W - m.r + 6, y: y(c * 9 / 5 + 32) + 4, "text-anchor": "start" }, `${toC(c * 9 / 5 + 32)}°${c === 20 ? "C" : ""}`));
    grid.append(s("line", { x1: m.l, x2: W - m.r, y1: y(32), y2: y(32), "stroke-dasharray": "4 4", stroke: "#9AA7B0" }));
    svg.append(grid, ax);
    const g = s("g");
    let prevStop = null;
    const la = i => (narrow && i === 0 ? "start" : "middle"), lx = i => (narrow && i === 0 ? x(0) + 1 : cx(i));
    days.forEach((d, i) => {
      g.append(s("line", { x1: cx(i), x2: cx(i), y1: y(d.wx.lo), y2: y(d.wx.hi), stroke: "#B9C2C8", "stroke-width": 2 }));
      g.append(s("circle", { cx: cx(i), cy: y(d.wx.hi), r: 5.5, fill: "#C2661A", stroke: "#fff", "stroke-width": 2 }));
      g.append(s("circle", { cx: cx(i), cy: y(d.wx.lo), r: 5.5, fill: "#2F5E9E", stroke: "#fff", "stroke-width": 2 }));
      if (d.stop !== prevStop && (!narrow || ["la", "smokies", "boston"].includes(d.stop))) {
        if (!(narrow && d.stop === "boston")) {
          g.append(s("text", { class: "vlabel", x: lx(i), y: y(d.wx.hi) - 11, "text-anchor": la(i) }, `${d.wx.hi}°F`));
          g.append(s("text", { class: "vlabel c", x: lx(i), y: y(d.wx.hi) - 24, "text-anchor": la(i) }, `${toC(d.wx.hi)}°C`));
        }
        g.append(s("text", { class: "vlabel", x: lx(i), y: y(d.wx.lo) + 19, "text-anchor": la(i) }, `${d.wx.lo}°F`));
        g.append(s("text", { class: "vlabel c", x: lx(i), y: y(d.wx.lo) + 32, "text-anchor": la(i) }, `${toC(d.wx.lo)}°C`));
      }
      prevStop = d.stop;
      const dd = d8(d.date);
      const hit = s("rect", { x: x(i), y: m.t, width: bw, height: ih, fill: "transparent" });
      hitEvents(hit, `<b>${dd.m} ${dd.d}: ${d.wxWhere}</b>High ${d.wx.hi}°F (${toC(d.wx.hi)}°C), low ${d.wx.lo}°F (${toC(d.wx.lo)}°C)${d.wx.cond ? "<br>" + d.wx.cond : ""}`, () => window.goDay(d.n));
      g.append(hit);
    });
    svg.append(g);
    const xa = s("g", { class: "ax" }); xa.append(s("line", { x1: m.l, x2: W - m.r, y1: m.t + ih, y2: m.t + ih }));
    xDays(xa, days, i => x(i), m.t + ih, bw); svg.append(xa);
    fig.append(svg);
    const seen = new Set();
    tableView(fig, [{ label: "Where" }, { label: "Nights" }, { label: "High", n: 1 }, { label: "Low", n: 1 }, { label: "Usually" }],
      days.filter(d => !seen.has(d.stop) && seen.add(d.stop)).map(d => [d.wxWhere, T.stops.find(s => s.id === d.stop).when, `${d.wx.hi}°F (${toC(d.wx.hi)}°C)`, `${d.wx.lo}°F (${toC(d.wx.lo)}°C)`, d.wx.cond || ""]));
  }

  /* 3. daylight */
  function daylight(T) {
    const fig = document.getElementById("chart-light"); if (!fig) return;
    const stops = Object.fromEntries(T.stops.map(x => [x.id, x]));
    const pts = T.days.map(d => { const st = stops[d.stop]; const r = Sun.sunTimes(d.date, st.lat, st.lon, st.tz); return { d, v: r.daylight, set: r.set, where: st.short || st.name }; });
    const minP = pts.reduce((a, b) => (b.v < a.v ? b : a)), maxP = pts.reduce((a, b) => (b.v > a.v ? b : a));
    head(fig, "Hours of daylight", `From ${maxP.v.toFixed(1)} hours in ${maxP.where} to ${minP.v.toFixed(1)} in ${minP.where}. Plan drives to finish before dark.`);
    const W = cw(fig), H = 240, m = { t: 22, r: 14, b: 28, l: 34 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const lo = 8.8, hi = 10.6;
    const x = i => m.l + i / (pts.length - 1) * iw, y = v => m.t + ih - (v - lo) / (hi - lo) * ih;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Line chart of daylight hours per day" });
    const grid = s("g", { class: "grid" }), ax = s("g", { class: "ax" });
    for (let v = 9; v <= 10.5; v += 0.5) {
      grid.append(s("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }));
      ax.append(s("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end" }, `${v}h`));
    }
    svg.append(grid, ax);
    svg.append(s("path", { d: pts.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.v)}`).join(""), fill: "none", stroke: "#0D6B4F", "stroke-width": 2, "stroke-linejoin": "round" }));
    [minP, maxP].forEach(p => {
      const i = pts.indexOf(p);
      svg.append(s("circle", { cx: x(i), cy: y(p.v), r: 4.5, fill: "#0D6B4F", stroke: "#fff", "stroke-width": 2 }));
      svg.append(s("text", { class: "vlabel", x: Math.min(Math.max(x(i), m.l + 40), W - m.r - 40), y: y(p.v) + (p === minP ? 18 : -9), "text-anchor": "middle" }, `${p.where} ${p.v.toFixed(1)}h`));
    });
    // crosshair
    const cross = s("line", { y1: m.t, y2: m.t + ih, stroke: "#17212B", "stroke-width": 1, visibility: "hidden" });
    const dot = s("circle", { r: 4.5, fill: "#0D6B4F", stroke: "#fff", "stroke-width": 2, visibility: "hidden" });
    svg.append(cross, dot);
    const hit = s("rect", { x: m.l, y: m.t, width: iw, height: ih, fill: "transparent" });
    hit.addEventListener("pointermove", e => {
      const r = svg.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width * W;
      const i = Math.max(0, Math.min(pts.length - 1, Math.round((px - m.l) / iw * (pts.length - 1))));
      const p = pts[i]; cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
      dot.setAttribute("cx", x(i)); dot.setAttribute("cy", y(p.v)); dot.setAttribute("visibility", "visible");
      const dd = d8(p.d.date);
      showTip(e, `<b>${dd.m} ${dd.d}: ${p.where}</b>${Math.floor(p.v)}h ${Math.round(p.v % 1 * 60)}m of daylight<br>Sunset ${Sun.fmt(p.set)}`);
    });
    hit.addEventListener("pointerleave", () => { hideTip(); cross.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); });
    svg.append(hit);
    const xa = s("g", { class: "ax" }); xa.append(s("line", { x1: m.l, x2: W - m.r, y1: m.t + ih, y2: m.t + ih }));
    [0, 7, 14, 22].forEach(i => { const dd = d8(pts[i].d.date); xa.append(s("text", { x: x(i), y: m.t + ih + 16, "text-anchor": i === 0 ? "start" : i === 22 ? "end" : "middle" }, `${dd.m} ${dd.d}`)); });
    svg.append(xa);
    fig.append(svg);
  }

  /* 4. nights per place */
  function nights(T) {
    const fig = document.getElementById("chart-split"); if (!fig) return;
    const rows = T.strip.filter(r => r.nights > 0).map(r => ({ name: r.label || T.stops.find(s => s.id === r.stop).name, n: r.nights, day: r.day }));
    head(fig, "Nights in each place", "Two or more nights in every big stop; one night only in the small towns between.");
    const W = cw(fig), rowH = 26, m = { t: 4, r: 30, b: 4, l: 104 };
    const H = m.t + m.b + rows.length * rowH;
    const max = Math.max(...rows.map(r => r.n));
    const x = v => m.l + v / max * (W - m.l - m.r);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Bar chart of nights per place" });
    rows.forEach((r, i) => {
      const yy = m.t + i * rowH;
      svg.append(s("text", { x: m.l - 8, y: yy + 15, "text-anchor": "end", class: "vlabel", style: "font-size:12px;fill:#17212B" }, r.name));
      const w = x(r.n) - m.l, rad = 4;
      const p = s("path", { class: "bar", fill: "#2F5E9E", d: `M${m.l},${yy + 4} H${m.l + w - rad} Q${m.l + w},${yy + 4} ${m.l + w},${yy + 4 + rad} V${yy + 18 - rad} Q${m.l + w},${yy + 18} ${m.l + w - rad},${yy + 18} H${m.l} Z` });
      hitEvents(p, `<b>${r.name}</b>${r.n} night${r.n > 1 ? "s" : ""}`, () => window.goDay(r.day));
      svg.append(p, s("text", { class: "vlabel", x: m.l + w + 6, y: yy + 15 }, String(r.n)));
    });
    fig.append(svg);
  }

  function cw(fig) { const st = getComputedStyle(fig); return Math.max(300, Math.round(fig.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight))); }
  function renderAll(T) { ["chart-miles", "chart-temp", "chart-light", "chart-split"].forEach(id => { const f = document.getElementById(id); if (f) f.innerHTML = ""; }); miles(T); temps(T); daylight(T); nights(T); }
  window.Charts = { render(T) {
    renderAll(T);
    let lastW = window.innerWidth, t = 0;
    window.addEventListener("resize", () => { if (Math.abs(window.innerWidth - lastW) < 40) return; lastW = window.innerWidth; clearTimeout(t); t = setTimeout(() => renderAll(T), 200); });
  } };
})();
