// Travel Hub — Separate User "My Account" Page Logic

const API_BASE = window.location.origin;
const USER_TOKEN_KEY = "travelhub_user_token";
const LEADS_STORAGE_KEY = "travelhub_leads";
const WISHLIST_STORAGE_KEY = "travelhub_wishlist";
const PACK_PREFIX = "travelhub_packing_";

let userToken = localStorage.getItem(USER_TOKEN_KEY) || "";
let currentUser = null;
let cloudBookings = [];
let toastTimer = null;

document.addEventListener("DOMContentLoaded", () => {
  initTabs();
  initActions();
  loadAccountPage();
});

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showAcctToast(msg) {
  const el = document.getElementById("acct-toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
}

function getWishlistIds() {
  try {
    const arr = JSON.parse(localStorage.getItem(WISHLIST_STORAGE_KEY) || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function setWishlistIds(list) {
  try {
    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {}
}

function getLocalLeads() {
  try {
    const arr = JSON.parse(localStorage.getItem(LEADS_STORAGE_KEY) || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function getDestinations() {
  return Array.isArray(window.STATIC_DESTINATIONS) ? window.STATIC_DESTINATIONS : [];
}

function getPackingEntries() {
  const entries = [];
  const dests = getDestinations();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PACK_PREFIX)) {
        const destId = k.slice(PACK_PREFIX.length);
        let checked = [];
        try { checked = JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) {}
        if (Array.isArray(checked) && checked.length > 0) {
          const dest = dests.find(d => d.id === destId);
          entries.push({
            key: k,
            destId,
            destName: dest ? dest.name : destId,
            state: dest ? dest.state : "India",
            imageUrl: dest ? dest.image_url : "",
            count: checked.length,
            total: 6
          });
        }
      }
    }
  } catch (e) {}
  return entries;
}

function switchTab(tabName) {
  const valid = ["bookings", "saved", "checklists", "profile"];
  const target = valid.includes(tabName) ? tabName : "bookings";

  document.querySelectorAll(".acct-tab-btn").forEach(btn => {
    const active = btn.getAttribute("data-acct-tab") === target;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });

  document.querySelectorAll(".acct-panel").forEach(panel => {
    const active = panel.id === `panel-${target}`;
    panel.style.display = active ? "block" : "none";
    panel.classList.toggle("active", active);
  });

  if (window.location.hash !== `#${target}`) {
    history.replaceState(null, "", `#${target}`);
  }
}

function initTabs() {
  document.querySelectorAll(".acct-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-acct-tab")));
  });
  const initialHash = window.location.hash.replace("#", "").trim().toLowerCase();
  if (["bookings", "saved", "checklists", "profile"].includes(initialHash)) {
    switchTab(initialHash);
  }
}

function initActions() {
  const signOutBtn = document.getElementById("acct-header-signout");
  if (signOutBtn) {
    signOutBtn.addEventListener("click", handleSignOut);
  }

  const profileForm = document.getElementById("acct-profile-form");
  if (profileForm) {
    profileForm.addEventListener("submit", handleProfileSave);
  }

  const clearBtn = document.getElementById("btn-clear-local");
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      if (!confirm("Clear your saved wishlist places and packing checklists on this browser?")) return;
      localStorage.removeItem(WISHLIST_STORAGE_KEY);
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PACK_PREFIX)) toRemove.push(k);
      }
      toRemove.forEach(k => localStorage.removeItem(k));
      renderSaved();
      renderChecklists();
      updateStats();
      showAcctToast("Cleared local wishlist and checklists.");
    });
  }

  const deleteBtn = document.getElementById("btn-delete-account");
  if (deleteBtn) {
    deleteBtn.addEventListener("click", handleDeleteAccount);
  }
}

function handleSignOut() {
  localStorage.removeItem(USER_TOKEN_KEY);
  userToken = "";
  currentUser = null;
  cloudBookings = [];
  renderHeroAndAuthState();
  renderBookings();
  updateStats();
  showAcctToast("Signed out of your Travel Hub account.");
}

async function loadAccountPage() {
  if (userToken) {
    try {
      const meRes = await fetch(`${API_BASE}/api/user/me`, {
        headers: { "X-User-Token": userToken }
      });
      if (meRes.ok) {
        const data = await meRes.json();
        currentUser = data.user;

        const enqRes = await fetch(`${API_BASE}/api/user/enquiries`, {
          headers: { "X-User-Token": userToken }
        });
        if (enqRes.ok) {
          cloudBookings = await enqRes.json();
        }
      } else {
        localStorage.removeItem(USER_TOKEN_KEY);
        userToken = "";
        currentUser = null;
      }
    } catch (e) {
      // Offline fallback: stay gracefully in device view
    }
  }

  renderHeroAndAuthState();
  renderBookings();
  renderSaved();
  renderChecklists();
  updateStats();
}

function renderHeroAndAuthState() {
  const avatar = document.getElementById("acct-avatar");
  const statusPill = document.getElementById("acct-status-pill");
  const memberSince = document.getElementById("acct-member-since");
  const nameEl = document.getElementById("acct-name");
  const metaEl = document.getElementById("acct-meta");
  const heroActions = document.getElementById("acct-hero-actions");
  const headerSignOut = document.getElementById("acct-header-signout");
  const headerSignIn = document.getElementById("acct-header-signin");
  const editorCard = document.getElementById("acct-profile-editor-card");
  const guestCard = document.getElementById("acct-guest-card");
  const dangerZone = document.getElementById("acct-danger-zone");
  const bookingsSub = document.getElementById("bookings-panel-sub");

  if (currentUser) {
    const initials = (currentUser.name || "TH")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(s => s[0].toUpperCase())
      .join("");
    avatar.textContent = initials || "TH";
    statusPill.textContent = "Verified Traveler";
    statusPill.classList.add("is-signed-in");
    const createdDate = currentUser.created_at ? currentUser.created_at.slice(0, 10) : "Active";
    memberSince.textContent = `Member since ${createdDate}`;
    nameEl.textContent = currentUser.name;
    const cityBit = currentUser.home_city ? ` • From ${currentUser.home_city}` : "";
    metaEl.textContent = `${currentUser.email} • ${currentUser.phone}${cityBit}`;
    heroActions.innerHTML = `
      <button type="button" class="btn-contact" id="hero-edit-profile-btn">Edit Profile</button>
      <a href="./#tab-explore" class="btn-primary" style="text-decoration:none;">Plan Next Trip &rarr;</a>
    `;
    document.getElementById("hero-edit-profile-btn")?.addEventListener("click", () => switchTab("profile"));

    headerSignOut.style.display = "inline-flex";
    headerSignIn.style.display = "none";
    editorCard.style.display = "block";
    guestCard.style.display = "none";
    dangerZone.style.display = "flex";
    bookingsSub.textContent = "Synced directly from your Travel Hub cloud account.";

    document.getElementById("prof-name").value = currentUser.name || "";
    document.getElementById("prof-email").value = currentUser.email || "";
    document.getElementById("prof-phone").value = currentUser.phone || "";
    document.getElementById("prof-city").value = currentUser.home_city || "";
    document.getElementById("prof-password").value = "";
  } else {
    avatar.textContent = "TH";
    statusPill.textContent = "Guest Explorer";
    statusPill.classList.remove("is-signed-in");
    memberSince.textContent = "Local browser mode";
    nameEl.textContent = "Traveler Account";
    metaEl.textContent = "Sign in to sync trip bookings across devices, edit your profile, and message guides directly.";
    heroActions.innerHTML = `
      <a href="./auth.html" class="btn-primary" style="text-decoration:none;">Sign In</a>
      <a href="./auth.html?mode=register" class="btn-contact" style="text-decoration:none;">Create Account</a>
    `;
    headerSignOut.style.display = "none";
    headerSignIn.style.display = "inline-flex";
    editorCard.style.display = "none";
    guestCard.style.display = "block";
    dangerZone.style.display = "none";
    bookingsSub.textContent = "Showing enquiries stored on this browser. Sign in to view cloud-synced bookings.";
  }
}

function updateStats() {
  const localLeads = getLocalLeads();
  const bookingCount = currentUser ? cloudBookings.length : localLeads.length;
  const savedCount = getWishlistIds().length;
  const packEntries = getPackingEntries();
  const packedTotal = packEntries.reduce((sum, item) => sum + item.count, 0);

  document.getElementById("stat-bookings").textContent = String(bookingCount);
  document.getElementById("stat-bookings-sub").textContent = currentUser ? "Cloud synced" : "Saved on this browser";
  document.getElementById("stat-saved").textContent = String(savedCount);
  document.getElementById("stat-packed").textContent = String(packedTotal);
  document.getElementById("stat-packed-sub").textContent = packEntries.length
    ? `Across ${packEntries.length} ${packEntries.length === 1 ? "trip" : "trips"}`
    : "Across checklists";
}

function statusPillClass(status) {
  const s = String(status || "New").toLowerCase();
  if (s === "booked" || s === "confirmed" || s === "completed") return "st-green";
  if (s === "contacted" || s === "quoted") return "st-cyan";
  if (s === "cancelled") return "st-danger";
  return "st-purple";
}

function renderBookings() {
  const wrap = document.getElementById("acct-bookings-list");
  if (!wrap) return;
  const list = currentUser ? cloudBookings : getLocalLeads();

  if (!list.length) {
    wrap.innerHTML = `
      <div class="acct-empty-card">
        <h3>No trip bookings yet</h3>
        <p>${currentUser
          ? "Explore destinations across India, view viewpoints, and confirm with a verified local guide directly on WhatsApp."
          : "Sign in to check your synced bookings, or explore destinations to request a free guide quote."}</p>
        <div class="acct-form-actions" style="justify-content:center; margin-top:14px;">
          <a href="./#tab-explore" class="btn-primary" style="text-decoration:none;">Explore Destinations</a>
          ${!currentUser ? `<a href="./auth.html" class="btn-contact" style="text-decoration:none;">Sign In</a>` : ""}
        </div>
      </div>
    `;
    return;
  }

  wrap.innerHTML = list.map(item => {
    const status = item.status || "New";
    const safeUrl = item.whatsapp_url && item.whatsapp_url.startsWith("https://")
      ? item.whatsapp_url
      : "";
    const placeHref = item.destination_id ? `./#place=${encodeURIComponent(item.destination_id)}` : "./#tab-explore";
    return `
      <article class="acct-booking-card">
        <div class="acct-booking-top">
          <div>
            <span class="acct-booking-id">${esc(item.id || "ENQ")}</span>
            <h3>${esc(item.destination_name || item.destination_id || "India Trip")}</h3>
            <p class="acct-booking-guide">Guide: <strong>${esc(item.agent_name || "Local Guide")}</strong> &bull; ${esc(item.agency_name || "Verified Operator")}</p>
          </div>
          <span class="acct-status-tag ${statusPillClass(status)}">${esc(status)}</span>
        </div>

        <div class="acct-booking-meta">
          <span>Dates: <strong>${esc(item.travel_dates || "Flexible")}</strong></span>
          <span>Travelers: <strong>${esc(item.num_travelers || 2)}</strong></span>
          <span>Requested: <strong>${esc((item.created_at || "").slice(0, 10) || "Recent")}</strong></span>
        </div>

        ${item.notes ? `<p class="acct-booking-notes"><strong>Your Notes:</strong> ${esc(item.notes)}</p>` : ""}
        ${item.agent_notes ? `<p class="acct-booking-agent-notes"><strong>Guide Reply:</strong> ${esc(item.agent_notes)}</p>` : ""}

        <div class="acct-booking-actions">
          <a href="${placeHref}" class="btn-contact" style="text-decoration:none;">View Place Page</a>
          ${safeUrl ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener" class="btn-primary" style="text-decoration:none;">Chat on WhatsApp &rarr;</a>` : ""}
        </div>
      </article>
    `;
  }).join("");
}

function renderSaved() {
  const wrap = document.getElementById("acct-saved-grid");
  if (!wrap) return;
  const savedIds = getWishlistIds();
  const dests = getDestinations();
  const savedDests = savedIds
    .map(id => dests.find(d => d.id === id))
    .filter(Boolean);

  if (!savedDests.length) {
    wrap.innerHTML = `
      <div class="acct-empty-card" style="grid-column: 1 / -1;">
        <h3>No saved places yet</h3>
        <p>Tap the heart icon on any destination in Explore or on its Place Page to keep it in your wishlist.</p>
        <div class="acct-form-actions" style="justify-content:center; margin-top:14px;">
          <a href="./#tab-explore" class="btn-primary" style="text-decoration:none;">Browse Places</a>
        </div>
      </div>
    `;
    return;
  }

  wrap.innerHTML = savedDests.map(d => `
    <article class="acct-saved-card">
      <div class="acct-saved-img-wrap">
        <img src="${esc(d.image_url)}" alt="${esc(d.name)}" loading="lazy">
        <span class="acct-saved-state">${esc(d.state)}</span>
        <button type="button" class="acct-remove-wish-btn" data-remove-wish="${esc(d.id)}" title="Remove from wishlist" aria-label="Remove ${esc(d.name)}">&times;</button>
      </div>
      <div class="acct-saved-body">
        <h3>${esc(d.name)}</h3>
        <p>${esc(d.tagline || "")}</p>
        <div class="acct-saved-meta">
          <span>${esc(d.ideal_duration || "3 - 4 Days")}</span>
          <strong>${esc(d.estimated_budget || "Custom budget")}</strong>
        </div>
        <a href="./#place=${encodeURIComponent(d.id)}" class="btn-primary" style="width:100%; justify-content:center; text-decoration:none;">Open Place &amp; Book &rarr;</a>
      </div>
    </article>
  `).join("");

  wrap.querySelectorAll("[data-remove-wish]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-remove-wish");
      const next = getWishlistIds().filter(x => x !== id);
      setWishlistIds(next);
      renderSaved();
      updateStats();
      showAcctToast("Removed from saved places.");
    });
  });
}

function renderChecklists() {
  const wrap = document.getElementById("acct-checklists-grid");
  if (!wrap) return;
  const entries = getPackingEntries();

  if (!entries.length) {
    wrap.innerHTML = `
      <div class="acct-empty-card" style="grid-column: 1 / -1;">
        <h3>No active packing checklists</h3>
        <p>Open any Place Page and tick items in the Smart Packing Checklist to track your progress here.</p>
        <div class="acct-form-actions" style="justify-content:center; margin-top:14px;">
          <a href="./#tab-explore" class="btn-primary" style="text-decoration:none;">Open a Place Page</a>
        </div>
      </div>
    `;
    return;
  }

  wrap.innerHTML = entries.map(e => {
    const pct = Math.min(100, Math.round((e.count / e.total) * 100));
    return `
      <article class="pp-card acct-checklist-card">
        <div class="acct-checklist-head">
          <div>
            <h3>${esc(e.destName)}</h3>
            <span class="acct-control-sub">${esc(e.state)}</span>
          </div>
          <span class="acct-pack-pill">${e.count} / ${e.total} Packed</span>
        </div>
        <div class="acct-progress-track">
          <div class="acct-progress-fill" style="width:${pct}%;"></div>
        </div>
        <div class="acct-booking-actions">
          <a href="./#place=${encodeURIComponent(e.destId)}" class="btn-primary" style="text-decoration:none;">Continue Packing &rarr;</a>
          <button type="button" class="btn-contact" data-reset-pack="${esc(e.key)}">Reset</button>
        </div>
      </article>
    `;
  }).join("");

  wrap.querySelectorAll("[data-reset-pack]").forEach(btn => {
    btn.addEventListener("click", () => {
      const k = btn.getAttribute("data-reset-pack");
      localStorage.removeItem(k);
      renderChecklists();
      updateStats();
      showAcctToast("Checklist reset.");
    });
  });
}

async function handleProfileSave(e) {
  e.preventDefault();
  if (!userToken) return;
  const msg = document.getElementById("prof-msg");
  const btn = document.getElementById("prof-save-btn");
  msg.style.display = "none";
  msg.className = "acct-form-msg";
  btn.disabled = true;
  btn.textContent = "Saving...";

  const payload = {
    name: document.getElementById("prof-name").value.trim(),
    phone: document.getElementById("prof-phone").value.trim(),
    home_city: document.getElementById("prof-city").value.trim()
  };
  const pw = document.getElementById("prof-password").value;
  if (pw) payload.new_password = pw;

  try {
    const res = await fetch(`${API_BASE}/api/user/profile`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-User-Token": userToken
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Could not update profile.");

    currentUser = data.user;
    renderHeroAndAuthState();
    msg.textContent = "Profile saved successfully.";
    msg.classList.add("is-ok");
    msg.style.display = "block";
    showAcctToast("Profile updated!");
  } catch (err) {
    msg.textContent = err.message;
    msg.classList.add("is-err");
    msg.style.display = "block";
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Profile Changes";
  }
}

async function handleDeleteAccount() {
  if (!userToken || !currentUser) return;
  const typed = prompt(`Type DELETE to permanently delete your Travel Hub account (${currentUser.email}) and all cloud trip enquiries:`);
  if (typed !== "DELETE") return;

  try {
    const res = await fetch(`${API_BASE}/api/user/profile`, {
      method: "DELETE",
      headers: { "X-User-Token": userToken }
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.detail || "Could not delete account.");
    }
    localStorage.removeItem(USER_TOKEN_KEY);
    userToken = "";
    currentUser = null;
    cloudBookings = [];
    renderHeroAndAuthState();
    renderBookings();
    updateStats();
    showAcctToast("Your account has been permanently deleted.");
  } catch (err) {
    showAcctToast(err.message);
  }
}
