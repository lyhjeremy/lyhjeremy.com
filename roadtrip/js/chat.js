/* Trip chat. Talks to the roadtrip-chat server, which holds the key and checks the passcode. */
(function () {
  "use strict";
  const API = window.CHAT_API || "https://roadtrip-chat.lyh-copilot.workers.dev";
  const $ = s => document.querySelector(s);
  const box = $("#chat"), open = $("#chat-open"), log = $("#chat-log"), gate = $("#chat-gate"), form = $("#chat-form"), input = $("#chat-input"), err = $("#chat-err"), cards = $("#chat-cards"), tab = $("#chat-bookings");
  const store = { get: (k, s) => { try { return s.getItem(k); } catch (e) { return null; } }, set: (k, v, s) => { try { v == null ? s.removeItem(k) : s.setItem(k, v); } catch (e) { /* private mode */ } } };
  let pass = store.get("rt-pass", localStorage) || "";
  let msgs = []; try { msgs = JSON.parse(store.get("rt-chat", sessionStorage)) || []; } catch (e) { /* start empty */ }
  let busy = false;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  async function call(path, body) {
    let r;
    try { r = await fetch(API + path, { method: "POST", headers: { "content-type": "application/json", "x-passcode": pass }, body: JSON.stringify(body || {}) }); }
    catch (e) { throw new Error("Can't reach the chat. Check your signal and try again."); }
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { pass = ""; store.set("rt-pass", null, localStorage); show(); }
    if (!r.ok) throw new Error(j.error || "Something went wrong. Try again.");
    return j;
  }
  function fill(node, text) { // plain text, with web links made tappable
    text.replace(/\*\*/g, "").split(/(https:\/\/[^\s<>"')\]]+)/).forEach((part, i) => {
      if (i % 2 === 0) { node.append(part); return; }
      const end = part.match(/[.,;:!?]+$/), url = end ? part.slice(0, -end[0].length) : part;
      const a = el("a", null, /google\.com\/maps/.test(url) ? "Open in Google Maps" : url.replace(/^https:\/\/(www\.)?/, "").slice(0, 42));
      a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; node.append(a, end ? end[0] : "");
    });
  }
  function draw() {
    log.replaceChildren();
    if (!msgs.length) {
      const s = el("div", "chat-start"); s.append(el("p", null, "Ask about the plan, the places or the weather."));
      ["What's the plan today?", "Will it snow on our drives?", "What still needs booking?"].forEach(q => { const b = el("button", null, q); b.type = "button"; b.onclick = () => send(q); s.append(b); });
      log.append(s);
    }
    msgs.forEach(m => { const b = el("div", "msg " + (m.role === "user" ? "me" : "bot")); m.role === "user" ? b.append(m.text) : fill(b, m.text); log.append(b); });
    if (busy) log.append(el("div", "msg bot wait", "Thinking..."));
    const last = log.lastElementChild;
    if (last && msgs.length) { !busy && last.classList.contains("bot") ? log.scrollTop = last.offsetTop - log.offsetTop - 12 : log.scrollTop = log.scrollHeight; }
  }
  function show() { // passcode screen or chat
    gate.hidden = !!pass; form.hidden = log.hidden = !pass; tab.hidden = !pass; $("#chat-new").hidden = !pass; cards.hidden = true; tab.textContent = "Bookings"; tab.setAttribute("aria-pressed", "false");
    if (pass) draw();
  }
  async function send(q) {
    q = q.trim(); if (!q || busy) return;
    err.textContent = ""; input.value = ""; size(); msgs.push({ role: "user", text: q }); busy = true; draw();
    const m = location.hash.match(/^#day-(\d+)$/);
    try { const r = await call("/chat", { messages: msgs.slice(-12), day: m ? +m[1] : 0 }); msgs.push({ role: "model", text: r.text }); }
    catch (e) { msgs.pop(); input.value = q; size(); (pass ? err : $("#gate-err")).textContent = e.message; }
    busy = false; store.set("rt-chat", JSON.stringify(msgs.slice(-40)), sessionStorage); if (pass) draw();
  }
  const day = iso => iso ? new Date(iso + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
  async function bookings() {
    err.textContent = "";
    if (!cards.hidden) { show(); return; }
    try {
      const { bookings: list } = await call("/bookings");
      cards.replaceChildren(...list.map(b => {
        const c = el("div", "bk"); c.append(el("small", null, day(b.when) + (b.until ? " to " + day(b.until) : "") + " · " + b.via), el("b", null, b.name));
        if (b.where) c.append(el("span", null, b.where));
        c.append(el("code", null, b.code)); if (b.contact) c.append(el("span", null, b.contact)); return c;
      }));
      cards.hidden = false; log.hidden = form.hidden = true; tab.textContent = "Back to chat"; tab.setAttribute("aria-pressed", "true"); cards.scrollTop = 0;
    } catch (e) { err.textContent = e.message; }
  }
  function size() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 120) + "px"; }
  function toggle(on) { box.hidden = !on; open.hidden = on; open.setAttribute("aria-expanded", on); if (on) { show(); (pass ? input : $("#gate-input")).focus(); } else open.focus(); }

  open.onclick = () => toggle(true);
  $("#chat-close").onclick = () => toggle(false);
  $("#chat-new").onclick = () => { if (busy) return; msgs = []; store.set("rt-chat", null, sessionStorage); show(); input.focus(); };
  tab.onclick = bookings;
  box.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Escape") toggle(false); });
  form.onsubmit = e => { e.preventDefault(); send(input.value); };
  input.addEventListener("input", size);
  input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); } });
  gate.onsubmit = async e => {
    e.preventDefault(); const g = $("#gate-err"); g.textContent = ""; pass = $("#gate-input").value.trim(); if (!pass) return;
    const p = pass;
    try { await call("/login"); store.set("rt-pass", p, localStorage); $("#gate-input").value = ""; show(); input.focus(); }
    catch (x) { pass = ""; g.textContent = x.message; }
  };
})();
