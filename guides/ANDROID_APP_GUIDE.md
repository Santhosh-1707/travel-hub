# Travel Hub — Custom Domain & Android APK / Google Play Store Guide

Your Travel Hub web app (`https://travel-hub-green.vercel.app`) is already a **PWA-ready app** with a valid `manifest.json`, `icon-192.png`, `icon-512.png`, and offline `service-worker.js`.

---

## Part 1: Connect a Custom Domain on Vercel (5 Minutes)

1. Buy a domain (e.g., `travelhubindia.in` or `travelhub.com`) from **Namecheap**, **GoDaddy**, **Cloudflare**, or directly inside **Vercel Domains**.
2. Open **Vercel → `travel-hub` → Settings → Domains**:
   `https://vercel.com/santhosh-d/travel-hub/settings/domains`
3. Type your domain name and click **Add**.
4. Vercel displays the exact DNS records to copy into your domain registrar:
   - **Apex (`@`):** `A` record → `76.76.21.21`
   - **`www`:** `CNAME` record → `cname.vercel-dns.com`
5. Wait 5–30 minutes — Vercel automatically provisions free **HTTPS / SSL**!

---

## Part 2: Convert Travel Hub into a Real Android `.apk` / Play Store `.aab`

### Option A — Fastest & Easiest: **PWABuilder** (No Coding Needed!)
1. Go to **https://www.pwabuilder.com/**
2. Enter your live URL: `https://travel-hub-green.vercel.app` (or your custom domain once connected).
3. Click **Start** → wait for the PWA score card (Manifest & Service Worker should both pass!).
4. Click **Package for stores** → select **Android** → **Generate Package**.
5. Download the ZIP containing:
   - **`Travel Hub.apk`** (install directly on any Android phone for testing!)
   - **`Travel Hub.aab`** (upload straight to **Google Play Console**!)
   - **`signing.keystore`** (KEEP THIS SAFE — required for future app updates!)

### Option B — Google Official CLI: **Bubblewrap (TWA)**
```bash
npm install -g @bubblewrap/cli
bubblewrap init --manifest=https://travel-hub-green.vercel.app/manifest.json
bubblewrap build
```
This outputs `app-release-signed.apk` and `app-release-bundle.aab`.

---

## Part 3: Publish to Google Play Store
1. Create a **Google Play Console** developer account (`$25` one-time fee).
2. Upload your signed **`.aab`** file + `512×512` icon (`frontend/assets/icon-512.png`) + phone screenshots + privacy policy link (`https://travel-hub-green.vercel.app/legal.html`).
3. To remove the browser address bar inside the Android app, copy the **SHA-256 fingerprint** from Google Play / PWABuilder into `.well-known/assetlinks.json` and deploy it on Vercel.

---

## Production Security Checklist
- Set **`ADMIN_PASSCODE`** on **Vercel → Settings → Environment Variables** to protect `/admin.html` with your private passcode.
- Optional: set **`RAZORPAY_KEY_ID`** when switching payments from UPI/Demo test mode to live Razorpay production settlement.
- **`SUPABASE_DB_URL`**, **`SUPABASE_URL`**, **`SUPABASE_ANON_KEY`**, and **`GEMINI_API_KEY`** are already live on Vercel!
