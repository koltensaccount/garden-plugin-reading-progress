# Reading Progress & Resume

A theme-aware reading progress bar with reading-time estimates and optional per-note resume prompts.

![Reading Progress & Resume in a Digital Garden](screenshot.png)

## Features

- **Smooth scroll progress bar:** Fixed top or bottom bar updated in animation frames (`requestAnimationFrame`), automatically recalculating when sections fold, reading widths change, fonts load, or images resize.
- **Cached reading-time estimate:** Displays `X min read` in the note header without recounting words on every scroll event.
- **Optional Resume reading button:** Disabled by default. When enabled, remembers your reading position locally per page and offers a one-click button (unfolding collapsed sections if needed) instead of unexpectedly jumping on page load.
- **Zero-clutter defaults:** Hidden on short notes that fit within one viewport, excluded on canvas pages, suppressed while a note is locked, and hidden automatically when printing.

## Prerequisites and Installation

Requires a Digital Garden site built from a template that includes the **Digital Garden Plugins** loader (`Settings > Digital Garden > Plugins` in Obsidian, or `src/helpers/pluginLoader.js` in the site repository).

1. In Obsidian, open **Settings > Digital Garden > Plugins > Manage plugins > Browse & install** (or use **Install from GitHub** with `koltensaccount/garden-plugin-reading-progress`).
2. Enable **Reading Progress & Resume**, adjust any settings below, save, and rebuild/redeploy your Digital Garden site.

Manual/CLI install (copies runtime files into `src/plugins/reading-progress/` with no extra runtime dependencies added to your garden):

```sh
npm run install:garden -- /path/to/your-garden
```

## Settings

| Key | Setting | Default | Notes |
| --- | --- | --- | --- |
| `height` | Bar height (1-12 px) | `3` | Clamped to `1`-`12` px |
| `bottom` | Place at bottom of screen | `false` | Anchors bar to bottom instead of top |
| `showTrack` | Show subtle background track | `true` | Uses `--background-modifier-border` |
| `hideOnShortNotes` | Hide on notes shorter than one screen | `true` | Shown again if content expands dynamically |
| `showReadingTime` | Show estimated reading time | `true` | Requires a `<header>` inside the note; minimum `1 min read` |
| `resumeReading` | Offer to resume reading | `false` | Prompts when saved scroll is between 3% and 97% (requires `<header>`) |
| `wordsPerMinute` | Reading speed (120-400 words/min) | `220` | Clamped to `120`-`400` wpm |

## Compatibility and Privacy

- **Works standalone or alongside other Digital Garden plugins:** Recalculates progress automatically when sections fold (`dg:fold-change`), reading width changes (`dg:layout-change`), theme styles update (`dg:appearance-change`), or locked notes unlock (`dg:note-unlocked`).
- **Local-only resume storage:** When **Offer to resume reading** is enabled, your last position is saved in your own browser's `localStorage` under each page's path and flushed on `pagehide` / `visibilitychange`. Nothing is sent to a server, and private-browsing or disabled-storage errors are ignored safely.
- **Accessible and print-safe:** Uses a native `progressbar` landmark, a keyboard-focusable `<button>` with `>= 36px` desktop and `>= 44px` coarse-pointer touch targets, moves focus to the resumed section instead of dropping it to the top of the page, respects `prefers-reduced-motion`, and hides both the progress bar and reading-time banner when printing.

## Frequently Asked Questions

- **Does this slow down scrolling?** No. Scroll and resize updates are throttled to animation frames (`requestAnimationFrame`), and word counts are cached so scrolling does not re-scan the page.
- **Why does Reading Time count sections that are folded?** Estimates cover the full note text so readers know the total length before expanding sections, while excluding UI controls, scripts, styles, templates, hidden elements, and print headings.
- **Why did "Resume reading" not appear after I scrolled?** It is off by default (`resumeReading: false`). Once enabled, it appears when a note has a `<header>` and your saved position is between 3% and 97% of the page.
- **Does it work on Canvas pages or locked notes?** Progress bars are skipped on canvas pages (`.canvas-page`). On locked notes (`.dg-note-locked`), the bar and reading metadata stay hidden and positions are never saved or restored while locked.

## Development

Requires Node 22+ and Chrome, Edge, or Playwright Chromium (`CHROME_PATH` overrides automatic browser discovery):

```sh
npm ci
npm run check
npm test
```

To copy runtime files into a local Digital Garden checkout while keeping existing plugin settings:

```sh
npm run install:garden -- /path/to/your-garden
```

## License

MIT, copyright 2026 koltensaccount.
