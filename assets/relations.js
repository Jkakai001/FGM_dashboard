/* FGM Data Explorer — "Indicators together": attitudes, prevalence and risk across survey rounds, side by side.
   Data: window.FGM.abr (admin-1 and national direct estimates for each survey round). Builds on common.js. */
(function () {
  const X = window.FGMX, D = X.D, $ = (id) => document.getElementById(id), esc = X.esc;
  const tip = X.tipper($("tip"));
  $("built").textContent = D.built;

  // ---------------------------------------------------------------- data
  const BASE = (D.abr || []).map((r) => ({ iso: r[0], lvl: r[1], id: r[2], m: r[3], sid: r[4], type: r[5], year: r[6], v: r[7], lo: r[8], hi: r[9], n: r[10], cl: r[11] }));
  // Kenya's former provinces for every DHS round (counties exist only from 2014); used instead of the counties when chosen
  const PROV = (D.abp || []).map((r) => ({ iso: r[0], lvl: 1, id: r[1], m: r[3], sid: r[4], type: r[5], year: r[6], v: r[7], lo: r[8], hi: r[9], n: r[10], cl: r[11] }));
  const PNAMES = {};
  (D.abp || []).forEach((r) => (PNAMES[r[0] + "|" + r[1]] = r[2]));
  const hasProv = (iso) => PROV.some((r) => r.iso === iso);
  let ROWS = BASE, IDX = {};
  function setGeo() {
    ROWS = isProv() ? BASE.filter((r) => !(r.iso === S.c && r.lvl === 1)).concat(PROV.filter((r) => r.iso === S.c)) : BASE;
    IDX = {};
    ROWS.forEach((r) => { const k = `${r.iso}|${r.m}|${r.sid}`; const o = IDX[k] || (IDX[k] = { nat: null, areas: {} }); if (r.lvl === 0) o.nat = r; else o.areas[r.id] = r; });
  }
  const ISOS = [...new Set(BASE.map((r) => r.iso))].filter((i) => X.cty[i]).sort((a, b) => X.cty[a].country.localeCompare(X.cty[b].country));
  const NAMES = {};
  (D.est || []).forEach((e) => { if (e[1] === 1) NAMES[e[0] + "|" + e[2]] = e[3]; });
  const areaName = (iso, id) => (isProv() && PNAMES[iso + "|" + id]) || NAMES[iso + "|" + id] || id;
  const isProv = () => S.geo === "prov" && hasProv(S.c);
  const lvlL = () => (isProv() ? "Former province" : X.levelLabel(S.c, 1));
  const lvlP = () => (isProv() ? "Former provinces" : X.levelPlural(S.c, 1));
  const lvlLP = () => (isProv() ? "former provinces" : X.lowerPlural(S.c, 1));
  const yearsOf = (rows, iso) => [...new Set(rows.filter((r) => r.iso === iso && r.lvl === 1).map((r) => r.year))].sort();
  const roundsOf = (iso, m, src) => {
    const seen = {};
    ROWS.forEach((r) => { if (r.iso === iso && r.m === m && (src !== "dhs" || r.type === "DHS")) seen[r.sid] = { sid: r.sid, type: r.type, year: r.year }; });
    return Object.values(seen).sort((a, b) => a.year - b.year || (a.type === "DHS") - (b.type === "DHS"));
  };
  const has = (iso, m) => ROWS.some((r) => r.iso === iso && r.m === m);
  const XM = ["support_women", "support_men"], YM = ["prev_girls", "prev_women", "risk_women", "risk_girls"];
  const ALLM = ["prev_women", "prev_girls", "risk_women", "risk_girls", "support_women", "support_men"];
  function shortName(m, iso) {
    const band = X.cty[iso] && X.cty[iso].risk_age_band ? X.bandText(X.cty[iso].risk_age_band) : "peak ages";
    return { prev_women: "Prevalence, women 15–49", prev_girls: "Prevalence, girls 0–14", risk_women: `Risk at ages ${band}, women`, risk_girls: `Risk at ages ${band}, girls`,
      support_women: "Support for FGM, women", support_men: "Support for FGM, men" }[m];
  }
  const col = (m) => `var(--c-${m})`;
  const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);   // "Support for FGM" -> "support for FGM" (keeps acronyms)

  // ---------------------------------------------------------------- state
  const h = X.readHash();
  const S = {
    c: ISOS.includes(h.c) ? h.c : ISOS.includes("NGA") ? "NGA" : ISOS[0],
    x: XM.includes(h.x) ? h.x : "support_women",
    y: YM.includes(h.y) ? h.y : "prev_girls",
    src: h.src === "dhs" ? "dhs" : "all",
    geo: h.geo === "prov" ? "prov" : "c",
    f: +h.f || 0, sel: h.sel || null,
    ms: h.ms ? h.ms.split(",").filter((m) => ALLM.includes(m)) : ["prev_women", "prev_girls", "risk_women", "support_women", "support_men"],
    playing: false,
  };
  function fixState() {
    if (!has(S.c, S.x)) S.x = XM.find((m) => has(S.c, m)) || S.x;
    if (!has(S.c, S.y)) S.y = YM.find((m) => has(S.c, m)) || S.y;
  }
  let FR = [];
  function buildFrames() {
    const ys = new Set(roundsOf(S.c, S.y, S.src).map((r) => r.sid));
    FR = roundsOf(S.c, S.x, S.src).filter((r) => ys.has(r.sid));
    S.f = Math.max(0, Math.min(FR.length - 1, S.f));
  }
  const pair = (fr) => {
    if (!fr) return { pts: [], nat: null };
    const a = IDX[`${S.c}|${S.x}|${fr.sid}`] || { areas: {} }, b = IDX[`${S.c}|${S.y}|${fr.sid}`] || { areas: {} };
    const pts = Object.keys(a.areas).filter((id) => b.areas[id] && a.areas[id].v != null && b.areas[id].v != null).map((id) => ({ id, x: a.areas[id], y: b.areas[id] }));
    return { pts, nat: a.nat && b.nat && a.nat.v != null && b.nat.v != null ? { x: a.nat, y: b.nat } : null };
  };
  function pearson(pts) {
    const n = pts.length; if (n < 4) return null;
    const mx = pts.reduce((s, p) => s + p.x.v, 0) / n, my = pts.reduce((s, p) => s + p.y.v, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    pts.forEach((p) => { const dx = p.x.v - mx, dy = p.y.v - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; });
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  }
  // where an area sits against the national level in the same round (medians if there is no national value)
  const QCOL = { both: "var(--q-both)", sup: "var(--c-support_women)", prev: "var(--q-prev)", low: "var(--q-low)" };
  function refOf(p) {
    if (p.nat) return { x: p.nat.x.v, y: p.nat.y.v, nat: true };
    const med = (a) => { const s = a.slice().sort((u, v) => u - v); return s.length ? s[Math.floor(s.length / 2)] : 0; };
    return { x: med(p.pts.map((q) => q.x.v)), y: med(p.pts.map((q) => q.y.v)), nat: false };
  }
  const quad = (q, ref) => (q.x.v >= ref.x ? (q.y.v >= ref.y ? "both" : "sup") : q.y.v >= ref.y ? "prev" : "low");
  function quadLabel(k) {
    const y = lc(shortName(S.y, S.c)).replace(/, (women|girls).*$/, ""), x = "support";
    return { both: `Higher ${x} and higher ${y}`, sup: `Higher ${x}, lower ${y}`, prev: `Lower ${x}, higher ${y}`, low: `Lower ${x} and lower ${y}` }[k];
  }
  const strength = (r) => (r == null ? "too few areas" : Math.abs(r) < 0.3 ? "weak" : Math.abs(r) < 0.6 ? "moderate" : "strong");

  // ---------------------------------------------------------------- controls
  function renderControls() {
    X.options($("selCountry"), ISOS.map((i) => ({ v: i, t: X.cty[i].country })), S.c);
    X.options($("selX"), XM.map((m) => ({ v: m, t: shortName(m, S.c), dis: !has(S.c, m) })), S.x);
    X.options($("selY"), YM.map((m) => ({ v: m, t: shortName(m, S.c) + (m.endsWith("girls") ? " (mothers' reports)" : ""), dis: !has(S.c, m) })), S.y);
    X.options($("selSrc"), [{ v: "all", t: "DHS and MICS" }, { v: "dhs", t: "DHS only" }], S.src);
    const hp = hasProv(S.c); $("geoCtl").style.display = hp ? "" : "none";
    if (hp) {
      const span = (y) => (y.length > 2 ? `${y[0]}–${y[y.length - 1]}` : y.join(", "));
      X.options($("selGeo"), [{ v: "c", t: `${X.levelPlural(S.c, 1)} (${span(yearsOf(BASE, S.c))})` }, { v: "prov", t: `Former provinces (${span(yearsOf(PROV, S.c))})` }], isProv() ? "prov" : "c");
    }
    $("rounds").innerHTML = FR.map((r, i) => `<button data-i="${i}" class="${r.type === "MICS" ? "mics" : ""}" aria-selected="${i === S.f}" title="${r.type === "MICS" ? "MICS (UNICEF)" : "DHS"}">${esc(r.sid)}</button>`).join("");
    $("rounds").querySelectorAll("button").forEach((b) => (b.onclick = () => { stop(); go(+b.dataset.i, 700); }));
    $("selbar").innerHTML = `<span class="chip"><b>Country</b>${esc(X.cty[S.c].country)}</span><span class="chip"><b>Areas</b>${esc(lvlP())}</span>` +
      `<span class="chip"><b>Rounds with both indicators</b>${FR.length}</span><span class="chip"><b>Surveys</b>${S.src === "dhs" ? "DHS only" : "DHS and MICS"}</span>` +
      (isProv() ? `<span class="muted">Former provinces: the 8 provinces used before the 47 counties (2013). DHS 1998 did not survey North Eastern.</span>`
        : hasProv(S.c) ? `<span class="muted">${esc(X.levelPlural(S.c, 1))} exist only from 2014. For the earlier surveys, choose Former provinces under Areas.</span>` : "");
    const lh = `#t=${X.MEASURES[S.y].topic}&m=${S.y}&c=${S.c}`;
    $("mapLink").href = `index.html${lh}&l=1&e=direct&a=latest`; $("trendLink").href = `trends.html${lh}&src=${S.src}`; $("dashLink").href = `charts.html#c=${S.c}&m=${S.y}`;
  }
  $("selCountry").onchange = (e) => { S.c = e.target.value; S.sel = null; S.f = 0; full(); };
  $("selX").onchange = (e) => { S.x = e.target.value; full(true); };
  $("selY").onchange = (e) => { S.y = e.target.value; full(true); };
  $("selSrc").onchange = (e) => { S.src = e.target.value; full(true); };
  $("selGeo").onchange = (e) => { S.geo = e.target.value; S.sel = null; S.f = 0; full(); };
  $("chkTrails").onchange = () => drawTrails();
  $("chkLabels").onchange = () => drawScatter(false);

  // ---------------------------------------------------------------- scatter (bubbles move between rounds)
  let SC = null, POS = {}, anim = null, XH = null;
  const niceMax = (v) => Math.min(1, Math.ceil(Math.max(0.05, v) * 1.08 * 20) / 20);
  function scales() {
    let mx = 0, my = 0, nmax = 1;
    FR.forEach((fr) => { const p = pair(fr); p.pts.forEach((q) => { mx = Math.max(mx, q.x.v); my = Math.max(my, q.y.v); nmax = Math.max(nmax, q.y.n || 1); }); if (p.nat) { mx = Math.max(mx, p.nat.x.v); my = Math.max(my, p.nat.y.v); } });
    const W = Math.max(480, $("scatter").clientWidth || 800), H = 470, L = 56, R = 18, T = 16, B = 48;
    const xm = niceMax(mx), ym = niceMax(my);
    return { W, H, L, R, T, B, xm, ym, nmax, x: (v) => L + (v / xm) * (W - L - R), y: (v) => H - B - (v / ym) * (H - B - T), r: (n) => 4 + 11 * Math.sqrt((n || 1) / nmax) };
  }
  function drawScatter(reset) {
    const el = $("scatter");
    $("scTitle").textContent = `${shortName(S.x, S.c)} and ${lc(shortName(S.y, S.c))}, by ${lvlL().toLowerCase()}`;
    $("scDesc").textContent = `Each bubble is one ${lvlL().toLowerCase()} in one survey round: across, the share of ${S.x === "support_men" ? "men" : "women"} who say FGM should continue; up, ${lc(shortName(S.y, S.c))}. Bubble size: people interviewed. Dashed ring: national. Press Play to watch the areas move from round to round.`;
    if (!FR.length) { el.innerHTML = `<p class="muted" style="padding:30px 0">No survey round in ${esc(X.cty[S.c].country)} measured both indicators${S.src === "dhs" ? " in DHS" : ""}. Try another pair${S.src === "dhs" ? ", or DHS and MICS" : ""}.</p>`; $("scSide").innerHTML = ""; SC = null; return; }
    SC = scales();
    const { W, H, L, R, T, B, xm, ym } = SC;
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Bubble chart of attitudes against prevalence or risk">`;
    s += `<text class="wm" id="wm" x="${W - R - 6}" y="${H - B - 14}" text-anchor="end"></text>`;
    const tk = (m) => (m <= 0.2 ? 0.05 : m <= 0.5 ? 0.1 : 0.2);
    for (let v = 0; v <= xm + 1e-9; v += tk(xm)) s += `<line class="grid" x1="${SC.x(v)}" x2="${SC.x(v)}" y1="${T}" y2="${H - B}"/><text class="ax" x="${SC.x(v)}" y="${H - B + 16}" text-anchor="middle">${Math.round(v * 100)}%</text>`;
    for (let v = 0; v <= ym + 1e-9; v += tk(ym)) s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${SC.y(v)}" y2="${SC.y(v)}"/><text class="ax" x="${L - 6}" y="${SC.y(v) + 4}" text-anchor="end">${Math.round(v * 100)}%</text>`;
    s += `<line class="base" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/><line class="base" x1="${L}" x2="${L}" y1="${T}" y2="${H - B}"/>`;
    s += `<text class="axt" x="${(L + W - R) / 2}" y="${H - 10}" text-anchor="middle">${esc(shortName(S.x, S.c))} →</text>`;
    s += `<text class="axt" transform="translate(14 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle">${esc(shortName(S.y, S.c))} →</text>`;
    s += `<g id="xhair"><line class="cross" id="xhV"/><line class="cross" id="xhH"/></g><g id="trails"></g><g id="bubs"></g></svg>`;
    el.innerHTML = s;
    if (reset) { POS = {}; XH = null; }
    go(S.f, 0);
  }
  function go(i, ms) {
    if (!SC || !FR.length) return;
    S.f = Math.max(0, Math.min(FR.length - 1, i));
    const fr = FR[S.f], p = pair(fr), g = $("bubs");
    $("wm").textContent = fr.sid;
    $("rounds").querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(+b.dataset.i === S.f)));
    const target = {};
    p.pts.forEach((q) => (target[q.id] = { x: SC.x(q.x.v), y: SC.y(q.y.v), r: SC.r(q.y.n), q }));
    if (p.nat) target.__nat = { x: SC.x(p.nat.x.v), y: SC.y(p.nat.y.v), r: 14, q: { id: "__nat", ...p.nat } };
    // elements: one group per area, kept between rounds so they can move
    const ids = new Set([...Object.keys(target), ...Object.keys(POS)]);
    ids.forEach((id) => {
      let el = g.querySelector(`[data-id="${CSS.escape(id)}"]`);
      if (!el && target[id]) {
        el = document.createElementNS("http://www.w3.org/2000/svg", "g");
        el.setAttribute("data-id", id); el.setAttribute("class", id === "__nat" ? "nat" : "bub");
        el.innerHTML = `<circle r="0"></circle><text class="bl" text-anchor="middle"></text>`;
        if (id !== "__nat") {
          el.firstChild.setAttribute("fill", col(S.y)); el.firstChild.setAttribute("fill-opacity", "0.72");
          el.addEventListener("mousemove", (e) => bubbleTip(id, e)); el.addEventListener("mouseleave", () => tip.hide());
          el.addEventListener("click", () => { S.sel = S.sel === id ? null : id; markSel(); drawTrails(); drawLines(); writeHash(); });
        } else { el.addEventListener("mousemove", (e) => bubbleTip("__nat", e)); el.addEventListener("mouseleave", () => tip.hide()); }
        g.appendChild(el);
        if (!POS[id]) POS[id] = { x: target[id].x, y: target[id].y, r: 0 };
      }
    });
    const ref = refOf(p);
    p.pts.forEach((q) => { const el = g.querySelector(`[data-id="${CSS.escape(q.id)}"]`); if (el) el.firstChild.setAttribute("fill", QCOL[quad(q, ref)]); });
    const xh0 = XH ? { ...XH } : { x: SC.x(ref.x), y: SC.y(ref.y) }, xh1 = { x: SC.x(ref.x), y: SC.y(ref.y) };
    const from = {}; Object.keys(POS).forEach((k) => (from[k] = { ...POS[k] }));
    const t0 = performance.now(); if (anim) cancelAnimationFrame(anim);
    const step = (t) => {
      const pr = ms ? Math.min(1, (t - t0) / ms) : 1, e = pr < 0.5 ? 2 * pr * pr : 1 - Math.pow(-2 * pr + 2, 2) / 2;
      ids.forEach((id) => {
        const el = g.querySelector(`[data-id="${CSS.escape(id)}"]`); if (!el) return;
        const a = from[id] || target[id], b = target[id] || { ...a, r: 0 };
        const cur = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, r: a.r + (b.r - a.r) * e };
        POS[id] = cur;
        const c = el.firstChild; c.setAttribute("cx", cur.x); c.setAttribute("cy", cur.y); c.setAttribute("r", Math.max(0, cur.r));
        const tx = el.lastChild; tx.setAttribute("x", cur.x); tx.setAttribute("y", cur.y - cur.r - 3);
      });
      XH = { x: xh0.x + (xh1.x - xh0.x) * e, y: xh0.y + (xh1.y - xh0.y) * e };
      const v = $("xhV"), hh = $("xhH");
      if (v) { v.setAttribute("x1", XH.x); v.setAttribute("x2", XH.x); v.setAttribute("y1", SC.T); v.setAttribute("y2", SC.H - SC.B); hh.setAttribute("y1", XH.y); hh.setAttribute("y2", XH.y); hh.setAttribute("x1", SC.L); hh.setAttribute("x2", SC.W - SC.R); }
      if (pr < 1) anim = requestAnimationFrame(step);
      else { anim = null; ids.forEach((id) => { if (!target[id]) { const el = g.querySelector(`[data-id="${CSS.escape(id)}"]`); el && el.remove(); delete POS[id]; } }); drawTrails(); }
    };
    anim = requestAnimationFrame(step);
    // keep the national ring and the selected area on top
    const nat = g.querySelector('[data-id="__nat"]'); if (nat) g.appendChild(nat);
    labelBubbles(target); markSel(); drawSide(p, fr); drawTrails(true); drawLines(); drawCorr(); writeHash();
  }
  function labelBubbles(target) {
    const on = $("chkLabels").checked;
    $("bubs").querySelectorAll("g").forEach((el) => {
      const id = el.getAttribute("data-id");
      el.lastChild.textContent = id === "__nat" ? "National" : on || id === S.sel ? (target[id] ? areaName(S.c, id) : "") : "";
    });
  }
  function markSel() {
    $("bubs").querySelectorAll("g.bub").forEach((el) => {
      const id = el.getAttribute("data-id");
      el.classList.toggle("sel", id === S.sel); el.classList.toggle("dim", !!S.sel && id !== S.sel);
      el.lastChild.textContent = $("chkLabels").checked || id === S.sel ? areaName(S.c, id) : "";
    });
    const s = $("bubs").querySelector(`[data-id="${CSS.escape(S.sel || "")}"]`); if (s) $("bubs").appendChild(s);
    const nat = $("bubs").querySelector('[data-id="__nat"]'); if (nat) $("bubs").appendChild(nat);
  }
  function drawTrails(before) {
    const g = $("trails"); if (!g || !SC) return;
    const upto = S.f - (before ? 1 : 0);
    const ids = $("chkTrails").checked ? null : new Set(S.sel ? [S.sel] : []);
    const paths = {};
    for (let i = 0; i <= Math.min(upto, S.f); i++) pair(FR[i]).pts.forEach((q) => (paths[q.id] = (paths[q.id] || []).concat([[SC.x(q.x.v), SC.y(q.y.v)]])));
    if (before) { const p = pair(FR[S.f]); p.pts.forEach((q) => { if (paths[q.id]) paths[q.id].push([SC.x(q.x.v), SC.y(q.y.v)]); }); }
    g.innerHTML = Object.entries(paths).filter(([id, l]) => l.length > 1 && (!ids || ids.has(id)))
      .map(([id, l]) => `<polyline class="trail${id === S.sel ? " sel" : ""}" points="${l.map((p) => p.join(",")).join(" ")}"/>`).join("");
  }
  function bubbleTip(id, e) {
    const fr = FR[S.f], p = pair(fr), q = id === "__nat" ? p.nat : p.pts.find((z) => z.id === id); if (!q) return;
    const nm = id === "__nat" ? X.cty[S.c].country + " (national)" : areaName(S.c, id);
    tip.show(`<b>${esc(nm)}</b><div class="m">${esc(fr.sid)}</div>` +
      `<div class="r"><span>${esc(shortName(S.x, S.c))}</span><span>${X.pct(q.x.v)} (${X.ci(q.x.lo, q.x.hi)})</span></div>` +
      `<div class="r"><span>${esc(shortName(S.y, S.c))}</span><span>${X.pct(q.y.v)} (${X.ci(q.y.lo, q.y.hi)})</span></div>` +
      (q.y.n != null ? `<div class="r"><span>People (${S.y.endsWith("girls") ? "girls" : "women"} / ${S.x === "support_men" ? "men" : "women"})</span><span>${q.y.n.toLocaleString()} / ${q.x.n != null ? q.x.n.toLocaleString() : "–"}</span></div>` : "") +
      (id !== "__nat" ? `<div class="m" style="margin-top:4px">Click to follow this area</div>` : ""), e);
  }
  function drawSide(p, fr) {
    const r = pearson(p.pts), first = pair(FR[0]).nat, now = p.nat;
    let s = `<div class="k">Survey round</div><div class="big">${esc(fr.sid)}</div>`;
    s += `<div class="k">Link across ${esc(lvlLP())}</div><div class="big">${r == null ? "–" : (r >= 0 ? "r = " : "r = −") + Math.abs(r).toFixed(2)}</div>`;
    s += `<p>${r == null ? "Too few areas to measure." : `A ${strength(r)} ${r >= 0 ? "positive" : "negative"} link across ${p.pts.length} ${esc(lvlLP())}: ` +
      (r >= 0 ? `where support for FGM is higher, ${esc(lc(shortName(S.y, S.c)))} also tends to be higher.` : `where support is higher, ${esc(lc(shortName(S.y, S.c)))} tends to be lower.`)}</p>`;
    const ref = refOf(p), cnt = { both: 0, sup: 0, prev: 0, low: 0 }; p.pts.forEach((q) => cnt[quad(q, ref)]++);
    s += `<div class="k">${esc(lvlP())} compared with ${ref.nat ? "national" : "the middle area"}</div>` +
      ["both", "sup", "prev", "low"].map((k) => `<p class="qrow"><span class="sw" style="background:${QCOL[k]}"></span>${esc(quadLabel(k))}<b>${cnt[k]}</b></p>`).join("");
    if (now) s += `<div class="k">National, ${esc(fr.sid)}</div><p>${esc(shortName(S.x, S.c))}: <b>${X.pct(now.x.v)}</b><br>${esc(shortName(S.y, S.c))}: <b>${X.pct(now.y.v)}</b></p>`;
    if (first && now && S.f > 0) {
      const dx = (now.x.v - first.x.v) * 100, dy = (now.y.v - first.y.v) * 100, sg = (d) => (d >= 0 ? "+" : "−") + Math.abs(d).toFixed(1);
      s += `<div class="k">Change since ${esc(FR[0].sid)}</div><p>${esc(shortName(S.x, S.c))}: <b>${sg(dx)} pts</b><br>${esc(shortName(S.y, S.c))}: <b>${sg(dy)} pts</b></p>`;
    }
    $("scSide").innerHTML = s;
  }

  // ---------------------------------------------------------------- play
  let timer = null;
  function play() {
    if (FR.length < 2) return;
    if (S.f >= FR.length - 1) go(0, 0);
    S.playing = true; $("btnPlay").textContent = "❚❚ Pause";
    const next = () => { if (!S.playing) return; if (S.f >= FR.length - 1) { stop(); return; } go(S.f + 1, 1100); timer = setTimeout(next, 2000); };
    timer = setTimeout(next, 600);
  }
  function stop() { S.playing = false; clearTimeout(timer); $("btnPlay").textContent = "▶ Play"; }
  $("btnPlay").onclick = () => (S.playing ? stop() : play());
  $("btnPrev").onclick = () => { stop(); go(S.f - 1, 700); };
  $("btnNext").onclick = () => { stop(); go(S.f + 1, 700); };
  addEventListener("keydown", (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === " ") { e.preventDefault(); S.playing ? stop() : play(); }
    if (e.key === "ArrowRight") { stop(); go(S.f + 1, 700); }
    if (e.key === "ArrowLeft") { stop(); go(S.f - 1, 700); }
  });

  // ---------------------------------------------------------------- all indicators over time, for one area or the country
  function renderAreaPick() {
    const ids = new Set(); ALLM.forEach((m) => roundsOf(S.c, m, S.src).forEach((r) => { const d = IDX[`${S.c}|${m}|${r.sid}`]; d && Object.keys(d.areas).forEach((k) => ids.add(k)); }));
    X.options($("selArea"), [{ v: "", t: `${X.cty[S.c].country} (national)` }].concat([...ids].map((k) => ({ v: k, t: areaName(S.c, k) })).sort((a, b) => a.t.localeCompare(b.t))), S.sel || "");
    $("lnPick").innerHTML = ALLM.filter((m) => has(S.c, m)).map((m) => `<label><input type="checkbox" data-m="${m}"${S.ms.includes(m) ? " checked" : ""}><span class="sw" style="background:${col(m)}"></span>${esc(shortName(m, S.c))}</label>`).join("");
    $("lnPick").querySelectorAll("input").forEach((c) => (c.onchange = () => { S.ms = [...$("lnPick").querySelectorAll("input:checked")].map((x) => x.dataset.m); drawLines(); writeHash(); }));
  }
  $("selArea").onchange = (e) => { S.sel = e.target.value || null; markSel(); drawTrails(); drawLines(); writeHash(); };
  function drawLines() {
    drawBars(); drawHeat();
    const el = $("lines"); if ($("selArea").value !== (S.sel || "")) $("selArea").value = S.sel || "";
    const who = S.sel ? areaName(S.c, S.sel) : X.cty[S.c].country + " (national)";
    $("lnTitle").textContent = `Prevalence, risk and attitudes over time: ${who}`;
    const ms = S.ms.filter((m) => has(S.c, m));
    const series = ms.map((m) => ({ m, pts: roundsOf(S.c, m, S.src).map((r) => { const d = IDX[`${S.c}|${m}|${r.sid}`]; const v = d && (S.sel ? d.areas[S.sel] : d.nat); return v && v.v != null ? { ...r, v } : null; }).filter(Boolean) })).filter((s) => s.pts.length);
    if (!series.length) { el.innerHTML = `<p class="muted" style="padding:20px 0">No estimates for this choice.</p>`; $("lnLegend").innerHTML = ""; return; }
    const all = series.flatMap((s) => s.pts);
    const y0 = Math.min(...all.map((p) => p.year)) - 0.6, y1 = Math.max(...all.map((p) => p.year)) + 0.6;
    const W = Math.max(480, el.clientWidth || 800), H = 340, L = 50, R = 16, T = 14, B = 30;
    const vmax = niceMax(Math.max(...all.map((p) => (p.v.hi != null ? p.v.hi : p.v.v))));
    const x = (yr) => L + ((yr - y0) / (y1 - y0)) * (W - L - R), y = (v) => H - B - (v / vmax) * (H - B - T);
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Indicators over time">`;
    const st = vmax <= 0.2 ? 0.05 : vmax <= 0.5 ? 0.1 : 0.2;
    for (let v = 0; v <= vmax + 1e-9; v += st) s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v * 100)}%</text>`;
    const span = y1 - y0, ys = span > 24 ? 5 : span > 12 ? 2 : 1;
    for (let yr = Math.ceil(y0 / ys) * ys; yr <= y1; yr += ys) s += `<text class="ax" x="${x(yr)}" y="${H - 8}" text-anchor="middle">${yr}</text>`;
    s += `<line class="base" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>`;
    const fr = FR[S.f]; if (fr) s += `<line class="cross" x1="${x(fr.year)}" x2="${x(fr.year)}" y1="${T}" y2="${H - B}"/><text class="ax" x="${x(fr.year) + (x(fr.year) > W - 90 ? -4 : 4)}" y="${T + 10}" text-anchor="${x(fr.year) > W - 90 ? "end" : "start"}">${esc(fr.sid)}</text>`;
    series.forEach((se, k) => {
      const dx = (k - (series.length - 1) / 2) * 3;   // small offset so intervals do not sit on top of each other
      s += `<polyline points="${se.pts.map((p) => `${x(p.year) + dx},${y(p.v.v)}`).join(" ")}" fill="none" stroke="${col(se.m)}" stroke-width="2.2"/>`;
      se.pts.forEach((p) => {
        const cx = x(p.year) + dx, cy = y(p.v.v);
        if (p.v.lo != null) s += `<line x1="${cx}" x2="${cx}" y1="${y(p.v.lo)}" y2="${y(p.v.hi)}" stroke="${col(se.m)}" stroke-width="1.6" opacity=".5"/>`;
        const t = `<title>${esc(shortName(se.m, S.c))}, ${esc(p.sid)}: ${X.pct(p.v.v)} (95% CI ${X.ci(p.v.lo, p.v.hi)})</title>`;
        s += p.type === "MICS" ? `<rect x="${cx - 4.5}" y="${cy - 4.5}" width="9" height="9" fill="${col(se.m)}" stroke="var(--surface)" stroke-width="1.5">${t}</rect>`
          : `<circle cx="${cx}" cy="${cy}" r="5" fill="${col(se.m)}" stroke="var(--surface)" stroke-width="1.5">${t}</circle>`;
      });
    });
    el.innerHTML = s + "</svg>";
    $("lnLegend").innerHTML = series.map((se) => `<span><span class="ln" style="border-color:${col(se.m)}"></span>${esc(shortName(se.m, S.c))}</span>`).join("") +
      `<span><span class="ln" style="border-color:var(--muted);border-top-style:dashed"></span>Round shown above</span>`;
  }

  // ---------------------------------------------------------------- the same indicators as bars, one group per survey round
  function drawBars() {
    const el = $("bars"), who = S.sel ? areaName(S.c, S.sel) : X.cty[S.c].country + " (national)";
    $("brTitle").textContent = `Side by side in each survey round: ${who}`;
    const ms = S.ms.filter((m) => has(S.c, m));
    const series = ms.map((m) => {
      const o = {}; roundsOf(S.c, m, S.src).forEach((r) => { const d = IDX[`${S.c}|${m}|${r.sid}`]; const v = d && (S.sel ? d.areas[S.sel] : d.nat); if (v && v.v != null) o[r.sid] = v; });
      return { m, by: o };
    }).filter((se) => Object.keys(se.by).length);
    const groups = []; const seen = {};
    ms.forEach((m) => roundsOf(S.c, m, S.src).forEach((r) => { if (!seen[r.sid] && series.some((se) => se.by[r.sid])) { seen[r.sid] = 1; groups.push(r); } }));
    groups.sort((a, b) => a.year - b.year || (a.type === "DHS") - (b.type === "DHS"));
    if (!series.length || !groups.length) { el.innerHTML = `<p class="muted" style="padding:20px 0">No estimates for this choice.</p>`; $("brLegend").innerHTML = ""; return; }
    const W = Math.max(480, el.clientWidth || 800), H = 320, L = 50, R = 12, T = 18, B = 40;
    const vmax = niceMax(Math.max(...series.flatMap((se) => Object.values(se.by).map((v) => (v.hi != null ? v.hi : v.v)))));
    const gw = (W - L - R) / groups.length, bw = Math.max(3, Math.min(28, (gw * 0.82) / series.length));
    const y = (v) => H - B - (v / vmax) * (H - B - T);
    const cur = FR[S.f] && FR[S.f].sid;
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Indicators by survey round, as bars">`;
    groups.forEach((g, i) => { if (g.sid === cur) s += `<rect x="${L + i * gw + 2}" y="${T - 12}" width="${gw - 4}" height="${H - B - T + 12}" rx="6" fill="var(--chip)"/>`; });
    const st = vmax <= 0.2 ? 0.05 : vmax <= 0.5 ? 0.1 : 0.2;
    for (let v = 0; v <= vmax + 1e-9; v += st) s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v * 100)}%</text>`;
    s += `<line class="base" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>`;
    groups.forEach((g, i) => {
      const gx = L + i * gw + gw / 2, n = series.length;
      s += `<text class="ax" x="${gx}" y="${H - B + 15}" text-anchor="middle"${g.sid === cur ? ' style="font-weight:700;fill:var(--ink)"' : ""}>${esc(g.sid)}</text>`;
      series.forEach((se, k) => {
        const v = se.by[g.sid]; if (!v) return;
        const bx = gx + (k - n / 2) * bw, yy = y(v.v);
        s += `<rect x="${bx + 0.5}" y="${yy}" width="${bw - 1}" height="${H - B - yy}" rx="1.5" fill="${col(se.m)}"${g.type === "MICS" ? ' fill-opacity=".8"' : ""}><title>${esc(shortName(se.m, S.c))}, ${esc(g.sid)}: ${X.pct(v.v)} (95% CI ${X.ci(v.lo, v.hi)})</title></rect>`;
        if (v.lo != null) s += `<line x1="${bx + bw / 2}" x2="${bx + bw / 2}" y1="${y(v.lo)}" y2="${y(v.hi)}" stroke="var(--ink2)" stroke-width="1" opacity=".55"/>`;
        if (bw >= 17) s += `<text class="val" x="${bx + bw / 2}" y="${Math.min(yy, v.hi != null ? y(v.hi) : yy) - 3}" text-anchor="middle" style="font-size:9.5px">${Math.round(v.v * 100)}</text>`;
      });
    });
    el.innerHTML = s + "</svg>";
    $("brLegend").innerHTML = series.map((se) => `<span><span class="sw" style="background:${col(se.m)}"></span>${esc(shortName(se.m, S.c))}</span>`).join("") + `<span class="muted">Numbers: %. Thin lines: 95% CI. Shaded: round shown in the bubble chart.</span>`;
  }

  // ---------------------------------------------------------------- heatmaps: every area and every round at a glance
  // Panels: attitude (the "across" indicator), risk, prevalence among women, and the gap risk minus support.
  const wide = (r) => !!r && r.lo != null && r.hi != null && r.hi - r.lo > 0.2;
  const getv = (m, sid, id) => { const d = IDX[`${S.c}|${m}|${sid}`]; const r = d && (id && id !== "__nat" ? d.areas[id] : d.nat); return r && r.v != null ? r : null; };
  let QC = [];
  const BR = [0, 0.02, 0.05, 0.1, 0.25, 0.5, 0.75, 1.0001];
  const seqI = (v) => { for (let i = 0; i < 7; i++) if (v < BR[i + 1]) return i; return 6; };
  const gapCol = (g) => (g == null ? "var(--nodata)" : g > 0.15 ? "var(--g-p2)" : g > 0.05 ? "var(--g-p1)" : g >= -0.05 ? "var(--g-0)" : g >= -0.15 ? "var(--g-n1)" : "var(--g-n2)");
  function inkOn(c) {   // black or white text, whichever reads better on the cell colour
    const hx = c.startsWith("var(") ? X.css(c.slice(4, -1)) : c, m = /^#?([0-9a-f]{6})$/i.exec(hx.trim());
    if (!m) return "var(--ink)";
    const n = parseInt(m[1], 16), lin = (u) => { u /= 255; return u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4); };
    return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255) > 0.25 ? "#15181c" : "#ffffff";
  }
  function drawHeat() {
    const el = $("heat"), lvl = lvlP();
    // risk among girls (current practice) unless it covers fewer than 3 rounds and risk among women covers more (e.g. Kenya's provinces, 1998-2022)
    const nr = (m) => (has(S.c, m) ? roundsOf(S.c, m, S.src).filter((r) => IDX[`${S.c}|${S.x}|${r.sid}`] && Object.keys((IDX[`${S.c}|${m}|${r.sid}`] || { areas: {} }).areas).length).length : -1);
    const rm = nr("risk_girls") >= 3 || nr("risk_girls") >= nr("risk_women") ? (has(S.c, "risk_girls") ? "risk_girls" : has(S.c, "risk_women") ? "risk_women" : undefined) : "risk_women", pm = ["prev_women", "prev_girls"].find((m) => has(S.c, m));
    const panels = [{ m: S.x }].concat(rm ? [{ m: rm }] : []).concat(pm ? [{ m: pm }] : []).concat(rm ? [{ gap: true }] : []);
    const prac = rm ? lc(shortName(rm, S.c)).replace(/, (women|girls).*$/, "") : "";
    $("htTitle").textContent = `All ${lc(lvl)} and rounds at a glance`;
    $("htDesc").textContent = `One row per ${lvlL().toLowerCase()}, sorted by ${lc(shortName(pm || S.x, S.c))} in the latest round (highest first). One panel per indicator; columns are survey rounds.` +
      (rm ? ` The last panel is ${prac} minus support: orange where FGM is still practised more than it is supported (the norm is weakening but the practice continues), blue where support is higher.` : "") + ` Numbers are %. Click a row to follow that area.`;
    // columns: rounds with attitude and risk (attitude alone if the country has no risk estimate)
    const rs = new Set(rm ? roundsOf(S.c, rm, S.src).map((r) => r.sid) : []);
    const cols = roundsOf(S.c, S.x, S.src).filter((r) => !rm || rs.has(r.sid));
    if (!cols.length) { el.innerHTML = `<p class="muted" style="padding:20px 0">No round measured these indicators together.</p>`; $("htLegend").innerHTML = ""; return; }
    QC = ["--q1", "--q2", "--q3", "--q4", "--q5", "--q6", "--q7"].map(X.css);
    const seq = (v) => QC[seqI(v)];
    const ids = new Set(); panels.forEach((pn) => pn.m && cols.forEach((fr) => { const d = IDX[`${S.c}|${pn.m}|${fr.sid}`]; d && Object.keys(d.areas).forEach((k) => ids.add(k)); }));
    const sm = pm || S.x;
    const key = (id) => { for (let i = cols.length - 1; i >= 0; i--) { const r = getv(sm, cols[i].sid, id); if (r) return r.v; } return -1; };
    const rows = ["__nat"].concat([...ids].sort((a, b) => key(b) - key(a) || areaName(S.c, a).localeCompare(areaName(S.c, b))));
    const W = Math.max(560, el.clientWidth || 900), nameW = Math.min(150, W * 0.16), pg = 14;
    const pw = (W - nameW - pg * (panels.length - 1)) / panels.length, cw = pw / cols.length, rh = 17, T = 46, natGap = 6;
    const H = T + rh * rows.length + natGap + 6, ry = (i) => T + i * rh + (i > 0 ? natGap : 0);
    const short = (r) => (cw >= 46 ? r.sid : cw >= 30 ? `${r.type[0]} ${String(r.year).slice(-2)}` : `${r.type[0]}${String(r.year).slice(-2)}`);
    const cur = FR[S.f] ? cols.findIndex((r) => r.sid === FR[S.f].sid) : -1;
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Heatmaps of the indicators by area and round">`;
    s += `<defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="var(--surface)" stroke-width="2"/></pattern></defs>`;
    panels.forEach((pn, k) => {
      const x0 = nameW + k * (pw + pg);
      s += `<text class="axt" x="${x0 + pw / 2}" y="12" text-anchor="middle" style="font-size:11px">${esc(pn.gap ? `Gap: ${prac} minus support` : shortName(pn.m, S.c))}</text>`;
      cols.forEach((fr, j) => (s += `<text class="ax" x="${x0 + j * cw + cw / 2}" y="${T - 8}" text-anchor="middle" style="font-size:9.5px${fr.type === "MICS" ? ";font-style:italic" : ""}${j === cur ? ";font-weight:700;fill:var(--ink)" : ""}">${esc(short(fr))}</text>`));
    });
    rows.forEach((id, i) => {
      const y = ry(i), sel = id === S.sel;
      s += `<g class="hrow" data-id="${esc(id)}"><rect x="0" y="${y}" width="${W}" height="${rh}" fill="${sel ? "var(--hit)" : "transparent"}"/>`;
      s += `<text class="hn" x="${nameW - 6}" y="${y + rh - 5}" text-anchor="end"${id === "__nat" || sel ? ' style="font-weight:700;fill:var(--ink)"' : ""}>${esc(id === "__nat" ? "National" : areaName(S.c, id))}</text>`;
      panels.forEach((pn, k) => {
        const x0 = nameW + k * (pw + pg);
        cols.forEach((fr, j) => {
          let v = null, fill, uns = false;
          if (pn.gap) { const a = getv(S.x, fr.sid, id), b = getv(rm, fr.sid, id); if (a && b) { v = b.v - a.v; uns = wide(a) || wide(b); } fill = gapCol(v); }
          else { const r = getv(pn.m, fr.sid, id); if (r) { v = r.v; uns = wide(r); } fill = v == null ? "var(--nodata)" : seq(v); }
          const cx = x0 + j * cw;
          s += `<rect x="${cx + 0.5}" y="${y + 0.5}" width="${cw - 1}" height="${rh - 1}" fill="${fill}"${v == null ? ' opacity=".35"' : ""}/>`;
          if (uns) s += `<rect x="${cx + 0.5}" y="${y + 0.5}" width="${cw - 1}" height="${rh - 1}" fill="url(#hatch)" opacity=".55"/>`;
          if (v != null && cw >= 22) s += `<text class="hv" x="${cx + cw / 2}" y="${y + rh - 5}" text-anchor="middle" style="fill:${inkOn(fill)}">${pn.gap ? (v > 0.005 ? "+" : v < -0.005 ? "−" : "") + Math.round(Math.abs(v) * 100) : Math.round(v * 100)}</text>`;
        });
      });
      s += `</g>`;
    });
    if (cur >= 0) panels.forEach((pn, k) => (s += `<rect x="${nameW + k * (pw + pg) + cur * cw}" y="${T - 2}" width="${cw}" height="${H - T - 2}" fill="none" stroke="var(--ink)" stroke-width="1.5" rx="2" pointer-events="none"/>`));
    el.innerHTML = s + "</svg>";
    el.querySelectorAll("g.hrow").forEach((g) => {
      const id = g.dataset.id;
      g.onmousemove = (e) => {
        const bb = el.querySelector("svg").getBoundingClientRect(), x = ((e.clientX - bb.left) / bb.width) * W;
        const k = Math.floor((x - nameW) / (pw + pg)), fr = cols[Math.floor((x - nameW - k * (pw + pg)) / cw)];
        if (k < 0 || k >= panels.length || !fr) { tip.hide(); return; }
        const row = (m) => { const r = getv(m, fr.sid, id); return `<div class="r"><span>${esc(shortName(m, S.c))}</span><span>${r ? `${X.pct(r.v)} <span class="m">(${X.ci(r.lo, r.hi)})${wide(r) ? " ⚠" : ""}</span>` : "–"}</span></div>`; };
        tip.show(`<b>${esc(id === "__nat" ? X.cty[S.c].country + " (national)" : areaName(S.c, id))}</b><div class="m">${esc(fr.sid)}</div>` +
          panels.filter((p) => p.m).map((p) => row(p.m)).join("") + (id !== "__nat" ? `<div class="m">Click to follow this area</div>` : ""), e);
      };
      g.onmouseleave = () => tip.hide();
      g.onclick = () => { if (id === "__nat") return; S.sel = S.sel === id ? null : id; markSel(); drawTrails(); drawLines(); writeHash(); };
    });
    $("htLegend").innerHTML = `<span class="lt">Levels</span><span class="rampw">${X.seqLegendHTML()}</span>` +
      (rm ? `<span class="lt" style="margin-left:10px">Gap</span>` + [["--g-n2", "support 15+ pts higher"], ["--g-n1", "5–15"], ["--g-0", "within 5"], ["--g-p1", "practice 5–15 higher"], ["--g-p2", "15+"]]
        .map(([v, t]) => `<span><span class="sw" style="background:var(${v})"></span>${t}</span>`).join("") : "") +
      `<span><span class="hat"></span>Interval wider than 20 points</span><span class="muted">Italic columns: MICS. Outlined column: round shown in the bubble chart.</span>`;
  }

  // ---------------------------------------------------------------- strength of the link in each round
  function drawCorr() {
    const el = $("corr");
    $("crTitle").textContent = `How closely ${lc(shortName(S.x, S.c))} and ${lc(shortName(S.y, S.c))} go together, by survey round`;
    $("crDesc").textContent = `Correlation (r) across ${lvlLP()} in each round: +1 means areas with more support always have more ${X.MEASURES[S.y].topic === "risk" ? "risk" : "FGM"}, 0 means no link, −1 the opposite. Not weighted by population.`;
    if (!FR.length) { el.innerHTML = ""; return; }
    const rs = FR.map((fr) => { const p = pair(fr); return { fr, r: pearson(p.pts), n: p.pts.length }; });
    const W = Math.max(480, el.clientWidth || 800), H = 190, L = 50, R = 16, T = 12, B = 34;
    const bw = Math.min(56, ((W - L - R) / rs.length) * 0.6), x = (i) => L + ((i + 0.5) / rs.length) * (W - L - R), y = (v) => T + ((1 - v) / 2) * (H - B - T);
    let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Correlation by survey round">`;
    [-1, -0.5, 0, 0.5, 1].forEach((v) => (s += `<line class="${v === 0 ? "base" : "grid"}" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v > 0 ? "+" + v : v < 0 ? "−" + -v : 0}</text>`));
    rs.forEach((d, i) => {
      const cur = i === S.f, cx = x(i);
      s += `<text class="ax" x="${cx}" y="${H - 18}" text-anchor="middle"${cur ? ' style="font-weight:700;fill:var(--ink)"' : ""}>${esc(d.fr.sid)}</text><text class="ax" x="${cx}" y="${H - 5}" text-anchor="middle">${d.n} areas</text>`;
      if (d.r == null) return;
      const y0 = y(0), y1 = y(d.r);
      s += `<rect x="${cx - bw / 2}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.max(1, Math.abs(y1 - y0))}" rx="2" fill="${col(S.y)}" opacity="${cur ? 1 : 0.45}" style="cursor:pointer" data-i="${i}"><title>${esc(d.fr.sid)}: r = ${d.r.toFixed(2)} (${strength(d.r)}), ${d.n} areas</title></rect>` +
        `<text class="val" x="${cx}" y="${d.r >= 0 ? y1 - 4 : y1 + 12}" text-anchor="middle">${d.r.toFixed(2)}</text>`;
    });
    el.innerHTML = s + "</svg>";
    el.querySelectorAll("rect[data-i]").forEach((r) => (r.onclick = () => { stop(); go(+r.dataset.i, 700); }));
  }

  // ---------------------------------------------------------------- page
  function writeHash() { X.writeHash({ c: S.c, x: S.x, y: S.y, src: S.src, geo: isProv() ? "prov" : "", f: S.f, sel: S.sel, ms: S.ms.join(",") }); }
  function full(keepRound) {
    stop();
    const prevSid = keepRound && FR[S.f] ? FR[S.f].sid : null;
    setGeo(); fixState(); buildFrames();
    if (prevSid) { const i = FR.findIndex((r) => r.sid === prevSid); if (i >= 0) S.f = i; }
    renderControls(); renderAreaPick();
    $("scLegend").innerHTML = ["both", "sup", "prev", "low"].map((k) => `<span><span class="sw" style="background:${QCOL[k]}"></span>${esc(quadLabel(k))}</span>`).join("") +
      `<span><span class="sw" style="border:2px dashed var(--ink);background:none"></span>National (dashed lines split the four groups)</span><span><span class="ln" style="border-color:var(--ink)"></span>Path of the clicked area</span>`;
    drawScatter(true);
    if (!FR.length) { drawLines(); drawCorr(); writeHash(); }
  }
  X.initTheme($("themeBtn"), () => { if (SC) { POS = {}; drawScatter(true); } });
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { POS = {}; drawScatter(true); }, 150); });
  full(false);
})();
