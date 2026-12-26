// Travel Hub Web & Mobile App Logic

const API_BASE = window.location.origin;
const USER_TOKEN_KEY = "travelhub_user_token";
const PENDING_BOOKING_KEY = "travelhub_pending_booking";
const GEMINI_KEY_STORAGE = "travelhub_gemini_key";
const LEADS_STORAGE_KEY = "travelhub_leads";
const WISHLIST_STORAGE_KEY = "travelhub_wishlist";

// Backward-compatible migration from legacy storage keys
(function migrateLegacyKeys() {
  try {
    const oldLeads = localStorage.getItem("bharatyatra_leads");
    if (oldLeads && !localStorage.getItem(LEADS_STORAGE_KEY)) {
      localStorage.setItem(LEADS_STORAGE_KEY, oldLeads);
    }
    const oldKey = localStorage.getItem("bharatyatra_gemini_key");
    if (oldKey && !localStorage.getItem(GEMINI_KEY_STORAGE)) {
      localStorage.setItem(GEMINI_KEY_STORAGE, oldKey);
    }
  } catch (e) {}
})();

let currentCustomKey = localStorage.getItem(GEMINI_KEY_STORAGE) || "";
let userToken = localStorage.getItem(USER_TOKEN_KEY) || "";
let currentUser = null;
let pendingBookingContext = null;
let allDestinations = [];
let allAgents = [];
let lastRecommendationData = null;
let compareIds = [];
let activeExploreFilterFn = null;

function getWishlist() {
  try { return JSON.parse(localStorage.getItem(WISHLIST_STORAGE_KEY) || "[]"); } catch (e) { return []; }
}

function saveWishlist(list) {
  try { localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
  updateSavedPillCount();
}

function updateSavedPillCount() {
  const pill = document.getElementById("saved-filter-pill");
  if (pill) pill.textContent = `Saved (${getWishlist().length})`;
}

function getLocalLeads() {
  try { return JSON.parse(localStorage.getItem(LEADS_STORAGE_KEY) || "[]"); } catch (e) { return []; }
}

function setLocalLeads(list) {
  try { localStorage.setItem(LEADS_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
}

// Crisp inline SVG icon helpers
const ICONS = {
  verified: `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.39 1.76 2.97-.19.99 2.81 2.52 1.56-.55 2.93 1.4 2.63-1.88 2.31.1 2.98-2.85.9-1.64 2.47-2.92-.65L10 22l-2.31-1.88-2.98.1-.9-2.85-2.47-1.64.65-2.92L.59 10.2l1.88-2.31-.1-2.98 2.85-.9L6.86 1.54l2.92.65L12 2zm-1.2 13.4l5.2-5.2-1.4-1.4-3.8 3.8-1.8-1.8-1.4 1.4 3.2 3.2z"/></svg>`,
  star: `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  whatsapp: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
  arrowRight: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>`
};

const AVATAR_PALETTE = [
  "#0F766E",
  "#B45309",
  "#1D4ED8",
  "#BE123C",
  "#4338CA",
  "#0369A1",
  "#15803D"
];

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getInitials(name) {
  const parts = String(name || "LG").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getAvatarColor(seedStr) {
  let hash = 0;
  const s = String(seedStr || "guide");
  for (let i = 0; i < s.length; i++) {
    hash = s.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

// Register PWA Service Worker for offline capability
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {
      return navigator.serviceWorker.register('/service-worker.js');
    }).then((reg) => {
      if (reg) console.log('ServiceWorker registered with scope:', reg.scope);
    }).catch((err) => {
      console.log('ServiceWorker registration skipped:', err);
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initNavigation();
  initScrollEffects();
  initServiceTabs();
  initUserAuth();
  initPlannerForm();
  initExploreTab();
  initAgentsTab();
  initModal();
  initLeadsTracker();
  initItineraryActions();
  restoreUserSession();
  refreshPlatformStats();

  // Populate initial recommendation quietly without scrolling away from hero
  triggerRecommendation(false);

  // Support direct full-page place links like #place=ooty_coonoor or tab links like #tab-explore
  if (window.location.hash.startsWith("#place=")) {
    const placeId = decodeURIComponent(window.location.hash.replace("#place=", ""));
    if (placeId) window.openPlaceDetail(placeId, false);
  } else if (window.location.hash === "#tab-explore" || window.location.hash === "#explore") {
    switchTab("tab-explore");
  } else if (window.location.hash === "#tab-stays" || window.location.hash === "#stays") {
    switchTab("tab-stays");
  } else if (window.location.hash === "#tab-transport" || window.location.hash === "#transport") {
    switchTab("tab-transport");
  } else if (window.location.hash === "#tab-agents") {
    switchTab("tab-agents");
  } else if (window.location.hash === "#tab-tips") {
    switchTab("tab-tips");
  }
});

let currentServiceMode = "holidays";

const SERVICE_CONFIG = {
  holidays: {
    label: "Plan My Trip",
    placeholder: "Ooty, Madurai, Kashmir snow, Munnar tea, Taj Mahal...",
    notePrefix: ""
  },
  stays: {
    label: "Request Stay",
    placeholder: "Homestay in Kodaikanal, Dal Lake houseboat, Coorg estate...",
    notePrefix: "[Stay / Homestay Request] "
  },
  transport: {
    label: "Book Transport",
    placeholder: "Cabs, SUVs, scenic trains or AC buses across India...",
    notePrefix: "[Transport Request — Cab / Train / Bus] "
  },
  cabs: {
    label: "Get Cab Quote",
    placeholder: "Private cab in Ooty, ECR Pondicherry drive, Leh SUV...",
    notePrefix: "[Private Cab & Transfer Request] "
  },
  guides: {
    label: "Find Guides",
    placeholder: "Search local guide in Madurai, Jaipur, Manali, Hampi...",
    notePrefix: "[Dedicated Local Guide Request] "
  },
  transit: {
    label: "Route Tips",
    placeholder: "Best train/bus route to Rameswaram, Kodaikanal, Ladakh...",
    notePrefix: "[Train / Bus Transit Assistance] "
  }
};

window.selectServiceMode = function(mode) {
  const cfg = SERVICE_CONFIG[mode] || SERVICE_CONFIG.holidays;
  currentServiceMode = mode;

  document.querySelectorAll(".service-tabs .service-tab").forEach(btn => {
    const isAct = btn.getAttribute("data-service") === mode;
    btn.classList.toggle("active", isAct);
    btn.setAttribute("aria-selected", isAct ? "true" : "false");
  });

  const promptInput = document.getElementById("ai-custom-prompt");
  const findBtn = document.getElementById("find-destinations-btn");
  if (promptInput) promptInput.placeholder = cfg.placeholder;
  if (findBtn) {
    const span = findBtn.querySelector("span");
    if (span) span.textContent = cfg.label;
  }

  if (mode === "guides") {
    switchTab("tab-agents");
  } else if (mode === "stays" && typeof window.openStaysTab === "function") {
    window.openStaysTab();
  } else if ((mode === "transport" || mode === "cabs" || mode === "transit") && typeof window.openTransportTab === "function") {
    window.openTransportTab(mode === "cabs" ? "cab" : (mode === "transit" ? "train" : "all"));
  } else {
    switchTab("tab-planner");
    if (promptInput) {
      promptInput.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => promptInput.focus({ preventScroll: true }), 250);
    }
  }
};

function initServiceTabs() {
  document.querySelectorAll(".service-tabs .service-tab").forEach(btn => {
    btn.addEventListener("click", () => {
      const mode = btn.getAttribute("data-service") || "holidays";
      if (mode === "guides") {
        window.selectServiceMode("guides");
        return;
      }
      if (mode === "stays" && typeof window.openStaysTab === "function") {
        window.openStaysTab();
        return;
      }
      if (mode === "transport" && typeof window.openTransportTab === "function") {
        window.openTransportTab("all");
        return;
      }
      currentServiceMode = mode;
      const cfg = SERVICE_CONFIG[mode] || SERVICE_CONFIG.holidays;
      document.querySelectorAll(".service-tabs .service-tab").forEach(b => {
        const isAct = b === btn;
        b.classList.toggle("active", isAct);
        b.setAttribute("aria-selected", isAct ? "true" : "false");
      });
      const promptInput = document.getElementById("ai-custom-prompt");
      const findBtn = document.getElementById("find-destinations-btn");
      if (promptInput) promptInput.placeholder = cfg.placeholder;
      if (findBtn) {
        const span = findBtn.querySelector("span");
        if (span) span.textContent = cfg.label;
      }
    });
  });
}

window.openTamilNaduExplore = function() {
  switchTab("tab-explore");
  const tnPill = document.querySelector('.filter-scroll .filter-pill[data-cat="tamilnadu"]');
  if (tnPill) tnPill.click();
};

function initScrollEffects() {
  const header = document.querySelector(".top-header");
  const progressBar = document.getElementById("scroll-progress-bar");
  const scrollTopBtn = document.getElementById("scroll-top-btn");
  const heroBg = document.querySelector(".editorial-hero-bg");
  const heroInner = document.querySelector(".editorial-hero-inner");
  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let ticking = false;
  const updateScrollUI = () => {
    const scrollY = window.scrollY || window.pageYOffset || 0;
    const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, scrollY / docHeight));

    if (header) {
      header.classList.toggle("scrolled", scrollY > 10);
    }
    if (progressBar) {
      progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }
    if (scrollTopBtn) {
      scrollTopBtn.classList.toggle("visible", scrollY > 360);
    }

    if (!prefersReduced && scrollY < 680) {
      if (heroBg) {
        heroBg.style.transform = `translate3d(0, ${(scrollY * 0.22).toFixed(1)}px, 0) scale(${(1 + scrollY * 0.00018).toFixed(4)})`;
      }
      if (heroInner) {
        const fade = Math.max(0.42, 1 - scrollY / 900);
        heroInner.style.transform = `translate3d(0, ${(scrollY * 0.09).toFixed(1)}px, 0)`;
        heroInner.style.opacity = fade.toFixed(3);
      }
    } else if (!prefersReduced && heroBg && heroInner) {
      heroInner.style.opacity = "1";
    }
    ticking = false;
  };

  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(updateScrollUI);
    }
  };

  updateScrollUI();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });

  if (scrollTopBtn) {
    scrollTopBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });
    });
  }

  initScrollReveal();
}

function initScrollReveal() {
  if (typeof window.refreshScrollMotion === "function") {
    window.refreshScrollMotion();
  }
}

function applyStaggerAnimation(container, selector) {
  if (!container) return;
  const items = container.querySelectorAll(selector);
  items.forEach((el, idx) => {
    el.classList.remove("stagger-item");
    void el.offsetWidth;
    el.style.setProperty("--stagger-i", String(Math.min(idx, 10)));
    el.classList.add("stagger-item");
  });
}

function animateCurrencyTotal(el, targetAmount) {
  if (!el) return;
  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const prevAmount = parseInt(el.getAttribute("data-amount") || "0", 10) || 0;
  el.setAttribute("data-amount", String(targetAmount));

  if (prefersReduced || prevAmount === targetAmount) {
    el.textContent = `₹${targetAmount.toLocaleString("en-IN")}`;
    return;
  }

  const startTime = performance.now();
  const duration = 380;
  function tick(now) {
    const progress = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    const val = Math.round(prevAmount + (targetAmount - prevAmount) * eased);
    el.textContent = `₹${val.toLocaleString("en-IN")}`;
    if (progress < 1) {
      requestAnimationFrame(tick);
    }
  }
  requestAnimationFrame(tick);
}

// Toast notification helper
function showToast(message) {
  const toast = document.getElementById("toast-notification");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => {
    toast.classList.remove("show");
  }, 3200);
}

// Fetch live platform stats (with static offline fallback)
async function refreshPlatformStats() {
  const destEl = document.getElementById("stat-dest-count");
  const agentEl = document.getElementById("stat-agent-count");
  const leadsCount = document.getElementById("header-leads-count");

  const localLeads = getLocalLeads();
  const staticDestCount = (window.STATIC_DESTINATIONS && window.STATIC_DESTINATIONS.length) || 22;
  const staticAgentCount = (window.STATIC_AGENTS && window.STATIC_AGENTS.length) || 41;

  if (destEl) destEl.textContent = staticDestCount;
  if (agentEl) agentEl.textContent = `${staticAgentCount}+`;
  if (!userToken && leadsCount) leadsCount.textContent = localLeads.length;

  try {
    const res = await fetch(`${API_BASE}/api/stats`);
    if (!res.ok) return;
    const stats = await res.json();
    if (destEl) destEl.textContent = stats.total_destinations;
    if (agentEl) agentEl.textContent = `${stats.total_verified_agents}+`;
  } catch (err) {
    // Gracefully use static numbers already populated
  }
}

// Synchronized desktop + mobile tab navigation
function switchTab(targetId) {
  const allNavBtns = document.querySelectorAll(".nav-item, .desktop-nav-item");
  const tabViews = document.querySelectorAll(".tab-view");

  allNavBtns.forEach(btn => {
    const isMatch = btn.getAttribute("data-target") === targetId || (targetId === "tab-place-detail" && btn.getAttribute("data-target") === "tab-explore");
    btn.classList.toggle("active", isMatch);
  });

  tabViews.forEach(view => {
    view.classList.toggle("active", view.id === targetId);
  });

  if (targetId !== "tab-place-detail" && window.location.hash.startsWith("#place=")) {
    try { history.replaceState(null, "", window.location.pathname + window.location.search); } catch (e) {}
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
  initScrollReveal();
  updateCompareBar();
}

function initNavigation() {
  const allNavBtns = document.querySelectorAll(".nav-item, .desktop-nav-item");
  const brandHomeLink = document.getElementById("brand-home-link");

  allNavBtns.forEach(item => {
    item.addEventListener("click", () => {
      const targetId = item.getAttribute("data-target");
      if (targetId) switchTab(targetId);
    });
  });

  if (brandHomeLink) {
    brandHomeLink.addEventListener("click", (e) => {
      e.preventDefault();
      switchTab("tab-planner");
    });
  }
}

// Traveler Account Auth (Register / Sign In / Restore)
function initUserAuth() {
  const authBtn = document.getElementById("user-auth-btn");
  const modal = document.getElementById("user-auth-modal");
  const closeBtn = document.getElementById("close-user-auth-btn");
  const tabBtns = document.querySelectorAll("[data-user-auth-tab]");
  const loginForm = document.getElementById("user-login-form");
  const regForm = document.getElementById("user-register-form");
  const logoutBtn = document.getElementById("user-logout-btn");
  const viewBookingsBtn = document.getElementById("user-view-bookings-btn");

  if (authBtn) {
    authBtn.addEventListener("click", (e) => {
      e.preventDefault();
      sessionStorage.removeItem(PENDING_BOOKING_KEY);
      window.location.href = "./account.html";
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      modal.style.display = "none";
      pendingBookingContext = null;
    });
  }

  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        modal.style.display = "none";
        pendingBookingContext = null;
      }
    });
  }

  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      tabBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const mode = btn.getAttribute("data-user-auth-tab");
      loginForm.style.display = mode === "login" ? "flex" : "none";
      regForm.style.display = mode === "register" ? "flex" : "none";
    });
  });

  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("user-login-error");
      const submitBtn = document.getElementById("user-login-submit");
      errBox.style.display = "none";
      submitBtn.disabled = true;
      submitBtn.textContent = "Signing in...";

      try {
        const res = await fetch(`${API_BASE}/api/user/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identifier: document.getElementById("user-login-ident").value.trim(),
            password: document.getElementById("user-login-pass").value
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Sign in failed");

        userToken = data.token;
        currentUser = data.user;
        localStorage.setItem(USER_TOKEN_KEY, userToken);
        modal.style.display = "none";
        loginForm.reset();
        updateUserAuthUI();
        await syncUserBookingCount();
        showToast(`Welcome back, ${currentUser.name}!`);

        if (pendingBookingContext) {
          const ctx = pendingBookingContext;
          pendingBookingContext = null;
          window.openEnquiryModal(ctx.agentId, ctx.destId, ctx.agentName, ctx.agencyName, ctx.badge);
        }
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = "block";
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Sign In";
      }
    });
  }

  if (regForm) {
    regForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errBox = document.getElementById("user-reg-error");
      const submitBtn = document.getElementById("user-reg-submit");
      errBox.style.display = "none";
      submitBtn.disabled = true;
      submitBtn.textContent = "Creating account...";

      try {
        const res = await fetch(`${API_BASE}/api/user/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: document.getElementById("user-reg-name").value.trim(),
            email: document.getElementById("user-reg-email").value.trim(),
            phone: document.getElementById("user-reg-phone").value.trim(),
            home_city: document.getElementById("user-reg-city").value.trim(),
            password: document.getElementById("user-reg-pass").value
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Could not create account");

        userToken = data.token;
        currentUser = data.user;
        localStorage.setItem(USER_TOKEN_KEY, userToken);
        modal.style.display = "none";
        regForm.reset();
        updateUserAuthUI();
        await syncUserBookingCount();
        showToast(`Account created! Welcome, ${currentUser.name}.`);

        if (pendingBookingContext) {
          const ctx = pendingBookingContext;
          pendingBookingContext = null;
          window.openEnquiryModal(ctx.agentId, ctx.destId, ctx.agentName, ctx.agencyName, ctx.badge);
        }
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = "block";
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Create Traveler Account";
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      localStorage.removeItem(USER_TOKEN_KEY);
      userToken = "";
      currentUser = null;
      modal.style.display = "none";
      updateUserAuthUI();
      refreshPlatformStats();
      showToast("Signed out of Traveler account.");
    });
  }

  if (viewBookingsBtn) {
    viewBookingsBtn.addEventListener("click", () => {
      modal.style.display = "none";
      openLeadsModal();
    });
  }
}

function openUserAuthModal(customSubtitle = "") {
  const modal = document.getElementById("user-auth-modal");
  const formsWrap = document.getElementById("user-auth-forms");
  const accountPanel = document.getElementById("user-account-panel");
  const titleEl = document.getElementById("user-auth-modal-title");
  const subEl = document.getElementById("user-auth-modal-subtitle");
  const detailsEl = document.getElementById("user-account-details");

  if (currentUser) {
    titleEl.textContent = currentUser.name;
    subEl.textContent = "Signed-in traveler account";
    detailsEl.innerHTML = `
      <strong>${escapeHtml(currentUser.name)}</strong><br>
      <span style="color:var(--text-secondary);">${escapeHtml(currentUser.email)} • ${escapeHtml(currentUser.phone)}</span>
      ${currentUser.home_city ? `<br><span style="color:var(--text-muted); font-size:12px;">From ${escapeHtml(currentUser.home_city)}</span>` : ""}
    `;
    formsWrap.style.display = "none";
    accountPanel.style.display = "block";
  } else {
    titleEl.textContent = "Traveler Account";
    subEl.textContent = customSubtitle || "Sign in or create a free account to book trips";
    formsWrap.style.display = "block";
    accountPanel.style.display = "none";
  }

  modal.style.display = "flex";
}

function updateUserAuthUI() {
  const label = document.getElementById("user-auth-btn-label");
  if (!label) return;
  if (currentUser) {
    const firstName = String(currentUser.name || "My Account").trim().split(/\s+/)[0];
    label.textContent = firstName;
  } else {
    label.textContent = "My Account";
  }
}

async function restoreUserSession() {
  if (!userToken) {
    updateUserAuthUI();
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/api/user/me`, {
      headers: { "X-User-Token": userToken }
    });
    if (res.ok) {
      const data = await res.json();
      currentUser = data.user;
      updateUserAuthUI();
      await syncUserBookingCount();

      const pendingRaw = sessionStorage.getItem(PENDING_BOOKING_KEY);
      if (pendingRaw) {
        sessionStorage.removeItem(PENDING_BOOKING_KEY);
        try {
          const ctx = JSON.parse(pendingRaw);
          if (ctx && ctx.agentId) {
            window.openEnquiryModal(ctx.agentId, ctx.destId, ctx.agentName, ctx.agencyName, ctx.badge);
          }
        } catch (err) {
          // Ignore invalid pending booking
        }
      }
    } else {
      localStorage.removeItem(USER_TOKEN_KEY);
      userToken = "";
      currentUser = null;
      updateUserAuthUI();
    }
  } catch (err) {
    // Offline fallback
  }
}

async function syncUserBookingCount() {
  if (!userToken) return;
  try {
    const res = await fetch(`${API_BASE}/api/user/enquiries`, {
      headers: { "X-User-Token": userToken }
    });
    if (res.ok) {
      const list = await res.json();
      const leadsCount = document.getElementById("header-leads-count");
      if (leadsCount) leadsCount.textContent = list.length;
    }
  } catch (err) {
    // Ignore offline error
  }
}

// Trip Bookings History Modal
function initLeadsTracker() {
  const leadsBtn = document.getElementById("leads-toggle-btn");
  const leadsModal = document.getElementById("leads-modal");
  const closeLeadsBtn = document.getElementById("close-leads-btn");

  if (leadsBtn) {
    leadsBtn.addEventListener("click", openLeadsModal);
  }

  if (closeLeadsBtn) {
    closeLeadsBtn.addEventListener("click", () => {
      leadsModal.style.display = "none";
    });
  }

  if (leadsModal) {
    leadsModal.addEventListener("click", (e) => {
      if (e.target === leadsModal) leadsModal.style.display = "none";
    });
  }
}

async function openLeadsModal() {
  const modal = document.getElementById("leads-modal");
  const container = document.getElementById("leads-list-container");
  modal.style.display = "flex";

  let combinedLeads = getLocalLeads();

  if (userToken) {
    container.innerHTML = `<p style="padding:18px; color:var(--text-muted); font-size:13px; text-align:center;">Loading your trip bookings...</p>`;
    try {
      const res = await fetch(`${API_BASE}/api/user/enquiries`, {
        headers: { "X-User-Token": userToken }
      });
      if (res.ok) {
        combinedLeads = await res.json();
      }
    } catch (err) {
      // Fallback to localStorage offline
    }
  }

  const leadsCount = document.getElementById("header-leads-count");
  if (leadsCount) leadsCount.textContent = combinedLeads.length;

  if (!combinedLeads || combinedLeads.length === 0) {
    container.innerHTML = `
      <div style="text-align:center; padding:32px 16px; color:var(--text-muted);">
        <strong style="display:block; font-size:15px; color:var(--text-main); margin-bottom:6px;">No Bookings Yet</strong>
        <p style="font-size:13px;">${currentUser ? 'Tap "Book Trip" on any verified local guide to submit a booking request.' : 'Sign in or create a traveler account and tap "Book Trip" on any local guide.'}</p>
      </div>
    `;
    return;
  }

  container.innerHTML = combinedLeads.map(l => {
    const statusText = l.status || "New Lead";
    const statusClass = statusText.toLowerCase().replace(/\s+/g, "-");
    return `
      <div class="lead-card">
        <div class="lead-top">
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="lead-id">${escapeHtml(l.id)}</span>
            <span class="status-pill status-${statusClass}">${escapeHtml(statusText)}</span>
          </div>
          <span class="lead-time">${escapeHtml(l.created_at || 'Recent')}</span>
        </div>
        <div class="lead-dest">${escapeHtml(l.destination_name)}</div>
        <div class="lead-agent">Guide: ${escapeHtml(l.agent_name)} (${escapeHtml(l.agency_name)})</div>
        <div class="lead-traveler">
          <strong>${escapeHtml(l.traveler_name)}</strong> • ${escapeHtml(l.num_travelers)} Travelers<br>
          ${escapeHtml(l.traveler_phone)} • ${escapeHtml(l.travel_dates || 'Flexible dates')}<br>
          <span style="color:var(--text-muted);">"${escapeHtml(l.notes || 'Custom itinerary quote requested')}"</span>
          ${l.agent_notes ? `<div style="margin-top:6px; color:var(--teal); font-weight:600;">Guide update: ${escapeHtml(l.agent_notes)}</div>` : ""}
        </div>
      </div>
    `;
  }).join("");
}

// 1-Click WhatsApp Copy & Print Plan
function initItineraryActions() {
  const copyBtn = document.getElementById("btn-copy-itinerary");
  const printBtn = document.getElementById("btn-print-itinerary");

  if (copyBtn) {
    copyBtn.addEventListener("click", copyItineraryToWhatsApp);
  }

  if (printBtn) {
    printBtn.addEventListener("click", () => {
      window.print();
    });
  }
}

function copyItineraryToWhatsApp() {
  if (!lastRecommendationData) {
    showToast("Build a trip plan first to copy it.");
    return;
  }

  const primary = lastRecommendationData.primary_destination;
  const agent = (lastRecommendationData.recommended_agents && lastRecommendationData.recommended_agents[0]) || null;
  const duration = document.getElementById("ai-duration").value || 4;
  const companions = document.getElementById("ai-companions").value || "couple";

  let msg = `*Travel Hub Trip Plan: ${primary.name}*\n`;
  msg += `Region: ${primary.state} • ${primary.region} India\n`;
  msg += `Duration: ${duration} Days | Travelers: ${companions.toUpperCase()}\n`;
  msg += `Best Season: ${primary.best_time}\n\n`;
  msg += `*DAY-BY-DAY ITINERARY:*\n`;

  (lastRecommendationData.suggested_itinerary || []).forEach(item => {
    msg += `\n*Day ${item.day}: ${item.title}*\n${item.activity}\nLocal Tip: ${item.tips}\n`;
  });

  if (agent) {
    msg += `\n*VERIFIED LOCAL GUIDE:*\n`;
    msg += `• Name: ${agent.name} (${agent.agency_name})\n`;
    msg += `• Credential: ${agent.badge} (Rating: ${agent.rating}★)\n`;
    msg += `• Direct WhatsApp: https://wa.me/${agent.whatsapp}\n`;
  }

  msg += `\nPlanned on Travel Hub (Direct Local Adventure Travel)`;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(msg).then(() => {
      showToast("Trip summary copied for WhatsApp.");
    }).catch(() => {
      showToast("Could not copy automatically.");
    });
  } else {
    showToast("Trip summary formatted.");
  }
}

// Trip Planner & Form
function initPlannerForm() {
  const durationSlider = document.getElementById("ai-duration");
  const durationVal = document.getElementById("duration-val");
  const findBtn = document.getElementById("find-destinations-btn");
  const chips = document.querySelectorAll(".quick-chips .chip");

  durationSlider.addEventListener("input", (e) => {
    durationVal.textContent = `${e.target.value} Days`;
    if (lastRecommendationData) {
      renderCostBreakdown(lastRecommendationData);
    }
  });

  chips.forEach(chip => {
    chip.addEventListener("click", () => {
      chips.forEach(c => c.classList.remove("active"));
      chip.classList.add("active");

      const vibe = chip.getAttribute("data-vibe");
      const comp = chip.getAttribute("data-comp");
      const budget = chip.getAttribute("data-budget");
      const days = chip.getAttribute("data-days");

      if (vibe) document.getElementById("ai-vibe").value = vibe;
      if (comp) document.getElementById("ai-companions").value = comp;
      if (budget) document.getElementById("ai-budget").value = budget;
      if (days) {
        document.getElementById("ai-duration").value = days;
        durationVal.textContent = `${days} Days`;
      }

      document.getElementById("ai-custom-prompt").value = "";
      triggerRecommendation(true);
    });
  });

  findBtn.addEventListener("click", () => {
    triggerRecommendation(true);
  });
}

async function triggerRecommendation(shouldScroll = true) {
  const resultsArea = document.getElementById("ai-results-area");
  const findBtn = document.getElementById("find-destinations-btn");

  const prompt = document.getElementById("ai-custom-prompt").value.trim();
  const vibe = document.getElementById("ai-vibe").value;
  const companions = document.getElementById("ai-companions").value;
  const budget = document.getElementById("ai-budget").value;
  const duration_days = parseInt(document.getElementById("ai-duration").value) || 4;

  findBtn.innerHTML = `<span>Building your plan...</span>`;
  findBtn.disabled = true;

  let data = null;
  try {
    const headers = { "Content-Type": "application/json" };
    if (currentCustomKey) {
      headers["X-Gemini-API-Key"] = currentCustomKey;
    }

    const res = await fetch(`${API_BASE}/api/recommend`, {
      method: "POST",
      headers: headers,
      body: JSON.stringify({
        prompt: prompt || null,
        vibe: vibe,
        companions: companions,
        budget: budget,
        duration_days: duration_days,
        preferred_region: "all"
      })
    });

    if (res.ok) {
      data = await res.json();
    }
  } catch (err) {
    // Backend offline or static hosting
  }

  if (!data) {
    data = generateClientSideRecommendation({ prompt, vibe, companions, budget, duration_days });
  }

  if (data) {
    lastRecommendationData = data;
    renderAIResults(data);
    renderCostBreakdown(data);
    resultsArea.style.display = "block";
    if (shouldScroll) {
      resultsArea.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  findBtn.innerHTML = `<span>Plan My Trip</span> ${ICONS.arrowRight}`;
  findBtn.disabled = false;
}

// Client-side recommendation fallback for static hosting & offline
function generateClientSideRecommendation({ prompt, vibe, companions, budget, duration_days }) {
  const destinations = (allDestinations && allDestinations.length > 0) ? allDestinations : (window.STATIC_DESTINATIONS || []);
  const agents = (allAgents && allAgents.length > 0) ? allAgents : (window.STATIC_AGENTS || []);

  if (!destinations || destinations.length === 0) return null;

  const scored = destinations.map(d => {
    let score = 10;
    const cat = (d.category || "").toLowerCase();
    const v = (vibe || "").toLowerCase();

    if (v && v !== "any") {
      if (v.includes(cat) || cat.includes(v)) score += 15;
      else if (["adventure", "trekking"].includes(v) && cat === "mountains") score += 15;
      else if (["relaxation", "peace"].includes(v) && ["nature", "beaches"].includes(cat)) score += 12;
      else if (["culture", "history"].includes(v) && ["heritage", "spiritual"].includes(cat)) score += 15;
    }

    if (companions === "couple" && ["munnar", "manali", "jaipur_udaipur", "goa", "kashmir", "andaman"].includes(d.id)) score += 10;
    else if (companions === "family" && ["jaipur_udaipur", "munnar", "rishikesh", "varanasi", "kashmir", "andaman", "jaisalmer"].includes(d.id)) score += 10;
    else if (companions === "friends" && ["manali", "goa", "rishikesh", "ladakh", "meghalaya", "hampi", "andaman", "jaisalmer"].includes(d.id)) score += 10;
    else if (companions === "solo" && ["varanasi", "rishikesh", "meghalaya", "ladakh", "hampi"].includes(d.id)) score += 10;

    if (prompt) {
      const p = prompt.toLowerCase();
      if (p.includes(d.id) || p.includes(d.name.toLowerCase()) || p.includes(d.state.toLowerCase())) score += 30;
      if (d.highlights && d.highlights.some(h => p.includes(h.toLowerCase()))) score += 20;
    }

    return { destination: d, score: score };
  });

  scored.sort((a, b) => b.score - a.score);
  const primary = scored[0].destination;
  const alternatives = scored.slice(1, 4).map(s => s.destination);

  const itinerary = [];
  const highlights = primary.highlights || ["Local Sightseeing", "Cultural Experience", "Scenic Sunset"];
  for (let day = 1; day <= duration_days; day++) {
    let title, activity, tips;
    if (day === 1) {
      title = `Arrival in ${primary.name.split('&')[0].trim()} & Local Orientation`;
      activity = `Arrive and check in to your stay. Spend a relaxed afternoon exploring the local neighborhood, taking in the scenery, and sampling regional dishes.`;
      tips = "Keep Day 1 light so you can settle in comfortably.";
    } else if (day === duration_days) {
      title = "Local Markets & Departure";
      activity = `Morning stroll through local craft markets for regional souvenirs and spices, followed by a relaxed breakfast before your return journey.`;
      tips = "Confirm airport or station transfer timings with your local guide a day earlier.";
    } else {
      const hl = highlights[(day - 2) % highlights.length];
      title = hl;
      activity = `Full-day guided exploration featuring ${hl}. Enjoy authentic local viewpoints, cultural stops, and regional food curated for ${companions} travelers.`;
      tips = "Start early with your local guide to enjoy quieter viewpoints.";
    }
    itinerary.push({ day, title, activity, tips });
  }

  const matchedAgents = agents.filter(a => a.destination_id === primary.id);

  return {
    primary_destination: primary,
    suggested_itinerary: itinerary,
    recommended_agents: matchedAgents,
    alternative_destinations: alternatives,
    ai_narrative: `Tailored for a ${duration_days}-day ${companions} trip: ${primary.name} in ${primary.state} offers an ideal balance of scenic routes, vetted local guides, and authentic regional hospitality.`,
    engine: "Personalized Match"
  };
}

function renderCostBreakdown(data) {
  const grid = document.getElementById("cost-items-grid");
  const totalBadge = document.getElementById("cost-total-badge");
  const travelersLabel = document.getElementById("cost-travelers-label");
  if (!grid || !totalBadge) return;

  const budget = document.getElementById("ai-budget").value || "moderate";
  const duration = parseInt(document.getElementById("ai-duration").value) || 4;
  const companions = document.getElementById("ai-companions").value || "couple";

  let numPeople = 2;
  if (companions === "solo") numPeople = 1;
  else if (companions === "couple") numPeople = 2;
  else if (companions === "family") numPeople = 4;
  else if (companions === "friends") numPeople = 4;

  let stayRatePerNight = 2500;
  let cabRatePerDay = 2400;
  let guideRatePerDay = 1600;
  let mealRatePerPerson = 750;

  if (budget === "budget") {
    stayRatePerNight = 1400;
    cabRatePerDay = 1600;
    guideRatePerDay = 1200;
    mealRatePerPerson = 450;
  } else if (budget === "luxury") {
    stayRatePerNight = 6500;
    cabRatePerDay = 4000;
    guideRatePerDay = 2800;
    mealRatePerPerson = 1600;
  }

  const numRooms = Math.max(1, Math.ceil(numPeople / 2));
  const nights = Math.max(1, duration - 1);
  const stayCost = stayRatePerNight * nights * numRooms;
  const cabCost = cabRatePerDay * duration;
  const guideCost = guideRatePerDay * Math.max(1, duration - 1);
  const mealsCost = mealRatePerPerson * numPeople * duration;
  const totalCost = stayCost + cabCost + guideCost + mealsCost;

  if (travelersLabel) {
    travelersLabel.textContent = `${duration} days • ${numPeople} ${numPeople === 1 ? "traveler" : "travelers"}`;
  }
  animateCurrencyTotal(totalBadge, totalCost);

  grid.innerHTML = `
    <div class="cost-row">
      <span class="cost-label">Accommodation (${nights} nights, ${numRooms} ${numRooms === 1 ? "room" : "rooms"})</span>
      <span class="cost-val">₹${stayCost.toLocaleString('en-IN')}</span>
    </div>
    <div class="cost-row">
      <span class="cost-label">Private Cab &amp; Transfers</span>
      <span class="cost-val">₹${cabCost.toLocaleString('en-IN')}</span>
    </div>
    <div class="cost-row">
      <span class="cost-label">Certified Local Guide</span>
      <span class="cost-val">₹${guideCost.toLocaleString('en-IN')}</span>
    </div>
    <div class="cost-row">
      <span class="cost-label">Meals &amp; Sightseeing Passes</span>
      <span class="cost-val">₹${mealsCost.toLocaleString('en-IN')}</span>
    </div>
  `;
}

function renderAIResults(data) {
  const enginePill = document.getElementById("ai-engine-pill");
  const narrativeText = document.getElementById("ai-narrative-text");
  const destImg = document.getElementById("primary-dest-img");
  const destName = document.getElementById("primary-dest-name");
  const destRegion = document.getElementById("primary-dest-region");
  const destTagline = document.getElementById("primary-dest-tagline");
  const destSeason = document.getElementById("primary-dest-season");
  const destBudget = document.getElementById("primary-dest-budget");
  const highlightsContainer = document.getElementById("primary-dest-highlights");
  const itineraryList = document.getElementById("itinerary-list");
  const agentsList = document.getElementById("recommended-agents-list");
  const agentCountBadge = document.getElementById("agent-count-badge");
  const altsGrid = document.getElementById("alternatives-grid");

  const primary = data.primary_destination;

  if (enginePill) {
    enginePill.textContent = `Recommended for You • ${primary.state}`;
  }
  narrativeText.innerHTML = escapeHtml(data.ai_narrative).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');

  destImg.src = primary.image_url;
  destImg.alt = primary.name;
  destName.textContent = primary.name;
  destRegion.textContent = `${primary.state} • ${primary.region} India`;
  destTagline.textContent = primary.tagline;
  destSeason.textContent = primary.best_time;
  destBudget.textContent = primary.estimated_budget;

  highlightsContainer.innerHTML = (primary.highlights || [])
    .map(h => `<span class="highlight-pill">${escapeHtml(h)}</span>`)
    .join("");

  itineraryList.innerHTML = (data.suggested_itinerary || [])
    .map(item => `
      <div class="day-box">
        <div class="day-node">${item.day}</div>
        <div class="day-content-card">
          <div class="day-num">Day ${item.day}</div>
          <div class="day-title">${escapeHtml(item.title)}</div>
          <div class="day-desc">${escapeHtml(item.activity)}</div>
          <div class="day-tip">Local Tip: ${escapeHtml(item.tips)}</div>
        </div>
      </div>
    `).join("");
  applyStaggerAnimation(itineraryList, ".day-box");
  initScrollReveal();

  const agents = data.recommended_agents || [];
  agentCountBadge.textContent = `${agents.length} Verified`;

  if (agents.length === 0) {
    agentsList.innerHTML = `<p style="font-size:13px; color:var(--text-muted);">No local guides listed yet for this destination.</p>`;
  } else {
    agentsList.innerHTML = agents.map(agent => renderAgentCardHTML(agent, primary.id)).join("");
    applyStaggerAnimation(agentsList, ".agent-card");
  }

  const alts = data.alternative_destinations || [];
  if (alts.length > 0) {
    altsGrid.innerHTML = alts.map(alt => `
      <div class="dest-item-card" onclick="selectAlternativeDestination('${escapeHtml(alt.id)}')">
        <div class="dest-item-img-wrap">
          <img src="${escapeHtml(alt.image_url)}" alt="${escapeHtml(alt.name)}">
          <span class="dest-item-state-pill">${escapeHtml(alt.state)}</span>
        </div>
        <div class="dest-item-info">
          <div class="dest-item-title">${escapeHtml(alt.name)}</div>
          <div class="dest-item-meta">
            <span>Best: ${escapeHtml(alt.best_time.split('(')[0].trim())}</span>
            <span class="dest-item-guides">${alt.agents_count || 2} Guides</span>
          </div>
        </div>
      </div>
    `).join("");
    applyStaggerAnimation(altsGrid, ".dest-item-card");
    document.getElementById("alternatives-wrapper").style.display = "block";
  } else {
    document.getElementById("alternatives-wrapper").style.display = "none";
  }
}

function renderAgentCardHTML(agent, destinationId) {
  const initials = getInitials(agent.name);
  const avatarBg = getAvatarColor(agent.id || agent.name);
  const safeName = escapeHtml(agent.name);
  const safeAgency = escapeHtml(agent.agency_name);
  const safeBadge = escapeHtml(agent.badge);
  const safeAgentId = escapeHtml(agent.id);
  const safeDestId = escapeHtml(destinationId);

  return `
    <div class="agent-card">
      <div class="agent-top-row">
        <div class="agent-identity">
          <div class="agent-avatar" style="background:${avatarBg};" aria-hidden="true">${initials}</div>
          <div>
            <div class="agent-name-row">
              <span class="agent-name">${safeName}</span>
              <span class="verified-check" title="Verified Local Guide">${ICONS.verified}</span>
            </div>
            <div class="agent-agency">${safeAgency}</div>
          </div>
        </div>
        <span class="agent-badge-pill">${safeBadge}</span>
      </div>

      <div class="agent-rating-row">
        <span class="star-rating">${ICONS.star} ${Number(agent.rating).toFixed(1)}</span>
        <span>(${agent.review_count} reviews)</span>
        <span>•</span>
        <span>${agent.experience_years} yrs experience</span>
      </div>

      <div class="agent-specs">
        ${(agent.specialties || []).map(s => `<span class="spec-chip">${escapeHtml(s)}</span>`).join("")}
      </div>

      <div class="agent-pricing-row">
        <div>
          <div class="price-text">₹${Number(agent.price_starts_from).toLocaleString('en-IN')}</div>
          <div class="price-unit">${escapeHtml(agent.price_unit)}</div>
        </div>
        <div class="agent-actions">
          <button class="btn-contact" data-agent-id="${safeAgentId}" data-dest-id="${safeDestId}" onclick="openEnquiryModalFromBtn(this)">
            Book Trip
          </button>
          <a class="btn-whatsapp-sm" href="https://wa.me/${encodeURIComponent(agent.whatsapp)}?text=${encodeURIComponent(`Namaste ${agent.name}! I found your profile on Travel Hub. Looking to plan an adventure tour.`)}" target="_blank" rel="noopener">
            ${ICONS.whatsapp}
            <span>WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  `;
}

function parseMinBudget(budgetStr) {
  const m = String(budgetStr || "").replace(/,/g, "").match(/(\d{4,6})/);
  return m ? parseInt(m[1], 10) : 20000;
}

function parseMinDays(durStr) {
  const m = String(durStr || "").match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 4;
}

// Explore Tab (Listing Results Page Template)
async function initExploreTab() {
  const pills = document.querySelectorAll(".listing-quick-pills .filter-pill");
  const searchInput = document.getElementById("dest-search-input");
  const sortSelect = document.getElementById("listing-sort-select");
  const tnCheckbox = document.getElementById("filter-tn-only");
  const multiGuideCheckbox = document.getElementById("filter-multi-guides");
  const regionRadios = document.querySelectorAll('input[name="filter-region"]');
  const budgetRadios = document.querySelectorAll('input[name="filter-budget"]');
  const resetBtn = document.getElementById("listing-reset-btn");
  const filterToggle = document.getElementById("listing-filter-toggle");
  const sidebar = document.getElementById("listing-sidebar");

  let activeCat = "all";

  try {
    const res = await fetch(`${API_BASE}/api/destinations`);
    if (res.ok) {
      allDestinations = await res.json();
    } else {
      allDestinations = window.STATIC_DESTINATIONS || [];
    }
  } catch (err) {
    allDestinations = window.STATIC_DESTINATIONS || [];
  }

  const getCheckedValue = (nodeList, fallback = "all") => {
    for (const el of nodeList) {
      if (el.checked) return el.value;
    }
    return fallback;
  };

  const applyBtn = document.getElementById("listing-apply-btn");
  const appliedSidebar = {
    tnOnly: false,
    multiOnly: false,
    region: "all",
    budget: "all",
  };

  const readStagedSidebar = () => ({
    tnOnly: Boolean(tnCheckbox && tnCheckbox.checked),
    multiOnly: Boolean(multiGuideCheckbox && multiGuideCheckbox.checked),
    region: getCheckedValue(regionRadios, "all"),
    budget: getCheckedValue(budgetRadios, "all"),
  });

  const countSelectedFilters = (st) =>
    (st.tnOnly ? 1 : 0) +
    (st.multiOnly ? 1 : 0) +
    (st.region !== "all" ? 1 : 0) +
    (st.budget !== "all" ? 1 : 0);

  const updateApplyBtnState = () => {
    if (!applyBtn) return;
    const staged = readStagedSidebar();
    const hasPending =
      staged.tnOnly !== appliedSidebar.tnOnly ||
      staged.multiOnly !== appliedSidebar.multiOnly ||
      staged.region !== appliedSidebar.region ||
      staged.budget !== appliedSidebar.budget;
    const selCount = countSelectedFilters(staged);
    applyBtn.classList.toggle("has-pending", hasPending);
    applyBtn.textContent = selCount > 0 ? `Apply Filters (${selCount})` : "Apply Filters";
  };

  const applyExploreFilter = () => {
    const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
    const { tnOnly, multiOnly, region, budget } = appliedSidebar;
    const sortBy = sortSelect ? sortSelect.value : "recommended";

    const wishlist = getWishlist();
    let filtered = allDestinations.filter(d => {
      const catMatch =
        activeCat === "all" ||
        (activeCat === "saved"
          ? wishlist.includes(d.id)
          : activeCat === "tamilnadu"
            ? d.state.toLowerCase().includes("tamil nadu")
            : d.category.toLowerCase() === activeCat.toLowerCase());
      if (!catMatch) return false;
      if (tnOnly && !d.state.toLowerCase().includes("tamil nadu")) return false;
      if (multiOnly && Number(d.agents_count || 0) < 2) return false;
      if (region !== "all" && d.region.toLowerCase() !== region.toLowerCase()) return false;

      const minB = parseMinBudget(d.estimated_budget);
      if (budget === "under20" && minB >= 20000) return false;
      if (budget === "under30" && minB >= 30000) return false;
      if (budget === "luxury" && minB < 30000) return false;

      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.state.toLowerCase().includes(q) ||
        d.region.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.tagline.toLowerCase().includes(q) ||
        (d.highlights || []).some(h => h.toLowerCase().includes(q))
      );
    });

    if (sortBy === "budget-asc") {
      filtered = [...filtered].sort((a, b) => parseMinBudget(a.estimated_budget) - parseMinBudget(b.estimated_budget));
    } else if (sortBy === "budget-desc") {
      filtered = [...filtered].sort((a, b) => parseMinBudget(b.estimated_budget) - parseMinBudget(a.estimated_budget));
    } else if (sortBy === "guides-desc") {
      filtered = [...filtered].sort((a, b) => Number(b.agents_count || 0) - Number(a.agents_count || 0));
    } else if (sortBy === "days-asc") {
      filtered = [...filtered].sort((a, b) => parseMinDays(a.ideal_duration) - parseMinDays(b.ideal_duration));
    }

    const subtitle = document.getElementById("listing-count-subtitle");
    if (subtitle) {
      subtitle.textContent = `Showing ${filtered.length} of ${allDestinations.length} verified destinations • 0% platform markup`;
    }

    renderDestinationsGrid(filtered);
  };

  activeExploreFilterFn = applyExploreFilter;
  updateSavedPillCount();
  initCompareEvents();
  updateApplyBtnState();
  applyExploreFilter();

  pills.forEach(pill => {
    pill.addEventListener("click", () => {
      pills.forEach(p => p.classList.remove("active"));
      pill.classList.add("active");
      activeCat = pill.getAttribute("data-cat") || "all";
      if (tnCheckbox && activeCat === "tamilnadu") {
        tnCheckbox.checked = true;
        appliedSidebar.tnOnly = true;
      } else if (tnCheckbox && activeCat === "all") {
        tnCheckbox.checked = false;
        appliedSidebar.tnOnly = false;
      }
      updateApplyBtnState();
      applyExploreFilter();
    });
  });

  if (searchInput) searchInput.addEventListener("input", applyExploreFilter);
  if (sortSelect) sortSelect.addEventListener("change", applyExploreFilter);

  // Sidebar filters stage selections until user taps "Apply Filters"
  if (tnCheckbox) tnCheckbox.addEventListener("change", updateApplyBtnState);
  if (multiGuideCheckbox) multiGuideCheckbox.addEventListener("change", updateApplyBtnState);
  regionRadios.forEach(r => r.addEventListener("change", updateApplyBtnState));
  budgetRadios.forEach(r => r.addEventListener("change", updateApplyBtnState));

  if (applyBtn) {
    applyBtn.addEventListener("click", () => {
      const staged = readStagedSidebar();
      appliedSidebar.tnOnly = staged.tnOnly;
      appliedSidebar.multiOnly = staged.multiOnly;
      appliedSidebar.region = staged.region;
      appliedSidebar.budget = staged.budget;
      updateApplyBtnState();
      applyExploreFilter();

      if (sidebar && sidebar.classList.contains("is-open")) {
        sidebar.classList.remove("is-open");
        if (filterToggle) filterToggle.setAttribute("aria-expanded", "false");
      }
      if (window.innerWidth < 1024) {
        const resultsEl = document.getElementById("all-destinations-grid");
        if (resultsEl) resultsEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      const subtitle = document.getElementById("listing-count-subtitle");
      const msg = subtitle ? subtitle.textContent.split("•")[0].trim() : "Filters applied";
      showToast(msg);
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      activeCat = "all";
      pills.forEach(p => p.classList.toggle("active", p.getAttribute("data-cat") === "all"));
      if (searchInput) searchInput.value = "";
      if (sortSelect) sortSelect.value = "recommended";
      if (tnCheckbox) tnCheckbox.checked = false;
      if (multiGuideCheckbox) multiGuideCheckbox.checked = false;
      regionRadios.forEach(r => { r.checked = r.value === "all"; });
      budgetRadios.forEach(r => { r.checked = r.value === "all"; });
      appliedSidebar.tnOnly = false;
      appliedSidebar.multiOnly = false;
      appliedSidebar.region = "all";
      appliedSidebar.budget = "all";
      updateApplyBtnState();
      applyExploreFilter();
    });
  }

  if (filterToggle && sidebar) {
    filterToggle.addEventListener("click", () => {
      const open = sidebar.classList.toggle("is-open");
      filterToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
}

function renderDestinationsGrid(destinations) {
  const grid = document.getElementById("all-destinations-grid");
  if (!destinations || destinations.length === 0) {
    grid.innerHTML = `<div class="tip-card" style="text-align:center; padding:36px 20px;">
      <strong style="display:block; font-size:16px; color:#0E3B2E; margin-bottom:6px;">No matching places found</strong>
      <p style="font-size:13px; color:var(--text-muted);">Try clearing filters or searching for "Ooty", "Madurai", "Kashmir", or "Beaches".</p>
    </div>`;
    return;
  }

  const agentsPool = (allAgents && allAgents.length > 0) ? allAgents : (window.STATIC_AGENTS || []);
  const wishlist = getWishlist();

  grid.innerHTML = destinations.map(d => {
    const matchingAgent = agentsPool.find(a => a.destination_id === d.id);
    const minBudget = parseMinBudget(d.estimated_budget);
    const highlights = (d.highlights || []).slice(0, 3);
    const isSaved = wishlist.includes(d.id);
    const isCompared = compareIds.includes(d.id);
    const waHref = matchingAgent
      ? `https://wa.me/${encodeURIComponent(matchingAgent.whatsapp)}?text=${encodeURIComponent(`Namaste ${matchingAgent.name}! I saw ${d.name} on Travel Hub and would like a direct quote.`)}`
      : "";

    return `
      <article class="listing-card">
        <div class="listing-card-media" onclick="openPlaceDetail('${escapeHtml(d.id)}')">
          <img src="${escapeHtml(d.image_url)}" alt="${escapeHtml(d.name)}" loading="lazy">
          <span class="dest-item-state-pill">${escapeHtml(d.state)}</span>
          <span class="listing-cat-tag">${escapeHtml(d.category)}</span>
          <button type="button" class="listing-heart-btn ${isSaved ? "saved" : ""}" onclick="event.stopPropagation(); toggleWishlist('${escapeHtml(d.id)}');" aria-label="${isSaved ? "Remove from saved" : "Save place"}">
            ${isSaved ? "&#9829;" : "&#9825;"}
          </button>
        </div>

        <div class="listing-card-body">
          <div class="listing-card-meta-top">
            <span class="listing-region-text">${escapeHtml(d.region)} India &bull; ${escapeHtml(d.ideal_duration)}</span>
            <span class="listing-verified-pill">0% Fee &bull; ${d.agents_count} Guides</span>
          </div>

          <h3 class="listing-card-title" onclick="openPlaceDetail('${escapeHtml(d.id)}')">${escapeHtml(d.name)}</h3>
          <p class="listing-card-desc">${escapeHtml(d.tagline)}</p>

          <div class="listing-highlights">
            ${highlights.map(h => `<span class="spec-chip">${escapeHtml(h)}</span>`).join("")}
          </div>

          <div class="listing-card-foot">
            <span>Best time: <strong style="color:var(--teal);">${escapeHtml(d.best_time)}</strong></span>
            <label class="compare-check-lbl" onclick="event.stopPropagation();">
              <input type="checkbox" ${isCompared ? "checked" : ""} onchange="toggleCompare('${escapeHtml(d.id)}', this)">
              <span>Compare</span>
            </label>
          </div>
        </div>

        <div class="listing-card-price-col">
          <div class="listing-price-block">
            <span class="listing-price-kicker">Direct Est. From</span>
            <strong class="listing-price-val">₹${minBudget.toLocaleString("en-IN")}</strong>
            <span class="listing-price-unit">per person &bull; flexible plan</span>
          </div>

          <div class="listing-card-actions">
            <button type="button" class="btn-primary listing-btn-plan" onclick="openPlaceDetail('${escapeHtml(d.id)}')">
              View Details &rarr;
            </button>
            ${waHref ? `<a class="btn-contact listing-btn-wa" href="${waHref}" target="_blank" rel="noopener">WhatsApp Guide</a>` : ""}
          </div>
        </div>
      </article>
    `;
  }).join("");

  applyStaggerAnimation(grid, ".listing-card");
}

window.selectAlternativeDestination = function(destId) {
  const list = allDestinations.length ? allDestinations : (window.STATIC_DESTINATIONS || []);
  const dest = list.find(d => d.id === destId);
  if (!dest) return;
  document.getElementById("ai-custom-prompt").value = `Trip to ${dest.name} in ${dest.state}`;
  triggerRecommendation(true);
};

let activeDetailDestId = null;

const PACKING_BY_CATEGORY = {
  mountains: ["Thermal inner layers", "Waterproof jacket", "Trekking shoes with grip", "Sunglasses & SPF 50", "Lip balm & moisturizer", "Reusable water bottle"],
  nature: ["Light fleece / hoodie", "Comfortable walking shoes", "Rain poncho / umbrella", "Insect repellent", "Power bank & camera", "Day backpack"],
  beaches: ["Reef-safe sunscreen", "Flip-flops & water shoes", "Quick-dry beachwear", "Dry bag for phone", "Sunglasses & sun hat", "Electrolyte packets"],
  heritage: ["Breathable cotton clothes", "Slip-on shoes for temples", "Sun hat & sunglasses", "Scarf / shawl for shrines", "Reusable bottle", "Small cash for entries"],
  spiritual: ["Modest traditional wear", "Easy slip-on footwear", "Light shawl / stole", "Small padlock for bags", "Hand sanitizer", "Water bottle"],
  northeast: ["Rain jacket & umbrella", "Quick-dry trek clothes", "Non-slip waterproof shoes", "Warm layer for evenings", "Dry pouch for documents", "Headlamp / torch"]
};

window.toggleWishlist = function(destId) {
  const list = getWishlist();
  const idx = list.indexOf(destId);
  if (idx >= 0) {
    list.splice(idx, 1);
    showToast("Removed from Saved Places.");
  } else {
    list.push(destId);
    showToast("Saved to your Wishlist!");
  }
  saveWishlist(list);
  syncPlacePageSaveBtn(destId);
  if (activeExploreFilterFn) activeExploreFilterFn();
};

function syncPlacePageSaveBtn(destId) {
  const btn = document.getElementById("pp-save-btn");
  const icon = document.getElementById("pp-save-icon");
  const lbl = document.getElementById("pp-save-label");
  if (!btn || !destId) return;
  const saved = getWishlist().includes(destId);
  btn.classList.toggle("saved", saved);
  btn.setAttribute("aria-pressed", saved ? "true" : "false");
  if (icon) icon.innerHTML = saved ? "&#9829;" : "&#9825;";
  if (lbl) lbl.textContent = saved ? "Saved" : "Save";
}

function updateCompareBar() {
  const bar = document.getElementById("compare-bar");
  const countEl = document.getElementById("compare-bar-count");
  const namesEl = document.getElementById("compare-bar-names");
  if (!bar) return;
  const exploreActive = document.getElementById("tab-explore")?.classList.contains("active");
  if (!exploreActive || compareIds.length === 0) {
    bar.style.display = "none";
    return;
  }
  const destList = (allDestinations && allDestinations.length) ? allDestinations : (window.STATIC_DESTINATIONS || []);
  const names = compareIds.map(id => (destList.find(d => d.id === id) || {}).name || id);
  if (countEl) countEl.textContent = `${compareIds.length} Selected`;
  if (namesEl) namesEl.textContent = names.join(" • ");
  bar.style.display = "flex";
}

window.toggleCompare = function(destId, checkboxEl) {
  const idx = compareIds.indexOf(destId);
  if (idx >= 0) {
    compareIds.splice(idx, 1);
  } else {
    if (compareIds.length >= 3) {
      if (checkboxEl) checkboxEl.checked = false;
      showToast("You can compare up to 3 places at a time.");
      return;
    }
    compareIds.push(destId);
  }
  updateCompareBar();
};

function openCompareModal() {
  const modal = document.getElementById("compare-modal");
  const wrap = document.getElementById("compare-table-wrap");
  if (!modal || !wrap || compareIds.length === 0) return;
  const destList = (allDestinations && allDestinations.length) ? allDestinations : (window.STATIC_DESTINATIONS || []);
  const items = compareIds.map(id => destList.find(d => d.id === id)).filter(Boolean);
  if (items.length === 0) return;

  const row = (label, fn) => `<tr><th>${label}</th>${items.map(fn).join("")}</tr>`;
  wrap.innerHTML = `
    <table class="compare-table">
      <thead>
        <tr>
          <th>Feature</th>
          ${items.map(d => `<th><div class="compare-col-head"><img src="${escapeHtml(d.image_url)}" alt="${escapeHtml(d.name)}"><span>${escapeHtml(d.name)}</span></div></th>`).join("")}
        </tr>
      </thead>
      <tbody>
        ${row("State / Region", d => `<td>${escapeHtml(d.state)}<br><small style="color:var(--teal);">${escapeHtml(d.region)} India</small></td>`)}
        ${row("Category", d => `<td><span class="spec-chip">${escapeHtml(d.category)}</span></td>`)}
        ${row("Best Time", d => `<td>${escapeHtml(d.best_time)}</td>`)}
        ${row("Ideal Duration", d => `<td>${escapeHtml(d.ideal_duration)}</td>`)}
        ${row("Est. Budget", d => `<td><strong style="color:var(--primary);">₹${parseMinBudget(d.estimated_budget).toLocaleString("en-IN")}+</strong><br><small>${escapeHtml(d.estimated_budget)}</small></td>`)}
        ${row("Verified Guides", d => `<td>${d.agents_count} Local Guides</td>`)}
        ${row("Top Viewpoint", d => `<td>${escapeHtml((d.highlights || [])[0] || "-")}</td>`)}
        ${row("Action", d => `<td><button type="button" class="btn-primary" style="height:36px;font-size:12px;" onclick="document.getElementById('compare-modal').style.display='none'; openPlaceDetail('${escapeHtml(d.id)}');">View Details &rarr;</button></td>`)}
      </tbody>
    </table>
  `;
  modal.style.display = "flex";
}

function initCompareEvents() {
  const clearBtn = document.getElementById("compare-clear-btn");
  const openBtn = document.getElementById("compare-open-btn");
  const closeBtn = document.getElementById("close-compare-btn");
  const modal = document.getElementById("compare-modal");
  if (!openBtn || openBtn.dataset.bound === "1") return;
  openBtn.dataset.bound = "1";

  openBtn.addEventListener("click", openCompareModal);
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      compareIds = [];
      updateCompareBar();
      if (activeExploreFilterFn) activeExploreFilterFn();
    });
  }
  if (closeBtn && modal) closeBtn.addEventListener("click", () => { modal.style.display = "none"; });
  if (modal) modal.addEventListener("click", (e) => { if (e.target === modal) modal.style.display = "none"; });
}

function recalcPlaceEstimate() {
  if (!activeDetailDestId) return;
  const destList = (allDestinations && allDestinations.length) ? allDestinations : (window.STATIC_DESTINATIONS || []);
  const dest = destList.find(d => d.id === activeDetailDestId);
  if (!dest) return;

  const travelers = Math.max(1, Math.min(12, parseInt(document.getElementById("pp-calc-travelers")?.value || "2", 10) || 2));
  const days = Math.max(2, Math.min(10, parseInt(document.getElementById("pp-calc-days")?.value || "4", 10) || 4));
  const tier = document.getElementById("pp-calc-tier")?.value || "moderate";
  const mult = tier === "budget" ? 0.78 : tier === "luxury" ? 1.55 : 1.0;

  const basePerPerson = parseMinBudget(dest.estimated_budget);
  const baseDays = Math.max(2, parseMinDays(dest.ideal_duration));
  const perPersonScaled = Math.round((basePerPerson / baseDays) * days * mult / 100) * 100;
  const total = perPersonScaled * travelers;

  const priceText = `₹${total.toLocaleString("en-IN")}`;
  const priceEl = document.getElementById("pp-confirm-price");
  const mobEl = document.getElementById("pp-mobile-price-val");
  const breakEl = document.getElementById("pp-calc-breakdown");
  if (priceEl) priceEl.textContent = priceText;
  if (mobEl) mobEl.textContent = priceText;
  const tierLabel = tier === "budget" ? "Value" : tier === "luxury" ? "Luxury" : "Comfort";
  if (breakEl) breakEl.textContent = `${travelers} traveler${travelers === 1 ? "" : "s"} • ${days} days • ${tierLabel} (₹${perPersonScaled.toLocaleString("en-IN")}/person)`;
}

function initPlacePageEvents() {
  const backBtn = document.getElementById("pp-back-btn");
  const confirmBtn = document.getElementById("pp-confirm-book-btn");
  const mobileConfirmBtn = document.getElementById("pp-mobile-confirm-btn");
  const customizeBtn = document.getElementById("pp-customize-btn");
  const saveBtn = document.getElementById("pp-save-btn");
  const copyBtn = document.getElementById("pp-copy-link-btn");
  const travIn = document.getElementById("pp-calc-travelers");
  const daysIn = document.getElementById("pp-calc-days");
  const tierSel = document.getElementById("pp-calc-tier");
  if (!backBtn || backBtn.dataset.bound === "1") return;
  backBtn.dataset.bound = "1";

  if (travIn) travIn.addEventListener("input", recalcPlaceEstimate);
  if (daysIn) daysIn.addEventListener("input", recalcPlaceEstimate);
  if (tierSel) tierSel.addEventListener("change", recalcPlaceEstimate);

  if (saveBtn) saveBtn.addEventListener("click", () => { if (activeDetailDestId) window.toggleWishlist(activeDetailDestId); });
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      if (!activeDetailDestId) return;
      const shareUrl = `${window.location.origin}${window.location.pathname}#place=${encodeURIComponent(activeDetailDestId)}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast("Share link copied to clipboard!");
      } catch (e) {
        showToast(shareUrl);
      }
    });
  }

  backBtn.addEventListener("click", () => {
    if (window.location.hash.startsWith("#place=")) {
      try { history.replaceState(null, "", window.location.pathname + window.location.search); } catch (e) {}
    }
    switchTab("tab-explore");
  });

  const handleConfirmAndBook = () => {
    if (!activeDetailDestId) return;
    const destList = (allDestinations && allDestinations.length) ? allDestinations : (window.STATIC_DESTINATIONS || []);
    const dest = destList.find(d => d.id === activeDetailDestId);
    const guideSel = document.getElementById("pp-guide-select");
    const selectedAgentId = guideSel ? guideSel.value : "";
    const agentsPool = (allAgents && allAgents.length > 0) ? allAgents : (window.STATIC_AGENTS || []);
    const agent = agentsPool.find(a => a.id === selectedAgentId) || agentsPool.find(a => a.destination_id === activeDetailDestId);

    if (agent) {
      window.openEnquiryModal(agent.id, activeDetailDestId, agent.name, agent.agency_name, agent.badge);
      const tVal = document.getElementById("pp-calc-travelers")?.value || "2";
      const dVal = document.getElementById("pp-calc-days")?.value || "4";
      const tierVal = document.getElementById("pp-calc-tier")?.value || "moderate";
      const enqTrav = document.getElementById("enq-travelers");
      const enqNotes = document.getElementById("enq-notes");
      if (enqTrav) enqTrav.value = tVal;
      if (enqNotes && !enqNotes.value.includes("Days")) {
        enqNotes.value = `${enqNotes.value}[${dVal} Days • ${tierVal.toUpperCase()} Tier] `.trimStart();
      }
    } else if (dest) {
      window.planDestinationFromDetail(dest.id);
    }
  };

  if (confirmBtn) confirmBtn.addEventListener("click", handleConfirmAndBook);
  if (mobileConfirmBtn) mobileConfirmBtn.addEventListener("click", handleConfirmAndBook);

  if (customizeBtn) {
    customizeBtn.addEventListener("click", () => {
      if (activeDetailDestId) window.planDestinationFromDetail(activeDetailDestId);
    });
  }

  window.addEventListener("popstate", () => {
    if (window.location.hash.startsWith("#place=")) {
      const id = decodeURIComponent(window.location.hash.replace("#place=", ""));
      if (id) window.openPlaceDetail(id, false);
    } else {
      const placeView = document.getElementById("tab-place-detail");
      if (placeView && placeView.classList.contains("active")) {
        switchTab("tab-explore");
      }
    }
  });
}

window.openPlaceDetail = function(destId, pushHash = true) {
  initPlacePageEvents();
  const destList = (allDestinations && allDestinations.length) ? allDestinations : (window.STATIC_DESTINATIONS || []);
  const dest = destList.find(d => d.id === destId);
  if (!dest) return;

  activeDetailDestId = dest.id;

  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  const img = document.getElementById("pp-hero-img");
  if (img) { img.src = dest.image_url; img.alt = dest.name; }

  setText("pp-top-region", `${dest.region} India • 0% Fee`);
  setText("pp-state", dest.state);
  setText("pp-cat", dest.category);
  setText("pp-title", dest.name);
  setText("pp-tagline", dest.tagline);
  setText("pp-best-time", dest.best_time || "Year-round");
  setText("pp-duration", dest.ideal_duration || "3 - 4 Days");
  setText("pp-budget", String(dest.estimated_budget || "").replace(" per person", ""));
  setText("pp-weather", dest.weather_summary || "Pleasant");
  setText("pp-overview", dest.overview || dest.tagline);

  // Sync wishlist + WhatsApp share link
  syncPlacePageSaveBtn(dest.id);
  const waShare = document.getElementById("pp-share-wa-btn");
  if (waShare) {
    const shareUrl = `${window.location.origin}${window.location.pathname}#place=${encodeURIComponent(dest.id)}`;
    waShare.href = `https://wa.me/?text=${encodeURIComponent(`Check out ${dest.name} (${dest.state}) on Travel Hub! View highlights & local guides: ${shareUrl}`)}`;
  }

  // Initialize calculator defaults from destination duration
  const daysInput = document.getElementById("pp-calc-days");
  if (daysInput) daysInput.value = String(parseMinDays(dest.ideal_duration));
  recalcPlaceEstimate();

  // Numbered viewpoints with real Google Maps links
  const highlights = dest.highlights || [];
  setText("pp-vp-count", `${highlights.length} Viewpoints & Maps`);
  const vpEl = document.getElementById("pp-viewpoints-list");
  if (vpEl) {
    vpEl.innerHTML = highlights.map((h, i) => {
      const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h}, ${dest.state}, India`)}`;
      return `
        <div class="pp-viewpoint-card">
          <span class="pp-vp-num">${String(i + 1).padStart(2, "0")}</span>
          <div class="pp-vp-content">
            <strong>${escapeHtml(h)}</strong>
            <small>Best experienced with a verified local guide</small>
            <a class="pp-map-link" href="${mapsUrl}" target="_blank" rel="noopener">Open in Google Maps &rarr;</a>
          </div>
        </div>
      `;
    }).join("");
  }

  // Interactive Packing Checklist saved per destination
  const packKey = `travelhub_packing_${dest.id}`;
  const packItems = PACKING_BY_CATEGORY[dest.category] || PACKING_BY_CATEGORY.heritage;
  let packedSet = new Set();
  try { packedSet = new Set(JSON.parse(localStorage.getItem(packKey) || "[]")); } catch (e) {}
  const packGrid = document.getElementById("pp-packing-list");
  const updatePackCount = () => setText("pp-pack-progress", `${packedSet.size} / ${packItems.length} Packed`);
  if (packGrid) {
    packGrid.innerHTML = packItems.map((item, idx) => `
      <label class="pp-pack-item ${packedSet.has(idx) ? "checked" : ""}">
        <input type="checkbox" data-pack-idx="${idx}" ${packedSet.has(idx) ? "checked" : ""}>
        <span>${escapeHtml(item)}</span>
      </label>
    `).join("");
    packGrid.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener("change", () => {
        const i = Number(cb.getAttribute("data-pack-idx"));
        if (cb.checked) packedSet.add(i); else packedSet.delete(i);
        cb.closest(".pp-pack-item")?.classList.toggle("checked", cb.checked);
        try { localStorage.setItem(packKey, JSON.stringify([...packedSet])); } catch (e) {}
        updatePackCount();
      });
    });
  }
  updatePackCount();

  // Sample route flow right on the full page
  const routeEl = document.getElementById("pp-route-preview");
  if (routeEl) {
    const cityShort = dest.name.split("&")[0].trim();
    const days = [
      { d: 1, t: `Arrival in ${cityShort} & Local Intro`, desc: `Check in, relax, and explore nearby sights and signature food spots around ${cityShort}.` },
      { d: 2, t: highlights[0] || "Main Viewpoints", desc: `Early morning start to enjoy ${highlights.slice(0, 2).join(" and ")} with fewer crowds.` },
      { d: 3, t: highlights[2] || "Culture & Departure", desc: `Discover ${highlights.slice(2, 4).join(" and ") || "local markets & hidden gems"} before heading home.` }
    ];
    routeEl.innerHTML = days.map(item => `
      <div class="day-box">
        <div class="day-node">${item.d}</div>
        <div class="day-content-card">
          <div class="day-num">Day ${item.d}</div>
          <div class="day-title">${escapeHtml(item.t)}</div>
          <p class="day-desc">${escapeHtml(item.desc)}</p>
        </div>
      </div>
    `).join("");
  }

  const agentsPool = (allAgents && allAgents.length > 0) ? allAgents : (window.STATIC_AGENTS || []);
  const destAgents = agentsPool.filter(a => a.destination_id === dest.id);
  setText("pp-guides-count", `${destAgents.length} Verified Guide${destAgents.length === 1 ? "" : "s"} • 0% Fee`);

  // Guide ratings & transparent review highlight cards
  const avgRating = destAgents.length
    ? (destAgents.reduce((s, a) => s + Number(a.rating || 4.8), 0) / destAgents.length).toFixed(2)
    : "4.85";
  const totalReviews = destAgents.reduce((s, a) => s + Number(a.review_count || 0), 0);
  setText("pp-rating-summary", `★ ${avgRating} Avg (${totalReviews} guide reviews)`);
  const revEl = document.getElementById("pp-reviews-list");
  if (revEl) {
    revEl.innerHTML = destAgents.slice(0, 2).map(a => `
      <div class="pp-review-card">
        <div class="pp-review-head">
          <strong>${escapeHtml(a.name)}</strong>
          <span class="txt-green">★ ${Number(a.rating).toFixed(1)}</span>
        </div>
        <p>${escapeHtml(a.bio || `Specialist in ${(a.specialties || []).slice(0, 2).join(", ")}.`)}</p>
        <small>${a.experience_years} yrs experience &bull; ${a.review_count} listed reviews &bull; ${(a.languages || []).join(", ")}</small>
      </div>
    `).join("");
    loadLiveDestinationReviews(dest.id, destAgents);
  }

  const guideSel = document.getElementById("pp-guide-select");
  if (guideSel) {
    if (destAgents.length === 0) {
      guideSel.innerHTML = `<option value="">Any available guide</option>`;
    } else {
      guideSel.innerHTML = destAgents.map(a =>
        `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)} — ₹${Number(a.price_starts_from).toLocaleString("en-IN")} (${Number(a.rating).toFixed(1)}★)</option>`
      ).join("");
    }
  }

  const guidesEl = document.getElementById("pp-guides-list");
  if (guidesEl) {
    guidesEl.innerHTML = destAgents.length
      ? destAgents.map(a => renderAgentCardHTML(a, dest.id)).join("")
      : `<p style="font-size:13px; color:var(--text-muted);">No local guides listed yet for this destination.</p>`;
  }

  if (pushHash) {
    try { history.pushState({ place: dest.id }, "", `#place=${encodeURIComponent(dest.id)}`); } catch (e) {}
  }

  switchTab("tab-place-detail");
};

window.planDestinationFromDetail = function(destId) {
  const list = allDestinations.length ? allDestinations : (window.STATIC_DESTINATIONS || []);
  const dest = list.find(d => d.id === destId);
  if (!dest) return;
  switchTab("tab-planner");
  document.getElementById("ai-custom-prompt").value = `Complete plan for ${dest.name}`;
  triggerRecommendation(true);
};

window.showDestinationDetail = function(destId) {
  window.openPlaceDetail(destId);
};

// Local Guides Directory Tab
async function initAgentsTab() {
  const searchInput = document.getElementById("agent-search-input");

  try {
    const res = await fetch(`${API_BASE}/api/agents`);
    if (res.ok) {
      allAgents = await res.json();
    } else {
      allAgents = window.STATIC_AGENTS || [];
    }
  } catch (err) {
    allAgents = window.STATIC_AGENTS || [];
  }
  renderAllAgents(allAgents);

  searchInput.addEventListener("input", (e) => {
    const query = e.target.value.toLowerCase().trim();
    if (!query) {
      renderAllAgents(allAgents);
      return;
    }
    const filtered = allAgents.filter(a =>
      a.name.toLowerCase().includes(query) ||
      a.destination_name.toLowerCase().includes(query) ||
      a.state.toLowerCase().includes(query) ||
      a.specialties.some(s => s.toLowerCase().includes(query)) ||
      a.badge.toLowerCase().includes(query)
    );
    renderAllAgents(filtered);
  });
}

function renderAllAgents(agents) {
  const list = document.getElementById("all-agents-list");
  if (agents.length === 0) {
    list.innerHTML = `<p style="text-align:center; padding:24px; font-size:13.5px; color:var(--text-muted);">No verified guides found matching your search.</p>`;
    return;
  }
  list.innerHTML = agents.map(a => renderAgentCardHTML(a, a.destination_id)).join("");
  applyStaggerAnimation(list, ".agent-card");
}

// Enquiry Modal handling
function initModal() {
  const modal = document.getElementById("enquiry-modal");
  const closeBtn = document.getElementById("close-modal-btn");
  const form = document.getElementById("enquiry-form");

  closeBtn.addEventListener("click", () => {
    modal.style.display = "none";
  });

  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.style.display = "none";
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const agentId = document.getElementById("enq-agent-id").value;
    const destId = document.getElementById("enq-dest-id").value;
    const name = document.getElementById("enq-name").value;
    const phone = document.getElementById("enq-phone").value;
    const date = document.getElementById("enq-date").value;
    const adults = Math.max(1, parseInt(document.getElementById("enq-travelers").value, 10) || 2);
    const children = Math.max(0, parseInt(document.getElementById("enq-children")?.value || "0", 10) || 0);
    const travelers = adults + children;
    const notes = document.getElementById("enq-notes").value;

    const agentList = (allAgents && allAgents.length > 0) ? allAgents : (window.STATIC_AGENTS || []);
    const destList = (allDestinations && allDestinations.length > 0) ? allDestinations : (window.STATIC_DESTINATIONS || []);
    const agent = agentList.find(a => a.id === agentId) || {};
    const dest = destList.find(d => d.id === destId) || {};
    const destName = dest.name || destId;

    let whatsappUrl = "";
    if (agent.whatsapp) {
      const rawMsg = `Namaste ${agent.name}! I am ${name}. Found your profile on Travel Hub.\nTrip: ${destName}\nTravelers: ${travelers}\nDates: ${date || 'Flexible'}\nNotes: ${notes || 'Looking for quote'}`;
      whatsappUrl = `https://wa.me/${agent.whatsapp}?text=${encodeURIComponent(rawMsg)}`;
    }

    let enquiryId = `ENQ-${Math.floor(1000 + Math.random() * 9000)}`;

    try {
      const headers = { "Content-Type": "application/json" };
      if (userToken) {
        headers["X-User-Token"] = userToken;
      }
      const res = await fetch(`${API_BASE}/api/enquiry`, {
        method: "POST",
        headers: headers,
        body: JSON.stringify({
          agent_id: agentId,
          destination_id: destId,
          traveler_name: name,
          traveler_phone: phone,
          travel_dates: date,
          num_travelers: travelers,
          adults_count: adults,
          children_count: children,
          notes: notes
        })
      });

      if (res.ok) {
        const result = await res.json();
        enquiryId = result.enquiry_id;
        if (result.whatsapp_chat_url) {
          whatsappUrl = result.whatsapp_chat_url;
        }
      }
    } catch (err) {
      console.info("Saved enquiry locally.");
    }

    const localRecord = {
      id: enquiryId,
      destination_id: destId,
      destination_name: destName,
      agent_id: agentId,
      agent_name: agent.name || "Local Guide",
      agency_name: agent.agency_name || "Verified Operator",
      traveler_name: name,
      traveler_phone: phone,
      travel_dates: date || "Flexible",
      num_travelers: travelers,
      adults_count: adults,
      children_count: children,
      notes: notes || "Looking forward to customized packages and quotes.",
      whatsapp_url: whatsappUrl,
      created_at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const existingLeads = getLocalLeads();
    existingLeads.unshift(localRecord);
    setLocalLeads(existingLeads);

    modal.style.display = "none";
    form.reset();
    document.getElementById("enq-travelers").value = "2";
    const enqChildEl = document.getElementById("enq-children");
    if (enqChildEl) enqChildEl.value = "0";
    showToast(`Trip booking saved (${enquiryId}). Opening WhatsApp...`);
    if (userToken) {
      syncUserBookingCount();
    } else {
      refreshPlatformStats();
    }

    if (whatsappUrl) {
      window.open(whatsappUrl, "_blank", "noopener");
    }
  });
}

async function loadLiveDestinationReviews(destId, destAgents) {
  const revEl = document.getElementById("pp-reviews-list");
  if (!revEl) return;
  try {
    const res = await fetch(`${API_BASE}/api/reviews/${encodeURIComponent(destId)}`);
    if (!res.ok) return;
    const data = await res.json();
    const list = Array.isArray(data.reviews) ? data.reviews : [];
    if (!list.length) return;
    const guideCards = (destAgents || []).slice(0, 1).map(a => `
      <div class="pp-review-card">
        <div class="pp-review-head">
          <strong>${escapeHtml(a.name)} (Guide Highlight)</strong>
          <span class="txt-green">★ ${Number(a.rating).toFixed(1)}</span>
        </div>
        <p>${escapeHtml(a.bio || `Specialist in ${(a.specialties || []).slice(0, 2).join(", ")}.`)}</p>
        <small>${a.experience_years} yrs exp &bull; ${(a.languages || []).join(", ")}</small>
      </div>
    `).join("");
    const userCards = list.map(r => `
      <div class="pp-review-card is-verified-review">
        <div class="pp-review-head">
          <strong>${escapeHtml(r.author_name)}</strong>
          <span class="txt-green">${"★".repeat(Math.max(1, Math.min(5, Number(r.rating) || 5)))}</span>
        </div>
        <p>${escapeHtml(r.comment)}</p>
        <small>Verified Traveler Review &bull; ${escapeHtml((r.created_at || "").slice(0, 10))}</small>
      </div>
    `).join("");
    revEl.innerHTML = userCards + guideCards;
    setText("pp-rating-summary", `★ ${Number(data.average_rating || 4.9).toFixed(1)} (${list.length} traveler ${list.length === 1 ? "review" : "reviews"})`);
  } catch (e) {}
}

document.addEventListener("DOMContentLoaded", () => {
  const revForm = document.getElementById("pp-review-form");
  if (!revForm || revForm.dataset.bound === "1") return;
  revForm.dataset.bound = "1";
  revForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeDetailDestId) return;
    const btn = document.getElementById("pp-rev-submit");
    const author_name = document.getElementById("pp-rev-name").value.trim();
    const rating = parseInt(document.getElementById("pp-rev-rating").value, 10) || 5;
    const comment = document.getElementById("pp-rev-comment").value.trim();
    if (!author_name || !comment) return;
    if (btn) { btn.disabled = true; btn.textContent = "Posting..."; }
    try {
      const headers = { "Content-Type": "application/json" };
      if (userToken) headers["X-User-Token"] = userToken;
      const res = await fetch(`${API_BASE}/api/reviews/${encodeURIComponent(activeDetailDestId)}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ author_name, rating, comment })
      });
      if (!res.ok) throw new Error("Could not post review.");
      revForm.reset();
      showToast("Thank you! Your review is live on Travel Hub.");
      const agentsPool = (allAgents && allAgents.length) ? allAgents : (window.STATIC_AGENTS || []);
      const destAgents = agentsPool.filter(a => a.destination_id === activeDetailDestId);
      await loadLiveDestinationReviews(activeDetailDestId, destAgents);
    } catch (err) {
      showToast(err.message);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "Post Review"; }
    }
  });
});

window.openEnquiryModalFromBtn = function(btnEl) {
  const agentId = btnEl.getAttribute("data-agent-id");
  const destId = btnEl.getAttribute("data-dest-id");
  const agentList = (allAgents && allAgents.length > 0) ? allAgents : (window.STATIC_AGENTS || []);
  const agent = agentList.find(a => a.id === agentId);
  if (!agent) return;
  window.openEnquiryModal(agent.id, destId, agent.name, agent.agency_name, agent.badge);
};

window.openEnquiryModal = function(agentId, destId, agentName, agencyName, badge) {
  if (!currentUser) {
    try {
      sessionStorage.setItem(
        PENDING_BOOKING_KEY,
        JSON.stringify({ agentId, destId, agentName, agencyName, badge })
      );
    } catch (err) {
      // Ignore storage quota error
    }
    window.location.href = "./auth.html?mode=register";
    return;
  }

  const modal = document.getElementById("enquiry-modal");
  const preview = document.getElementById("modal-agent-preview");

  document.getElementById("enq-agent-id").value = agentId;
  document.getElementById("enq-dest-id").value = destId || "all";
  document.getElementById("enq-name").value = currentUser.name || "";
  document.getElementById("enq-phone").value = currentUser.phone || "";
  const cfg = SERVICE_CONFIG[currentServiceMode] || SERVICE_CONFIG.holidays;
  const notesEl = document.getElementById("enq-notes");
  if (notesEl && cfg.notePrefix && !notesEl.value.startsWith("[")) {
    notesEl.value = cfg.notePrefix;
  }
  document.getElementById("modal-agent-name").textContent = `Book Trip with ${agentName}`;

  preview.innerHTML = `
    <strong>${escapeHtml(agentName)}</strong> • ${escapeHtml(agencyName)}<br>
    <span style="color:var(--teal); font-weight:600; font-size:12px;">${escapeHtml(badge)}</span>
  `;

  modal.style.display = "flex";
};
