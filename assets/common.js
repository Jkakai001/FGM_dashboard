/* FGM Data Explorer — shared helpers for the map and charts pages. Data: window.FGM (data/fgm_data.js). */
(function () {
  const D = window.FGM;
  const F = {};
  D.fields.forEach((f, i) => (F[f] = i));

  const MEASURES = {
    prev_women: { topic: "prevalence", pop: "Women 15–49", short: "Women 15–49", rep: "self-reported", order: 1 },
    prev_girls: { topic: "prevalence", pop: "Girls 0–14", short: "Girls 0–14", rep: "reported by their mothers (proxy)", order: 2 },
    risk_women: { topic: "risk", pop: "Women 15–49", short: "Women 15–49", rep: "self-reported", order: 3 },
    risk_girls: { topic: "risk", pop: "Girls 0–14", short: "Girls 0–14", rep: "reported by their mothers (proxy)", order: 4 },
    support_women: { topic: "attitudes", pop: "Women 15–49", short: "Women 15–49", rep: "self-reported", order: 5 },
    support_men: { topic: "attitudes", pop: "Men 15–49", short: "Men 15–49", rep: "self-reported", order: 6 },
  };
  const TOPICS = {
    prevalence: { name: "Prevalence", sub: "Share who have undergone FGM", measures: ["prev_women", "prev_girls"] },
    risk: { name: "Risk", sub: "Chance of FGM at the peak ages", measures: ["risk_women", "risk_girls"] },
    attitudes: { name: "Attitudes", sub: "Support for continuing FGM", measures: ["support_women", "support_men"] },
  };
  const cty = {};
  D.countries.forEach((c) => (cty[c.iso3] = c));

  function bandText(band) {
    if (!band) return "";
    const [a, b] = String(band).split("-");
    return `${a}–${b}`;
  }
  function measureTitle(m, iso) {
    const M = MEASURES[m];
    if (M.topic === "prevalence") return `Prevalence of FGM, ${M.pop.toLowerCase()}`;
    if (M.topic === "attitudes") return `Support for continuation of FGM, ${M.pop.toLowerCase()}`;
    const band = iso && cty[iso] ? cty[iso].risk_age_band : null;
    return `Risk of FGM at ages ${band ? bandText(band) : "in the peak age band"}, ${M.pop.toLowerCase()}`;
  }
  function measureDef(m, iso) {
    const M = MEASURES[m];
    if (M.topic === "prevalence")
      return `Share of ${M.pop.toLowerCase()} who have undergone FGM (${M.rep}).`;
    if (M.topic === "attitudes")
      return `Share of ${M.pop.toLowerCase()} who have heard of FGM and say the practice should continue.`;
    const band = iso && cty[iso] ? bandText(cty[iso].risk_age_band) : "the peak age band";
    return `Chance that a girl undergoes FGM between ages ${band} (completed years), among girls who had not undergone it before that age. Ages ${band} are the ages at which most FGM happens in this country. ${M.pop} histories, ${M.rep}.`;
  }

  // rows: estimates as objects (lazy)
  let rowsCache = null;
  function rows() {
    if (rowsCache) return rowsCache;
    rowsCache = D.est.map((r) => ({
      iso: r[F.iso], lvl: r[F.lvl], id: r[F.id], name: r[F.name], parent: r[F.parent], measure: r[F.measure],
      analysis: r[F.analysis] === 0 ? "pooled" : "latest", rounds: D.rounds[r[F.rounds]], d: r[F.d], dl: r[F.dl], du: r[F.du],
      n: r[F.n], cl: r[F.cl], s: r[F.s], sl: r[F.sl], su: r[F.su], ssp: r[F.ssp], imp: r[F.imp] === 1,
    }));
    return rowsCache;
  }
  function select(q) {
    return rows().filter((r) => (q.iso == null || r.iso === q.iso) && (q.lvl == null || r.lvl === q.lvl) &&
      (q.measure == null || r.measure === q.measure) && (q.analysis == null || r.analysis === q.analysis) &&
      (q.id == null || r.id === q.id));
  }

  const pct = (v, dp = 1) => (v == null || isNaN(v) ? "–" : (v * 100).toFixed(v * 100 < 1 && v > 0 ? 2 : dp) + "%");
  const pp = (v, dp = 1) => (v == null || isNaN(v) ? "–" : (v * 100).toFixed(dp));
  const ci = (lo, hi) => (lo == null || hi == null ? "" : `${pp(lo)}–${pp(hi)}`);
  function stability(lo, hi) {
    if (lo == null || hi == null) return { key: "none", label: "No estimate", icon: "·" };
    const w = (hi - lo) * 100;
    if (w <= 1e-9) return { key: "none", label: "No interval (0% or 100% in the sample)", icon: "○" };
    if (w <= 10) return { key: "stable", label: "Stable (interval ≤ 10 points wide)", icon: "●" };
    if (w <= 20) return { key: "less", label: "Less stable (10–20 points)", icon: "◐" };
    return { key: "unstable", label: "Unstable (over 20 points) — do not use alone", icon: "○" };
  }
  function stabHTML(lo, hi) {
    const s = stability(lo, hi);
    return `<span class="stab ${s.key}"><i>${s.icon}</i>${s.label}</span>`;
  }

  // colour classes
  const BREAKS = [0, 0.02, 0.05, 0.1, 0.25, 0.5, 0.75, 1.0001];
  const QVARS = ["--q1", "--q2", "--q3", "--q4", "--q5", "--q6", "--q7"];
  const DBREAKS = [-Infinity, -0.05, -0.02, 0.02, 0.05, Infinity];
  const DVARS = ["--dneg2", "--dneg1", "--dmid", "--dpos1", "--dpos2"];
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  function seqColor(v) {
    if (v == null || isNaN(v)) return null;
    for (let i = 0; i < QVARS.length; i++) if (v < BREAKS[i + 1]) return css(QVARS[i]);
    return css(QVARS[QVARS.length - 1]);
  }
  function divColor(v) {
    if (v == null || isNaN(v)) return null;
    for (let i = 0; i < DVARS.length; i++) if (v < DBREAKS[i + 1]) return css(DVARS[i]);
    return css(DVARS[DVARS.length - 1]);
  }
  function seqLegendHTML() {
    const labs = ["0", "2", "5", "10", "25", "50", "75", "100%"];
    return `<div class="ramp">${QVARS.map((v) => `<span style="background:var(${v})"></span>`).join("")}</div>
      <div class="rampl">${labs.map((l) => `<span>${l}</span>`).join("")}</div>`;
  }
  function divLegendHTML() {
    const labs = ["", "−5", "−2", "+2", "+5", ""];
    return `<div class="ramp">${DVARS.map((v) => `<span style="background:var(${v})"></span>`).join("")}</div>
      <div class="rampl">${labs.map((l) => `<span>${l}</span>`).join("")}</div>
      <div class="muted">Points: small-area estimate minus direct estimate. Blue: model lower; red: model higher.</div>`;
  }

  // theme
  function initTheme(btn, onChange) {
    const modes = ["auto", "light", "dark"];
    let m = localStorage.getItem("fgm-theme") || "auto";
    const apply = () => {
      if (m === "auto") document.documentElement.removeAttribute("data-theme");
      else document.documentElement.setAttribute("data-theme", m);
      btn.textContent = "Theme: " + m;
      onChange && onChange();
    };
    btn.addEventListener("click", () => { m = modes[(modes.indexOf(m) + 1) % 3]; localStorage.setItem("fgm-theme", m); apply(); });
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => onChange && onChange());
    apply();
  }

  // URL hash state
  function readHash() {
    const o = {};
    location.hash.replace(/^#/, "").split("&").forEach((kv) => { if (!kv) return; const [k, v] = kv.split("="); o[decodeURIComponent(k)] = decodeURIComponent(v || ""); });
    return o;
  }
  function writeHash(o) {
    const s = Object.entries(o).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
    history.replaceState(null, "", "#" + s);
  }

  // tooltip
  function tipper(el) {
    return {
      show(html, ev) {
        el.innerHTML = html; el.style.display = "block";
        const w = el.offsetWidth, h = el.offsetHeight;
        let x = ev.clientX + 14, y = ev.clientY + 14;
        if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
        if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
        el.style.left = x + "px"; el.style.top = y + "px";
      },
      hide() { el.style.display = "none"; },
    };
  }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function options(sel, list, value) {
    sel.innerHTML = list.map((o) => `<option value="${esc(o.v)}"${o.v === value ? " selected" : ""}${o.dis ? " disabled" : ""}>${esc(o.t)}</option>`).join("");
    if (value != null && list.some((o) => o.v === value && !o.dis)) sel.value = value;
  }
  function countryHas(iso, measure) { return cty[iso] && String(cty[iso].measures).split(",").includes(measure); }
  function levelLabel(iso, lvl) { return lvl === 0 ? "National" : lvl === 1 ? cty[iso].admin1_label : cty[iso].admin2_label || "Admin 2"; }
  function levelPlural(iso, lvl) {
    const l = levelLabel(iso, lvl);
    if (/y$/.test(l) && !/ey$/.test(l)) return l.slice(0, -1) + "ies";
    if (/\)$/.test(l)) return l.replace(/^District/, "Districts");
    return l + (/s$/.test(l) ? "" : "s");
  }
  // lower-case a plural admin label for running text, keeping acronyms such as "LGAs"
  function lowerPlural(iso, lvl) { const p = levelPlural(iso, lvl); return /^[A-Z]{2,}/.test(p) ? p : p.toLowerCase(); }
  function analysisText(a, iso) {
    if (a === "pooled") return "All survey rounds pooled";
    const c = cty[iso];
    return "Latest round" + (c && c.latest_round ? ` (${c.latest_round})` : "");
  }

  window.FGMX = { D, MEASURES, TOPICS, cty, rows, select, pct, pp, ci, stability, stabHTML, seqColor, divColor, seqLegendHTML,
    divLegendHTML, measureTitle, measureDef, bandText, initTheme, readHash, writeHash, tipper, esc, options, countryHas,
    levelLabel, levelPlural, lowerPlural, analysisText, css };
})();
