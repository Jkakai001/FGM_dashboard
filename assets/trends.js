/* FGM Data Explorer — trends page: admin-1 direct estimates for each survey round, played as an animation.
   Data: window.FGM.abr (from FGM_database/combined/admin1_by_round.csv), boundaries: window.FGM_GEO.admin1.
   Builds on common.js and style.css; the map and charts pages are not changed. */
(function () {
  const X = window.FGMX, D = X.D, $ = (id) => document.getElementById(id);
  const tip = X.tipper($("tip"));

  // ---------------------------------------------------------------- data
  // abr row: [iso, lvl, area_id, measure, survey_id, survey_type, round_year, estimate, lower, upper, n, clusters]
  const ROWS = (D.abr || []).map((r) => ({ iso: r[0], lvl: r[1], id: r[2], m: r[3], sid: r[4], type: r[5], year: r[6], v: r[7], lo: r[8], hi: r[9], n: r[10], cl: r[11] }));
  const IDX = {};   // iso|measure|sid -> {nat, areas: {id: row}}
  ROWS.forEach((r) => {
    const k = `${r.iso}|${r.m}|${r.sid}`;
    const o = IDX[k] || (IDX[k] = { nat: null, areas: {} });
    if (r.lvl === 0) o.nat = r; else o.areas[r.id] = r;
  });
  const ISOS = [...new Set(ROWS.map((r) => r.iso))].filter((i) => X.cty[i]).sort((a, b) => X.cty[a].country.localeCompare(X.cty[b].country));
  const roundsOf = (iso, m, src) => {
    const seen = {};
    ROWS.forEach((r) => { if (r.iso === iso && r.m === m && (src !== "dhs" || r.type === "DHS")) seen[r.sid] = { sid: r.sid, type: r.type, year: r.year }; });
    return Object.values(seen).sort((a, b) => a.year - b.year || (a.type === "DHS") - (b.type === "DHS"));
  };
  const has = (iso, m) => ROWS.some((r) => r.iso === iso && r.m === m);

  // ---------------------------------------------------------------- state
  const h = X.readHash();
  const S = {
    topic: X.TOPICS[h.t] ? h.t : "prevalence",
    measure: X.MEASURES[h.m] ? h.m : null,
    country: h.c === "ALL" || ISOS.includes(h.c) ? h.c : (ISOS.includes("NGA") ? "NGA" : ISOS[0]),
    src: h.src === "dhs" ? "dhs" : "all",
    f: +h.f || 0,
    sel: h.sel || null,
    playing: false,
  };
  if (!S.measure || X.MEASURES[S.measure].topic !== S.topic) S.measure = X.TOPICS[S.topic].measures[0];

  function fixState() {
    const ok = (m) => (S.country === "ALL" ? ISOS.some((i) => has(i, m)) : has(S.country, m));
    if (!ok(S.measure)) { const alt = X.TOPICS[S.topic].measures.find(ok); if (alt) S.measure = alt; }
  }

  // frames: one per survey round (one country), or one per year with each country's most recent survey (all countries)
  let FR = [];
  function buildFrames() {
    if (S.country !== "ALL") {
      FR = roundsOf(S.country, S.measure, S.src).map((r) => ({ year: r.year, type: r.type, sid: r.sid, rounds: { [S.country]: r.sid } }));
      return;
    }
    const per = {}; ISOS.forEach((i) => (per[i] = roundsOf(i, S.measure, S.src)));
    const years = [...new Set(Object.values(per).flat().map((r) => r.year))].sort((a, b) => a - b);
    FR = years.map((y) => {
      const rounds = {};
      ISOS.forEach((i) => { const c = per[i].filter((r) => r.year <= y); if (c.length) rounds[i] = c[c.length - 1].sid; });
      return { year: y, sid: null, rounds, n: Object.values(per).filter((l) => l.some((r) => r.year === y)).length };
    });
  }
  const frameData = (fr, iso) => (fr && fr.rounds[iso] ? IDX[`${iso}|${S.measure}|${fr.rounds[iso]}`] : null);

  // ---------------------------------------------------------------- controls
  function renderControls() {
    $("topics").innerHTML = Object.entries(X.TOPICS).map(([k, t]) => `<button data-t="${k}" aria-selected="${k === S.topic}">${t.name}<small>${t.sub}</small></button>`).join("");
    $("topics").querySelectorAll("button").forEach((b) => (b.onclick = () => { S.topic = b.dataset.t; S.measure = X.TOPICS[S.topic].measures[0]; change(true, true); }));
    X.options($("selCountry"), [{ v: "ALL", t: "All countries" }].concat(ISOS.map((i) => ({ v: i, t: `${X.cty[i].country} (${roundsOf(i, S.measure, "all").length || "no"} rounds)` }))), S.country);
    X.options($("selMeasure"), X.TOPICS[S.topic].measures.map((m) => ({ v: m, t: X.MEASURES[m].pop + (m.endsWith("girls") ? " (mothers' reports)" : ""),
      dis: S.country === "ALL" ? !ISOS.some((i) => has(i, m)) : !has(S.country, m) })), S.measure);
    X.options($("selSrc"), [{ v: "all", t: "DHS and MICS" }, { v: "dhs", t: "DHS only" }], S.src);
  }
  $("selCountry").onchange = (e) => { S.country = e.target.value; S.sel = null; change(true, true); };
  $("selMeasure").onchange = (e) => { S.measure = e.target.value; change(false, true); };
  $("selSrc").onchange = (e) => { S.src = e.target.value; change(false, true); };
  $("ctlHead").onclick = () => { const c = $("ctl").classList.toggle("collapsed"); $("ctlHead").setAttribute("aria-expanded", String(!c)); };
  $("lyrHatch").onchange = (e) => ready && map.setLayoutProperty("hatch", "visibility", e.target.checked ? "visible" : "none");
  $("lyrLabels").onchange = () => paintLabels();

  // ---------------------------------------------------------------- map
  function isDark() { const t = document.documentElement.getAttribute("data-theme"); return t === "dark" || (!t && matchMedia("(prefers-color-scheme: dark)").matches); }
  const tiles = () => [`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_${isDark() ? "Dark" : "Light"}_Gray_Base/MapServer/tile/{z}/{y}/{x}`];
  const map = new maplibregl.Map({
    container: "map", attributionControl: false,
    style: { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": X.css("--bg") } }] },
    center: [20, 10], zoom: 2.6, minZoom: 1.5, maxZoom: 11,
    canvasContextAttributes: { preserveDrawingBuffer: true }, preserveDrawingBuffer: true,   // lets "Save as video" copy the map
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");   // the timeline covers the bottom right
  function setBasemap() {
    if (map.getLayer("bm")) map.removeLayer("bm"); if (map.getSource("bm")) map.removeSource("bm");
    map.setPaintProperty("bg", "background-color", X.css("--bg"));
    map.addSource("bm", { type: "raster", tiles: tiles(), tileSize: 256, attribution: "Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors", maxzoom: 16 });
    map.addLayer({ id: "bm", type: "raster", source: "bm" }, map.getLayer("fill") ? "fill" : undefined);
  }
  function hatchImage() {
    const c = document.createElement("canvas"); c.width = c.height = 8; const g = c.getContext("2d");
    g.strokeStyle = isDark() ? "rgba(255,255,255,.75)" : "rgba(20,24,28,.6)"; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(0, 8); g.lineTo(8, 0); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(6, 10); g.lineTo(10, 6); g.stroke();
    return g.getImageData(0, 0, 8, 8);
  }
  const BREAKS = [0.02, 0.05, 0.1, 0.25, 0.5, 0.75];
  const QV = ["--q1", "--q2", "--q3", "--q4", "--q5", "--q6", "--q7"];
  function fillExpr() {
    const step = ["step", ["feature-state", "v"], X.css(QV[0])];
    BREAKS.forEach((b, i) => step.push(b, X.css(QV[i + 1])));
    return ["case", ["<", ["coalesce", ["feature-state", "v"], -1], 0], X.css("--nodata"), step];
  }
  let ready = false, FEATS = [];
  map.on("load", () => {
    setBasemap();
    map.addImage("hatch", hatchImage());
    map.addSource("areas", { type: "geojson", data: { type: "FeatureCollection", features: [] }, promoteId: "fid" });
    map.addLayer({ id: "fill", type: "fill", source: "areas", paint: { "fill-color": fillExpr(), "fill-opacity": 0.9 } });
    map.addLayer({ id: "hatch", type: "fill", source: "areas", paint: { "fill-pattern": "hatch", "fill-opacity": ["case", ["==", ["feature-state", "u"], 1], 0.9, 0] } });
    map.addLayer({ id: "line", type: "line", source: "areas", paint: { "line-color": isDark() ? "#191c21" : "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.5, 8, 1.3] } });
    map.addLayer({ id: "hover", type: "line", source: "areas", paint: { "line-color": X.css("--ink"), "line-width": ["case", ["boolean", ["feature-state", "hover"], false], 1.8, 0] } });
    map.addLayer({ id: "sel", type: "line", source: "areas", filter: ["==", ["get", "key"], "__none__"], paint: { "line-color": X.css("--ink"), "line-width": 2.8 } });
    ready = true; $("loading").style.display = "none";
    change(true, false);
  });

  function labelPoint(geom) {
    // centre of the largest polygon's bounding box, nudged to a vertex average: good enough for labels
    const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
    let best = null, bestA = -1;
    polys.forEach((p) => { const r = p[0]; let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); a = Math.abs(a); if (a > bestA) { bestA = a; best = r; } });
    let cx = 0, cy = 0, A = 0;
    for (let i = 0, j = best.length - 1; i < best.length; j = i++) { const f = best[j][0] * best[i][1] - best[i][0] * best[j][1]; A += f; cx += (best[j][0] + best[i][0]) * f; cy += (best[j][1] + best[i][1]) * f; }
    return A ? [cx / (3 * A), cy / (3 * A)] : best[0];
  }
  function buildFeatures() {
    const isos = S.country === "ALL" ? ISOS : [S.country];
    FEATS = [];
    isos.forEach((iso) => (window.FGM_GEO.admin1[iso] || { features: [] }).features.forEach((f) =>
      FEATS.push({ type: "Feature", geometry: f.geometry, properties: { fid: FEATS.length, iso, id: f.properties.id, name: f.properties.name, key: iso + "|" + f.properties.id } })));
    FEATS.forEach((f) => (f.lp = labelPoint(f.geometry)));
    map.removeFeatureState({ source: "areas" });   // states are kept by id: clear the previous country's colours
    map.getSource("areas").setData({ type: "FeatureCollection", features: FEATS });
    CUR = FEATS.map(() => -1);
  }
  function bbox(feats) {
    const b = [180, 90, -180, -90];
    const walk = (c) => { if (typeof c[0] === "number") { b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); } else c.forEach(walk); };
    feats.forEach((f) => walk(f.geometry.coordinates));
    return [[b[0], b[1]], [b[2], b[3]]];
  }
  const PAD = () => ({ top: 30, bottom: 230, left: 350, right: S.sel ? 370 : 40 });

  // ---------------------------------------------------------------- frames on the map (values tween between rounds)
  let CUR = [], anim = null, headX = null;
  const target = (fr) => FEATS.map((f) => { const d = frameData(fr, f.properties.iso); const r = d && d.areas[f.properties.id]; return r && r.v != null ? r : null; });
  function applyFrame(i, ms) {
    if (!ready || !FR.length) return;
    S.f = Math.max(0, Math.min(FR.length - 1, i));
    const fr = FR[S.f], tg = target(fr), from = CUR.slice();
    FEATS.forEach((f, k) => map.setFeatureState({ source: "areas", id: k }, { u: tg[k] && tg[k].lo != null && X.stability(tg[k].lo, tg[k].hi).key === "unstable" ? 1 : 0 }));
    const x0 = headX, x1 = xOf(fr);
    if (anim) cancelAnimationFrame(anim);
    const t0 = performance.now();
    const tick = (t) => {
      const p = ms ? Math.min(1, (t - t0) / ms) : 1, e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      FEATS.forEach((f, k) => {
        const a = from[k], b = tg[k] ? tg[k].v : -1;
        const v = b < 0 ? (p < 1 ? (a < 0 ? -1 : a) : -1) : a < 0 ? b : a + (b - a) * e;
        CUR[k] = v; map.setFeatureState({ source: "areas", id: k }, { v });
      });
      headX = x0 == null ? x1 : x0 + (x1 - x0) * e; drawHead();
      paintLabels();
      if (p < 1) anim = requestAnimationFrame(tick); else { anim = null; CUR = tg.map((r) => (r ? r.v : -1)); }
    };
    anim = requestAnimationFrame(tick);
    renderFrameLabel(); writeHash();
    if (S.sel) showSide(S.sel);
  }

  // value labels (HTML markers; drawn again into the video by hand)
  let markers = [];
  function paintLabels() {
    const on = $("lyrLabels").checked;
    if (!on || !FR.length) { markers.forEach((m) => m.remove()); markers = []; return; }
    if (markers.length !== FEATS.length) {
      markers.forEach((m) => m.remove());
      markers = FEATS.map((f) => { const el = document.createElement("div"); el.className = "vlabel"; return new maplibregl.Marker({ element: el }).setLngLat(f.lp).addTo(map); });
    }
    FEATS.forEach((f, k) => { markers[k].getElement().textContent = CUR[k] >= 0 ? Math.round(CUR[k] * 100) : ""; });
  }

  // ---------------------------------------------------------------- big frame label
  function natText(fr) {
    if (S.country === "ALL" || !fr) return "";
    const d = frameData(fr, S.country);
    return d && d.nat && d.nat.v != null ? `${X.cty[S.country].country}: ${X.pct(d.nat.v)} nationally (95% CI ${X.ci(d.nat.lo, d.nat.hi)})` : X.cty[S.country].country;
  }
  function frameTitle(fr) { return !fr ? "" : S.country === "ALL" ? `Up to ${fr.year}` : fr.sid; }
  function frameSub(fr) { return !fr ? "" : S.country === "ALL" ? "Each country's most recent survey by then" : natText(fr); }
  function renderFrameLabel() {
    const fr = FR[S.f];
    $("frameLabel").innerHTML = fr ? `${X.esc(frameTitle(fr))}<small>${X.esc(frameSub(fr))}</small>` : "";
  }

  // ---------------------------------------------------------------- timeline
  let TL = null;
  function xOf(fr) { if (!TL || !fr) return null; return TL.x(fr.year) + (TL.off[fr.sid || fr.year] || 0); }
  function drawTimeline() {
    const el = $("tlChart"), W = el.clientWidth || 800, H = el.clientHeight || 118;
    if (!FR.length) { el.innerHTML = `<p class="muted" style="padding:20px">No survey rounds with this indicator${S.src === "dhs" ? " in DHS" : ""}.</p>`; TL = null; return; }
    const y0 = FR[0].year - 1, y1 = FR[FR.length - 1].year + 1, L = 34, R = 14, T = 16, B = 22;
    const x = (y) => L + ((y - y0) / Math.max(1, y1 - y0)) * (W - L - R);
    const one = S.country !== "ALL";
    const val = (fr) => (one ? ((frameData(fr, S.country) || {}).nat || {}).v : fr.n);
    const vmax = one ? Math.max(0.05, ...FR.map((f) => val(f) || 0)) * 1.18 : Math.max(1, ...FR.map(val)) * 1.25;
    const yv = (v) => H - B - (v / vmax) * (H - B - T);
    const pxYr = (W - L - R) / Math.max(1, y1 - y0), bw = Math.max(6, Math.min(30, pxYr * 0.55));
    // rounds in the same year sit side by side
    const off = {}, byYear = {};
    FR.forEach((f) => (byYear[f.year] = (byYear[f.year] || []).concat(f)));
    Object.values(byYear).forEach((l) => l.forEach((f, i) => (off[f.sid || f.year] = (i - (l.length - 1) / 2) * (bw + 2))));
    TL = { x, off, H, T, B, W, L, R, bw, yv, val, one, vmax };
    const step = y1 - y0 > 24 ? 5 : y1 - y0 > 12 ? 2 : 1;
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Survey rounds on a timeline">`;
    s += `<defs><pattern id="mics" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="var(--surface)" opacity=".0"/><line x1="0" y1="0" x2="0" y2="5" stroke="var(--surface)" stroke-width="2"/></pattern></defs>`;
    s += `<rect class="past" id="tlPast" x="${L}" y="${T - 6}" width="0" height="${H - B - T + 6}"/>`;
    s += `<line class="base" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>`;
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) s += `<text class="ax" x="${x(y)}" y="${H - 6}" text-anchor="middle">${y}</text>`;
    s += `<text class="ax" x="${L - 6}" y="${T + 4}" text-anchor="end">${one ? Math.round(vmax * 100) + "%" : ""}</text>`;
    FR.forEach((f, i) => {
      const v = val(f), cx = x(f.year) + off[f.sid || f.year];
      if (v == null) { s += `<rect data-i="${i}" x="${cx - bw / 2}" y="${H - B - 4}" width="${bw}" height="4" fill="var(--nodata)"/>`; return; }
      const col = one ? X.seqColor(v) : "var(--accent)", yy = yv(v);
      s += `<g data-i="${i}"><rect x="${cx - bw / 2}" y="${yy}" width="${bw}" height="${H - B - yy}" rx="2" fill="${col}" stroke="${f.type === "MICS" ? "var(--ink2)" : "none"}" stroke-dasharray="${f.type === "MICS" ? "3 2" : ""}"/>` +
        (f.type === "MICS" ? `<rect x="${cx - bw / 2}" y="${yy}" width="${bw}" height="${H - B - yy}" fill="url(#mics)" opacity=".55"/>` : "") +
        `<text class="val" x="${cx}" y="${yy - 4}" text-anchor="middle">${one ? Math.round(v * 100) : v}</text></g>`;
    });
    s += `<line class="head" id="tlHead" x1="0" x2="0" y1="${T - 8}" y2="${H - B + 6}"/></svg>`;
    el.innerHTML = s;
    headX = xOf(FR[S.f]); drawHead();
  }
  function drawHead() {
    if (!TL || headX == null) return;
    const hd = $("tlHead"), past = $("tlPast"); if (!hd) return;
    hd.setAttribute("x1", headX); hd.setAttribute("x2", headX);
    past.setAttribute("width", Math.max(0, headX - TL.L));
  }
  function nearestFrame(px) { let b = 0, d = Infinity; FR.forEach((f, i) => { const dd = Math.abs(xOf(f) - px); if (dd < d) { d = dd; b = i; } }); return b; }
  (function () {
    const el = $("tlChart"); let drag = false;
    const at = (e) => { const r = el.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * (TL ? TL.W : r.width); };
    el.addEventListener("pointerdown", (e) => { if (!TL) return; drag = true; el.setPointerCapture(e.pointerId); stop(); const i = nearestFrame(at(e)); if (i !== S.f) applyFrame(i, 350); });
    el.addEventListener("pointermove", (e) => {
      if (!TL) return;
      if (drag) { const i = nearestFrame(at(e)); if (i !== S.f) applyFrame(i, 250); return; }
      const i = nearestFrame(at(e)), f = FR[i]; if (Math.abs(xOf(f) - at(e)) > TL.bw) { tip.hide(); return; }
      const v = TL.val(f);
      tip.show(TL.one ? `<b>${X.esc(f.sid)}</b><div class="m">${f.type === "MICS" ? "MICS (UNICEF)" : "DHS"}</div><div class="r"><span>National</span><span>${v == null ? "–" : X.pct(v)}</span></div><div class="m">Click to show this round</div>`
        : `<b>${f.year}</b><div class="r"><span>Countries surveyed</span><span>${v}</span></div><div class="m">Click to show this year</div>`, e);
    });
    el.addEventListener("pointerup", () => (drag = false));
    el.addEventListener("pointerleave", () => tip.hide());
  })();

  // ---------------------------------------------------------------- play
  let timer = null;
  const speed = () => +$("selSpeed").value;
  function play() {
    if (!FR.length) return;
    if (S.f >= FR.length - 1) applyFrame(0, 0);
    S.playing = true; $("btnPlay").textContent = "❚❚ Pause";
    const next = () => {
      if (!S.playing) return;
      if (S.f >= FR.length - 1) { if ($("chkLoop").checked && !REC) { timer = setTimeout(() => { applyFrame(0, 0); timer = setTimeout(next, speed()); }, speed()); } else stop(); return; }
      applyFrame(S.f + 1, Math.min(900, speed() * 0.5)); timer = setTimeout(next, speed());
    };
    timer = setTimeout(next, Math.min(700, speed() / 2));
  }
  function stop() { S.playing = false; clearTimeout(timer); $("btnPlay").textContent = "▶ Play"; }
  $("btnPlay").onclick = () => (S.playing ? stop() : play());
  $("btnPrev").onclick = () => { stop(); applyFrame(S.f - 1, 450); };
  $("btnNext").onclick = () => { stop(); applyFrame(S.f + 1, 450); };
  addEventListener("keydown", (e) => {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === " ") { e.preventDefault(); S.playing ? stop() : play(); }
    if (e.key === "ArrowRight") { stop(); applyFrame(S.f + 1, 450); }
    if (e.key === "ArrowLeft") { stop(); applyFrame(S.f - 1, 450); }
  });

  // ---------------------------------------------------------------- legend and notes
  function renderLegend() {
    const iso = S.country === "ALL" ? null : S.country;
    $("mapTitle").textContent = iso ? X.measureTitle(S.measure, iso) : X.measureTitle(S.measure).replace(/at ages in the peak age band/, "in each country's peak age band");
    $("mapSub").textContent = `Direct survey estimate for each round · ${iso ? X.levelPlural(iso, 1) : "admin 1 areas"} · ${S.src === "dhs" ? "DHS only" : "DHS and MICS"}`;
    $("legend").innerHTML = X.seqLegendHTML();
    $("legend2").innerHTML = `<span><span class="sw" style="background:var(--nodata)"></span>Not in this survey</span>` +
      `<span><span class="sw" style="background:repeating-linear-gradient(45deg,var(--ink2) 0 1px,transparent 1px 4px)"></span>Striped = uncertain, use with caution</span>` +
      (S.src === "all" ? `<span><span class="sw swatch-mics"></span>MICS round on the timeline</span>` : "");
    const notes = [];
    if (X.MEASURES[S.measure].topic === "risk") notes.push(iso ? `Risk at ages ${X.bandText(X.cty[iso].risk_age_band)}, the ages at which most FGM happens in ${X.cty[iso].country}, as reported in each survey.` :
      "Each country's risk is for its own peak age band (0–4, 5–9 or 10–14).");
    if (S.measure === "prev_women") notes.push("Prevalence among women 15–49 moves slowly, because it includes cutting that happened decades ago.");
    if (iso && !FR.length) notes.push(S.src === "dhs" && roundsOf(iso, S.measure, "all").length ? `${X.cty[iso].country} has no DHS round with this indicator. Choose "DHS and MICS" under Surveys.` : `${X.cty[iso].country} has no survey round with this indicator.`);
    if (iso && FR.length === 1) notes.push(`${X.cty[iso].country} has only one survey round with this indicator, so there is no trend to play.`);
    if (!iso) notes.push("A country keeps its most recent survey until the next one: colours do not all come from the same year.");
    const miss = iso ? null : ISOS.filter((i) => !has(i, S.measure));
    if (miss && miss.length) notes.push(`Not measured in: ${miss.map((i) => X.cty[i].country).join(", ")}.`);
    $("note").style.display = notes.length ? "block" : "none"; $("note").innerHTML = notes.map(X.esc).join("<br>");
  }

  // ---------------------------------------------------------------- hover and click
  let hovered = null;
  map.on("mousemove", "fill", (e) => {
    const f = e.features[0]; if (!f) return;
    if (hovered != null) map.setFeatureState({ source: "areas", id: hovered }, { hover: false });
    hovered = f.id; map.setFeatureState({ source: "areas", id: hovered }, { hover: true });
    map.getCanvas().style.cursor = "pointer";
    const p = f.properties, fr = FR[S.f], d = frameData(fr, p.iso), r = d && d.areas[p.id];
    let html = `<b>${X.esc(p.name)}</b><div class="m">${X.esc(X.cty[p.iso].country)}${fr && fr.rounds[p.iso] ? " · " + X.esc(fr.rounds[p.iso]) : ""}</div>`;
    if (!fr || !fr.rounds[p.iso]) html += `<div class="m">No survey yet</div>`;
    else if (!r || r.v == null) html += `<div class="m">Not in this survey</div>`;
    else {
      html += `<div class="r"><span>Direct (95% CI)</span><span>${X.pp(r.v)}% (${X.ci(r.lo, r.hi)})</span></div>`;
      if (r.n != null) html += `<div class="r"><span>Sample</span><span>${r.n.toLocaleString()} people${r.cl != null ? ", " + r.cl + " clusters" : ""}</span></div>`;
      html += `<div style="margin-top:4px">${X.stabHTML(r.lo, r.hi)}</div><div class="m" style="margin-top:4px">Click for the trend in this area</div>`;
    }
    tip.show(html, e.originalEvent);
  });
  map.on("mouseleave", "fill", () => { if (hovered != null) map.setFeatureState({ source: "areas", id: hovered }, { hover: false }); hovered = null; map.getCanvas().style.cursor = ""; tip.hide(); });
  map.on("click", "fill", (e) => {
    const p = e.features[0].properties;
    if (S.country === "ALL") { const yr = FR[S.f] && FR[S.f].year; S.country = p.iso; S.sel = p.id; change(true, false, yr); return; }
    S.sel = p.id; map.setFilter("sel", ["==", ["get", "key"], p.iso + "|" + p.id]); showSide(p.id); writeHash();
  });

  // ---------------------------------------------------------------- area panel: the area's trend
  function showSide(id) {
    const iso = S.country; if (iso === "ALL") return;
    const f = FEATS.find((x) => x.properties.id === id); if (!f) { $("side").classList.remove("on"); return; }
    const rs = roundsOf(iso, S.measure, S.src).map((r) => { const d = IDX[`${iso}|${S.measure}|${r.sid}`]; return { ...r, a: d && d.areas[id], nat: d && d.nat }; });
    const cur = FR[S.f] && FR[S.f].sid;
    let hh = `<div class="sidehead"><div><h2>${X.esc(f.properties.name)}</h2><div class="sub">${X.esc(X.levelLabel(iso, 1))} · ${X.esc(X.cty[iso].country)}</div></div><button class="iconbtn" id="sideClose" aria-label="Close">✕</button></div><div class="scroll">`;
    hh += `<p class="maptitle">${X.esc(X.measureTitle(S.measure, iso))}</p><div class="muted">Direct survey estimate for each round, with 95% CI</div>`;
    hh += `<div class="trend">${sideChart(rs, cur)}</div>`;
    hh += `<div class="legend"><span><span class="sw" style="background:var(--s1)"></span>${X.esc(f.properties.name)}</span><span><span class="ln" style="border-color:var(--muted);border-top-style:dashed"></span>National</span></div>`;
    hh += `<table class="rt"><thead><tr><th>Survey</th><th>Estimate</th><th>95% CI</th><th>People</th></tr></thead><tbody>` +
      rs.map((r) => `<tr class="${r.sid === cur ? "cur" : ""}"><td>${X.esc(r.sid)}</td><td>${r.a && r.a.v != null ? X.pct(r.a.v) : "–"}</td><td>${r.a ? X.ci(r.a.lo, r.a.hi) : ""}</td><td>${r.a && r.a.n != null ? r.a.n.toLocaleString() : "–"}</td></tr>`).join("") + `</tbody></table>`;
    const pts = rs.filter((r) => r.a && r.a.v != null);
    if (pts.length >= 2) {
      const a = pts[0], b = pts[pts.length - 1], dlt = (b.a.v - a.a.v) * 100, overlap = b.a.lo <= a.a.hi && a.a.lo <= b.a.hi;
      hh += `<p class="muted" style="margin-top:8px">${X.esc(a.sid)} to ${X.esc(b.sid)}: ${dlt >= 0 ? "+" : "−"}${Math.abs(dlt).toFixed(1)} percentage points.` +
        (overlap ? " The two confidence intervals overlap, so this change may be within survey error." : " The confidence intervals do not overlap.") + `</p>`;
    }
    hh += `<p><a class="iconbtn" href="index.html#t=${S.topic}&m=${S.measure}&c=${iso}&l=1&e=direct&a=latest&sel=${encodeURIComponent(id)}">Open on the main map ›</a></p></div>`;
    $("side").innerHTML = hh; $("side").classList.add("on");
    $("sideClose").onclick = () => { S.sel = null; $("side").classList.remove("on"); map.setFilter("sel", ["==", ["get", "key"], "__none__"]); writeHash(); };
  }
  function sideChart(rs, cur) {
    const W = 310, H = 170, L = 34, R = 10, T = 12, B = 24;
    if (!rs.length) return "";
    const y0 = rs[0].year - 0.5, y1 = rs[rs.length - 1].year + 0.5;
    const x = (y) => L + ((y - y0) / Math.max(1, y1 - y0)) * (W - L - R);
    const vmax = Math.min(1, Math.max(0.1, ...rs.map((r) => Math.max(r.a && r.a.hi != null ? r.a.hi : 0, r.nat && r.nat.v != null ? r.nat.v : 0))) * 1.1);
    const y = (v) => H - B - (v / vmax) * (H - B - T);
    let s = `<svg class="chart" width="${W}" height="${H}" role="img" aria-label="Trend in this area">`;
    for (let k = 0; k <= 4; k++) { const v = (vmax * k) / 4; s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 5}" y="${y(v) + 3}" text-anchor="end">${Math.round(v * 100)}%</text>`; }
    const ys = [...new Set(rs.map((r) => r.year))]; const st = ys.length > 7 ? 2 : 1;
    ys.forEach((yy, i) => { if (i % st === 0 || i === ys.length - 1) s += `<text class="ax" x="${x(yy)}" y="${H - 7}" text-anchor="middle">${yy}</text>`; });
    const np = rs.filter((r) => r.nat && r.nat.v != null).map((r) => `${x(r.year)},${y(r.nat.v)}`);
    if (np.length > 1) s += `<polyline points="${np.join(" ")}" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    const ap = rs.filter((r) => r.a && r.a.v != null);
    if (ap.length > 1) s += `<polyline points="${ap.map((r) => `${x(r.year)},${y(r.a.v)}`).join(" ")}" fill="none" stroke="var(--s1)" stroke-width="2"/>`;
    ap.forEach((r) => {
      s += `<line x1="${x(r.year)}" x2="${x(r.year)}" y1="${y(r.a.lo)}" y2="${y(r.a.hi)}" stroke="var(--s1)" stroke-width="2" opacity=".55"/>`;
      s += `<circle cx="${x(r.year)}" cy="${y(r.a.v)}" r="${r.sid === cur ? 6 : 4}" fill="${r.type === "MICS" ? "var(--surface)" : "var(--s1)"}" stroke="var(--s1)" stroke-width="2"><title>${X.esc(r.sid)}: ${X.pct(r.a.v)}</title></circle>`;
    });
    return s + "</svg>";
  }

  // ---------------------------------------------------------------- page state
  function writeHash() {
    X.writeHash({ t: S.topic, m: S.measure, c: S.country, src: S.src, f: S.f, sel: S.sel });
    const c = S.country === "ALL" ? "ALL" : S.country;
    $("mapLink").href = `index.html#t=${S.topic}&m=${S.measure}&c=${c}&l=1&e=direct&a=latest`;
    $("dashLink").href = `charts.html#t=${S.topic}&m=${S.measure}&c=${c === "ALL" ? "NGA" : c}`;
  }
  function change(refit, keepYear, year) {
    stop(); fixState(); renderControls();
    const prevYear = year != null ? year : keepYear && FR[S.f] ? FR[S.f].year : null;
    buildFrames();
    if (prevYear != null && FR.length) { let b = 0; FR.forEach((f, i) => { if (f.year <= prevYear) b = i; }); S.f = b; }
    S.f = Math.max(0, Math.min(FR.length - 1, S.f));
    renderLegend();
    if (!ready) return;
    buildFeatures(); headX = null; drawTimeline();
    if (!FR.length) { $("frameLabel").innerHTML = ""; writeHash(); }
    map.setFilter("sel", ["==", ["get", "key"], S.sel && S.country !== "ALL" ? S.country + "|" + S.sel : "__none__"]);
    if (refit && FEATS.length) map.fitBounds(bbox(FEATS), { padding: PAD(), duration: 600 });
    applyFrame(S.f, 0);
    if (S.sel) showSide(S.sel); else $("side").classList.remove("on");
    paintLabels();
  }
  X.initTheme($("themeBtn"), () => {
    if (!ready) return;
    setBasemap(); map.removeImage("hatch"); map.addImage("hatch", hatchImage());
    map.setPaintProperty("fill", "fill-color", fillExpr());
    map.setPaintProperty("line", "line-color", isDark() ? "#191c21" : "#ffffff");
    ["hover", "sel"].forEach((l) => map.setPaintProperty(l, "line-color", X.css("--ink")));
    drawTimeline();
  });
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(drawTimeline, 150); });

  // ---------------------------------------------------------------- save as video (map + title + year + legend + timeline)
  let REC = null;
  const logo = new Image(); logo.src = "assets/unfpa_logo.png";
  // a page opened from disk (file://) cannot copy its own images into a video: leave the logo out there rather than record nothing
  let logoOK = null;
  function logoUsable() {
    if (logoOK !== null) return logoOK;
    if (!logo.complete || !logo.naturalWidth) return false;
    try { const c = document.createElement("canvas"); c.width = c.height = 2; const g = c.getContext("2d"); g.drawImage(logo, 0, 0, 2, 2); g.getImageData(0, 0, 1, 1); logoOK = true; } catch (e) { logoOK = false; }
    return logoOK;
  }
  function drawComposite(cv) {
    const g = cv.getContext("2d"), mc = map.getCanvas(), W = cv.width, H = cv.height, k = W / 1280;
    g.fillStyle = X.css("--bg"); g.fillRect(0, 0, W, H);
    // map, cropped to keep the selected areas in view
    const ratio = mc.width / mc.height, target = W / H;
    let sw = mc.width, sh = mc.height, sx = 0, sy = 0;
    if (ratio > target) { sw = mc.height * target; sx = (mc.width - sw) / 2; } else { sh = mc.width / target; sy = (mc.height - sh) / 2; }
    g.drawImage(mc, sx, sy, sw, sh, 0, 0, W, H);
    const ink = X.css("--ink"), muted = X.css("--ink2"), surf = X.css("--surface");
    const panel = (x, y, w, hh) => { g.globalAlpha = 0.9; g.fillStyle = surf; g.beginPath(); g.roundRect(x, y, w, hh, 12 * k); g.fill(); g.globalAlpha = 1; };
    // value labels
    if ($("lyrLabels").checked) {
      const sc = W / sw, dpr = mc.width / mc.clientWidth;
      g.font = `700 ${12 * k}px system-ui,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      FEATS.forEach((f, i) => { if (CUR[i] < 0) return; const p = map.project(f.lp); const px = (p.x * dpr - sx) * sc, py = (p.y * dpr - sy) * sc;
        g.lineWidth = 3 * k; g.strokeStyle = X.css("--bg"); g.strokeText(Math.round(CUR[i] * 100), px, py); g.fillStyle = ink; g.fillText(Math.round(CUR[i] * 100), px, py); });
    }
    // title block
    panel(16 * k, 16 * k, 560 * k, 92 * k);
    if (logoUsable()) { g.fillStyle = "#fff"; g.beginPath(); g.roundRect(28 * k, 30 * k, 100 * k, 50 * k, 6 * k); g.fill(); g.drawImage(logo, 33 * k, 34 * k, 90 * k, 41 * k); }
    g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = ink; g.font = `700 ${20 * k}px system-ui,sans-serif`;
    g.fillText(S.country === "ALL" ? X.measureTitle(S.measure).replace(/at ages in the peak age band/, "in the peak age band") : X.measureTitle(S.measure, S.country), 142 * k, 52 * k, 420 * k);
    g.fillStyle = muted; g.font = `500 ${14 * k}px system-ui,sans-serif`;
    g.fillText(`${S.country === "ALL" ? "All countries" : X.cty[S.country].country} · direct survey estimates by ${X.levelLabel(S.country === "ALL" ? "NGA" : S.country, 1).toLowerCase()} · ${S.src === "dhs" ? "DHS" : "DHS and MICS"}`, 142 * k, 76 * k, 420 * k);
    g.fillText("Striped: uncertain (95% CI over 20 points). Grey: not in this survey.", 142 * k, 96 * k, 420 * k);
    // legend
    const lx = W - 300 * k, ly = 16 * k; panel(lx, ly, 284 * k, 58 * k);
    const labs = ["0", "2", "5", "10", "25", "50", "75", "100%"], cw = 252 * k / 7;
    QV.forEach((v, i) => { g.fillStyle = X.css(v); g.fillRect(lx + 16 * k + i * cw, ly + 14 * k, cw - 2 * k, 12 * k); });
    g.fillStyle = muted; g.font = `500 ${11 * k}px system-ui,sans-serif`; g.textAlign = "center";
    labs.forEach((l, i) => g.fillText(l, lx + 16 * k + i * cw, ly + 44 * k));
    // timeline
    const th = 120 * k, ty = H - th - 16 * k, tx = 16 * k, tw = W - 32 * k; panel(tx, ty, tw, th);
    if (TL && FR.length) {
      const sxx = (tw - 40 * k) / TL.W, base = ty + th - 26 * k, top = ty + 18 * k;
      const yy = (v) => base - (v / TL.vmax) * (base - top);
      if (headX != null) { g.globalAlpha = 0.12; g.fillStyle = X.css("--accent"); g.fillRect(tx + 20 * k, top - 6 * k, (headX - TL.L) * sxx + 0, base - top + 6 * k); g.globalAlpha = 1; }
      g.strokeStyle = X.css("--line"); g.lineWidth = 1 * k; g.beginPath(); g.moveTo(tx + 20 * k, base); g.lineTo(tx + tw - 20 * k, base); g.stroke();
      FR.forEach((f) => {
        const v = TL.val(f), cx = tx + 20 * k + (xOf(f) - TL.L) * sxx, bw = TL.bw * sxx;
        g.fillStyle = muted; g.font = `500 ${11 * k}px system-ui,sans-serif`; g.textAlign = "center"; g.fillText(String(f.year), cx, base + 16 * k);
        if (v == null) return;
        g.fillStyle = TL.one ? X.seqColor(v) : X.css("--accent"); g.fillRect(cx - bw / 2, yy(v), bw, base - yy(v));
        if (f.type === "MICS") { g.setLineDash([3 * k, 2 * k]); g.strokeStyle = muted; g.strokeRect(cx - bw / 2, yy(v), bw, base - yy(v)); g.setLineDash([]); }
        g.fillStyle = ink; g.fillText(TL.one ? Math.round(v * 100) + "%" : String(v), cx, yy(v) - 5 * k);
      });
      if (headX != null) { const hx = tx + 20 * k + (headX - TL.L) * sxx; g.strokeStyle = ink; g.lineWidth = 3 * k; g.beginPath(); g.moveTo(hx, top - 10 * k); g.lineTo(hx, base + 4 * k); g.stroke(); }
    }
    // big frame label
    const fr = FR[S.f];
    if (fr) {
      g.textAlign = "center"; g.lineJoin = "round";
      g.font = `800 ${40 * k}px system-ui,sans-serif`; g.lineWidth = 8 * k; g.strokeStyle = X.css("--bg"); g.strokeText(frameTitle(fr), W / 2, ty - 40 * k); g.fillStyle = ink; g.fillText(frameTitle(fr), W / 2, ty - 40 * k);
      g.font = `600 ${17 * k}px system-ui,sans-serif`; g.lineWidth = 6 * k; g.strokeText(frameSub(fr), W / 2, ty - 14 * k); g.fillStyle = muted; g.fillText(frameSub(fr), W / 2, ty - 14 * k);
    }
    g.textAlign = "right"; g.fillStyle = muted; g.font = `500 ${10 * k}px system-ui,sans-serif`;
    g.fillText("Source: DHS and MICS surveys, analysed by UNFPA. Boundaries do not imply endorsement by the United Nations.", W - 20 * k, H - 4 * k);
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function record() {
    if (REC) { REC.cancel = true; return; }
    if (!FR.length || !window.MediaRecorder) { alert("Video saving needs a recent Chrome, Edge or Safari."); return; }
    stop();
    const cv = document.createElement("canvas"); cv.width = 1920; cv.height = 1080;
    cv.style.cssText = "position:fixed;left:-30000px;top:0;width:960px;height:540px;pointer-events:none";   // in the page, off screen: some browsers only capture attached canvases
    document.body.appendChild(cv);
    const types = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
    const mime = types.find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const stream = cv.captureStream(0), track = stream.getVideoTracks()[0], chunks = [];   // frames are pushed explicitly below
    const mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 });
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    REC = { cancel: false }; $("btnRec").classList.add("rec"); $("btnRec").textContent = "■ Stop recording";
    let live = true, last = 0;
    const loop = (t) => { if (!live) return; if (!last || t - last >= 33) { last = t || performance.now(); drawComposite(cv); track.requestFrame && track.requestFrame(); } requestAnimationFrame(loop); };
    applyFrame(0, 0); await sleep(500); loop(); mr.start(250);
    await sleep(1500);
    for (let i = 1; i < FR.length && !REC.cancel; i++) { applyFrame(i, Math.min(900, speed() * 0.5)); await sleep(speed()); }
    if (!REC.cancel) await sleep(2000);
    const done = new Promise((r) => (mr.onstop = r)); mr.stop(); await done; live = false; cv.remove();
    const cancelled = REC.cancel; REC = null; $("btnRec").classList.remove("rec"); $("btnRec").textContent = "● Save as video";
    if (cancelled || !chunks.length) return;
    const blob = new Blob(chunks, { type: mime || "video/webm" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `FGM_${S.country}_${S.measure}_${S.src === "dhs" ? "DHS" : "DHS_MICS"}_trend.${/mp4/.test(mime) ? "mp4" : "webm"}`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  $("btnRec").onclick = record;

  renderControls(); buildFrames(); renderLegend();
})();
