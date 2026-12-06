# Validation

Validated on 2026-12-05 with Node v26.5.0 and Chromium via Playwright.

## Standalone Checks

`npm run check` and `npm test` passed (15 tests, 0 failed, 0 skipped), covering:

- Manifest, setting defaults, declared asset paths, screenshot dimensions (`1280x760`), and JavaScript syntax (`scripts/check.cjs`).
- Escaped `<script type="application/json" id="dg-reading-progress-config">` template output and malformed-JSON fallback (`tests/progress.test.cjs`).
- Progress clamping, short-note hiding, canvas exclusion, `requestAnimationFrame` scroll batching, cached word-count traversal counts across scroll/resize/fold events, `MutationObserver` invalidation (ignoring excluded UI and comment nodes), empty/null/boolean config fallbacks, `dg-note-locked` suppression and unlock restoration, `pagehide` save flushing, undefined `matchMedia` guards, and `window.DGReadingProgress.destroy()` teardown (`tests/progress.test.cjs`).
- Chromium browser checks for reading-time rendering, dynamic text updates, duplicate-script idempotence (`.dg-reading-progress` and `.dg-reading-meta` count === 1), touch-target sizing (`>= 36px`), typography inheritance, keyboard focus transfer on Resume activation, long-section offset restoration, hidden-target fraction fallback, `showReadingTime: false` alignment, `@media print` suppression and save skipping, `dg-note-locked` hiding, `SecurityError`-throwing `localStorage` resilience, and zero horizontal overflow across Dark and Light themes at 1600 px, 1100 px, 390 px, and 320 px widths (`tests/browser.test.cjs`).

## Upstream Digital Garden Integration

Previously validated against Digital Garden commit `80a33ffa6cb198ecf733e5944b4a60510970e3b0` (`tests/upstream-smoke.cjs`):

- **v1.0.1 focused matrix (7-plugin ecosystem):** Built with `resizable-panes`, `toc-settings`, `reading-progress`, `theme-toggle`, `clean-print`, `heading-folding`, and `note-lock`, exercising Reading Progress alone, with Heading Folding, with Resizable Panes, and with all seven plugins enabled (including `/locked-demonstration/` unlock behavior).
- **v1.0.0 subset matrix (6 reading/layout plugins):** Tested all 63 nonempty subsets of the six reading/layout plugins (`resizable-panes`, `toc-settings`, `reading-progress`, `theme-toggle`, `clean-print`, `heading-folding`) at 1800 px, 1100 px, and 390 px widths with zero console or page errors. The full 127-subset matrix including `note-lock` was not re-run.

## Screenshot

`screenshot.png` is captured from a synthetic Digital Garden demonstration note rendered with the plugin's actual `styles/reading-progress.css` and `assets/reading-progress.js` (`1280x760`).

## Known Limits

- Automated standalone browser verification ran on headless Chromium; Firefox, WebKit, physical touch hardware, and live external Digital Garden builds were not re-run in this pass.
- Theme colors inherit `--interactive-accent`, `--text-accent`, `--color-accent`, `--background-modifier-border`, and `--text-muted` from the active Digital Garden theme; third-party theme contrast is not computed automatically.
- Disabling or removing the plugin in Digital Garden requires rebuilding and reloading the site; `window.DGReadingProgress.destroy()` is provided for clean teardown in dynamic or soft-navigation contexts.
