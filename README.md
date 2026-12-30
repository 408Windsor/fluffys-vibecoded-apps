# Fluffy's Vibecoded Apps

A zero-build, pure static **HTML / CSS / JS** suite of automotive, engineering, fabrication, and CAD web apps designed for **GitHub Pages**. Content, cards, sidebar navigation, downloads, and changelog entries are all JSON-driven, with a shared light/dark theme (`localStorage["fva-theme"]`) and slide-out sidebar menu (`shared-menu.css` / `shared-menu.js`).

**Live site:** https://408windsor.github.io/fluffys-vibecoded-apps/

---

## Apps

| App | Version | Category | Description |
| --- | :---: | --- | --- |
| [**Engine CID Calculator V3**](./engine-cid-calculator-v3/) | `v3.2.0` | Engineering | Multi-brand engine displacement & stroker calculator with modular `brands/` catalogs, `All Brands` filtering, factory specs, crank/bore/deck swaps, quick-build recipes, rod/piston kinematics, power & fuel knock estimator, and side-by-side build comparison. |
| [**Parametric Part Studio**](./parametric-part-studio/) | `v1.0.2` | 3D & Parts | Parametric CAD generator for 3D-printable fittings, adapters, and modular parts with live 3D inspection, cross-sectioning, and offline export (via local Online3DViewer export engine). |
| [**Driveshaft Angle Calculator**](./driveshaft-angle-calculator-v0/) | `v0.6.5` | Engineering | Interactive driveline angle CAD analyzer covering 1-piece, hybrid CV, and 2-piece setups, dynamic squat/axle wrap simulation, Spicer RPM limits, critical speed whip, saved build slots, and suspension-specific fix advice. |
| [**Interactive Inch Ruler**](./interactive-inch-ruler-v1/) | `v1.0.1` | Engineering | Full-viewport fractional inch ruler with color-coded ticks (`whole` to `64ths`), tick-label crowding protection, smart fraction/metric search, `?q=` deep-link support, live mm/cm/m conversions, and 1–5 in scale. |
| [**Unit Converter**](./unit-converter-v1/) | `v1.0.0` | Engineering | Precision converter covering 13 measurement categories with bidirectional live conversion, fractional **inch** (`1 1/4`) and **feet + inches** (`5' 6 1/2"`) shorthand, live thousands commas, organized Length quick equivalents, mini SVG ruler with companion link to Interactive Inch Ruler, and confirmation-guarded local history. |

### Legacy Apps
Older archived versions stay accessible from the collapsible **Legacy Apps** section in the sidebar with isolated `localStorage` keys and compact amber legacy banners:
- `engine-cid-calculator-v0/` (`v0.2.0`)
- `engine-cid-calculator-v1/` (`v1.3.4`)
- `engine-cid-calculator-v2/` (`v2.5.0`)

---

## File Structure

```text
.
├── .nojekyll                       # Disables Jekyll processing on GitHub Pages
├── LICENSE
├── README.md
├── index.html                      # Hub page, app grid, sidebar drawer, and modals
├── styles.css                      # Hub dark & light theme styles
├── app.js                          # JSON loader, search/filter, drawer, modals
├── shared-menu.css                 # Shared sidebar drawer, header buttons, and modals
├── shared-menu.js                  # Shared sidebar renderer, theme toggle & version sync
├── apps.json                       # Single master source of app metadata & versions
├── menu.json                       # Sidebar menu structure & links
├── downloads.json                  # Downloads modal entries
├── changelog.json                  # Date-grouped changelog entries
├── icons/                          # Hub multi-size favicons & app icons
├── engine-cid-calculator-v3/
│   ├── brands/                     # Per-brand modular engine catalogs (ford, chevrolet, mopar, ...)
│   ├── data.js                     # Shared brand catalog registry & normalizer
│   ├── calculations.js             # Geometry, kinematics, knock & power calculations
│   ├── presets.json                # Quick-build recipes keyed by engine ID
│   ├── preview-devices.json        # Optional device preview overlay (enabled: false in prod)
│   └── icons/
├── engine-cid-calculator-v0/       # Legacy V0 (isolated localStorage)
├── engine-cid-calculator-v1/       # Legacy V1 (isolated localStorage)
├── engine-cid-calculator-v2/       # Legacy V2 (isolated localStorage)
├── parametric-part-studio/         # 3D CAD studio + local vendor/three & vendor/o3dv
├── driveshaft-angle-calculator-v0/ # Driveline angle analyzer
├── interactive-inch-ruler-v1/      # Fractional inch ruler (?q= deep-link supported)
└── unit-converter-v1/              # 13-category unit converter
```

---

## Updating Content

### Add or update an app (`apps.json`)
`apps.json` is the **single master version source** for homepage cards, sidebar `Apps` / `Legacy Apps` pills, and in-app `[data-fva-version="<app-id>"]` badges (synced automatically by `shared-menu.js`).

```json
{
  "id": "my-new-app",
  "title": "My New App",
  "description": "Short description shown on the card.",
  "href": "./my-new-app/",
  "sourceUrl": "https://408windsor.github.io/fluffys-vibecoded-apps/my-new-app",
  "icon": "./my-new-app/icons/my-new-app-48x48.ico",
  "icons": {
    "16": "./my-new-app/icons/my-new-app-16x16.png",
    "32": "./my-new-app/icons/my-new-app-32x32.png",
    "48": "./my-new-app/icons/my-new-app-48x48.ico",
    "180": "./my-new-app/icons/my-new-app-180x180.png",
    "192": "./my-new-app/icons/my-new-app-192x192.png",
    "512": "./my-new-app/icons/my-new-app-512x512.png"
  },
  "category": "Engineering",
  "tags": ["Tag1", "Tag2"],
  "featured": true,
  "status": "active",
  "version": "v1.0.0"
}
```
- `icon` supports relative image paths (`.ico`, `.png`, `.svg`, `.webp`, `.jpg`) as well as built-in icon keys (`engine`, `parametric`, `dyno`, `gear`, `converter`, `mesh`, `cam`, `wrench`, `cube`, `flask`, `grid`).
- Category filter pills are generated automatically from `apps.json`.
- Setting `"status": "inactive"`, `"hidden"`, or `"archived"` hides a card (and any unused category filter) without deleting its entry.

### Add a sidebar item (`menu.json`)
- Built-in modal actions: `"action": "downloads"` or `"action": "changelog"`.
- App entries inherit their semantic version pill from `apps.json` (omit `"version"` in `menu.json`).
- Custom links: provide `"href"` (optional `"external": true` opens in a new tab).
- Setting `"status": "inactive"`, `"hidden"`, or `"archived"` hides an item without deleting it.

### Add a changelog entry (`changelog.json`)
Entries are grouped by date, with separate `sections` per app or hub area:

```json
{
  "id": "2026-12-29",
  "date": "2026-12-29",
  "sections": [
    {
      "title": "Unit Converter",
      "items": [
        "Added fractional inch and feet+inches shorthand input."
      ]
    }
  ]
}
```

### Add a download (`downloads.json`)
```json
{
  "id": "my-app-v1",
  "title": "My App V1",
  "version": "v1.0.0",
  "description": "Short description of the downloadable file.",
  "size": "1.2 MB",
  "icon": "./my-app/icons/my-app-48x48.ico",
  "href": "./downloads/my-app-v1.zip",
  "filename": "my-app-v1.zip"
}
```

### Add a new brand to Engine CID Calculator V3
1. Create `engine-cid-calculator-v3/brands/<brand>.js` pushing `{ brand, families, familyIntroYear, engines }` onto `window.ECID_BRAND_MODULES`.
2. Add `<script src="./brands/<brand>.js"></script>` in `engine-cid-calculator-v3/index.html` before `./data.js`.
3. Add matching quick-build recipes for each engine ID in `engine-cid-calculator-v3/presets.json`.
4. Bump `engine-cid-calculator-v3`'s version in `apps.json` and log the release in `changelog.json`.

---

## Notes
- All links use relative `./` / `../` paths so the suite works cleanly on both user sites (`https://<user>.github.io/`) and project sites (`https://<user>.github.io/<repo>/`).
- Keep `preview-devices.json` set to `"enabled": false` when publishing.
- Because the apps load `.json` files via `fetch()` (and ES modules in Parametric Part Studio), preview locally over HTTP (e.g., PowerShell HTTP server, `npx serve`, VS Code Live Server, or `python -m http.server`) rather than `file://`.
- Keep all CSS/JS zero-build and mobile-friendly (`font-size: 16px` on inputs/selects under `@media (max-width: 768px), (pointer: coarse)` to avoid iOS Safari auto-zoom).
