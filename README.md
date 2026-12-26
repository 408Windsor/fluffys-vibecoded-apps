# Fluffy's Vibecoded Apps

A pure static HTML/CSS/JS hub designed for **GitHub Pages** with JSON-driven configuration so you can add apps, sidebar links, downloads, and changelog entries without editing any code.

## File Structure

```text
.
├── .nojekyll                   # Serves files directly on GitHub Pages
├── index.html                  # Main page, sidebar drawer, and modals
├── styles.css                  # Dark & light theme styles
├── app.js                      # JSON loader, search/filter, drawer, modals
├── apps.json                   # App catalog cards
├── menu.json                   # Sidebar menu items
├── downloads.json              # Downloads modal entries
├── changelog.json              # Changelog modal entries
├── engine-cid-calculator-v3/
│   └── engine-cid-calculator.ico
└── parametric-part-studio/
    └── parametric-part-studio.ico
```

## Updating Content

### Add an app (`apps.json`)
```json
{
  "id": "my-new-app",
  "title": "My New App",
  "description": "Short description shown on the card.",
  "href": "./my-new-app/",
  "sourceUrl": "https://github.com/fluffy/my-new-app",
  "icon": "./my-new-app/icon.png",
  "category": "Calculators",
  "tags": ["Tag1", "Tag2"],
  "featured": false,
  "status": "active",
  "version": "v1.0.0"
}
```
- `icon` supports relative image paths (`.ico`, `.png`, `.svg`, `.webp`, `.jpg`) as well as built-in icon keys (`engine`, `parametric`, `dyno`, `gear`, `converter`, `mesh`, `cam`, `wrench`, `cube`, `flask`, `grid`).
- Category filter pills are generated automatically from the categories present in `apps.json`.
- Setting `"status": "inactive"`, `"hidden"`, or `"archived"` hides a card (and its unused category filter) without deleting its entry.

### Add a sidebar item (`menu.json`)
- Built-in modal actions: `"action": "downloads"` or `"action": "changelog"`.
- Custom links: provide `"href"` (optional `"external": true` opens in a new tab).
- Setting `"status": "inactive"`, `"hidden"`, or `"archived"` hides a menu item without deleting its entry (`"active"` or omitted shows it).
- Supported icon keys include `download`, `history`, `home`, `link`, `external-link`, `github`, `info`, `code`, `book`, `file`, `wrench`, `cube`, `gear`, `flask`, `star`, and `grid`.

### Add a download (`downloads.json`)
```json
{
  "id": "my-app-v1",
  "title": "My App V1",
  "version": "v1.0.0",
  "description": "Short description of the downloadable file.",
  "size": "1.2 MB",
  "icon": "./my-app/icon.ico",
  "href": "./downloads/my-app-v1.zip",
  "filename": "my-app-v1.zip"
}
```

### Add a changelog entry (`changelog.json`)
```json
{
  "id": "2026-12-20",
  "date": "2026-12-20",
  "title": "Release Title",
  "changes": [
    "First change bullet.",
    "Second change bullet."
  ]
}
```

## Notes
- All paths use relative `./` URLs so the site works on both user sites (`https://<user>.github.io/`) and project sites (`https://<user>.github.io/<repo>/`).
- The placeholder URL `./downloads/engine-cid-calculator-v1.zip` in `downloads.json` and the `href` folders (`./engine-cid-calculator-v3/`, `./parametric-part-studio/`) are ready for you to drop in your actual app files and zip packages.
- Because the page loads `.json` files with `fetch()`, preview it through a local HTTP server (for example `npx serve`, VS Code Live Server, or `python -m http.server`) rather than double-clicking `index.html` over `file://`.
