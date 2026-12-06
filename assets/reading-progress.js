(function () {
  "use strict";
  function readConfig() {
    var el = typeof document.getElementById === "function" ? document.getElementById("dg-reading-progress-config") : null;
    if (el && typeof el.textContent === "string") {
      try {
        var parsed = JSON.parse(el.textContent || "{}");
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
      } catch (_) {}
    }
    var fallback = window.DG_READING_PROGRESS;
    return fallback && typeof fallback === "object" && !Array.isArray(fallback) ? fallback : {};
  }
  function parseNumber(value, fallback, min, max) {
    if (value === "" || value === null || typeof value === "boolean") return fallback;
    var parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(min, Math.min(max, parsed)) : fallback;
  }
  function isLocked() {
    return !!(document.documentElement && document.documentElement.classList && document.documentElement.classList.contains("dg-note-locked"));
  }
  function isPrintMedia() {
    return typeof window.matchMedia === "function" && window.matchMedia("print").matches;
  }
  function hasValidSavedPosition(position) {
    return !!(position && typeof position === "object" && Number.isFinite(position.fraction) && position.fraction >= 0.03 && position.fraction <= 0.97);
  }
  function moveFocusTo(el) {
    if (!el || typeof el.focus !== "function") return;
    var hadTabIndex = typeof el.hasAttribute === "function" && el.hasAttribute("tabindex");
    if (!hadTabIndex && typeof el.setAttribute === "function") {
      el.setAttribute("tabindex", "-1");
      if (typeof el.addEventListener === "function") {
        el.addEventListener("blur", function () {
          if (typeof el.removeAttribute === "function") el.removeAttribute("tabindex");
        }, { once: true });
      }
    }
    try { el.focus({ preventScroll: true }); } catch (_) { try { el.focus(); } catch (_) {} }
  }
  function removeNode(node) {
    if (!node) return;
    if (typeof node.remove === "function") node.remove();
    else if (node.parentNode && typeof node.parentNode.removeChild === "function") node.parentNode.removeChild(node);
  }
  function boot() {
    var content = document.querySelector("main.content, .content");
    if (!content || content.classList.contains("canvas-page") || document.querySelector(".dg-reading-progress")) return;
    var config = readConfig();
    var destroyed = false;
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var fallbackListeners = [];
    function addListener(target, type, fn, options) {
      if (!target || typeof target.addEventListener !== "function") return;
      if (controller) {
        var merged = Object.assign({}, options || {}, { signal: controller.signal });
        target.addEventListener(type, fn, merged);
      } else {
        target.addEventListener(type, fn, options);
        fallbackListeners.push([target, type, fn, options]);
      }
    }
    var bar = document.createElement("div");
    bar.className = "dg-reading-progress";
    bar.classList.toggle("dg-reading-progress-bottom", config.bottom === true);
    bar.classList.toggle("dg-reading-progress-track", config.showTrack !== false);
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", "Reading progress");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.style.height = parseNumber(config.height, 3, 1, 12) + "px";
    var fill = document.createElement("div");
    fill.className = "dg-reading-progress-fill";
    bar.appendChild(fill);
    document.body.appendChild(bar);
    var meta;
    var estimate;
    var resume;
    var positionKey = "dgReadingProgress.position:" + location.pathname;
    var savedPosition = null;
    var resumeDismissed = false;
    var sawTop = (window.scrollY || 0) <= 80;
    var lastRange = 1;
    var rafId = null;
    var resumeRafId = null;
    var saveTimer = null;
    var mutationObserver = null;
    var resizeObserver = null;
    function syncMetaVisibility(range) {
      if (typeof range === "number") lastRange = range;
      var locked = isLocked();
      if (resume) {
        resume.hidden = locked || resumeDismissed || !hasValidSavedPosition(savedPosition) || lastRange <= 0;
      }
      if (meta) {
        meta.hidden = locked || (!estimate && (!resume || resume.hidden));
      }
    }
    if (config.showReadingTime !== false || config.resumeReading === true) {
      var header = content.querySelector(":scope > header");
      if (header) {
        meta = document.createElement("div");
        meta.className = "dg-reading-meta";
        if (config.showReadingTime !== false) {
          estimate = document.createElement("span");
          meta.appendChild(estimate);
        }
        if (config.resumeReading === true) {
          try { savedPosition = JSON.parse(localStorage.getItem(positionKey) || "null"); } catch (_) { savedPosition = null; }
          resume = document.createElement("button");
          resume.type = "button";
          resume.textContent = "Resume reading";
          addListener(resume, "click", function () {
            if (destroyed || isLocked() || !hasValidSavedPosition(savedPosition)) return;
            var target = typeof savedPosition.heading === "string" && savedPosition.heading && typeof document.getElementById === "function"
              ? document.getElementById(savedPosition.heading)
              : null;
            if (target && (typeof content.contains !== "function" || content.contains(target))) {
              document.dispatchEvent(new CustomEvent("dg:reveal-target", { detail: { id: target.id } }));
            }
            if (resumeRafId != null && typeof window.cancelAnimationFrame === "function") {
              window.cancelAnimationFrame(resumeRafId);
            }
            resumeRafId = window.requestAnimationFrame(function () {
              resumeRafId = null;
              if (destroyed || isLocked() || !hasValidSavedPosition(savedPosition)) return;
              var rect = content.getBoundingClientRect();
              var maxScroll = Math.max(0, rect.height - window.innerHeight);
              var hasVisibleTarget = !!(target && (typeof content.contains !== "function" || content.contains(target)) && target.getClientRects().length > 0);
              var rawOffset = Number(savedPosition.offset);
              var clampedOffset = Number.isFinite(rawOffset) ? Math.max(-100, Math.min(rawOffset, maxScroll)) : 0;
              var targetTop = hasVisibleTarget
                ? (window.scrollY || 0) + target.getBoundingClientRect().top + clampedOffset
                : (window.scrollY || 0) + rect.top + savedPosition.fraction * maxScroll;
              window.scrollTo({ top: Math.max(0, targetTop), behavior: "auto" });
              var wasFocused = document.activeElement === resume;
              resumeDismissed = true;
              if (wasFocused) moveFocusTo(hasVisibleTarget ? target : content);
              syncMetaVisibility();
            });
          });
          meta.appendChild(resume);
        }
        syncMetaVisibility();
        header.appendChild(meta);
      }
    }
    var queued = false;
    var readingTimeDirty = true;
    var excludedText = "script,style,template,noscript,textarea,[hidden],button,.dg-print-heading,.dg-reading-meta";
    function update() {
      queued = false;
      rafId = null;
      if (destroyed) return;
      if (isLocked()) {
        bar.hidden = true;
        syncMetaVisibility();
        return;
      }
      var rect = content.getBoundingClientRect();
      var range = rect.height - window.innerHeight;
      var progress = range <= 0 ? 1 : Math.max(0, Math.min(1, -rect.top / range));
      bar.hidden = config.hideOnShortNotes !== false && range <= 0;
      fill.style.transform = "scaleX(" + progress + ")";
      bar.setAttribute("aria-valuenow", String(Math.round(progress * 100)));
      var scrollY = window.scrollY || 0;
      if (scrollY <= 80) sawTop = true;
      else if (resume && !resumeDismissed && sawTop && scrollY > 160) resumeDismissed = true;
      syncMetaVisibility(range);
      if (estimate && config.showReadingTime !== false && readingTimeDirty) {
        readingTimeDirty = false;
        var walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
        var words = 0;
        while (walker.nextNode()) {
          var text = walker.currentNode;
          if (text.parentElement && !text.parentElement.closest(excludedText)) {
            words += (text.textContent.trim().match(/\S+/g) || []).length;
          }
        }
        var minutes = Math.max(1, Math.ceil(words / parseNumber(config.wordsPerMinute, 220, 120, 400)));
        var label = minutes + " min read";
        if (estimate.textContent !== label) estimate.textContent = label;
      }
    }
    function schedule() {
      if (destroyed || queued) return;
      queued = true;
      rafId = window.requestAnimationFrame(update);
    }
    if (estimate && config.showReadingTime !== false && window.MutationObserver) {
      function affectsReadingTime(node) {
        if (!node || node.nodeType === 8) return false;
        var element = node.nodeType === 1 ? node : node.parentElement;
        return !element || !element.closest(excludedText);
      }
      mutationObserver = new MutationObserver(function (records) {
        if (destroyed) return;
        if (records.some(function (record) {
          var removedText = record.type === "childList" && Array.from(record.removedNodes).some(function (node) {
            if (!node || node.nodeType === 8) return false;
            return node.nodeType !== 1 || !node.matches(excludedText);
          });
          return affectsReadingTime(record.target) && (record.type === "characterData" || removedText || Array.from(record.addedNodes).some(affectsReadingTime));
        })) {
          readingTimeDirty = true;
          schedule();
        }
      });
      mutationObserver.observe(content, { childList: true, characterData: true, subtree: true });
    }
    addListener(window, "scroll", schedule, { passive: true });
    addListener(window, "resize", schedule, { passive: true });
    addListener(window, "load", schedule, { once: true });
    addListener(window, "pageshow", schedule);
    addListener(document, "dg:fold-change", schedule);
    addListener(document, "dg:layout-change", schedule);
    addListener(document, "dg:appearance-change", schedule);
    addListener(document, "dg:note-unlocked", schedule);
    function writePosition() {
      if (destroyed || isLocked() || isPrintMedia()) return;
      var rect = content.getBoundingClientRect();
      var fraction = rect.height <= window.innerHeight ? 0 : Math.max(0, Math.min(1, -rect.top / (rect.height - window.innerHeight)));
      var current;
      if (typeof content.querySelectorAll === "function") {
        content.querySelectorAll("h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]").forEach(function (heading) {
          if (heading.getClientRects().length && heading.getBoundingClientRect().top <= 100) current = heading;
        });
      }
      try {
        localStorage.setItem(positionKey, JSON.stringify({
          fraction: fraction,
          heading: current && current.id,
          offset: current ? -current.getBoundingClientRect().top : 0
        }));
      } catch (_) {}
    }
    function flushPosition() {
      if (saveTimer !== null) {
        clearTimeout(saveTimer);
        saveTimer = null;
        writePosition();
      }
    }
    if (config.resumeReading === true) {
      function savePosition() {
        if (destroyed) return;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(function () {
          saveTimer = null;
          writePosition();
        }, 250);
      }
      addListener(window, "scroll", savePosition, { passive: true });
      addListener(window, "pagehide", flushPosition);
      addListener(document, "visibilitychange", function () {
        if (document.visibilityState === "hidden") flushPosition();
      });
    }
    if (window.ResizeObserver) {
      resizeObserver = new ResizeObserver(schedule);
      resizeObserver.observe(content);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { if (!destroyed) schedule(); });
    }
    function destroy() {
      if (destroyed) return;
      destroyed = true;
      queued = false;
      if (saveTimer !== null) { clearTimeout(saveTimer); saveTimer = null; }
      if (typeof window.cancelAnimationFrame === "function") {
        if (rafId != null) window.cancelAnimationFrame(rafId);
        if (resumeRafId != null) window.cancelAnimationFrame(resumeRafId);
      }
      rafId = null;
      resumeRafId = null;
      if (mutationObserver && typeof mutationObserver.disconnect === "function") mutationObserver.disconnect();
      if (resizeObserver && typeof resizeObserver.disconnect === "function") resizeObserver.disconnect();
      if (controller) controller.abort();
      else {
        fallbackListeners.forEach(function (entry) {
          if (typeof entry[0].removeEventListener === "function") entry[0].removeEventListener(entry[1], entry[2], entry[3]);
        });
      }
      removeNode(bar);
      removeNode(meta);
      if (window.DGReadingProgress && window.DGReadingProgress.destroy === destroy) {
        delete window.DGReadingProgress;
      }
    }
    window.DGReadingProgress = { destroy: destroy, boot: boot };
    schedule();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
