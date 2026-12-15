/* FGM Data Explorer — charts and tables page */
(function () {
  const X = window.FGMX, D = X.D, $ = (id) => document.getElementById(id), esc = X.esc;
  const tip = X.tipper($("tip"));
  const ISOS = D.countries.map((c) => c.iso3).sort((a, b) => X.cty[a].country.localeCompare(X.cty[b].country));
  const POPCOL = { prev_women: "var(--s1)", risk_women: "var(--s1)", support_women: "var(--s1)", prev_girls: "var(--s2)", risk_girls: "var(--s2)", support_men: "var(--s3)" };
  const ORD = ["#84b9f3", "#257de0", "#0f4a96"]; // ordinal blue: older -> more recent cohort
  const h = X.readHash();
  const S = {
    sec: ["profile", "compare", "sub", "data"].includes(h.sec) ? h.sec : "profile",
    c: X.cty[h.c] ? h.c : "NGA",
    m: X.MEASURES[h.m] ? h.m : "prev_women",
    l: h.l === "2" ? 2 : 1,
    a: h.a === "pooled" ? "pooled" : "latest",
    tab: ["table", "notes", "landscape"].includes(h.tab) ? h.tab : "table",
  };
  const T = { trends: D.trends.map((r) => ({ iso: r[0], m: r[1], sid: r[2], st: r[3], yr: r[4], model: r[5] === 1, v: r[6], lo: r[7], hi: r[8] })),
    coh: D.cohort.map((r) => ({ iso: r[0], pop: r[1], c: r[2], band: r[3], v: r[4], lo: r[5], hi: r[6], full: r[7] === 1 })),
    cum: D.cum.map((r) => ({ iso: r[0], pop: r[1], c: r[2], age: r[3], v: r[4], lo: r[5], hi: r[6], beyond: r[7] === 1 })),
    a1c: D.adm1c.map((r) => ({ iso: r[0], pop: r[1], name: r[2], id: r[3], c: r[4], band: r[5], d: r[6], dl: r[7], du: r[8], s: r[9], sl: r[10], su: r[11], full: r[12] === 1, n: r[13] })) };
  $("built").textContent = D.built;

  // ------------------------------------------------------------ chart primitives
  const W = (el) => Math.max(320, el.clientWidth || el.parentElement.clientWidth || 600);
  function niceMax(v) { if (!(v > 0)) return 0.1; const s = [0.02, 0.05, 0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.75, 0.8, 1]; return s.find((x) => x >= v * 1.02) || 1; }
  function ticks(max) { const st = max <= 0.05 ? 0.01 : max <= 0.1 ? 0.02 : max <= 0.25 ? 0.05 : max <= 0.5 ? 0.1 : 0.2; const t = []; for (let v = 0; v <= max + 1e-9; v += st) t.push(+v.toFixed(4)); return t; }
  const fmt = (v) => (v * 100).toFixed(v * 100 < 10 && v * 100 % 1 ? 0 : 0) + "%";
  function bindTips(el, items) {
    el.querySelectorAll("[data-tip]").forEach((g) => {
      const it = items[+g.dataset.tip];
      g.addEventListener("mousemove", (e) => tip.show(it, e)); g.addEventListener("mouseleave", () => tip.hide());
      g.addEventListener("focus", (e) => { const b = g.getBoundingClientRect(); tip.show(it, { clientX: b.right, clientY: b.top }); });
      g.addEventListener("blur", () => tip.hide());
    });
  }
  function marker(shape, x, y, col, hollow) {
    const f = hollow ? "var(--surface)" : col, st = hollow ? col : "var(--surface)";
    if (shape === "sq") return `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" rx="1.5" fill="${f}" stroke="${st}" stroke-width="2"/>`;
    if (shape === "dia") return `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" transform="rotate(45 ${x} ${y})" fill="${f}" stroke="${st}" stroke-width="2"/>`;
    return `<circle cx="${x}" cy="${y}" r="4.5" fill="${f}" stroke="${st}" stroke-width="2"/>`;
  }
  // Horizontal dot + interval rows. rows: {label, sub, faded, click, pts:[{v,lo,hi,col,shape,name}], tip}
  function dotRows(el, rows, o = {}) {
    if (!rows.length) { el.innerHTML = `<p class="muted">No estimates for this selection.</p>`; return; }
    const w = W(el), L = o.labelW || Math.min(240, Math.max(120, w * 0.26)), R = 54, top = 26, rh = o.rowH || 24;
    const max = niceMax(Math.max(...rows.flatMap((r) => r.pts.map((p) => (p.hi != null ? p.hi : p.v) || 0)), o.ref || 0));
    const x = (v) => L + (v / max) * (w - L - R), H = top + rows.length * rh + 8;
    let s = `<svg class="chart" width="${w}" height="${H}" role="img" aria-label="${esc(o.aria || "Dot chart")}">`;
    ticks(max).forEach((t) => (s += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="${top - 6}" y2="${H - 6}"/><text class="ax" x="${x(t)}" y="${top - 10}" text-anchor="middle">${Math.round(t * 100)}%</text>`));
    if (o.ref != null) s += `<line class="cross" x1="${x(o.ref)}" x2="${x(o.ref)}" y1="${top - 6}" y2="${H - 6}"/>`;
    const tips = [];
    rows.forEach((r, i) => {
      const y = top + i * rh + rh / 2, n = r.pts.length;
      s += `<g class="row${r.click ? " click" : ""}" data-tip="${i}" data-i="${i}" tabindex="0" opacity="${r.faded ? 0.55 : 1}"><rect class="hit" x="0" y="${y - rh / 2}" width="${w}" height="${rh}"/>`;
      s += `<text x="${L - 10}" y="${y + 4}" text-anchor="end" style="font-size:12px">${esc(r.label)}${r.sub ? `<tspan class="ax"> · ${esc(r.sub)}</tspan>` : ""}</text>`;
      r.pts.forEach((p, k) => {
        if (p.v == null) return;
        const yy = n > 1 ? y + (k - (n - 1) / 2) * 7 : y;
        if (p.lo != null && p.hi != null) s += `<line x1="${x(p.lo)}" x2="${x(p.hi)}" y1="${yy}" y2="${yy}" stroke="${p.col}" stroke-width="2" stroke-linecap="round"/>`;
        s += marker(p.shape, x(p.v), yy, p.col);
      });
      if (o.valueOf) { const v = o.valueOf(r); if (v != null) s += `<text class="val" x="${w - 4}" y="${y + 4}" text-anchor="end">${(v * 100).toFixed(1)}</text>`; }
      s += `</g>`; tips.push(r.tip);
    });
    el.innerHTML = s + `</svg>`;
    bindTips(el, tips);
    if (o.onClick) el.querySelectorAll("g.row.click").forEach((g) => g.addEventListener("click", () => o.onClick(rows[+g.dataset.i])));
  }
  // Lines with CI bands. xs: [{k, label}] (categorical) ; series: [{name, col, pts:{k:{v,lo,hi,hollow,shape,label}}}]
  function lineBand(el, xs, series, o = {}) {
    const pts = series.flatMap((s) => Object.values(s.pts));
    if (!pts.length) { el.innerHTML = `<p class="muted">${o.empty || "No data for this selection."}</p>`; return; }
    const w = W(el), Hh = o.height || 280, L = 46, R = o.numeric ? 14 : 34, top = 12, B = 44;
    const max = niceMax(Math.max(...pts.map((p) => (p.hi != null ? p.hi : p.v) || 0)));
    const xi = {}; xs.forEach((d, i) => (xi[d.k] = i));
    const xn = o.numeric ? (k) => L + ((k - xs[0].k) / (xs[xs.length - 1].k - xs[0].k || 1)) * (w - L - R)
      : (k) => L + (xs.length === 1 ? (w - L - R) / 2 : (xi[k] / (xs.length - 1)) * (w - L - R));
    const y = (v) => top + (1 - v / max) * (Hh - top - B);
    let s = `<svg class="chart" width="${w}" height="${Hh}" role="img" aria-label="${esc(o.aria || "Line chart")}">`;
    ticks(max).forEach((t) => (s += `<line class="grid" x1="${L}" x2="${w - R}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${Math.round(t * 100)}%</text>`));
    s += `<line class="base" x1="${L}" x2="${w - R}" y1="${y(0)}" y2="${y(0)}"/>`;
    const every = Math.max(1, Math.ceil(xs.length / Math.floor((w - L - R) / (o.numeric ? 34 : 62))));
    xs.forEach((d, i) => { if (i % every === 0 || i === xs.length - 1) s += `<text class="ax" x="${xn(d.k)}" y="${Hh - B + 16}" text-anchor="middle">${esc(d.label)}</text>`; });
    if (o.xlabel) s += `<text class="axt" x="${(L + w - R) / 2}" y="${Hh - 6}" text-anchor="middle">${esc(o.xlabel)}</text>`;
    series.forEach((se) => {
      const ks = xs.map((d) => d.k).filter((k) => se.pts[k] && se.pts[k].v != null);
      if (o.band !== false) {
        const b = ks.filter((k) => se.pts[k].lo != null);
        if (b.length > 1) s += `<path d="M${b.map((k) => `${xn(k)},${y(se.pts[k].hi)}`).join("L")}L${b.slice().reverse().map((k) => `${xn(k)},${y(se.pts[k].lo)}`).join("L")}Z" fill="${se.col}" opacity="0.14"/>`;
      }
      if (o.bars) ks.forEach((k) => { const p = se.pts[k]; if (p.lo != null) s += `<line x1="${xn(k) + (se.dx || 0)}" x2="${xn(k) + (se.dx || 0)}" y1="${y(p.lo)}" y2="${y(p.hi)}" stroke="${se.col}" stroke-width="2" stroke-linecap="round" opacity="0.8"/>`; });
      if (ks.length > 1) s += `<path d="M${ks.map((k) => `${xn(k) + (se.dx || 0)},${y(se.pts[k].v)}`).join("L")}" fill="none" stroke="${se.col}" stroke-width="2" ${se.dash ? 'stroke-dasharray="5 4"' : ""}/>`;
      ks.forEach((k) => { const p = se.pts[k]; s += marker(p.shape || "c", xn(k) + (se.dx || 0), y(p.v), se.col, p.hollow); });
    });
    // crosshair hit columns
    const tips = [];
    xs.forEach((d, i) => {
      const xa = xn(d.k), prev = i ? xn(xs[i - 1].k) : L, next = i < xs.length - 1 ? xn(xs[i + 1].k) : w - R;
      const x0 = i ? (prev + xa) / 2 : L, x1 = i < xs.length - 1 ? (xa + next) / 2 : w - R;
      const lines = series.filter((se) => se.pts[d.k] && se.pts[d.k].v != null).map((se) => { const p = se.pts[d.k];
        return `<div class="r"><span><span class="sw" style="background:${se.col}"></span>${esc(se.name)}${p.label ? ` <span class="m">${esc(p.label)}</span>` : ""}</span><span>${X.pp(p.v)}%${p.lo != null ? ` <span class="m">(${X.ci(p.lo, p.hi)})</span>` : ""}</span></div>` + (p.note ? `<div class="m">${esc(p.note)}</div>` : ""); });
      if (!lines.length) return;
      tips.push(`<b>${esc(o.tipTitle ? o.tipTitle(d) : d.label)}</b>${lines.join("")}`);
      s += `<g data-tip="${tips.length - 1}" class="xh"><rect class="hit" x="${x0}" y="${top}" width="${Math.max(2, x1 - x0)}" height="${Hh - top - B}"/><line class="cross" x1="${xa}" x2="${xa}" y1="${top}" y2="${Hh - B}" opacity="0"/></g>`;
    });
    el.innerHTML = s + `</svg>`;
    el.querySelectorAll("g.xh").forEach((g) => { g.addEventListener("mouseenter", () => (g.querySelector("line").style.opacity = 1)); g.addEventListener("mouseleave", () => (g.querySelector("line").style.opacity = 0)); });
    bindTips(el, tips);
  }
  // Heatmap: rows [{label, click}], cols [{k,label}], cell(r,c) -> {v, txt, tip, faint}
  function heat(el, rows, cols, cell, o = {}) {
    const w = W(el), L = o.labelW || 170, top = o.top || 64, rh = 24, cw = Math.max(34, Math.min(90, (w - L - 8) / cols.length));
    const H = top + rows.length * rh + 6, ww = L + cols.length * cw + 8;
    let s = `<svg class="chart" width="${ww}" height="${H}" role="img" aria-label="${esc(o.aria || "Heatmap")}">`;
    cols.forEach((c, j) => { const cx = L + j * cw + cw / 2; s += `<text class="ax" transform="translate(${cx},${top - 8}) rotate(${cols.length > 8 ? -40 : 0})" text-anchor="${cols.length > 8 ? "start" : "middle"}">${esc(c.label)}</text>`;
      if (c.sub && cols.length <= 8) s += `<text class="ax" x="${cx}" y="${top - 22}" text-anchor="middle" style="font-weight:600">${esc(c.sub)}</text>`; });
    const tips = [];
    rows.forEach((r, i) => {
      const y = top + i * rh;
      s += `<g class="row${r.click ? " click" : ""}" data-i="${i}"><rect class="hit" x="0" y="${y}" width="${ww}" height="${rh}"/><text x="${L - 8}" y="${y + rh / 2 + 4}" text-anchor="end" style="font-size:12px">${esc(r.label)}</text>`;
      cols.forEach((c, j) => {
        const v = cell(r, c), x0 = L + j * cw;
        if (!v || v.v == null) { s += `<rect x="${x0 + 1}" y="${y + 1}" width="${cw - 2}" height="${rh - 2}" rx="3" fill="var(--bg)" stroke="var(--line)"/>`; return; }
        tips.push(v.tip);
        const col = X.seqColor(v.v), dark = v.v >= 0.1;
        s += `<g data-tip="${tips.length - 1}"><rect x="${x0 + 1}" y="${y + 1}" width="${cw - 2}" height="${rh - 2}" rx="3" fill="${col}" opacity="${v.faint ? 0.45 : 1}"/>` +
          (cw >= 34 ? `<text x="${x0 + cw / 2}" y="${y + rh / 2 + 4}" text-anchor="middle" style="font-size:11px;font-variant-numeric:tabular-nums;fill:${dark && !v.faint ? "#fff" : "#15181c"}">${v.txt != null ? v.txt : (v.v * 100).toFixed(0)}</text>` : "") + `</g>`;
      });
      s += `</g>`;
    });
    el.innerHTML = s + `</svg>`;
    bindTips(el, tips);
    if (o.onClick) el.querySelectorAll("g.row.click").forEach((g) => g.addEventListener("click", () => o.onClick(rows[+g.dataset.i])));
  }
  const lowerLabel = (l) => (/^[A-Z]{2,}/.test(l) ? l : l.toLowerCase());
  const legendItems = (items) => items.map((i) => `<span>${i.line ? `<span class="ln" style="border-color:${i.col}"></span>` : `<span class="sw" style="background:${i.col}"></span>`}${esc(i.name)}</span>`).join("");

  // ------------------------------------------------------------ controls
  function renderControls() {
    document.querySelectorAll("#secs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.sec === S.sec));
    document.querySelectorAll("section.view").forEach((v) => v.classList.toggle("on", v.id === "v-" + S.sec));
    const show = (id, on) => ($(id).style.display = on ? "" : "none");
    show("ctlCountry", S.sec !== "compare"); show("ctlMeasure", S.sec === "compare" || S.sec === "sub" || S.sec === "data");
    show("ctlLevel", S.sec === "sub" || S.sec === "data"); show("ctlAnalysis", S.sec !== "profile");
    X.options($("selCountry"), ISOS.map((i) => ({ v: i, t: X.cty[i].country })), S.c);
    const ms = Object.keys(X.MEASURES).sort((a, b) => X.MEASURES[a].order - X.MEASURES[b].order);
    if (S.sec !== "compare" && !X.countryHas(S.c, S.m)) S.m = ms.find((m) => X.countryHas(S.c, m));
    X.options($("selMeasure"), ms.map((m) => ({ v: m, t: `${X.TOPICS[X.MEASURES[m].topic].name}: ${X.MEASURES[m].pop}${m.endsWith("girls") ? " (mothers' reports)" : ""}`,
      dis: S.sec !== "compare" && !X.countryHas(S.c, m) })), S.m);
    if (S.l === 2 && !X.cty[S.c].has_admin2) S.l = 1;
    const lv = [{ v: "1", t: X.levelPlural(S.c, 1) + " (admin 1)" }]; if (X.cty[S.c].has_admin2) lv.push({ v: "2", t: X.levelPlural(S.c, 2) + " (admin 2)" });
    X.options($("selLevel"), lv, String(S.l));
    X.options($("selAnalysis"), [{ v: "latest", t: "Latest round" }, { v: "pooled", t: "All rounds pooled" }], S.a);
    X.writeHash({ sec: S.sec, c: S.c, m: S.m, l: S.l, a: S.a, tab: S.sec === "data" ? S.tab : null });
    $("mapLink").href = `index.html#t=${X.MEASURES[S.m].topic}&m=${S.m}&c=${S.sec === "compare" ? "ALL" : S.c}&l=${S.l}&a=${S.a}&e=${S.sec === "sub" ? "sae" : "direct"}`;
    const chips = [];
    if (S.sec !== "compare") chips.push(`<span class="chip"><b>Country</b>${esc(X.cty[S.c].country)}</span>`);
    if (S.sec !== "profile") chips.push(`<span class="chip"><b>Indicator</b>${esc(X.measureTitle(S.m, S.sec === "compare" ? null : S.c).replace(/at ages in the peak age band/, "in each country's peak age band"))}</span>`, `<span class="chip"><b>Rounds</b>${S.a === "pooled" ? "All rounds pooled" : "Latest round"}</span>`);
    $("selbar").innerHTML = chips.join("");
  }
  document.querySelectorAll("#secs button").forEach((b) => (b.onclick = () => { S.sec = b.dataset.sec; render(); }));
  $("selCountry").onchange = (e) => { S.c = e.target.value; render(); };
  $("selMeasure").onchange = (e) => { S.m = e.target.value; render(); };
  $("selLevel").onchange = (e) => { S.l = +e.target.value; render(); };
  $("selAnalysis").onchange = (e) => { S.a = e.target.value; render(); };
  $("printBtn").onclick = () => print();

  // ------------------------------------------------------------ profile
  function renderProfile() {
    const iso = S.c, c = X.cty[iso];
    $("pfTitle").textContent = `${c.country}: FGM at a glance`;
    $("pfChips").innerHTML = [`<span class="chip"><b>Surveys</b>${esc(c.survey_rounds)}</span>`, `<span class="chip"><b>Latest</b>${esc(c.latest_round)}</span>`,
      `<span class="chip"><b>Subnational</b>${c.n_admin1} ${esc(X.lowerPlural(iso, 1))}${c.has_admin2 ? ` · ${c.n_admin2} ${esc(X.lowerPlural(iso, 2))}` : ""}</span>`,
      c.risk_age_band ? `<span class="chip"><b>Peak ages of FGM</b>${X.bandText(c.risk_age_band)}</span>` : ""].join("");
    const nat = X.select({ iso, lvl: 0, analysis: "latest" }).sort((a, b) => X.MEASURES[a.measure].order - X.MEASURES[b.measure].order);
    $("pfTiles").innerHTML = nat.map((r) => { const M = X.MEASURES[r.measure];
      const k = M.topic === "risk" ? `Risk at ages ${X.bandText(c.risk_age_band)}` : X.TOPICS[M.topic].name;
      return `<div class="tile" style="border-top-color:${POPCOL[r.measure]}"><div class="k">${esc(k)} · ${esc(M.short)}</div><div class="v">${X.pct(r.d)}</div><div class="s">95% CI ${X.ci(r.dl, r.du)} · ${esc(r.rounds)}</div></div>`; }).join("");
    $("pfTilesNote").textContent = "Direct national estimates from the latest survey round. Risk: chance of undergoing FGM within the peak age band among girls who had not undergone it before. Support: among those who have heard of FGM.";
    roundChart("pfPrev", "pfPrevLegend", iso, ["prev_women", "prev_girls"]);
    roundChart("pfAtt", "pfAttLegend", iso, ["support_women", "support_men"]);
    // cohort chart
    const coh = T.coh.filter((r) => r.iso === iso);
    const bands = [...new Set(coh.map((r) => r.band))].sort((a, b) => parseInt(a) - parseInt(b));
    const defBand = c.risk_age_band ? bands.find((b) => parseInt(b) === parseInt(c.risk_age_band)) : bands[0];
    if (!bands.includes(S.band)) S.band = defBand || bands[0];
    X.options($("selBand"), bands.map((b) => ({ v: b, t: `Ages ${b.replace("-", "–")} (from age ${b.split("-")[0]} to age ${b.split("-")[1]})` })), S.band);
    $("pfCohTitle").textContent = `Risk of FGM by birth cohort, ages ${String(S.band || "").replace("-", "–")}`;
    const cs = [...new Set(coh.map((r) => r.c))].sort();
    const ser = [0, 1].map((p) => ({ name: p ? "Girls 0–14 (mothers' reports)" : "Women 15–49 (own reports)", col: p ? "var(--s2)" : "var(--s1)",
      pts: Object.fromEntries(coh.filter((r) => r.pop === p && r.band === S.band).map((r) => [r.c, { v: r.v, lo: r.lo, hi: r.hi, hollow: !r.full, note: r.full ? "" : "Provisional: not yet through the whole band" }])) }))
      .filter((s) => Object.keys(s.pts).length);
    $("pfCohLegend").innerHTML = legendItems(ser.map((s) => ({ name: s.name, col: s.col, line: true })));
    lineBand($("pfCoh"), cs.map((k) => ({ k, label: k.replace(" to ", "–") })), ser, { xlabel: "Birth cohort", aria: "Risk by birth cohort", empty: "Risk by birth cohort is not available for this country (see its report)." });
    // cumulative
    const cum = T.cum.filter((r) => r.iso === iso);
    const pops = [...new Set(cum.map((r) => r.pop))];
    if (!pops.includes(+S.cumPop)) S.cumPop = pops[0];
    X.options($("selCumPop"), pops.map((p) => ({ v: String(p), t: p ? "Girls 0–14 (mothers' reports)" : "Women 15–49 (own reports)" })), String(S.cumPop));
    const cc = cum.filter((r) => r.pop === +S.cumPop);
    const allC = [...new Set(cc.map((r) => r.c))].sort().filter((k) => cc.filter((r) => r.c === k && !r.beyond).length >= 3);
    const pick = allC.length <= 3 ? allC : [allC[0], allC[Math.floor((allC.length - 1) / 2)], allC[allC.length - 1]];
    const maxAge = Math.max(0, ...cc.filter((r) => pick.includes(r.c) && !r.beyond).map((r) => r.age));
    const ages = []; for (let a = 0; a <= Math.min(maxAge, 30); a++) ages.push({ k: a, label: String(a) });
    const cser = pick.map((k, i) => ({ name: k === "All cohorts" ? k : "Born " + k.replace(" to ", "–"), col: ORD[pick.length === 1 ? 1 : i],
      pts: Object.fromEntries(cc.filter((r) => r.c === k && !r.beyond && r.age <= 30).map((r) => [r.age, { v: r.v, lo: r.lo, hi: r.hi }])) }));
    $("pfCumLegend").innerHTML = legendItems(cser.map((s) => ({ name: s.name, col: s.col, line: true })));
    lineBand($("pfCum"), ages, cser, { numeric: true, xlabel: S.cumPop == 1 ? "Age of girls (years)" : "Age (years)", aria: "Cumulative risk by age", tipTitle: (d) => `Age ${d.label}` });
  }
  $("selBand").onchange = (e) => { S.band = e.target.value; renderProfile(); };
  $("selCumPop").onchange = (e) => { S.cumPop = e.target.value; renderProfile(); };
  function roundChart(el, legEl, iso, ms) {
    const tr = T.trends.filter((r) => r.iso === iso && ms.includes(r.m) && !r.model);
    const years = [...new Set(tr.map((r) => r.yr))].sort((a, b) => a - b);
    const xs = years.map((y) => ({ k: y, label: String(y) }));
    const ser = ms.map((m, i) => ({ name: X.MEASURES[m].pop + (m.endsWith("girls") ? " (mothers' reports)" : ""), col: POPCOL[m], dx: ms.length > 1 ? (i ? 4 : -4) : 0,
      pts: Object.fromEntries(tr.filter((r) => r.m === m).map((r) => [r.yr, { v: r.v, lo: r.lo, hi: r.hi, shape: r.st === "DHS" ? "c" : "sq", label: r.sid }])) }))
      .filter((s) => Object.keys(s.pts).length);
    $(legEl).innerHTML = legendItems(ser.map((s) => ({ name: s.name, col: s.col, line: true })));
    lineBand($(el), xs, ser, { band: false, bars: true, xlabel: "Survey year", aria: "Estimates by survey round", empty: "Not measured in this country's surveys." });
  }

  // ------------------------------------------------------------ compare
  function renderCompare() {
    const m = S.m, M = X.MEASURES[m];
    $("cmTitle").textContent = `${X.measureTitle(m).replace(/at ages in the peak age band/, "in each country's peak age band")}: ${S.a === "pooled" ? "all survey rounds pooled" : "latest survey round"}`;
    $("cmDesc").textContent = X.measureDef(m).replace(/between ages the peak age band/, "within the country's peak age band") + " Dot: direct national estimate; bar: 95% confidence interval.";
    const rows = ISOS.map((iso) => X.select({ iso, lvl: 0, measure: m, analysis: S.a })[0]).filter((r) => r && r.d != null).sort((a, b) => b.d - a.d)
      .map((r) => ({ label: X.cty[r.iso].country, sub: M.topic === "risk" ? `ages ${X.bandText(X.cty[r.iso].risk_age_band)}` : "", iso: r.iso, click: true,
        pts: [{ v: r.d, lo: r.dl, hi: r.du, col: POPCOL[m] }],
        tip: `<b>${esc(X.cty[r.iso].country)}</b><div class="r"><span>Estimate</span><span>${X.pct(r.d)}</span></div><div class="r"><span>95% CI</span><span>${X.ci(r.dl, r.du)}</span></div>` +
          (M.topic === "risk" ? `<div class="r"><span>Age band</span><span>${X.bandText(X.cty[r.iso].risk_age_band)}</span></div>` : "") + `<div class="m">${esc(r.rounds)}</div><div class="m">Click to open the country profile</div>` }));
    $("cmLegend").innerHTML = legendItems([{ name: M.pop, col: POPCOL[m] }]);
    dotRows($("cmChart"), rows, { labelW: 200, valueOf: (r) => r.pts[0].v, aria: "Countries compared", onClick: (r) => { S.c = r.iso; S.sec = "profile"; render(); } });
    const missing = ISOS.filter((i) => !rows.some((r) => r.iso === i)).map((i) => X.cty[i].country);
    const notes = [];
    if (M.topic === "risk") notes.push("Risk is measured in each country's own peak age band (0–4, 5–9 or 10–14), so bars compare how likely FGM is at the ages it usually happens, not the same ages.");
    if (missing.length) notes.push(`Not measured: ${missing.join(", ")}.`);
    $("cmNote").style.display = notes.length ? "block" : "none"; $("cmNote").innerHTML = notes.map(esc).join("<br>");
    const ms = Object.keys(X.MEASURES).sort((a, b) => X.MEASURES[a].order - X.MEASURES[b].order);
    const cols = ms.map((k) => ({ k, label: X.MEASURES[k].short, sub: X.TOPICS[X.MEASURES[k].topic].name }));
    const hrows = ISOS.map((iso) => ({ label: X.cty[iso].country, iso, click: true }));
    heat($("cmHeat"), hrows, cols, (r, c) => { const e = X.select({ iso: r.iso, lvl: 0, measure: c.k, analysis: "latest" })[0];
      return e && e.d != null ? { v: e.d, txt: (e.d * 100).toFixed(e.d < 0.1 ? 1 : 0), tip: `<b>${esc(X.cty[r.iso].country)}</b><div>${esc(X.measureTitle(c.k, r.iso))}</div><div class="r"><span>Estimate</span><span>${X.pct(e.d)}</span></div><div class="r"><span>95% CI</span><span>${X.ci(e.dl, e.du)}</span></div><div class="m">${esc(e.rounds)}</div>` } : null; },
      { labelW: 120, top: 52, aria: "All indicators by country", onClick: (r) => { S.c = r.iso; S.sec = "profile"; render(); } });
    $("cmHeatLegend").innerHTML = `<div style="max-width:420px">${X.seqLegendHTML()}</div>`;
  }

  // ------------------------------------------------------------ subnational
  function renderSub() {
    const iso = S.c, m = S.m, lvl = S.l, c = X.cty[iso];
    const rs = X.select({ iso, lvl, measure: m, analysis: S.a });
    const nat = X.select({ iso, lvl: 0, measure: m, analysis: S.a })[0];
    $("sbTitle").textContent = `${X.measureTitle(m, iso)} by ${lowerLabel(X.levelLabel(iso, lvl))}, ${c.country}`;
    $("sbDesc").textContent = `${X.measureDef(m, iso)} ${S.a === "latest" ? "Latest round" : "All survey rounds pooled"}${rs[0] ? ": " + rs[0].rounds : ""}.` + (lvl === 2 ? " District estimates use DHS rounds with GPS only (MICS does not release cluster locations)." : "");
    const wd = rs.filter((r) => r.d != null), widths = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const st = wd.filter((r) => X.stability(r.dl, r.du).key === "stable").length, un = wd.filter((r) => X.stability(r.dl, r.du).key === "unstable").length;
    const mw = wd.length ? widths(wd.map((r) => (r.du - r.dl) * 100)) : null, mc = rs.filter((r) => r.sl != null).length ? widths(rs.filter((r) => r.sl != null).map((r) => (r.su - r.sl) * 100)) : null;
    $("sbTiles").innerHTML = [
      ["Areas", rs.length, `${X.levelPlural(iso, lvl)}`],
      ["With survey data", wd.length, `${rs.length - wd.length} with no one interviewed`],
      ["Direct: stable", `${wd.length ? Math.round((st / wd.length) * 100) : 0}%`, `95% CI ≤ 10 points; ${un} unstable (> 20)`],
      ["Median interval width", mw != null ? `${mw.toFixed(1)} pts` : "–", `direct CI; SAE CrI ${mc != null ? mc.toFixed(1) + " pts" : "–"}`],
      ["National", nat ? X.pct(nat.d) : "–", nat ? `95% CI ${X.ci(nat.dl, nat.du)}` : ""],
    ].map(([k, v, s]) => `<div class="tile"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><div class="s">${esc(s)}</div></div>`).join("");
    // controls
    X.options($("selSort"), [{ v: "sae", t: "Small-area estimate, high to low" }, { v: "direct", t: "Direct estimate, high to low" }, { v: "width", t: "Widest direct CI first" }, { v: "name", t: "Name (A–Z)" }], S.sort || "sae");
    const parents = lvl === 2 ? [...new Set(rs.map((r) => r.parent).filter(Boolean))].map((p) => ({ v: p, t: (X.select({ iso, lvl: 1, id: p })[0] || { name: p }).name })).sort((a, b) => a.t.localeCompare(b.t)) : [];
    $("ctlParent").style.display = lvl === 2 ? "" : "none";
    if (lvl !== 2 || !parents.some((p) => p.v === S.parent)) S.parent = "";
    X.options($("selParent"), [{ v: "", t: `All ${X.lowerPlural(iso, 1)}` }].concat(parents), S.parent);
    const big = rs.length > 60;
    if (!S.show || (S.show === "top" && !big)) S.show = big ? "top" : "all";
    X.options($("selShow"), [{ v: "all", t: `All ${rs.length} areas` }, { v: "data", t: "Only areas with survey data" }].concat(big ? [{ v: "top", t: "Top 50" }] : []), S.show);
    let list = rs.slice();
    if (S.parent) list = list.filter((r) => r.parent === S.parent);
    if (S.show === "data") list = list.filter((r) => r.d != null);
    const so = S.sort || "sae", key = { sae: (r) => -(r.s != null ? r.s : r.d != null ? r.d : -1), direct: (r) => -(r.d != null ? r.d : -1), width: (r) => -(r.d != null ? r.du - r.dl : -1), name: (r) => r.name };
    list.sort((a, b) => { const ka = key[so](a), kb = key[so](b); return typeof ka === "string" ? ka.localeCompare(kb) : ka - kb; });
    if (S.show === "top" && !S.parent) list = list.slice(0, 50);
    $("sbChartTitle").textContent = `Direct and small-area estimates, ${list.length} ${X.lowerPlural(iso, lvl)}${S.parent ? " in " + (parents.find((p) => p.v === S.parent) || {}).t : ""}`;
    const rows = list.map((r) => {
      const stab = r.d != null ? X.stability(r.dl, r.du) : null;
      return { label: r.name, sub: lvl === 2 && !S.parent && r.parent ? (X.select({ iso, lvl: 1, id: r.parent })[0] || { name: "" }).name : "", faded: r.d == null,
        pts: [{ v: r.d, lo: r.dl, hi: r.du, col: "var(--s1)", shape: "c" }, { v: r.s, lo: r.sl, hi: r.su, col: "var(--s2)", shape: "dia" }],
        tip: `<b>${esc(r.name)}</b><div class="m">${esc(X.levelLabel(iso, lvl))}</div>
          <div class="r"><span><span class="sw" style="background:var(--s1)"></span>Direct (95% CI)</span><span>${r.d == null ? "no sample" : X.pp(r.d) + "% (" + X.ci(r.dl, r.du) + ")"}</span></div>
          <div class="r"><span><span class="sw" style="background:var(--s2)"></span>SAE (95% CrI)</span><span>${r.s == null ? "–" : X.pp(r.s) + "% (" + X.ci(r.sl, r.su) + ")"}</span></div>
          <div class="r"><span>Sample</span><span>${r.n != null ? r.n.toLocaleString() + " people, " : ""}${r.cl || 0} clusters</span></div>` + (stab ? `<div>${X.stabHTML(r.dl, r.du)}</div>` : "") };
    });
    $("sbLegend").innerHTML = legendItems([{ name: "Direct estimate (95% CI)", col: "var(--s1)" }, { name: "Small-area estimate (95% CrI)", col: "var(--s2)" }]) + `<span><span class="ln" style="border-color:var(--muted);border-top-style:dashed"></span>National</span>`;
    dotRows($("sbChart"), rows, { labelW: lvl === 2 && !S.parent ? 260 : 190, rowH: 26, ref: nat ? nat.d : null, valueOf: (r) => r.pts[1].v != null ? r.pts[1].v : r.pts[0].v, aria: "Areas compared" });
    renderSubCohort();
  }
  ["selSort", "selParent", "selShow"].forEach((id) => ($(id).onchange = (e) => { S[{ selSort: "sort", selParent: "parent", selShow: "show" }[id]] = e.target.value; renderSub(); }));
  function renderSubCohort() {
    const iso = S.c, a1 = T.a1c.filter((r) => r.iso === iso);
    $("sbCohCard").style.display = a1.length ? "" : "none"; if (!a1.length) return;
    const pops = [...new Set(a1.map((r) => r.pop))];
    if (!pops.includes(+S.cohPop)) S.cohPop = pops[0];
    X.options($("selCohPop"), pops.map((p) => ({ v: String(p), t: p ? "Girls 0–14 (mothers' reports)" : "Women 15–49 (own reports)" })), String(S.cohPop));
    const rr = a1.filter((r) => r.pop === +S.cohPop);
    const bands = [...new Set(rr.map((r) => r.band))].sort((a, b) => parseInt(a) - parseInt(b));
    const cb = X.cty[iso].risk_age_band; const def = cb ? bands.find((b) => parseInt(b) === parseInt(cb)) : bands[0];
    if (!bands.includes(S.cohBand)) S.cohBand = def || bands[0];
    X.options($("selCohBand"), bands.map((b) => ({ v: b, t: `Ages ${b.replace("-", "–")}` })), S.cohBand);
    X.options($("selCohEst"), [{ v: "s", t: "Smoothed (BYM2 model)" }, { v: "d", t: "Direct survey estimate" }], S.cohEst || "s");
    const est = S.cohEst || "s";
    const sel = rr.filter((r) => r.band === S.cohBand);
    const cohorts = [...new Set(sel.map((r) => r.c))].sort();
    const names = [...new Set(sel.map((r) => r.name))].sort();
    const unmatched = sel.some((r) => !r.id);
    $("sbCohTitle").textContent = `Risk of FGM at ages ${String(S.cohBand).replace("-", "–")} by ${unmatched && iso === "KEN" ? "province" : lowerLabel(X.levelLabel(iso, 1))} and birth cohort`;
    $("sbCohDesc").textContent = `Each cell is one birth cohort in one area: the chance of undergoing FGM within the age band among girls who had not undergone it before. ${est === "s" ? "Smoothed estimates borrow strength across neighbouring areas and cohorts (95% CrI in the tooltip)." : "Direct survey estimates (95% CI in the tooltip)."} Faded cells: the cohort has not yet lived through the whole age band.` + (unmatched && iso === "KEN" ? " Kenya's cohort analysis uses the 8 former provinces; county estimates are in the chart above." : "");
    const idx = {}; sel.forEach((r) => (idx[r.name + "|" + r.c] = r));
    heat($("sbCoh"), names.map((n) => ({ label: n })), cohorts.map((k) => ({ k, label: k.replace(" to ", "–") })), (r, c) => {
      const e = idx[r.label + "|" + c.k]; if (!e) return null; const v = est === "s" ? e.s : e.d; if (v == null) return null;
      return { v, faint: !e.full, txt: (v * 100).toFixed(0), tip: `<b>${esc(r.label)}</b>, born ${esc(c.label)}<div class="r"><span>Smoothed (95% CrI)</span><span>${X.pp(e.s)}% (${X.ci(e.sl, e.su)})</span></div><div class="r"><span>Direct (95% CI)</span><span>${X.pp(e.d)}% (${X.ci(e.dl, e.du)})</span></div><div class="r"><span>Records</span><span>${e.n.toLocaleString()}</span></div>${e.full ? "" : '<div class="m">Provisional: not yet through the whole band</div>'}` };
    }, { labelW: 170, top: 70, aria: "Risk by area and birth cohort" });
    $("sbCohLegend").innerHTML = `<div style="max-width:420px">${X.seqLegendHTML()}</div>`;
  }
  $("selCohPop").onchange = (e) => { S.cohPop = e.target.value; renderSubCohort(); };
  $("selCohBand").onchange = (e) => { S.cohBand = e.target.value; renderSubCohort(); };
  $("selCohEst").onchange = (e) => { S.cohEst = e.target.value; renderSubCohort(); };

  // ------------------------------------------------------------ data & notes
  let tableRows = [], tsort = { k: "name", d: 1 };
  const COLS = [
    { k: "name", t: "Area" }, { k: "parentName", t: "Within" }, { k: "d", t: "Direct %", n: 1, f: (v) => X.pp(v) }, { k: "dci", t: "95% CI", n: 1 },
    { k: "stab", t: "Stability" }, { k: "s", t: "SAE %", n: 1, f: (v) => X.pp(v) }, { k: "sci", t: "95% CrI", n: 1 }, { k: "n", t: "People", n: 1, f: (v) => (v == null ? "–" : v.toLocaleString()) },
    { k: "cl", t: "Clusters", n: 1, f: (v) => (v == null ? "0" : v) }, { k: "rounds", t: "Surveys" }];
  function renderData() {
    document.querySelectorAll("#dataTabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === S.tab));
    ["table", "notes", "landscape"].forEach((t) => ($("t-" + t).style.display = S.tab === t ? "" : "none"));
    const iso = S.c;
    $("dtTitle").textContent = `${X.measureTitle(S.m, iso)} — ${X.cty[iso].country}, ${X.lowerPlural(iso, S.l)} and national, ${S.a === "pooled" ? "all rounds pooled" : "latest round"}`;
    tableRows = X.select({ iso, measure: S.m, analysis: S.a }).filter((r) => r.lvl === 0 || r.lvl === S.l).map((r) => Object.assign({}, r, {
      parentName: r.lvl === 0 ? "" : r.lvl === 2 && r.parent ? (X.select({ iso, lvl: 1, id: r.parent })[0] || { name: r.parent }).name : X.cty[iso].country,
      dci: r.d == null ? "" : X.ci(r.dl, r.du), sci: r.s == null ? "" : X.ci(r.sl, r.su), stab: r.d == null ? "No sample" : X.stability(r.dl, r.du).label.split(" (")[0] }));
    drawTable();
    $("notes").innerHTML = NOTES();
    const lt = D.countries.slice().sort((a, b) => a.country.localeCompare(b.country));
    $("landTable").innerHTML = `<table class="dt"><thead><tr><th>Country</th><th>Survey rounds with FGM data</th><th class="n">Rounds</th><th>Admin 1</th><th>Admin 2</th><th>Peak ages (risk)</th><th>Indicators</th></tr></thead><tbody>` +
      lt.map((c) => `<tr><td><a href="#" data-iso="${c.iso3}">${esc(c.country)}</a></td><td>${esc(c.survey_rounds)}</td><td class="n">${c.n_rounds}</td><td>${c.n_admin1} ${esc(X.lowerPlural(c.iso3, 1))}</td><td>${c.has_admin2 ? c.n_admin2 + " " + esc(X.lowerPlural(c.iso3, 2)) : "–"}</td><td>${c.risk_age_band ? X.bandText(c.risk_age_band) : "–"}</td><td>${String(c.measures).split(",").map((m) => esc(X.TOPICS[X.MEASURES[m].topic].name + ", " + X.MEASURES[m].short)).join("<br>")}</td></tr>`).join("") + `</tbody></table>`;
    $("landTable").querySelectorAll("a[data-iso]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); S.c = a.dataset.iso; S.sec = "profile"; render(); }));
  }
  function drawTable() {
    const rs = tableRows.slice().sort((a, b) => { if ((a.lvl === 0) !== (b.lvl === 0)) return a.lvl === 0 ? -1 : 1; const x = a[tsort.k], y = b[tsort.k]; if (x == null) return 1; if (y == null) return -1; return (typeof x === "number" ? x - y : String(x).localeCompare(String(y))) * tsort.d; });
    $("dtTable").innerHTML = `<table class="dt"><thead><tr>${COLS.map((c) => `<th class="${c.n ? "n" : ""}" data-k="${c.k}">${c.t}${tsort.k === c.k ? (tsort.d > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead><tbody>` +
      rs.map((r) => `<tr${r.lvl === 0 ? ' style="font-weight:650"' : ""}>${COLS.map((c) => `<td class="${c.n ? "n" : ""}">${esc(c.f ? c.f(r[c.k]) : r[c.k] == null ? "" : r[c.k])}</td>`).join("")}</tr>`).join("") + `</tbody></table>`;
    $("dtTable").querySelectorAll("th").forEach((th) => (th.onclick = () => { const k = th.dataset.k; tsort = { k, d: tsort.k === k ? -tsort.d : 1 }; drawTable(); }));
  }
  $("dlSel").onclick = () => {
    const head = ["iso3", "country", "level", "area_id", "area_name", "within", "measure", "indicator", "analysis", "survey_rounds", "direct", "direct_lower_95ci", "direct_upper_95ci", "stability", "sae", "sae_lower_95cri", "sae_upper_95cri", "people", "clusters"];
    const q = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v);
    const lines = [head.join(",")].concat(tableRows.map((r) => [r.iso, X.cty[r.iso].country, ["national", "admin1", "admin2"][r.lvl], r.id, r.name, r.parentName, r.measure, X.measureTitle(r.measure, r.iso), r.analysis, r.rounds, r.d, r.dl, r.du, r.stab, r.s, r.sl, r.su, r.n, r.cl].map(q).join(",")));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = `FGM_${S.c}_${S.m}_${["national", "admin1", "admin2"][S.l]}_${S.a}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  document.querySelectorAll("#dataTabs button").forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; renderData(); renderControls(); }));
  const NOTES = () => `
    <h2>Notes, methods and sources</h2>
    <h3>What the indicators mean</h3>
    <dl>
      <dt>Prevalence</dt><dd>The share of women aged 15–49, or of girls aged 0–14, who have undergone FGM. Women report for themselves (self-reported). Girls' status is reported by their mothers (proxy-reported). Girls' prevalence is lower partly because many girls are still younger than the age at which FGM usually happens.</dd>
      <dt>Risk</dt><dd>The chance that a girl undergoes FGM within an age band, counting only girls who had not undergone it before the band starts. Unlike prevalence, risk is not lowered by girls who are still too young, because each girl counts only for the ages she has already lived through. On the maps and subnational charts, risk is shown for each country's <b>peak age band</b>: the band (0–4, 5–9 or 10–14) in which most FGM happens there. Country profiles also show risk by birth cohort for every age band and the cumulative risk by each age.</dd>
      <dt>Support for continuation</dt><dd>The share of women (or men) aged 15–49 who have heard of FGM and say the practice should continue.</dd>
      <dt>Birth cohort</dt><dd>Women or girls born in the same five years, for example 2005–09.</dd>
    </dl>
    <h3>Direct estimates and small-area estimates</h3>
    <dl>
      <dt>Direct estimate (95% confidence interval, CI)</dt><dd>Calculated only from the women and girls interviewed in the area, using the survey weights, clusters and strata. The 95% CI is the range that very probably contains the true value. It is wide where few people were interviewed. Prevalence and support are weighted proportions; risk uses the survey-weighted Kaplan–Meier method.</dd>
      <dt>Small-area estimate, SAE (95% credible interval, CrI)</dt><dd>A model that adjusts each area's direct estimate using the area's population make-up (ethnic group, religion, urban or rural residence, education and wealth) and its neighbouring areas (a Fay–Herriot-type model with a BYM2 spatial effect). Where many people were interviewed it stays close to the direct estimate; where few were, it is steadier; and it gives a figure for areas where no one was interviewed. The 95% CrI is the range in which the true value lies with 95% probability according to the model. It is usually narrower than the survey's own CI, but it depends on the model being right.</dd>
      <dt>Admin 1 and admin 2</dt><dd>Admin 1 (states, regions, counties, governorates) uses every survey round with the area recorded, DHS and MICS. Admin 2 (LGAs, districts, cercles, zones, sub-counties, provinces) uses DHS rounds only: DHS releases the GPS location of each sample cluster, so clusters can be placed in districts; MICS does not. Admin 2 estimates exist for 9 countries.</dd>
      <dt>All rounds pooled or latest round</dt><dd>“All rounds pooled” combines every survey round, giving larger samples but mixing years. “Latest round” uses only the most recent survey with the indicator.</dd>
    </dl>
    <h3>How stable is an estimate?</h3>
    <p>We call an estimate <span class="stab stable"><i>●</i>stable</span> when its 95% interval is at most 10 percentage points wide, <span class="stab less"><i>◐</i>less stable</span> when it is 10–20 points wide and <span class="stab unstable"><i>○</i>unstable</span> when it is wider than 20 points. Unstable estimates should not be used on their own, and differences between them should not be read as real. A direct estimate of exactly 0% or 100% has no interval: it means no case (or only cases) were found among the few people interviewed, not that the true value is 0% or 100%.</p>
    <h3>Things to keep in mind</h3>
    <ul>
      <li>Women may under-report FGM, especially after it becomes a crime; in several countries the same birth cohorts report less FGM in later surveys. Recent figures may therefore be too low. See each country report for its data-quality checks.</li>
      <li>DHS and MICS ask about FGM in slightly different ways (for example, DHS allows the answer “during infancy” instead of an age). These differences can shift estimates between survey programmes.</li>
      <li>Risk compares countries at their own peak ages, so a country where FGM happens at 10–14 is compared with one where it happens in infancy on the level of risk at the ages that matter in each.</li>
      <li>Uganda: prevalence (women) and 2011 attitudes only; FGM is too rare for risk or district estimates. Cameroon: one survey (DHS 2004). Yemen: DHS 2013 only for FGM status. Somalia: MICS 2006 and 2011 (Northeast Zone and Somaliland in 2011).</li>
    </ul>
    <h3>Sources</h3>
    <p>Demographic and Health Surveys (DHS Program, ICF), Multiple Indicator Cluster Surveys (MICS, UNICEF) and national statistics offices, analysed by UNFPA. Method: Weny K, Silva R, Snow R, Legesse B, Diop N (2020). Towards the elimination of FGM by 2030: A statistical assessment. PLoS ONE 15(10): e0238782. Boundaries: The DHS Program spatial data repository and geoBoundaries (admin 2); boundaries do not imply official endorsement or acceptance by the United Nations.</p>
    <h3>The database</h3>
    <p>All numbers come from the FGM database (folder <code>FGM_database</code>): one CSV per table and country, a combined SQLite file, and the boundaries. Tables: direct estimates and small-area estimates (national, admin 1, admin 2), national trends by survey round, risk by birth cohort, cumulative risk by age, and admin-1 risk by birth cohort. Database built ${esc(D.built)}.</p>`;

  // ------------------------------------------------------------ render
  function render() {
    renderControls();
    $("loading").style.display = "none";
    if (S.sec === "profile") renderProfile();
    if (S.sec === "compare") renderCompare();
    if (S.sec === "sub") renderSub();
    if (S.sec === "data") renderData();
  }
  X.initTheme($("themeBtn"), () => { if ($("loading").style.display === "none") render(); });
  render();
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(render, 150); });
})();
