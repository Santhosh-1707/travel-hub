// Travel Hub — Room Booking (Stays) & Transport Booking (Cabs, Trains & Buses)

(function () {
  const SVC_BOOKINGS_KEY = "travelhub_service_bookings";
  const USER_TOKEN_KEY = "travelhub_user_token";
  const API_BASE = window.location.origin;

  const STAYS_CATALOG = [
    { id: "stay_ooty_tea", dest_id: "ooty_coonoor", name: "Emerald Tea Estate Bungalow", city: "Ooty & Coonoor", state: "Tamil Nadu", category: "hill", rating: 4.9, reviews: 142, price: 3200, room_type: "Valley View Deluxe Room", amenities: ["Breakfast Included", "Free Wi-Fi", "Estate Walk", "Bonfire"], free_cancel: true },
    { id: "stay_kodai_pine", dest_id: "kodaikanal", name: "Pine Valley Mist Cottages", city: "Kodaikanal", state: "Tamil Nadu", category: "hill", rating: 4.8, reviews: 98, price: 2800, room_type: "Private Balcony Cottage", amenities: ["Lake Shuttle", "Heater", "Free Wi-Fi", "Breakfast"], free_cancel: true },
    { id: "stay_madurai_inn", dest_id: "madurai_rameswaram", name: "Temple Courtyard Heritage Inn", city: "Madurai & Rameswaram", state: "Tamil Nadu", category: "heritage", rating: 4.85, reviews: 121, price: 2400, room_type: "Courtyard Family Suite", amenities: ["AC", "South Indian Breakfast", "Temple Drop", "Free Wi-Fi"], free_cancel: true },
    { id: "stay_pondi_villa", dest_id: "mahabalipuram_pondicherry", name: "Bayfront White Town Villa", city: "Mahabalipuram & Pondicherry", state: "Tamil Nadu / Puducherry", category: "beach", rating: 4.9, reviews: 116, price: 3600, room_type: "French Quarter Studio", amenities: ["AC", "Bicycle Loan", "Cafe Terrace", "Free Wi-Fi"], free_cancel: true },
    { id: "stay_munnar_boat", dest_id: "munnar", name: "Vembanad Heritage Houseboat", city: "Munnar & Alleppey", state: "Kerala", category: "houseboat", rating: 4.92, reviews: 184, price: 5800, room_type: "AC Private Houseboat Cabin", amenities: ["All Meals", "Backwater Cruise", "AC Bedroom", "Sunset Deck"], free_cancel: true },
    { id: "stay_manali_cedar", dest_id: "manali", name: "Cedar Ridge Wooden Chalet", city: "Manali & Solang Valley", state: "Himachal Pradesh", category: "hill", rating: 4.86, reviews: 165, price: 3400, room_type: "Snow-Peak Timber Suite", amenities: ["Mountain View", "Room Heater", "Breakfast", "Parking"], free_cancel: true },
    { id: "stay_jaipur_haveli", dest_id: "jaipur_udaipur", name: "Amber Courtyard Haveli", city: "Jaipur & Udaipur", state: "Rajasthan", category: "heritage", rating: 4.9, reviews: 210, price: 3900, room_type: "Jharokha Royal Room", amenities: ["Rooftop Pool", "Breakfast", "AC", "Free Wi-Fi"], free_cancel: true },
    { id: "stay_goa_palm", dest_id: "goa", name: "Anjuna Palm Boutique Stay", city: "Goa", state: "Goa", category: "beach", rating: 4.78, reviews: 154, price: 2950, room_type: "Poolside Cabana Room", amenities: ["Swimming Pool", "Scooter Desk", "AC", "Free Wi-Fi"], free_cancel: true },
    { id: "stay_kashmir_dal", dest_id: "kashmir", name: "Dal Crest Cedar Houseboat", city: "Srinagar & Gulmarg", state: "Jammu & Kashmir", category: "houseboat", rating: 4.94, reviews: 193, price: 4600, room_type: "Walnut-Carved Lake Suite", amenities: ["Shikara Ride", "Breakfast & Dinner", "Heater", "Lake View"], free_cancel: true },
    { id: "stay_coorg_estate", dest_id: "coorg", name: "Kodagu Coffee Estate Villa", city: "Coorg", state: "Karnataka", category: "boutique", rating: 4.88, reviews: 109, price: 3100, room_type: "Plantation Veranda Room", amenities: ["Coffee Tour", "Home-Cooked Meals", "Parking", "Free Wi-Fi"], free_cancel: true },
    { id: "stay_andaman_cove", dest_id: "andaman", name: "Coral Cove Beach Cabana", city: "Andaman Islands", state: "Andaman & Nicobar", category: "beach", rating: 4.91, reviews: 138, price: 4900, room_type: "Beachfront AC Cottage", amenities: ["Beach Access", "Scuba Desk", "Breakfast", "Ferry Pickup"], free_cancel: false },
    { id: "stay_thanjavur_manor", dest_id: "thanjavur_chettinad", name: "Chettinad Mansion Retreat", city: "Thanjavur & Chettinad", state: "Tamil Nadu", category: "heritage", rating: 4.84, reviews: 87, price: 2700, room_type: "Athangudi Heritage Room", amenities: ["AC", "Traditional Lunch", "Courtyard", "Free Wi-Fi"], free_cancel: true }
  ];

  const TRANSPORT_CATALOG = [
    { id: "trn_sedan", type: "cab", title: "AC Sedan Cab (Dzire / Etios)", provider: "Travel Hub Verified Cabs", capacity: "4 Seats • 2 Bags", base_price: 2200, unit_label: "per day", rate_note: "Includes 200 km/day • ₹14/km extra", tags: ["AC", "Airport Pickup", "Doorstep"], rating: 4.85 },
    { id: "trn_suv", type: "cab", title: "SUV Innova Crysta (6+1 Seater)", provider: "Travel Hub Hill Fleet", capacity: "6 Seats • 4 Bags", base_price: 3400, unit_label: "per day", rate_note: "Hill-ready • Ideal for Ooty, Munnar & Leh", tags: ["AC", "Hill Permit", "Family Friendly"], rating: 4.92 },
    { id: "trn_tempo", type: "cab", title: "Force Tempo Traveller (12 Seater)", provider: "South & North Group Fleet", capacity: "12 Seats • Large Luggage", base_price: 5200, unit_label: "per day", rate_note: "Push-back seats • Best for group tours", tags: ["Group Tour", "AC", "Experienced Driver"], rating: 4.88 },
    { id: "trn_ev", type: "cab", title: "Electric City & Outstation Cab", provider: "GreenDrive EV Transfers", capacity: "4 Seats • 2 Bags", base_price: 2400, unit_label: "per day", rate_note: "Zero-emission quiet ride • Fixed city drops", tags: ["EV Quiet Ride", "AC", "Zero Surge"], rating: 4.81 },
    { id: "trn_toy_train", type: "train", title: "Scenic Mountain Rail Desk", provider: "Heritage Rail Assist", capacity: "Per Seat • Assisted Booking", base_price: 950, unit_label: "per seat (est.)", rate_note: "Nilgiri, Kalka–Shimla & Darjeeling toy trains", tags: ["Scenic Route", "Seat Assist", "Window Pref"], rating: 4.89 },
    { id: "trn_express", type: "train", title: "Express AC Train Ticket Request", provider: "Rail Route Planner Desk", capacity: "Per Seat • 3AC / CC / EC", base_price: 1250, unit_label: "per seat (est.)", rate_note: "Vande Bharat, Shatabdi & overnight AC sleepers", tags: ["Vande Bharat", "Overnight AC", "PNR Alerts"], rating: 4.83 },
    { id: "trn_volvo", type: "bus", title: "AC Volvo Semi-Sleeper Coach", provider: "Verified Interstate Express", capacity: "Per Seat • Recliner AC", base_price: 1150, unit_label: "per seat (est.)", rate_note: "Chennai, Bengaluru, Coimbatore & hill hubs", tags: ["Recliner AC", "Live Tracking", "USB Charging"], rating: 4.76 },
    { id: "trn_sleeper", type: "bus", title: "Premium Sleeper Bus (2+1 AC)", provider: "NightCruise Coaches", capacity: "Per Berth • Blanket & AC", base_price: 1450, unit_label: "per berth (est.)", rate_note: "Overnight coastal & inter-city routes across India", tags: ["Sleeper Berth", "Ladies Safe Seat", "AC"], rating: 4.82 }
  ];

  let stayCat = "all";
  let staySearch = "";
  let staySort = "recommended";
  let trnFilter = "all";
  let activeBookingCtx = null;
  let livePartnerStays = [];
  let livePartnerTransports = [];

  function getMergedStays() {
    return [...livePartnerStays, ...STAYS_CATALOG];
  }

  function getMergedTransports() {
    return [...livePartnerTransports, ...TRANSPORT_CATALOG];
  }

  async function loadLivePartnerListings() {
    try {
      const [sRes, tRes] = await Promise.all([
        fetch(`${API_BASE}/api/stays`),
        fetch(`${API_BASE}/api/transports`),
      ]);
      if (sRes.ok) {
        const rows = await sRes.json();
        if (Array.isArray(rows)) {
          livePartnerStays = rows.map(r => ({ ...r, is_partner: true }));
        }
      }
      if (tRes.ok) {
        const rows = await tRes.json();
        if (Array.isArray(rows)) {
          livePartnerTransports = rows.map(r => ({ ...r, is_partner: true }));
        }
      }
      renderStays();
      renderTransport();
    } catch (e) {
      // Static mirror fallback keeps built-in catalog visible
    }
  }

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getDestImage(destId) {
    const dests = Array.isArray(window.STATIC_DESTINATIONS) ? window.STATIC_DESTINATIONS : [];
    const hit = dests.find(d => d.id === destId);
    return hit ? hit.image_url : "https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=800&q=80";
  }

  function getLocalBookings() {
    try {
      const arr = JSON.parse(localStorage.getItem(SVC_BOOKINGS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function saveLocalBooking(rec) {
    try {
      const list = getLocalBookings();
      list.unshift(rec);
      localStorage.setItem(SVC_BOOKINGS_KEY, JSON.stringify(list));
    } catch (e) {}
  }

  function toast(msg) {
    if (typeof window.showToast === "function") {
      window.showToast(msg);
      return;
    }
    const el = document.getElementById("toast-notification");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 2800);
  }

  function renderStays() {
    const listEl = document.getElementById("stays-listings-grid");
    const countEl = document.getElementById("stays-count-label");
    if (!listEl) return;

    const q = staySearch.trim().toLowerCase();
    let items = getMergedStays().filter(s => {
      if (stayCat !== "all" && s.category !== stayCat) return false;
      if (q && !`${s.name} ${s.city} ${s.state} ${s.room_type}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (staySort === "price_asc") items = [...items].sort((a, b) => a.price - b.price);
    else if (staySort === "price_desc") items = [...items].sort((a, b) => b.price - a.price);
    else if (staySort === "rating") items = [...items].sort((a, b) => b.rating - a.rating);

    if (countEl) countEl.textContent = `Showing ${items.length} ${items.length === 1 ? "stay" : "stays"} across India`;

    if (!items.length) {
      listEl.innerHTML = `<div class="acct-empty-card"><h3>No rooms match that filter</h3><p>Try clearing your search or choosing "All Stays".</p></div>`;
      return;
    }

    listEl.innerHTML = items.map(s => `
      <article class="st-stay-card">
        <div class="st-stay-img">
          <img src="${esc(s.image_url || getDestImage(s.dest_id))}" alt="${esc(s.name)}" loading="lazy">
          <span class="st-rating-badge">&#9733; ${Number(s.rating || 4.8).toFixed(2)}</span>
          ${s.is_partner ? `<span class="st-partner-badge">Partner Direct</span>` : ""}
        </div>
        <div class="st-stay-body">
          <div class="st-stay-meta">${esc(s.city)}, ${esc(s.state)}</div>
          <h3>${esc(s.name)}</h3>
          <div class="st-room-type">${esc(s.room_type)}</div>
          <div class="st-amenity-row">
            ${s.amenities.map(a => `<span class="st-amenity-chip">${esc(a)}</span>`).join("")}
          </div>
          ${s.free_cancel ? `<span class="st-free-tag">&#10003; Free cancellation before check-in</span>` : `<span class="st-note-tag">Pay directly at property</span>`}
        </div>
        <div class="st-stay-price-col">
          <span class="st-price-kicker">Per night</span>
          <strong class="st-price-val">&#8377;${s.price.toLocaleString("en-IN")}</strong>
          <span class="st-reviews-txt">${s.reviews} verified stays</span>
          <button type="button" class="btn-primary st-book-btn" data-book-stay="${esc(s.id)}">Reserve Room &rarr;</button>
        </div>
      </article>
    `).join("");

    listEl.querySelectorAll("[data-book-stay]").forEach(btn => {
      btn.addEventListener("click", () => {
        const stay = getMergedStays().find(x => x.id === btn.getAttribute("data-book-stay"));
        if (stay) openServiceBookingModal("room", stay);
      });
    });
  }

  function transportIcon(type) {
    if (type === "train") {
      return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="16" rx="2"></rect><path d="M4 11h16"></path><path d="M12 3v8"></path><path d="m8 19-2 3"></path><path d="m18 22-2-3"></path></svg>`;
    }
    if (type === "bus") {
      return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"></path><path d="M15 6v6"></path><path d="M2 12h19.6"></path><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"></path><circle cx="7" cy="18" r="2"></circle><circle cx="17" cy="18" r="2"></circle></svg>`;
    }
    return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 16H9m10 0h3v-3.15a1 1 0 0 0-.84-.99L16 11l-2.7-3.6a1 1 0 0 0-.8-.4H5.24a2 2 0 0 0-1.8 1.1l-.8 1.63A6 6 0 0 0 2 12.42V16h2"></path><circle cx="6.5" cy="16.5" r="2.5"></circle><circle cx="16.5" cy="16.5" r="2.5"></circle></svg>`;
  }

  function renderTransport() {
    const grid = document.getElementById("transport-listings-grid");
    if (!grid) return;
    const items = getMergedTransports().filter(t => trnFilter === "all" || t.type === trnFilter);

    grid.innerHTML = items.map(t => `
      <article class="st-trn-card">
        <div class="st-trn-top">
          <div class="st-trn-icon-wrap" aria-hidden="true">${transportIcon(t.type)}</div>
          <div class="st-trn-title-wrap">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span class="st-trn-type-pill type-${esc(t.type)}">${t.type === "cab" ? "Private Cab" : (t.type === "train" ? "Train" : "Bus")}</span>
              ${t.is_partner ? `<span class="st-partner-pill">Partner Direct</span>` : ""}
            </div>
            <h3>${esc(t.title)}</h3>
            <div class="st-room-type">${esc(t.provider)} &bull; &#9733; ${Number(t.rating || 4.8).toFixed(2)}</div>
          </div>
        </div>
        <p class="st-trn-note">${esc(t.capacity)} &mdash; ${esc(t.rate_note)}</p>
        <div class="st-amenity-row">
          ${t.tags.map(tag => `<span class="st-amenity-chip">${esc(tag)}</span>`).join("")}
        </div>
        <div class="st-trn-foot">
          <div>
            <span class="st-price-kicker">${esc(t.unit_label)}</span>
            <strong class="st-price-val">&#8377;${t.base_price.toLocaleString("en-IN")}</strong>
          </div>
          <button type="button" class="btn-primary st-book-btn" data-book-trn="${esc(t.id)}">Book Transport &rarr;</button>
        </div>
      </article>
    `).join("");

    grid.querySelectorAll("[data-book-trn]").forEach(btn => {
      btn.addEventListener("click", () => {
        const item = getMergedTransports().find(x => x.id === btn.getAttribute("data-book-trn"));
        if (item) openServiceBookingModal("transport", item);
      });
    });
  }

  function calcModalTotal() {
    if (!activeBookingCtx) return 0;
    const { type, item } = activeBookingCtx;
    const qty = Math.max(1, parseInt(document.getElementById("sb-qty")?.value || "1", 10));
    if (type === "room") {
      const ci = document.getElementById("sb-checkin")?.value;
      const co = document.getElementById("sb-checkout")?.value;
      let nights = 1;
      if (ci && co) {
        const diff = Math.round((new Date(co) - new Date(ci)) / (1000 * 60 * 60 * 24));
        if (diff > 0) nights = Math.min(30, diff);
      }
      const total = nights * qty * item.price;
      const sub = document.getElementById("sb-calc-summary");
      if (sub) sub.textContent = `${nights} ${nights === 1 ? "night" : "nights"} × ${qty} ${qty === 1 ? "room" : "rooms"} × ₹${item.price.toLocaleString("en-IN")}`;
      const val = document.getElementById("sb-calc-total");
      if (val) val.textContent = `₹${total.toLocaleString("en-IN")}`;
      return total;
    }

    const total = qty * item.base_price;
    const sub = document.getElementById("sb-calc-summary");
    if (sub) {
      const unitWord = item.type === "cab" ? (qty === 1 ? "day" : "days") : (qty === 1 ? "seat" : "seats");
      sub.textContent = `${qty} ${unitWord} × ₹${item.base_price.toLocaleString("en-IN")}`;
    }
    const val = document.getElementById("sb-calc-total");
    if (val) val.textContent = `₹${total.toLocaleString("en-IN")}`;
    return total;
  }

  function openServiceBookingModal(type, item) {
    activeBookingCtx = { type, item };
    const modal = document.getElementById("service-booking-modal");
    if (!modal) return;

    const today = new Date();
    const d1 = new Date(today.getTime() + 7 * 86400000).toISOString().slice(0, 10);
    const d2 = new Date(today.getTime() + 9 * 86400000).toISOString().slice(0, 10);

    document.getElementById("sb-modal-title").textContent = type === "room" ? "Reserve Room / Stay" : "Book Transport";
    document.getElementById("sb-modal-subtitle").textContent = type === "room" ? item.name : item.title;
    document.getElementById("sb-from-wrap").style.display = type === "transport" ? "block" : "none";
    document.getElementById("sb-checkout-wrap").style.display = type === "room" ? "block" : "none";
    document.getElementById("sb-checkin-label").textContent = type === "room" ? "Check-In Date *" : "Journey Date *";
    document.getElementById("sb-qty-label").textContent = type === "room"
      ? "Rooms"
      : (item.type === "cab" ? "Trip Days" : "Seats / Berths");
    document.getElementById("sb-dest-input").value = type === "room"
      ? `${item.city}, ${item.state}`
      : (document.getElementById("trn-to-input")?.value.trim() || "Ooty, Tamil Nadu");
    document.getElementById("sb-from-input").value = document.getElementById("trn-from-input")?.value.trim() || "Chennai";
    document.getElementById("sb-checkin").value = d1;
    document.getElementById("sb-checkout").value = d2;
    document.getElementById("sb-qty").value = "1";
    document.getElementById("sb-guests").value = "2";
    const childEl = document.getElementById("sb-children");
    if (childEl) childEl.value = "0";
    document.getElementById("sb-notes").value = "";
    document.getElementById("sb-result-box").style.display = "none";
    document.getElementById("sb-form").style.display = "flex";

    calcModalTotal();
    modal.style.display = "flex";
  }

  async function handleServiceBookingSubmit(e) {
    e.preventDefault();
    if (!activeBookingCtx) return;
    const { type, item } = activeBookingCtx;
    const btn = document.getElementById("sb-submit-btn");
    btn.disabled = true;
    btn.textContent = "Confirming request...";

    const total = calcModalTotal();
    const payload = {
      booking_type: type,
      item_id: item.id,
      item_title: type === "room" ? `${item.name} — ${item.room_type}` : item.title,
      provider_name: type === "room" ? item.name : item.provider,
      destination_name: document.getElementById("sb-dest-input").value.trim(),
      from_location: type === "transport" ? document.getElementById("sb-from-input").value.trim() : "",
      check_in: document.getElementById("sb-checkin").value,
      check_out: type === "room" ? document.getElementById("sb-checkout").value : "",
      quantity: Math.max(1, parseInt(document.getElementById("sb-qty").value || "1", 10)),
      adults_count: Math.max(1, parseInt(document.getElementById("sb-guests").value || "2", 10)),
      children_count: Math.max(0, parseInt(document.getElementById("sb-children")?.value || "0", 10)),
      guests: Math.max(1, parseInt(document.getElementById("sb-guests").value || "2", 10)) + Math.max(0, parseInt(document.getElementById("sb-children")?.value || "0", 10)),
      total_estimate: total,
      customer_name: document.getElementById("sb-name").value.trim(),
      customer_phone: document.getElementById("sb-phone").value.trim(),
      notes: document.getElementById("sb-notes").value.trim(),
      partner_id: item.partner_id || "",
      provider_phone: item.provider_phone || ""
    };

    const prefix = type === "room" ? "STAY" : "TRN";
    let bookingId = `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
    let waUrl = `https://wa.me/919000000000?text=${encodeURIComponent(`Namaste Travel Hub! Request ${bookingId} for ${payload.item_title} (${payload.destination_name}), Est. ₹${total.toLocaleString("en-IN")}.`)}`;
    let createdAt = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";

    try {
      const headers = { "Content-Type": "application/json" };
      const tok = localStorage.getItem(USER_TOKEN_KEY) || "";
      if (tok) headers["X-User-Token"] = tok;
      const res = await fetch(`${API_BASE}/api/booking`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        const data = await res.json();
        bookingId = data.booking_id || bookingId;
        waUrl = data.whatsapp_url || waUrl;
        if (data.booking && data.booking.created_at) createdAt = data.booking.created_at;
      }
    } catch (err) {
      // Offline fallback saves locally
    }

    saveLocalBooking({
      ...payload,
      id: bookingId,
      status: "Requested",
      whatsapp_url: waUrl,
      created_at: createdAt
    });

    document.getElementById("sb-form").style.display = "none";
    const resultBox = document.getElementById("sb-result-box");
    resultBox.innerHTML = `
      <div class="sb-confirmed">
        <span class="acct-status-tag st-green">Request Saved &bull; ${esc(bookingId)}</span>
        <h4>${esc(payload.item_title)}</h4>
        <p>Estimated Total: <strong>&#8377;${total.toLocaleString("en-IN")}</strong> &bull; Saved inside <strong>My Account &rarr; My Trips &amp; Bookings</strong>.</p>
        <div class="acct-booking-actions" style="justify-content:center; margin-top:12px;">
          <a href="${esc(waUrl)}" target="_blank" rel="noopener" class="btn-primary" style="text-decoration:none; width:auto;">Confirm on WhatsApp &rarr;</a>
          <a href="./account.html#bookings" class="btn-contact" style="text-decoration:none;">Open My Account</a>
        </div>
      </div>
    `;
    resultBox.style.display = "block";
    btn.disabled = false;
    btn.textContent = "Confirm Booking Request";
    toast(`${type === "room" ? "Room" : "Transport"} booking ${bookingId} saved!`);
  }

  window.openStaysTab = function (query = "") {
    if (typeof switchTab === "function") switchTab("tab-stays");
    if (query) {
      staySearch = query;
      const input = document.getElementById("stays-search-input");
      if (input) input.value = query;
      renderStays();
    }
  };

  window.openTransportTab = function (filterType = "all", toCity = "") {
    if (typeof switchTab === "function") switchTab("tab-transport");
    if (filterType) {
      trnFilter = filterType;
      document.querySelectorAll("[data-trn-filter]").forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-trn-filter") === filterType);
      });
    }
    if (toCity) {
      const toEl = document.getElementById("trn-to-input");
      if (toEl) toEl.value = toCity;
    }
    renderTransport();
  };

  function initStaysAndTransport() {
    renderStays();
    renderTransport();
    loadLivePartnerListings();

    const searchInput = document.getElementById("stays-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        staySearch = searchInput.value;
        renderStays();
      });
    }

    const sortSel = document.getElementById("stays-sort-select");
    if (sortSel) {
      sortSel.addEventListener("change", () => {
        staySort = sortSel.value;
        renderStays();
      });
    }

    document.querySelectorAll("[data-stay-cat]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-stay-cat]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        stayCat = btn.getAttribute("data-stay-cat") || "all";
        renderStays();
      });
    });

    document.querySelectorAll("[data-trn-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-trn-filter]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        trnFilter = btn.getAttribute("data-trn-filter") || "all";
        renderTransport();
      });
    });

    const modal = document.getElementById("service-booking-modal");
    document.getElementById("close-sb-btn")?.addEventListener("click", () => {
      if (modal) modal.style.display = "none";
    });
    modal?.addEventListener("click", (e) => {
      if (e.target === modal) modal.style.display = "none";
    });

    ["sb-qty", "sb-checkin", "sb-checkout"].forEach(id => {
      document.getElementById(id)?.addEventListener("change", calcModalTotal);
      document.getElementById(id)?.addEventListener("input", calcModalTotal);
    });
    document.getElementById("sb-form")?.addEventListener("submit", handleServiceBookingSubmit);
  }

  document.addEventListener("DOMContentLoaded", initStaysAndTransport);
})();
