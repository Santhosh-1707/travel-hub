# 🇮🇳 Travel Hub - India Tourism & Local Guides Platform

An AI-powered mobile web application (PWA) that empowers tourists to discover the best destinations across India and instantly connects them directly with verified, licensed local tour guides and operators with zero middleman commissions.

---

## 🌟 Key Features

1. **AI Destination Matcher & Itinerary Planner**:
   - Matches party size (*Family, Couple, Friends, Solo*), budget tier (*Budget, Moderate, Luxury*), duration, and travel style.
   - Dual-engine design: powered by **Google Gemini 3.5 Flash Lite** with an automatic built-in intelligent fallback heuristic engine.
   - Generates tailored **Day-by-Day Itineraries** with regional culinary and cultural recommendations.

2. **Verified Local Tourist Agents Directory**:
   - 41 verified local guides and operators across India — including **6 Tamil Nadu destinations** (Ooty & Coonoor, Kodaikanal, Madurai & Rameswaram, Kanyakumari, Mahabalipuram & Pondicherry, Thanjavur & Chettinad), plus South, North, West, East, and Northeast India.
   - Credential badges: *Govt. Approved*, *Top Rated 2026*, *Archaeological Survey of India Certified*, *Himalayan Trek Specialist*, *TN Tourism Verified*, *PADI Master Scuba Trainer*.
   - Direct 1-tap **WhatsApp Deep-Linking** pre-filled with trip dates, passenger counts, and travel notes.
   - Transparent pricing in ₹ (INR) without intermediary commission cuts.

3. **Trip Cost Breakdown Estimator**:
   - Real-time expense breakdown for Accommodation, Private Cab & Transfers, Certified Guide Fees, and Regional Food & Passes based on party size and budget.

4. **1-Click WhatsApp Itinerary Sharing & Export**:
   - Copy a formatted WhatsApp-ready travel plan with daily highlights and local guide contact details in a single tap.
   - Print or save clean travel summary sheets.

5. **Persistent Booking & Lead Tracker**:
   - Captured enquiries are saved persistently in **Vercel Neon Postgres** (production) or local SQLite (`travelhub.db`) with live status syncing between Travelers and Local Guides.
   - Includes a **full-page Destination Details & Viewpoints view**, live **Cost Calculator**, **Wishlist**, **Side-by-Side Compare**, **Google Maps viewpoint links**, **Smart Packing Checklist**, and [legal.html](frontend/legal.html) Privacy & Terms.

6. **Offline PWA & Mobile Native Experience**:
   - Sleek responsive mobile mockup frame for laptop presentations.
   - Service worker offline caching for remote Himalayan and island locations with poor connectivity.
   - Installable as a native app on iOS & Android ("Add to Home Screen").

---

## 🌐 Live Production Website & Static Backup

- **Primary Website (Vercel Production — Full Stack + Neon Postgres):** https://travel-hub-green.vercel.app
  - Traveler Sign In / Create Account: https://travel-hub-green.vercel.app/auth.html
  - Local Guide / Agent Portal: https://travel-hub-green.vercel.app/agent.html
  - Privacy Policy & Terms: https://travel-hub-green.vercel.app/legal.html
- **Static Backup Mirror (GitHub Pages — Offline Fallback):** https://santhosh-1707.github.io/travel-hub/

In GitHub Pages static fallback mode:
- All 22 curated Indian destinations and 41 verified guides load instantly from `static_data.js`.
- Wishlist, packing checklists, comparisons, and WhatsApp links work fully offline.

---

## 🚀 How to Run for Demo

### Step 1: Start the Server
```bash
python run_app.py
```

### Step 2: Open in Browser
- **On Laptop / Presentation Screen**: [http://localhost:8000](http://localhost:8000)
- **On Phone (Live Full Stack)**: https://travel-hub-green.vercel.app
- **API Documentation (Swagger)**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Live Leads JSON**: [http://localhost:8000/api/enquiries](http://localhost:8000/api/enquiries)

---

## 🧪 Running Automated Tests

Run the complete isolated integration test suite (uses a temporary SQLite DB, never modifies real data):
```bash
python tests/test_app.py
```
Or run the direct module test:
```bash
python tests/test_direct.py
```

---

## 📁 Project Structure

```text
├── app.py                  # Vercel FastAPI entry point
├── run_app.py              # Local server launcher
├── requirements.txt        # Python dependencies
├── backend/
│   ├── app/                # FastAPI backend, AI service, models & auth
│   └── data/               # Local SQLite database (travelhub.db)
├── frontend/
│   ├── *.html              # App pages (index, account, admin, agent, auth, legal)
│   ├── css/                # Stylesheets (styles.css)
│   ├── js/                 # Application & feature scripts
│   ├── assets/             # Logos & PWA icons
│   ├── manifest.json       # Web app manifest
│   ├── service-worker.js   # Offline PWA service worker
│   └── robots.txt / sitemap.xml
├── docs/                   # GitHub Pages mirror (run `python scripts/sync_docs.py`)
├── supabase/               # Supabase / Postgres schema SQL
├── tests/                  # Automated integration & module tests
├── scripts/                # sync_docs.py & public tunnel launcher scripts
├── guides/                 # Demo guide, Android APK guide & project report
└── tools/                  # Local gitignored tunnel binaries & runtime files
```

---

## 🛠️ Architecture & Tech Stack

- **Backend**: Python 3 FastAPI (Asynchronous, High-Performance)
- **Database**: SQLite3 with persistent enquiry logging (`backend/app/db.py`)
- **AI Service**: Google Gemini 3.5 Flash Lite via `google-genai` SDK + Heuristic Fallback Engine
- **Frontend**: Mobile-First HTML5, Modern CSS Variables, Vanilla JS, Service Worker (`service-worker.js`), Web App Manifest
