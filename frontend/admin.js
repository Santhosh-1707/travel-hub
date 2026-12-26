// Travel Hub — Owner Admin Dashboard Logic

const API_BASE = window.location.origin;
const ADMIN_TOKEN_KEY = "travelhub_admin_token";
let adminToken = localStorage.getItem(ADMIN_TOKEN_KEY) || "";
let overviewData = null;

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(msg) {
  const el = document.getElementById("toast-notification");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2800);
}

document.addEventListener("DOMContentLoaded", () => {
  initTabs();
  initLogin();
  if (adminToken) loadOverview();
});

function initTabs() {
  const btns = document.querySelectorAll("[data-adm-tab]");
  btns.forEach(btn => {
    btn.addEventListener("click", () => {
      btns.forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const target = btn.getAttribute("data-adm-tab");
      document.querySelectorAll(".adm-panel").forEach(p => {
        p.style.display = p.id === `adm-panel-${target}` ? "block" : "none";
      });
    });
  });

  document.getElementById("adm-logout-btn")?.addEventListener("click", () => {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    adminToken = "";
    document.getElementById("adm-dash-view").style.display = "none";
    document.getElementById("adm-logout-btn").style.display = "none";
    document.getElementById("adm-login-view").style.display = "block";
    showToast("Signed out of Admin Dashboard.");
  });
}

function initLogin() {
  document.getElementById("adm-login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = document.getElementById("adm-login-err");
    err.style.display = "none";
    const passcode = document.getElementById("adm-passcode").value;
    try {
      const res = await fetch(`${API_BASE}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Sign in failed");
      adminToken = data.token;
      localStorage.setItem(ADMIN_TOKEN_KEY, adminToken);
      const warn = document.getElementById("adm-demo-warn");
      if (warn) warn.style.display = data.demo_passcode_active ? "flex" : "none";
      await loadOverview();
      showToast("Signed in to Owner Admin Dashboard.");
    } catch (ex) {
      err.textContent = ex.message;
      err.style.display = "block";
    }
  });
}

async function loadOverview() {
  const res = await fetch(`${API_BASE}/api/admin/overview`, {
    headers: { "X-Admin-Token": adminToken }
  });
  if (!res.ok) {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    adminToken = "";
    return;
  }
  overviewData = await res.json();
  document.getElementById("adm-login-view").style.display = "none";
  document.getElementById("adm-dash-view").style.display = "block";
  document.getElementById("adm-logout-btn").style.display = "inline-flex";
  renderAll();
}

function renderAll() {
  const k = overviewData.kpis || {};
  document.getElementById("adm-k-users").textContent = String(k.users_count || 0);
  document.getElementById("adm-k-partners").textContent = String(k.partners_count || 0);
  document.getElementById("adm-k-bookings").textContent = String((k.enquiries_count || 0) + (k.service_bookings_count || 0));
  document.getElementById("adm-k-revenue").textContent = `₹${Number(k.paid_volume_inr || 0).toLocaleString("en-IN")}`;

  // Service bookings
  const svcEl = document.getElementById("adm-svc-list");
  svcEl.innerHTML = (overviewData.service_bookings || []).length
    ? overviewData.service_bookings.map(b => `
      <article class="agent-lead-card">
        <div class="lead-top">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <span class="lead-id">${esc(b.id)}</span>
            <span class="spec-chip">${esc(b.booking_type)}</span>
            <span class="status-pill ${b.payment_status === "Paid" ? "status-booked" : "status-contacted"}">${esc(b.payment_status || "Unpaid")}</span>
            <span class="status-pill">${esc(b.status)}</span>
          </div>
          <span class="lead-time">${esc((b.created_at || "").slice(0, 16))}</span>
        </div>
        <div class="agent-lead-body">
          <div class="lead-dest">${esc(b.item_title)} • ₹${Number(b.total_estimate || 0).toLocaleString("en-IN")}</div>
          <div class="lead-traveler"><strong>${esc(b.customer_name)}</strong> (${esc(b.customer_phone)}) • ${esc(b.destination_name)} ${b.room_number ? `• Room #${esc(b.room_number)}` : ""}</div>
        </div>
      </article>`).join("")
    : `<div class="tip-card"><p>No room or transport bookings yet.</p></div>`;

  // Enquiries
  const enqEl = document.getElementById("adm-enq-list");
  enqEl.innerHTML = (overviewData.enquiries || []).length
    ? overviewData.enquiries.map(e => `
      <article class="agent-lead-card">
        <div class="lead-top">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <span class="lead-id">${esc(e.id)}</span>
            <span class="status-pill ${e.payment_status === "Paid" ? "status-booked" : "status-contacted"}">${esc(e.payment_status || "Unpaid")}</span>
            <span class="status-pill">${esc(e.status)}</span>
          </div>
          <span class="lead-time">${esc((e.created_at || "").slice(0, 16))}</span>
        </div>
        <div class="agent-lead-body">
          <div class="lead-dest">${esc(e.destination_name)} • Guide: ${esc(e.agent_name)}</div>
          <div class="lead-traveler"><strong>${esc(e.traveler_name)}</strong> (${esc(e.traveler_phone)}) • ${esc(e.travel_dates || "Flexible")} • ${esc(e.num_travelers || 2)} guests</div>
        </div>
      </article>`).join("")
    : `<div class="tip-card"><p>No guide enquiries yet.</p></div>`;

  // Partners
  const pEl = document.getElementById("adm-partners-list");
  pEl.innerHTML = (overviewData.partners || []).map(p => {
    const approved = p.is_approved !== 0 && p.is_approved !== false;
    return `
      <article class="partner-item-card">
        <div class="partner-item-top">
          <span class="status-pill ${approved ? "status-booked" : "status-archived"}">${approved ? "Approved" : "Suspended"}</span>
          <strong class="partner-item-price">★ ${Number(p.rating || 4.8).toFixed(2)}</strong>
        </div>
        <h4>${esc(p.name)}</h4>
        <p class="partner-item-sub">${esc(p.agency_name)} • ${esc(p.destination_name)} (${esc(p.id)})</p>
        <p class="partner-item-note">Services: ${esc((p.partner_types || ["guide"]).join(", "))} • ${esc(p.phone)}</p>
        <div class="partner-item-actions">
          <button type="button" class="btn-contact" onclick="togglePartner('${esc(p.id)}', ${approved ? "false" : "true"})">${approved ? "Suspend" : "Approve"}</button>
          <button type="button" class="btn-danger-outline" onclick="removePartner('${esc(p.id)}')">Delete</button>
        </div>
      </article>`;
  }).join("");

  // Listings
  document.getElementById("adm-stays-list").innerHTML = (overviewData.stays || []).map(s => `
    <article class="partner-item-card">
      <div class="partner-item-top"><span class="spec-chip">${esc(s.category)}</span><strong class="partner-item-price">₹${Number(s.price).toLocaleString("en-IN")}/night</strong></div>
      <h4>${esc(s.name)}</h4>
      <p class="partner-item-sub">${esc(s.room_type)} • ${esc(s.city)} • Owner: ${esc(s.partner_id)}</p>
    </article>`).join("");

  document.getElementById("adm-trn-list").innerHTML = (overviewData.transports || []).map(t => `
    <article class="partner-item-card">
      <div class="partner-item-top"><span class="spec-chip">${esc(t.type)}</span><strong class="partner-item-price">₹${Number(t.base_price).toLocaleString("en-IN")}</strong></div>
      <h4>${esc(t.title)}</h4>
      <p class="partner-item-sub">${esc(t.provider)} • ${esc(t.capacity)} • Owner: ${esc(t.partner_id)}</p>
    </article>`).join("");

  // Reviews
  document.getElementById("adm-reviews-list").innerHTML = (overviewData.reviews || []).length
    ? overviewData.reviews.map(r => `
      <article class="partner-item-card">
        <div class="partner-item-top"><span class="spec-chip">${esc(r.destination_id)}</span><strong class="partner-item-price">${"★".repeat(Number(r.rating) || 5)}</strong></div>
        <h4>${esc(r.author_name)}</h4>
        <p class="partner-item-note">${esc(r.comment)}</p>
        <div class="partner-item-actions"><button type="button" class="btn-danger-outline" onclick="removeReview('${esc(r.id)}')">Delete Review</button></div>
      </article>`).join("")
    : `<div class="tip-card"><p>No traveler reviews yet.</p></div>`;
}

window.togglePartner = async function (id, isApproved) {
  const res = await fetch(`${API_BASE}/api/admin/partners/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "X-Admin-Token": adminToken },
    body: JSON.stringify({ is_approved: isApproved })
  });
  if (res.ok) { await loadOverview(); showToast(isApproved ? "Partner approved." : "Partner suspended."); }
};

window.removePartner = async function (id) {
  if (!confirm(`Delete partner ${id} and their listings?`)) return;
  const res = await fetch(`${API_BASE}/api/admin/partners/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "X-Admin-Token": adminToken }
  });
  if (res.ok) { await loadOverview(); showToast("Partner removed."); }
};

window.removeReview = async function (id) {
  if (!confirm("Delete this review permanently?")) return;
  const res = await fetch(`${API_BASE}/api/admin/reviews/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "X-Admin-Token": adminToken }
  });
  if (res.ok) { await loadOverview(); showToast("Review deleted."); }
};
