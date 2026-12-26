// Travel Hub Partner — Agent Portal Logic

const API_BASE = window.location.origin;
const AGENT_TOKEN_KEY = "travelhub_agent_token";

let agentToken = localStorage.getItem(AGENT_TOKEN_KEY) || "";
let currentAgent = null;
let agentLeads = [];
let partnerStays = [];
let partnerTransports = [];
let partnerBookings = [];
let activeStatusFilter = "all";
let catalogDestinations = [];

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

function showToast(message) {
  const toast = document.getElementById("toast-notification");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("show");
  setTimeout(() => {
    toast.classList.remove("show");
  }, 3200);
}

document.addEventListener("DOMContentLoaded", async () => {
  initAgentShowcase();
  initAuthTabs();
  initPasswordToggles();
  initAgentPasswordStrength();
  initDashboardTabs();
  initLeadFilters();
  await loadCatalogData();
  initForms();

  if (agentToken) {
    await restoreSession();
  }
});

const AGENT_SHOWCASE_SPOTS = [
  {
    region: "Partner Feature",
    stat: "0% Platform Fee",
    title: "Instant Traveler Lead Pipeline",
    desc: "Receive trip requests directly from travelers, reply on WhatsApp, and update booking statuses in real time."
  },
  {
    region: "Verified Network",
    stat: "11 Indian States",
    title: "Stand Out to High-Intent Travelers",
    desc: "Showcase your govt. credentials, specialty treks, and transparent daily ₹ rates in the Trip Planner."
  },
  {
    region: "Direct Bookings",
    stat: "Live Supabase Sync",
    title: "Your Listings Go Live Instantly",
    desc: "Add rooms, cabs, buses, or guide pricing anytime—changes appear immediately on the Traveler site."
  },
  {
    region: "Built for Guides",
    stat: "4.9★ Avg Rating",
    title: "Keep 100% of Your Earnings",
    desc: "Connect face-to-face over WhatsApp with couples, families, and adventure groups across India."
  }
];

let agentSlideIdx = 0;
let agentSlideTimer = null;

function initAgentShowcase() {
  const slides = document.querySelectorAll("#agent-bg-slides .auth-bg-slide");
  const dots = document.querySelectorAll("#agent-slide-dots .auth-dot");
  if (!slides.length) return;

  function goToSlide(idx) {
    agentSlideIdx = idx % slides.length;
    slides.forEach((s, i) => s.classList.toggle("active", i === agentSlideIdx));
    dots.forEach((d, i) => d.classList.toggle("active", i === agentSlideIdx));

    const spot = AGENT_SHOWCASE_SPOTS[agentSlideIdx];
    const card = document.getElementById("agent-spot-card");
    if (spot && card) {
      card.classList.remove("spot-swap");
      void card.offsetWidth;
      document.getElementById("agent-spot-region").textContent = spot.region;
      document.getElementById("agent-spot-stat").textContent = spot.stat;
      document.getElementById("agent-spot-title").textContent = spot.title;
      document.getElementById("agent-spot-desc").textContent = spot.desc;
      card.classList.add("spot-swap");
    }
  }

  dots.forEach(dot => {
    dot.addEventListener("click", () => {
      const idx = parseInt(dot.getAttribute("data-agent-slide"), 10) || 0;
      goToSlide(idx);
      clearInterval(agentSlideTimer);
      agentSlideTimer = setInterval(() => goToSlide(agentSlideIdx + 1), 4800);
    });
  });

  agentSlideTimer = setInterval(() => goToSlide(agentSlideIdx + 1), 4800);
}

function initPasswordToggles() {
  document.querySelectorAll("[data-toggle-pw]").forEach(btn => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.getAttribute("data-toggle-pw"));
      if (!input) return;
      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      btn.classList.toggle("revealed", isHidden);
    });
  });
}

function initAgentPasswordStrength() {
  const input = document.getElementById("reg-password");
  const bar = document.getElementById("agent-pw-meter-bar");
  const label = document.getElementById("agent-pw-meter-label");
  if (!input || !bar || !label) return;

  input.addEventListener("input", () => {
    const val = input.value;
    let score = 0;
    if (val.length >= 4) score += 1;
    if (val.length >= 7) score += 1;
    if (/[0-9]/.test(val)) score += 1;
    if (/[A-Z!@#$%^&*]/.test(val)) score += 1;

    bar.className = "pw-meter-bar";
    if (!val) {
      bar.style.width = "0%";
      label.textContent = "Use 6+ characters with numbers for stronger security";
    } else if (score <= 1) {
      bar.style.width = "30%";
      bar.classList.add("pw-weak");
      label.textContent = "Weak — add a few more characters";
    } else if (score <= 2) {
      bar.style.width = "65%";
      bar.classList.add("pw-fair");
      label.textContent = "Good — add a number or symbol to strengthen";
    } else {
      bar.style.width = "100%";
      bar.classList.add("pw-strong");
      label.textContent = "Strong password";
    }
  });
}

async function loadCatalogData() {
  try {
    const [destRes, agentRes] = await Promise.all([
      fetch(`${API_BASE}/api/destinations`),
      fetch(`${API_BASE}/api/agents`)
    ]);
    catalogDestinations = destRes.ok ? await destRes.json() : (window.STATIC_DESTINATIONS || []);
    const agents = agentRes.ok ? await agentRes.json() : (window.STATIC_AGENTS || []);
    populateDestinationSelects(catalogDestinations);
    populateQuickAgentSelect(agents);
  } catch (err) {
    catalogDestinations = window.STATIC_DESTINATIONS || [];
    populateDestinationSelects(catalogDestinations);
    populateQuickAgentSelect(window.STATIC_AGENTS || []);
  }
}

function populateDestinationSelects(destinations) {
  const optionsHtml = destinations
    .map(d => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)} (${escapeHtml(d.state)})</option>`)
    .join("");
  const regSelect = document.getElementById("reg-destination");
  const profSelect = document.getElementById("prof-destination");
  const staySelect = document.getElementById("stay-dest");
  if (regSelect) regSelect.innerHTML = optionsHtml;
  if (profSelect) profSelect.innerHTML = optionsHtml;
  if (staySelect) staySelect.innerHTML = optionsHtml;
}

function populateQuickAgentSelect(agents) {
  const select = document.getElementById("login-quick-pick");
  if (!select) return;
  select.innerHTML = `<option value="">Choose a guide to autofill ID...</option>` +
    agents.map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)} — ${escapeHtml(a.destination_name)} (${escapeHtml(a.id)})</option>`).join("");

  select.addEventListener("change", () => {
    if (select.value) {
      document.getElementById("login-identifier").value = select.value;
    }
  });
}

function setAgentAuthMode(mode) {
  const slider = document.getElementById("agent-slider-tabs");
  const tabBtns = document.querySelectorAll("[data-auth-tab]");
  const loginForm = document.getElementById("agent-login-form");
  const regForm = document.getElementById("agent-register-form");
  const heading = document.getElementById("agent-auth-heading");
  const sub = document.getElementById("agent-auth-sub");

  if (slider) slider.setAttribute("data-active", mode);
  tabBtns.forEach(b => {
    const isActive = b.getAttribute("data-auth-tab") === mode;
    b.classList.toggle("active", isActive);
    b.setAttribute("aria-selected", String(isActive));
  });

  if (mode === "register") {
    loginForm.style.display = "none";
    loginForm.classList.remove("active");
    regForm.style.display = "flex";
    void regForm.offsetWidth;
    regForm.classList.add("active");
    if (heading) heading.textContent = "Register Your Business";
    if (sub) sub.textContent = "Join as a Local Guide, Hotel Owner, or Transport Operator — all in one Partner Hub.";
  } else {
    regForm.style.display = "none";
    regForm.classList.remove("active");
    loginForm.style.display = "flex";
    void loginForm.offsetWidth;
    loginForm.classList.add("active");
    if (heading) heading.textContent = "Partner Sign In";
    if (sub) sub.textContent = "One separate portal for Local Guides, Hotel Owners, and Transport Operators.";
  }
}

function initAuthTabs() {
  document.querySelectorAll("[data-auth-tab]").forEach(btn => {
    btn.addEventListener("click", () => {
      setAgentAuthMode(btn.getAttribute("data-auth-tab") || "login");
    });
  });
  document.querySelectorAll("[data-jump-agent]").forEach(btn => {
    btn.addEventListener("click", () => {
      setAgentAuthMode(btn.getAttribute("data-jump-agent") || "login");
    });
  });
}

function initDashboardTabs() {
  const tabBtns = document.querySelectorAll("[data-dash-tab]");
  const panels = {
    leads: document.getElementById("agent-tab-leads"),
    stays: document.getElementById("agent-tab-stays"),
    transports: document.getElementById("agent-tab-transports"),
    profile: document.getElementById("agent-tab-profile"),
  };

  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      tabBtns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const target = btn.getAttribute("data-dash-tab");
      Object.entries(panels).forEach(([key, el]) => {
        if (el) el.style.display = key === target ? "block" : "none";
      });
    });
  });

  const logoutBtn = document.getElementById("agent-logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      localStorage.removeItem(AGENT_TOKEN_KEY);
      agentToken = "";
      currentAgent = null;
      agentLeads = [];
      partnerStays = [];
      partnerTransports = [];
      partnerBookings = [];
      resetAgentAuthCard();
      document.getElementById("agent-dashboard-view").style.display = "none";
      document.getElementById("agent-main-wrap").style.display = "none";
      document.getElementById("agent-top-header").style.display = "none";
      document.getElementById("agent-auth-view").style.display = "grid";
      logoutBtn.style.display = "none";
      showToast("Signed out of Partner Hub.");
    });
  }

  const refreshBtn = document.getElementById("refresh-leads-btn");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", async () => {
      await loadAgentDashboard();
      showToast("Dashboard refreshed.");
    });
  }
}

function getCheckedPartnerTypes(containerId) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return ["guide"];
  const vals = Array.from(wrap.querySelectorAll("input[type='checkbox']:checked")).map(i => i.value);
  return vals.length ? vals : ["guide"];
}

function setCheckedPartnerTypes(containerId, types) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;
  const set = new Set(Array.isArray(types) && types.length ? types : ["guide"]);
  wrap.querySelectorAll("input[type='checkbox']").forEach(cb => {
    cb.checked = set.has(cb.value);
  });
}

function formatPartnerTypesLabel(types) {
  const map = { guide: "Guide", stay: "Hotels & Rooms", transport: "Transports" };
  const list = (Array.isArray(types) && types.length ? types : ["guide"]).map(t => map[t] || t);
  return list.join(" • ");
}

function initLeadFilters() {
  const pills = document.querySelectorAll("#lead-status-filters .filter-pill");
  pills.forEach(pill => {
    pill.addEventListener("click", () => {
      pills.forEach(p => p.classList.remove("active"));
      pill.classList.add("active");
      activeStatusFilter = pill.getAttribute("data-status") || "all";
      renderLeads();
    });
  });
}

function resetAgentAuthCard() {
  const successBox = document.getElementById("agent-auth-success");
  const head = document.getElementById("agent-auth-head");
  const slider = document.getElementById("agent-slider-tabs");
  if (successBox) successBox.style.display = "none";
  if (head) head.style.display = "block";
  if (slider) slider.style.display = "grid";
  setAgentAuthMode("login");
}

function showAgentAuthSuccess(name, isNew) {
  document.getElementById("agent-login-form").style.display = "none";
  document.getElementById("agent-register-form").style.display = "none";
  document.getElementById("agent-slider-tabs").style.display = "none";
  document.getElementById("agent-auth-head").style.display = "none";

  const successBox = document.getElementById("agent-auth-success");
  document.getElementById("agent-success-title").textContent = isNew
    ? `Guide account live, ${name}!`
    : `Welcome back, ${name}!`;
  document.getElementById("agent-success-desc").textContent = "Opening your Partner Portal dashboard...";
  successBox.style.display = "flex";
}

function initForms() {
  const loginForm = document.getElementById("agent-login-form");
  const regForm = document.getElementById("agent-register-form");
  const profForm = document.getElementById("agent-profile-form");

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = document.getElementById("login-error-box");
    errBox.style.display = "none";

    const identifier = document.getElementById("login-identifier").value.trim();
    const password = document.getElementById("login-password").value;
    const btn = document.getElementById("login-submit-btn");
    btn.disabled = true;
    btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>Signing in...</span>`;

    try {
      const res = await fetch(`${API_BASE}/api/agent/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Sign in failed");
      }
      agentToken = data.token;
      localStorage.setItem(AGENT_TOKEN_KEY, agentToken);
      currentAgent = data.agent;
      showAgentAuthSuccess(currentAgent.name, false);
      setTimeout(async () => {
        await enterDashboard();
        showToast(`Welcome back, ${currentAgent.name}!`);
      }, 900);
    } catch (err) {
      errBox.textContent = err.message;
      errBox.style.display = "block";
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<span>Sign In to Portal</span>`;
    }
  });

  regForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = document.getElementById("register-error-box");
    errBox.style.display = "none";

    const specialtiesRaw = document.getElementById("reg-specialties").value.trim();
    const specialties = specialtiesRaw
      ? specialtiesRaw.split(",").map(s => s.trim()).filter(Boolean)
      : ["Local Guided Tours", "Custom Itineraries"];

    const payload = {
      name: document.getElementById("reg-name").value.trim(),
      agency_name: document.getElementById("reg-agency").value.trim(),
      destination_id: document.getElementById("reg-destination").value,
      phone: document.getElementById("reg-phone").value.trim(),
      experience_years: parseInt(document.getElementById("reg-exp").value, 10) || 2,
      price_starts_from: parseInt(document.getElementById("reg-price").value, 10) || 2000,
      price_unit: document.getElementById("reg-unit").value.trim() || "per day (Full Guide Service)",
      specialties,
      bio: document.getElementById("reg-bio").value.trim(),
      partner_types: getCheckedPartnerTypes("reg-partner-types"),
      password: document.getElementById("reg-password").value
    };

    const btn = document.getElementById("register-submit-btn");
    btn.disabled = true;
    btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>Creating account...</span>`;

    try {
      const res = await fetch(`${API_BASE}/api/agent/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Registration failed");
      }
      agentToken = data.token;
      localStorage.setItem(AGENT_TOKEN_KEY, agentToken);
      currentAgent = data.agent;
      showAgentAuthSuccess(currentAgent.name, true);
      setTimeout(async () => {
        await enterDashboard();
        showToast("Guide account created and live on Travel Hub!");
      }, 900);
    } catch (err) {
      errBox.textContent = err.message;
      errBox.style.display = "block";
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<span>Create Guide Account</span>`;
    }
  });

  profForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("save-profile-btn");
    btn.disabled = true;
    btn.textContent = "Saving...";

    const langRaw = document.getElementById("prof-languages").value.trim();
    const specRaw = document.getElementById("prof-specialties").value.trim();
    const newPassword = document.getElementById("prof-new-password").value;

    const payload = {
      name: document.getElementById("prof-name").value.trim(),
      agency_name: document.getElementById("prof-agency").value.trim(),
      destination_id: document.getElementById("prof-destination").value,
      phone: document.getElementById("prof-phone").value.trim(),
      whatsapp: document.getElementById("prof-whatsapp").value.trim(),
      experience_years: parseInt(document.getElementById("prof-exp").value, 10) || 1,
      price_starts_from: parseInt(document.getElementById("prof-price").value, 10) || 2000,
      price_unit: document.getElementById("prof-unit").value.trim(),
      languages: langRaw ? langRaw.split(",").map(s => s.trim()).filter(Boolean) : ["English", "Hindi"],
      specialties: specRaw ? specRaw.split(",").map(s => s.trim()).filter(Boolean) : ["Local Guided Tours"],
      bio: document.getElementById("prof-bio").value.trim(),
      partner_types: getCheckedPartnerTypes("prof-partner-types")
    };
    if (newPassword) {
      payload.new_password = newPassword;
    }

    try {
      const res = await fetch(`${API_BASE}/api/agent/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Agent-Token": agentToken
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Could not save profile");
      }
      currentAgent = data.agent;
      renderAgentHeader();
      document.getElementById("prof-new-password").value = "";
      showToast("Profile updated on Travel Hub!");
    } catch (err) {
      showToast(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Save Profile Changes";
    }
  });

  const deleteBtn = document.getElementById("delete-account-btn");
  if (deleteBtn) {
    deleteBtn.addEventListener("click", async () => {
      if (!currentAgent) return;
      const confirmed = window.confirm(
        `Permanently delete agent account "${currentAgent.name}" (${currentAgent.id}) and its enquiries? This cannot be undone.`
      );
      if (!confirmed) return;

      deleteBtn.disabled = true;
      deleteBtn.textContent = "Deleting...";
      try {
        const res = await fetch(`${API_BASE}/api/agent/profile`, {
          method: "DELETE",
          headers: { "X-Agent-Token": agentToken }
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.detail || "Could not delete account");
        }
        localStorage.removeItem(AGENT_TOKEN_KEY);
        agentToken = "";
        currentAgent = null;
        agentLeads = [];
        resetAgentAuthCard();
        document.getElementById("agent-dashboard-view").style.display = "none";
        document.getElementById("agent-main-wrap").style.display = "none";
        document.getElementById("agent-top-header").style.display = "none";
        document.getElementById("agent-auth-view").style.display = "grid";
        document.getElementById("agent-logout-btn").style.display = "none";
        await loadCatalogData();
        showToast("Agent account deleted.");
      } catch (err) {
        showToast(err.message);
      } finally {
        deleteBtn.disabled = false;
        deleteBtn.textContent = "Delete Agent Account";
      }
    });
  }
  initStayAndTransportForms();
}

async function restoreSession() {
  try {
    await enterDashboard();
  } catch (err) {
    localStorage.removeItem(AGENT_TOKEN_KEY);
    agentToken = "";
  }
}

async function enterDashboard() {
  await loadAgentDashboard();
  document.getElementById("agent-auth-view").style.display = "none";
  document.getElementById("agent-top-header").style.display = "block";
  document.getElementById("agent-main-wrap").style.display = "block";
  document.getElementById("agent-dashboard-view").style.display = "block";
  document.getElementById("agent-logout-btn").style.display = "inline-flex";
}

async function loadAgentDashboard() {
  const headers = { "X-Agent-Token": agentToken };
  const [meRes, leadsRes, staysRes, trnRes, bookingsRes] = await Promise.all([
    fetch(`${API_BASE}/api/agent/me`, { headers }),
    fetch(`${API_BASE}/api/agent/enquiries`, { headers }),
    fetch(`${API_BASE}/api/partner/stays`, { headers }),
    fetch(`${API_BASE}/api/partner/transports`, { headers }),
    fetch(`${API_BASE}/api/partner/bookings`, { headers }),
  ]);

  if (!meRes.ok || !leadsRes.ok) {
    throw new Error("Session expired");
  }

  const meData = await meRes.json();
  currentAgent = meData.agent;
  agentLeads = await leadsRes.json();
  partnerStays = staysRes.ok ? await staysRes.json() : [];
  partnerTransports = trnRes.ok ? await trnRes.json() : [];
  partnerBookings = bookingsRes.ok ? await bookingsRes.json() : [];

  renderAgentHeader();
  renderMetrics(meData.metrics);
  populateProfileForm();
  renderLeads();
  renderPartnerBookings();
  renderPartnerStays();
  renderPartnerTransports();
}

function renderAgentHeader() {
  if (!currentAgent) return;
  const avatar = document.getElementById("dash-avatar");
  avatar.textContent = getInitials(currentAgent.name);
  avatar.style.background = getAvatarColor(currentAgent.id || currentAgent.name);

  document.getElementById("dash-agent-name").textContent = currentAgent.name;
  document.getElementById("dash-agent-badge").textContent = formatPartnerTypesLabel(currentAgent.partner_types);
  document.getElementById("dash-agent-meta").textContent =
    `${currentAgent.agency_name} • ${currentAgent.destination_name} • ID: ${currentAgent.id}`;
}

function animateMetricValue(el, target) {
  if (!el) return;
  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const end = parseInt(target || 0, 10) || 0;
  if (prefersReduced || end === 0) {
    el.textContent = String(end);
    return;
  }
  const start = performance.now();
  const duration = 360;
  function step(now) {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = String(Math.round(end * eased));
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function renderMetrics(metrics) {
  animateMetricValue(document.getElementById("kpi-total"), metrics.total_leads || 0);
  animateMetricValue(document.getElementById("kpi-svc-bookings"), metrics.service_bookings_count || 0);
  animateMetricValue(document.getElementById("kpi-stays"), metrics.stays_count || 0);
  animateMetricValue(document.getElementById("kpi-transports"), metrics.transports_count || 0);

  document.querySelectorAll(".kpi-card").forEach((card, idx) => {
    card.classList.remove("stagger-item");
    void card.offsetWidth;
    card.style.setProperty("--stagger-i", String(idx));
    card.classList.add("stagger-item");
  });
}

function populateProfileForm() {
  if (!currentAgent) return;
  document.getElementById("prof-name").value = currentAgent.name || "";
  document.getElementById("prof-agency").value = currentAgent.agency_name || "";
  document.getElementById("prof-destination").value = currentAgent.destination_id || "";
  document.getElementById("prof-destination").dispatchEvent(new Event("change", { bubbles: true }));
  document.getElementById("prof-exp").value = currentAgent.experience_years || 1;
  document.getElementById("prof-phone").value = currentAgent.phone || "";
  document.getElementById("prof-whatsapp").value = currentAgent.whatsapp || "";
  document.getElementById("prof-price").value = currentAgent.price_starts_from || 2000;
  document.getElementById("prof-unit").value = currentAgent.price_unit || "";
  document.getElementById("prof-languages").value = (currentAgent.languages || []).join(", ");
  document.getElementById("prof-specialties").value = (currentAgent.specialties || []).join(", ");
  document.getElementById("prof-bio").value = currentAgent.bio || "";
  setCheckedPartnerTypes("prof-partner-types", currentAgent.partner_types);
}

function renderLeads() {
  const container = document.getElementById("agent-leads-list");
  const filtered = activeStatusFilter === "all"
    ? agentLeads
    : agentLeads.filter(l => (l.status || "New Lead") === activeStatusFilter);

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="tip-card" style="text-align:center; padding:32px 20px;">
        <h3>No ${activeStatusFilter === "all" ? "" : escapeHtml(activeStatusFilter) + " "}Enquiries Yet</h3>
        <p>When travelers submit an enquiry for your profile on the Traveler site, it will appear here automatically.</p>
      </div>
    `;
    return;
  }

  const statuses = ["New Lead", "Contacted", "Quoted", "Booked", "Archived"];

  container.innerHTML = filtered.map(lead => {
    const phoneDigits = String(lead.traveler_phone || "").replace(/\D/g, "");
    const waDigits = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits;
    const replyMsg = encodeURIComponent(
      `Namaste ${lead.traveler_name}! This is ${currentAgent.name} from ${currentAgent.agency_name} regarding your Travel Hub enquiry (${lead.id}) for ${lead.destination_name}.`
    );
    const currentStatus = lead.status || "New Lead";
    const statusClass = currentStatus.toLowerCase().replace(/\s+/g, "-");

    return `
      <article class="agent-lead-card" data-lead-id="${escapeHtml(lead.id)}">
        <div class="lead-top">
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="lead-id">${escapeHtml(lead.id)}</span>
            <span class="status-pill status-${statusClass}">${escapeHtml(currentStatus)}</span>
          </div>
          <span class="lead-time">${escapeHtml(lead.created_at || "")}</span>
        </div>

        <div class="agent-lead-body">
          <div class="lead-dest">${escapeHtml(lead.destination_name)} • ${escapeHtml(lead.num_travelers)} Travelers</div>
          <div class="lead-traveler">
            <strong>${escapeHtml(lead.traveler_name)}</strong> (${escapeHtml(lead.traveler_phone)}) • Travel Date: ${escapeHtml(lead.travel_dates || "Flexible")}
          </div>
          <p class="agent-lead-note">"${escapeHtml(lead.notes || "No special notes provided.")}"</p>
        </div>

        <div class="agent-lead-controls">
          <select class="form-select lead-status-select" id="status-${escapeHtml(lead.id)}">
            ${statuses.map(s => `<option value="${s}" ${s === currentStatus ? "selected" : ""}>${s}</option>`).join("")}
          </select>
          <input type="text" class="form-input lead-notes-input" id="notes-${escapeHtml(lead.id)}" value="${escapeHtml(lead.agent_notes || "")}" placeholder="Internal note (quote amount, follow-up)...">
          <button type="button" class="btn-contact" onclick="saveLeadUpdate('${escapeHtml(lead.id)}')">Save</button>
          ${waDigits ? `<a class="btn-whatsapp-sm" href="https://wa.me/${waDigits}?text=${replyMsg}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
        </div>
      </article>
    `;
  }).join("");

  container.querySelectorAll(".agent-lead-card").forEach((card, idx) => {
    card.classList.remove("stagger-item");
    void card.offsetWidth;
    card.style.setProperty("--stagger-i", String(Math.min(idx, 10)));
    card.classList.add("stagger-item");
  });
}

window.saveLeadUpdate = async function(enquiryId) {
  const statusEl = document.getElementById(`status-${enquiryId}`);
  const notesEl = document.getElementById(`notes-${enquiryId}`);
  if (!statusEl) return;

  try {
    const res = await fetch(`${API_BASE}/api/agent/enquiries/${encodeURIComponent(enquiryId)}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "X-Agent-Token": agentToken
      },
      body: JSON.stringify({
        status: statusEl.value,
        agent_notes: notesEl ? notesEl.value.trim() : ""
      })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || "Could not update enquiry");
    }
    await loadAgentDashboard();
    showToast(`Updated ${enquiryId} to ${statusEl.value}.`);
  } catch (err) {
    showToast(err.message);
  }
};

// ================= UNIFIED PARTNER STAYS, TRANSPORTS & BOOKINGS =================

function initStayAndTransportForms() {
  const stayForm = document.getElementById("partner-stay-form");
  const stayCancel = document.getElementById("stay-cancel-edit-btn");
  if (stayForm) {
    stayForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const editId = document.getElementById("stay-edit-id").value.trim();
      const btn = document.getElementById("stay-save-btn");
      btn.disabled = true;
      btn.textContent = editId ? "Updating..." : "Publishing...";

      const amenitiesRaw = document.getElementById("stay-amenities").value.trim();
      const payload = {
        dest_id: document.getElementById("stay-dest").value,
        name: document.getElementById("stay-name").value.trim(),
        room_type: document.getElementById("stay-room-type").value.trim(),
        category: document.getElementById("stay-category").value,
        price: parseInt(document.getElementById("stay-price").value, 10) || 2500,
        amenities: amenitiesRaw ? amenitiesRaw.split(",").map(s => s.trim()).filter(Boolean) : ["Free Wi-Fi"],
        image_url: document.getElementById("stay-image-url").value.trim(),
        free_cancel: document.getElementById("stay-free-cancel").checked,
        is_active: document.getElementById("stay-is-active").checked,
      };

      try {
        const url = editId
          ? `${API_BASE}/api/partner/stays/${encodeURIComponent(editId)}`
          : `${API_BASE}/api/partner/stays`;
        const res = await fetch(url, {
          method: editId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json", "X-Agent-Token": agentToken },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Could not save room listing");
        resetStayForm();
        await loadAgentDashboard();
        showToast(editId ? "Room listing updated!" : "Room listing published live on Travel Hub!");
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = document.getElementById("stay-edit-id").value ? "Update Room Listing" : "Publish Room Listing";
      }
    });
  }
  if (stayCancel) stayCancel.addEventListener("click", resetStayForm);

  const trnForm = document.getElementById("partner-transport-form");
  const trnCancel = document.getElementById("trn-cancel-edit-btn");
  if (trnForm) {
    trnForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const editId = document.getElementById("trn-edit-id").value.trim();
      const btn = document.getElementById("trn-save-btn");
      btn.disabled = true;
      btn.textContent = editId ? "Updating..." : "Publishing...";

      const tagsRaw = document.getElementById("trn-tags").value.trim();
      const payload = {
        type: document.getElementById("trn-type").value,
        title: document.getElementById("trn-title").value.trim(),
        provider: (currentAgent && currentAgent.agency_name) || "Travel Hub Partner",
        capacity: document.getElementById("trn-capacity").value.trim(),
        base_price: parseInt(document.getElementById("trn-price").value, 10) || 2200,
        unit_label: document.getElementById("trn-unit").value.trim(),
        rate_note: document.getElementById("trn-rate-note").value.trim(),
        tags: tagsRaw ? tagsRaw.split(",").map(s => s.trim()).filter(Boolean) : ["AC"],
        is_active: document.getElementById("trn-is-active").checked,
      };

      try {
        const url = editId
          ? `${API_BASE}/api/partner/transports/${encodeURIComponent(editId)}`
          : `${API_BASE}/api/partner/transports`;
        const res = await fetch(url, {
          method: editId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json", "X-Agent-Token": agentToken },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Could not save transport listing");
        resetTransportForm();
        await loadAgentDashboard();
        showToast(editId ? "Transport updated!" : "Transport published live on Travel Hub!");
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = document.getElementById("trn-edit-id").value ? "Update Transport" : "Publish Transport";
      }
    });
  }
  if (trnCancel) trnCancel.addEventListener("click", resetTransportForm);
}

function resetStayForm() {
  const form = document.getElementById("partner-stay-form");
  if (form) form.reset();
  document.getElementById("stay-edit-id").value = "";
  document.getElementById("stay-free-cancel").checked = true;
  document.getElementById("stay-is-active").checked = true;
  document.getElementById("stay-form-heading").textContent = "Add a Hotel / Room Listing";
  document.getElementById("stay-save-btn").textContent = "Publish Room Listing";
  document.getElementById("stay-cancel-edit-btn").style.display = "none";
}

function resetTransportForm() {
  const form = document.getElementById("partner-transport-form");
  if (form) form.reset();
  document.getElementById("trn-edit-id").value = "";
  document.getElementById("trn-is-active").checked = true;
  document.getElementById("trn-form-heading").textContent = "Add a Transport Service";
  document.getElementById("trn-save-btn").textContent = "Publish Transport";
  document.getElementById("trn-cancel-edit-btn").style.display = "none";
}

function renderPartnerStays() {
  const container = document.getElementById("partner-stays-list");
  if (!container) return;
  if (!partnerStays.length) {
    container.innerHTML = `<div class="tip-card" style="text-align:center;padding:28px 20px;"><h3>No Hotels or Rooms Listed Yet</h3><p>Use the form above to add your homestay, resort, cottage, or houseboat. It will appear live under Rooms on the Traveler site.</p></div>`;
    return;
  }

  container.innerHTML = partnerStays.map(s => `
    <article class="partner-item-card">
      <div class="partner-item-top">
        <div>
          <span class="status-pill ${s.is_active ? "status-booked" : "status-archived"}">${s.is_active ? "Live" : "Paused"}</span>
          <span class="spec-chip" style="margin-left:6px;text-transform:capitalize;">${escapeHtml(s.category)}</span>
        </div>
        <strong class="partner-item-price">&#8377;${Number(s.price || 0).toLocaleString("en-IN")}/night</strong>
      </div>
      <h4>${escapeHtml(s.name)}</h4>
      <p class="partner-item-sub">${escapeHtml(s.room_type)} &bull; ${escapeHtml(s.city)}, ${escapeHtml(s.state)}</p>
      <div class="partner-item-tags">
        ${(s.amenities || []).map(a => `<span class="st-amenity-chip">${escapeHtml(a)}</span>`).join("")}
      </div>
      <div class="partner-item-actions">
        <button type="button" class="btn-contact" onclick="editPartnerStay('${escapeHtml(s.id)}')">Edit</button>
        <button type="button" class="btn-danger-outline" onclick="deletePartnerStay('${escapeHtml(s.id)}')">Delete</button>
      </div>
    </article>
  `).join("");
}

window.editPartnerStay = function(stayId) {
  const s = partnerStays.find(x => x.id === stayId);
  if (!s) return;
  document.getElementById("stay-edit-id").value = s.id;
  document.getElementById("stay-name").value = s.name || "";
  document.getElementById("stay-room-type").value = s.room_type || "";
  document.getElementById("stay-dest").value = s.dest_id || "";
  document.getElementById("stay-dest").dispatchEvent(new Event("change", { bubbles: true }));
  document.getElementById("stay-category").value = s.category || "boutique";
  document.getElementById("stay-category").dispatchEvent(new Event("change", { bubbles: true }));
  document.getElementById("stay-price").value = s.price || 2500;
  document.getElementById("stay-amenities").value = (s.amenities || []).join(", ");
  document.getElementById("stay-image-url").value = s.image_url || "";
  document.getElementById("stay-free-cancel").checked = !!s.free_cancel;
  document.getElementById("stay-is-active").checked = !!s.is_active;
  document.getElementById("stay-form-heading").textContent = `Editing: ${s.name}`;
  document.getElementById("stay-save-btn").textContent = "Update Room Listing";
  document.getElementById("stay-cancel-edit-btn").style.display = "inline-flex";
  document.getElementById("partner-stay-form").scrollIntoView({ behavior: "smooth", block: "start" });
};

window.deletePartnerStay = async function(stayId) {
  if (!window.confirm("Remove this room listing from Travel Hub?")) return;
  try {
    const res = await fetch(`${API_BASE}/api/partner/stays/${encodeURIComponent(stayId)}`, {
      method: "DELETE",
      headers: { "X-Agent-Token": agentToken },
    });
    if (!res.ok) throw new Error("Could not delete room listing");
    await loadAgentDashboard();
    showToast("Room listing deleted.");
  } catch (err) {
    showToast(err.message);
  }
};

function renderPartnerTransports() {
  const container = document.getElementById("partner-transports-list");
  if (!container) return;
  if (!partnerTransports.length) {
    container.innerHTML = `<div class="tip-card" style="text-align:center;padding:28px 20px;"><h3>No Transports Listed Yet</h3><p>Add your cab, tempo traveller, train assist, or bus service above to show it live under Transports on the Traveler site.</p></div>`;
    return;
  }

  container.innerHTML = partnerTransports.map(t => `
    <article class="partner-item-card">
      <div class="partner-item-top">
        <div>
          <span class="status-pill ${t.is_active ? "status-booked" : "status-archived"}">${t.is_active ? "Live" : "Paused"}</span>
          <span class="spec-chip" style="margin-left:6px;text-transform:capitalize;">${escapeHtml(t.type)}</span>
        </div>
        <strong class="partner-item-price">&#8377;${Number(t.base_price || 0).toLocaleString("en-IN")}</strong>
      </div>
      <h4>${escapeHtml(t.title)}</h4>
      <p class="partner-item-sub">${escapeHtml(t.capacity)} &bull; ${escapeHtml(t.unit_label)}</p>
      <p class="partner-item-note">${escapeHtml(t.rate_note || "")}</p>
      <div class="partner-item-tags">
        ${(t.tags || []).map(tag => `<span class="st-amenity-chip">${escapeHtml(tag)}</span>`).join("")}
      </div>
      <div class="partner-item-actions">
        <button type="button" class="btn-contact" onclick="editPartnerTransport('${escapeHtml(t.id)}')">Edit</button>
        <button type="button" class="btn-danger-outline" onclick="deletePartnerTransport('${escapeHtml(t.id)}')">Delete</button>
      </div>
    </article>
  `).join("");
}

window.editPartnerTransport = function(trnId) {
  const t = partnerTransports.find(x => x.id === trnId);
  if (!t) return;
  document.getElementById("trn-edit-id").value = t.id;
  document.getElementById("trn-type").value = t.type || "cab";
  document.getElementById("trn-type").dispatchEvent(new Event("change", { bubbles: true }));
  document.getElementById("trn-title").value = t.title || "";
  document.getElementById("trn-capacity").value = t.capacity || "";
  document.getElementById("trn-price").value = t.base_price || 2200;
  document.getElementById("trn-unit").value = t.unit_label || "";
  document.getElementById("trn-tags").value = (t.tags || []).join(", ");
  document.getElementById("trn-rate-note").value = t.rate_note || "";
  document.getElementById("trn-is-active").checked = !!t.is_active;
  document.getElementById("trn-form-heading").textContent = `Editing: ${t.title}`;
  document.getElementById("trn-save-btn").textContent = "Update Transport";
  document.getElementById("trn-cancel-edit-btn").style.display = "inline-flex";
  document.getElementById("partner-transport-form").scrollIntoView({ behavior: "smooth", block: "start" });
};

window.deletePartnerTransport = async function(trnId) {
  if (!window.confirm("Remove this transport listing from Travel Hub?")) return;
  try {
    const res = await fetch(`${API_BASE}/api/partner/transports/${encodeURIComponent(trnId)}`, {
      method: "DELETE",
      headers: { "X-Agent-Token": agentToken },
    });
    if (!res.ok) throw new Error("Could not delete transport listing");
    await loadAgentDashboard();
    showToast("Transport listing deleted.");
  } catch (err) {
    showToast(err.message);
  }
};

function renderPartnerBookings() {
  const container = document.getElementById("partner-bookings-list");
  if (!container) return;
  if (!partnerBookings.length) {
    container.innerHTML = `<div class="tip-card" style="text-align:center;padding:24px 20px;"><h3>No Room or Transport Bookings Yet</h3><p>When a traveler books one of your registered Hotels/Rooms or Transports, the request will show up right here.</p></div>`;
    return;
  }

  const statuses = ["Requested", "Confirmed", "Completed", "Cancelled"];
  container.innerHTML = partnerBookings.map(b => {
    const phoneDigits = String(b.customer_phone || "").replace(/\D/g, "");
    const waDigits = phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits;
    const isRoom = b.booking_type === "room";
    const roomNote = b.room_number ? ` Room #: ${b.room_number}.` : "";
    const statusVerb = b.status === "Confirmed" ? "CONFIRMED" : (b.status === "Cancelled" ? "CANCELLED" : (b.status === "Completed" ? "COMPLETED" : "updated"));
    const replyMsg = encodeURIComponent(
      `Namaste ${b.customer_name}! Your Travel Hub ${isRoom ? "Room" : "Transport"} booking (${b.id}) for ${b.item_title} is ${statusVerb}.${roomNote} ${b.provider_phone ? `Contact: ${b.provider_phone}.` : ""}`
    );
    const adultCount = Number(b.adults_count || b.guests || 2);
    const childCount = Number(b.children_count || 0);
    return `
      <article class="agent-lead-card">
        <div class="lead-top">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="lead-id">${escapeHtml(b.id)}</span>
            <span class="spec-chip" style="text-transform:capitalize;">${isRoom ? "Room / Stay" : "Transport"}</span>
            <span class="status-pill status-${String(b.status || "requested").toLowerCase()}">${escapeHtml(b.status || "Requested")}</span>
          </div>
          <span class="lead-time">${escapeHtml(b.created_at || "")}</span>
        </div>
        <div class="agent-lead-body">
          <div class="lead-dest">${escapeHtml(b.item_title)} &bull; &#8377;${Number(b.total_estimate || 0).toLocaleString("en-IN")}</div>
          <div class="lead-traveler">
            <strong>${escapeHtml(b.customer_name)}</strong> (${escapeHtml(b.customer_phone)}) &bull; ${adultCount} Adults, ${childCount} Children &bull; ${escapeHtml(b.from_location ? `${b.from_location} → ` : "")}${escapeHtml(b.destination_name)} &bull; Dates: ${escapeHtml(b.check_in || "Flexible")}${b.check_out ? ` to ${escapeHtml(b.check_out)}` : ""}
          </div>
          <p class="agent-lead-note">${escapeHtml(b.notes || "No special requests.")}</p>
        </div>
        <div class="agent-lead-controls" style="flex-wrap:wrap;">
          <select class="form-select lead-status-select" id="bk-status-${escapeHtml(b.id)}">
            ${statuses.map(s => `<option value="${s}" ${s === b.status ? "selected" : ""}>${s}</option>`).join("")}
          </select>
          ${isRoom ? `<input type="text" class="form-input lead-notes-input" id="bk-room-${escapeHtml(b.id)}" value="${escapeHtml(b.room_number || "")}" placeholder="Room # (e.g., 204)">` : ""}
          <input type="text" class="form-input lead-notes-input" id="bk-phone-${escapeHtml(b.id)}" value="${escapeHtml(b.provider_phone || "")}" placeholder="${isRoom ? "Hotel phone #" : "Driver phone #"}">
          <button type="button" class="btn-contact" onclick="savePartnerBookingStatus('${escapeHtml(b.id)}')">Save</button>
          ${waDigits ? `<a class="btn-whatsapp-sm" href="https://wa.me/${waDigits}?text=${replyMsg}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
        </div>
      </article>
    `;
  }).join("");
}

window.savePartnerBookingStatus = async function(bookingId) {
  const el = document.getElementById(`bk-status-${bookingId}`);
  const roomEl = document.getElementById(`bk-room-${bookingId}`);
  const phoneEl = document.getElementById(`bk-phone-${bookingId}`);
  if (!el) return;
  try {
    const body = { status: el.value };
    if (roomEl) body.room_number = roomEl.value.trim();
    if (phoneEl) body.provider_phone = phoneEl.value.trim();
    const res = await fetch(`${API_BASE}/api/partner/bookings/${encodeURIComponent(bookingId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Agent-Token": agentToken },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Could not update booking");
    await loadAgentDashboard();
    showToast(`Booking ${bookingId} updated (${el.value}).`);
  } catch (err) {
    showToast(err.message);
  }
};
