"""Turn the FGM database into the dashboard's data files (plain JS, so the pages work when opened from disk).

Reads FGM_database/combined/*.csv and FGM_database/geometry/*.geojson.
Writes FGM_dashboard/data/fgm_data.js       window.FGM = {countries, fields, est, trends, cohort, cum, adm1c}
       FGM_dashboard/data/geo_admin1.js      window.FGM_GEO.admin1 = {ISO: FeatureCollection}
       FGM_dashboard/data/geo_<ISO>_admin2.js window.FGM_GEO["<ISO>_admin2"] = FeatureCollection
Usage: python make_data.py <project root>
"""
import json, math, os, sys
import pandas as pd

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.getcwd()
DB = os.path.join(ROOT, "FGM_database")
OUT = os.path.join(ROOT, "FGM_dashboard", "data")
os.makedirs(OUT, exist_ok=True)


def r4(x):
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else round(float(x), 4)


def rd(t):
    return pd.read_csv(os.path.join(DB, "combined", f"{t}.csv"))


countries = rd("countries")
direct, sae = rd("direct_estimates"), rd("sae_estimates")
key = ["iso3", "level", "area_id", "measure", "analysis"]
m = direct.merge(sae[key + ["sae", "sae_lower_95cri", "sae_upper_95cri", "sae_spatial_only", "composition_score_from_neighbours"]],
                 on=key, how="left")
LV = {"national": 0, "admin1": 1, "admin2": 2}
rounds = sorted(m.rounds.fillna("").unique())
ridx = {r: i for i, r in enumerate(rounds)}
fields = ["iso", "lvl", "id", "name", "parent", "measure", "analysis", "rounds", "d", "dl", "du", "n", "cl", "s", "sl", "su", "ssp", "imp"]
est = []
for r in m.itertuples(index=False):
    est.append([r.iso3, LV[r.level], r.area_id, r.area_name, None if pd.isna(r.parent_id) else r.parent_id, r.measure,
                0 if r.analysis == "pooled" else 1, ridx[r.rounds if isinstance(r.rounds, str) else ""],
                r4(r.estimate), r4(r.lower_95ci), r4(r.upper_95ci), None if pd.isna(r.n) else int(round(r.n)),
                None if pd.isna(r.clusters) else int(r.clusters), r4(r.sae), r4(r.sae_lower_95cri), r4(r.sae_upper_95cri),
                r4(r.sae_spatial_only), 1 if r.composition_score_from_neighbours is True else 0])

tr = rd("national_trends")
trends = [[r.iso3, r.measure, r.survey_id, r.survey_type, None if pd.isna(r.round_year) else int(r.round_year),
           0 if r.method.startswith("Design") else 1, r4(r.estimate), r4(r.lower_95ci), r4(r.upper_95ci)] for r in tr.itertuples()]
rc = rd("risk_by_cohort")
cohort = [[r.iso3, 0 if r.population.startswith("Women") else 1, r.birth_cohort, r.age_band, r4(r.risk), r4(r.lower_95ci),
           r4(r.upper_95ci), 1 if r.band_fully_observed else 0] for r in rc.itertuples()]
cu = rd("cumulative_risk_by_age")
cum = [[r.iso3, 0 if r.population.startswith("Women") else 1, r.birth_cohort, int(r.age), r4(r.cumulative_risk), r4(r.lower_95ci),
        r4(r.upper_95ci), 1 if r.beyond_followup is True else 0] for r in cu.itertuples()]
ac = rd("admin1_risk_by_cohort")
adm1c = [[r.iso3, 0 if r.population.startswith("Women") else 1, r.area_name, None if pd.isna(r.area_id) else r.area_id, r.birth_cohort,
          r.age_band, r4(r.direct), r4(r.direct_lower_95ci), r4(r.direct_upper_95ci), r4(r.smoothed), r4(r.smoothed_lower_95cri),
          r4(r.smoothed_upper_95cri), 1 if r.band_fully_observed else 0, int(r.n_records)] for r in ac.itertuples()]
def clean(x):
    if isinstance(x, list):
        return [clean(v) for v in x]
    if isinstance(x, float) and math.isnan(x):
        return None
    return x


p_abr = os.path.join(DB, "combined", "admin1_by_round.csv")
abr = []
if os.path.exists(p_abr):   # admin-1 direct estimates by survey round, for the trend animation
    ab = pd.read_csv(p_abr)
    ab = ab[ab.matches_admin1_map.astype(str).str.upper() == "TRUE"]
    abr = [[r.iso3, LV[r.level], r.area_id, r.measure, r.survey_id, r.survey_type, None if pd.isna(r.round_year) else int(r.round_year),
            r4(r.estimate), r4(r.lower_95ci), r4(r.upper_95ci), None if pd.isna(r.n) else int(r.n), None if pd.isna(r.clusters) else int(r.clusters)]
           for r in ab.itertuples()]
p_abp = os.path.join(DB, "combined", "ken_province_by_round.csv")
abp = []
if os.path.exists(p_abp):   # Kenya's former provinces, every DHS round (1998-2022): counties exist only from 2014
    ap = pd.read_csv(p_abp)
    abp = [[r.iso3, r.area_id, r.area_name, r.measure, r.survey_id, r.survey_type, None if pd.isna(r.round_year) else int(r.round_year),
            r4(r.estimate), r4(r.lower_95ci), r4(r.upper_95ci), None if pd.isna(r.n) else int(r.n), None if pd.isna(r.clusters) else int(r.clusters)]
           for r in ap.itertuples()]
p_arr = os.path.join(DB, "combined", "arr_trends.csv")
arrf = ["iso", "lvl", "id", "name", "m", "rounds", "surveys", "types", "first", "first_year", "first_pct", "first_lo", "first_hi",
        "latest", "latest_year", "latest_pct", "latest_lo", "latest_hi", "years", "change_pp",
        "arr_all", "arr_all_lo", "arr_all_hi", "cls_all", "cls_all_clear", "arr_fl", "arr_fl_lo", "arr_fl_hi", "cls_fl", "cls_fl_clear",
        "unstable", "low", "pop"]
arr = []
if os.path.exists(p_arr):   # annual rate of reduction (ARR) and its class, national and admin 1 (FGM_database/_build/arr_trends.py)
    at = pd.read_csv(p_arr)
    num = lambda v, k=2: None if pd.isna(v) else round(float(v), k)
    txt = lambda v: None if pd.isna(v) else str(v)
    yes = lambda v: 1 if str(v).upper() == "TRUE" else 0
    arr = [[r.iso3, 0 if r.level == "national" else 1, r.area_id, r.area_name, r.measure, None if pd.isna(r.rounds_used) else int(r.rounds_used),
            txt(r.surveys_used), txt(r.survey_types), txt(r.first_survey), num(r.first_year, 0), num(r.first_pct), num(r.first_lower), num(r.first_upper),
            txt(r.latest_survey), num(r.latest_year, 0), num(r.latest_pct), num(r.latest_lower), num(r.latest_upper), num(r.years, 1), num(r.change_pp),
            num(r.arr_all_rounds), num(r.arr_all_rounds_lower), num(r.arr_all_rounds_upper), txt(r.class_all_rounds), txt(r.class_all_rounds_clear),
            num(r.arr_first_latest), num(r.arr_first_latest_lower), num(r.arr_first_latest_upper), txt(r.class_first_latest), txt(r.class_first_latest_clear),
            yes(r.any_unstable_round), yes(r.low_level_all_rounds), num(r.pop_share_latest_pct, 3)] for r in at.itertuples()]
est, trends, cohort, cum, adm1c, abr, abp, arr = (clean(v) for v in (est, trends, cohort, cum, adm1c, abr, abp, arr))
cty = json.loads(countries.to_json(orient="records"))
data = dict(built=pd.Timestamp.now().strftime("%Y-%m-%d"), countries=cty, fields=fields, rounds=rounds, est=est,
            trends=trends, cohort=cohort, cum=cum, adm1c=adm1c, abr=abr, abp=abp, arrf=arrf, arr=arr)
with open(os.path.join(OUT, "fgm_data.js"), "w") as f:
    f.write("window.FGM=" + json.dumps(data, separators=(",", ":"), allow_nan=False) + ";\n")

def to_multipolygon(gm):
    """GeometryCollection / Polygon -> MultiPolygon (keep polygons only; drop stray lines from make_valid)."""
    if gm is None:
        return None
    t = gm["type"]
    if t == "MultiPolygon":
        return gm
    if t == "Polygon":
        return {"type": "MultiPolygon", "coordinates": [gm["coordinates"]]}
    if t == "GeometryCollection":
        polys = []
        for g in gm["geometries"]:
            m = to_multipolygon(g) if g["type"] in ("Polygon", "MultiPolygon", "GeometryCollection") else None
            if m:
                polys.extend(m["coordinates"])
        return {"type": "MultiPolygon", "coordinates": polys} if polys else None
    return None


adm1 = {}
for iso in countries.iso3:
    g = json.load(open(os.path.join(DB, "geometry", f"{iso}_admin1.geojson")))
    for ft in g["features"]:
        ft["properties"] = {"id": ft["properties"]["area"], "name": ft["properties"]["area_name"]}
        ft["geometry"] = to_multipolygon(ft["geometry"])
    g.pop("name", None); g.pop("crs", None)
    adm1[iso] = g
    p2 = os.path.join(DB, "geometry", f"{iso}_admin2.geojson")
    if os.path.exists(p2):
        g2 = json.load(open(p2))
        for ft in g2["features"]:
            p = ft["properties"]
            ft["properties"] = {"id": p["area"], "name": p["area"], "parent": p.get("parent"), "modelled": bool(p.get("modelled", True))}
            ft["geometry"] = to_multipolygon(ft["geometry"])
        g2.pop("name", None); g2.pop("crs", None)
        with open(os.path.join(OUT, f"geo_{iso}_admin2.js"), "w") as f:
            f.write(f'(window.FGM_GEO=window.FGM_GEO||{{}})["{iso}_admin2"]=' + json.dumps(g2, separators=(",", ":")) + ";\n")
with open(os.path.join(OUT, "geo_admin1.js"), "w") as f:
    f.write("(window.FGM_GEO=window.FGM_GEO||{}).admin1=" + json.dumps(adm1, separators=(",", ":")) + ";\n")
for fn in sorted(os.listdir(OUT)):
    print(f"{fn:28s} {os.path.getsize(os.path.join(OUT, fn)) / 1e6:6.2f} MB")
print(len(est), "estimates;", len(trends), "trend points;", len(cohort), "cohort points;", len(adm1c), "admin-1 cohort points")
