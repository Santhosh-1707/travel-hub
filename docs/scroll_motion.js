// Travel Hub — Bidirectional Scroll-In & Scroll-Back Motion Engine
// Smoothly animates sections & cards IN on scroll-down and BACK on scroll-up.

(function () {
  const prefersReduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const REVEAL_SELECTOR = [
    ".tailor-card",
    ".mosaic-card",
    ".deal-card",
    ".featured-strip-head",
    ".featured-route-card",
    ".recommendation-card",
    ".cost-breakdown-card",
    ".agents-section",
    ".alternatives-section",
    ".dest-item-card",
    ".listing-card",
    ".listing-sidebar",
    ".st-stay-card",
    ".st-trn-card",
    ".st-route-bar",
    ".pp-card",
    ".pp-confirm-card",
    ".tip-card",
    ".trust-banner",
    ".acct-hero-card",
    ".acct-stat-card",
    ".acct-booking-card",
    ".acct-saved-card",
    ".acct-wallet-card",
    ".acct-device-card",
    ".acct-checklist-card",
    ".site-footer"
  ].join(", ");

  let observer = null;
  let lastScrollY = window.scrollY || 0;
  let scrollDir = "down";
  let refreshTimer = null;

  function ensureObserver() {
    if (observer || !("IntersectionObserver" in window)) return observer;

    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const el = entry.target;
          if (entry.isIntersecting) {
            el.classList.remove("from-above", "from-below");
            el.classList.add("is-revealed");
          } else {
            // Scroll-back animation: reset directionally so re-entry animates cleanly!
            const top = entry.boundingClientRect.top;
            el.classList.remove("is-revealed");
            if (top < 0) {
              el.classList.remove("from-below");
              el.classList.add("from-above");
            } else {
              el.classList.remove("from-above");
              el.classList.add("from-below");
            }
          }
        });
      },
      {
        threshold: 0.04,
        rootMargin: "0px 0px -16px 0px"
      }
    );
    return observer;
  }

  function registerElements(root = document) {
    const els = root.querySelectorAll(REVEAL_SELECTOR);
    if (prefersReduced || !("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-revealed"));
      return;
    }

    const obs = ensureObserver();
    const vh = window.innerHeight || 800;

    els.forEach((el, idx) => {
      if (el.dataset.scrollMotion === "1") return;
      el.dataset.scrollMotion = "1";
      el.classList.add("scroll-reveal");

      if (el.classList.contains("tailor-card")) {
        el.classList.add("reveal-left");
      } else if (
        el.classList.contains("mosaic-card") ||
        el.classList.contains("featured-route-card") ||
        el.classList.contains("acct-stat-card") ||
        el.classList.contains("st-trn-card") ||
        el.classList.contains("tip-card")
      ) {
        el.classList.add("reveal-scale");
      }

      // Subtle stagger capped cleanly so scrolling feels responsive
      const delayMs = (idx % 4) * 55;
      el.style.setProperty("--reveal-delay", `${delayMs}ms`);

      const rect = el.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        if (rect.top < vh * 0.96 && rect.bottom > 0) {
          el.classList.add("is-revealed");
        } else if (rect.bottom <= 0) {
          el.classList.add("from-above");
        } else {
          el.classList.add("from-below");
        }
      } else {
        el.classList.add("from-below");
      }

      obs.observe(el);
    });
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => registerElements(document), 60);
  }

  function initScrollMotion() {
    registerElements(document);

    window.addEventListener(
      "scroll",
      () => {
        const y = window.scrollY || 0;
        scrollDir = y >= lastScrollY ? "down" : "up";
        lastScrollY = y;
      },
      { passive: true }
    );

    // Watch dynamically rendered lists (Explore, Rooms, Transports, My Account, AI results)
    if ("MutationObserver" in window && document.body) {
      const mo = new MutationObserver((mutations) => {
        let shouldScan = false;
        for (const m of mutations) {
          if (m.addedNodes && m.addedNodes.length > 0) {
            shouldScan = true;
            break;
          }
        }
        if (shouldScan) scheduleRefresh();
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }

    // Re-check visible cards when switching tabs
    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-target], [data-acct-tab], [data-service], .filter-pill")) {
        setTimeout(() => registerElements(document), 80);
      }
    });
  }

  window.refreshScrollMotion = () => registerElements(document);
  window.getScrollDirection = () => scrollDir;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initScrollMotion);
  } else {
    initScrollMotion();
  }
})();
