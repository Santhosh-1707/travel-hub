// Travel Hub — Separate User "My Account" Page Logic

const API_BASE = window.location.origin;
const USER_TOKEN_KEY = "travelhub_user_token";
const LEADS_STORAGE_KEY = "travelhub_leads";
const SVC_BOOKINGS_KEY = "travelhub_service_bookings";
const WISHLIST_STORAGE_KEY = "travelhub_wishlist";
const WALLET_STORAGE_KEY = "travelhub_wallet";
const PACK_PREFIX = "travelhub_packing_";

let userToken = localStorage.getItem(USER_TOKEN_KEY) || "";
let currentUser = null;
let cloudBookings = [];
let cloudServiceBookings = [];
let walletState = { balance: 0, transactions: [] };
let deviceSessions = [];
let toastTimer = null;
let activeReschCtx = null;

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

function getLocalServiceBookings() {
  try {
    const arr = JSON.parse(localStorage.getItem(SVC_BOOKINGS_KEY) || "[]");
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
  const valid = ["bookings", "saved", "wallet", "devices", "checklists", "profile"];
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
  if (["bookings", "saved", "wallet", "devices", "checklists", "profile"].includes(initialHash)) {
    switchTab(initialHash);
  }
}

function getLocalWallet() {
  try {
    const raw = JSON.parse(localStorage.getItem(WALLET_STORAGE_KEY) || "null");
    if (raw && typeof raw.balance === "number" && Array.isArray(raw.transactions)) return raw;
  } catch (e) {}
  return { balance: 0, transactions: [] };
}

function saveLocalWallet(w) {
  try { localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(w)); } catch (e) {}
}

function detectCurrentBrowserDevice() {
  const ua = (navigator.userAgent || "").toLowerCase();
  let deviceType = "desktop";
  if (/ipad|tablet/.test(ua)) deviceType = "tablet";
  else if (/mobile|iphone|android/.test(ua)) deviceType = "mobile";

  let browser = "Web Browser";
  if (ua.includes("edg/")) browser = "Edge";
  else if (ua.includes("opr/") || ua.includes("opera")) browser = "Opera";
  else if (ua.includes("firefox/")) browser = "Firefox";
  else if (ua.includes("chrome/")) browser = "Chrome";
  else if (ua.includes("safari/")) browser = "Safari";

  let osName = "Device";
  if (ua.includes("iphone")) osName = "iPhone (iOS)";
  else if (ua.includes("ipad")) osName = "iPadOS";
  else if (ua.includes("android")) osName = "Android";
  else if (ua.includes("windows")) osName = "Windows";
  else if (ua.includes("mac os x")) osName = "macOS";
  else if (ua.includes("linux")) osName = "Linux";

  return {
    id: "local_current",
    device_name: `${browser} on ${osName}`,
    device_type: deviceType,
    browser,
    os_name: osName,
    ip_address: "This browser",
    created_at: "Current session",
    last_active_at: "Active now",
    is_current: true
  };
}

function initWalletAndDeviceActions() {
  document.querySelectorAll("[data-add-credit]").forEach(btn => {
    btn.addEventListener("click", () => {
      const amt = parseInt(btn.getAttribute("data-add-credit"), 10) || 0;
      if (amt > 0) addWalletCredit(amt, `Quick add demo credits (₹${amt.toLocaleString("en-IN")})`);
    });
  });

  const wForm = document.getElementById("wallet-custom-form");
  if (wForm) {
    wForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const amtEl = document.getElementById("wallet-custom-amount");
      const descEl = document.getElementById("wallet-custom-desc");
      const amt = parseInt(amtEl.value, 10) || 0;
      if (amt <= 0) return;
      await addWalletCredit(amt, descEl.value.trim() || "Added demo travel credits");
      amtEl.value = "";
      descEl.value = "";
    });
  }

  const logoutOthersBtn = document.getElementById("btn-logout-others");
  if (logoutOthersBtn) {
    logoutOthersBtn.addEventListener("click", async () => {
      if (!userToken) return;
      if (!confirm("Log out all other devices signed into your account?")) return;
      try {
        const res = await fetch(`${API_BASE}/api/user/sessions/revoke-others`, {
          method: "POST",
          headers: { "X-User-Token": userToken }
        });
        if (!res.ok) throw new Error("Could not revoke other sessions.");
        const data = await res.json();
        await refreshSessions();
        updateStats();
        showAcctToast(`Logged out ${data.revoked_count || 0} other device(s).`);
      } catch (err) {
        showAcctToast(err.message);
      }
    });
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

  initWalletAndDeviceActions();
  initRescheduleModal();
  initReceiptModal();
}

function initReceiptModal() {
  const modal = document.getElementById("receipt-preview-modal");
  const frame = document.getElementById("receipt-preview-frame");
  if (!modal) return;
  const close = () => { modal.style.display = "none"; };
  document.getElementById("close-receipt-btn")?.addEventListener("click", close);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  document.getElementById("receipt-print-btn")?.addEventListener("click", () => {
    try {
      if (frame && frame.contentWindow) {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      }
    } catch (e) {
      showAcctToast("Use your browser menu → Print → Save as PDF.");
    }
  });
}

function handleSignOut() {
  localStorage.removeItem(USER_TOKEN_KEY);
  userToken = "";
  currentUser = null;
  cloudBookings = [];
  walletState = getLocalWallet();
  deviceSessions = [detectCurrentBrowserDevice()];
  renderHeroAndAuthState();
  renderBookings();
  renderWallet();
  renderDevices();
  updateStats();
  showAcctToast("Signed out of your Travel Hub account.");
}

async function loadAccountPage() {
  walletState = getLocalWallet();
  deviceSessions = [detectCurrentBrowserDevice()];

  if (userToken) {
    try {
      const meRes = await fetch(`${API_BASE}/api/user/me`, {
        headers: { "X-User-Token": userToken }
      });
      if (meRes.ok) {
        const data = await meRes.json();
        currentUser = data.user;

        const [enqRes, svcRes, walRes, sessRes] = await Promise.all([
          fetch(`${API_BASE}/api/user/enquiries`, { headers: { "X-User-Token": userToken } }),
          fetch(`${API_BASE}/api/user/bookings`, { headers: { "X-User-Token": userToken } }),
          fetch(`${API_BASE}/api/user/wallet`, { headers: { "X-User-Token": userToken } }),
          fetch(`${API_BASE}/api/user/sessions`, { headers: { "X-User-Token": userToken } })
        ]);
        if (enqRes.ok) cloudBookings = await enqRes.json();
        if (svcRes.ok) cloudServiceBookings = await svcRes.json();
        if (walRes.ok) walletState = await walRes.json();
        if (sessRes.ok) {
          const sData = await sessRes.json();
          deviceSessions = Array.isArray(sData.sessions) ? sData.sessions : [];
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
  renderWallet();
  renderDevices();
  renderChecklists();
  updateStats();
}

async function refreshSessions() {
  if (!userToken) {
    deviceSessions = [detectCurrentBrowserDevice()];
    renderDevices();
    return;
  }
  const res = await fetch(`${API_BASE}/api/user/sessions`, {
    headers: { "X-User-Token": userToken }
  });
  if (res.ok) {
    const data = await res.json();
    deviceSessions = Array.isArray(data.sessions) ? data.sessions : [];
    renderDevices();
  }
}

async function addWalletCredit(amount, description) {
  if (currentUser && userToken) {
    try {
      const res = await fetch(`${API_BASE}/api/user/wallet/txn`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-User-Token": userToken
        },
        body: JSON.stringify({ txn_type: "credit", amount, description })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not update wallet.");
      walletState = { balance: data.balance || 0, transactions: data.transactions || [] };
      renderWallet();
      updateStats();
      showAcctToast(`Added ₹${amount.toLocaleString("en-IN")} demo credits!`);
    } catch (err) {
      showAcctToast(err.message);
    }
    return;
  }

  const local = getLocalWallet();
  local.balance = (local.balance || 0) + amount;
  local.transactions.unshift({
    id: `TXN-${Math.floor(100000 + Math.random() * 900000)}`,
    txn_type: "credit",
    amount,
    description,
    created_at: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC"
  });
  saveLocalWallet(local);
  walletState = local;
  renderWallet();
  updateStats();
  showAcctToast(`Added ₹${amount.toLocaleString("en-IN")} demo credits (local browser).`);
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
  const localSvc = getLocalServiceBookings();
  const bookingCount = currentUser
    ? (cloudBookings.length + cloudServiceBookings.length)
    : (localLeads.length + localSvc.length);
  const savedCount = getWishlistIds().length;
  const balance = Number(walletState.balance || 0);
  const devicesCount = Math.max(1, deviceSessions.length);

  document.getElementById("stat-bookings").textContent = String(bookingCount);
  document.getElementById("stat-bookings-sub").textContent = currentUser ? "Cloud synced" : "Saved on this browser";
  document.getElementById("stat-saved").textContent = String(savedCount);
  const walletEl = document.getElementById("stat-wallet");
  if (walletEl) walletEl.textContent = `₹${balance.toLocaleString("en-IN")}`;
  const walletSub = document.getElementById("stat-wallet-sub");
  if (walletSub) walletSub.textContent = currentUser ? "Cloud synced credits" : "Demo credits (local)";
  const devEl = document.getElementById("stat-devices");
  if (devEl) devEl.textContent = String(devicesCount);
  const devSub = document.getElementById("stat-devices-sub");
  if (devSub) devSub.textContent = currentUser ? (devicesCount === 1 ? "Active session" : "Active sessions") : "This browser only";
}

function renderWallet() {
  const balEl = document.getElementById("wallet-balance-display");
  const modeNote = document.getElementById("wallet-mode-note");
  const txnSub = document.getElementById("wallet-txn-sub");
  const listEl = document.getElementById("acct-wallet-txns");
  if (!balEl || !listEl) return;

  const balance = Number(walletState.balance || 0);
  const txns = Array.isArray(walletState.transactions) ? walletState.transactions : [];
  balEl.textContent = `₹${balance.toLocaleString("en-IN")}`;
  if (modeNote) {
    modeNote.textContent = currentUser
      ? "Cloud-synced demo travel credits for trip planning. No real money or card is charged."
      : "Stored locally in this browser (Guest Mode). Sign in to sync credits across devices — no real money charged.";
  }
  if (txnSub) {
    txnSub.textContent = `${txns.length} ${txns.length === 1 ? "transaction" : "transactions"}`;
  }

  if (!txns.length) {
    listEl.innerHTML = `<div class="acct-empty-inline">No wallet activity yet. Use the quick buttons above to add demo travel credits.</div>`;
    return;
  }

  listEl.innerHTML = txns.map(t => {
    const isCredit = t.txn_type === "credit";
    return `
      <div class="acct-txn-item">
        <div>
          <strong>${esc(t.description || (isCredit ? "Added credits" : "Used credits"))}</strong>
          <div class="acct-control-sub">${esc(t.id || "TXN")} &bull; ${esc(t.created_at || "")}</div>
        </div>
        <span class="acct-txn-amt ${isCredit ? "is-credit" : "is-debit"}">${isCredit ? "+" : "-"}&#8377;${Number(t.amount || 0).toLocaleString("en-IN")}</span>
      </div>
    `;
  }).join("");
}

function deviceIconSvg(deviceType) {
  if (deviceType === "mobile") {
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect><line x1="12" y1="18" x2="12.01" y2="18"></line></svg>`;
  }
  if (deviceType === "tablet") {
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2" ry="2"></rect><line x1="12" y1="18" x2="12.01" y2="18"></line></svg>`;
  }
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>`;
}

function renderDevices() {
  const wrap = document.getElementById("acct-devices-list");
  const sub = document.getElementById("devices-panel-sub");
  const logoutOthersBtn = document.getElementById("btn-logout-others");
  if (!wrap) return;

  const list = deviceSessions.length ? deviceSessions : [detectCurrentBrowserDevice()];
  const hasOthers = Boolean(currentUser && list.some(s => !s.is_current));
  if (logoutOthersBtn) logoutOthersBtn.style.display = hasOthers ? "inline-flex" : "none";
  if (sub) {
    sub.textContent = currentUser
      ? "Review every browser and phone signed into your Travel Hub account and log out any unfamiliar device."
      : "Showing this browser session in Guest Mode. Sign in to track and remotely log out all your devices.";
  }

  wrap.innerHTML = list.map(s => `
    <article class="acct-device-card ${s.is_current ? "is-current" : ""}">
      <div class="acct-device-left">
        <div class="acct-device-icon" aria-hidden="true">${deviceIconSvg(s.device_type)}</div>
        <div>
          <div class="acct-device-title-row">
            <h3>${esc(s.device_name || "Web Browser")}</h3>
            ${s.is_current ? `<span class="acct-this-device-pill">This Device</span>` : ""}
          </div>
          <div class="acct-control-sub">
            IP: ${esc(s.ip_address || "Local")} &bull; Last active: ${esc(s.last_active_at || "Active now")}
          </div>
          <div class="acct-control-sub">Signed in: ${esc(s.created_at || "Current session")}</div>
        </div>
      </div>
      <div class="acct-device-actions">
        ${currentUser && !s.is_current
          ? `<button type="button" class="acct-danger-btn" data-revoke-session="${esc(s.id)}">Log Out</button>`
          : (currentUser && s.is_current
              ? `<span class="acct-control-sub">Current session</span>`
              : `<a href="./auth.html" class="btn-contact" style="text-decoration:none;">Sign In to Sync</a>`)
        }
      </div>
    </article>
  `).join("");

  wrap.querySelectorAll("[data-revoke-session]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const sid = btn.getAttribute("data-revoke-session");
      if (!sid || !userToken) return;
      btn.disabled = true;
      btn.textContent = "Logging out...";
      try {
        const res = await fetch(`${API_BASE}/api/user/sessions/${encodeURIComponent(sid)}`, {
          method: "DELETE",
          headers: { "X-User-Token": userToken }
        });
        if (!res.ok) throw new Error("Failed to revoke device session.");
        await refreshSessions();
        updateStats();
        showAcctToast("Device logged out successfully.");
      } catch (err) {
        showAcctToast(err.message);
        btn.disabled = false;
        btn.textContent = "Log Out";
      }
    });
  });
}

function statusPillClass(status) {
  const s = String(status || "New").toLowerCase();
  if (s === "booked" || s === "confirmed" || s === "completed") return "st-green";
  if (s === "contacted" || s === "quoted") return "st-cyan";
  if (s === "cancelled" || s === "archived") return "st-danger";
  return "st-purple";
}

function saveLocalLeads(list) {
  try { localStorage.setItem(LEADS_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
}

function saveLocalServiceBookings(list) {
  try { localStorage.setItem(SVC_BOOKINGS_KEY, JSON.stringify(list)); } catch (e) {}
}

function initRescheduleModal() {
  const modal = document.getElementById("reschedule-modal");
  if (!modal) return;
  const close = () => { modal.style.display = "none"; activeReschCtx = null; };
  document.getElementById("close-resch-btn")?.addEventListener("click", close);
  document.getElementById("cancel-resch-btn")?.addEventListener("click", close);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });

  document.getElementById("reschedule-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeReschCtx) return;
    const { kind, id } = activeReschCtx;
    const d1 = document.getElementById("resch-date-1").value.trim();
    const d2 = document.getElementById("resch-date-2").value.trim();
    const guests = Math.max(1, parseInt(document.getElementById("resch-guests").value || "2", 10));
    const notes = document.getElementById("resch-notes").value.trim();
    const btn = document.getElementById("save-resch-btn");
    btn.disabled = true;
    btn.textContent = "Saving...";

    try {
      if (currentUser && userToken) {
        const url = kind === "service"
          ? `${API_BASE}/api/user/bookings/${encodeURIComponent(id)}`
          : `${API_BASE}/api/user/enquiries/${encodeURIComponent(id)}`;
        const body = kind === "service"
          ? { action: "reschedule", check_in: d1, check_out: d2, guests, notes }
          : { action: "reschedule", travel_dates: d1, num_travelers: guests, notes };
        const res = await fetch(url, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", "X-User-Token": userToken },
          body: JSON.stringify(body)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Could not reschedule booking.");
        if (kind === "service") {
          cloudServiceBookings = cloudServiceBookings.map(x => x.id === id ? data.booking : x);
        } else {
          cloudBookings = cloudBookings.map(x => x.id === id ? data.enquiry : x);
        }
      } else {
        if (kind === "service") {
          const list = getLocalServiceBookings().map(x =>
            x.id === id ? { ...x, check_in: d1, check_out: d2, guests, notes, status: x.status === "Cancelled" ? "Requested" : (x.status || "Requested") } : x
          );
          saveLocalServiceBookings(list);
        } else {
          const list = getLocalLeads().map(x =>
            x.id === id ? { ...x, travel_dates: d1, num_travelers: guests, notes, status: x.status === "Cancelled" ? "New Lead" : (x.status || "New Lead") } : x
          );
          saveLocalLeads(list);
        }
      }
      renderBookings();
      close();
      showAcctToast(`Booking ${id} rescheduled!`);
    } catch (err) {
      showAcctToast(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Save Changes";
    }
  });
}

window.openRescheduleModal = function (kind, id) {
  const modal = document.getElementById("reschedule-modal");
  if (!modal) return;
  const list = kind === "service"
    ? (currentUser ? cloudServiceBookings : getLocalServiceBookings())
    : (currentUser ? cloudBookings : getLocalLeads());
  const item = list.find(x => x.id === id);
  if (!item) return;

  activeReschCtx = { kind, id };
  const isRoom = kind === "service" && item.booking_type === "room";
  document.getElementById("resch-modal-title").textContent = "Reschedule Booking";
  document.getElementById("resch-modal-subtitle").textContent = `${item.id} — ${kind === "service" ? item.item_title : item.destination_name}`;

  const d1Input = document.getElementById("resch-date-1");
  const d1Lbl = document.getElementById("resch-date-1-lbl");
  const d2Wrap = document.getElementById("resch-date-2-wrap");
  const d2Input = document.getElementById("resch-date-2");
  if (kind === "service") {
    d1Lbl.textContent = isRoom ? "Check-In Date *" : "Journey Date *";
    d1Input.type = "date";
    d1Input.value = (item.check_in || "").slice(0, 10);
    d2Wrap.style.display = isRoom ? "block" : "none";
    d2Input.value = (item.check_out || "").slice(0, 10);
    document.getElementById("resch-guests").value = item.guests || 2;
  } else {
    d1Lbl.textContent = "Travel Dates *";
    d1Input.type = "text";
    d1Input.value = item.travel_dates || "";
    d2Wrap.style.display = "none";
    d2Input.value = "";
    document.getElementById("resch-guests").value = item.num_travelers || 2;
  }
  document.getElementById("resch-notes").value = item.notes || "";
  modal.style.display = "flex";
};

window.cancelAccountBooking = async function (kind, id) {
  if (!confirm(`Cancel booking ${id}? You can reschedule it later anytime.`)) return;
  try {
    if (currentUser && userToken) {
      const url = kind === "service"
        ? `${API_BASE}/api/user/bookings/${encodeURIComponent(id)}`
        : `${API_BASE}/api/user/enquiries/${encodeURIComponent(id)}`;
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-User-Token": userToken },
        body: JSON.stringify({ action: "cancel" })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not cancel booking.");
      if (kind === "service") {
        cloudServiceBookings = cloudServiceBookings.map(x => x.id === id ? data.booking : x);
      } else {
        cloudBookings = cloudBookings.map(x => x.id === id ? data.enquiry : x);
      }
    } else {
      if (kind === "service") {
        saveLocalServiceBookings(getLocalServiceBookings().map(x => x.id === id ? { ...x, status: "Cancelled" } : x));
      } else {
        saveLocalLeads(getLocalLeads().map(x => x.id === id ? { ...x, status: "Cancelled" } : x));
      }
    }
    renderBookings();
    showAcctToast(`Booking ${id} cancelled.`);
  } catch (err) {
    showAcctToast(err.message);
  }
};

window.printBookingReceipt = function (kind, id) {
  const list = kind === "service"
    ? (currentUser ? cloudServiceBookings : getLocalServiceBookings())
    : (currentUser ? cloudBookings : getLocalLeads());
  const item = list.find(x => x.id === id);
  if (!item) return;

  const isSvc = kind === "service";
  const serviceKindLabel = isSvc
    ? (item.booking_type === "room" ? "Hotel / Room Reservation" : "Transport Reservation")
    : "Local Guide Trip Itinerary";
  const title = isSvc ? (item.item_title || "Service Booking") : (item.destination_name || "India Trip Itinerary");
  const providerName = isSvc
    ? (item.provider_name || "Travel Hub Verified Partner")
    : `${item.agent_name || "Verified Local Guide"}`;
  const providerSub = isSvc
    ? `${item.from_location ? `${item.from_location} → ` : ""}${item.destination_name || "India"}`
    : `${item.agency_name || "Verified Operator"} • ${item.destination_name || "India"}`;
  const dates = isSvc
    ? (item.check_in ? (item.check_out ? `${item.check_in} to ${item.check_out}` : item.check_in) : "Flexible")
    : (item.travel_dates || "Flexible");
  const guests = isSvc ? (item.guests || 2) : (item.num_travelers || 2);
  const amountNum = Number(item.total_estimate || 0);
  const amount = isSvc && amountNum > 0 ? `₹${amountNum.toLocaleString("en-IN")}` : "Quoted Directly";
  const customer = isSvc
    ? (item.customer_name || (currentUser && currentUser.name) || "Traveler")
    : (item.traveler_name || (currentUser && currentUser.name) || "Traveler");
  const phone = isSvc
    ? (item.customer_phone || (currentUser && currentUser.phone) || "—")
    : (item.traveler_phone || (currentUser && currentUser.phone) || "—");
  const email = (currentUser && currentUser.email) ? currentUser.email : "Guest / Direct Booking";
  const status = String(item.status || (isSvc ? "Requested" : "New Lead")).toUpperCase();
  const isCancelled = status === "CANCELLED";
  const statusBg = isCancelled ? "#FEF2F2" : (status === "CONFIRMED" || status === "BOOKED" || status === "COMPLETED" ? "#ECFDF5" : "#F4EFE4");
  const statusFg = isCancelled ? "#991B1B" : (status === "CONFIRMED" || status === "BOOKED" || status === "COMPLETED" ? "#065F46" : "#0E3B2E");
  const statusBd = isCancelled ? "#FCA5A5" : (status === "CONFIRMED" || status === "BOOKED" || status === "COMPLETED" ? "#6EE7B7" : "#C59B27");
  const issuedOn = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  const logoUrl = `${window.location.origin}${window.location.pathname.replace(/account\.html.*$/, "")}logo.png`;

  const dests = getDestinations();
  const matchedDest = !isSvc && item.destination_id ? dests.find(d => d.id === item.destination_id) : null;
  const highlightsHtml = matchedDest && Array.isArray(matchedDest.highlights) && matchedDest.highlights.length
    ? `<div class="itinerary-box">
        <div class="section-lbl">Planned Viewpoints &amp; Key Highlights</div>
        <div class="hl-grid">${matchedDest.highlights.map(h => `<div class="hl-item">&#10003; ${esc(h)}</div>`).join("")}</div>
      </div>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Travel Hub Official Receipt — ${esc(item.id)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body {
    margin: 0;
    padding: 24px 16px 40px;
    background: #EFEADF;
    color: #0E3B2E;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
  }
  .toolbar {
    max-width: 794px;
    margin: 0 auto 14px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  .toolbar-note { font-size: 13px; color: #344C44; font-weight: 500; }
  .tb-actions { display: flex; gap: 8px; }
  .btn-print {
    background: #0E3B2E; color: #FFFFFF; border: 1px solid #0E3B2E;
    border-radius: 9px; padding: 9px 18px; font-size: 13px; font-weight: 600; cursor: pointer;
  }
  .btn-close {
    background: #FFFFFF; color: #0E3B2E; border: 1px solid #CFC6B0;
    border-radius: 9px; padding: 9px 14px; font-size: 13px; font-weight: 600; cursor: pointer;
  }
  .sheet {
    position: relative;
    max-width: 794px;
    margin: 0 auto;
    background: #FFFFFF;
    border: 1px solid #D5CCBA;
    border-radius: 10px;
    overflow: hidden;
    box-shadow: 0 18px 46px rgba(14, 59, 46, 0.14);
  }
  /* Subtle repeating diagonal Travel Hub watermark background */
  .watermark-tile {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 1;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='160' viewBox='0 0 260 160'%3E%3Ctext x='130' y='88' text-anchor='middle' transform='rotate(-28 130 80)' fill='%230E3B2E' fill-opacity='0.045' font-family='Georgia, serif' font-weight='700' font-size='22' letter-spacing='4'%3ETRAVEL HUB%3C/text%3E%3C/svg%3E");
    background-repeat: repeat;
  }
  /* Center hero watermark crest */
  .watermark-center {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%) rotate(-30deg);
    pointer-events: none;
    z-index: 1;
    text-align: center;
    opacity: 0.065;
    white-space: nowrap;
    user-select: none;
  }
  .watermark-center .wm-main {
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 74px;
    font-weight: 700;
    letter-spacing: 10px;
    color: #0E3B2E;
    line-height: 1;
  }
  .watermark-center .wm-sub {
    margin-top: 8px;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 6px;
    color: #8A6A12;
    text-transform: uppercase;
  }
  .accent-top { height: 7px; background: linear-gradient(90deg, #0E3B2E 0%, #0E3B2E 68%, #C59B27 68%, #C59B27 100%); position: relative; z-index: 2; }
  .inner { position: relative; z-index: 2; padding: 30px 36px 28px; }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    padding-bottom: 18px;
    border-bottom: 2px solid #C59B27;
  }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand img { width: 52px; height: 52px; object-fit: contain; border-radius: 10px; background: #FAF8F2; border: 1px solid #E5DEC9; padding: 3px; }
  .brand-name { font-family: Georgia, 'Times New Roman', serif; font-size: 26px; font-weight: 700; color: #0E3B2E; letter-spacing: 0.5px; line-height: 1.05; }
  .brand-name span { color: #C59B27; }
  .brand-tag { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.14em; color: #526860; font-weight: 700; margin-top: 3px; }
  .doc-meta { text-align: right; }
  .doc-kicker { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.14em; color: #8A6A12; font-weight: 700; }
  .doc-id { font-family: Georgia, serif; font-size: 18px; font-weight: 700; color: #0E3B2E; margin: 2px 0 6px; }
  .status-pill {
    display: inline-block;
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 10.5px;
    font-weight: 800;
    letter-spacing: 0.08em;
    background: ${statusBg};
    color: ${statusFg};
    border: 1px solid ${statusBd};
  }
  .meta-strip {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin: 18px 0;
    background: #FAF8F2;
    border: 1px solid #E5DEC9;
    border-radius: 8px;
    padding: 11px 16px;
  }
  .meta-cell .lbl { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.09em; color: #8A6A12; font-weight: 700; }
  .meta-cell .val { font-size: 12.5px; font-weight: 700; color: #0E3B2E; margin-top: 2px; }
  .parties {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
    margin-bottom: 20px;
  }
  .party-box {
    border: 1px solid #E5DEC9;
    border-radius: 8px;
    padding: 12px 15px;
    background: rgba(255, 255, 255, 0.85);
  }
  .section-lbl { font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; color: #8A6A12; font-weight: 700; margin-bottom: 5px; }
  .party-name { font-family: Georgia, serif; font-size: 15.5px; font-weight: 700; color: #0E3B2E; margin: 0 0 3px; }
  .party-line { font-size: 12px; color: #465D55; margin: 2px 0; line-height: 1.4; }
  table.summary {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 18px;
    border: 1px solid #DDD6C4;
  }
  table.summary thead th {
    background: #F4EFE4;
    color: #0E3B2E;
    font-size: 10.5px;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    font-weight: 700;
    padding: 10px 12px;
    text-align: left;
    border-bottom: 1.5px solid #C59B27;
  }
  table.summary thead th.num, table.summary tbody td.num { text-align: right; white-space: nowrap; }
  table.summary tbody td {
    padding: 12px;
    font-size: 12.5px;
    color: #2E423B;
    border-bottom: 1px solid #EFEADF;
    vertical-align: top;
    background: rgba(255, 255, 255, 0.82);
  }
  table.summary tbody td strong { color: #0E3B2E; font-size: 13.5px; display: block; margin-bottom: 2px; }
  table.summary tbody tr.total-row td {
    background: #F4EFE4;
    border-bottom: none;
    border-top: 1.5px solid #0E3B2E;
    font-weight: 700;
    color: #0E3B2E;
    font-size: 14px;
    padding: 13px 12px;
  }
  table.summary tbody tr.total-row td.num { font-family: Georgia, serif; font-size: 18px; }
  .itinerary-box, .notes-box {
    border: 1px solid #E5DEC9;
    border-radius: 8px;
    padding: 12px 15px;
    margin-bottom: 14px;
    background: rgba(250, 248, 242, 0.86);
  }
  .hl-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 14px; font-size: 12px; color: #2E423B; margin-top: 4px; }
  .notes-text { margin: 0; font-size: 12px; color: #2E423B; line-height: 1.5; }
  .sign-footer {
    margin-top: 22px;
    padding-top: 16px;
    border-top: 1px dashed #CFC6B0;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 18px;
  }
  .seal {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    border: 1.5px solid #0E3B2E;
    border-radius: 8px;
    padding: 8px 12px;
    background: rgba(250, 248, 242, 0.9);
  }
  .seal-mark {
    width: 30px; height: 30px; border-radius: 50%;
    border: 1.5px solid #C59B27; display: flex; align-items: center; justify-content: center;
    font-family: Georgia, serif; font-size: 11px; font-weight: 700; color: #0E3B2E; background: #FFFFFF;
  }
  .seal-txt strong { display: block; font-size: 10.5px; letter-spacing: 0.08em; text-transform: uppercase; color: #0E3B2E; }
  .seal-txt span { font-size: 10px; color: #526860; }
  .sig-block { text-align: right; }
  .sig-line { font-family: Georgia, serif; font-style: italic; font-size: 17px; color: #0E3B2E; padding-bottom: 3px; border-bottom: 1px solid #8A6A12; display: inline-block; min-width: 180px; }
  .sig-cap { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #526860; margin-top: 4px; font-weight: 600; }
  .disclaimer {
    margin-top: 16px;
    font-size: 10.5px;
    color: #5C7069;
    text-align: center;
    line-height: 1.45;
  }
  .accent-bottom { height: 5px; background: #0E3B2E; position: relative; z-index: 2; }
  @media print {
    body { background: #FFFFFF; padding: 0; }
    .no-print { display: none !important; }
    .sheet { border: none; border-radius: 0; box-shadow: none; max-width: none; }
  }
</style>
</head>
<body>
  <div class="sheet">
    <div class="watermark-tile" aria-hidden="true"></div>
    <div class="watermark-center" aria-hidden="true">
      <div class="wm-main">TRAVEL HUB</div>
      <div class="wm-sub">Official Verified Receipt</div>
    </div>

    <div class="accent-top"></div>
    <div class="inner">
      <div class="header">
        <div class="brand">
          <img src="${esc(logoUrl)}" alt="Travel Hub Logo">
          <div>
            <div class="brand-name">Travel <span>Hub</span></div>
            <div class="brand-tag">Direct India Travel &amp; Verified Guides &bull; 0% Commission</div>
          </div>
        </div>
        <div class="doc-meta">
          <div class="doc-kicker">Official Booking Receipt</div>
          <div class="doc-id">${esc(item.id)}</div>
          <span class="status-pill">${esc(status)}</span>
        </div>
      </div>

      <div class="meta-strip">
        <div class="meta-cell"><div class="lbl">Booking Type</div><div class="val">${esc(serviceKindLabel)}</div></div>
        <div class="meta-cell"><div class="lbl">Issue Date</div><div class="val">${esc(issuedOn)}</div></div>
        <div class="meta-cell"><div class="lbl">Travel Dates</div><div class="val">${esc(dates)}</div></div>
      </div>

      <div class="parties">
        <div class="party-box">
          <div class="section-lbl">Billed To / Traveler</div>
          <p class="party-name">${esc(customer)}</p>
          <p class="party-line">Phone: ${esc(phone)}</p>
          <p class="party-line">Account: ${esc(email)}</p>
        </div>
        <div class="party-box">
          <div class="section-lbl">Fulfilled By / Verified Partner</div>
          <p class="party-name">${esc(providerName)}</p>
          <p class="party-line">${esc(providerSub)}</p>
          <p class="party-line">Booking Channel: Direct Partner Network</p>
        </div>
      </div>

      <table class="summary">
        <thead>
          <tr>
            <th>Description</th>
            <th>Schedule / Route</th>
            <th class="num">Guests</th>
            <th class="num">Amount (INR)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <strong>${esc(title)}</strong>
              <span>${esc(serviceKindLabel)} &bull; Ref: ${esc(item.id)}</span>
            </td>
            <td>${esc(dates)}<br><small style="color:#5C7069;">${esc(providerSub)}</small></td>
            <td class="num">${esc(guests)}</td>
            <td class="num">${esc(amount)}</td>
          </tr>
          <tr>
            <td>
              <strong>Travel Hub Platform Fee</strong>
              <span>Direct traveler-to-partner connection (zero middleman markup)</span>
            </td>
            <td>Included</td>
            <td class="num">&mdash;</td>
            <td class="num">&#8377;0</td>
          </tr>
          <tr class="total-row">
            <td colspan="3">Estimated Payable Total</td>
            <td class="num">${esc(amount)}</td>
          </tr>
        </tbody>
      </table>

      ${highlightsHtml}
      ${item.notes ? `<div class="notes-box"><div class="section-lbl">Traveler Notes &amp; Preferences</div><p class="notes-text">${esc(item.notes)}</p></div>` : ""}
      ${item.agent_notes ? `<div class="notes-box"><div class="section-lbl">Partner / Guide Confirmation Note</div><p class="notes-text">${esc(item.agent_notes)}</p></div>` : ""}

      <div class="sign-footer">
        <div class="seal">
          <div class="seal-mark">TH</div>
          <div class="seal-txt">
            <strong>Verified Direct Booking</strong>
            <span>0% Commission &bull; Watermarked Official Copy</span>
          </div>
        </div>
        <div class="sig-block">
          <div class="sig-line">Travel Hub</div>
          <div class="sig-cap">Authorized Operations Desk</div>
        </div>
      </div>

      <p class="disclaimer">
        This is a computer-generated official booking receipt and itinerary summary issued by Travel Hub.<br>
        Final settlement is made directly with the verified guide, hotel, or transport partner. Website: travel-hub-green.vercel.app
      </p>
    </div>
    <div class="accent-bottom"></div>
  </div>
</body>
</html>`;

  const modal = document.getElementById("receipt-preview-modal");
  const frame = document.getElementById("receipt-preview-frame");
  const titleEl = document.getElementById("receipt-modal-title");
  if (modal && frame) {
    if (titleEl) titleEl.textContent = `Official Receipt — ${item.id}`;
    frame.srcdoc = html;
    modal.style.display = "flex";
    return;
  }

  const w = window.open("", "_blank", "width=880,height=960");
  if (!w) {
    showAcctToast("Please allow pop-ups to open your official Travel Hub receipt.");
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  setTimeout(() => { try { w.focus(); } catch (e) {} }, 250);
};

function renderBookings() {
  const wrap = document.getElementById("acct-bookings-list");
  if (!wrap) return;
  const guideList = currentUser ? cloudBookings : getLocalLeads();
  const svcList = currentUser ? cloudServiceBookings : getLocalServiceBookings();
  const totalCount = guideList.length + svcList.length;

  if (!totalCount) {
    wrap.innerHTML = `
      <div class="acct-empty-card">
        <h3>No trip bookings yet</h3>
        <p>${currentUser
          ? "Explore destinations, reserve rooms, or book cabs/trains/buses directly — everything tracks here."
          : "Sign in to check your synced bookings, or explore rooms, transport, and local guides."}</p>
        <div class="acct-form-actions" style="justify-content:center; margin-top:14px;">
          <a href="./#tab-stays" class="btn-primary" style="text-decoration:none;">Book a Room</a>
          <a href="./#tab-transport" class="btn-contact" style="text-decoration:none;">Book Transport</a>
        </div>
      </div>
    `;
    return;
  }

  const svcCards = svcList.map(item => {
    const isRoom = item.booking_type === "room";
    const typeLabel = isRoom ? "Room Booking" : "Transport";
    const bkStatus = item.status || "Requested";
    const isCancelled = bkStatus.toLowerCase() === "cancelled";
    const badgeCls = isCancelled ? "st-danger" : (isRoom ? "st-cyan" : "st-green");
    const safeUrl = item.whatsapp_url && item.whatsapp_url.startsWith("https://") ? item.whatsapp_url : "";
    const routeTxt = item.from_location ? `${item.from_location} → ${item.destination_name}` : item.destination_name;
    const datesTxt = item.check_in
      ? (item.check_out ? `${item.check_in} to ${item.check_out}` : item.check_in)
      : "Flexible";
    return `
      <article class="acct-booking-card">
        <div class="acct-booking-top">
          <div>
            <span class="acct-booking-id">${esc(item.id || (isRoom ? "STAY" : "TRN"))}</span>
            <h3>${esc(item.item_title || typeLabel)}</h3>
            <p class="acct-booking-guide">${esc(routeTxt)} &bull; ${esc(item.provider_name || "Travel Hub Verified")}</p>
          </div>
          <span class="acct-status-tag ${badgeCls}">${esc(typeLabel)} &bull; ${esc(bkStatus)}</span>
        </div>
        <div class="acct-booking-meta">
          <span>Dates: <strong>${esc(datesTxt)}</strong></span>
          <span>Guests: <strong>${esc(item.guests || 2)}</strong></span>
          <span>Est. Total: <strong>&#8377;${Number(item.total_estimate || 0).toLocaleString("en-IN")}</strong></span>
        </div>
        ${item.notes ? `<p class="acct-booking-notes"><strong>Notes:</strong> ${esc(item.notes)}</p>` : ""}
        <div class="acct-booking-actions">
          <button type="button" class="btn-contact" onclick="openRescheduleModal('service', '${esc(item.id)}')">Reschedule</button>
          <button type="button" class="btn-contact" onclick="printBookingReceipt('service', '${esc(item.id)}')">Print / PDF</button>
          ${!isCancelled && bkStatus.toLowerCase() !== "completed" ? `<button type="button" class="acct-danger-btn" onclick="cancelAccountBooking('service', '${esc(item.id)}')">Cancel</button>` : ""}
          ${safeUrl && !isCancelled ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener" class="btn-primary" style="text-decoration:none;">WhatsApp &rarr;</a>` : ""}
        </div>
      </article>
    `;
  }).join("");

  const guideCards = guideList.map(item => {
    const status = item.status || "New";
    const isCancelled = status.toLowerCase() === "cancelled";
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
          <button type="button" class="btn-contact" onclick="openRescheduleModal('enquiry', '${esc(item.id)}')">Reschedule</button>
          <button type="button" class="btn-contact" onclick="printBookingReceipt('enquiry', '${esc(item.id)}')">Print / PDF</button>
          ${!isCancelled && status.toLowerCase() !== "booked" ? `<button type="button" class="acct-danger-btn" onclick="cancelAccountBooking('enquiry', '${esc(item.id)}')">Cancel</button>` : ""}
          <a href="${placeHref}" class="btn-contact" style="text-decoration:none;">Place Page</a>
          ${safeUrl && !isCancelled ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener" class="btn-primary" style="text-decoration:none;">WhatsApp &rarr;</a>` : ""}
        </div>
      </article>
    `;
  }).join("");

  wrap.innerHTML = svcCards + guideCards;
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
    walletState = getLocalWallet();
    deviceSessions = [detectCurrentBrowserDevice()];
    renderHeroAndAuthState();
    renderBookings();
    renderWallet();
    renderDevices();
    updateStats();
    showAcctToast("Your account has been permanently deleted.");
  } catch (err) {
    showAcctToast(err.message);
  }
}
