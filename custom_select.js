// Travel Hub — Custom Heritage Dropdown Menus (replaces ALL plain OS blue <select> popups)
// Progressive enhancement: keeps the real <select> synced so all forms & listeners work seamlessly.

(function () {
  const ICONS = {
    compass: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>`,
    mountain: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"></path></svg>`,
    leaf: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"></path><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"></path></svg>`,
    temple: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="22" x2="21" y2="22"></line><line x1="6" y1="18" x2="6" y2="11"></line><line x1="10" y1="18" x2="10" y2="11"></line><line x1="14" y1="18" x2="14" y2="11"></line><line x1="18" y1="18" x2="18" y2="11"></line><polygon points="12 2 20 7 4 7"></polygon></svg>`,
    sun: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2"></path><path d="M12 20v2"></path><path d="m4.93 4.93 1.41 1.41"></path><path d="m17.66 17.66 1.41 1.41"></path><path d="M2 12h2"></path><path d="M20 12h2"></path></svg>`,
    wave: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path></svg>`,
    sparkles: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path></svg>`,
    heart: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`,
    users: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>`,
    user: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>`,
    star: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`,
    up: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"></path></svg>`,
    down: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"></path></svg>`,
    shield: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>`,
    clock: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`,
    wallet: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"></rect><line x1="2" y1="10" x2="22" y2="10"></line></svg>`
  };

  const MENU_CONFIG = {
    "ai-vibe": {
      heading: "Choose Travel Style",
      options: {
        any: { sub: "Best of all 22 regions", icon: ICONS.compass },
        mountains: { sub: "Manali, Kashmir, Leh", icon: ICONS.mountain },
        nature: { sub: "Ooty, Munnar, Coorg", icon: ICONS.leaf },
        heritage: { sub: "Jaipur, Agra, Hampi", icon: ICONS.temple },
        spiritual: { sub: "Varanasi, Madurai, Kashi", icon: ICONS.sun },
        beaches: { sub: "Goa, Andaman, Pondi", icon: ICONS.wave },
        northeast: { sub: "Shillong, Sikkim, Cherrapunji", icon: ICONS.sparkles }
      }
    },
    "ai-budget": {
      heading: "Comfort Tier",
      options: {
        budget: { sub: "Smart stays & local transit", icon: ICONS.wallet },
        moderate: { sub: "Boutique stays & private cab", icon: ICONS.star },
        luxury: { sub: "Heritage suites & VIP guides", icon: ICONS.sparkles }
      }
    },
    "ai-companions": {
      heading: "Who's Traveling?",
      options: {
        couple: { sub: "Romantic getaways & scenic stays", icon: ICONS.heart },
        family: { sub: "Safe pace, kids & elders friendly", icon: ICONS.users },
        friends: { sub: "Group treks, road trips & cafes", icon: ICONS.compass },
        solo: { sub: "Verified guides & flexible plans", icon: ICONS.user }
      }
    },
    "listing-sort-select": {
      heading: "Sort Destinations",
      options: {
        recommended: { sub: "Handpicked balance & ratings", icon: ICONS.star },
        "budget-asc": { sub: "Most affordable trips first", icon: ICONS.up },
        "budget-desc": { sub: "Luxury escapes first", icon: ICONS.down },
        "guides-desc": { sub: "Highest local guide coverage", icon: ICONS.shield },
        "days-asc": { sub: "Quick weekend circuits first", icon: ICONS.clock }
      }
    },
    "stays-sort-select": {
      heading: "Sort Rooms & Stays",
      options: {
        recommended: { sub: "Best overall guest value", icon: ICONS.star },
        price_asc: { sub: "Lowest nightly rate first", icon: ICONS.up },
        price_desc: { sub: "Premium suites first", icon: ICONS.down },
        rating: { sub: "Top-rated verified stays", icon: ICONS.shield }
      }
    },
    "pp-calc-tier": {
      heading: "Stay Comfort Level",
      options: {
        budget: { sub: "Clean budget homestays", icon: ICONS.wallet },
        comfort: { sub: "Mid-range cottages & resorts", icon: ICONS.star },
        luxury: { sub: "Heritage & boutique suites", icon: ICONS.sparkles }
      }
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

    const cfg = MENU_CONFIG[selectEl.id] || null;
    const wrap = document.createElement("div");
    wrap.className =
      "th-sel-wrap" +
      (selectEl.classList.contains("command-select") ? " is-command" : "") +
      (selectEl.classList.contains("listing-sort-select") || selectEl.classList.contains("st-sort-select") ? " is-sort" : "");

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
    trigger.setAttribute("aria-label", selectEl.getAttribute("aria-label") || (cfg ? cfg.heading : "Select option"));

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

    // Keep label updated for dynamically populated selects (e.g. #pp-guide-select)
    if ("MutationObserver" in window) {
      const mo = new MutationObserver(syncLabel);
      mo.observe(selectEl, { childList: true, attributes: true, subtree: true });
    }

    function openMenu() {
      if (openState && openState.selectEl === selectEl) {
        closeOpenMenu();
        return;
      }
      closeOpenMenu();

      const menu = document.createElement("div");
      menu.className = "th-sel-menu" + (cfg ? " is-rich" : "");
      menu.setAttribute("role", "listbox");

      if (cfg && cfg.heading) {
        const head = document.createElement("div");
        head.className = "th-sel-menu-head";
        head.textContent = cfg.heading;
        menu.appendChild(head);
      }

      Array.from(selectEl.options).forEach((opt, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "th-sel-option" + (idx === selectEl.selectedIndex ? " is-selected" : "");
        btn.setAttribute("role", "option");
        btn.setAttribute("aria-selected", idx === selectEl.selectedIndex ? "true" : "false");

        const meta = cfg && cfg.options ? cfg.options[opt.value] : null;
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
    document.querySelectorAll("select").forEach(enhanceSelect);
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
