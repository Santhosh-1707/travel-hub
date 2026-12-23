// Travel Hub — Animated Traveler Auth Page Logic

const API_BASE = window.location.origin;
const USER_TOKEN_KEY = "travelhub_user_token";
const PENDING_BOOKING_KEY = "travelhub_pending_booking";

const SHOWCASE_SPOTS = [
  {
    region: "Jammu & Kashmir",
    guides: "2 Verified Guides",
    name: "Srinagar, Gulmarg & Pahalgam",
    tagline: "Floating houseboats, saffron valleys, and snow-dusted gondola rides."
  },
  {
    region: "Kerala",
    guides: "3 Verified Guides",
    name: "Munnar & Alleppey Backwaters",
    tagline: "Misty emerald tea plantations and serene overnight houseboat cruises."
  },
  {
    region: "Andaman & Nicobar",
    guides: "2 Verified Guides",
    name: "Havelock & Neil Islands",
    tagline: "Turquoise coral reefs, bioluminescent kayaks, and pristine white sands."
  },
  {
    region: "Himachal Pradesh",
    guides: "3 Verified Guides",
    name: "Manali & Solang Valley",
    tagline: "Pine ridges, high-altitude passes, and guided Himalayan trails."
  }
];

let activeSlideIdx = 0;
let slideTimer = null;

document.addEventListener("DOMContentLoaded", () => {
  initShowcaseCarousel();
  initModeSwitcher();
  initPasswordToggles();
  initPasswordStrength();
  checkPendingBooking();
  initAuthForms();
});

function initShowcaseCarousel() {
  const slides = document.querySelectorAll("#auth-bg-slides .auth-bg-slide");
  const dots = document.querySelectorAll("#auth-slide-dots .auth-dot");
  if (!slides.length) return;

  function goToSlide(idx) {
    activeSlideIdx = idx % slides.length;
    slides.forEach((s, i) => s.classList.toggle("active", i === activeSlideIdx));
    dots.forEach((d, i) => d.classList.toggle("active", i === activeSlideIdx));

    const spot = SHOWCASE_SPOTS[activeSlideIdx];
    const card = document.getElementById("auth-spot-card");
    if (spot && card) {
      card.classList.remove("spot-swap");
      void card.offsetWidth;
      document.getElementById("auth-spot-region").textContent = spot.region;
      document.getElementById("auth-spot-guides").textContent = spot.guides;
      document.getElementById("auth-spot-name").textContent = spot.name;
      document.getElementById("auth-spot-tagline").textContent = spot.tagline;
      card.classList.add("spot-swap");
    }
  }

  dots.forEach(dot => {
    dot.addEventListener("click", () => {
      const idx = parseInt(dot.getAttribute("data-slide"), 10) || 0;
      goToSlide(idx);
      clearInterval(slideTimer);
      slideTimer = setInterval(() => goToSlide(activeSlideIdx + 1), 4800);
    });
  });

  slideTimer = setInterval(() => goToSlide(activeSlideIdx + 1), 4800);
}

function setAuthMode(mode) {
  const slider = document.getElementById("auth-slider-tabs");
  const buttons = document.querySelectorAll(".auth-slider-btn");
  const loginForm = document.getElementById("page-login-form");
  const regForm = document.getElementById("page-register-form");
  const heading = document.getElementById("auth-heading");
  const sub = document.getElementById("auth-sub");

  slider.setAttribute("data-active", mode);
  buttons.forEach(btn => {
    const isActive = btn.getAttribute("data-mode") === mode;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });

  if (mode === "register") {
    loginForm.style.display = "none";
    loginForm.classList.remove("active");
    regForm.style.display = "flex";
    void regForm.offsetWidth;
    regForm.classList.add("active");
    heading.textContent = "Create your traveler account";
    sub.textContent = "Book verified local guides directly and track every trip in one place.";
  } else {
    regForm.style.display = "none";
    regForm.classList.remove("active");
    loginForm.style.display = "flex";
    void loginForm.offsetWidth;
    loginForm.classList.add("active");
    heading.textContent = "Welcome back, traveler";
    sub.textContent = "Sign in to book trips with verified guides and track your booking status.";
  }
}

function initModeSwitcher() {
  const params = new URLSearchParams(window.location.search);
  const initialMode = params.get("mode") === "register" ? "register" : "login";
  setAuthMode(initialMode);

  document.querySelectorAll(".auth-slider-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      setAuthMode(btn.getAttribute("data-mode") || "login");
    });
  });

  document.querySelectorAll("[data-jump-mode]").forEach(btn => {
    btn.addEventListener("click", () => {
      setAuthMode(btn.getAttribute("data-jump-mode") || "login");
    });
  });
}

function initPasswordToggles() {
  document.querySelectorAll("[data-toggle-pw]").forEach(btn => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-toggle-pw");
      const input = document.getElementById(targetId);
      if (!input) return;
      const isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";
      btn.classList.toggle("revealed", isHidden);
    });
  });
}

function initPasswordStrength() {
  const input = document.getElementById("page-reg-pass");
  const bar = document.getElementById("pw-meter-bar");
  const label = document.getElementById("pw-meter-label");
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

function checkPendingBooking() {
  try {
    const raw = sessionStorage.getItem(PENDING_BOOKING_KEY);
    if (!raw) return;
    const ctx = JSON.parse(raw);
    if (ctx && ctx.agentName) {
      const banner = document.getElementById("auth-pending-banner");
      const text = document.getElementById("auth-pending-text");
      if (banner && text) {
        text.textContent = `Sign in or create an account to continue booking with ${ctx.agentName}.`;
        banner.style.display = "flex";
      }
    }
  } catch (err) {
    // Ignore storage parse error
  }
}

function showSuccessAndRedirect(name, isNew) {
  document.getElementById("page-login-form").style.display = "none";
  document.getElementById("page-register-form").style.display = "none";
  document.getElementById("auth-slider-tabs").style.display = "none";
  document.getElementById("auth-pending-banner").style.display = "none";
  document.querySelector(".auth-card-head").style.display = "none";

  const successBox = document.getElementById("auth-success-state");
  document.getElementById("auth-success-title").textContent = isNew
    ? `Welcome to Travel Hub, ${name}!`
    : `Welcome back, ${name}!`;
  const hasPending = Boolean(sessionStorage.getItem(PENDING_BOOKING_KEY));
  document.getElementById("auth-success-desc").textContent = hasPending
    ? "Opening your trip booking form..."
    : "Taking you to My Account...";

  successBox.style.display = "flex";
  setTimeout(() => {
    window.location.href = hasPending ? "./" : "./account.html";
  }, 1100);
}

function initAuthForms() {
  const loginForm = document.getElementById("page-login-form");
  const regForm = document.getElementById("page-register-form");

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = document.getElementById("page-login-error");
    const btn = document.getElementById("page-login-submit");
    errBox.style.display = "none";
    btn.disabled = true;
    btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>Signing in...</span>`;

    try {
      const res = await fetch(`${API_BASE}/api/user/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: document.getElementById("page-login-ident").value.trim(),
          password: document.getElementById("page-login-pass").value
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Sign in failed");

      localStorage.setItem(USER_TOKEN_KEY, data.token);
      showSuccessAndRedirect(data.user.name, false);
    } catch (err) {
      errBox.textContent = err.message;
      errBox.style.display = "block";
      btn.disabled = false;
      btn.innerHTML = `<span>Sign In to Travel Hub</span>`;
    }
  });

  regForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const errBox = document.getElementById("page-reg-error");
    const btn = document.getElementById("page-reg-submit");
    errBox.style.display = "none";
    btn.disabled = true;
    btn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span><span>Creating account...</span>`;

    try {
      const res = await fetch(`${API_BASE}/api/user/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: document.getElementById("page-reg-name").value.trim(),
          email: document.getElementById("page-reg-email").value.trim(),
          phone: document.getElementById("page-reg-phone").value.trim(),
          home_city: document.getElementById("page-reg-city").value.trim(),
          password: document.getElementById("page-reg-pass").value
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Could not create account");

      localStorage.setItem(USER_TOKEN_KEY, data.token);
      showSuccessAndRedirect(data.user.name, true);
    } catch (err) {
      errBox.textContent = err.message;
      errBox.style.display = "block";
      btn.disabled = false;
      btn.innerHTML = `<span>Create Free Account</span>`;
    }
  });
}
