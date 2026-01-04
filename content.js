(() => {
  const OVERLAY_ID = "regex-find-overlay";
  const HIGHLIGHT_CLASS = "regex-find-highlight";
  const ACTIVE_CLASS = "regex-find-active";

  let currentIndex = -1;

  function focusInput(select = false) {
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) return;
    const input = overlay.querySelector(".regex-find-input");
    if (!input) return;
    input.focus({ preventScroll: true });
    if (select) input.select();
  }

  function ensureOverlay() {
    let overlay = document.getElementById(OVERLAY_ID);
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = OVERLAY_ID;
    overlay.innerHTML = `
      <div class="regex-find-panel" role="dialog" aria-label="Regex find on page">
        <div class="regex-find-row">
          <input class="regex-find-input" type="text" placeholder="Regex pattern" spellcheck="false" />
          <button class="regex-find-toggle regex-find-toggle-on" data-action="case" aria-label="Toggle case-insensitive">Aa</button>
          <button class="regex-find-btn" data-action="prev" aria-label="Previous match">◀</button>
          <button class="regex-find-btn" data-action="next" aria-label="Next match">▶</button>
          <button class="regex-find-btn" data-action="close" aria-label="Close">✕</button>
        </div>
        <div class="regex-find-row regex-find-meta">
          <span class="regex-find-count">0 matches</span>
          <span class="regex-find-error" aria-live="polite"></span>
        </div>
      </div>
    `;

    document.documentElement.appendChild(overlay);

    const input = overlay.querySelector(".regex-find-input");
    const caseToggle = overlay.querySelector(".regex-find-toggle");

    overlay.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      if (!button) return;
      const action = button.getAttribute("data-action");
      if (action === "close") {
        hideOverlay();
        return;
      }
      if (action === "case") {
        caseToggle.classList.toggle("regex-find-toggle-on");
        runSearch();
        focusInput();
        return;
      }
      if (action === "next") {
        goToMatch(1);
        focusInput();
      }
      if (action === "prev") {
        goToMatch(-1);
        focusInput();
      }
    });

    overlay.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        hideOverlay();
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        goToMatch(event.shiftKey ? -1 : 1);
      }
    });

    let debounceTimer = null;
    function scheduleSearch() {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(runSearch, 120);
    }

    input.addEventListener("input", scheduleSearch);
    caseToggle.addEventListener("click", scheduleSearch);

    return overlay;
  }

  function showOverlay() {
    const overlay = ensureOverlay();
    overlay.classList.add("regex-find-open");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        focusInput(true);
      });
    });
    runSearch();
  }

  function hideOverlay() {
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) return;
    overlay.classList.remove("regex-find-open");
    clearHighlights();
  }

  function getRegex() {
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) return null;
    const pattern = overlay.querySelector(".regex-find-input").value;
    const caseToggle = overlay.querySelector(".regex-find-toggle");
    const errorEl = overlay.querySelector(".regex-find-error");
    errorEl.textContent = "";

    if (!pattern) return null;

    let flags = "g";
    if (caseToggle.classList.contains("regex-find-toggle-on")) flags += "i";

    try {
      return new RegExp(pattern, flags);
    } catch (err) {
      errorEl.textContent = err.message;
      return null;
    }
  }

  function updateCount(count) {
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay) return;
    const countEl = overlay.querySelector(".regex-find-count");
    countEl.textContent = `${count} match${count === 1 ? "" : "es"}`;
  }

  function clearHighlights() {
    document.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach((el) => {
      const parent = el.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(el.textContent || ""), el);
      parent.normalize();
    });
    currentIndex = -1;
  }

  function highlightMatches(regex) {
    if (!regex) {
      updateCount(0);
      return;
    }

    clearHighlights();

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          const tag = parent.tagName;
          if (["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION"].includes(tag)) {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.closest(`#${OVERLAY_ID}`)) return NodeFilter.FILTER_REJECT;
          if (parent.isContentEditable) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let matches = 0;
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) textNodes.push(node);

    for (const textNode of textNodes) {
      const text = textNode.nodeValue;
      regex.lastIndex = 0;
      let match = regex.exec(text);
      if (!match) continue;

      const frag = document.createDocumentFragment();
      let lastIndex = 0;

      while (match) {
        const start = match.index;
        const end = start + match[0].length;
        if (start > lastIndex) {
          frag.appendChild(document.createTextNode(text.slice(lastIndex, start)));
        }
        const span = document.createElement("span");
        span.className = HIGHLIGHT_CLASS;
        span.textContent = match[0];
        frag.appendChild(span);
        matches += 1;
        lastIndex = end;

        if (match[0].length === 0) {
          regex.lastIndex += 1;
        }
        match = regex.exec(text);
      }

      if (lastIndex < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex)));
      }

      textNode.parentNode.replaceChild(frag, textNode);
    }

    updateCount(matches);
    if (matches > 0) goToMatch(1, true);
  }

  function getHighlights() {
    return Array.from(document.querySelectorAll(`.${HIGHLIGHT_CLASS}`));
  }

  function setActive(el) {
    document.querySelectorAll(`.${ACTIVE_CLASS}`).forEach((node) => {
      node.classList.remove(ACTIVE_CLASS);
    });
    if (el) el.classList.add(ACTIVE_CLASS);
  }

  function goToMatch(direction, reset = false) {
    const highlights = getHighlights();
    if (highlights.length === 0) return;

    if (reset || currentIndex === -1) {
      currentIndex = direction > 0 ? 0 : highlights.length - 1;
    } else {
      currentIndex = (currentIndex + direction + highlights.length) % highlights.length;
    }

    const target = highlights[currentIndex];
    setActive(target);
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function runSearch() {
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay || !overlay.classList.contains("regex-find-open")) return;
    const regex = getRegex();
    if (!regex) {
      clearHighlights();
      updateCount(0);
      return;
    }
    highlightMatches(regex);
    focusInput();
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "regex-find-toggle") {
      const overlay = document.getElementById(OVERLAY_ID);
      if (overlay && overlay.classList.contains("regex-find-open")) {
        hideOverlay();
      } else {
        showOverlay();
      }
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const overlay = document.getElementById(OVERLAY_ID);
    if (!overlay || !overlay.classList.contains("regex-find-open")) return;
    event.preventDefault();
    hideOverlay();
  });
})();
