/* Winter road trip, map-first. Reads window.TRIP (data/trip.js). */
(function () {
  "use strict";
  const toC = f => { const c = Math.round((f - 32) * 5 / 9); return c < 0 ? "\u2212" + (-c) : String(c); };
  const T = window.TRIP;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else if (k === "style") el.setAttribute("style", v);
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
    return el;
  };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isPhone = () => window.matchMedia("(max-width: 860px)").matches;
  const stopById = Object.fromEntries(T.stops.map(s => [s.id, s]));
  const placeIndex = {};
  T.stops.forEach(s => (s.places || []).forEach(p => { placeIndex[p.id] = Object.assign({ stop: s.id }, p); }));
  const credit = id => T.credits[id] || null;
  const img = (id, size) => `img/${id}${size === "s" ? "-s" : ""}.jpg`;
  const bg = (id, size) => id ? `background-image:url('${img(id, size || "s")}')` : null;
  const fmtMin = m => { const hh = Math.floor(m / 60), mm = Math.round(m % 60); return hh ? `${hh}h${mm ? String(mm).padStart(2, "0") : ""}` : `${mm} min`; };
  const dateObj = iso => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const short = iso => { const d = dateObj(iso); return `${MON[d.getMonth()]} ${d.getDate()}`; };
  const withDow = iso => { const d = dateObj(iso); return `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`; };
  const humanDate = v => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? short(v) : v);
  const t12 = s => {
    const [H, M] = s.split(":").map(Number); const ap = H >= 12 && H < 24 ? "pm" : "am"; const hh = ((H + 11) % 12) + 1;
    return `${hh}${M ? ":" + String(M).padStart(2, "0") : ""}${ap}`;
  };
  const firstClause = s => s.split("; ")[0];
  const firstSentence = (s, max = 170) => {
    if (!s) return "";
    const m = s.match(/^.*?[.!?](\s|$)/); let out = (m ? m[0] : s).trim();
    if (out.length > max) out = out.slice(0, max).replace(/\s+\S*$/, "") + "...";
    return out;
  };
  const kindLabel = k => ({ sight: "Sight", food: "Food", drink: "Drinks", hotel: "Where to stay", event: "Event", walk: "Walk", park: "Park", shop: "Shopping" }[k] || "Place");
  const wayLabel = k => ({ lunch: "Lunch", view: "Stop", gas: "Gas", photo: "Photo" }[k] || "Stop");

  const N = T.days.length;
  let cur = -1;           // 0 = overview, 1..N = day
  let view = "map";

  // per-day derived data
  const baseOf = d => stopById[d.stop].base;
  const dayPlaces = d => {
    const seen = new Map(), base = baseOf(d).id;
    (d.slots || []).forEach(sl => {
      const p = sl.place && placeIndex[sl.place];
      if (p && p.id !== base && !seen.has(p.id)) seen.set(p.id, seen.size + 1);
    });
    return seen; // id -> number
  };
  const placeFirstDay = {};
  T.days.forEach(d => (d.slots || []).forEach(sl => { if (sl.place && !(sl.place in placeFirstDay)) placeFirstDay[sl.place] = d.n; }));
  const dayThumb = d => d.photos[0] || stopById[d.stop].photo;
  const isStar = d => (d.tags || []).some(t => ["xmas", "nye", "disney"].includes(t));

  function today() {
    const q = new URLSearchParams(location.search).get("today");
    const d = q ? dateObj(q) : new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  /* ================= rail of days ================= */
  function initRail() {
    const rail = $("#rail");
    rail.append(h("div", { class: "rg" }, h("span", { class: "rg-name", "aria-hidden": "true" }, "Trip"),
      h("div", { class: "rg-days" }, h("button", { type: "button", class: "rd rd-over", "data-n": 0, onclick: () => go(0), "aria-label": "Trip overview" }, h("span", null, "Overview")))));
    let group = null, last = null;
    T.days.forEach(d => {
      if (d.stop !== last) {
        const s = stopById[d.stop];
        const days = h("div", { class: "rg-days" });
        group = h("div", { class: "rg" }, h("button", { type: "button", class: "rg-name", onclick: () => go(d.n) }, s.short), days);
        rail.append(group); last = d.stop;
      }
      const cls = ["rd"]; if (d.drive) cls.push("drive"); if (d.fly) cls.push("fly"); if (isStar(d)) cls.push("star");
      const dt = dateObj(d.date);
      $(".rg-days", group).append(h("button", {
        type: "button", class: cls.join(" "), "data-n": d.n, style: bg(dayThumb(d)), onclick: () => go(d.n),
        "aria-label": `Day ${d.n}, ${withDow(d.date)}: ${d.title}`
      }, h("span", null, h("b", null, String(dt.getDate())), MON[dt.getMonth()])));
    });
  }
  function updateRail() {
    $$("#rail [data-n]").forEach(b => { const on = +b.dataset.n === cur; b.classList.toggle("on", on); if (on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
    const on = $(`#rail [data-n="${cur}"]`);
    if (on) {
      const rail = $("#rail"), r = on.getBoundingClientRect(), rr = rail.getBoundingClientRect();
      const target = rail.scrollLeft + (r.left - rr.left) - rr.width / 2 + r.width / 2;
      rail.scrollTo({ left: target, behavior: reduceMotion ? "auto" : "smooth" });
    }
  }

  /* ================= photo carousel ================= */
  function carousel(ids, list) {
    ids = ids.filter(credit);
    if (!ids.length) return null;
    const track = h("div", { class: "cp-track" });
    const dots = h("div", { class: "cp-dots", "aria-hidden": "true" }, ids.map((_, i) => h("i", { class: i === 0 ? "on" : null })));
    ids.forEach((id, i) => {
      const c = credit(id);
      track.append(h("button", { type: "button", onclick: () => openLb(list || ids, (list || ids).indexOf(id)), "aria-label": `Enlarge photo: ${c.alt || ""}` },
        h("img", { src: img(id), alt: c.alt || "", loading: i ? "lazy" : null, decoding: "async" }),
        h("span", { class: "cp-cap" }, c.alt || "")));
    });
    const wrap = h("div", { class: "car-photos" }, track, ids.length > 1 ? dots : null);
    if (ids.length > 1) {
      const step = dir => track.scrollBy({ left: dir * track.clientWidth, behavior: reduceMotion ? "auto" : "smooth" });
      wrap.append(h("button", { type: "button", class: "cp-arrow l", "aria-label": "Previous photo", onclick: () => step(-1) }, "‹"),
        h("button", { type: "button", class: "cp-arrow r", "aria-label": "Next photo", onclick: () => step(1) }, "›"));
      track.addEventListener("scroll", () => {
        const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
        $$("i", dots).forEach((d, k) => d.classList.toggle("on", k === i));
      }, { passive: true });
    }
    return wrap;
  }

  /* ================= photo pane (three-pane layout) ================= */
  let pane = { list: [], at: 0 };
  function photoSet(d) {
    const ids = [];
    const add = id => { if (id && credit(id) && !ids.includes(id)) ids.push(id); };
    if (!d) { ["hero-road", "road-winter-highway", "road-blue-ridge", "road-mississippi"].forEach(add); return ids; }
    const s = stopById[d.stop];
    d.photos.forEach(add);
    if (ids.length < 2) { add(s.photo); s.gallery.forEach(add); }
    return ids;
  }
  function renderPane(d) {
    pane = { list: photoSet(d), at: 0 };
    drawPane();
  }
  function drawPane() {
    const box = $("#photos"); box.innerHTML = "";
    const L = pane.list, two = [L[pane.at], L[pane.at + 1] || (L.length > 2 ? L[0] : null)].filter(Boolean);
    two.forEach(id => {
      const c = credit(id);
      box.append(h("button", { type: "button", class: "ph", onclick: () => openLb(L, L.indexOf(id)), "aria-label": `Enlarge photo: ${c.alt || ""}` },
        h("img", { src: img(id), alt: c.alt || "", decoding: "async" }), h("span", { class: "ph-cap" }, c.alt || "")));
    });
    if (L.length > 2) {
      const pages = Math.ceil(L.length / 2), pg = Math.floor(pane.at / 2) + 1;
      const move = dir => { pane.at = ((pg - 1 + dir + pages) % pages) * 2; drawPane(); };
      box.append(h("div", { class: "ph-nav" },
        h("button", { type: "button", "aria-label": "Previous photos", onclick: () => move(-1) }, "\u2039"),
        h("span", null, `${pg} of ${pages}`),
        h("button", { type: "button", "aria-label": "More photos", onclick: () => move(1) }, "\u203A")));
    }
  }

  /* ================= panel: overview ================= */
  function renderOverview() {
    const p = $("#panel"); p.innerHTML = "";
    const now = today(), start = dateObj(T.start), end = dateObj(T.end);
    const left = Math.round((start - now) / 864e5);
    let count = null;
    if (left > 1) count = `${left} days to go`;
    else if (left === 1) count = "Starts tomorrow";
    else if (now <= end) count = `Today is day ${Math.round((now - start) / 864e5) + 1}`;
    const hc = credit(T.hero.photo);
    p.append(h("div", { class: "card" },
      h("div", { class: "ov-hero" },
        hc ? h("img", { src: img(T.hero.photo), alt: hc.alt || "" }) : null,
        count ? h("span", { class: "count" }, count) : null,
        h("div", { class: "in" }, h("h1", null, "Nashville to Boston, the long way round"),
          h("p", null, `December 18 to January 9: LA first, then ${T.stats.miles.toLocaleString()} miles by car`))),
      h("div", { class: "ov-stats" },
        [[T.stats.days, "days"], [T.stats.miles.toLocaleString(), "miles"], [T.stops.length, "stops"], [`${T.stats.states}+DC`, "states"]]
          .map(([v, l]) => h("div", null, h("b", null, String(v)), h("span", null, l)))),
      h("p", { class: "ov-help" }, "Pick a stop, tap a day in the strip, or tap a photo pin on the map."),
      h("ol", { class: "stops" }, T.stops.map((s, i) => {
        const nd = T.days.filter(d => d.stop === s.id).length;
        const nights = s.id === "boston" ? nd - 1 : nd;
        return h("li", null, h("button", { type: "button", onclick: () => go(s.firstDay) },
          h("span", { class: "ix" }, String(i + 1)),
          h("img", { src: img(s.photo, "s"), alt: "", loading: "lazy" }),
          h("span", null, h("b", null, s.short), h("span", { class: "m" }, `${short(T.days[s.firstDay - 1].date)}, ${nights} night${nights === 1 ? "" : "s"}`), h("span", { class: "tg" }, s.tag))));
      }))));
  }

  /* ================= panel: one day ================= */
  function renderDay(d) {
    const p = $("#panel"); p.innerHTML = "";
    const s = stopById[d.stop];
    const nums = dayPlaces(d);
    const allPhotos = d.photos.length ? d.photos : [s.photo];
    const head = h("div", { class: "card-head" });
    const body = h("div", { class: "card-body" });
    const card = h("article", { class: "card day", "aria-label": `Day ${d.n}` }, carousel(allPhotos), head, body);

    // sign
    let sign;
    if (d.drive) {
      sign = h("div", { class: "gsign" }, h("span", { class: "tab" }, `Day ${d.n}, ${withDow(d.date)}`),
        h("span", { class: "row" }, h("span", { class: "big" }, d.drive.to.replace(/^the /, "").replace(/^./, c => c.toUpperCase())), h("span", { class: "mi" }, `${Math.round(d.drive.mi)} mi`)),
        h("span", { class: "small" }, `From ${d.drive.from}, ${fmtMin(d.drive.lo)} to ${fmtMin(Math.round(d.drive.hi / 5) * 5)} at the wheel`));
    } else {
      sign = h("div", { class: "gsign" }, h("span", { class: "tab" }, `Day ${d.n}, ${withDow(d.date)}`),
        h("span", { class: "big" }, s.short),
        h("span", { class: "small" }, d.fly ? (d.n === 1 ? "By air" : d.n === N ? "Two flights home" : "By air from Burbank") : (d.sign && d.sign.small) || s.tag));
    }
    head.append(sign, h("h2", null, d.title), d.cap ? h("p", { class: "cap" }, d.cap) : null);

    // chips: weather, sunset, tonight
    const sun = Sun.sunTimes(d.date, s.lat, s.lon, s.tz);
    const chips = h("ul", { class: "chips" },
      h("li", null, `${d.wx.hi}° / ${d.wx.lo}°F (${toC(d.wx.hi)}° / ${toC(d.wx.lo)}°C)`),
      h("li", null, `Sunset ${Sun.fmt(sun.set)}`));
    if (d.stay) chips.append(h("li", null, `Tonight: ${d.stay.name}`, d.stay.status === "tobook" ? h("span", { class: "tobook" }, "To book") : null, d.stay.status === "booked" ? h("span", { class: "booked" }, "Booked") : null));
    else chips.append(h("li", null, "Flights home tonight"));
    body.append(chips);
    if (d.warn) body.append(h("p", { class: "warn" }, d.warn));

    // on the way
    if (d.drive && d.drive.stops && d.drive.stops.length) {
      const near = x => [...nums.keys()].map(id => placeIndex[id]).find(p => Math.abs(p.lon - x.lon) < 0.01 && Math.abs(p.lat - x.lat) < 0.01);
      body.append(h("h3", { class: "sec-h" }, "On the way"),
        h("ul", { class: "way" }, d.drive.stops.map((x, k) => near(x) ? h("li", { tabindex: "0", role: "button", onclick: () => focusPlace(near(x).id), onkeydown: e => { if (e.key === "Enter") focusPlace(near(x).id); } },
          h("span", { class: `k kd-${x.kind || "stop"}` }, wayLabel(x.kind)), h("span", null, x.name.split(",")[0].replace(/ \(alternative\)/, " (or)")), h("span", { class: "num" }, String(nums.get(near(x).id)))) : h("li", { tabindex: "0", role: "button", onclick: () => focusWay(k), onkeydown: e => { if (e.key === "Enter") focusWay(k); } },
          h("span", { class: `k kd-${x.kind || "stop"}` }, wayLabel(x.kind)), h("span", null, x.name.split(",")[0].replace(/ \(alternative\)/, " (or)"))))));
    }

    // plan
    body.append(h("h3", { class: "sec-h" }, "The plan"));
    const ol = h("ol", { class: "plan" });
    (d.slots || []).forEach(sl => {
      const pl = sl.place && placeIndex[sl.place];
      const n = pl ? nums.get(pl.id) : null;
      const atBase = pl && pl.id === s.base.id;
      const isDrive = /^Drive\b|^Morning flight/.test(sl.what);
      const li = h("li", { class: `${pl ? "go" : ""} ${isDrive ? "drv" : ""}`, title: sl.what + (sl.note ? `. ${sl.note}` : "") },
        h("span", { class: "t" }, t12(sl.time)),
        h("span", { class: "w" }, firstClause(sl.what), sl.go ? h("small", { class: "how" }, h("b", null, sl.go.match(/^\w+/)[0]), sl.go.replace(/^\w+/, "")) : null),
        n ? h("span", { class: "num", "aria-hidden": "true" }, String(n)) : atBase ? h("span", { class: "num home", "aria-hidden": "true", title: "Our hotel" }, "H") : h("span"));
      if (pl) {
        li.tabIndex = 0; li.setAttribute("role", "button"); li.setAttribute("aria-label", `${t12(sl.time)}: ${firstClause(sl.what)}. Show on the map.`);
        li.onclick = () => focusPlace(pl.id); li.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); focusPlace(pl.id); } };
      }
      ol.append(li);
    });
    body.append(ol);

    // photo stops and car notes
    if (d.guide) {
      const g = d.guide;
      const ph = h("details", { class: "more guide", open: true }, h("summary", null, "Photo stops"));
      ph.append(h("ul", { class: "shots" }, g.photos.map(x => h("li", null,
        h("button", { type: "button", onclick: () => focusPlace(x.place) }, placeIndex[x.place].name.split(",")[0]), h("span", { class: "st" }, x.time), h("p", null, x.text)))));
      const car = h("details", { class: "more guide", open: true }, h("summary", null, "Our car"));
      car.append(h("ul", null, g.car.map(x => h("li", null, x))), h("p", null, h("a", { href: g.link.href, target: "_blank", rel: "noopener" }, g.link.label)));
      body.append(h("p", { class: "pdf" }, h("a", { href: g.pdf.href, target: "_blank", rel: "noopener" }, g.pdf.label), h("span", null, g.pdf.note)), ph, car);
    }

    // book ahead
    const book = [...nums.keys()].map(id => placeIndex[id]).filter(p => p.book && p.book !== "none" && p.book_by);
    if (book.length) {
      body.append(h("h3", { class: "sec-h" }, "Book ahead"),
        h("ul", { class: "chips" }, book.map(p => h("li", null, h("span", { class: "tobook" }, "To book"), `${p.name.split(" (")[0]}, by ${humanDate(p.book_by)}`))));
    }

    // about the stop, folded
    const more = h("details", { class: "more" }, h("summary", null, `More about ${s.short}`));
    if (s.facts && s.facts.length) more.append(h("ul", null, s.facts.slice(0, 3).map(f => h("li", null, f))));
    const groups = [["Sights", p => ["sight", "walk", "park", "event", "shop"].includes(p.kind)], ["Food and drink", p => ["food", "drink"].includes(p.kind)], ["Where to stay", p => p.kind === "hotel"]];
    groups.forEach(([label, f]) => {
      const ps = s.places.filter(f);
      if (!ps.length) return;
      more.append(h("h4", null, label), h("ul", { class: "pl" }, ps.map(p => h("li", null, h("button", { type: "button", onclick: () => focusPlace(p.id, true) }, p.name.split(" (")[0])))));
    });
    body.append(more);

    // pager
    const prev = T.days[d.n - 2], next = T.days[d.n];
    body.append(h("div", { class: "pager" },
      h("button", { type: "button", onclick: () => go(d.n - 1) }, h("span", null, prev ? `Day ${prev.n}, ${short(prev.date)}` : "Back to"), h("b", null, prev ? stopById[prev.stop].short : "Overview")),
      h("button", { type: "button", class: "nx", disabled: !next ? true : null, onclick: () => go(d.n + 1) }, h("span", null, next ? `Day ${next.n}, ${short(next.date)}` : ""), h("b", null, next ? stopById[next.stop].short : ""))));
    p.append(card);
  }

  /* ================= navigation ================= */
  function go(n, opts = {}) {
    n = Math.max(0, Math.min(N, n));
    if (view !== "map") closeView(true);
    if (n === cur && !opts.force) { if (exploreMode) setExplore(false); return; }
    cur = n;
    if (n === 0) renderOverview(); else renderDay(T.days[n - 1]);
    renderPane(n ? T.days[n - 1] : null);
    $("#panel").scrollTop = 0;
    if ($("#app").classList.contains("compact")) { $("#app").classList.remove("compact"); if (map) setTimeout(() => map.resize(), 30); }
    updateRail(); updateBar();
    if (!opts.noHash) history.replaceState(null, "", n ? `#day-${n}` : "#overview");
    if (exploreMode) setExplore(false); else applyMap();
  }
  window.goDay = n => go(n);
  function updateBar() {
    $("#dn-cur").textContent = cur ? `Day ${cur}, ${short(T.days[cur - 1].date)}: ${stopById[T.days[cur - 1].stop].short}` : "Overview";
    $("#dn-prev").disabled = cur === 0; $("#dn-next").disabled = cur === N;
  }
  function initNav() {
    $("#brand").onclick = () => go(0);
    $("#dn-prev").onclick = () => go(cur - 1);
    $("#dn-next").onclick = () => go(cur + 1);
    $$("[data-view]").forEach(b => b.addEventListener("click", () => b.dataset.view === "map" ? closeView() : openView(b.dataset.view)));
    $$(".view .back").forEach(b => { b.onclick = () => closeView(); });
    document.addEventListener("keydown", e => {
      if (!$("#lightbox").hidden || e.altKey || e.metaKey || e.ctrlKey) return;
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
      if (e.key === "Escape" && view !== "map") { closeView(); return; }
      if (view !== "map") return;
      if (e.key === "ArrowRight") { e.preventDefault(); go(cur + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(cur - 1); }
    });
    // phone: shrink the map while reading a long day
    const panel = $("#panel"), app = $("#app");
    panel.addEventListener("scroll", () => {
      if (!isPhone()) return;
      const c = app.classList.contains("compact");
      if (!c && panel.scrollTop > 90 && panel.scrollHeight - panel.clientHeight > 320) { app.classList.add("compact"); if (map) setTimeout(() => map.resize(), 30); }
      else if (c && panel.scrollTop < 4) { app.classList.remove("compact"); if (map) setTimeout(() => map.resize(), 30); }
    }, { passive: true });
    window.addEventListener("hashchange", route);
    window.addEventListener("popstate", route);
  }
  const VIEWS = ["calendar", "photos", "numbers", "budget", "book"];
  let chartsDone = false;
  function openView(name) {
    if (!VIEWS.includes(name)) return;
    VIEWS.forEach(v => { $(`#view-${v}`).hidden = v !== name; });
    view = name;
    $$("[data-view]").forEach(b => b.classList.toggle("on", b.dataset.view === name));
    if (name === "numbers" && !chartsDone && window.Charts) { chartsDone = true; requestAnimationFrame(() => Charts.render(T)); }
    $(`#view-${name}`).scrollTop = 0;
    if (location.hash !== `#${name}`) history.pushState(null, "", `#${name}`);
    const h1 = $(`#view-${name} h1`); h1.setAttribute("tabindex", "-1"); h1.focus({ preventScroll: true });
  }
  function closeView(silent) {
    VIEWS.forEach(v => { $(`#view-${v}`).hidden = true; });
    view = "map";
    $$("[data-view]").forEach(b => b.classList.toggle("on", b.dataset.view === "map"));
    if (!silent) history.replaceState(null, "", cur ? `#day-${cur}` : "#overview");
    if (map) setTimeout(() => map.resize(), 0);
  }
  function route() {
    const hsh = location.hash.slice(1);
    if (VIEWS.includes(hsh)) { if (cur < 0) go(startDay(), { noHash: true }); openView(hsh); return; }
    const m = hsh.match(/^day-(\d+)$/);
    if (view !== "map") closeView(true);
    if (m) go(+m[1], { noHash: true });
    else if (hsh === "overview") go(0, { noHash: true });
    else if (cur < 0) go(startDay(), { noHash: true });
  }
  function startDay() {
    const now = today(), start = dateObj(T.start), end = dateObj(T.end);
    return now >= start && now <= end ? Math.round((now - start) / 864e5) + 1 : 0;
  }

  /* ================= map ================= */
  let map = null, mapReady = false, exploreMode = false;
  const legGeo = {};
  const stopMarkers = {};      // id -> {m, el}
  let dayMarkers = [];         // numbered + waypoint markers for the current day
  const exploreMarkers = [];   // all places
  let carMarker = null, anim = 0;
  const exploreKinds = { sights: true, food: true, hotels: true, events: true };
  const kindGroup = k => (["food", "drink"].includes(k) ? "food" : k === "hotel" ? "hotels" : k === "event" ? "events" : "sights");

  const fc = feats => ({ type: "FeatureCollection", features: feats });
  const line = (coords, props) => ({ type: "Feature", properties: props || {}, geometry: { type: "LineString", coordinates: coords } });
  function arc(a, b, n = 64) {
    const out = [];
    for (let i = 0; i <= n; i++) { const t = i / n; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + Math.sin(Math.PI * t) * 3.2]); }
    return out;
  }
  const bbox = pts => {
    let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
    pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    return [[x0, y0], [x1, y1]];
  };
  const pad = () => isPhone() ? { top: 52, bottom: 40, left: 40, right: 70 } : { top: 70, bottom: 50, left: 60, right: 60 };

  function initMap() {
    if (!window.maplibregl) { $("#map-fallback").hidden = false; return; }
    T.routes.features.forEach(f => { legGeo[f.properties.id] = f.geometry.coordinates; });
    try {
      map = new maplibregl.Map({
        container: "map", style: "https://tiles.openfreemap.org/styles/positron",
        bounds: T.mapBounds, fitBoundsOptions: { padding: 30 },
        attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false
      });
    } catch (e) { $("#map-fallback").hidden = false; return; }
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    map.on("load", () => {
      tintBasemap();
      const at = $(".maplibregl-ctrl-attrib"); if (at) at.classList.remove("maplibregl-compact-show");
      map.addSource("legs-all", { type: "geojson", data: T.routes });
      map.addSource("flight", { type: "geojson", data: fc([line(arc(T.flight.from, T.flight.to))]) });
      map.addSource("done", { type: "geojson", data: fc([]) });
      map.addSource("current", { type: "geojson", data: fc([]) });
      map.addLayer({ id: "flight", type: "line", source: "flight", paint: { "line-color": "#5E6A72", "line-width": 1.8, "line-dasharray": [2, 2.5] } });
      map.addLayer({ id: "legs-casing", type: "line", source: "legs-all", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 7, "line-opacity": .9 } });
      map.addLayer({ id: "legs-all", type: "line", source: "legs-all", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#9DB3D1", "line-width": 3.5 } });
      map.addLayer({ id: "done", type: "line", source: "done", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#5F84B8", "line-width": 4 } });
      map.addLayer({ id: "current", type: "line", source: "current", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#2F5E9E", "line-width": 6 } });
      addStopMarkers();
      const carEl = h("div", { class: "car", html: `<svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="12" fill="#F2B705" stroke="#17212B" stroke-width="2"/><path d="M15 7l5 13-5-3-5 3z" fill="#17212B"/></svg>` });
      carMarker = new maplibregl.Marker({ element: carEl, rotationAlignment: "map" }).setLngLat(T.mapStart);
      mapReady = true;
      if (exploreMode) setExplore(true); else applyMap(true);
    });
  }
  function tintBasemap() {
    const set = (id, prop, val) => { if (map.getLayer(id)) try { map.setPaintProperty(id, prop, val); } catch (e) { /* no such paint */ } };
    set("background", "background-color", "#F3F4F0");
    set("water", "fill-color", "#CFDCE6");
    map.getStyle().layers.forEach(l => {
      if (l.type === "fill" && /park|wood|forest|grass/.test(l.id)) set(l.id, "fill-color", "#DCE6DA");
      if (l.type === "symbol" && /poi/.test(l.id)) map.setLayoutProperty(l.id, "visibility", "none");
    });
  }
  function addStopMarkers() {
    T.stops.forEach(s => {
      const lab = h("span", { class: "pm-lab" }, s.short);
      const el = h("button", { class: "pm", type: "button", style: bg(s.photo), "aria-label": `${s.short}`, onclick: e => {
        e.stopPropagation();
        if (cur > 0 && T.days[cur - 1].stop === s.id && !exploreMode) openBase(s); else go(s.firstDay);
      } }, lab);
      const m = new maplibregl.Marker({ element: el }).setLngLat([s.base.lon, s.base.lat]).addTo(map);
      stopMarkers[s.id] = { m, el, lab };
    });
  }
  let basePopup = null;
  function openBase(s) {
    if (basePopup) basePopup.remove();
    const p = s.base.id ? placeIndex[s.base.id] : { id: "home", name: "Home in LA", kind: "hotel", desc: "Where we sleep for the five LA nights." };
    basePopup = new maplibregl.Popup({ offset: 30, maxWidth: "260px", anchor: "bottom" }).setLngLat([s.base.lon, s.base.lat]).setDOMContent(popupFor(p, "Where we sleep")).addTo(map);
  }
  function clearDayMarkers() { dayMarkers.forEach(o => o.m.remove()); dayMarkers = []; }
  function popupFor(p, extra) {
    const fd = placeFirstDay[p.id];
    return h("div", null,
      p.photo ? h("img", { class: "pp-img", src: img(p.photo, "s"), alt: "" }) : null,
      h("div", { class: "pp-in" },
        h("b", null, p.name),
        h("span", { class: "pk" }, (extra || kindLabel(p.kind)) + (p.cost ? `, ${p.cost}` : "")),
        h("div", null, firstSentence(p.desc)),
        fd && fd !== cur ? h("button", { type: "button", class: "pp-go", onclick: () => go(fd) }, `Open day ${fd}`) : null,
        p.url ? h("a", { href: p.url, target: "_blank", rel: "noopener" }, "Website") : null));
  }
  function setDone(n) {
    const feats = [];
    T.days.forEach(d => { if (d.n < n && d.drive) d.drive.legs.forEach(id => feats.push(line(legGeo[id]))); });
    map.getSource("done").setData(fc(feats));
  }
  function stopMarkerState(d) {
    T.stops.forEach(s => {
      const o = stopMarkers[s.id]; if (!o) return;
      const el = o.el;
      el.classList.remove("cur", "small", "past");
      el.style.display = "";
      o.lab.textContent = s.short;
      if (!d) return;
      const here = s.id === d.stop;
      const prev = T.days[d.n - 2];
      const from = d.drive && prev && prev.stop === s.id;
      if (here) { el.classList.add("cur"); o.lab.textContent = s.base.id ? s.base.name : (d.stay ? d.stay.name : s.short); }
      else if (!from) el.classList.add("small");
      if (s.firstDay < d.n && !here) el.classList.add("past");
    });
  }
  const RADIUS = { la: 60, smokies: 45 };
  const stopView = {};
  function km(a, b) { const r = Math.PI / 180, x = (b[0] - a[0]) * r * Math.cos((a[1] + b[1]) / 2 * r), y = (b[1] - a[1]) * r; return 6371 * Math.hypot(x, y); }
  function viewFor(s) {
    if (stopView[s.id]) return stopView[s.id];
    const base = [s.base.lon, s.base.lat], pts = [base];
    T.days.filter(d => d.stop === s.id && !d.drive && !d.fly).forEach(d => dayPlaces(d).forEach((n, id) => {
      const p = [placeIndex[id].lon, placeIndex[id].lat]; if (km(base, p) <= (RADIUS[s.id] || 30)) pts.push(p);
    }));
    return (stopView[s.id] = pts);
  }
  function applyMap(instant) {
    if (!mapReady || cur < 0) return;
    cancelAnimationFrame(anim);
    clearDayMarkers();
    if (basePopup) { basePopup.remove(); basePopup = null; }
    $("#map-key").classList.toggle("hide", cur === 0);
    const dur = reduceMotion || instant ? 0 : 1400;
    if (cur === 0) {
      stopMarkerState(null);
      setDone(0); map.getSource("current").setData(fc([])); carMarker.remove();
      map.fitBounds(T.mapBounds, { padding: isPhone() ? 10 : 40, duration: dur });
      return;
    }
    const d = T.days[cur - 1], s = stopById[d.stop];
    stopMarkerState(d);
    setDone(d.n);
    // numbered places
    const nums = dayPlaces(d), pts = [];
    nums.forEach((n, id) => {
      const p = placeIndex[id];
      const el = h("button", { type: "button", class: "nm", "aria-label": `${n}: ${p.name}` }, String(n));
      const popup = new maplibregl.Popup({ offset: 16, maxWidth: "260px" }).setDOMContent(popupFor(p));
      const m = new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).setPopup(popup).addTo(map);
      dayMarkers.push({ m, el, id }); pts.push([p.lon, p.lat]);
    });
    // drive: route, waypoints, car
    let routeCoords = null;
    if (d.drive) {
      routeCoords = d.drive.legs.flatMap(id => legGeo[id]);
      map.getSource("current").setData(fc([line(routeCoords)]));
      (d.drive.stops || []).forEach((x, k) => {
        if (x.lat == null) return;
        if (pts.some(([lo, la]) => Math.abs(lo - x.lon) < 0.01 && Math.abs(la - x.lat) < 0.01)) return; // already a numbered stop
        const el = h("button", { type: "button", class: `nm wp kd-${x.kind || "stop"}`, "aria-label": `On the way: ${x.name}` });
        const photo = /Pepe|Sally/.test(x.name) ? "newhaven-pizza" : /Yale/.test(x.name) ? "newhaven-yale" : /Abingdon/.test(x.name) ? "abingdon-martha" : null;
        const popup = new maplibregl.Popup({ offset: 14, maxWidth: "260px" }).setDOMContent(popupFor({ id: `wp-${k}`, name: x.name.split(",")[0], desc: x.desc, kind: x.kind, photo }, `On the way: ${wayLabel(x.kind).toLowerCase()}`));
        const m = new maplibregl.Marker({ element: el }).setLngLat([x.lon, x.lat]).setPopup(popup).addTo(map);
        dayMarkers.push({ m, el, id: `wp-${k}` });
      });
    } else map.getSource("current").setData(fc([]));

    if (d.drive) {
      map.fitBounds(bbox(routeCoords.concat(pts)), { padding: pad(), duration: dur, maxZoom: 10 });
      const run = () => animateCar(routeCoords);
      if (dur) map.once("moveend", run); else run();
    } else if (d.fly) {
      carMarker.remove();
      map.fitBounds(bbox([T.flight.from, T.flight.to].concat(pts)), { padding: Object.assign(pad(), { right: isPhone() ? 100 : 150 }), duration: dur }); // room for the hotel label
    } else {
      carMarker.remove();
      // same frame for every day in a city, widened only when a day goes further out
      const frame = viewFor(s).concat(pts);
      if (frame.length > 1) map.fitBounds(bbox(frame), { padding: pad(), duration: dur, maxZoom: 13.5 });
      else map.flyTo({ center: frame[0], zoom: Math.min(s.zoom || 12, 13), duration: dur, essential: true });
    }
  }
  function animateCar(coords) {
    if (!coords || coords.length < 2) return;
    carMarker.setLngLat(coords[0]).addTo(map);
    if (reduceMotion) { carMarker.setLngLat(coords[coords.length - 1]); return; }
    const cum = [0];
    for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]));
    const total = cum[cum.length - 1], ms = 2600, t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / ms), e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const target = e * total; let i = 1; while (i < cum.length - 1 && cum[i] < target) i++;
      const a = coords[i - 1], b = coords[i], f = (target - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
      carMarker.setLngLat([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      carMarker.setRotation(Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI);
      if (t < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }
  const popOffset = () => [0, Math.round($("#map").clientHeight * (isPhone() ? 0.3 : 0.18))];
  function openOnly(o) {
    dayMarkers.forEach(x => { x.el.classList.toggle("hl", x === o); const pp = x.m.getPopup(); if (pp && pp.isOpen() && x !== o) pp.remove(); });
    if (!o.m.getPopup().isOpen()) { o.m.getPopup().options.anchor = "bottom"; o.m.togglePopup(); }
  }
  function expandMap() { if ($("#app").classList.contains("compact")) { $("#app").classList.remove("compact"); map.resize(); } }
  function focusPlace(id, zoomIn) {
    const p = placeIndex[id]; if (!p || !mapReady) return;
    expandMap();
    const hs = T.stops.find(s => s.base.id === id);
    if (hs && cur > 0 && T.days[cur - 1].stop === hs.id && !exploreMode) {
      cancelAnimationFrame(anim);
      map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 13), offset: popOffset(), duration: reduceMotion ? 0 : 900, essential: true });
      dayMarkers.forEach(x => { x.el.classList.remove("hl"); const pp = x.m.getPopup(); if (pp && pp.isOpen()) pp.remove(); });
      openBase(hs); return;
    }
    if (exploreMode) setExplore(false);
    let o = dayMarkers.find(x => x.id === id);
    if (!o) { // a place outside today's plan: add a temporary marker
      const el = h("button", { type: "button", class: "nm", "aria-label": p.name }, "•");
      const m = new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).setPopup(new maplibregl.Popup({ offset: 16, maxWidth: "260px" }).setDOMContent(popupFor(p))).addTo(map);
      o = { m, el, id }; dayMarkers.push(o);
    }
    cancelAnimationFrame(anim);
    map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), zoomIn ? 14 : 13), offset: popOffset(), duration: reduceMotion ? 0 : 900, essential: true });
    openOnly(o);
  }
  function focusWay(k) {
    const o = dayMarkers.find(x => x.id === `wp-${k}`); if (!o) return;
    expandMap();
    cancelAnimationFrame(anim);
    map.flyTo({ center: o.m.getLngLat(), zoom: 12, offset: popOffset(), duration: reduceMotion ? 0 : 900, essential: true });
    openOnly(o);
  }

  /* explore: every place on the trip */
  function initMapTools() {
    $("#map-whole").onclick = () => { if (exploreMode) setExplore(false); if (map) { cancelAnimationFrame(anim); map.fitBounds(T.mapBounds, { padding: 30, duration: reduceMotion ? 0 : 1200 }); } };
    $("#map-explore").onclick = () => setExplore(!exploreMode);
    const f = $("#explore-filter");
    [["sights", "Sights", "var(--route)"], ["food", "Food", "var(--warm)"], ["hotels", "Hotels", "var(--ink)"], ["events", "Events", "var(--yellow)"]].forEach(([k, label, col]) => {
      f.append(h("button", { type: "button", "aria-pressed": "true", onclick: e => { exploreKinds[k] = !exploreKinds[k]; e.currentTarget.setAttribute("aria-pressed", String(exploreKinds[k])); showExplore(); } },
        h("i", { style: `background:${col}` }), label));
    });
  }
  function setExplore(on) {
    exploreMode = on;
    $("#map-explore").setAttribute("aria-pressed", String(on));
    $("#map-explore").textContent = on ? "Back to the day" : "All places";
    $("#explore-filter").hidden = !on;
    $("#map-key").classList.toggle("hide", on || cur === 0);
    if (!mapReady) return;
    if (on) {
      cancelAnimationFrame(anim); clearDayMarkers(); carMarker.remove();
      if (!exploreMarkers.length) Object.values(placeIndex).forEach(p => {
        const el = h("button", { class: `mk ${["food", "drink"].includes(p.kind) ? "food" : p.kind === "hotel" ? "hotel" : p.kind === "event" ? "event" : ""}`, type: "button", "aria-label": p.name });
        const m = new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).setPopup(new maplibregl.Popup({ offset: 10, maxWidth: "260px" }).setDOMContent(popupFor(p)));
        exploreMarkers.push({ m, p, on: false });
      });
      showExplore();
      T.stops.forEach(s => { const o = stopMarkers[s.id]; o.el.style.display = ""; o.el.classList.remove("cur", "past"); o.el.classList.add("small"); });
      const s = cur > 0 ? stopById[T.days[cur - 1].stop] : null;
      if (s) map.fitBounds(bbox(s.places.map(p => [p.lon, p.lat])), { padding: pad(), duration: reduceMotion ? 0 : 1000, maxZoom: 13 });
    } else {
      exploreMarkers.forEach(o => { if (o.on) { o.m.remove(); o.on = false; } });
      applyMap();
    }
  }
  function showExplore() {
    exploreMarkers.forEach(o => {
      const want = exploreKinds[kindGroup(o.p.kind)];
      if (want && !o.on) { o.m.addTo(map); o.on = true; }
      if (!want && o.on) { o.m.remove(); o.on = false; }
    });
  }

  /* ================= lightbox ================= */
  let lbList = [], lbIdx = 0, lbReturn = null;
  function openLb(list, i) {
    lbList = list.filter(credit); lbIdx = Math.max(0, i); lbReturn = document.activeElement;
    $("#lightbox").hidden = false; showLb(); $("#lb-close").focus();
  }
  function showLb() {
    const id = lbList[lbIdx], c = credit(id);
    $("#lb-img").src = img(id); $("#lb-img").alt = c.alt || "";
    $("#lb-cap").textContent = `${c.alt || ""}. Photo: ${c.author}, ${c.license}.`.replace(/\.\./, ".");
    $("#lb-prev").hidden = $("#lb-next").hidden = lbList.length < 2;
  }
  function closeLb() { $("#lightbox").hidden = true; if (lbReturn) lbReturn.focus(); }
  function initLb() {
    $("#lb-close").onclick = closeLb;
    $("#lb-prev").onclick = () => { lbIdx = (lbIdx - 1 + lbList.length) % lbList.length; showLb(); };
    $("#lb-next").onclick = () => { lbIdx = (lbIdx + 1) % lbList.length; showLb(); };
    $("#lightbox").addEventListener("click", e => { if (e.target.id === "lightbox" || e.target.classList.contains("lb-fig")) closeLb(); });
    document.addEventListener("keydown", e => {
      if ($("#lightbox").hidden) return;
      if (e.key === "Escape") closeLb();
      if (e.key === "ArrowLeft") $("#lb-prev").click();
      if (e.key === "ArrowRight") $("#lb-next").click();
      if (e.key === "Tab") {
        const f = [$("#lb-close"), $("#lb-prev"), $("#lb-next")].filter(x => !x.hidden);
        const i = f.indexOf(document.activeElement);
        e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    });
    let x0 = null;
    $("#lightbox").addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
    $("#lightbox").addEventListener("touchend", e => {
      if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) (dx > 0 ? $("#lb-prev") : $("#lb-next")).click();
    });
  }

  /* ================= calendar view ================= */
  function initCalendar() {
    const cal = $("#cal");
    DOW.forEach(d => cal.append(h("div", { class: "cal-dow", "aria-hidden": "true" }, d)));
    const first = dateObj(T.days[0].date).getDay();
    for (let i = 0; i < first; i++) cal.append(h("div", { class: "cal-cell blank", "aria-hidden": "true" }));
    const tnow = today();
    T.days.forEach(d => {
      const dt = dateObj(d.date), s = stopById[d.stop];
      const cls = ["cal-cell"];
      if (d.drive) cls.push("drive"); if (d.fly) cls.push("fly"); if (isStar(d)) cls.push("special");
      if (+dt === +tnow) cls.push("today");
      cal.append(h("button", { class: cls.join(" "), type: "button", style: bg(dayThumb(d)), onclick: () => go(d.n), "aria-label": `${withDow(d.date)}: ${d.title}` },
        h("span", { class: "d" }, `${dt.getDate()}`, dt.getDate() === 1 || d.n === 1 ? h("small", null, ` ${MON[dt.getMonth()]}`) : null),
        h("span", { class: "where" }, h("span", { class: "wl" }, d.calWhere || s.short), h("span", { class: "wa" }, d.calAb || s.abbr || s.short), h("small", null, d.calWhat || ""))));
    });
    $("#cal-key").append(
      h("span", null, h("i", { class: "k-drive" }), "Driving day"),
      h("span", null, h("i", { class: "k-fly" }), "Flying day"),
      h("span", null, h("i", { class: "k-star" }), "Christmas or New Year"));
  }

  /* ================= photo wall ================= */
  function initPhotos() {
    const wall = $("#photo-wall");
    T.stops.forEach(s => {
      const ids = [];
      const add = id => { if (id && credit(id) && !ids.includes(id)) ids.push(id); };
      add(s.photo); T.days.filter(d => d.stop === s.id).forEach(d => d.photos.forEach(add)); s.gallery.forEach(add);
      const nd = T.days.filter(d => d.stop === s.id);
      wall.append(h("section", { class: "pw-stop" },
        h("div", { class: "pw-head" }, h("button", { type: "button", onclick: () => go(s.firstDay) }, s.short), h("span", null, `${short(nd[0].date)}${nd.length > 1 ? " to " + short(nd[nd.length - 1].date) : ""}: ${s.tag}`)),
        h("div", { class: "pw-grid" }, ids.map((id, i) => h("button", { type: "button", onclick: () => openLb(ids, i), "aria-label": `Enlarge: ${credit(id).alt}` },
          h("img", { src: img(id, i === 0 ? null : "s"), alt: credit(id).alt || "", loading: "lazy" }),
          h("figcaption", null, credit(id).alt || ""))))));
    });
  }

  /* ================= numbers ================= */
  function initStats() {
    const st = T.stats;
    $("#stat-row").append(...[[st.days, "days"], [st.nights, "nights away"], [st.miles.toLocaleString(), "miles of driving"], [st.hours, "hours at the wheel"], [st.states, "states plus DC"], [st.flights, "flights"]]
      .map(([v, l]) => h("div", null, h("b", null, String(v)), h("span", null, l))));
  }

  /* ================= budget ================= */
  function initBudget() {
    const B = T.budget, box = $("#budget-ui");
    const state = { hotel: B.hotel.default, cabin: B.cabin.default, car: B.car.default, food: B.food.default, flights: B.flights.default, tickets: B.tickets.default };
    const seg = (name, opts, legend, hint) => h("fieldset", null, h("legend", null, legend),
      h("div", { class: "seg" }, opts.map(o => h("label", null, h("input", { type: "radio", name, value: o.id, checked: state[name] === o.id ? true : null, onchange: () => { state[name] = o.id; calc(); } }), h("span", null, o.label)))),
      hint ? h("p", { class: "hint" }, hint) : null);
    const rng = (name, cfg, legend, fmt) => {
      const out = h("output", null, fmt(state[name]));
      const inp = h("input", { type: "range", min: cfg.min, max: cfg.max, step: cfg.step, value: state[name], "aria-label": legend, oninput: e => { state[name] = +e.target.value; out.textContent = fmt(state[name]); calc(); } });
      return h("fieldset", null, h("legend", null, legend), h("div", { class: "range-row" }, inp, out), cfg.hint ? h("p", { class: "hint" }, cfg.hint) : null);
    };
    const money = v => "$" + Math.round(v).toLocaleString();
    const controls = h("div", { class: "bud-controls" },
      seg("hotel", B.hotel.options, "Hotels in the cities", B.hotel.hint),
      seg("cabin", B.cabin.options, "The Smokies cabin, 2 nights", B.cabin.hint),
      seg("car", B.car.options, "One-way rental car, Nashville to Boston", B.car.hint),
      rng("food", B.food, "Food and drinks per day, for two", money),
      rng("flights", B.flights, "Flights", money),
      rng("tickets", B.tickets, "Tickets and tours", money));
    const total = h("p", { class: "tot" }), pp = h("p", { class: "pp" }), rows = h("ul", { class: "bud-rows" });
    box.append(controls, h("div", { class: "bud-total", "aria-live": "polite" }, h("p", { style: "margin:0 0 .3rem;font-weight:700" }, "Estimated total for two"), total, pp, rows));
    function calc() {
      const lines = [];
      lines.push(["Hotels, with tax", B.hotel.options.find(o => o.id === state.hotel).cost]);
      lines.push(["The cabin", B.cabin.options.find(o => o.id === state.cabin).cost]);
      lines.push(["Rental car incl. drop fee", B.car.options.find(o => o.id === state.car).cost]);
      lines.push([B.gas.label, B.gas.cost]);
      lines.push(["Flights", state.flights]);
      lines.push(["Tickets and tours", state.tickets]);
      lines.push(["Food and drinks", state.food * B.food.days]);
      const sum = lines.reduce((a, l) => a + l[1], 0), max = Math.max(...lines.map(l => l[1]));
      total.textContent = money(sum); pp.textContent = `${money(sum / 2)} each, about ${money(sum / N)} a day`;
      rows.innerHTML = "";
      lines.forEach(([k, v]) => rows.append(h("li", null, h("span", null, k), h("span", { class: "v" }, money(v)), h("span", { class: "barwrap", "aria-hidden": "true" }, h("i", { style: `width:${v / max * 100}%` })))));
    }
    calc();
  }

  /* ================= to book ================= */
  function initPrep() {
    const bl = $("#book-list");
    T.bookings.forEach(g => bl.append(h("li", null, h("h3", null, g.when), h("ul", null, g.items.map(it => h("li", null,
      it.done ? h("span", { class: "booked" }, g.todo ? "Done" : "Booked") : h("span", { class: "tobook" }, g.todo ? "To do" : "To book"),
      h("span", null, it.text, it.url ? h("a", { href: it.url, target: "_blank", rel: "noopener", class: "bk-link" }, "Open") : null)))))));
    const sb = $("#stays");
    if (sb && T.stays) {
      sb.append(h("h2", null, "Where we stay, with backups"),
        h("p", { class: "view-sub" }, `The first in each list is the plan or the booking; the others are backups in order, if it's gone or the price jumps. Prices for both of us before tax, checked ${T.checked}, except what's booked.`));
      T.stays.forEach(s => {
        const nn = `${s.nights} night${s.nights > 1 ? "s" : ""}`;
        sb.append(h("section", { class: "stay-city" },
          h("h3", null, `${s.city}, ${short(s.ci)} to ${short(s.co)}`, h("small", null, `${nn} on ${s.platform}`)),
          h("ol", { class: "stay-opts" }, s.options.map(o => h("li", { class: o.pick ? "pick" : "" },
            h("div", { class: "so-top" },
              o.booked ? h("span", { class: "booked" }, "Booked") : o.pick ? h("span", { class: "booked" }, "Our pick") : h("span", { class: "alt" }, "Backup"),
              h("a", { href: o.url, target: "_blank", rel: "noopener" }, o.name),
              h("b", { class: "so-price" }, o.booked ? o.paidText : `$${o.total.toLocaleString()}`)),
            h("p", { class: "so-meta" }, `${o.where}. Rated ${o.rating}.`),
            h("p", { class: "so-cancel" }, o.cancel + "."),
            h("p", { class: "so-pc" }, h("span", null, "Good: "), o.pros),
            h("p", { class: "so-pc" }, h("span", null, "Less good: "), o.cons))))));
      });
    }
    const pack = $("#pack");
    pack.append(h("h3", null, "Packing list"));
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem("rt-pack") || "{}"); } catch (e) { saved = {}; }
    T.packing.forEach(g => pack.append(h("div", { class: "pack-group" }, h("h4", null, g.group), g.items.map(it => {
      const key = g.group + "|" + it;
      return h("label", null, h("input", { type: "checkbox", checked: saved[key] ? true : null, onchange: e => { saved[key] = e.target.checked; try { localStorage.setItem("rt-pack", JSON.stringify(saved)); } catch (er) { /* storage off */ } } }), h("span", null, it));
    }))));
    $("#drive-notes").append(...T.notes.map(n => h("div", null, h("h3", null, n.title), h("p", null, n.text))));
    $("#asof").textContent = T.asof;
    const cr = $("#credits");
    Object.entries(T.credits).forEach(([id, c]) => cr.append(h("li", null, `${c.title || c.alt || id}: `, c.source ? h("a", { href: c.source, target: "_blank", rel: "noopener" }, c.author) : c.author, `, ${c.license}`)));
  }

  /* ================= boot ================= */
  initRail(); initNav(); initLb(); initCalendar(); initPhotos(); initStats(); initBudget(); initPrep();
  initMap(); initMapTools();
  route();
})();
