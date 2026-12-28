/* FGM Data Explorer — rate of reduction: annual rate of reduction (ARR) of FGM prevalence and of support for continuing FGM,
   classed fast decline / slow decline / stagnant / increasing, by admin-1 area, with the number and share of areas and people in each class.
   Data: window.FGM.arr (FGM_database/combined/arr_trends.csv, built by FGM_database/_build/arr_trends.py); boundaries: window.FGM_GEO.admin1. */
(function () {
  const X = window.FGMX, D = X.D, $ = (id) => document.getElementById(id), esc = X.esc;
  const tip = X.tipper($("tip"));
  $("built").textContent = D.built;

  // ---------------------------------------------------------------- data
  const ROWS = (D.arr || []).map((r) => { const o = {}; D.arrf.forEach((f, i) => (o[f] = r[i])); o.key = o.iso + "|" + o.id; return o; });
  const ISOS = [...new Set(ROWS.map((r) => r.iso))].filter((i) => X.cty[i]).sort((a, b) => X.cty[a].country.localeCompare(X.cty[b].country));
  const MS = ["prev_women", "prev_girls", "support_women", "support_men"];
  const MLAB = { prev_women: "Prevalence, women 15–49", prev_girls: "Prevalence, girls 0–14 (mothers' reports)", support_women: "Support for continuing FGM, women", support_men: "Support for continuing FGM, men" };
  const MSHORT = { prev_women: "prevalence among women 15–49", prev_girls: "prevalence among girls 0–14", support_women: "support for continuing FGM among women", support_men: "support for continuing FGM among men" };
  const POP = { prev_women: "women 15–49", prev_girls: "girls 0–14", support_women: "women", support_men: "men" };
  const CLS = ["Fast decline", "Slow decline", "Stagnant", "Increasing", "No clear change", "Limited data", "Not estimable"];
  const CVAR = { "Fast decline": "--k-fast", "Slow decline": "--k-slow", Stagnant: "--k-stag", Increasing: "--k-inc", "No clear change": "--k-unclear", "Limited data": "--k-limited", "Not estimable": "--k-limited" };
  const RATED = (clear) => (clear ? ["Fast decline", "Slow decline", "Increasing", "No clear change"] : ["Fast decline", "Slow decline", "Stagnant", "Increasing"]);
  const cname = (iso) => (X.cty[iso] ? X.cty[iso].country : iso);

  // ---------------------------------------------------------------- state
  const h = X.readHash();
  const S = {
    c: h.c === "ALL" || ISOS.includes(h.c) ? h.c : ISOS.includes("NGA") ? "NGA" : ISOS[0],
    m: MS.includes(h.m) ? h.m : "prev_women",
    meth: h.meth === "fl" ? "fl" : "all",
    clear: h.clear === "1",
    sel: h.sel || null, sort: h.sort || "arr", asc: h.asc === "1",
  };
  $("chkClear").checked = S.clear;
  const K = () => S.meth;
  const arrOf = (r) => r["arr_" + K()];
  const ciOf = (r) => [r["arr_" + K() + "_lo"], r["arr_" + K() + "_hi"]];
  const clsOf = (r) => (S.clear ? r["cls_" + K() + "_clear"] : r["cls_" + K()]);
  const unclear = (r) => ["Fast decline", "Slow decline", "Increasing"].includes(r["cls_" + K()]) && r["cls_" + K() + "_clear"] === "No clear change";
  const rowsFor = (iso, lvl) => ROWS.filter((r) => r.m === S.m && (iso === "ALL" || r.iso === iso) && (lvl == null || r.lvl === lvl));
  const natOf = (iso) => ROWS.find((r) => r.m === S.m && r.iso === iso && r.lvl === 0);
  const fA = (v) => (v == null ? "–" : (v < 0 ? "−" : "") + Math.abs(v).toFixed(1));
  const fP = (v) => (v == null ? "–" : v.toFixed(v < 1 && v > 0 ? 2 : 1) + "%");
  const fPP = (v) => (v == null ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1));
  const swatch = (c, unc) => `<i class="${unc ? "unc" : ""}" style="background-color:var(${CVAR[c] || "--k-limited"})"></i>`;
  const badge = (r) => { const c = clsOf(r); return `<span class="cls">${swatch(c, !S.clear && unclear(r))}${esc(c || "–")}${!S.clear && unclear(r) ? ` <span class="flag">not clear</span>` : ""}</span>`; };

  // ---------------------------------------------------------------- controls
  function renderControls() {
    X.options($("selCountry"), [{ v: "ALL", t: "All countries" }].concat(ISOS.map((i) => ({ v: i, t: cname(i) }))), S.c);
    X.options($("selMeasure"), MS.map((m) => ({ v: m, t: MLAB[m], dis: S.c !== "ALL" && !ROWS.some((r) => r.iso === S.c && r.m === m) })), S.m);
    X.options($("selMethod"), [{ v: "all", t: "Trend through all survey rounds" }, { v: "fl", t: "First to latest survey round" }], S.meth);
    const a = rowsFor(S.c, 1);
    $("selbar").innerHTML = `<span class="chip"><b>Country</b>${esc(S.c === "ALL" ? "All countries" : cname(S.c))}</span><span class="chip"><b>Indicator</b>${esc(MLAB[S.m])}</span>` +
      `<span class="chip"><b>Areas</b>${a.length} ${S.c === "ALL" ? "admin 1 areas" : esc(X.lowerPlural(S.c, 1))}</span><span class="chip"><b>Rate</b>${S.meth === "all" ? "All rounds" : "First to latest"}</span>`;
  }
  $("selCountry").onchange = (e) => { S.c = e.target.value; S.sel = null; if (S.c !== "ALL" && !ROWS.some((r) => r.iso === S.c && r.m === S.m)) S.m = MS.find((m) => ROWS.some((r) => r.iso === S.c && r.m === m)); full(true); };
  $("selMeasure").onchange = (e) => { S.m = e.target.value; full(false); };
  $("selMethod").onchange = (e) => { S.meth = e.target.value; full(false); };
  $("chkClear").onchange = (e) => { S.clear = e.target.checked; full(false); };

  // ---------------------------------------------------------------- map
  function isDark() { const t = document.documentElement.getAttribute("data-theme"); return t === "dark" || (!t && matchMedia("(prefers-color-scheme: dark)").matches); }
  const tiles = () => [`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_${isDark() ? "Dark" : "Light"}_Gray_Base/MapServer/tile/{z}/{y}/{x}`];
  const map = new maplibregl.Map({
    container: "arrMap", attributionControl: false,
    style: { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": X.css("--bg") } }] },
    center: [20, 10], zoom: 2.6, minZoom: 1.5, maxZoom: 11, cooperativeGestures: true,
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
  function setBasemap() {
    if (map.getLayer("bm")) map.removeLayer("bm"); if (map.getSource("bm")) map.removeSource("bm");
    map.setPaintProperty("bg", "background-color", X.css("--bg"));
    map.addSource("bm", { type: "raster", tiles: tiles(), tileSize: 256, attribution: "Tiles © Esri — Esri, HERE, Garmin, © OpenStreetMap contributors", maxzoom: 16 });
    map.addLayer({ id: "bm", type: "raster", source: "bm" }, map.getLayer("fill") ? "fill" : undefined);
  }
  function hatchImage() {
    const c = document.createElement("canvas"); c.width = c.height = 8; const g = c.getContext("2d");
    g.strokeStyle = isDark() ? "rgba(255,255,255,.8)" : "rgba(20,24,28,.65)"; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(0, 8); g.lineTo(8, 0); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(6, 10); g.lineTo(10, 6); g.stroke();
    return g.getImageData(0, 0, 8, 8);
  }
  const fillExpr = () => { const e = ["match", ["coalesce", ["feature-state", "c"], -1]]; CLS.forEach((c, i) => e.push(i, X.css(CVAR[c]))); e.push(X.css("--nodata")); return e; };
  let ready = false, FEATS = [], fitTo = true;
  map.on("load", () => {
    setBasemap();
    map.addImage("hatch", hatchImage());
    map.addSource("areas", { type: "geojson", data: { type: "FeatureCollection", features: [] }, promoteId: "fid" });
    map.addLayer({ id: "fill", type: "fill", source: "areas", paint: { "fill-color": fillExpr(), "fill-opacity": 0.92 } });
    map.addLayer({ id: "hatch", type: "fill", source: "areas", paint: { "fill-pattern": "hatch", "fill-opacity": ["case", ["==", ["feature-state", "u"], 1], 0.85, 0] } });
    map.addLayer({ id: "line", type: "line", source: "areas", paint: { "line-color": isDark() ? "#191c21" : "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.5, 8, 1.3] } });
    map.addLayer({ id: "hover", type: "line", source: "areas", paint: { "line-color": X.css("--ink"), "line-width": ["case", ["boolean", ["feature-state", "hover"], false], 1.8, 0] } });
    map.addLayer({ id: "sel", type: "line", source: "areas", filter: ["==", ["get", "key"], "__none__"], paint: { "line-color": X.css("--ink"), "line-width": 3 } });
    ready = true; $("arrLoading").style.display = "none";
    paintMap();
  });
  let hov = null;
  map.on("mousemove", "fill", (e) => {
    const f = e.features[0]; if (!f) return;
    if (hov != null && hov !== f.id) map.setFeatureState({ source: "areas", id: hov }, { hover: false });
    hov = f.id; map.setFeatureState({ source: "areas", id: hov }, { hover: true }); map.getCanvas().style.cursor = "pointer";
    const r = ROWS.find((x) => x.m === S.m && x.lvl === 1 && x.key === f.properties.key);
    tip.show(areaTip(r, f.properties), e.originalEvent);
  });
  map.on("mouseleave", "fill", () => { if (hov != null) map.setFeatureState({ source: "areas", id: hov }, { hover: false }); hov = null; map.getCanvas().style.cursor = ""; tip.hide(); });
  map.on("click", "fill", (e) => { const f = e.features[0]; if (f) select(S.sel === f.properties.key ? null : f.properties.key, false); });
  function areaTip(r, p) {
    const nm = `<b>${esc(p ? p.name : r.name)}</b>${S.c === "ALL" ? ` <span class="m">${esc(cname(p ? p.iso : r.iso))}</span>` : ""}`;
    if (!r) return nm + `<div class="m">No estimate for ${esc(MSHORT[S.m])}</div>`;
    const [lo, hi] = ciOf(r);
    return nm + `<div class="m">${esc(r.surveys || "")}</div>` +
      `<div class="r"><span>${esc(r.first || "First")}</span><span>${fP(r.first_pct)}</span></div>` +
      `<div class="r"><span>${esc(r.latest || "Latest")}</span><span>${fP(r.latest_pct)}</span></div>` +
      `<div class="r"><span>Change</span><span>${fPP(r.change_pp)} pts</span></div>` +
      `<div class="r"><span>ARR, % a year</span><span>${fA(arrOf(r))}${lo != null ? ` <span class="m">(${fA(lo)} to ${fA(hi)})</span>` : ""}</span></div>` +
      `<div style="margin-top:4px">${badge(r)}</div>` +
      (r.low ? `<div class="m">Below 5% in every round: the rate is unreliable</div>` : "") + (r.unstable ? `<div class="m">⚠ a round has a wide confidence interval</div>` : "");
  }
  function buildFeatures() {
    const isos = S.c === "ALL" ? ISOS : [S.c];
    FEATS = [];
    isos.forEach((iso) => (window.FGM_GEO.admin1[iso] || { features: [] }).features.forEach((f) =>
      FEATS.push({ type: "Feature", geometry: f.geometry, properties: { fid: FEATS.length, iso, id: f.properties.id, name: f.properties.name, key: iso + "|" + f.properties.id } })));
    map.removeFeatureState({ source: "areas" });
    map.getSource("areas").setData({ type: "FeatureCollection", features: FEATS });
  }
  function bbox(feats) {
    const b = [180, 90, -180, -90];
    const walk = (c) => { if (typeof c[0] === "number") { b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); } else c.forEach(walk); };
    feats.forEach((f) => walk(f.geometry.coordinates));
    return [[b[0], b[1]], [b[2], b[3]]];
  }
  let builtFor = null;
  function paintMap() {
    if (!ready) return;
    if (builtFor !== S.c) { buildFeatures(); builtFor = S.c; fitTo = true; }
    const by = {}; rowsFor(S.c, 1).forEach((r) => (by[r.key] = r));
    FEATS.forEach((f, k) => { const r = by[f.properties.key]; map.setFeatureState({ source: "areas", id: k }, { c: r ? CLS.indexOf(clsOf(r)) : -1, u: r && !S.clear && unclear(r) ? 1 : 0 }); });
    map.setFilter("sel", ["==", ["get", "key"], S.sel || "__none__"]);
    if (fitTo && FEATS.length) { map.fitBounds(bbox(FEATS), { padding: 24, duration: 0 }); fitTo = false; }
  }
  function refreshColours() {
    if (!ready) return;
    setBasemap();
    map.setPaintProperty("fill", "fill-color", fillExpr());
    map.setPaintProperty("line", "line-color", isDark() ? "#191c21" : "#ffffff");
    map.setPaintProperty("hover", "line-color", X.css("--ink")); map.setPaintProperty("sel", "line-color", X.css("--ink"));
    map.removeImage("hatch"); map.addImage("hatch", hatchImage());
  }

  // ---------------------------------------------------------------- numbers and proportions in each class
  function summary(iso) {
    const a = rowsFor(iso, 1), rated = RATED(S.clear), out = {};
    const wsum = a.filter((r) => rated.includes(clsOf(r))).reduce((s, r) => s + (r.pop || 0), 0);
    CLS.forEach((c) => {
      const sel = a.filter((r) => clsOf(r) === c);
      out[c] = { n: sel.length, pctAll: a.length ? (100 * sel.length) / a.length : null, pop: rated.includes(c) && wsum > 0 && iso !== "ALL" ? (100 * sel.reduce((s, r) => s + (r.pop || 0), 0)) / wsum : null, names: sel.map((r) => r.name) };
    });
    out.total = a.length; out.rated = a.filter((r) => rated.includes(clsOf(r))).length;
    return out;
  }
  const stackHTML = (sm, field, lab) => {
    const rated = RATED(S.clear), vals = rated.map((c) => [c, field === "areas" ? (sm.rated ? (100 * sm[c].n) / sm.rated : 0) : sm[c].pop || 0]);
    return `<div class="stack" title="${esc(lab)}">${vals.map(([c, v]) => (v > 0 ? `<span style="width:${v}%;background:var(${CVAR[c]})" title="${esc(c)}: ${v.toFixed(0)}%"></span>` : "")).join("")}</div><div class="stackl">${esc(lab)}</div>`;
  };
  function drawSide() {
    const sm = summary(S.c), rated = RATED(S.clear), other = CLS.filter((c) => !rated.includes(c) && c !== "Stagnant" && c !== "No clear change");
    let s = "";
    if (S.c !== "ALL") {
      const n = natOf(S.c);
      s += `<div class="k">${esc(cname(S.c))}, national</div>`;
      s += n ? `<div class="big">${fA(arrOf(n))}<span style="font-size:14px;font-weight:600;color:var(--muted)"> % a year</span></div><p>${badge(n)}</p>` +
        `<p>${esc(n.first || "")} ${fP(n.first_pct)} → ${esc(n.latest || "")} ${fP(n.latest_pct)} (${fPP(n.change_pp)} pts)</p>` : `<p class="muted">No national estimate.</p>`;
    }
    const lvl = S.c === "ALL" ? "Admin 1 areas" : X.levelPlural(S.c, 1);
    s += `<div class="k">${esc(lvl)} in each class</div>`;
    s += `<table class="sum"><thead><tr><th>Class</th><th>Number</th><th>% of areas</th>${S.c !== "ALL" ? `<th>% of ${esc(POP[S.m])}</th>` : ""}</tr></thead><tbody>`;
    rated.forEach((c) => (s += `<tr><td><span class="cls">${swatch(c)}${esc(c)}</span></td><td>${sm[c].n}</td><td>${sm.rated ? Math.round((100 * sm[c].n) / sm.rated) + "%" : "–"}</td>${S.c !== "ALL" ? `<td>${sm[c].pop == null ? "–" : Math.round(sm[c].pop) + "%"}</td>` : ""}</tr>`));
    s += `<tr class="tot"><td>With a class</td><td>${sm.rated}</td><td>100%</td>${S.c !== "ALL" ? "<td>100%</td>" : ""}</tr>`;
    other.forEach((c) => { if (sm[c].n) s += `<tr><td><span class="cls">${swatch(c)}${esc(c)}</span></td><td>${sm[c].n}</td><td colspan="2" style="text-align:left;color:var(--muted)">not classed</td></tr>`; });
    s += `</tbody></table>`;
    if (sm.rated) s += stackHTML(sm, "areas", `Share of ${lvl.toLowerCase()}`) + (S.c !== "ALL" ? stackHTML(sm, "pop", `Share of ${POP[S.m]} living in them`) : "");
    if (S.c === "ALL") s += `<p class="muted" style="margin-top:8px">Shares of the population are worked out within each country; see the table below for each country.</p>`;
    if (S.sel) {
      const r = ROWS.find((x) => x.m === S.m && x.lvl === 1 && x.key === S.sel);
      s += `<div class="k">Selected area</div>` + (r ? `<div style="background:var(--bg);border-radius:8px;padding:8px 10px;margin-top:4px">${areaTip(r)}</div>` : `<p class="muted">No estimate for this area.</p>`);
    }
    $("arrSide").innerHTML = s;
  }
  function drawLegend() {
    const rated = RATED(S.clear);
    $("legend").innerHTML = `<span class="lt">ARR, % a year</span>` + rated.map((c) => `<span><span class="sw" style="background:var(${CVAR[c]})"></span>${esc(c)}${{ "Fast decline": " (2 or more)", "Slow decline": " (0.5 to 2)", Stagnant: " (−0.5 to 0.5)", Increasing: " (below −0.5)", "No clear change": " (interval includes 0)" }[c]}</span>`).join("") +
      `<span><span class="sw" style="background:var(--k-limited)"></span>Limited data or not estimable</span>` +
      (!S.clear ? `<span><span class="sw unc" style="background-color:var(--k-unclear)"></span>Striped: change not clear (95% interval includes 0)</span>` : "");
  }

  // ---------------------------------------------------------------- by country
  function drawCountries() {
    $("ctyTitle").textContent = `By country: ${MSHORT[S.m]}`;
    $("ctyDesc").textContent = `National rate and the number of admin 1 areas in each class, with the share of ${POP[S.m]} who live in areas where the level is falling (fast or slow decline). Click a country to map it.`;
    const rated = RATED(S.clear);
    let s = `<table class="at"><thead><tr><th class="l">Country</th><th>National ARR</th><th class="l">National class</th>` + rated.map((c) => `<th>${esc(c)}</th>`).join("") +
      `<th>Not classed</th><th class="l">Areas by class</th><th>% of ${esc(POP[S.m])} in declining areas</th></tr></thead><tbody>`;
    ISOS.forEach((iso) => {
      const n = natOf(iso), sm = summary(iso);
      if (!sm.total && !n) return;
      const dec = sm["Fast decline"].pop != null || sm["Slow decline"].pop != null ? (sm["Fast decline"].pop || 0) + (sm["Slow decline"].pop || 0) : null;
      s += `<tr data-iso="${iso}"${iso === S.c ? ' class="sel"' : ""}><td class="l">${esc(cname(iso))}</td><td>${n ? fA(arrOf(n)) : "–"}</td><td class="l">${n ? badge(n) : "–"}</td>` +
        rated.map((c) => `<td>${sm[c].n || ""}</td>`).join("") + `<td>${sm.total - sm.rated || ""}</td>` +
        `<td class="l"><div class="minibar">${rated.map((c) => (sm.rated && sm[c].n ? `<span style="width:${(100 * sm[c].n) / sm.rated}%;background:var(${CVAR[c]})"></span>` : "")).join("")}</div></td>` +
        `<td>${dec == null ? "–" : Math.round(dec) + "%"}</td></tr>`;
    });
    $("ctyTable").innerHTML = s + "</tbody></table>";
    $("ctyTable").querySelectorAll("tbody tr").forEach((tr) => (tr.onclick = () => { S.c = tr.dataset.iso; S.sel = null; full(true); window.scrollTo({ top: 0, behavior: "smooth" }); }));
  }

  // ---------------------------------------------------------------- every area
  const COLS = [
    { k: "name", t: "Area", l: true, v: (r) => r.name },
    { k: "iso", t: "Country", l: true, v: (r) => cname(r.iso), all: true },
    { k: "surveys", t: "Surveys used", l: true, wrap: true, v: (r) => r.surveys || "" },
    { k: "first_pct", t: "First", v: (r) => r.first_pct, f: (r) => `${fP(r.first_pct)} <span class="muted">${esc(r.first || "")}</span>` },
    { k: "latest_pct", t: "Latest", v: (r) => r.latest_pct, f: (r) => `${fP(r.latest_pct)} <span class="muted">${esc(r.latest || "")}</span>` },
    { k: "change_pp", t: "Change, pts", v: (r) => r.change_pp, f: (r) => fPP(r.change_pp) },
    { k: "arr", t: "ARR, % a year (95% CI)", v: (r) => arrOf(r), f: (r) => { const [lo, hi] = ciOf(r); return `<b>${fA(arrOf(r))}</b>${lo != null ? ` <span class="muted">(${fA(lo)} to ${fA(hi)})</span>` : ""}`; } },
    { k: "cls", t: "Class", l: true, v: (r) => CLS.indexOf(clsOf(r)), f: (r) => badge(r) + (r.low ? `<span class="flag">low</span>` : "") + (r.unstable ? `<span class="flag" title="A round has a confidence interval wider than 20 points">wide CI</span>` : "") },
    { k: "pop", t: "% of population", v: (r) => r.pop, f: (r) => (r.pop == null ? "–" : r.pop.toFixed(1) + "%") },
  ];
  let TAB = [];
  function drawTable() {
    const lvl = S.c === "ALL" ? "admin 1 areas" : X.lowerPlural(S.c, 1);
    $("tblTitle").textContent = `Every ${S.c === "ALL" ? "area" : X.levelLabel(S.c, 1).toLowerCase()}: ${MSHORT[S.m]}`;
    $("tblDesc").textContent = `${S.meth === "all" ? "Trend through all usable rounds" : "First to latest usable round"}. Positive ARR: the level fell. "low": below 5% in every round, so the rate is unreliable. "wide CI": a round has a 95% confidence interval wider than 20 points. Click a column to sort, or a row to show the area on the map.`;
    const cols = COLS.filter((c) => !c.all || S.c === "ALL");
    const col = cols.find((c) => c.k === S.sort) || cols.find((c) => c.k === "arr");
    TAB = rowsFor(S.c, 1).slice().sort((a, b) => {
      const x = col.v(a), y = col.v(b);
      if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
      const d = typeof x === "string" ? x.localeCompare(y) : x - y;
      return S.asc ? d : -d;
    });
    const nat = S.c !== "ALL" ? natOf(S.c) : null;
    let s = `<table class="at"><thead><tr>${cols.map((c) => `<th data-k="${c.k}" class="${c.l ? "l" : ""}${c === col ? " sorted" + (S.asc ? " asc" : "") : ""}">${esc(c.t)}</th>`).join("")}</tr></thead><tbody>`;
    const tr = (r, nat) => `<tr data-key="${esc(r.key)}" class="${nat ? "nat" : ""}${r.key === S.sel ? " sel" : ""}">${cols.map((c) => `<td class="${c.l ? "l" : ""}${c.wrap ? " wrap" : ""}">${nat && c.k === "name" ? "National" : c.f ? c.f(r) : esc(c.v(r))}</td>`).join("")}</tr>`;
    if (nat) s += tr(nat, true);
    TAB.forEach((r) => (s += tr(r, false)));
    $("areaTable").innerHTML = s + "</tbody></table>" + (!TAB.length ? `<p class="muted">No ${esc(lvl)} with this indicator.</p>` : "");
    $("areaTable").querySelectorAll("th").forEach((th) => (th.onclick = () => { if (S.sort === th.dataset.k) S.asc = !S.asc; else { S.sort = th.dataset.k; S.asc = ["name", "iso", "surveys"].includes(S.sort); } drawTable(); writeHash(); }));
    $("areaTable").querySelectorAll("tbody tr:not(.nat)").forEach((tr) => (tr.onclick = () => select(S.sel === tr.dataset.key ? null : tr.dataset.key, true)));
  }
  $("btnCsv").onclick = () => {
    const head = ["country", "area", "indicator", "surveys_used", "first_survey", "first_pct", "latest_survey", "latest_pct", "change_pp", "rate_method", "arr_pct_per_year", "arr_lower_95", "arr_upper_95", "class", "change_clear", "low_level", "wide_ci_round", "population_share_pct"];
    const nat = S.c !== "ALL" ? natOf(S.c) : null;
    const lines = (nat ? [nat] : []).concat(TAB).map((r) => {
      const [lo, hi] = ciOf(r);
      return [cname(r.iso), r.lvl === 0 ? "National" : r.name, MLAB[S.m], r.surveys, r.first, r.first_pct, r.latest, r.latest_pct, r.change_pp, S.meth === "all" ? "all rounds" : "first to latest",
        arrOf(r), lo, hi, clsOf(r), unclear(r) ? "no" : "yes", r.low ? "yes" : "no", r.unstable ? "yes" : "no", r.pop];
    });
    const csv = [head].concat(lines).map((l) => l.map((v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `FGM_ARR_${S.c}_${S.m}_${S.meth}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  // ---------------------------------------------------------------- page
  function select(key, fly) {
    S.sel = key;
    paintMap(); drawSide(); writeHash();
    $("areaTable").querySelectorAll("tbody tr").forEach((tr) => tr.classList.toggle("sel", tr.dataset.key === key));
    if (key && fly) { const f = FEATS.filter((x) => x.properties.key === key); if (f.length) { map.fitBounds(bbox(f), { padding: 80, maxZoom: 7, duration: 700 }); $("arrMap").scrollIntoView({ behavior: "smooth", block: "center" }); } }
    else if (key) { const tr = $("areaTable").querySelector(`tr[data-key="${CSS.escape(key)}"]`); }
  }
  function writeHash() { X.writeHash({ c: S.c, m: S.m, meth: S.meth, clear: S.clear ? 1 : "", sel: S.sel, sort: S.sort !== "arr" ? S.sort : "", asc: S.asc ? 1 : "" }); }
  function full(refit) {
    if (refit) fitTo = true;
    renderControls();
    const what = MSHORT[S.m];
    $("mapTitle").textContent = `How fast is ${what} falling? ${S.c === "ALL" ? "All countries" : cname(S.c)}, by ${S.c === "ALL" ? "admin 1 area" : X.levelLabel(S.c, 1).toLowerCase()}`;
    $("mapDesc").textContent = `Each area is coloured by its annual rate of reduction (ARR) of ${what}, ${S.meth === "all" ? "fitted through every usable survey round" : "from its first to its latest usable survey round"}. ` +
      `Green: falling (dark: fast, 2% a year or more; light: slow). Yellow: stagnant. Red: increasing. Grey: too little data. Hover over an area for its figures; click it to select it.`;
    paintMap(); drawSide(); drawLegend(); drawCountries(); drawTable(); writeHash();
  }
  X.initTheme($("themeBtn"), () => { refreshColours(); });
  full(true);
})();
