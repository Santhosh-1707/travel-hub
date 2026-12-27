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
  checkQrVerificationBanner();
  loadAccountPage();
});

async function checkQrVerificationBanner() {
  try {
    const params = new URLSearchParams(window.location.search);
    const verifyRef = (params.get("verify") || "").trim();
    const bid = (params.get("bid") || "").trim();
    if (!verifyRef && !bid) return;
    const main = document.querySelector(".main-content");
    if (!main) return;

    const card = document.createElement("div");
    card.className = "qr-verify-banner";
    card.innerHTML = `<div class="qr-vb-head"><span class="qr-vb-badge">Checking...</span><strong>Verifying Travel Hub Receipt</strong></div><p class="qr-vb-sub">Ref: ${esc(verifyRef || bid)}</p>`;
    main.prepend(card);

    let data = null;
    if (bid) {
      try {
        const res = await fetch(`${API_BASE}/api/verify/${encodeURIComponent(bid)}`);
        if (res.ok) data = await res.json();
      } catch (e) {}
    }

    if (data && data.valid) {
      const isCanc = String(data.status || "").toLowerCase() === "cancelled";
      card.classList.toggle("is-cancelled", isCanc);
      card.innerHTML = `
        <div class="qr-vb-head">
          <span class="qr-vb-badge ${isCanc ? "is-err" : "is-ok"}">${isCanc ? "CANCELLED BOOKING" : "✓ VERIFIED BOOKING"}</span>
          <a href="./account.html" class="qr-vb-close" aria-label="Dismiss">&times;</a>
        </div>
        <h3>${esc(data.title || data.destination_name)}</h3>
        <div class="qr-vb-grid">
          <div><span>Receipt ID</span><strong>${esc(data.receipt_id || verifyRef)}</strong></div>
          <div><span>Booking ID</span><strong>${esc(data.booking_id)}</strong></div>
          <div><span>Traveler</span><strong>${esc(data.masked_traveler)}</strong></div>
          <div><span>Dates</span><strong>${esc(data.dates)}</strong></div>
          <div><span>Members</span><strong>${esc(data.adults_count)} Adults, ${esc(data.children_count)} Children</strong></div>
          <div><span>Partner</span><strong>${esc(data.provider_name)}</strong></div>
          ${data.room_number ? `<div><span>Room #</span><strong>${esc(data.room_number)}</strong></div>` : ""}
          <div><span>Status</span><strong>${esc(data.status)}</strong></div>
        </div>
      `;
    } else {
      card.classList.add("is-cancelled");
      card.innerHTML = `
        <div class="qr-vb-head">
          <span class="qr-vb-badge is-err">UNVERIFIED / LOCAL RECORD</span>
          <a href="./account.html" class="qr-vb-close" aria-label="Dismiss">&times;</a>
        </div>
        <p class="qr-vb-sub">Booking <strong>${esc(bid || verifyRef)}</strong> was not found in the cloud database. Guest bookings saved only on one browser do not appear on other devices.</p>
      `;
    }
  } catch (e) {}
}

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
  initPaymentModal();
}

let activePayCtx = null;

function initPaymentModal() {
  const modal = document.getElementById("payment-modal");
  if (!modal) return;
  const close = () => { modal.style.display = "none"; activePayCtx = null; };
  document.getElementById("close-pay-btn")?.addEventListener("click", close);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });

  document.getElementById("payment-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activePayCtx) return;
    const { kind, id, amount } = activePayCtx;
    const method = document.getElementById("pay-method").value || "UPI";
    const refInput = (document.getElementById("pay-ref").value || "").trim() || `UPI-${Math.floor(100000 + Math.random() * 900000)}`;
    const btn = document.getElementById("pay-submit-btn");
    btn.disabled = true;
    btn.textContent = "Confirming...";
    try {
      if (currentUser && userToken) {
        const res = await fetch(`${API_BASE}/api/user/payments/confirm`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-User-Token": userToken },
          body: JSON.stringify({ booking_kind: kind, booking_id: id, payment_method: method, payment_ref: refInput, amount })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Could not record payment.");
        if (kind === "service") {
          cloudServiceBookings = cloudServiceBookings.map(x => x.id === id ? data.booking : x);
        } else {
          cloudBookings = cloudBookings.map(x => x.id === id ? data.booking : x);
        }
      } else {
        if (kind === "service") {
          saveLocalServiceBookings(getLocalServiceBookings().map(x =>
            x.id === id ? { ...x, payment_status: "Paid", payment_method: method, payment_ref: refInput, paid_amount: amount } : x
          ));
        } else {
          saveLocalLeads(getLocalLeads().map(x =>
            x.id === id ? { ...x, payment_status: "Paid", payment_method: method, payment_ref: refInput, paid_amount: amount } : x
          ));
        }
      }
      renderBookings();
      close();
      showAcctToast(`Payment confirmed (${refInput})! Receipt updated to PAID.`);
    } catch (err) {
      showAcctToast(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Mark Booking as Paid";
    }
  });
}

window.openPaymentModal = function (kind, id) {
  const list = kind === "service"
    ? (currentUser ? cloudServiceBookings : getLocalServiceBookings())
    : (currentUser ? cloudBookings : getLocalLeads());
  const item = list.find(x => x.id === id);
  if (!item) return;
  const amount = kind === "service" ? Math.max(0, Number(item.total_estimate || 0)) : 2000;
  activePayCtx = { kind, id, amount };
  document.getElementById("pay-modal-subtitle").textContent = `${id} — ${kind === "service" ? item.item_title : item.destination_name}`;
  document.getElementById("pay-amount-display").textContent = `₹${amount.toLocaleString("en-IN")}`;
  document.getElementById("pay-ref").value = "";
  const upiUri = `upi://pay?pa=travelhub@upi&pn=Travel%20Hub&am=${amount}&cu=INR&tn=${encodeURIComponent(`Travel Hub ${id}`)}`;
  document.getElementById("pay-qr-img").src = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=6&color=0E3B2E&bgcolor=FFFFFF&data=${encodeURIComponent(upiUri)}`;
  document.getElementById("payment-modal").style.display = "flex";
};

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
    const adults = Math.max(1, parseInt(document.getElementById("resch-guests").value || "2", 10));
    const children = Math.max(0, parseInt(document.getElementById("resch-children")?.value || "0", 10));
    const guests = adults + children;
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
          ? { action: "reschedule", check_in: d1, check_out: d2, guests, adults_count: adults, children_count: children, notes }
          : { action: "reschedule", travel_dates: d1, num_travelers: guests, adults_count: adults, children_count: children, notes };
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
            x.id === id ? { ...x, check_in: d1, check_out: d2, guests, adults_count: adults, children_count: children, notes, status: x.status === "Cancelled" ? "Requested" : (x.status || "Requested") } : x
          );
          saveLocalServiceBookings(list);
        } else {
          const list = getLocalLeads().map(x =>
            x.id === id ? { ...x, travel_dates: d1, num_travelers: guests, adults_count: adults, children_count: children, notes, status: x.status === "Cancelled" ? "New Lead" : (x.status || "New Lead") } : x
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
    document.getElementById("resch-guests").value = item.adults_count || item.guests || 2;
    const rc = document.getElementById("resch-children");
    if (rc) rc.value = item.children_count || 0;
  } else {
    d1Lbl.textContent = "Travel Dates *";
    d1Input.type = "text";
    d1Input.value = item.travel_dates || "";
    d2Wrap.style.display = "none";
    d2Input.value = "";
    document.getElementById("resch-guests").value = item.adults_count || item.num_travelers || 2;
    const rc = document.getElementById("resch-children");
    if (rc) rc.value = item.children_count || 0;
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

function formatDMY(rawDate) {
  const s = String(rawDate || "").trim();
  if (!s) return "";
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return s;
}

function buildReceiptId(bookingId) {
  const yr = new Date().getFullYear();
  const suffix = String(bookingId || "000000").replace(/[^A-Za-z0-9]/g, "").slice(-6).toUpperCase();
  return `TH-RCP-${yr}-${suffix}`;
}

function lookupAgentDetails(item) {
  const agents = Array.isArray(window.STATIC_AGENTS) ? window.STATIC_AGENTS : [];
  if (item.agent_id) {
    const byId = agents.find(a => a.id === item.agent_id);
    if (byId) return byId;
  }
  if (item.agent_name) {
    const byName = agents.find(a => a.name && a.name.toLowerCase() === String(item.agent_name).toLowerCase());
    if (byName) return byName;
  }
  if (item.destination_id) {
    return agents.find(a => a.destination_id === item.destination_id) || null;
  }
  return null;
}

window.printBookingReceipt = function (kind, id) {
  const list = kind === "service"
    ? (currentUser ? cloudServiceBookings : getLocalServiceBookings())
    : (currentUser ? cloudBookings : getLocalLeads());
  const item = list.find(x => x.id === id);
  if (!item) return;

  const isSvc = kind === "service";
  const isRoom = isSvc && item.booking_type === "room";
  const isTransport = isSvc && item.booking_type === "transport";
  const serviceKindLabel = isRoom
    ? "Hotel / Room Reservation"
    : (isTransport ? "Transport Reservation" : "Local Guide Trip Itinerary");

  const bookingId = item.id || (isRoom ? "STAY-000000" : isTransport ? "TRN-000000" : "ENQ-000000");
  const receiptId = buildReceiptId(bookingId);
  const title = isSvc ? (item.item_title || "Service Booking") : (item.destination_name || "India Trip Itinerary");
  const locationText = isSvc
    ? `${item.from_location ? `${item.from_location} → ` : ""}${item.destination_name || "India"}`
    : (item.destination_name || "India");

  // Date formatting strictly DD/MM/YYYY or DD/MM/YYYY - DD/MM/YYYY
  let travelDateDisplay = "Flexible";
  if (isSvc) {
    const d1 = formatDMY(item.check_in);
    const d2 = formatDMY(item.check_out);
    if (d1 && d2) travelDateDisplay = `${d1} - ${d2}`;
    else if (d1) travelDateDisplay = d1;
  } else if (item.travel_dates) {
    const parts = String(item.travel_dates).split(/\s*(?:to|–|—|\s-\s)\s*/i).map(formatDMY).filter(Boolean);
    travelDateDisplay = parts.length >= 2 ? `${parts[0]} - ${parts[1]}` : (parts[0] || String(item.travel_dates));
  }

  // Traveler details
  const customerName = isSvc
    ? (item.customer_name || (currentUser && currentUser.name) || "Traveler")
    : (item.traveler_name || (currentUser && currentUser.name) || "Traveler");
  const customerPhone = isSvc
    ? (item.customer_phone || (currentUser && currentUser.phone) || "Not provided")
    : (item.traveler_phone || (currentUser && currentUser.phone) || "Not provided");
  const customerEmail = item.customer_email || item.traveler_email || (currentUser && currentUser.email) || "Not provided (Guest)";

  // Local Guide details
  const matchedGuide = lookupAgentDetails(item);
  const guideName = !isSvc
    ? (item.agent_name || (matchedGuide && matchedGuide.name) || "Assigned Local Guide")
    : (matchedGuide ? matchedGuide.name : "Dedicated Travel Hub Guide Support");
  const guidePhone = item.agent_phone || (matchedGuide && matchedGuide.phone) || "Shared on confirmation";
  const guideAgency = !isSvc
    ? (item.agency_name || (matchedGuide && matchedGuide.agency_name) || "Travel Hub Verified Partner")
    : (matchedGuide && matchedGuide.agency_name) || "Travel Hub Verified Network";

  // Adults & Children breakdown
  const totalGuests = Math.max(1, Number(isSvc ? (item.guests || 2) : (item.num_travelers || 2)));
  const childCount = Math.max(0, Number(item.children_count ?? item.children ?? 0));
  const adultCount = item.adults_count != null || item.adults != null
    ? Math.max(0, Number(item.adults_count ?? item.adults))
    : Math.max(1, totalGuests - childCount);
  const effectiveTotal = adultCount + childCount;

  // Room details (shown when booking is a Hotel / Room)
  const roomNumber = item.room_number || `Assigned at check-in (Ref #${String(bookingId).slice(-4)})`;
  const hotelName = item.provider_name || title.split("—")[0].trim() || "Partner Hotel / Stay";
  const hotelLocation = item.destination_name || "India";
  const hotelPhone = item.provider_phone || item.hotel_phone || (matchedGuide && matchedGuide.phone) || "Shared on confirmation";

  // Separate Charges Breakdown
  const totalNum = Number(item.total_estimate || 0);
  const hasFixedAmount = isSvc && totalNum > 0;
  const qty = Math.max(1, Number(item.quantity || 1));
  let baseCharge = 0;
  let taxCharge = 0;
  if (hasFixedAmount) {
    taxCharge = Math.round(totalNum * 0.05);
    baseCharge = Math.max(0, totalNum - taxCharge);
  }
  const isPaid = String(item.payment_status || "").toLowerCase() === "paid";
  const payBadgeHtml = isPaid
    ? `<span class="status-pill" style="background:#ECFDF5;color:#065F46;border:1px solid #6EE7B7;margin-left:4px;">PAID &bull; ${esc(item.payment_method || "UPI")}</span>`
    : `<span class="status-pill" style="background:#FEF3C7;color:#92400E;border:1px solid #FCD34D;margin-left:4px;">UNPAID</span>`;
  const payRowHtml = isPaid
    ? `<tr><td><strong>Payment Confirmed</strong><span>Method: ${esc(item.payment_method || "UPI")} &bull; Ref: ${esc(item.payment_ref || "—")}</span></td><td>PAID</td><td class="num">&#8377;${Number(item.paid_amount || totalNum || 0).toLocaleString("en-IN")}</td></tr>`
    : "";

  const chargeRowsHtml = hasFixedAmount
    ? `
      <tr>
        <td><strong>${isRoom ? "Room / Accommodation Charge" : "Transport / Vehicle Charge"}</strong><span>${esc(title)} &bull; Qty: ${esc(qty)}</span></td>
        <td>${esc(travelDateDisplay)}</td>
        <td class="num">&#8377;${baseCharge.toLocaleString("en-IN")}</td>
      </tr>
      <tr>
        <td><strong>Local Guide Assistance</strong><span>Optional sightseeing &amp; route support (${esc(guideName)})</span></td>
        <td>Direct Partner</td>
        <td class="num">Included</td>
      </tr>
      <tr>
        <td><strong>Taxes &amp; Local Permits (5% Est.)</strong><span>Standard applicable GST &amp; local permit estimate</span></td>
        <td>Included in total</td>
        <td class="num">&#8377;${taxCharge.toLocaleString("en-IN")}</td>
      </tr>
      <tr>
        <td><strong>Travel Hub Platform Fee</strong><span>Zero middleman markup &mdash; direct booking benefit</span></td>
        <td>0% Commission</td>
        <td class="num">&#8377;0</td>
      </tr>
      <tr class="total-row">
        <td colspan="2">Grand Total Payable (Estimated)</td>
        <td class="num">&#8377;${totalNum.toLocaleString("en-IN")}</td>
      </tr>`
    : `
      <tr>
        <td><strong>Local Guide Service Charge</strong><span>${esc(guideName)} &bull; ${esc(guideAgency)}</span></td>
        <td>${esc(travelDateDisplay)}</td>
        <td class="num">Direct Quote</td>
      </tr>
      <tr>
        <td><strong>Accommodation / Room Charge</strong><span>Selected directly with partner property (if opted)</span></td>
        <td>${esc(locationText)}</td>
        <td class="num">As Selected</td>
      </tr>
      <tr>
        <td><strong>Local Transport Charge</strong><span>Cab / Bus / Train transfer (if opted)</span></td>
        <td>${esc(locationText)}</td>
        <td class="num">As Selected</td>
      </tr>
      <tr>
        <td><strong>Travel Hub Platform Fee</strong><span>Zero middleman markup &mdash; direct booking benefit</span></td>
        <td>0% Commission</td>
        <td class="num">&#8377;0</td>
      </tr>
      <tr class="total-row">
        <td colspan="2">Grand Total Payable</td>
        <td class="num">Direct Quote</td>
      </tr>`;

  const roomSectionHtml = isRoom
    ? `<div class="hotel-box">
        <div class="section-lbl">Hotel &amp; Room Allocation Details</div>
        <div class="room-grid">
          <div><span class="mini-lbl">Hotel / Stay Name</span><strong>${esc(hotelName)}</strong></div>
          <div><span class="mini-lbl">Room Number</span><strong>${esc(roomNumber)}</strong></div>
          <div><span class="mini-lbl">Hotel Location</span><strong>${esc(hotelLocation)}</strong></div>
          <div><span class="mini-lbl">Hotel Mobile Number</span><strong>${esc(hotelPhone)}</strong></div>
        </div>
      </div>`
    : "";

  const status = String(item.status || (isSvc ? "Requested" : "New Lead")).toUpperCase();
  const isCancelled = status === "CANCELLED";
  const statusBg = isCancelled ? "#FEF2F2" : (status === "CONFIRMED" || status === "BOOKED" || status === "COMPLETED" ? "#ECFDF5" : "#F4EFE4");
  const statusFg = isCancelled ? "#991B1B" : (status === "CONFIRMED" || status === "BOOKED" || status === "COMPLETED" ? "#065F46" : "#0E3B2E");
  const statusBd = isCancelled ? "#FCA5A5" : (status === "CONFIRMED" || status === "BOOKED" || status === "COMPLETED" ? "#6EE7B7" : "#C59B27");
  const issuedOn = new Date().toLocaleDateString("en-GB"); // DD/MM/YYYY
  const logoUrl = `${window.location.origin}${window.location.pathname.replace(/account\.html.*$/, "")}assets/logo.png`;

  // Scannable Verification QR Code encoding Booking ID + Receipt ID + Verification link
  const verifyPayload = `https://travel-hub-green.vercel.app/account.html?verify=${encodeURIComponent(receiptId)}&bid=${encodeURIComponent(bookingId)}&loc=${encodeURIComponent(locationText)}&status=${encodeURIComponent(status)}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=6&color=0E3B2E&bgcolor=FFFFFF&data=${encodeURIComponent(verifyPayload)}`;

  const dests = getDestinations();
  const matchedDest = !isSvc && item.destination_id ? dests.find(d => d.id === item.destination_id) : null;
  const highlightsHtml = matchedDest && Array.isArray(matchedDest.highlights) && matchedDest.highlights.length
    ? `<div class="itinerary-box">
        <div class="section-lbl">Planned Viewpoints &amp; Highlights &mdash; ${esc(locationText)}</div>
        <div class="hl-grid">${matchedDest.highlights.map(h => `<div class="hl-item">&#10003; ${esc(h)}</div>`).join("")}</div>
      </div>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Travel Hub Official Receipt — ${esc(receiptId)}</title>
<style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body {
    margin: 0;
    padding: 18px 14px 32px;
    background: #EFEADF;
    color: #0E3B2E;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif;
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
  .watermark-tile {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 1;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='250' height='150' viewBox='0 0 250 150'%3E%3Ctext x='125' y='84' text-anchor='middle' transform='rotate(-28 125 75)' fill='%230E3B2E' fill-opacity='0.048' font-family='Georgia, serif' font-weight='700' font-size='21' letter-spacing='4'%3ETRAVEL HUB%3C/text%3E%3C/svg%3E");
    background-repeat: repeat;
  }
  .watermark-center {
    position: absolute;
    top: 48%;
    left: 50%;
    transform: translate(-50%, -50%) rotate(-30deg);
    pointer-events: none;
    z-index: 1;
    text-align: center;
    opacity: 0.068;
    white-space: nowrap;
  }
  .watermark-center .wm-main { font-family: Georgia, serif; font-size: 72px; font-weight: 700; letter-spacing: 10px; color: #0E3B2E; line-height: 1; }
  .watermark-center .wm-sub { margin-top: 6px; font-size: 13px; font-weight: 700; letter-spacing: 6px; color: #8A6A12; text-transform: uppercase; }
  .accent-top { height: 7px; background: linear-gradient(90deg, #0E3B2E 0%, #0E3B2E 68%, #C59B27 68%, #C59B27 100%); position: relative; z-index: 2; }
  .inner { position: relative; z-index: 2; padding: 22px 30px 22px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; padding-bottom: 14px; border-bottom: 2px solid #C59B27; }
  .brand { display: flex; align-items: center; gap: 11px; }
  .brand img { width: 48px; height: 48px; object-fit: contain; border-radius: 10px; background: #FAF8F2; border: 1px solid #E5DEC9; padding: 3px; }
  .brand-name { font-family: Georgia, serif; font-size: 24px; font-weight: 700; color: #0E3B2E; line-height: 1.05; }
  .brand-name span { color: #C59B27; }
  .brand-tag { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.13em; color: #526860; font-weight: 700; margin-top: 3px; }
  .doc-meta { text-align: right; }
  .doc-kicker { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.13em; color: #8A6A12; font-weight: 700; }
  .id-pair { font-size: 11.5px; color: #2E423B; margin: 2px 0; }
  .id-pair strong { color: #0E3B2E; font-family: Georgia, serif; font-size: 13px; }
  .status-pill { display: inline-block; margin-top: 4px; padding: 3px 11px; border-radius: 999px; font-size: 10px; font-weight: 800; letter-spacing: 0.08em; background: ${statusBg}; color: ${statusFg}; border: 1px solid ${statusBd}; }
  .meta-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 14px 0; background: #FAF8F2; border: 1px solid #E5DEC9; border-radius: 8px; padding: 10px 14px; }
  .meta-cell .lbl { font-size: 9px; text-transform: uppercase; letter-spacing: 0.08em; color: #8A6A12; font-weight: 700; }
  .meta-cell .val { font-size: 12px; font-weight: 700; color: #0E3B2E; margin-top: 2px; line-height: 1.3; }
  .meta-cell .subval { font-size: 10.5px; color: #526860; margin-top: 1px; }
  .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
  .party-box { border: 1px solid #E5DEC9; border-radius: 8px; padding: 10px 13px; background: rgba(255,255,255,0.88); }
  .section-lbl { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.1em; color: #8A6A12; font-weight: 700; margin-bottom: 4px; }
  .party-name { font-family: Georgia, serif; font-size: 15px; font-weight: 700; color: #0E3B2E; margin: 0 0 3px; }
  .party-line { font-size: 11.5px; color: #344C44; margin: 2px 0; line-height: 1.35; }
  .party-line strong { color: #0E3B2E; }
  .hotel-box { border: 1.5px solid #C59B27; border-radius: 8px; padding: 10px 13px; background: rgba(250,248,242,0.92); margin-bottom: 14px; }
  .room-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 14px; margin-top: 4px; }
  .mini-lbl { display: block; font-size: 9.5px; color: #5C7069; text-transform: uppercase; letter-spacing: 0.05em; }
  .room-grid strong { font-size: 12px; color: #0E3B2E; }
  table.summary { width: 100%; border-collapse: collapse; margin-bottom: 14px; border: 1px solid #DDD6C4; }
  table.summary thead th { background: #F4EFE4; color: #0E3B2E; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.07em; font-weight: 700; padding: 8px 10px; text-align: left; border-bottom: 1.5px solid #C59B27; }
  table.summary thead th.num, table.summary tbody td.num { text-align: right; white-space: nowrap; }
  table.summary tbody td { padding: 8px 10px; font-size: 11.5px; color: #2E423B; border-bottom: 1px solid #EFEADF; vertical-align: top; background: rgba(255,255,255,0.85); }
  table.summary tbody td strong { color: #0E3B2E; font-size: 12px; display: block; }
  table.summary tbody tr.total-row td { background: #F4EFE4; border-bottom: none; border-top: 1.5px solid #0E3B2E; font-weight: 700; color: #0E3B2E; font-size: 13px; padding: 10px; }
  table.summary tbody tr.total-row td.num { font-family: Georgia, serif; font-size: 16px; }
  .itinerary-box, .notes-box { border: 1px solid #E5DEC9; border-radius: 8px; padding: 9px 13px; margin-bottom: 11px; background: rgba(250,248,242,0.88); }
  .hl-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; font-size: 11px; color: #2E423B; margin-top: 3px; }
  .notes-text { margin: 0; font-size: 11.5px; color: #2E423B; line-height: 1.4; }
  .policy-qr-row { display: grid; grid-template-columns: minmax(0, 1fr) 152px; gap: 12px; align-items: stretch; margin-top: 12px; }
  .policy-box { border: 1px solid #D5CCBA; border-left: 4px solid #C59B27; border-radius: 8px; padding: 10px 13px; background: rgba(250,248,242,0.92); }
  .policy-box ul { margin: 4px 0 0; padding-left: 16px; font-size: 11px; color: #2E423B; line-height: 1.55; }
  .policy-box li strong { color: #0E3B2E; }
  .qr-box { border: 1px solid #0E3B2E; border-radius: 8px; padding: 8px; text-align: center; background: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
  .qr-box img { width: 96px; height: 96px; display: block; border-radius: 4px; }
  .qr-box strong { font-size: 9.5px; letter-spacing: 0.08em; text-transform: uppercase; color: #0E3B2E; }
  .qr-box span { font-size: 8.5px; color: #526860; word-break: break-all; }
  .sign-footer { margin-top: 14px; padding-top: 12px; border-top: 1px dashed #CFC6B0; display: flex; justify-content: space-between; align-items: flex-end; gap: 14px; }
  .seal { display: inline-flex; align-items: center; gap: 9px; border: 1.5px solid #0E3B2E; border-radius: 8px; padding: 6px 11px; background: rgba(250,248,242,0.92); }
  .seal-mark { width: 28px; height: 28px; border-radius: 50%; border: 1.5px solid #C59B27; display: flex; align-items: center; justify-content: center; font-family: Georgia, serif; font-size: 10.5px; font-weight: 700; color: #0E3B2E; background: #FFFFFF; }
  .seal-txt strong { display: block; font-size: 10px; letter-spacing: 0.07em; text-transform: uppercase; color: #0E3B2E; }
  .seal-txt span { font-size: 9.5px; color: #526860; }
  .sig-block { text-align: right; }
  .sig-line { font-family: Georgia, serif; font-style: italic; font-size: 16px; color: #0E3B2E; padding-bottom: 2px; border-bottom: 1px solid #8A6A12; display: inline-block; min-width: 165px; }
  .sig-cap { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.08em; color: #526860; margin-top: 3px; font-weight: 600; }
  .disclaimer { margin-top: 10px; font-size: 9.5px; color: #5C7069; text-align: center; line-height: 1.4; }
  .accent-bottom { height: 5px; background: #0E3B2E; position: relative; z-index: 2; }
  @media print { body { background: #FFFFFF; padding: 0; } .sheet { border: none; border-radius: 0; box-shadow: none; max-width: none; } }
  @media (max-width: 600px) {
    .inner { padding: 16px; }
    .meta-strip, .parties, .room-grid, .hl-grid, .policy-qr-row { grid-template-columns: 1fr; }
    .header { flex-direction: column; }
    .doc-meta { text-align: left; }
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
          <div class="id-pair">Booking ID: <strong>${esc(bookingId)}</strong></div>
          <div class="id-pair">Receipt ID: <strong>${esc(receiptId)}</strong></div>
          <span class="status-pill">${esc(status)}</span>${payBadgeHtml}
        </div>
      </div>

      <div class="meta-strip">
        <div class="meta-cell"><div class="lbl">Selected Location</div><div class="val">${esc(locationText)}</div></div>
        <div class="meta-cell"><div class="lbl">Travel Date</div><div class="val">${esc(travelDateDisplay)}</div></div>
        <div class="meta-cell"><div class="lbl">Total Travelers</div><div class="val">${esc(effectiveTotal)} ${effectiveTotal === 1 ? "Member" : "Members"}</div><div class="subval">${esc(adultCount)} Adult${adultCount === 1 ? "" : "s"} &bull; ${esc(childCount)} Child${childCount === 1 ? "" : "ren"}</div></div>
        <div class="meta-cell"><div class="lbl">Receipt Date</div><div class="val">${esc(issuedOn)}</div><div class="subval">${esc(serviceKindLabel)}</div></div>
      </div>

      <div class="parties">
        <div class="party-box">
          <div class="section-lbl">Traveler Details</div>
          <p class="party-name">${esc(customerName)}</p>
          <p class="party-line"><strong>Mobile:</strong> ${esc(customerPhone)}</p>
          <p class="party-line"><strong>Email:</strong> ${esc(customerEmail)}</p>
        </div>
        <div class="party-box">
          <div class="section-lbl">Local Guide &amp; Partner Details</div>
          <p class="party-name">${esc(guideName)}</p>
          <p class="party-line"><strong>Guide Mobile:</strong> ${esc(guidePhone)}</p>
          <p class="party-line"><strong>Agency:</strong> ${esc(guideAgency)}</p>
        </div>
      </div>

      ${roomSectionHtml}

      <table class="summary">
        <thead>
          <tr>
            <th>Charge Description</th>
            <th>Details / Schedule</th>
            <th class="num">Amount (INR)</th>
          </tr>
        </thead>
        <tbody>
          ${chargeRowsHtml}
          ${payRowHtml}
        </tbody>
      </table>

      ${highlightsHtml}
      ${item.notes ? `<div class="notes-box"><div class="section-lbl">Traveler Notes &amp; Requests</div><p class="notes-text">${esc(item.notes)}</p></div>` : ""}
      ${item.agent_notes ? `<div class="notes-box"><div class="section-lbl">Guide / Partner Confirmation Note</div><p class="notes-text">${esc(item.agent_notes)}</p></div>` : ""}

      <div class="policy-qr-row">
        <div class="policy-box">
          <div class="section-lbl">Important Terms &amp; Cancellation Policy</div>
          <ul>
            <li><strong>Free cancellation</strong> up to <strong>12 days</strong> before the travel date.</li>
            <li><strong>50% cancellation fee</strong> if cancelled within <strong>7 days</strong> of travel (remaining 50% will be refunded).</li>
            <li><strong>Valid Government ID proof</strong> (Aadhaar / Passport / Driving License) must be carried by all guests.</li>
          </ul>
        </div>
        <div class="qr-box">
          <img src="${esc(qrUrl)}" alt="Travel Hub Verification QR Code">
          <strong>Verify Booking</strong>
          <span>${esc(receiptId)}</span>
        </div>
      </div>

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
        Computer-generated official receipt &amp; itinerary issued by Travel Hub (${esc(receiptId)}). Scan the QR code above to verify booking status online. Website: travel-hub-green.vercel.app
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
    if (titleEl) titleEl.textContent = `Official Receipt — ${receiptId}`;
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
          <span class="acct-status-tag ${badgeCls}">${esc(typeLabel)} &bull; ${esc(bkStatus)}</span>${String(item.payment_status || "").toLowerCase() === "paid" ? ` <span class="acct-status-tag st-green">PAID</span>` : ""}
        </div>
        <div class="acct-booking-meta">
          <span>Dates: <strong>${esc(datesTxt)}</strong></span>
          <span>Guests: <strong>${esc(item.guests || 2)}</strong></span>
          <span>Est. Total: <strong>&#8377;${Number(item.total_estimate || 0).toLocaleString("en-IN")}</strong></span>
        </div>
        ${item.notes ? `<p class="acct-booking-notes"><strong>Notes:</strong> ${esc(item.notes)}</p>` : ""}
        <div class="acct-booking-actions">
          ${!isCancelled && String(item.payment_status || "").toLowerCase() !== "paid" ? `<button type="button" class="btn-primary" style="width:auto;" onclick="openPaymentModal('service', '${esc(item.id)}')">Pay Now</button>` : ""}
          <button type="button" class="btn-contact" onclick="openRescheduleModal('service', '${esc(item.id)}')">Reschedule</button>
          <button type="button" class="btn-contact" onclick="printBookingReceipt('service', '${esc(item.id)}')">Print / PDF</button>
          ${!isCancelled && bkStatus.toLowerCase() !== "completed" ? `<button type="button" class="acct-danger-btn" onclick="cancelAccountBooking('service', '${esc(item.id)}')">Cancel</button>` : ""}
          ${safeUrl && !isCancelled ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener" class="btn-contact" style="text-decoration:none;">WhatsApp &rarr;</a>` : ""}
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
          <span class="acct-status-tag ${statusPillClass(status)}">${esc(status)}</span>${String(item.payment_status || "").toLowerCase() === "paid" ? ` <span class="acct-status-tag st-green">PAID</span>` : ""}
        </div>

        <div class="acct-booking-meta">
          <span>Dates: <strong>${esc(item.travel_dates || "Flexible")}</strong></span>
          <span>Travelers: <strong>${esc(item.num_travelers || 2)}</strong></span>
          <span>Requested: <strong>${esc((item.created_at || "").slice(0, 10) || "Recent")}</strong></span>
        </div>

        ${item.notes ? `<p class="acct-booking-notes"><strong>Your Notes:</strong> ${esc(item.notes)}</p>` : ""}
        ${item.agent_notes ? `<p class="acct-booking-agent-notes"><strong>Guide Reply:</strong> ${esc(item.agent_notes)}</p>` : ""}

        <div class="acct-booking-actions">
          ${!isCancelled && String(item.payment_status || "").toLowerCase() !== "paid" ? `<button type="button" class="btn-primary" style="width:auto;" onclick="openPaymentModal('enquiry', '${esc(item.id)}')">Pay Advance</button>` : ""}
          <button type="button" class="btn-contact" onclick="openRescheduleModal('enquiry', '${esc(item.id)}')">Reschedule</button>
          <button type="button" class="btn-contact" onclick="printBookingReceipt('enquiry', '${esc(item.id)}')">Print / PDF</button>
          ${!isCancelled && status.toLowerCase() !== "booked" ? `<button type="button" class="acct-danger-btn" onclick="cancelAccountBooking('enquiry', '${esc(item.id)}')">Cancel</button>` : ""}
          <a href="${placeHref}" class="btn-contact" style="text-decoration:none;">Place Page</a>
          ${safeUrl && !isCancelled ? `<a href="${esc(safeUrl)}" target="_blank" rel="noopener" class="btn-contact" style="text-decoration:none;">WhatsApp &rarr;</a>` : ""}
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
