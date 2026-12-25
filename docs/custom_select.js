// Travel Hub — Custom Heritage Dropdown Menus (replaces plain OS blue <select> popups)
// Progressive enhancement: keeps the real <select> synced so all forms & listeners work seamlessly.

(function () {
  const VIBE_META = {
    any: {
      sub: "Best of all 22 regions",
      icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>`
    },
    mountains: {
      sub: "Manali, Kashmir, Leh",
      icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"></path></svg>`
    },
    nature: {
      sub: "Ooty, Munnar, Coorg",
      icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path></svg>`
    },
    heritage: {
      sub: "Jaipur, Agra, Hampi",
      icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="22" x2="21" y2="22"></line><line x1="6" y1="18" x2="6" y2="11"></line><line x1="10" y1="18" x2="10" y2="11"></line><line x1="14" y1="18" x2="14" y2="11"></line><line x1="18" y1="18" x2="18" y2="11"></line><polygon points="12 2 20 7 4 7"></polygon></svg>`
    },
    spiritual: {
      sub: "Varanasi, Madurai, Kashi",
      icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path></svg>`
    },
    beaches: {
      sub: "Goa, Andaman, Pondi",
      icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path></svg>`
    },
    beach: {
      sub: "Goa, Andaman, Pondi",
      icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path></svg>`
    },
    northeast: {
      sub: "Shillong, Sikkim, Cherrapunji",
      icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path></svg>`
    },
    adventure: {
      sub: "Shillong, Sikkim, Rishikesh",
      icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path></svg>`
    },
    desert: {
      sub: "Jaisalmer, Rann of Kutch",
      icon: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="10" r="4"></circle><path d="M3 19c3-4 6-4 9 0s6 4 9 0"></path></svg>`
    }
  };

  let openState = null;

  function closeOpenMenu() {
    if (!openState) return;
    openState.trigger.classList.remove("is-open");
    openState.trigger.setAttribute("aria-expanded", "false");
    openState.menu.remove();
    openState = null;
  }

  function positionMenu(trigger, menu) {
    const r = trigger.getBoundingClientRect();
    const minW = Math.max(r.width, menu.classList.contains("is-rich") ? 268 : 200);
    menu.style.minWidth = `${minW}px`;
    menu.style.maxWidth = `${Math.min(window.innerWidth - 20, 340)}px`;

    let left = r.left;
    if (left + minW > window.innerWidth - 10) {
      left = Math.max(10, window.innerWidth - minW - 10);
    }
    menu.style.left = `${left}px`;

    // Measure height and flip upward if bottom overflows
    const mh = menu.offsetHeight || 260;
    const spaceBelow = window.innerHeight - r.bottom - 12;
    if (spaceBelow < mh && r.top > mh + 12) {
      menu.style.top = `${r.top - mh - 6}px`;
      menu.classList.add("opens-up");
    } else {
      menu.style.top = `${r.bottom + 6}px`;
      menu.classList.remove("opens-up");
    }
  }

  function enhanceSelect(selectEl) {
    if (!selectEl || selectEl.dataset.thCustomSelect === "1") return;
    selectEl.dataset.thCustomSelect = "1";

    const isVibe = selectEl.id === "ai-vibe";
    const wrap = document.createElement("div");
    wrap.className = "th-sel-wrap" + (selectEl.classList.contains("command-select") ? " is-command" : "");
    selectEl.parentNode.insertBefore(wrap, selectEl);
    wrap.appendChild(selectEl);
    selectEl.classList.add("th-sel-native");
    selectEl.tabIndex = -1;
    selectEl.setAttribute("aria-hidden", "true");

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "th-sel-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-label", selectEl.getAttribute("aria-label") || "Select option");

    const labelSpan = document.createElement("span");
    labelSpan.className = "th-sel-value";
    const arrow = document.createElement("span");
    arrow.className = "th-sel-arrow";
    arrow.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`;

    trigger.appendChild(labelSpan);
    trigger.appendChild(arrow);
    wrap.appendChild(trigger);

    function syncLabel() {
      const opt = selectEl.options[selectEl.selectedIndex];
      labelSpan.textContent = opt ? opt.text : "Select";
    }
    syncLabel();
    selectEl.addEventListener("change", syncLabel);

    function openMenu() {
      if (openState && openState.selectEl === selectEl) {
        closeOpenMenu();
        return;
      }
      closeOpenMenu();

      const menu = document.createElement("div");
      menu.className = "th-sel-menu" + (isVibe ? " is-rich" : "");
      menu.setAttribute("role", "listbox");

      if (isVibe) {
        const head = document.createElement("div");
        head.className = "th-sel-menu-head";
        head.textContent = "Choose Travel Style";
        menu.appendChild(head);
      }

      Array.from(selectEl.options).forEach((opt, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "th-sel-option" + (idx === selectEl.selectedIndex ? " is-selected" : "");
        btn.setAttribute("role", "option");
        btn.setAttribute("aria-selected", idx === selectEl.selectedIndex ? "true" : "false");

        const meta = isVibe ? VIBE_META[opt.value] || VIBE_META.any : null;
        if (meta) {
          btn.innerHTML = `
            <span class="th-sel-opt-icon" aria-hidden="true">${meta.icon}</span>
            <span class="th-sel-opt-text">
              <strong>${opt.text}</strong>
              <small>${meta.sub}</small>
            </span>
            <span class="th-sel-check" aria-hidden="true">&#10003;</span>
          `;
        } else {
          btn.innerHTML = `
            <span class="th-sel-opt-text"><strong>${opt.text}</strong></span>
            <span class="th-sel-check" aria-hidden="true">&#10003;</span>
          `;
        }

        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          selectEl.selectedIndex = idx;
          selectEl.dispatchEvent(new Event("change", { bubbles: true }));
          syncLabel();
          closeOpenMenu();
          trigger.focus();
        });
        menu.appendChild(btn);
      });

      document.body.appendChild(menu);
      positionMenu(trigger, menu);
      requestAnimationFrame(() => menu.classList.add("is-visible"));

      trigger.classList.add("is-open");
      trigger.setAttribute("aria-expanded", "true");
      openState = { selectEl, trigger, menu };
    }

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      openMenu();
    });

    trigger.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeOpenMenu();
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!openState || openState.selectEl !== selectEl) openMenu();
      }
    });
  }

  function enhanceAll() {
    const selectors = [
      "#ai-vibe",
      "#ai-budget",
      "#ai-companion",
      "#explore-sort-select",
      "#stays-sort-select",
      "#pp-calc-tier"
    ];
    selectors.forEach((sel) => {
      const el = document.querySelector(sel);
      if (el) enhanceSelect(el);
    });
  }

  document.addEventListener("click", (e) => {
    if (openState && !openState.menu.contains(e.target) && !openState.trigger.contains(e.target)) {
      closeOpenMenu();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeOpenMenu();
  });
  window.addEventListener("scroll", () => {
    if (openState) closeOpenMenu();
  }, { passive: true });
  window.addEventListener("resize", () => {
    if (openState) positionMenu(openState.trigger, openState.menu);
  }, { passive: true });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", enhanceAll);
  } else {
    enhanceAll();
  }
})();
