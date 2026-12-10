/* Winter road trip page. Reads window.TRIP (data/trip.js). */
(function () {
  "use strict";
  const T = window.TRIP;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
    return el;
  };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isNarrow = () => window.matchMedia("(max-width: 900px)").matches;
  const stopById = Object.fromEntries(T.stops.map(s => [s.id, s]));
  const placeIndex = {};
  T.stops.forEach(s => (s.places || []).forEach(p => { placeIndex[p.id] = Object.assign({ stop: s.id }, p); }));
  const photo = id => T.credits[id] ? { id, ...T.credits[id] } : null;
  const img = (id, size) => `img/${id}${size === "s" ? "-s" : ""}.jpg`;
  const fmtMin = m => { const hh = Math.floor(m / 60), mm = Math.round(m % 60); return hh ? `${hh}h${mm ? String(mm).padStart(2, "0") : ""}` : `${mm} min`; };
  const dateObj = iso => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const DOWL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const nice = iso => { const d = dateObj(iso); return `${DOWL[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`; };
  const short = iso => { const d = dateObj(iso); return `${MON[d.getMonth()]} ${d.getDate()}`; };
  const humanDate = v => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? short(v) : v);

  /* ---------------- hero, letter, countdown ---------------- */
  function initTop() {
    const hp = photo(T.hero.photo);
    if (hp) { $("#hero-photo").alt = hp.alt || ""; $("#hero-credit").textContent = `Photo: ${hp.author}, ${hp.license}`; }
    $("#letter").append(...T.letter.map(p => h("p", null, p)), h("p", { class: "letter-sig" }, T.signoff));
    $("#asof").textContent = T.asof;
    renderCountdown();
  }
  function today() {
    const q = new URLSearchParams(location.search).get("today");
    const d = q ? dateObj(q) : new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function renderCountdown() {
    const now = today(), start = dateObj(T.start), end = dateObj(T.end);
    const days = Math.round((start - now) / 864e5);
    const box = $("#countdown");
    let tab, big, small;
    if (days > 0) {
      tab = "Countdown"; big = days === 1 ? "Tomorrow: LAX" : `${days} days to go`;
      small = `You land at LAX on ${nice(T.start)}, around 9pm`;
    } else if (now <= end) {
      const n = Math.round((now - start) / 864e5);
      const day = T.days[n];
      tab = `Day ${n + 1} of ${T.days.length}`; big = `Today: ${stopById[day.stop].name}`;
      small = day.title;
    } else {
      tab = "Done"; big = "We did it"; small = `${T.stats.miles.toLocaleString()} miles, ${T.days.length} days`;
    }
    box.innerHTML = "";
    const sign = h("a", { class: "gsign", href: days > 0 ? "#calendar" : `#day-${Math.min(T.days.length, Math.max(1, Math.round((now - start) / 864e5) + 1))}`, style: "text-decoration:none" },
      h("span", { class: "tab" }, tab), h("span", { class: "big" }, big), h("span", { class: "small" }, small));
    box.append(sign);
  }

  /* ---------------- strip map + stats ---------------- */
  function initStrip() {
    const strip = $("#strip");
    T.strip.forEach(item => {
      const s = stopById[item.stop];
      const nights = h("span", { class: "strip-nights", "aria-hidden": "true" },
        Array.from({ length: item.nights }, (_, i) => h("i", { class: (item.star || []).includes(i) ? "star" : null })));
      const b = h("button", {
        class: `strip-stop ${item.big ? "big" : ""} ${item.fly ? "fly" : ""}`, role: "listitem", type: "button",
        onclick: () => goDay(item.day),
        "aria-label": `${s.name}, ${item.meta}. Go to day ${item.day}.`
      }, h("span", { class: "strip-dot" }), h("span", { class: "strip-name" }, item.label || s.name),
        h("span", { class: "strip-meta" }, item.meta), nights);
      strip.append(b);
    });
    const st = T.stats;
    $("#glance-stats").append(
      ...[[st.days, "days"], [st.nights, "nights away"], [st.miles.toLocaleString(), "miles of driving"], [st.hours, "hours at the wheel"], [st.states, "states plus DC"], [st.flights, "flights each"]]
        .map(([v, l]) => h("div", null, h("b", null, String(v)), h("span", null, l))));
  }

  /* ---------------- calendar ---------------- */
  function initCalendar() {
    const cal = $("#cal");
    DOW.forEach(d => cal.append(h("div", { class: "cal-dow", "aria-hidden": "true" }, d)));
    const first = dateObj(T.days[0].date).getDay();
    for (let i = 0; i < first; i++) cal.append(h("div", { class: "cal-cell blank", "aria-hidden": "true" }));
    const tnow = today();
    T.days.forEach(d => {
      const dt = dateObj(d.date), s = stopById[d.stop];
      const cls = ["cal-cell"];
      if (d.drive) cls.push("drive");
      if (d.fly) cls.push("fly");
      if ((d.tags || []).some(t => ["xmas", "nye", "disney"].includes(t))) cls.push("special");
      if (+dt === +tnow) cls.push("today");
      cal.append(h("button", {
        class: cls.join(" "), type: "button", onclick: () => goDay(d.n),
        "aria-label": `${nice(d.date)}: ${s.name}. ${d.title}`
      },
        h("span", { class: "d" }, `${dt.getDate()} `, h("small", null, dt.getDate() === 1 || d.n === 1 ? MON[dt.getMonth()] : "")),
        h("span", { class: "where" }, d.calWhere || s.short || s.name),
        h("span", { class: "ab", "aria-hidden": "true" }, d.calAb || s.abbr || s.short),
        h("span", { class: "what" }, d.calWhat || "")));
    });
    $("#cal-key").append(
      h("span", null, h("i", { class: "k-drive" }), "Driving day"),
      h("span", null, h("i", { class: "k-fly" }), "Flying day"),
      h("span", null, h("i", { class: "k-star" }), "Disneyland, Christmas or New Year"));
  }

  /* ---------------- story steps ---------------- */
  const steps = [];   // {el, type:'chapter'|'day', stop, day}
  function initStory() {
    const box = $("#steps");
    let lastStop = null;
    T.days.forEach(d => {
      if (d.stop !== lastStop && !d.noChapter) {
        const s = stopById[d.stop];
        const ch = renderChapter(s);
        box.append(ch.opener, ch.guide);
        steps.push({ el: ch.opener, type: "chapter", stop: s.id, day: d.n });
        steps.push({ el: ch.guide, type: "guide", stop: s.id, day: d.n });
      }
      lastStop = d.stop;
      const el = renderDay(d);
      box.append(el);
      steps.push({ el, type: "day", stop: d.stop, day: d.n, d });
    });
  }

  function renderChapter(s) {
    const p = photo(s.photo);
    const opener = h("section", { class: "chapter", id: `stop-${s.id}`, "aria-labelledby": `h-${s.id}` },
      p ? h("img", { src: img(s.photo), alt: p.alt || "", loading: "lazy" }) : null,
      p ? h("span", { class: "chapter-credit" }, `${p.author}, ${p.license}`) : null,
      h("div", { class: "chapter-text" },
        h("h3", { id: `h-${s.id}` }, s.name),
        h("p", { class: "when" }, s.when),
        h("p", { class: "sum" }, s.summary)));
    const guide = h("div", { class: "cityguide-wrap" });
    const g = h("div", { class: "cityguide" });
    if (s.facts && s.facts.length) g.append(h("ul", { class: "facts" }, s.facts.map(f => h("li", null, f))));
    const tabs = [];
    const placesSight = (s.places || []).filter(p => !["food", "drink", "hotel"].includes(p.kind));
    if (placesSight.length) tabs.push(["Places", () => listPlaces(placesSight)]);
    if (s.food && s.food.length) tabs.push(["Food", () => listFood(s)]);
    if (s.hotels && s.hotels.length) tabs.push(["Where to stay", () => listHotels(s)]);
    const tips = (s.tips || []).concat([]);
    if (tips.length || (s.warnings || []).length) tabs.push(["Tips", () => h("div", null, (s.warnings || []).map(w => h("span", { class: "warn" }, w)), h("ul", null, tips.map(t => h("li", null, h("span", { class: "ds" }, t)))))]);
    if (tabs.length) {
      const bar = h("div", { class: "tabs", role: "tablist", "aria-label": `${s.name} guide` });
      const panel = h("div", { class: "tab-panel", role: "tabpanel", id: `tp-${s.id}` });
      tabs.forEach(([label, fn], i) => {
        const b = h("button", { class: "tab-btn", role: "tab", type: "button", "aria-selected": i === 0 ? "true" : "false", "aria-controls": `tp-${s.id}`, onclick: () => {
          $$(".tab-btn", bar).forEach(x => x.setAttribute("aria-selected", "false")); b.setAttribute("aria-selected", "true");
          panel.innerHTML = ""; panel.append(fn());
        } }, label);
        bar.append(b);
      });
      panel.append(tabs[0][1]());
      g.append(bar, panel);
    }
    guide.append(g);
    if (s.gallery && s.gallery.length) guide.append(renderGallery(s.gallery, s.name));
    return { opener, guide };
  }
  function placeBtn(p) {
    return h("button", { type: "button", onclick: () => focusPlace(p.id), "aria-label": `Show ${p.name} on the map` }, p.name);
  }
  function listPlaces(list) {
    return h("ul", null, list.map(p => h("li", null,
      h("span", { class: "nm" }, placeBtn(p)), h("span", { class: "px" }, p.cost || ""),
      h("span", { class: "ds" }, p.desc, p.hours_our_dates ? ` ${p.hours_our_dates}.`.replace(/\.\.$/, ".") : ""),
      p.book === "required" || p.book === "recommended" ? h("span", { class: "ds" }, h("span", { class: "tobook" }, p.book === "required" ? "Book ahead" : "Worth booking"), p.book_by ? ` by ${humanDate(p.book_by)}` : "") : null)));
  }
  function listFood(s) {
    return h("ul", null, s.food.map(f => {
      const p = placeIndex[f.place] || { name: f.place, id: null };
      return h("li", null, h("span", { class: "nm" }, p.id ? placeBtn(p) : p.name), h("span", { class: "px" }, f.price || ""),
        h("span", { class: "ds" }, f.order ? `Order: ${f.order}. ` : "", f.why || ""));
    }));
  }
  function listHotels(s) {
    return h("ul", null, s.hotels.map(o => h("li", null,
      h("span", { class: "nm" }, o.url ? h("a", { href: o.url, target: "_blank", rel: "noopener" }, o.name) : o.name),
      h("span", { class: "px" }, o.est_night ? `${o.est_night}/night` : ""),
      h("span", { class: "ds" }, [o.area, o.why].filter(Boolean).join(". ")))));
  }

  function signFor(d) {
    const tab = `Day ${d.n}`;
    return h("div", { class: "gsign", role: "img", "aria-label": `Day ${d.n}, ${nice(d.date)}. ${d.sign.big}${d.sign.mi ? ", " + d.sign.mi : ""}` },
      h("span", { class: "tab", "aria-hidden": "true" }, tab),
      h("span", { class: "row", "aria-hidden": "true" }, h("span", { class: "big" }, d.sign.big), d.sign.mi ? h("span", { class: "big mi" }, d.sign.mi) : null),
      h("span", { class: "small", "aria-hidden": "true" }, nice(d.date) + (d.sign.small ? `. ${d.sign.small}` : "")));
  }

  function shieldSvg(num, kind) {
    if (kind === "us") return `<svg class="shield" viewBox="0 0 44 44" aria-hidden="true"><path d="M5 4h34c0 4 1 6 1 6 0 16-8 26-18 30C12 36 4 26 4 10c0 0 1-2 1-6z" fill="#fff" stroke="#17212B" stroke-width="2.5"/><text x="22" y="27" text-anchor="middle" font-family="Overpass" font-weight="800" font-size="${num.length > 2 ? 12 : 15}" fill="#17212B">${num}</text></svg>`;
    return `<svg class="shield" viewBox="0 0 44 44" aria-hidden="true"><path d="M4 8c6 1 12-1 18-5 6 4 12 6 18 5 1 16-5 28-18 33C9 36 3 24 4 8z" fill="#2F5E9E" stroke="#fff" stroke-width="2"/><path d="M4 8c6 1 12-1 18-5 6 4 12 6 18 5l.2 6H3.8z" fill="#C8102E"/><text x="22" y="31" text-anchor="middle" font-family="Overpass" font-weight="800" font-size="${num.length > 2 ? 12 : 15}" fill="#fff">${num}</text></svg>`;
  }

  function renderDay(d) {
    const s = stopById[d.stop];
    const el = h("article", { class: "day", id: `day-${d.n}`, "aria-labelledby": `dt-${d.n}` });
    el.append(h("div", { class: "day-head" }, signFor(d)));
    el.append(h("h4", { class: "day-title", id: `dt-${d.n}` }, d.title));
    if (d.story && d.story.length) el.append(h("div", { class: "day-story" }, d.story.map(p => h("p", null, p))));
    if (d.drive) {
      const dr = d.drive;
      const card = h("div", { class: "drive-card" });
      const sh = h("span", { html: shieldSvg(dr.road || "", dr.roadKind) });
      card.append(sh, h("div", { class: "dl" }, h("b", null, `${dr.from} to ${dr.to}`), h("br"),
        h("span", null, `${Math.round(dr.mi)} miles, about ${fmtMin(dr.lo)} to ${fmtMin(dr.hi)} at the wheel${dr.via ? `, via ${dr.via}` : ""}`)));
      if (dr.stops && dr.stops.length) card.append(h("ul", { class: "stops" }, dr.stops.map(x => h("li", null, h("b", null, x.name), x.desc ? `: ${x.desc}` : ""))));
      if (dr.tz) card.append(h("div", { class: "tz" }, dr.tz));
      el.append(card);
    }
    if (d.fly) {
      el.append(h("div", { class: "drive-card" }, h("span", { html: `<svg class="shield" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20" fill="#5E6A72"/><path d="M12 25l20-8-3 9-6-1-4 6-2-1 2-6z" fill="#fff"/></svg>` }),
        h("div", { class: "dl" }, h("b", null, d.fly.title), h("br"), h("span", null, d.fly.detail)),
        d.fly.tz ? h("div", { class: "tz" }, d.fly.tz) : null));
    }
    // weather + sun
    const sun = Sun.sunTimes(d.date, s.lat, s.lon, s.tz);
    const meta = h("div", { class: "daymeta" });
    if (d.wx) meta.append(h("span", null, "Usually ", h("span", { class: "hi" }, `${d.wx.hi}°`), " / ", h("span", { class: "lo" }, `${d.wx.lo}°F`), d.wx.cond ? `, ${d.wx.cond.charAt(0).toLowerCase() + d.wx.cond.slice(1)}` : ""));
    const bar = h("span", { class: "sunbar", "aria-hidden": "true" }, h("i", { style: `left:${sun.rise / 24 * 100}%;right:${100 - sun.set / 24 * 100}%` }));
    meta.append(h("span", null, `Sunrise ${Sun.fmt(sun.rise)}, sunset ${Sun.fmt(sun.set)} `, bar, ` ${Math.floor(sun.daylight)}h ${Math.round((sun.daylight % 1) * 60)}m of light`));
    el.append(meta);
    (d.warnings || []).forEach(w => el.append(h("span", { class: "warn" }, w)));
    if (d.photos && d.photos.length) el.append(h("div", { class: "day-photos" }, renderGallery(d.photos, d.title)));
    if (d.slots && d.slots.length) {
      const det = h("details", { class: "plan", open: !isNarrow() ? true : null });
      det.append(h("summary", null, "Hour by hour"));
      det.append(h("ul", { class: "slots" }, d.slots.map(sl => h("li", { class: /drive|depart|leave/i.test(sl.what) ? "drive-slot" : null },
        h("span", { class: "t" }, sl.time ? fmtClock(sl.time) : ""),
        h("span", { class: "w" }, sl.place && placeIndex[sl.place] ? h("button", { type: "button", onclick: () => focusPlace(sl.place) }, sl.what) : sl.what,
          sl.note ? h("span", { class: "n" }, sl.note) : null)))));
      el.append(det);
    }
    if (d.stay) {
      el.append(h("p", { class: "stay" }, h("span", null, `Tonight: ${d.stay.name}`), d.stay.tier ? h("span", null, `(${d.stay.tier})`) : null,
        d.stay.status === "booked" ? h("span", { class: "booked" }, "Booked") : d.stay.status === "home" ? null : h("span", { class: "tobook" }, "To book")));
    }
    return el;
  }
  function fmtClock(t) {
    const [hh, mm] = t.split(":").map(Number);
    const ap = hh >= 12 && hh < 24 ? "pm" : "am";
    const h12 = ((hh + 11) % 12) + 1;
    return `${h12}:${String(mm).padStart(2, "0")}${ap}`;
  }

  /* ---------------- galleries + lightbox ---------------- */
  let lbList = [], lbIdx = 0, lbReturn = null;
  function renderGallery(ids, label) {
    const list = ids.map(photo).filter(Boolean);
    const g = h("div", { class: "gallery", role: "list", "aria-label": `Photos: ${label}` });
    list.forEach((p, i) => g.append(h("button", { type: "button", role: "listitem", onclick: e => openLb(list, i, e.currentTarget), "aria-label": `Open photo: ${p.alt || p.title}` },
      h("img", { src: img(p.id, "s"), alt: p.alt || "", loading: "lazy" }))));
    return g;
  }
  function openLb(list, i, from) {
    lbList = list; lbIdx = i; lbReturn = from;
    $("#lightbox").hidden = false; document.body.style.overflow = "hidden";
    showLb(); $("#lb-close").focus();
  }
  function showLb() {
    const p = lbList[lbIdx];
    $("#lb-img").src = img(p.id); $("#lb-img").alt = p.alt || "";
    $("#lb-cap").innerHTML = "";
    $("#lb-cap").append(`${p.alt || p.title}. Photo: `, p.source ? h("a", { href: p.source, target: "_blank", rel: "noopener", style: "color:#fff" }, p.author) : p.author, `, ${p.license}.`);
  }
  function closeLb() { $("#lightbox").hidden = true; document.body.style.overflow = ""; if (lbReturn) lbReturn.focus(); }
  function initLb() {
    $("#lb-close").onclick = closeLb;
    $("#lb-prev").onclick = () => { lbIdx = (lbIdx - 1 + lbList.length) % lbList.length; showLb(); };
    $("#lb-next").onclick = () => { lbIdx = (lbIdx + 1) % lbList.length; showLb(); };
    $("#lightbox").addEventListener("click", e => { if (e.target.id === "lightbox") closeLb(); });
    document.addEventListener("keydown", e => {
      if ($("#lightbox").hidden) return;
      if (e.key === "Escape") closeLb();
      if (e.key === "ArrowLeft") $("#lb-prev").click();
      if (e.key === "ArrowRight") $("#lb-next").click();
      if (e.key === "Tab") { // keep focus inside
        const f = [$("#lb-close"), $("#lb-prev"), $("#lb-next")];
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

  /* ---------------- map ---------------- */
  let map = null, mapReady = false, exploreMode = false;
  const legGeo = {};   // id -> {coords, cum, total}
  const markers = [];  // {m, el, place, stop}
  let carMarker = null, currentStep = -1;

  function prepLegs() {
    T.routes.features.forEach(f => {
      const c = f.geometry.coordinates; const cum = [0];
      for (let i = 1; i < c.length; i++) cum.push(cum[i - 1] + hav(c[i - 1], c[i]));
      legGeo[f.properties.id] = { coords: c, cum, total: cum[cum.length - 1] };
    });
  }
  function hav(a, b) {
    const r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
    return 3958.8 * 2 * Math.asin(Math.sqrt(x));
  }
  function along(legId, t) {
    const L = legGeo[legId]; const target = L.total * Math.max(0, Math.min(1, t));
    let i = 1; while (i < L.cum.length && L.cum[i] < target) i++;
    if (i >= L.cum.length) return { pt: L.coords[L.coords.length - 1], part: L.coords.slice(), bearing: 0 };
    const a = L.coords[i - 1], b = L.coords[i], seg = L.cum[i] - L.cum[i - 1] || 1, f = (target - L.cum[i - 1]) / seg;
    const pt = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    const bearing = Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI;
    return { pt, part: L.coords.slice(0, i).concat([pt]), bearing };
  }
  function arc(a, b, n = 64) {
    // simple great-circle-ish arc lifted for drawing the flight
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n; const x = a[0] + (b[0] - a[0]) * t; const y = a[1] + (b[1] - a[1]) * t + Math.sin(Math.PI * t) * 3.2;
      out.push([x, y]);
    }
    return out;
  }
  const fc = feats => ({ type: "FeatureCollection", features: feats });
  const line = (coords, props) => ({ type: "Feature", properties: props || {}, geometry: { type: "LineString", coordinates: coords } });

  function initMap() {
    if (!window.maplibregl) { $("#map-fallback").hidden = false; return; }
    prepLegs();
    try {
      map = new maplibregl.Map({
        container: "map", style: "https://tiles.openfreemap.org/styles/positron",
        bounds: T.mapBounds, fitBoundsOptions: { padding: 40 },
        attributionControl: { compact: true }, cooperativeGestures: isNarrow(), dragRotate: false, pitchWithRotate: false
      });
    } catch (e) { $("#map-fallback").hidden = false; return; }
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    map.on("error", e => { if (!mapReady) console.warn("map", e && e.error); });
    map.on("load", () => {
      tintBasemap();
      map.addSource("legs-all", { type: "geojson", data: T.routes });
      map.addSource("flight", { type: "geojson", data: fc([line(arc(T.flight.from, T.flight.to), { id: "flight" })]) });
      map.addSource("done", { type: "geojson", data: fc([]) });
      map.addSource("current", { type: "geojson", data: fc([]) });
      map.addLayer({ id: "flight", type: "line", source: "flight", paint: { "line-color": "#5E6A72", "line-width": 1.6, "line-dasharray": [2, 2.5] } });
      map.addLayer({ id: "legs-casing", type: "line", source: "legs-all", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 6, "line-opacity": .9 } });
      map.addLayer({ id: "legs-all", type: "line", source: "legs-all", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#9DB3D1", "line-width": 3 } });
      map.addLayer({ id: "done", type: "line", source: "done", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#2F5E9E", "line-width": 4 } });
      map.addLayer({ id: "current", type: "line", source: "current", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#2F5E9E", "line-width": 5 } });
      addStopMarkers(); addPlaceMarkers();
      const carEl = h("div", { class: "car", html: `<svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="12" fill="#F2B705" stroke="#17212B" stroke-width="2"/><path d="M15 7l5 13-5-3-5 3z" fill="#17212B"/></svg>` });
      carMarker = new maplibregl.Marker({ element: carEl, rotationAlignment: "map" }).setLngLat(T.mapStart).addTo(map);
      mapReady = true;
      if (currentStep >= 0) applyStep(currentStep, true);
    });
  }
  function tintBasemap() {
    // nudge positron toward the page palette
    const set = (id, prop, val) => { if (map.getLayer(id)) try { map.setPaintProperty(id, prop, val); } catch (e) { /* layer lacks prop */ } };
    set("background", "background-color", "#F3F4F0");
    set("water", "fill-color", "#CFDCE6");
    map.getStyle().layers.forEach(l => {
      if (l.type === "fill" && /park|wood|forest|grass/.test(l.id)) set(l.id, "fill-color", "#DCE6DA");
      if (l.type === "symbol" && /poi/.test(l.id)) map.setLayoutProperty(l.id, "visibility", "none");
    });
  }
  function addStopMarkers() {
    T.stops.filter(s => s.onMap !== false).forEach(s => {
      const el = h("button", { class: "mk stop", type: "button", "aria-label": `${s.name}: go to this stop` , onclick: () => goDay(s.firstDay) });
      new maplibregl.Marker({ element: el }).setLngLat([s.lon, s.lat]).addTo(map);
      const lab = h("div", { class: "stop-label" }, s.short || s.name);
      new maplibregl.Marker({ element: lab, anchor: "left" }).setLngLat([s.lon, s.lat]).addTo(map);
    });
  }
  function addPlaceMarkers() {
    Object.values(placeIndex).forEach(p => {
      if (p.lat == null || p.lon == null) return;
      const kind = p.kind === "drink" ? "food" : p.kind;
      const el = h("button", { class: `mk ${["food", "hotel", "event"].includes(kind) ? kind : ""}`, type: "button", "aria-label": p.name });
      const popup = new maplibregl.Popup({ offset: 12, closeButton: true, maxWidth: "260px" }).setDOMContent(popupFor(p));
      const m = new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).setPopup(popup);
      markers.push({ m, el, place: p, stop: p.stop, kind, on: false });
    });
    T.days.forEach(d => (d.drive && d.drive.stops || []).forEach((x, k) => {
      if (x.lat == null || x.lon == null) return;
      const p = { id: `ds-${d.n}-${k}`, name: x.name, kind: "drive", desc: x.desc, lat: x.lat, lon: x.lon };
      const el = h("button", { class: "mk drive", type: "button", "aria-label": x.name });
      const popup = new maplibregl.Popup({ offset: 12, maxWidth: "260px" }).setDOMContent(h("div", null, h("b", null, x.name), h("span", { class: "pk" }, `On the way${x.kind ? ": " + x.kind : ""}`), h("div", null, x.desc || "")));
      const m = new maplibregl.Marker({ element: el }).setLngLat([x.lon, x.lat]).setPopup(popup);
      markers.push({ m, el, place: p, stop: `drive-${d.n}`, kind: "drive", on: false });
    }));
  }
  function popupFor(p) {
    return h("div", null, h("b", null, p.name), h("span", { class: "pk" }, kindLabel(p.kind) + (p.cost ? `, ${p.cost}` : "")), h("div", null, p.desc || ""),
      p.hours_our_dates ? h("div", { class: "pk" }, p.hours_our_dates) : null,
      p.url ? h("a", { href: p.url, target: "_blank", rel: "noopener" }, "Website") : null);
  }
  const kindLabel = k => ({ sight: "Sight", food: "Food", drink: "Drinks", hotel: "Where to stay", event: "Event", walk: "Walk", park: "Park", shop: "Shopping" }[k] || "Place");
  function showMarkers(pred) {
    markers.forEach(o => {
      const want = !!pred(o);
      if (want && !o.on) { o.m.addTo(map); o.on = true; }
      if (!want && o.on) { o.m.remove(); o.on = false; }
    });
  }

  function doneUpTo(dayN, partial) {
    // all legs belonging to days before dayN, plus an optional partial line
    const feats = [];
    T.days.forEach(d => { if (d.n < dayN && d.drive) d.drive.legs.forEach(id => feats.push(line(legGeo[id].coords))); });
    if (partial) feats.push(line(partial));
    return fc(feats);
  }

  function applyStep(i, instant) {
    if (!mapReady || exploreMode) return;
    const st = steps[i]; if (!st) return;
    const s = stopById[st.stop];
    const dur = reduceMotion || instant ? 0 : 1600;
    const pad = isNarrow() ? { top: 50, bottom: 30, left: 30, right: 30 } : { top: 70, bottom: 60, left: 60, right: 60 };
    if (st.type === "day" && st.d.drive) {
      const coords = st.d.drive.legs.flatMap(id => legGeo[id].coords);
      map.fitBounds(bbox(coords), { padding: pad, duration: dur, maxZoom: 9 });
      map.getSource("done").setData(doneUpTo(st.d.n));
      updateDrive(i);
    } else if (st.type === "day" && st.d.fly) {
      map.fitBounds(bbox([T.flight.from, T.flight.to]), { padding: pad, duration: dur });
      map.getSource("done").setData(doneUpTo(st.d.n)); map.getSource("current").setData(fc([]));
      carMarker.setLngLat(T.flight.to);
    } else {
      const f = st.type === "day" && st.d.focus ? st.d.focus : { lat: s.lat, lon: s.lon, zoom: s.zoom || 11 };
      map.flyTo({ center: [f.lon, f.lat], zoom: st.type === "chapter" ? Math.min((f.zoom || 11) - 1.5, 10) : f.zoom, duration: dur, essential: true });
      map.getSource("done").setData(doneUpTo(st.day + 1 > T.days.length ? 999 : (st.type === "day" ? st.d.n + 1 : st.day)));
      map.getSource("current").setData(fc([]));
      carMarker.setLngLat([s.lon, s.lat]);
    }
    const dayPlaces = st.type === "day" ? new Set((st.d.slots || []).map(x => x.place).filter(Boolean)) : null;
    showMarkers(o => (st.type === "day" && st.d.drive && o.stop === `drive-${st.d.n}`) || (o.stop === st.stop && (st.type !== "day" || !st.d.drive || dayPlaces.has(o.place.id))));
    markers.forEach(o => o.el.classList.toggle("hl", !!(dayPlaces && dayPlaces.has(o.place.id))));
    updateHud(st);
  }
  function updateDrive(i) {
    const st = steps[i]; if (!mapReady || !st || st.type !== "day" || !st.d.drive || exploreMode) return;
    const r = st.el.getBoundingClientRect(); const vh = window.innerHeight;
    const t = Math.max(0, Math.min(1, (vh * 0.75 - r.top) / (r.height * 0.8)));
    const legs = st.d.drive.legs; const tot = legs.reduce((a, id) => a + legGeo[id].total, 0);
    let rem = t * tot, partial = [], pt = null, bearing = 0;
    for (const id of legs) {
      const L = legGeo[id];
      if (rem >= L.total) { partial = partial.concat(L.coords); rem -= L.total; pt = L.coords[L.coords.length - 1]; continue; }
      const a = along(id, rem / L.total); partial = partial.concat(a.part); pt = a.pt; bearing = a.bearing; rem = 0; break;
    }
    map.getSource("current").setData(fc(partial.length > 1 ? [line(partial)] : []));
    if (pt) { carMarker.setLngLat(pt); carMarker.setRotation(bearing); }
    const odo = Math.round(st.d.odoStart + t * st.d.drive.mi);
    const od = $(".odo", $("#map-hud")); if (od) od.textContent = `${odo.toLocaleString()} mi driven`;
  }
  function updateHud(st) {
    const hud = $("#map-hud"); hud.innerHTML = "";
    const d = st.type === "day" ? st.d : T.days[st.day - 1];
    const s = stopById[st.stop];
    hud.append(h("div", { class: "hud-card" }, h("b", null, `Day ${d.n}: ${short(d.date)}`), h("br"),
      st.type === "day" && d.drive ? `${d.drive.from} to ${d.drive.to}` : s.name, h("br"),
      h("span", { class: "odo" }, `${(st.type === "day" ? d.odoStart : d.odoStart).toLocaleString()} mi driven`), `, ${s.tzName}`));
    const tb = $("#topbar-day"); tb.textContent = `Day ${d.n}, ${short(d.date)}: ${s.short || s.name}`;
    activeDay = d.n;
  }
  function bbox(coords) {
    let a = [180, 90, -180, -90];
    coords.forEach(([x, y]) => { a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)]; });
    return [[a[0], a[1]], [a[2], a[3]]];
  }
  function focusPlace(id) {
    const p = placeIndex[id]; if (!p || !mapReady) return;
    if (isNarrow()) $("#story-map-wrap").scrollIntoView({ block: "nearest" });
    const o = markers.find(m => m.place.id === id);
    if (o && !o.on) { o.m.addTo(map); o.on = true; }
    map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 14), duration: reduceMotion ? 0 : 1000 });
    markers.forEach(m => m.el.classList.toggle("hl", m.place.id === id));
    if (o) { map.once("moveend", () => { if (!o.m.getPopup().isOpen()) o.m.togglePopup(); }); }
  }

  function initMapTools() {
    const ex = $("#map-explore");
    let filterBar = null;
    ex.onclick = () => {
      exploreMode = !exploreMode; ex.setAttribute("aria-pressed", String(exploreMode));
      ex.textContent = exploreMode ? "Back to the story" : "Explore the map";
      if (!mapReady) return;
      if (exploreMode) {
        if (isNarrow()) map.cooperativeGestures && map.cooperativeGestures.disable();
        map.getSource("done").setData(T.routes); map.getSource("current").setData(fc([]));
        const kinds = ["sight", "food", "hotel", "event", "drive"];
        const on = new Set(kinds);
        filterBar = h("div", { class: "explore-filter", role: "group", "aria-label": "Show on map" }, kinds.map(k => {
          const b = h("button", { class: "chip", type: "button", "aria-pressed": "true", onclick: () => {
            on.has(k) ? on.delete(k) : on.add(k); b.setAttribute("aria-pressed", String(on.has(k)));
            showMarkers(o => on.has(normKind(o.kind)));
          } }, { sight: "Sights", food: "Food", hotel: "Hotels", event: "Events", drive: "Road stops" }[k]);
          return b;
        }));
        $("#story-map-wrap").append(filterBar);
        showMarkers(o => on.has(normKind(o.kind)));
        markers.forEach(o => o.el.classList.remove("hl"));
        map.fitBounds(T.mapBounds, { padding: 40, duration: reduceMotion ? 0 : 1200 });
      } else {
        if (filterBar) filterBar.remove();
        applyStep(currentStep);
      }
    };
    $("#map-whole").onclick = () => { if (mapReady) map.fitBounds(T.mapBounds, { padding: 40, duration: reduceMotion ? 0 : 1200 }); };
  }
  const normKind = k => (k === "drink" ? "food" : ["food", "hotel", "event", "drive"].includes(k) ? k : "sight");

  /* ---------------- scroll tracking ---------------- */
  function initScroll() {
    const topbar = $("#topbar"), story = $("#story");
    const onScroll = () => {
      const y = window.scrollY;
      topbar.classList.toggle("solid", y > window.innerHeight * 0.6);
      const sr = story.getBoundingClientRect();
      const inStory = sr.top < 60 && sr.bottom > 120;
      topbar.classList.toggle("in-story", inStory);
      if (!inStory) $("#topbar-day").textContent = "Jump to a day";
      // active step: the last step whose top passed the trigger line
      const trigger = isNarrow() ? $("#story-map-wrap").getBoundingClientRect().bottom + 130 : window.innerHeight * 0.45;
      let idx = -1;
      for (let i = 0; i < steps.length; i++) { if (steps[i].el.getBoundingClientRect().top < trigger) idx = i; else break; }
      if (idx < 0) idx = 0;
      if (idx !== currentStep) {
        if (currentStep >= 0 && steps[currentStep].type === "day") steps[currentStep].el.classList.remove("active");
        currentStep = idx;
        if (steps[idx].type === "day") steps[idx].el.classList.add("active");
        if (inStory) updateHud(steps[idx]);
        applyStep(idx);
      } else { updateDrive(idx); if (inStory && $("#topbar-day").textContent === "Jump to a day") updateHud(steps[idx]); }
      // nav highlight
      $$(".topbar-nav a").forEach(a => {
        const t = $(a.getAttribute("href")); if (!t) return; const r = t.getBoundingClientRect();
        a.classList.toggle("on", r.top < 120 && r.bottom > 120);
      });
    };
    let raf = 0;
    window.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; onScroll(); }); }, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
  }
  function goDay(n) {
    const el = document.getElementById(`day-${n}`);
    if (el) el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }
  window.goDay = goDay;
  let activeDay = 1;
  function initDayNav() {
    const menu = $("#dn-menu"), cur = $("#dn-cur");
    let last = null;
    T.days.forEach(d => {
      if (d.stop !== last) { menu.append(h("div", { class: "dn-stop" }, stopById[d.stop].name)); last = d.stop; }
      menu.append(h("button", { type: "button", "data-day": d.n, onclick: () => { closeMenu(); goDay(d.n); } },
        h("span", { class: "dn-d" }, `Day ${d.n}`), h("span", null, h("b", null, short(d.date)), ` ${d.title}`)));
    });
    const closeMenu = () => { menu.hidden = true; cur.setAttribute("aria-expanded", "false"); };
    cur.onclick = () => {
      const open = menu.hidden; menu.hidden = !open; cur.setAttribute("aria-expanded", String(open));
      if (open) { $$("button", menu).forEach(b => b.classList.toggle("cur", +b.dataset.day === activeDay)); const c = $(`button[data-day="${activeDay}"]`, menu); if (c) { c.scrollIntoView({ block: "center" }); c.focus(); } }
    };
    document.addEventListener("click", e => { if (!menu.hidden && !menu.contains(e.target) && !cur.contains(e.target)) closeMenu(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !menu.hidden) { closeMenu(); cur.focus(); } });
    $("#dn-prev").onclick = () => goDay(Math.max(1, activeDay - 1));
    $("#dn-next").onclick = () => goDay(Math.min(T.days.length, activeDay + 1));
  }

  /* ---------------- budget ---------------- */
  function initBudget() {
    const B = T.budget, box = $("#budget-ui");
    const state = { hotel: B.hotel.default, cabin: B.cabin.default, car: B.car.default, food: B.food.default, flights: B.flights.default, tickets: B.tickets.default, ll: false };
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
      seg("cabin", B.cabin.options, "The Smokies cabin, 3 nights", B.cabin.hint),
      seg("car", B.car.options, "One-way rental car, New Orleans to Boston", B.car.hint),
      rng("food", B.food, "Food and drinks per day, for two", v => money(v)),
      rng("flights", B.flights, "Flights (LAX to New Orleans for two, Boston to LAX for one)", v => money(v)),
      rng("tickets", B.tickets, "Tickets and tours beyond Disneyland", v => money(v)),
      h("fieldset", null, h("legend", null, "Disneyland extras"), h("label", { style: "display:flex;gap:.5rem;align-items:baseline;cursor:pointer" },
        h("input", { type: "checkbox", onchange: e => { state.ll = e.target.checked; calc(); } }), h("span", null, B.ll.label))));
    const total = h("p", { class: "tot" }), pp = h("p", { class: "pp" }), rows = h("ul", { class: "bud-rows" });
    box.append(controls, h("div", { class: "bud-total", "aria-live": "polite" }, h("p", { class: "sub", style: "margin:0 0 .3rem;font-weight:700" }, "Estimated total for two"), total, pp, rows));
    function calc() {
      const lines = [];
      const ht = B.hotel.options.find(o => o.id === state.hotel);
      let lodging = 0; B.nights.forEach(n => { lodging += n.cabin ? 0 : (n.range[0] + (n.range[1] - n.range[0]) * ht.f); });
      const cab = B.cabin.options.find(o => o.id === state.cabin);
      lodging += cab.night * 3 + cab.fees;
      lines.push(["Hotels and the cabin", lodging]);
      lines.push(["Rental car incl. drop fee", B.car.options.find(o => o.id === state.car).cost]);
      lines.push(["Gas, tolls and parking", B.gas.cost]);
      lines.push(["Flights", state.flights]);
      lines.push(["Disneyland tickets" + (state.ll ? " + Lightning Lane" : ""), B.disney + (state.ll ? B.ll.cost : 0)]);
      lines.push(["Tickets and tours", state.tickets]);
      lines.push(["Food and drinks", state.food * B.food.days]);
      const sum = lines.reduce((a, l) => a + l[1], 0), max = Math.max(...lines.map(l => l[1]));
      total.textContent = money(sum); pp.textContent = `${money(sum / 2)} each, about ${money(sum / T.days.length)} a day`;
      rows.innerHTML = "";
      lines.forEach(([k, v]) => rows.append(h("li", null, h("span", null, k), h("span", { class: "v" }, money(v)), h("span", { class: "barwrap", "aria-hidden": "true" }, h("i", { style: `width:${v / max * 100}%` })))));
    }
    calc();
  }

  /* ---------------- bookings, packing, notes, credits ---------------- */
  function initPrep() {
    const bl = $("#book-list");
    T.bookings.forEach(g => bl.append(h("li", null, h("h3", null, g.when), h("ul", null, g.items.map(it => h("li", null,
      it.done ? h("span", { class: "booked" }, "Booked") : h("span", { class: "tobook" }, "To book"), h("span", null, it.text)))))));
    const pack = $("#pack");
    pack.append(h("h3", null, "Packing list"));
    const saved = JSON.parse(localStorage.getItem("rt-pack") || "{}");
    T.packing.forEach(g => pack.append(h("div", { class: "pack-group" }, h("h4", null, g.group), g.items.map(it => {
      const key = g.group + "|" + it;
      return h("label", null, h("input", { type: "checkbox", checked: saved[key] ? true : null, onchange: e => { saved[key] = e.target.checked; localStorage.setItem("rt-pack", JSON.stringify(saved)); } }), h("span", null, it));
    }))));
    $("#drive-notes").append(...T.notes.map(n => h("div", null, h("h3", null, n.title), h("p", null, n.text))));
    const cr = $("#credits");
    Object.entries(T.credits).forEach(([id, c]) => cr.append(h("li", null, `${c.title || c.alt || id}: `, c.source ? h("a", { href: c.source, target: "_blank", rel: "noopener" }, c.author) : c.author, `, ${c.license}`)));
  }

  /* ---------------- boot ---------------- */
  initTop(); initStrip(); initCalendar(); initStory(); initLb(); initBudget(); initPrep();
  if (window.Charts) Charts.render(T);
  initMap(); initMapTools(); initDayNav(); initScroll();
  if (location.hash && /^#day-\d+$/.test(location.hash)) setTimeout(() => goDay(+location.hash.slice(5)), 300);
})();
