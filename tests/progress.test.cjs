const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../assets/reading-progress.js"), "utf8");
const configTemplate = fs.readFileSync(path.join(__dirname, "../templates/config.njk"), "utf8");

function setup({ height = 2000, top = 0, config = {}, canvas = false, locked = false, jsonConfig = null, matchMedia = undefined, textNode = null } = {}) {
  const rect = { height, top };
  const frames = [];
  const cancelledFrames = [];
  let nextFrameId = 1;
  const listeners = {};
  const removedListeners = [];
  const storage = new Map();
  let bar;
  let resize;
  let resizeDisconnected = false;
  let mutate;
  let mutateDisconnected = false;
  let traversals = 0;
  let isLocked = locked;
  const text = textNode || { nodeType: 3, textContent: "word ".repeat(440), parentElement: { closest: () => null } };
  const header = {
    meta: null,
    appendChild(el) { this.meta = el; el.parentNode = this; },
    removeChild(el) { if (this.meta === el) this.meta = null; el.parentNode = null; }
  };
  const content = {
    classList: { contains: () => canvas },
    querySelector: () => header,
    querySelectorAll: () => [],
    closest: () => null,
    contains: () => true,
    nodeType: 1,
    getBoundingClientRect: () => rect
  };
  function element(tag) {
    return {
      tagName: String(tag || "div").toUpperCase(),
      style: {},
      attributes: {},
      children: [],
      hidden: false,
      classList: { toggle() {} },
      setAttribute(key, value) { this.attributes[key] = value; },
      appendChild(child) { this.child = child; this.children.push(child); child.parentNode = this; },
      addEventListener(name, fn) { listeners["el:" + name] = fn; },
      remove() { if (this.parentNode && this.parentNode.removeChild) this.parentNode.removeChild(this); }
    };
  }
  const body = {
    appendChild(el) { bar = el; el.parentNode = this; },
    removeChild(el) { if (bar === el) bar = undefined; el.parentNode = null; }
  };
  const windowObj = {
    innerHeight: 800,
    scrollY: 0,
    DG_READING_PROGRESS: jsonConfig === null ? { showReadingTime: false, ...config } : undefined,
    ResizeObserver: true,
    MutationObserver: true,
    matchMedia,
    requestAnimationFrame(fn) {
      const id = nextFrameId++;
      frames.push({ id, fn });
      return id;
    },
    cancelAnimationFrame(id) { cancelledFrames.push(id); },
    addEventListener(name, fn) {
      if (!listeners[name]) listeners[name] = [];
      listeners[name].push(fn);
    },
    removeEventListener(name, fn) { removedListeners.push([name, fn]); }
  };
  const doc = {
    readyState: "complete",
    visibilityState: "visible",
    documentElement: { classList: { contains: cls => cls === "dg-note-locked" && isLocked } },
    addEventListener(name, callback) {
      if (!listeners[name]) listeners[name] = [];
      listeners[name].push(callback);
    },
    removeEventListener(name, fn) { removedListeners.push([name, fn]); },
    getElementById(id) {
      if (id === "dg-reading-progress-config" && jsonConfig !== null) return { textContent: jsonConfig };
      return null;
    },
    createTreeWalker() {
      traversals++;
      let visited = false;
      return { currentNode: text, nextNode() { if (visited) return false; visited = true; return true; } };
    },
    querySelector: selector => {
      if (selector.includes("main.content")) return content;
      if (selector === ".dg-reading-progress") return bar || null;
      return null;
    },
    createElement: element,
    body
  };
  const ctx = {
    window: windowObj,
    location: { pathname: "/test/" },
    document: doc,
    localStorage: {
      getItem: k => storage.has(k) ? storage.get(k) : null,
      setItem: (k, v) => storage.set(k, String(v))
    },
    setTimeout,
    clearTimeout,
    NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class {
      constructor(callback) { mutate = callback; }
      observe(target, options) { assert.equal(target, content); assert.equal(options.characterData, true); }
      disconnect() { mutateDisconnected = true; }
    },
    ResizeObserver: class {
      constructor(callback) { resize = callback; }
      observe(target) { assert.equal(target, content); }
      disconnect() { resizeDisconnected = true; }
    }
  };
  vm.runInNewContext(source, ctx);
  function runFrame() {
    const entry = frames.shift();
    if (entry) entry.fn();
  }
  function emit(name) {
    for (const fn of listeners[name] || []) fn();
  }
  return {
    rect, frames, cancelledFrames, listeners, removedListeners, storage,
    resize, mutate, text, content, header, window: windowObj, document: doc,
    runFrame, emit,
    setLocked(v) { isLocked = v; },
    get traversals() { return traversals; },
    get estimate() { return header.meta && header.meta.children[0] && header.meta.children[0].textContent; },
    get meta() { return header.meta; },
    get bar() { return bar; },
    get mutateDisconnected() { return mutateDisconnected; },
    get resizeDisconnected() { return resizeDisconnected; }
  };
}

test("measures note progress at start, middle and end and clamps overscroll", () => {
  const runtime = setup();
  runtime.runFrame();
  assert.equal(runtime.bar.attributes["aria-valuenow"], "0");
  runtime.rect.top = -600;
  runtime.emit("scroll");
  runtime.emit("scroll");
  assert.equal(runtime.frames.length, 1);
  runtime.runFrame();
  assert.equal(runtime.bar.attributes["aria-valuenow"], "50");
  runtime.rect.top = -1500;
  runtime.emit("scroll");
  runtime.runFrame();
  assert.equal(runtime.bar.attributes["aria-valuenow"], "100");
  runtime.rect.top = 100;
  runtime.emit("scroll");
  runtime.runFrame();
  assert.equal(runtime.bar.attributes["aria-valuenow"], "0");
});

test("short notes hide; expanding content restores the bar", () => {
  const runtime = setup({ height: 500 });
  runtime.runFrame();
  assert.equal(runtime.bar.hidden, true);
  runtime.rect.height = 1600;
  runtime.resize();
  runtime.runFrame();
  assert.equal(runtime.bar.hidden, false);
});

test("canvas pages do not create a progress bar", () => {
  assert.equal(setup({ canvas: true }).bar, undefined);
});

test("reading time is cached across scrolling, layout, folding, images and viewport updates", () => {
  const runtime = setup({ config: { showReadingTime: true } });
  runtime.runFrame();
  assert.equal(runtime.estimate, "2 min read");
  assert.equal(runtime.traversals, 1);
  for (let i = 0; i < 20; i++) {
    runtime.rect.top = -600;
    for (const event of ["scroll", "resize", "dg:fold-change", "dg:layout-change", "dg:appearance-change"]) runtime.emit(event);
    runtime.resize();
    assert.equal(runtime.frames.length, 1);
    runtime.runFrame();
    assert.equal(runtime.bar.attributes["aria-valuenow"], "50");
  }
  runtime.rect.height = 3200;
  runtime.resize();
  runtime.runFrame();
  assert.equal(runtime.bar.attributes["aria-valuenow"], "25");
  assert.equal(runtime.traversals, 1);
});

test("text and content changes invalidate once; excluded UI and comment nodes do not recount or loop", () => {
  const runtime = setup({ config: { showReadingTime: true } });
  runtime.runFrame();
  runtime.text.textContent = "word ".repeat(660);
  runtime.mutate([{ type: "characterData", target: runtime.text }]);
  runtime.mutate([{ type: "childList", target: runtime.content, addedNodes: [runtime.text], removedNodes: [] }]);
  assert.equal(runtime.frames.length, 1);
  runtime.runFrame();
  assert.equal(runtime.estimate, "3 min read");
  assert.equal(runtime.traversals, 2);
  const excluded = { nodeType: 1, closest: () => ({}), matches: () => true };
  const comment = { nodeType: 8 };
  runtime.mutate([
    { type: "characterData", target: { parentElement: excluded } },
    { type: "childList", target: runtime.content, addedNodes: [excluded, comment], removedNodes: [excluded, comment] }
  ]);
  assert.equal(runtime.frames.length, 0);
  runtime.text.textContent = "word ".repeat(220);
  runtime.mutate([{ type: "childList", target: runtime.content, addedNodes: [], removedNodes: [{ nodeType: 3, parentElement: null }] }]);
  runtime.runFrame();
  assert.equal(runtime.estimate, "1 min read");
  assert.equal(runtime.traversals, 3);
  runtime.text.textContent = "word ".repeat(440);
  runtime.mutate([{ type: "characterData", target: runtime.text }]);
  runtime.runFrame();
  assert.equal(runtime.estimate, "2 min read");
  // Mutation records must still count removal after text moves into excluded UI.
  runtime.text.parentElement = excluded;
  runtime.mutate([{ type: "childList", target: runtime.content, addedNodes: [], removedNodes: [runtime.text] }]);
  runtime.runFrame();
  assert.equal(runtime.estimate, "1 min read");
  assert.equal(runtime.traversals, 5);
});

test("disabled reading-time display does not traverse or install its content observer", () => {
  const runtime = setup();
  runtime.runFrame();
  assert.equal(runtime.traversals, 0);
  assert.equal(runtime.mutate, undefined);
});

test("templates/config.njk uses escaped application/json script and runtime parses it safely", () => {
  assert.match(configTemplate, /<script type="application\/json" id="dg-reading-progress-config">/);
  assert.match(configTemplate, /pluginSettings or \{\}/);
  assert.match(configTemplate, /replace\("<", "\\\\u003c"\)/);
  assert.doesNotMatch(configTemplate, /window\.DG_READING_PROGRESS/);
  const runtime = setup({ jsonConfig: JSON.stringify({ height: 6, showReadingTime: true }) });
  runtime.runFrame();
  assert.equal(runtime.bar.style.height, "6px");
  assert.equal(runtime.estimate, "2 min read");
  const malformed = setup({ jsonConfig: "{not-json" });
  malformed.runFrame();
  assert.equal(malformed.bar.style.height, "3px");
});

test("empty, null, or boolean height and wordsPerMinute fall back to defaults", () => {
  for (const bad of ["", null, false, true]) {
    const runtime = setup({ config: { height: bad, showReadingTime: true, wordsPerMinute: bad } });
    runtime.runFrame();
    assert.equal(runtime.bar.style.height, "3px");
    assert.equal(runtime.estimate, "2 min read");
  }
});

test("TreeWalker safely skips text nodes with null parentElement", () => {
  const runtime = setup({
    config: { showReadingTime: true },
    textNode: { nodeType: 3, textContent: "orphan text", parentElement: null }
  });
  runtime.runFrame();
  assert.equal(runtime.estimate, "1 min read");
});

test("dg-note-locked hides bar and meta and defers word counting until dg:note-unlocked", () => {
  const runtime = setup({ locked: true, config: { showReadingTime: true, hideOnShortNotes: false } });
  runtime.runFrame();
  assert.equal(runtime.bar.hidden, true);
  assert.equal(runtime.meta.hidden, true);
  assert.equal(runtime.traversals, 0);
  runtime.setLocked(false);
  runtime.emit("dg:note-unlocked");
  runtime.runFrame();
  assert.equal(runtime.bar.hidden, false);
  assert.equal(runtime.meta.hidden, false);
  assert.equal(runtime.traversals, 1);
  assert.equal(runtime.estimate, "2 min read");
});

test("destroy() disconnects observers, cancels rAF, removes DOM, and allows re-boot", () => {
  const runtime = setup({ config: { showReadingTime: true } });
  assert.equal(typeof runtime.window.DGReadingProgress.destroy, "function");
  const boot = runtime.window.DGReadingProgress.boot;
  runtime.window.DGReadingProgress.destroy();
  assert.equal(runtime.mutateDisconnected, true);
  assert.equal(runtime.resizeDisconnected, true);
  assert.equal(runtime.cancelledFrames.length, 1);
  assert.equal(runtime.bar, undefined);
  assert.equal(runtime.meta, null);
  assert.equal(runtime.window.DGReadingProgress, undefined);
  boot();
  assert.ok(runtime.bar);
});

test("pagehide flushes pending debounced savePosition and handles undefined matchMedia", () => {
  const runtime = setup({ config: { resumeReading: true }, matchMedia: undefined });
  runtime.runFrame();
  runtime.rect.top = -600;
  runtime.emit("scroll");
  assert.equal(runtime.storage.size, 0);
  runtime.emit("pagehide");
  const saved = JSON.parse(runtime.storage.get("dgReadingProgress.position:/test/"));
  assert.equal(saved.fraction, 0.5);
  runtime.window.DGReadingProgress.destroy();
});
