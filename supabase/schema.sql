-- Travel Hub — Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Paste into Supabase Dashboard -> SQL Editor -> Run.
-- Safe to re-run (uses CREATE TABLE IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS public.users (
    id TEXT PRIMARY KEY,
    auth_user_id TEXT DEFAULT '',
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT NOT NULL,
    home_city TEXT DEFAULT '',
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    agency_name TEXT NOT NULL,
    destination_id TEXT NOT NULL,
    destination_name TEXT NOT NULL,
    state TEXT NOT NULL,
    phone TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    rating REAL DEFAULT 4.8,
    review_count INTEGER DEFAULT 0,
    badge TEXT DEFAULT 'Verified Partner',
    languages TEXT NOT NULL,
    specialties TEXT NOT NULL,
    price_starts_from INTEGER DEFAULT 2000,
    price_unit TEXT DEFAULT 'per day (Full Guide Service)',
    bio TEXT DEFAULT '',
    experience_years INTEGER DEFAULT 1,
    partner_types TEXT DEFAULT 'guide',
    is_approved INTEGER DEFAULT 1,
    password_hash TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.partner_stays (
    id TEXT PRIMARY KEY,
    partner_id TEXT NOT NULL,
    dest_id TEXT NOT NULL,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    category TEXT DEFAULT 'boutique',
    room_type TEXT NOT NULL,
    price INTEGER NOT NULL,
    rating REAL DEFAULT 4.8,
    reviews INTEGER DEFAULT 0,
    amenities TEXT DEFAULT '[]',
    image_url TEXT DEFAULT '',
    free_cancel INTEGER DEFAULT 1,
    is_active INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.partner_transports (
    id TEXT PRIMARY KEY,
    partner_id TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    provider TEXT NOT NULL,
    capacity TEXT DEFAULT '',
    base_price INTEGER NOT NULL,
    unit_label TEXT DEFAULT 'per day',
    rate_note TEXT DEFAULT '',
    tags TEXT DEFAULT '[]',
    rating REAL DEFAULT 4.8,
    is_active INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.enquiries (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    destination_id TEXT NOT NULL,
    destination_name TEXT NOT NULL,
    agent_id TEXT NOT NULL,
    agent_name TEXT NOT NULL,
    agency_name TEXT NOT NULL,
    traveler_name TEXT NOT NULL,
    traveler_phone TEXT NOT NULL,
    travel_dates TEXT,
    num_travelers INTEGER DEFAULT 2,
    adults_count INTEGER DEFAULT 2,
    children_count INTEGER DEFAULT 0,
    notes TEXT,
    whatsapp_url TEXT,
    status TEXT DEFAULT 'New Lead',
    agent_notes TEXT DEFAULT '',
    updated_at TEXT DEFAULT '',
    user_id TEXT DEFAULT '',
    payment_status TEXT DEFAULT 'Unpaid',
    payment_ref TEXT DEFAULT '',
    payment_method TEXT DEFAULT '',
    paid_amount INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.user_wallet_txns (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    txn_type TEXT NOT NULL,
    amount INTEGER NOT NULL,
    description TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.user_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    device_name TEXT NOT NULL,
    device_type TEXT DEFAULT 'desktop',
    browser TEXT DEFAULT 'Browser',
    os_name TEXT DEFAULT 'Device',
    ip_address TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    last_active_at TEXT NOT NULL,
    revoked INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.service_bookings (
    id TEXT PRIMARY KEY,
    user_id TEXT DEFAULT '',
    booking_type TEXT NOT NULL,
    item_id TEXT NOT NULL,
    item_title TEXT NOT NULL,
    provider_name TEXT DEFAULT '',
    destination_name TEXT NOT NULL,
    from_location TEXT DEFAULT '',
    check_in TEXT DEFAULT '',
    check_out TEXT DEFAULT '',
    quantity INTEGER DEFAULT 1,
    guests INTEGER DEFAULT 2,
    adults_count INTEGER DEFAULT 2,
    children_count INTEGER DEFAULT 0,
    total_estimate INTEGER DEFAULT 0,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    notes TEXT DEFAULT '',
    status TEXT DEFAULT 'Requested',
    whatsapp_url TEXT DEFAULT '',
    partner_id TEXT DEFAULT '',
    room_number TEXT DEFAULT '',
    provider_phone TEXT DEFAULT '',
    payment_status TEXT DEFAULT 'Unpaid',
    payment_ref TEXT DEFAULT '',
    payment_method TEXT DEFAULT '',
    paid_amount INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.destination_reviews (
    id TEXT PRIMARY KEY,
    destination_id TEXT NOT NULL,
    user_id TEXT DEFAULT '',
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL DEFAULT 5,
    comment TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- Enable Row Level Security (RLS) on all tables.
-- Backend server connects via Postgres role (bypasses RLS safely for API operations),
-- while direct public anon access via PostgREST is restricted by default.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_stays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_transports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.destination_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_wallet_txns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_bookings ENABLE ROW LEVEL SECURITY;

-- Public read-only access for verified guide directory (non-secret fields only via API)
DROP POLICY IF EXISTS "Public can view own user profile" ON public.users;
CREATE POLICY "Public can view own user profile"
    ON public.users FOR SELECT
    USING (auth.uid()::text = auth_user_id);

DROP POLICY IF EXISTS "Public can view own wallet txns" ON public.user_wallet_txns;
CREATE POLICY "Public can view own wallet txns"
    ON public.user_wallet_txns FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = user_wallet_txns.user_id
              AND u.auth_user_id = auth.uid()::text
        )
    );

DROP POLICY IF EXISTS "Public can view own service bookings" ON public.service_bookings;
CREATE POLICY "Public can view own service bookings"
    ON public.service_bookings FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM public.users u
            WHERE u.id = service_bookings.user_id
              AND u.auth_user_id = auth.uid()::text
        )
    );
