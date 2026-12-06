const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { chromium } = require("playwright-core");

const root = path.resolve(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "garden-plugin.json")));

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const systemCandidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
  ];
  for (const candidate of systemCandidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  try {
    const pwDefault = chromium.executablePath();
    if (pwDefault && fs.existsSync(pwDefault)) return pwDefault;
  } catch (_) {}
  const cacheDirs = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(os.homedir(), "Library/Caches/ms-playwright"),
    path.join(os.homedir(), ".cache/ms-playwright")
  ].filter(dir => dir && fs.existsSync(dir));
  const relPaths = [
    "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
    "chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
    "chrome-mac/Chromium.app/Contents/MacOS/Chromium",
    "chrome-linux64/chrome",
    "chrome-linux/chrome"
  ];
  for (const cacheDir of cacheDirs) {
    const entries = fs.readdirSync(cacheDir).filter(name => /^chromium-\d+$/.test(name)).sort().reverse();
    for (const entry of entries) {
      for (const rel of relPaths) {
        const candidate = path.join(cacheDir, entry, rel);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

const chrome = findChrome();

function fixture(url) {
  const query = new URL(url, "http://localhost").searchParams;
  const defaults = Object.fromEntries((manifest.settings || []).map(setting => [setting.key, setting.default]));
  defaults.resumeReading = query.get("resume") !== "false";
  if (query.has("showReadingTime")) defaults.showReadingTime = query.get("showReadingTime") !== "false";
  if (query.has("hideOnShortNotes")) defaults.hideOnShortNotes = query.get("hideOnShortNotes") !== "false";
  const escapedJson = JSON.stringify(defaults).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  const config = `<script type="application/json" id="dg-reading-progress-config">${escapedJson}</script>`;
  const lockClass = query.has("locked") ? ' class="dg-note-locked"' : "";
  const bodyClass = query.has("light") ? "theme-light" : "theme-dark";
  const contentClass = query.has("canvas") ? "canvas-page" : "";
  const nav = query.has("noNav") ? "" : '<div><div class="filetree-wrapper"><nav class="filetree-sidebar"><h2>Compatibility Garden</h2><a href="/second/">Another note</a></nav></div></div>';
  return `<!doctype html><html${lockClass}><head><meta name="viewport" content="width=device-width"><title>Fixture note</title><link rel="stylesheet" href="/styles/_theme.test.css"><style>
  body{margin:0;background:var(--background-primary);color:var(--text-normal);font-family:Georgia,serif;--dg-content-font-size:18px;--dg-content-line-height:1.5;--dg-toc-font-size:16px;--dg-toc-max-height:70vh;--dg-toc-item-padding:4px 0;--dg-toc-indent:14px;--background-modifier-border:#777;--text-muted:#888}
  .filetree-wrapper{position:fixed;left:0;top:0;width:260px;height:100vh;display:flex;background:var(--background-secondary);z-index:10}.filetree-sidebar{width:100%;height:100%;box-sizing:border-box;padding:20px;display:flex;flex-direction:column}.sidebar{position:fixed;right:0;top:0;width:300px;height:100vh;display:flex;flex-direction:row}.sidebar-container{width:100%;padding:20px;box-sizing:border-box}.toc-container{max-height:var(--dg-toc-max-height);overflow:auto;font-size:var(--dg-toc-font-size)}.toc-container li{padding:var(--dg-toc-item-padding)}main.content{margin:0 324px 0 284px;max-width:700px;font-size:var(--dg-content-font-size);line-height:var(--dg-content-line-height);padding-top:30px}
  @media(max-width:1400px){.sidebar{flex-direction:column;width:100%;bottom:0;top:auto;max-height:80vh;visibility:hidden;transform:translateY(100%)}.sidebar.is-open{visibility:visible;transform:none}.toc-container{max-height:none}main.content{margin-right:20px}.filetree-wrapper{width:250px}}
  @media(max-width:999px){.filetree-wrapper{display:none}main.content{margin:20px}}
  </style>${(manifest.styles || []).map(file => `<link rel="stylesheet" href="/${file}">`).join("")}${config}${(manifest.scripts || []).map(file => `<script defer src="/${file}"></script>`).join("")}</head><body class="${bodyClass}">${nav}<main class="content ${contentClass}"><header><h1>Fixture note</h1></header><h1 id="chapter">Chapter</h1><p>Introductory text <a href="https://example.com/reference">Reference</a>.</p><h2 id="first">First section</h2><p id="first-body">${"Readable paragraphs fill this section and make progress measurable. ".repeat(140)}</p><h3 id="nested">Nested heading</h3><p id="nested-body">Nested section text.</p><h2 id="second">Second section</h2><p>${"Second section content and conclusions. ".repeat(120)}</p><details><summary>Details</summary><p>Extra information</p></details><img loading="lazy" alt="Fixture" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jBqkAAAAASUVORK5CYII="></main><aside><div class="sidebar" id="page-panel"><div class="sidebar-container"><div class="toc-title-container">Contents</div><div class="toc-container"><nav class="toc"><ol><li><a href="#chapter">Chapter</a><ol><li><a href="#first">First section</a><ol><li><a href="#nested">Nested heading</a></li></ol></li><li><a href="#second">Second section</a></li></ol></li></ol></nav></div></div></div></aside></body></html>`;
}

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/styles/_theme.")) {
      res.setHeader("Content-Type", "text/css");
      const dark = ".theme-dark{--background-primary:#151719;--background-secondary:#202428;--text-normal:#f4f4f4;--interactive-accent:#8fbbaa;--text-accent:#8fbbaa;--text-on-accent:#111}";
      const light = ".theme-light{--background-primary:#fafafa;--background-secondary:#eeeeee;--text-normal:#171717;--interactive-accent:#367662;--text-accent:#367662;--text-on-accent:#fff}";
      res.end(dark + light);
    } else if (/^\/(assets|styles)\//.test(url.pathname)) {
      const file = path.join(root, url.pathname);
      res.setHeader("Content-Type", file.endsWith(".js") ? "text/javascript" : "text/css");
      res.end(fs.readFileSync(file));
    } else {
      res.setHeader("Content-Type", "text/html");
      res.end(fixture(req.url));
    }
  });
  return new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(server)));
}

test("browser feature, caching, repeat initialization, responsive and theme safety", { timeout: 60000 }, async () => {
  assert(chrome, "Install Chrome/Edge/Playwright Chromium or set CHROME_PATH");
  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    await page.addInitScript(() => {
      const original = document.createTreeWalker;
      window.wordCountTraversals = 0;
      document.createTreeWalker = function (...args) {
        window.wordCountTraversals++;
        return original.apply(this, args);
      };
    });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base);
    await page.waitForFunction(() => document.querySelector(".dg-reading-meta span").textContent.includes("min read"));
    assert.match(await page.locator(".dg-reading-meta").textContent(), /min read/);
    assert.equal(await page.evaluate(() => window.wordCountTraversals), 1);

    await page.evaluate(async () => {
      for (let i = 0; i < 10; i++) {
        window.dispatchEvent(new Event("scroll"));
        window.dispatchEvent(new Event("resize"));
        document.dispatchEvent(new Event("dg:fold-change"));
        document.dispatchEvent(new Event("dg:layout-change"));
        await new Promise(requestAnimationFrame);
      }
    });
    assert.equal(await page.evaluate(() => window.wordCountTraversals), 1, "Scroll and geometry updates reuse the estimate");

    const label = await page.locator(".dg-reading-meta span").textContent();
    await page.evaluate(() => { document.getElementById("first-body").firstChild.data = "Changed text ".repeat(2200); });
    await page.waitForFunction(() => window.wordCountTraversals === 2);
    assert.notEqual(await page.locator(".dg-reading-meta span").textContent(), label);

    await page.evaluate(() => {
      const excluded = document.createElement("div");
      excluded.className = "dg-print-heading";
      excluded.textContent = "Excluded print heading";
      const button = document.createElement("button");
      button.textContent = "Excluded control";
      document.querySelector("main.content").append(excluded, button);
    });
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(() => window.wordCountTraversals), 2);

    await page.evaluate(() => {
      const paragraph = document.createElement("p");
      paragraph.id = "dynamic-text";
      paragraph.textContent = "Added words ".repeat(2200);
      document.querySelector("main.content").appendChild(paragraph);
    });
    await page.waitForFunction(() => window.wordCountTraversals === 3);
    await page.evaluate(() => document.getElementById("dynamic-text").remove());
    await page.waitForFunction(() => window.wordCountTraversals === 4);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    assert.equal(await page.locator(".dg-reading-progress").getAttribute("aria-valuenow"), "100");

    // Repeat initialization must not duplicate elements
    for (const file of manifest.scripts || []) await page.addScriptTag({ url: base + "/" + file });
    assert.equal(await page.locator(".dg-reading-progress").count(), 1);
    assert.equal(await page.locator(".dg-reading-meta").count(), 1);

    // Responsive check across 1100, 390, and 320px
    for (const width of [1100, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(80);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, "Horizontal overflow at " + width);
    }

    // Canvas exclusion
    await page.goto(base + "/?canvas");
    assert.equal(await page.locator(".dg-reading-progress, .dg-reading-meta").count(), 0);

    // Light theme rendering and zero overflow at 320px
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(base + "/?light");
    await page.waitForFunction(() => document.querySelector(".dg-reading-meta span").textContent.includes("min read"));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, "Horizontal overflow in light theme at 320px");

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("resume button touch target, typography, alignment, keyboard focus, long offsets and hidden targets", { timeout: 60000 }, async () => {
  assert(chrome, "Install Chrome/Edge/Playwright Chromium or set CHROME_PATH");
  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 600 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));

    // Seed a saved position with a long offset (> viewport height) inside #first
    await page.goto(base);
    await page.evaluate(() => {
      localStorage.setItem("dgReadingProgress.position:/", JSON.stringify({ fraction: 0.45, heading: "first", offset: 1100 }));
    });
    await page.reload();
    await page.evaluate(() => window.scrollTo(0, 0));

    const resume = page.locator(".dg-reading-meta button");
    await resume.waitFor({ state: "visible" });
    const box = await resume.boundingBox();
    assert(box && box.height >= 36, `Expected Resume button height >= 36px, got ${box && box.height}`);
    const styles = await resume.evaluate(el => {
      const cs = getComputedStyle(el);
      return { cursor: cs.cursor, fontFamily: cs.fontFamily };
    });
    assert.equal(styles.cursor, "pointer");
    assert.match(styles.fontFamily, /Georgia/i);

    // Keyboard activation moves focus to resumed heading instead of BODY and preserves long offset
    await resume.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(100);
    const afterResume = await page.evaluate(() => ({
      scrollY: window.scrollY,
      activeId: document.activeElement && document.activeElement.id,
      activeTag: document.activeElement && document.activeElement.tagName,
      resumeHidden: document.querySelector(".dg-reading-meta button").hidden
    }));
    assert.equal(afterResume.resumeHidden, true);
    assert.equal(afterResume.activeId, "first");
    assert(afterResume.scrollY > 900, `Expected long-section offset scrollY > 900, got ${afterResume.scrollY}`);

    // Hidden saved heading falls back to fraction instead of scrolling to 0
    await page.evaluate(() => {
      localStorage.setItem("dgReadingProgress.position:/", JSON.stringify({ fraction: 0.5, heading: "second", offset: 0 }));
    });
    await page.reload();
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      document.getElementById("second").style.display = "none";
    });
    await page.locator(".dg-reading-meta button").click();
    await page.waitForTimeout(100);
    assert(await page.evaluate(() => window.scrollY > 400), "Hidden heading should fall back to saved fraction");

    // showReadingTime: false omits empty <span> so Resume aligns with h1, and hides meta after resume
    await page.goto(base + "/?showReadingTime=false");
    await page.evaluate(() => {
      localStorage.setItem("dgReadingProgress.position:/", JSON.stringify({ fraction: 0.4, heading: "first", offset: 0 }));
    });
    await page.reload();
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.equal(await page.locator(".dg-reading-meta span").count(), 0);
    const alignment = await page.evaluate(() => ({
      h1Left: document.querySelector("header h1").getBoundingClientRect().left,
      btnLeft: document.querySelector(".dg-reading-meta button").getBoundingClientRect().left
    }));
    assert(Math.abs(alignment.btnLeft - alignment.h1Left) <= 1, `Expected Resume button aligned with h1 (${alignment.btnLeft} vs ${alignment.h1Left})`);
    await page.locator(".dg-reading-meta button").click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator(".dg-reading-meta").evaluate(el => el.hidden), true);

    // Programmatic click when savedPosition is null does not throw
    await page.evaluate(() => localStorage.removeItem("dgReadingProgress.position:/"));
    await page.reload();
    await page.evaluate(() => { document.querySelector(".dg-reading-meta button").click(); });

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});

test("print suppression, locked notes, storage errors, and destroy() cleanup", { timeout: 60000 }, async () => {
  assert(chrome, "Install Chrome/Edge/Playwright Chromium or set CHROME_PATH");
  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));

    // Locked note with hideOnShortNotes=false suppresses bar and meta until unlocked
    await page.goto(base + "/?locked&hideOnShortNotes=false");
    await page.waitForTimeout(80);
    assert.equal(await page.locator(".dg-reading-progress").evaluate(el => el.hidden), true);
    assert.equal(await page.locator(".dg-reading-meta").evaluate(el => el.hidden), true);
    await page.evaluate(() => {
      document.documentElement.classList.remove("dg-note-locked");
      document.dispatchEvent(new Event("dg:note-unlocked"));
    });
    await page.waitForFunction(() => !document.querySelector(".dg-reading-progress").hidden);
    assert.equal(await page.locator(".dg-reading-meta").evaluate(el => el.hidden), false);

    // Print media hides bar and meta and suppresses savePosition
    await page.evaluate(() => localStorage.removeItem("dgReadingProgress.position:/"));
    await page.emulateMedia({ media: "print" });
    const printDisplay = await page.evaluate(() => ({
      bar: getComputedStyle(document.querySelector(".dg-reading-progress")).display,
      meta: getComputedStyle(document.querySelector(".dg-reading-meta")).display
    }));
    assert.equal(printDisplay.bar, "none");
    assert.equal(printDisplay.meta, "none");
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(350);
    assert.equal(await page.evaluate(() => localStorage.getItem("dgReadingProgress.position:/")), null);
    await page.emulateMedia({ media: "screen" });

    // destroy() removes injected DOM cleanly
    await page.evaluate(() => window.DGReadingProgress.destroy());
    assert.equal(await page.locator(".dg-reading-progress, .dg-reading-meta").count(), 0);

    // SecurityError-throwing localStorage produces zero page errors
    const restrictedPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    restrictedPage.on("pageerror", error => errors.push(error.message));
    await restrictedPage.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() { throw new DOMException("Blocked", "SecurityError"); }
      });
    });
    await restrictedPage.goto(base);
    await restrictedPage.evaluate(() => window.scrollTo(0, 500));
    await restrictedPage.waitForTimeout(350);
    await restrictedPage.close();

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
});
