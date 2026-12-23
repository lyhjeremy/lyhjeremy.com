#!/usr/bin/env python3
"""Render index.html from projects.json and assets/berlin.json. Run after editing either."""
import json, html, pathlib

ROOT = pathlib.Path(__file__).parent
data = json.loads((ROOT / "projects.json").read_text())
course = json.loads((ROOT / "assets/berlin.json").read_text())
GH = "https://github.com/lyhjeremy/"
PAGES = "https://lyhjeremy.github.io/"  # project sites stay on github.io
SITE = "https://lyhjeremy.com/"  # where this page is served; revert.sh flips it back
REPO = "lyhjeremy.com"  # the repo holding this page
e = html.escape
CARD, MED = "assets/shots/card/", "assets/shots/med/"
NAMES = {slug: name for g in data["groups"] for slug, name, _ in g["projects"]}
FAMILY = {slug: fam for fam, slugs in data["families"].items() for slug in slugs}
# Projects hosted somewhere other than lyhjeremy.github.io/<slug>/ (e.g. Vercel). The writeup
# lives at <site>/overview/ in every case.
SITE_OVERRIDES = data.get("site_overrides", {})
NO_WRITEUP = set(data.get("no_writeup", []))
# Listed while still being built: the write-up stands in for a live site.
IN_PROGRESS = set(data.get("in_progress", []))
missing = [s for s in NAMES if s not in FAMILY]
noimg = [s for s in NAMES if not (ROOT / CARD / f"{s}.jpg").exists()]
assert not noimg, f"no card image for {noimg}"
assert not missing, f"no family for {missing}"

def site(slug):
    if slug in IN_PROGRESS:
        return f"{PAGES}{slug}/overview/"
    return SITE_OVERRIDES.get(slug, f"{PAGES}{slug}/")

def links(slug, code=True):
    out = [] if slug in IN_PROGRESS else [f'<a href="{site(slug)}">Site</a>']
    if slug in IN_PROGRESS:
        out.append(f'<a href="{site(slug)}">Write-up</a>')
    elif slug not in NO_WRITEUP:
        out.append(f'<a href="{site(slug)}overview/">Write-up</a>')
    if code:
        out.append(f'<a href="{GH}{slug}">Code</a>')
    return '<span class="links">' + "".join(out) + "</span>"

def tag(slug):
    f = FAMILY[slug]
    return f'<span class="fam fam-{f}">{f}</span>'

def meta(slug, label=None):
    # The project's name, its kind and its family as one quiet line under a head.
    parts = [f'<span>{e(NAMES[slug])}</span>']
    if label:
        parts.append(f'<span>{e(label)}</span>')
    parts.append(tag(slug))
    return '<p class="meta">' + "".join(parts) + "</p>"

# Charts (2026-12-05): small bar charts, a dumbbell and a log-log scatter, drawn at build time
# from projects.json "charts", which restates numbers already given in the page text.
CH = data.get("charts", {})
import math

def fmtnum(v):
    return f"{v:g}"

def bars(ch, fam):
    out = []
    for r in ch["rows"]:
        label, v, shown, hi = r[0], r[1], r[2], r[3]
        lo = r[4] if len(r) > 4 else None
        w = 100 * v / ch["max"] if ch["max"] else 0
        fill = (f'<span class="bf" style="--w:{100 * lo / ch["max"]:.2f}%"></span><span class="br" style="--l:{100 * lo / ch["max"]:.2f}%;--w:{w - 100 * lo / ch["max"]:.2f}%"></span>'
                if lo is not None else f'<span class="bf" style="--w:{w:.2f}%"></span>')
        out.append(f'<li class="{"hi" if hi else "lo"}"><span class="bl">{e(label)}</span><span class="bt">{fill}</span><span class="bv">{e(shown)}</span></li>')
    return f'<figure class="bars fam-{fam}"><figcaption>{e(ch["title"])}</figcaption><ul>{"".join(out)}</ul></figure>'

def family_bar():
    order = ["workshop", "road", "language", "track", "cellar"]   # the palette's fixed slot order
    fams = [(f, data["families"][f]) for f in order]
    total = sum(len(v) for _, v in fams)
    segs = "".join(f'<span class="seg fam-{f}" style="flex:{len(v)}" data-tip="{f}: {len(v)} projects"></span>' for f, v in fams)
    keys = "".join(f'<li class="fam-{f}"><span class="sw" aria-hidden="true"></span>{f} <b>{len(v)}</b></li>' for f, v in fams)
    return (f'<figure class="fambar"><figcaption>{total} projects in five families, one colour each</figcaption>'
            f'<div class="segs" aria-hidden="true">{segs}</div><ul class="keys">{keys}</ul></figure>')

def dumbbell():
    rows = []
    for slug, name, metric, ft, cl in CH.get("series", []):
        lo, hi = min(ft, cl), max(ft, cl)
        rows.append(f'<li class="fam-{FAMILY[slug]}"><span class="dl"><a href="{site(slug)}">{e(name)}</a><small>{e(metric)}</small></span>'
                    f'<span class="dt"><span class="dline" style="--a:{lo}%;--b:{hi - lo}%"></span>'
                    f'<span class="pin c" style="--x:{cl}%" data-tip="Claude zero-shot: {cl:.1f}%"></span>'
                    f'<span class="pin f" style="--x:{ft}%" data-tip="Fine-tuned: {ft:.1f}%"></span></span>'
                    f'<span class="dv"><b>{ft:.1f}</b> vs {cl:.1f}</span></li>')
    ticks = "".join(f'<span style="--x:{t}%">{t}%</span>' for t in (0, 25, 50, 75, 100))
    return (f'<figure class="dumb"><figcaption><span class="k f"></span>Filled: the fine-tuned small model, in its family colour <span class="k c"></span>Ring: Claude zero-shot</figcaption>'
            f'<ol>{"".join(rows)}</ol><div class="dticks" aria-hidden="true"><span class="dl"></span><span class="dt">{ticks}</span><span class="dv"></span></div></figure>')

def scatter():
    CL = CH.get("cost_latency")
    if not CL:
        return ""
    W, H, L, R, T, B, Z = 960, 470, 84, 28, 20, 56, 64   # Z: height of the $0 lane under the plot
    x0, x1, y0, y1 = -3, 2, -3, 0
    px = lambda s: L + (math.log10(s) - x0) / (x1 - x0) * (W - L - R)
    py = lambda c: T + (y1 - math.log10(c)) / (y1 - y0) * (H - T - B - Z)
    base = H - B - Z
    g = []
    for k in range(x0, x1 + 1):
        x = px(10 ** k)
        lab = {-3: "1 ms", -2: "10 ms", -1: "0.1 s", 0: "1 s", 1: "10 s", 2: "100 s"}[k]
        g.append(f'<line class="grid" x1="{x:.1f}" x2="{x:.1f}" y1="{T}" y2="{H - B}"/><text class="ax" x="{x:.1f}" y="{H - B + 22}" text-anchor="middle">{lab}</text>')
    for k in range(y0, y1 + 1):
        y = py(10 ** k)
        lab = {-3: "$0.001", -2: "$0.01", -1: "$0.10", 0: "$1"}[k]
        g.append(f'<line class="grid" x1="{L}" x2="{W - R}" y1="{y:.1f}" y2="{y:.1f}"/><text class="ax" x="{L - 10}" y="{y + 4:.1f}" text-anchor="end">{lab}</text>')
    lane = base + Z / 2 + 6
    g.append(f'<line class="axis" x1="{L}" x2="{W - R}" y1="{base + 8}" y2="{base + 8}"/><text class="ax" x="{L - 10}" y="{lane + 4:.1f}" text-anchor="end">$0</text>')
    g.append(f'<text class="ax t" x="{(L + W - R) / 2:.0f}" y="{H - 8}" text-anchor="middle">Median time per answer (log scale)</text>')
    g.append(f'<text class="ax t" x="16" y="{T + (base - T) / 2:.0f}" text-anchor="middle" transform="rotate(-90 16 {T + (base - T) / 2:.0f})">Cost per answer (log scale)</text>')
    # label placement: dx, dy, anchor, per point, tuned by eye on the render
    P = {"Marathon coach": (10, -10, "start"), "Training agent": (-12, 4, "end"), "Retirement agent": (-12, -8, "end"),
         "Itinerary checker": (-12, 16, "end"), "Sommelier extraction": (-12, 4, "end"), "Pairing agent": (-12, 4, "end"),
         "Receipt Auditor, Claude": (-12, 4, "end"), "Menu Decoder, Haiku (10 dishes)": (-12, 20, "end"),
         "One in a Hundred": (12, 4, "start"), "Receipt Auditor, local": (-12, -12, "end"), "Sommelier retrieval": (12, -12, "start"),
         "Menu Decoder, local": (12, 4, "start")}
    pts = []
    for slug, name, cost, lat, tip in CL["paid"]:
        x, y = px(lat), py(cost)
        dx, dy, an = P.get(name, (10, 4, "start"))
        pts.append((x, y, slug, name, f"{NAMES[slug]}: {tip}", dx, dy, an))
    LANE_DY = {"Receipt Auditor, local": -9, "Sommelier retrieval": 9, "Validated": -9, "Menu Decoder, local": 9}
    for slug, name, lat, tip in CL["free"]:
        x = px(lat)
        dx, dy, an = P.get(name, (10, 4, "start"))
        pts.append((x, lane + LANE_DY.get(name, 0), slug, name, f"{NAMES[slug]}: $0, {tip}", dx, dy, an))
    # phone version: one row per project, time on a log track, cost as text
    def tfmt(s):
        return f"{s * 1000:g} ms" if s < 1 else f"{s:g} s"
    rows = sorted([(lat, slug, name, f"${cost:.2f}" if cost >= 0.1 else f"${cost:g}") for slug, name, cost, lat, _ in CL["paid"]]
                  + [(lat, slug, name, "$0") for slug, name, lat, _ in CL["free"]])
    lat_list = "".join(
        f'<li class="fam-{FAMILY[slug]}"><span class="ln">{e(name)}</span><span class="lt"><span class="pin f" style="--x:{(math.log10(lat) - x0) / (x1 - x0) * 100:.1f}%"></span></span>'
        f'<span class="lv">{tfmt(lat)}, {cost}</span></li>' for lat, slug, name, cost in rows)
    for x, y, slug, name, tip, dx, dy, an in pts:
        g.append(f'<g class="pt fam-{FAMILY[slug]}" tabindex="0" role="img" aria-label="{e(tip)}" data-tip="{e(tip)}">'
                 f'<circle cx="{x:.1f}" cy="{y:.1f}" r="7"/><text x="{x + dx:.1f}" y="{y + dy:.1f}" text-anchor="{an}">{e(name)}</text></g>')
    return (f'<figure class="scatter"><figcaption>What one answer costs and how long it takes, for each AI project with both measured</figcaption>'
            f'<div class="scroll"><svg viewBox="0 0 {W} {H}" role="group" aria-label="Cost against time per answer">{"".join(g)}</svg></div>'
            f'<ol class="lat">{lat_list}</ol><p class="lat-axis"><span>1 ms</span><span>1 s</span><span>100 s</span></p></figure>')

# Case studies (2026-11-13): one row per flagship, figure or demo video beside a short
# problem / built / result / failure / next list.
def media(c):
    m = c.get("media", {})
    if m.get("video"):
        return (f'<video controls preload="none" playsinline poster="{m["poster"]}" width="1280" height="800" '
                f'aria-label="{e(c["figcap"])}"><source src="{m["video"]}" type="video/mp4"></video>')
    src = m.get("img", f'{MED}{c["slug"]}.jpg')
    return f'<a href="{site(c["slug"])}overview/" tabindex="-1" aria-hidden="true"><img src="{src}" alt="" loading="lazy" width="1000" height="625"></a>'

def case(c):
    rows = "".join(f'<div class="k-{key}"><dt>{k}</dt><dd>{e(c[key])}</dd></div>' for k, key in
                   (("Problem", "problem"), ("Built", "built"), ("Result", "result"), ("Failure", "failure"), ("Next", "next")) if c.get(key))
    meth = "".join(f'<li>{e(m)}</li>' for m in c.get("methods", []))
    charts = "".join(bars(ch, FAMILY[c["slug"]]) for ch in CH.get("cases", {}).get(c["slug"], []))
    return (f'<li class="case fam-{FAMILY[c["slug"]]}" id="w-{c["slug"]}"><div class="case-side"><figure class="case-fig"><div class="frame">{media(c)}</div><figcaption>{e(c["figcap"])}</figcaption></figure>'
            f'<div class="case-charts">{charts}</div></div>'
            f'<div class="case-text"><h3><a href="{site(c["slug"])}overview/">{e(c["headline"])}</a></h3>{meta(c["slug"], c["label"])}'
            f'<dl class="cdl">{rows}</dl><ul class="meth" aria-label="Methods">{meth}</ul>{links(c["slug"])}</div></li>')

cases = "".join(case(c) for c in data.get("cases", []))

# Methods matrix: which project shows which technique, each mark linking to the evidence.
M = data.get("methods", {"cols": [], "rows": []})
mcols = M["cols"]
mhead = "".join(f'<th scope="col"><button type="button" data-col="{j}" aria-pressed="false">{e(c)}</button></th>' for j, c in enumerate(mcols))
def mcell(j, v, fam=""):
    if not v:
        return f'<td data-col="{j}"><span class="vh">no</span></td>'
    href = v if isinstance(v, str) else None
    mark = f'<span class="mk fam-{fam}" aria-hidden="true"></span><span class="vh">yes</span>'
    return f'<td data-col="{j}" class="on">' + (f'<a href="{href}" title="{e(mcols[j])}: see the evidence">{mark}</a>' if href else mark) + '</td>'
mrows = "".join(
    f'<tr><th scope="row"><a href="{site(r["slug"])}overview/">{e(NAMES[r["slug"]])}</a></th>'
    + "".join(mcell(j, r["marks"].get(c), FAMILY[r["slug"]]) for j, c in enumerate(mcols)) + '</tr>' for r in M["rows"])
mcount = {c: sum(1 for r in M["rows"] if r["marks"].get(c)) for c in mcols}

proof = "".join(f'<li class="fam-{FAMILY[p["slug"]]}"><a href="{site(p["slug"])}overview/"><span class="v">{e(p["stat"])}</span><span class="l">{e(p["label"])}</span></a>'
                f'{bars(CH["proof"][p["slug"]], FAMILY[p["slug"]]) if p["slug"] in CH.get("proof", {}) else ""}</li>'
                for p in data.get("proof", []))
changelog = "".join(f'<li><time datetime="{c["date"]}">{e(c["when"])}</time><p>{c["html"]}</p></li>' for c in data.get("changelog", []))

S = data["series"]
sup = lambda m: f"<sup>{m}</sup>" if m else ""
series_rows = "".join(
    f'<tr><th scope="row"><a href="{site(r["slug"])}">{e(r["name"])}</a></th><td>{e(r["task"])}</td>'
    f'<td class="num strong">{e(r["ft"])}</td>'
    f'<td class="num">{e(r["claude"])}{sup(r["mark"])}</td>'
    f'<td>{links(r["slug"], code=False)}</td></tr>' for r in S["rows"])
series_notes = "".join(f'<li><sup>{k}</sup> {e(v)}</li>' for k, v in S["notes"].items())

stories = "".join(
    f'<article class="story fam-{FAMILY[s["slug"]]}{" lead" if i == 0 else ""}"><figure><a class="frame" href="{site(s["slug"])}overview/" tabindex="-1">'
    f'<img src="{CARD}{s["slug"]}.jpg" alt="{e(s["figcap"])}" loading="lazy" width="720" height="450"></a>'
    f'<figcaption>{e(s["figcap"])}</figcaption></figure>'
    f'<h3><a href="{site(s["slug"])}overview/">{e(s["headline"])}</a></h3>{meta(s["slug"])}<p>{e(s["text"])}</p></article>'
    for i, s in enumerate(data["stories"]))

numbers = "".join(
    f'<li class="fam-{FAMILY[t["slug"]]}"><a href="{site(t["slug"])}"><span class="v">{e(t["stat"])}</span>'
    f'<span class="l">{e(t["label"])}</span></a></li>' for t in data["numbers"])

index = "".join(
    f'<section class="group" id="g-{g["id"]}"><h3>{e(g["title"])} <span class="count">{len(g["projects"])}</span></h3><ol>'
    + "".join(f'<li data-fam="{FAMILY[slug]}" class="fam-{FAMILY[slug]}"><a class="thumb" href="{site(slug)}" tabindex="-1" aria-hidden="true">'
              f'<img src="{CARD}{slug}.jpg" alt="" loading="lazy" width="720" height="450"></a>'
              f'<span class="pn"><a class="pname" href="{site(slug)}">{e(name)}</a>{tag(slug)}</span>'
              f'<span class="sum">{e(summary)}</span>{links(slug)}</li>' for slug, name, summary in g["projects"])
    + "</ol></section>" for g in data["groups"])
legend = (f'<button type="button" class="all" data-fam="" aria-pressed="true">All <span>{len(NAMES)}</span></button>'
          + "".join(f'<button type="button" data-fam="{fam}" aria-pressed="false">{tag(slugs[0])} <span>{len(slugs)}</span></button>'
                    for fam, slugs in data["families"].items()))

n = len(NAMES)
RESUME = "assets/Jeremy-Lee-Resume-AI-Engineer.pdf"
evidence_rows = "".join(
    f'<tr><th scope="row"><a href="{site(r["slug"])}overview/">{e(r["name"])}</a></th><td>{e(r["evalset"])}</td>'
    f'<td class="strong">{e(r["result"])}</td><td class="mono">{e(r["cost"])}</td><td class="mono">{e(r["latency"])}</td>'
    f'<td>{e(r["failure"])}</td></tr>' for r in data.get("evidence", []))
def job_charts(org):
    for key, charts in CH.get("jobs", {}).items():
        if org.startswith(key):
            return '<div class="job-charts">' + "".join(bars(ch, "career") for ch in charts) + '</div>'
    return '<div class="job-charts"></div>'
jobs = "".join(
    f'<li><p class="when">{e(j["when"])}</p><div><h3>{e(j["role"])}<span class="org">{e(j["org"])}</span></h3>'
    f'<p>{e(j["text"])}</p></div>{job_charts(j["org"])}</li>' for j in data.get("jobs", []))
nw = sum(1 for s in NAMES if s not in NO_WRITEUP)
# Frame the drawing on the course's own bounding box plus a margin, so it fills the figure.
import re
_xy = [tuple(map(float, m)) for m in re.findall(r"(-?[\d.]+),(-?[\d.]+)", course["path"])]
PAD = 0.08
VB = [min(x for x, _ in _xy) - PAD, min(y for _, y in _xy) - PAD]
VB += [max(x for x, _ in _xy) + PAD - VB[0], max(y for _, y in _xy) + PAD - VB[1]]
VB = [round(v, 4) for v in VB]
course_json = json.dumps({"terms": course["terms"], "vb": VB}, separators=(",", ":"))

# Head metadata: link-preview card (og.png, made by _ai-projects-tooling/og-cards/make_cards.py)
# and Person structured data.
DESC = (f"Jeremy Lee, AI engineer in Los Angeles, open to relocation. LLM apps on Claude and MCP, each with a frozen eval set, "
        f"a baseline, and measured cost and latency. {n} projects. UCLA Anderson MSBA.")
PERSON = json.dumps({
    "@context": "https://schema.org", "@type": "Person", "name": "Jeremy Lee", "url": SITE.rstrip("/"),
    "jobTitle": "AI Engineer",
    "address": {"@type": "PostalAddress", "addressLocality": "Los Angeles", "addressRegion": "CA",
                "addressCountry": "US"},
    "sameAs": ["https://github.com/lyhjeremy", "https://www.linkedin.com/in/lyhjeremy/"],
    "alumniOf": [{"@type": "CollegeOrUniversity", "name": "UCLA Anderson School of Management"},
                 {"@type": "CollegeOrUniversity", "name": "The University of Hong Kong"}],
}, separators=(",", ":")).replace("</", "<\\/")

# Hub cards (2026-12-05): one card per case study, its headline chart, linking to the full case on projects/.
def card(c):
    slug, fam = c["slug"], FAMILY[c["slug"]]
    m = c.get("media", {})
    img = m.get("poster") or m.get("img") or f"{MED}{slug}.jpg"
    ch = CH.get("cases", {}).get(slug, [])
    return (f'<li class="card fam-{fam}"><a class="frame" href="projects/#w-{slug}" tabindex="-1" aria-hidden="true">'
            f'<img src="{img}" alt="" loading="lazy" width="1280" height="800"></a>'
            f'<h3><a href="projects/#w-{slug}">{e(c["headline"])}</a></h3>{meta(slug, c["label"])}'
            f'{bars(ch[0], fam) if ch else ""}'
            f'<p class="links"><a href="projects/#w-{slug}">Case study</a><a href="{site(slug)}overview/">Write-up</a><a href="{GH}{slug}">Code</a></p></li>')
cards = "".join(card(c) for c in data.get("cases", []))
ncases = len(data.get("cases", []))

def head(title, desc, url, prefix=""):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:type" content="website">
<meta property="og:image" content="{SITE}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Jeremy Lee, AI engineer, with the Berlin Marathon course">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{SITE}og.png">
<script type="application/ld+json">{PERSON}</script>
<link rel="preload" href="{prefix}assets/fonts/Sora-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{prefix}assets/site.css">
<script>
try{{{{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);}}}}catch(err){{{{}}}}
</script>
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<div class="banner">
  <div class="container"><p>AI engineer in Los Angeles, open to relocation</p><a href="mailto:lyhjeremy@gmail.com">lyhjeremy@gmail.com</a></div>
</div>
'''

def topbar(links):
    return f'''<header class="top">
  <div class="container">
    <a class="brand" href="{SITE}">Jeremy Lee</a>
    <nav aria-label="Page">
      {links}
      <button type="button" id="theme-toggle" hidden aria-pressed="false">Dark</button>
    </nav>
  </div>
</header>
'''

FOOT = f'''<footer class="foot">
  <div class="container">
    <p class="close">Jeremy Lee, AI engineer, Los Angeles.</p>
    <ul class="foot-links"><li><a href="mailto:lyhjeremy@gmail.com">Email</a></li><li><a href="{RESUME}">Resume</a></li><li><a href="https://www.linkedin.com/in/lyhjeremy/">LinkedIn</a></li><li><a href="https://github.com/lyhjeremy">GitHub</a></li></ul>
    <p class="small">Images are figures from each project’s write-up or captures of its live site. No analytics, no cookies and no third-party requests; the theme choice stays in your browser. <a href="{GH}{REPO}">Source for this page</a>.</p>
  </div>
</footer>
'''
SCRIPT_TIP = f'''<script>
(function(){{
  var tip=document.createElement("div");tip.className="tip";tip.setAttribute("role","status");tip.hidden=true;document.body.appendChild(tip);
  function show(el){{tip.textContent=el.getAttribute("data-tip");tip.hidden=false;var r=el.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
    var x=Math.min(Math.max(8,r.left+r.width/2-w/2),innerWidth-w-8),y=r.top-h-10;if(y<8)y=r.bottom+10;tip.style.transform="translate("+x+"px,"+y+"px)";}}
  function hide(){{tip.hidden=true;}}
  document.addEventListener("pointerover",function(ev){{var t=ev.target.closest&&ev.target.closest("[data-tip]");if(t)show(t);}});
  document.addEventListener("pointerout",function(ev){{if(ev.target.closest&&ev.target.closest("[data-tip]"))hide();}});
  document.addEventListener("focusin",function(ev){{var t=ev.target.closest&&ev.target.closest("[data-tip]");if(t)show(t);else hide();}});
  addEventListener("scroll",hide,{{passive:true}});
}})();
</script>
'''
SCRIPT_PLAY = f'''<script>
(function(){{
  document.querySelectorAll(".case-fig video").forEach(function(v){{
    v.removeAttribute("controls");
    var b=document.createElement("button");b.type="button";b.className="play";b.textContent="Play";
    b.setAttribute("aria-label","Play the demo: "+(v.getAttribute("aria-label")||""));
    b.addEventListener("click",function(){{v.setAttribute("controls","");b.remove();v.play();v.focus();}});
    v.parentNode.appendChild(b);
  }});
}})();
</script>
'''
JS_MATRIX = f'''(function(){{
  var t=document.querySelector(".matrix");if(!t)return;var cur=null;
  t.querySelector("thead").addEventListener("click",function(ev){{
    var b=ev.target.closest("button");if(!b)return;var c=b.getAttribute("data-col");cur=(cur===c)?null:c;
    t.querySelectorAll("thead button").forEach(function(x){{x.setAttribute("aria-pressed",x.getAttribute("data-col")===cur?"true":"false");}});
    t.querySelectorAll("tbody tr").forEach(function(tr){{tr.hidden=cur!==null&&!tr.querySelector('td[data-col="'+cur+'"].on');}});
    t.classList.toggle("filtered",cur!==null);t.setAttribute("data-col",cur||"");
  }});
}})();
'''
JS_TOGGLE = f'''(function(){{
  var root=document.documentElement,btn=document.getElementById("theme-toggle");
  function dark(){{var t=root.getAttribute("data-theme");return t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;}}
  function render(){{btn.textContent=dark()?"Light":"Dark";btn.setAttribute("aria-pressed",dark()?"true":"false");}}
  btn.hidden=false;render();
  btn.addEventListener("click",function(){{
    var next=dark()?"light":"dark";root.setAttribute("data-theme",next);
    try{{localStorage.setItem("theme",next);}}catch(err){{}}
    render();if(window.redrawPen)window.redrawPen(true);
  }});
}})();
'''
JS_FOLD = f'''(function(){{
  if(!matchMedia("(max-width:600px)").matches)return;
  document.querySelectorAll(".group").forEach(function(g){{
    var items=g.querySelectorAll("li");if(items.length<=5)return;
    for(var i=4;i<items.length;i++)items[i].classList.add("folded");
    var b=document.createElement("button");b.type="button";b.className="showall";
    b.textContent="Show all "+items.length;
    b.addEventListener("click",function(){{items.forEach(function(li){{li.classList.remove("folded");}});b.remove();}});
    g.appendChild(b);
  }});
  var bar=document.querySelector(".legend");
  if(bar)bar.addEventListener("click",function(){{document.querySelectorAll(".group li.folded").forEach(function(li){{li.classList.remove("folded");}});document.querySelectorAll(".showall").forEach(function(b){{b.remove();}});}});
}})();
'''
JS_LEGEND = f'''(function(){{
  var bar=document.querySelector(".legend");if(!bar)return;bar.hidden=false;
  var btns=bar.querySelectorAll("button"),groups=document.querySelectorAll(".group");
  bar.addEventListener("click",function(ev){{
    var b=ev.target.closest("button");if(!b)return;var f=b.getAttribute("data-fam");
    btns.forEach(function(x){{x.setAttribute("aria-pressed",x===b?"true":"false");}});
    groups.forEach(function(g){{var n=0;g.querySelectorAll("li").forEach(function(li){{var on=!f||li.getAttribute("data-fam")===f;li.hidden=!on;if(on)n++;}});
      g.hidden=n===0;g.querySelector(".count").textContent=n;}});
  }});
}})();
'''
JS_PEN = f'''(function(){{
  var root=document.documentElement,C={course_json},cv=document.getElementById("pen"),again=document.getElementById("redraw");
  if(!cv||!cv.getContext)return;
  var ctx=cv.getContext("2d"),T=C.terms,still=matchMedia("(prefers-reduced-motion: reduce)"),raf=0,trail=[],t0=0,DUR=9000,STEPS=900;
  function at(t,upto){{var x=0,y=0,pts=[[0,0]];for(var i=0;i<upto;i++){{var a=2*Math.PI*T[i][0]*t+T[i][2];x+=T[i][1]*Math.cos(a);y+=T[i][1]*Math.sin(a);pts.push([x,y]);}}return pts;}}
  function css(n){{return getComputedStyle(root).getPropertyValue(n).trim();}}
  function size(){{var r=cv.getBoundingClientRect(),d=window.devicePixelRatio||1;cv.width=r.width*d;cv.height=r.height*d;var V=C.vb,k=cv.width/V[2];ctx.setTransform(k,0,0,k,-V[0]*k,-V[1]*k);}}
  function line(pts,col,w){{ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(var i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.stroke();}}
  function frame(now){{
    var p=Math.max(0,Math.min((now-t0)/DUR,1)),n=Math.floor(p*STEPS),px=C.vb[2]/cv.width;
    while(trail.length<=n){{var q=at(trail.length/STEPS,T.length);trail.push(q[q.length-1]);}}
    ctx.clearRect(C.vb[0],C.vb[1],C.vb[2],C.vb[3]);
    if(p<1){{
      var arms=at(n/STEPS,40);ctx.strokeStyle=css("--rule");ctx.lineWidth=px;
      for(var i=1;i<arms.length;i++){{ctx.beginPath();ctx.arc(arms[i-1][0],arms[i-1][1],T[i-1][1],0,2*Math.PI);ctx.stroke();}}
      line(arms,css("--ink-2"),1.2*px);
    }}
    line(trail,css("--signal"),2.4*px);
    if(p<1)raf=requestAnimationFrame(frame);else again.hidden=false;
  }}
  function finish(){{trail=[];for(var i=0;i<=STEPS;i++){{var q=at(i/STEPS,T.length);trail.push(q[q.length-1]);}}ctx.clearRect(C.vb[0],C.vb[1],C.vb[2],C.vb[3]);line(trail,css("--signal"),2.4*C.vb[2]/cv.width);}}
  window.redrawPen=function(keep){{
    cancelAnimationFrame(raf);size();
    if(keep||still.matches){{finish();again.hidden=still.matches;return;}}
    trail=[];again.hidden=true;t0=performance.now();raf=requestAnimationFrame(frame);
  }};
  again.addEventListener("click",function(){{window.redrawPen(false);}});
  addEventListener("resize",function(){{if(!again.hidden||still.matches)window.redrawPen(true);}});
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change",function(){{window.redrawPen(true);}});
  window.redrawPen(false);
}})();
'''
# Old hub anchors for sections that moved to projects/ follow them there.
JS_MOVED = '''(function(){
  var h=location.hash.slice(1);
  if(h&&!document.getElementById(h)&&/^(w-|g-|methods$|series$|stories$|index$|log$)/.test(h))location.replace("projects/#"+h);
})();
'''

# ---- the hub: what a recruiter needs, in order
hub = (head("Jeremy Lee: AI engineer", DESC, SITE)
  + topbar('<a class="opt-s" href="#experience">Experience</a>\n      <a href="#work">Work</a>\n      <a class="opt" href="#evals">Evals</a>\n      <a class="opt" href="#about">Background</a>\n      <a href="projects/">All projects</a>')
  + '\n<main id="main">\n' + f'''<section class="hero">
  <div class="container stage">
    <div class="namecard">
      <h1>Jeremy Lee</h1>
      <p class="lead">I build LLM systems and the evals that show whether they work.</p>
      <p class="actions"><a class="btn primary" href="mailto:lyhjeremy@gmail.com">Email me</a><span class="alt"><a href="{RESUME}">Resume (PDF)</a><a href="https://www.linkedin.com/in/lyhjeremy/">LinkedIn</a><a href="https://github.com/lyhjeremy">GitHub</a></span></p>
    </div>
    <figure class="course">
      <div class="course-box" style="aspect-ratio:{VB[2]:.3f}/{VB[3]:.3f}">
        <svg viewBox="{" ".join(map(str, VB))}" role="img" aria-labelledby="course-cap">
          <path class="ghost" d="{course["path"]}"/>
          <rect class="startmark" x="{course["start"][0] - 0.03:.4f}" y="{course["start"][1] - 0.03:.4f}" width="0.06" height="0.06"/>
        </svg>
        <canvas id="pen" aria-hidden="true"></canvas>
      </div>
      <figcaption id="course-cap">The Berlin Marathon course, {course["km"]:.1f} km as recorded in a public GPX of the 2023 race, redrawn by {len(course["terms"])} rotating circles: a Fourier series, the method behind <a href="{site("fourier-pen")}">Fourier Pen</a>. I ran it in 2:48. <button type="button" id="redraw" hidden>Draw it again</button></figcaption>
    </figure>
  </div>
  <div class="container">
    <ul class="proof figs" aria-label="Three results">{proof}</ul>
  </div>
</section>
<section class="brief" aria-label="In brief">
  <div class="container">
    <div class="brief-text"><p class="statement">The evals: a frozen test set, a baseline, the cost and latency of every answer, and the failures written down.</p>
    <p class="sub">Most recently I led a natural-language analytics platform on Claude and MCP at Kandu, a stroke-recovery health company. Before that: data scientist at InstaAgent (Y Combinator), and nine years as co-founder and Chief Strategy Officer of an education company that grew enrollment 5.2 times. MSBA at UCLA Anderson, December 2026.</p></div>
  </div>
</section>
<section class="sec gap-s" id="experience">
  <div class="container">
    <div class="head"><h2>Where I have shipped this</h2></div>
    <ol class="jobs">{jobs}</ol>
    <p class="contact"><a class="btn" href="{RESUME}">Full resume (PDF)</a></p>
  </div>
</section>

<section class="sec gap" id="work">
  <div class="container">
    <div class="head"><h2>{ncases} systems, each with its eval and its failure</h2><div class="head-text"><p class="intro">One chart per system: the baseline in grey, my result in its family colour. Each card opens the full case study, with the failure I found and what I would fix next.</p></div></div>
    <ol class="cards">{cards}</ol>
    <div class="more">{family_bar()}<p><a class="btn" href="projects/">See all {n} projects</a></p></div>
  </div>
</section>

<section class="sec band" id="evals">
  <div class="container">
    <div class="head"><h2>The numbers behind the AI projects</h2><div class="head-text"><p class="intro">Each AI project is scored on a test set frozen before its first run, against a baseline, with the cost and time of every answer. <a href="projects/#evals">The full table</a> lists each eval set and its main failure.</p></div></div>
    {scatter()}
  </div>
</section>
<section class="sec gap" id="about">
  <div class="container">
    <div class="head"><h2>Background</h2></div>
    <ul class="facts" aria-label="In brief">
    <li><span class="v">3.92</span> GPA in the MSBA</li>
    <li><span class="v">14</span> marathons</li>
    <li><span class="v">2:48</span> in Berlin</li>
    <li><span class="v">WSET 3</span> in wine</li>
    <li><span class="v">MSBA</span> UCLA Anderson</li>
    </ul>
    <div class="about">
      <div class="about-text">
        <p>I spent nine years running a business before I wrote production code. I co-founded Casual Ace Learning Centre in Hong Kong and, as Chief Strategy Officer, grew enrollment 5.2 times to more than 1,000 students across eight locations, and shipped its learning platform, LLM tutor included. That is why my projects report cost and failure modes next to accuracy. I came to AI engineering through an MSBA at UCLA Anderson (GPA 3.92), after graduate analytics coursework at Georgia Tech and a BBA in Accounting and Finance from the University of Hong Kong.</p>
        <p>Outside work I have run 14 marathons, with a best of 2:48 in Berlin, and I hold WSET Level 3 in wine. Between them they account for most of the questions on this page.</p>
        <p class="contact"><a class="btn" href="mailto:lyhjeremy@gmail.com">lyhjeremy@gmail.com</a><a class="btn" href="{RESUME}">Resume (PDF)</a><a class="btn" href="https://www.linkedin.com/in/lyhjeremy/">LinkedIn</a></p>
      </div>
      <dl class="skills">
        <dt>Modeling</dt><dd>scikit-learn, PyTorch, XGBoost. Regression, classification, clustering, time series, survival analysis, causal inference, A/B testing.</dd>
        <dt>LLM systems</dt><dd>Claude and MCP, tool use, agents (LangGraph), RAG (BM25, dense, cross-encoder reranking), LoRA fine-tuning, evals with frozen gold sets and LLM judges, grounding checks, cost and latency measurement.</dd>
        <dt>Engineering</dt><dd>Python, TypeScript, SQL, FastAPI, React, Git, CI/CD, GCP, Claude Code.</dd>
        <dt>Optimization</dt><dd>Gurobi; LP, IP, QP and non-convex programs; branch-and-bound, duality, Monte Carlo simulation.</dd>
        <dt>Data</dt><dd>Snowflake, dbt, Airflow, Spark, R, Tableau, Power BI. Apps deployed on Render, Vercel and GitHub Pages.</dd>
      </dl>
    </div>
  </div>
</section>
</main>
''' + FOOT + SCRIPT_TIP + "<script>\n" + JS_TOGGLE + JS_PEN + JS_MOVED + "</script>\n</body>\n</html>\n")
(ROOT / "index.html").write_text(hub)

# ---- projects/: the full catalogue and the evidence
PDESC = (f"All {n} of Jeremy Lee's projects and their write-ups, with the case studies, "
         f"eval table, fine-tuning results and methods behind them.")
proj = (head(f"All {n} projects: Jeremy Lee", PDESC, f"{SITE}projects/", "../")
  + topbar('<a href="../">Summary</a>\n      <a class="opt-s" href="#index">List</a>\n      <a href="#work">Case studies</a>\n      <a class="opt" href="#evals">Evals</a>\n      <a class="opt" href="#series">Fine-tuning</a>\n      <a class="opt" href="#methods">Methods</a>')
  + '\n<main id="main">\n' + f'''<section class="phead">
  <div class="container">
    <h1>All {n} projects and their evals</h1>
    <p class="lead">Each has a write-up, and all but those still being built have a live site. The evidence follows the list.</p>
    <p class="actions"><a class="btn primary" href="mailto:lyhjeremy@gmail.com">Email me</a><span class="alt"><a href="../">Back to the summary</a><a href="{RESUME}">Resume (PDF)</a></span></p>
    {family_bar()}
  </div>
</section>
<section class="sec gap-s" id="index">
  <div class="container">
    <div class="head"><h2>The list, by kind</h2><div class="head-text">
    <p class="intro">{n} projects, each with a live site and {nw} with a write-up. Each site has its own look, in one of five families. Pick a family to narrow the list.</p>
    <div class="legend" role="group" aria-label="Show one family" hidden>{legend}</div></div></div>
    {index}
  </div>
</section>
<section class="sec gap-l" id="work">
  <div class="container">
    <div class="head"><h2>{len(data.get("cases", []))} systems, each with its eval and its failure</h2><div class="head-text"><p class="intro">Each one names the problem, what I built, the measured result against a baseline, the failure I found, and what I would do next. The full write-up behind each has the test set, the raw outputs and the code.</p></div></div>
    <ol class="cases">{cases}</ol>
  </div>
</section>
<section class="sec band" id="evals">
  <div class="container">
    <div class="head"><h2>The numbers behind the AI projects</h2><div class="head-text"><p class="intro">Each row comes from the project’s own eval files: a test set frozen before the first run, the baseline it has to beat, what an answer costs at API prices and how long it takes. The last column is the failure I would fix next.</p></div></div>
    {scatter()}
    <div class="scroll"><table class="bench evid">
      <thead><tr><th scope="col">Project</th><th scope="col">Frozen eval set</th><th scope="col">Result vs baseline</th><th scope="col">Cost per task</th><th scope="col">Latency</th><th scope="col">Main failure</th></tr></thead>
      <tbody>{evidence_rows}</tbody>
    </table></div>
    <p class="notes small">Cost is the API-equivalent price reported by the Claude CLI; local-model timings are on an Apple M4 laptop. n is given where it is small.</p>
  </div>
</section>
<section class="sec gap-l" id="series">
  <div class="container">
    <div class="head"><h2>The fine-tuning series</h2><div class="head-text"><p class="intro">{e(S["intro"])}</p></div></div>
    {dumbbell()}
    <div class="scroll"><table class="bench">
      <thead><tr><th scope="col">App</th><th scope="col">What the small model does</th><th scope="col" class="num">Fine-tuned</th><th scope="col" class="num">Claude zero-shot</th><th scope="col"><span class="vh">Links</span></th></tr></thead>
      <tbody>{series_rows}</tbody>
    </table></div>
    <ol class="notes">{series_notes}</ol>
  </div>
</section>
<section class="sec gap" id="methods">
  <div class="container">
    <div class="head"><h2>Where each technique is used</h2><div class="head-text"><p class="intro">A filled square means the project’s write-up shows that technique with a measured result. Pick a column to see only those projects.</p></div></div>
    <div class="scroll sheet"><table class="matrix">
      <thead><tr><th scope="col">Project</th>{mhead}</tr></thead>
      <tbody>{mrows}</tbody>
    </table></div>
  </div>
</section>
<section class="sec gap" id="stories">
  <div class="container">
    <div class="head"><h2>Data stories</h2><div class="head-text"><p class="intro">Running and wine supply most of the questions.</p></div></div>
    <div class="stories">{stories}</div>
    <ul class="numbers figs">{numbers}</ul>
  </div>
</section>
<section class="sec gap" id="log">
  <div class="container">
    <div class="head"><h2>Recent work on these projects</h2><div class="head-text"><p class="intro">Dated changes, newest first. Corrections are listed with the upgrades.</p></div></div>
    <ol class="log">{changelog}</ol>
  </div>
</section>
</main>
''' + FOOT + SCRIPT_TIP + SCRIPT_PLAY + "<script>\n" + JS_MATRIX + JS_TOGGLE + JS_FOLD + JS_LEGEND + "</script>\n</body>\n</html>\n")
for a in (' src="assets/', ' href="assets/', ' poster="assets/'):
    proj = proj.replace(a, a.replace('"assets/', '"../assets/'))
(ROOT / "projects").mkdir(exist_ok=True)
(ROOT / "projects" / "index.html").write_text(proj)
print(f"wrote index.html and projects/index.html, {n} projects")
