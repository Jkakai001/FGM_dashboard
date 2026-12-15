# FGM Data Explorer (dashboard)

To start, open `index.html` (the map) or `charts.html` (charts and tables) in a web browser. No server or installation is needed.

- **Map (`index.html`)** shows admin-1 and admin-2 maps of FGM prevalence, risk and attitudes for every country. You can switch between the direct survey estimate (95% CI), the small-area estimate (95% CrI), and the difference between them. You can also choose pooled or latest survey rounds. Click an area for its full profile, or search any country or area by name. Unstable estimates are hatched. The map library and background map load from the internet.
- **Charts and tables (`charts.html`)** works offline and has four sections:
  - country profile: latest national figures, trends by survey round, risk by birth cohort, and cumulative risk by age;
  - compare countries;
  - subnational: direct vs SAE for every area, and risk by area and birth cohort;
  - data and notes: sortable tables, CSV downloads, methods and sources.
- The selection is kept in the page address, so a link opens the same view, and the two pages pass the selection to each other.
- The design follows the UNFPA Hazard Exposure Explorer: the same layout, colour tokens, light and dark themes, cards, tiles and tooltips.

All numbers come from `../FGM_database`. After the database changes, run `bash FGM_database/_build/build_all.sh` (or only `python FGM_dashboard/_build/make_data.py "<Final FGM Results folder>"`). This regenerates `data/`.

Files:
- `assets/style.css`, `assets/common.js`: the shared design tokens and helpers.
- `assets/charts.js`: the charts page.
- `data/fgm_data.js`: the estimates.
- `data/geo_admin1.js` and `data/geo_<ISO3>_admin2.js`: the boundaries. Admin-2 boundaries load only when needed.
