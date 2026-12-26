import base64
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:
    psycopg = None
    dict_row = None

from .data import AGENTS, DESTINATIONS

_LEGACY_DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bharatyatra.db")
_PRIMARY_DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "travelhub.db")
DB_PATH = _PRIMARY_DB_PATH if os.path.exists(_PRIMARY_DB_PATH) or not os.path.exists(_LEGACY_DB_PATH) else _LEGACY_DB_PATH
_ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

DEFAULT_DEMO_AGENT_PASSCODE = "agent123"
ALLOWED_LEAD_STATUSES = {"New Lead", "Contacted", "Quoted", "Booked", "Cancelled", "Archived"}
ALLOWED_PARTNER_TYPES = {"guide", "stay", "transport"}
ALLOWED_BOOKING_STATUSES = {"Requested", "Confirmed", "Completed", "Cancelled"}

_ENQUIRIES_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS enquiries (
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
    user_id TEXT DEFAULT ''
)
"""

_USERS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    auth_user_id TEXT DEFAULT '',
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT NOT NULL,
    home_city TEXT DEFAULT '',
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
)
"""

_USER_WALLET_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS user_wallet_txns (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    txn_type TEXT NOT NULL,
    amount INTEGER NOT NULL,
    description TEXT DEFAULT '',
    created_at TEXT NOT NULL
)
"""

_USER_SESSIONS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS user_sessions (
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
)
"""

_SERVICE_BOOKINGS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS service_bookings (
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
    created_at TEXT NOT NULL
)
"""

_DESTINATION_REVIEWS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS destination_reviews (
    id TEXT PRIMARY KEY,
    destination_id TEXT NOT NULL,
    user_id TEXT DEFAULT '',
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL DEFAULT 5,
    comment TEXT NOT NULL,
    created_at TEXT NOT NULL
)
"""

_PARTNER_STAYS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS partner_stays (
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
)
"""

_PARTNER_TRANSPORTS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS partner_transports (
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
)
"""

_AGENTS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS agents (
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
    password_hash TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
)
"""

_initialized_targets = set()


def _load_local_env() -> None:
    """Load unset environment variables from .env.local or .env in the project root."""
    for filename in (".env.local", ".env"):
        env_file = os.path.join(_ROOT_DIR, filename)
        if not os.path.exists(env_file):
            continue
        try:
            with open(env_file, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        k, v = line.split("=", 1)
                        k = k.strip()
                        v = v.strip().strip('"').strip("'")
                        if k and k not in os.environ and v:
                            os.environ[k] = v
        except Exception:
            pass


def _get_postgres_url() -> Optional[str]:
    """Return the configured PostgreSQL URL (preferring Supabase over Neon)."""
    _load_local_env()
    has_supabase = bool(
        (os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or "").strip()
    )
    ordered_keys = (
        "SUPABASE_DB_URL",
        "SUPABASE_POSTGRES_URL",
        "SUPABASE_POSTGRES_PRISMA_URL",
        "POSTGRES_URL",
        "POSTGRES_PRISMA_URL",
        "POSTGRES_URL_NON_POOLING",
        "DATABASE_URL",
        "TRAVEL_HUB_DB_DATABASE_URL",
        "TRAVEL_HUB_DB_POSTGRES_URL",
        "TRAVEL_HUB_DB_POSTGRES_PRISMA_URL",
    ) if has_supabase else (
        "SUPABASE_DB_URL",
        "SUPABASE_POSTGRES_URL",
        "TRAVEL_HUB_DB_DATABASE_URL",
        "TRAVEL_HUB_DB_POSTGRES_URL",
        "TRAVEL_HUB_DB_POSTGRES_PRISMA_URL",
        "DATABASE_URL",
        "POSTGRES_URL",
        "POSTGRES_PRISMA_URL",
    )
    for key in ordered_keys:
        val = (os.environ.get(key) or "").strip()
        if val.startswith(("postgres://", "postgresql://")):
            return val
    return None


def get_database_info() -> Dict[str, Any]:
    """Describe the active database backend without exposing credentials."""
    _load_local_env()
    pg_url = _get_postgres_url()
    if pg_url:
        is_supa = (
            "supabase" in pg_url.lower()
            or pg_url == (os.environ.get("SUPABASE_DB_URL") or "").strip()
            or pg_url == (os.environ.get("SUPABASE_POSTGRES_URL") or "").strip()
        )
        provider = "supabase" if is_supa else "vercel-neon"
        return {"backend": "postgres", "provider": provider, "configured": True}
    return {"backend": "sqlite", "provider": "local", "configured": True}


from urllib.parse import quote

def _normalize_postgres_url(raw_url: str) -> str:
    """Safely percent-encode special characters (spaces, '@', etc.) inside the password part of a Postgres URI."""
    url = (raw_url or "").strip()
    if "://" not in url:
        return url
    scheme, rest = url.split("://", 1)
    if "@" not in rest:
        return url
    userinfo, hostpart = rest.rsplit("@", 1)
    if ":" not in userinfo:
        return url
    user, password = userinfo.split(":", 1)
    # Remove accidental surrounding [ ] brackets if copied straight from a template
    if password.startswith("[") and password.endswith("]"):
        password = password[1:-1]
    # Avoid double-encoding if already percent-encoded
    if "%" not in password:
        password = quote(password, safe="")
    return f"{scheme}://{user}:{password}@{hostpart}"


def get_connection():
    """Return a database connection for Postgres (when configured) or local SQLite."""
    pg_url = _get_postgres_url()
    if pg_url:
        if psycopg is None:
            raise RuntimeError(
                "DATABASE_URL is configured for PostgreSQL, but 'psycopg' is not installed. "
                "Install it with: pip install \"psycopg[binary]>=3.2.0\""
            )
        safe_url = _normalize_postgres_url(pg_url)
        connect_kwargs: Dict[str, Any] = {"row_factory": dict_row}
        if ":6543" in safe_url or "pooler.supabase.com" in safe_url.lower():
            connect_kwargs["prepare_threshold"] = None
        return psycopg.connect(safe_url, **connect_kwargs)

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _is_postgres() -> bool:
    return _get_postgres_url() is not None


def _ph() -> str:
    return "%s" if _is_postgres() else "?"


def _ensure_enquiries_columns(cursor, is_pg: bool) -> None:
    """Safely add agent and user workflow columns to pre-existing enquiries tables."""
    if is_pg:
        cursor.execute("ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS agent_notes TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS updated_at TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS user_id TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS adults_count INTEGER DEFAULT 2")
        cursor.execute("ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS children_count INTEGER DEFAULT 0")
        cursor.execute("ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'Unpaid'")
        cursor.execute("ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS payment_ref TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS paid_amount INTEGER DEFAULT 0")
    else:
        cursor.execute("PRAGMA table_info(enquiries)")
        existing = {row[1] for row in cursor.fetchall()}
        if "agent_notes" not in existing:
            cursor.execute("ALTER TABLE enquiries ADD COLUMN agent_notes TEXT DEFAULT ''")
        if "updated_at" not in existing:
            cursor.execute("ALTER TABLE enquiries ADD COLUMN updated_at TEXT DEFAULT ''")
        if "user_id" not in existing:
            cursor.execute("ALTER TABLE enquiries ADD COLUMN user_id TEXT DEFAULT ''")
        if "adults_count" not in existing:
            cursor.execute("ALTER TABLE enquiries ADD COLUMN adults_count INTEGER DEFAULT 2")
        if "children_count" not in existing:
            cursor.execute("ALTER TABLE enquiries ADD COLUMN children_count INTEGER DEFAULT 0")
        if "payment_status" not in existing:
            cursor.execute("ALTER TABLE enquiries ADD COLUMN payment_status TEXT DEFAULT 'Unpaid'")
        if "payment_ref" not in existing:
            cursor.execute("ALTER TABLE enquiries ADD COLUMN payment_ref TEXT DEFAULT ''")
        if "payment_method" not in existing:
            cursor.execute("ALTER TABLE enquiries ADD COLUMN payment_method TEXT DEFAULT ''")
        if "paid_amount" not in existing:
            cursor.execute("ALTER TABLE enquiries ADD COLUMN paid_amount INTEGER DEFAULT 0")


def _ensure_users_columns(cursor, is_pg: bool) -> None:
    """Safely add auth_user_id column for Supabase Auth linking."""
    if is_pg:
        cursor.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_user_id TEXT DEFAULT ''")
    else:
        cursor.execute("PRAGMA table_info(users)")
        existing = {row[1] for row in cursor.fetchall()}
        if "auth_user_id" not in existing:
            cursor.execute("ALTER TABLE users ADD COLUMN auth_user_id TEXT DEFAULT ''")


def _ensure_agents_columns(cursor, is_pg: bool) -> None:
    """Safely add partner_types column to pre-existing agents tables."""
    if is_pg:
        cursor.execute("ALTER TABLE agents ADD COLUMN IF NOT EXISTS partner_types TEXT DEFAULT 'guide'")
        cursor.execute("ALTER TABLE agents ADD COLUMN IF NOT EXISTS is_approved INTEGER DEFAULT 1")
    else:
        cursor.execute("PRAGMA table_info(agents)")
        existing = {row[1] for row in cursor.fetchall()}
        if "partner_types" not in existing:
            cursor.execute("ALTER TABLE agents ADD COLUMN partner_types TEXT DEFAULT 'guide'")
        if "is_approved" not in existing:
            cursor.execute("ALTER TABLE agents ADD COLUMN is_approved INTEGER DEFAULT 1")


def _ensure_service_bookings_columns(cursor, is_pg: bool) -> None:
    """Safely add partner_id column to pre-existing service_bookings tables."""
    if is_pg:
        cursor.execute("ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS partner_id TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS adults_count INTEGER DEFAULT 2")
        cursor.execute("ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS children_count INTEGER DEFAULT 0")
        cursor.execute("ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS room_number TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS provider_phone TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'Unpaid'")
        cursor.execute("ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS payment_ref TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE service_bookings ADD COLUMN IF NOT EXISTS paid_amount INTEGER DEFAULT 0")
    else:
        cursor.execute("PRAGMA table_info(service_bookings)")
        existing = {row[1] for row in cursor.fetchall()}
        if "partner_id" not in existing:
            cursor.execute("ALTER TABLE service_bookings ADD COLUMN partner_id TEXT DEFAULT ''")
        if "adults_count" not in existing:
            cursor.execute("ALTER TABLE service_bookings ADD COLUMN adults_count INTEGER DEFAULT 2")
        if "children_count" not in existing:
            cursor.execute("ALTER TABLE service_bookings ADD COLUMN children_count INTEGER DEFAULT 0")
        if "room_number" not in existing:
            cursor.execute("ALTER TABLE service_bookings ADD COLUMN room_number TEXT DEFAULT ''")
        if "provider_phone" not in existing:
            cursor.execute("ALTER TABLE service_bookings ADD COLUMN provider_phone TEXT DEFAULT ''")
        if "payment_status" not in existing:
            cursor.execute("ALTER TABLE service_bookings ADD COLUMN payment_status TEXT DEFAULT 'Unpaid'")
        if "payment_ref" not in existing:
            cursor.execute("ALTER TABLE service_bookings ADD COLUMN payment_ref TEXT DEFAULT ''")
        if "payment_method" not in existing:
            cursor.execute("ALTER TABLE service_bookings ADD COLUMN payment_method TEXT DEFAULT ''")
        if "paid_amount" not in existing:
            cursor.execute("ALTER TABLE service_bookings ADD COLUMN paid_amount INTEGER DEFAULT 0")


def _seed_default_agents(cursor, is_pg: bool) -> None:
    """Populate initial verified agents if not already stored."""
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    sql = (
        """
        INSERT INTO agents (
            id, name, agency_name, destination_id, destination_name, state,
            phone, whatsapp, rating, review_count, badge, languages, specialties,
            price_starts_from, price_unit, bio, experience_years, password_hash,
            created_at, updated_at
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        ON CONFLICT (id) DO NOTHING
        """
        if is_pg
        else """
        INSERT OR IGNORE INTO agents (
            id, name, agency_name, destination_id, destination_name, state,
            phone, whatsapp, rating, review_count, badge, languages, specialties,
            price_starts_from, price_unit, bio, experience_years, password_hash,
            created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """
    )
    for agent in AGENTS:
        cursor.execute(
            sql,
            (
                agent.id,
                agent.name,
                agent.agency_name,
                agent.destination_id,
                agent.destination_name,
                agent.state,
                agent.phone,
                agent.whatsapp,
                agent.rating,
                agent.review_count,
                agent.badge,
                json.dumps(agent.languages),
                json.dumps(agent.specialties),
                agent.price_starts_from,
                agent.price_unit,
                agent.bio,
                agent.experience_years,
                "",
                now_str,
                now_str,
            ),
        )


def init_db() -> None:
    """Create and seed tables if they do not already exist."""
    pg_url = _get_postgres_url()
    is_pg = pg_url is not None
    target_key = pg_url or DB_PATH
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(_ENQUIRIES_SCHEMA_SQL)
        _ensure_enquiries_columns(cursor, is_pg)
        cursor.execute(_USERS_SCHEMA_SQL)
        _ensure_users_columns(cursor, is_pg)
        cursor.execute(_USER_WALLET_SCHEMA_SQL)
        cursor.execute(_USER_SESSIONS_SCHEMA_SQL)
        cursor.execute(_SERVICE_BOOKINGS_SCHEMA_SQL)
        _ensure_service_bookings_columns(cursor, is_pg)
        cursor.execute(_AGENTS_SCHEMA_SQL)
        _ensure_agents_columns(cursor, is_pg)
        cursor.execute(_PARTNER_STAYS_SCHEMA_SQL)
        cursor.execute(_PARTNER_TRANSPORTS_SCHEMA_SQL)
        cursor.execute(_DESTINATION_REVIEWS_SCHEMA_SQL)
        _seed_default_agents(cursor, is_pg)
        conn.commit()
        _initialized_targets.add(target_key)
    finally:
        conn.close()


def _ensure_initialized() -> None:
    target_key = _get_postgres_url() or DB_PATH
    if target_key not in _initialized_targets:
        init_db()


# ---------- Password & Token Helpers ----------

def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"pbkdf2_sha256${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    if not stored_hash:
        return hmac.compare_digest(password, DEFAULT_DEMO_AGENT_PASSCODE)
    parts = stored_hash.split("$")
    if len(parts) != 3 or parts[0] != "pbkdf2_sha256":
        return False
    _, salt, expected_hex = parts
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return hmac.compare_digest(dk.hex(), expected_hex)


def _get_auth_secret() -> bytes:
    _load_local_env()
    configured = (os.environ.get("AGENT_AUTH_SECRET") or "").strip()
    if configured:
        return configured.encode("utf-8")
    db_seed = _get_postgres_url() or DB_PATH
    return hashlib.sha256(f"travel-hub-agent-auth:{db_seed}".encode("utf-8")).digest()


def _create_token(
    subject_id: str,
    role: str,
    ttl_seconds: int = 7 * 24 * 3600,
    session_id: Optional[str] = None,
) -> str:
    body: Dict[str, Any] = {"sub": subject_id, "role": role, "exp": int(time.time()) + ttl_seconds}
    if session_id:
        body["sid"] = session_id
    payload = json.dumps(body, separators=(",", ":")).encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")
    sig = hmac.new(_get_auth_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{payload_b64}.{sig_b64}"


def _decode_token_payload(token: str, expected_role: str) -> Optional[Dict[str, Any]]:
    if not token or "." not in token:
        return None
    try:
        payload_b64, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(_get_auth_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
        expected_b64 = base64.urlsafe_b64encode(expected_sig).decode("ascii").rstrip("=")
        if not hmac.compare_digest(sig_b64, expected_b64):
            return None
        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        if payload.get("role", "agent") != expected_role:
            return None
        return payload
    except Exception:
        return None


def _verify_token(token: str, expected_role: str) -> Optional[str]:
    payload = _decode_token_payload(token, expected_role)
    return payload.get("sub") if payload else None


def create_agent_token(agent_id: str, ttl_seconds: int = 7 * 24 * 3600) -> str:
    return _create_token(agent_id, "agent", ttl_seconds)


def verify_agent_token(token: str) -> Optional[str]:
    return _verify_token(token, "agent")


def create_admin_token(ttl_seconds: int = 24 * 3600) -> str:
    return _create_token("admin_owner", "admin", ttl_seconds)


def verify_admin_token(token: str) -> Optional[str]:
    return _verify_token(token, "admin")


def create_user_token(user_id: str, ttl_seconds: int = 7 * 24 * 3600, session_id: Optional[str] = None) -> str:
    return _create_token(user_id, "user", ttl_seconds, session_id=session_id)


def verify_user_token_session(token: str) -> Optional[Dict[str, Any]]:
    """Verify a user token and confirm its device session has not been revoked."""
    payload = _decode_token_payload(token, "user")
    if not payload or not payload.get("sub"):
        return None
    user_id = payload["sub"]
    sid = payload.get("sid")
    if sid:
        _ensure_initialized()
        ph = _ph()
        conn = get_connection()
        try:
            cursor = conn.cursor()
            cursor.execute(
                f"SELECT id, revoked FROM user_sessions WHERE id = {ph} AND user_id = {ph}",
                (sid, user_id),
            )
            row = cursor.fetchone()
            if not row:
                return None
            revoked_val = row["revoked"] if isinstance(row, dict) else row[1]
            if int(revoked_val or 0) == 1:
                return None
            now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
            cursor.execute(
                f"UPDATE user_sessions SET last_active_at = {ph} WHERE id = {ph}",
                (now_str, sid),
            )
            conn.commit()
        finally:
            conn.close()
    return {"user_id": user_id, "session_id": sid}


def verify_user_token(token: str) -> Optional[str]:
    info = verify_user_token_session(token)
    return info["user_id"] if info else None


# ---------- Traveler User Persistence ----------

def _sanitize_user_row(row: Any) -> Dict[str, Any]:
    data = dict(row)
    data.pop("password_hash", None)
    return data


def get_user_record(user_id: str) -> Optional[Dict[str, Any]]:
    _ensure_initialized()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT * FROM users WHERE id = {_ph()}", (user_id,))
        row = cursor.fetchone()
        return _sanitize_user_row(row) if row else None
    finally:
        conn.close()


def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    _ensure_initialized()
    clean_email = (email or "").strip().lower()
    if not clean_email:
        return None
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT * FROM users WHERE LOWER(email) = {_ph()}", (clean_email,))
        row = cursor.fetchone()
        return _sanitize_user_row(row) if row else None
    finally:
        conn.close()


def create_user_record(
    name: str,
    email: str,
    phone: str,
    password: str,
    home_city: str = "",
    auth_user_id: str = "",
) -> Dict[str, Any]:
    """Create a traveler account in Supabase/Neon Postgres or SQLite."""
    _ensure_initialized()
    clean_email = (email or "").strip().lower()
    if "@" not in clean_email or "." not in clean_email.split("@")[-1]:
        raise ValueError("Please enter a valid email address.")

    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT id FROM users WHERE LOWER(email) = {ph}", (clean_email,))
        if cursor.fetchone():
            raise ValueError("An account with this email already exists. Please sign in instead.")

        now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        user_id = f"user_{uuid.uuid4().hex[:8]}"
        cursor.execute(
            f"""
            INSERT INTO users (
                id, auth_user_id, name, email, phone, home_city, password_hash, created_at, updated_at
            ) VALUES ({', '.join([ph] * 9)})
            """,
            (
                user_id,
                (auth_user_id or "").strip(),
                name.strip(),
                clean_email,
                phone.strip(),
                (home_city or "").strip(),
                hash_password(password),
                now_str,
                now_str,
            ),
        )
        conn.commit()
    finally:
        conn.close()

    return get_user_record(user_id)


def update_user_profile(user_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Update a traveler account profile and optional password."""
    _ensure_initialized()
    current = get_user_record(user_id)
    if not current:
        return None

    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    fields = [
        ("name", (updates.get("name") or current["name"]).strip()),
        ("phone", (updates.get("phone") or current["phone"]).strip()),
        ("home_city", (updates.get("home_city") if updates.get("home_city") is not None else current.get("home_city", "")).strip()),
        ("updated_at", now_str),
    ]
    if updates.get("partner_types") is not None:
        fields.append(("partner_types", ",".join(_normalize_partner_types(updates["partner_types"]))))
    if updates.get("new_password"):
        fields.append(("password_hash", hash_password(updates["new_password"])))

    ph = _ph()
    set_clause = ", ".join(f"{col} = {ph}" for col, _ in fields)
    params = [val for _, val in fields] + [user_id]

    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"UPDATE users SET {set_clause} WHERE id = {ph}", tuple(params))
        conn.commit()
    finally:
        conn.close()

    return get_user_record(user_id)


def delete_user_record(user_id: str) -> bool:
    """Delete a traveler account, its enquiries, wallet transactions, and sessions."""
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"DELETE FROM enquiries WHERE user_id = {ph}", (user_id,))
        cursor.execute(f"DELETE FROM service_bookings WHERE user_id = {ph}", (user_id,))
        cursor.execute(f"DELETE FROM user_wallet_txns WHERE user_id = {ph}", (user_id,))
        cursor.execute(f"DELETE FROM user_sessions WHERE user_id = {ph}", (user_id,))
        cursor.execute(f"DELETE FROM users WHERE id = {ph}", (user_id,))
        deleted = cursor.rowcount > 0
        conn.commit()
        return deleted
    finally:
        conn.close()


# ---------- Traveler Wallet & Logged-In Device Sessions ----------

def parse_user_agent(user_agent: str) -> Dict[str, str]:
    """Parse browser, OS, and device type from a User-Agent string without external deps."""
    ua = (user_agent or "").lower()
    if "ipad" in ua or "tablet" in ua:
        device_type = "tablet"
    elif "mobile" in ua or "iphone" in ua or ("android" in ua and "mobile" in ua):
        device_type = "mobile"
    else:
        device_type = "desktop"

    if "edg/" in ua or "edge/" in ua:
        browser = "Edge"
    elif "opr/" in ua or "opera" in ua:
        browser = "Opera"
    elif "firefox/" in ua:
        browser = "Firefox"
    elif "chrome/" in ua or "crios/" in ua:
        browser = "Chrome"
    elif "safari/" in ua:
        browser = "Safari"
    elif "testclient" in ua or "python" in ua:
        browser = "API Client"
    else:
        browser = "Web Browser"

    if "iphone" in ua:
        os_name = "iPhone (iOS)"
    elif "ipad" in ua:
        os_name = "iPadOS"
    elif "android" in ua:
        os_name = "Android"
    elif "windows" in ua:
        os_name = "Windows"
    elif "mac os x" in ua or "macintosh" in ua:
        os_name = "macOS"
    elif "linux" in ua:
        os_name = "Linux"
    else:
        os_name = "Device"

    return {
        "device_type": device_type,
        "browser": browser,
        "os_name": os_name,
        "device_name": f"{browser} on {os_name}",
    }


def _mask_ip(ip_addr: str) -> str:
    raw = (ip_addr or "").split(",")[0].strip()
    if not raw:
        return "Local"
    if "." in raw:
        parts = raw.split(".")
        if len(parts) == 4:
            return f"{parts[0]}.{parts[1]}.*.*"
    if ":" in raw:
        parts = raw.split(":")
        return ":".join(parts[:2]) + ":*.*"
    return raw[:18]


def create_user_session(user_id: str, user_agent: str = "", ip_address: str = "") -> Dict[str, Any]:
    """Create a logged-in device session record for a traveler."""
    _ensure_initialized()
    parsed = parse_user_agent(user_agent)
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    session_id = f"sess_{uuid.uuid4().hex[:12]}"
    masked_ip = _mask_ip(ip_address)
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            INSERT INTO user_sessions (
                id, user_id, device_name, device_type, browser, os_name,
                ip_address, created_at, last_active_at, revoked
            ) VALUES ({', '.join([ph] * 10)})
            """,
            (
                session_id,
                user_id,
                parsed["device_name"],
                parsed["device_type"],
                parsed["browser"],
                parsed["os_name"],
                masked_ip,
                now_str,
                now_str,
                0,
            ),
        )
        conn.commit()
    finally:
        conn.close()
    return {
        "id": session_id,
        "user_id": user_id,
        **parsed,
        "ip_address": masked_ip,
        "created_at": now_str,
        "last_active_at": now_str,
        "revoked": 0,
    }


def get_user_sessions(user_id: str, current_session_id: Optional[str] = None) -> List[Dict[str, Any]]:
    """List active (non-revoked) logged-in devices for a traveler."""
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            SELECT * FROM user_sessions
            WHERE user_id = {ph} AND revoked = 0
            ORDER BY last_active_at DESC
            """,
            (user_id,),
        )
        items = []
        for row in cursor.fetchall():
            rec = dict(row)
            rec["is_current"] = bool(current_session_id and rec["id"] == current_session_id)
            items.append(rec)
        return items
    finally:
        conn.close()


def revoke_user_session(user_id: str, session_id: str) -> bool:
    """Revoke a specific logged-in device session belonging to user_id."""
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"UPDATE user_sessions SET revoked = 1 WHERE id = {ph} AND user_id = {ph} AND revoked = 0",
            (session_id, user_id),
        )
        changed = cursor.rowcount > 0
        conn.commit()
        return changed
    finally:
        conn.close()


def revoke_other_user_sessions(user_id: str, current_session_id: Optional[str]) -> int:
    """Revoke all active sessions for user_id except current_session_id."""
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        if current_session_id:
            cursor.execute(
                f"UPDATE user_sessions SET revoked = 1 WHERE user_id = {ph} AND id != {ph} AND revoked = 0",
                (user_id, current_session_id),
            )
        else:
            cursor.execute(
                f"UPDATE user_sessions SET revoked = 1 WHERE user_id = {ph} AND revoked = 0",
                (user_id,),
            )
        count = cursor.rowcount
        conn.commit()
        return count
    finally:
        conn.close()


def get_user_wallet(user_id: str) -> Dict[str, Any]:
    """Return computed demo travel credits balance and recent transactions for user_id."""
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT * FROM user_wallet_txns WHERE user_id = {ph} ORDER BY created_at DESC",
            (user_id,),
        )
        txns = [dict(r) for r in cursor.fetchall()]
        balance = 0
        for t in txns:
            amt = int(t.get("amount") or 0)
            balance += amt if t.get("txn_type") == "credit" else -amt
        return {"balance": max(0, balance), "currency": "INR", "transactions": txns}
    finally:
        conn.close()


def add_user_wallet_txn(user_id: str, txn_type: str, amount: int, description: str = "") -> Dict[str, Any]:
    """Record a demo travel credit or debit transaction for user_id."""
    clean_type = (txn_type or "").strip().lower()
    if clean_type not in ("credit", "debit"):
        raise ValueError("txn_type must be 'credit' or 'debit'.")
    if amount <= 0:
        raise ValueError("Amount must be greater than zero.")

    if clean_type == "debit":
        current_bal = get_user_wallet(user_id)["balance"]
        if amount > current_bal:
            raise ValueError("Insufficient Travel Hub wallet credits.")

    _ensure_initialized()
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    txn_id = f"TXN-{uuid.uuid4().hex[:6].upper()}"
    label = (description or "").strip() or (
        "Added demo travel credits" if clean_type == "credit" else "Applied travel credit"
    )
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            INSERT INTO user_wallet_txns (id, user_id, txn_type, amount, description, created_at)
            VALUES ({', '.join([ph] * 6)})
            """,
            (txn_id, user_id, clean_type, int(amount), label, now_str),
        )
        conn.commit()
    finally:
        conn.close()
    return get_user_wallet(user_id)


def authenticate_user(identifier: str, password: str) -> Optional[Dict[str, Any]]:
    """Authenticate a traveler by email or phone number + password."""
    _ensure_initialized()
    ident_clean = (identifier or "").strip().lower()
    ident_digits = _normalize_digits(ident_clean)
    has_phone_digits = len(ident_digits) >= 7
    if not ident_clean:
        return None

    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM users")
        for row in cursor.fetchall():
            rec = dict(row)
            matches_email = rec["email"].lower() == ident_clean
            matches_phone = has_phone_digits and _normalize_digits(rec["phone"]).endswith(ident_digits[-10:])
            if matches_email or matches_phone:
                if verify_password(password, rec.get("password_hash", "")):
                    return _sanitize_user_row(rec)
                return None
        return None
    finally:
        conn.close()

# ---------- Room & Transport Service Bookings ----------

def save_service_booking(record: Dict[str, Any]) -> Dict[str, Any]:
    """Persist a room or transport booking request in Postgres or SQLite."""
    _ensure_initialized()
    created_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    ph = _ph()
    values = (
        record["id"],
        record.get("user_id", ""),
        record.get("booking_type", "room"),
        record.get("item_id", ""),
        record.get("item_title", ""),
        record.get("provider_name", ""),
        record.get("destination_name", ""),
        record.get("from_location", ""),
        record.get("check_in", ""),
        record.get("check_out", ""),
        int(record.get("quantity", 1)),
        int(record.get("guests", 2)),
        int(record.get("adults_count", record.get("guests", 2))),
        int(record.get("children_count", 0)),
        int(record.get("total_estimate", 0)),
        record.get("customer_name", ""),
        record.get("customer_phone", ""),
        record.get("notes", ""),
        record.get("status", "Requested"),
        record.get("whatsapp_url", ""),
        record.get("partner_id", ""),
        record.get("room_number", ""),
        record.get("provider_phone", ""),
        created_at,
    )
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            INSERT INTO service_bookings (
                id, user_id, booking_type, item_id, item_title, provider_name,
                destination_name, from_location, check_in, check_out, quantity,
                guests, adults_count, children_count, total_estimate,
                customer_name, customer_phone, notes, status, whatsapp_url,
                partner_id, room_number, provider_phone, created_at
            ) VALUES ({', '.join([ph] * 24)})
            """,
            values,
        )
        conn.commit()
    finally:
        conn.close()
    return {**record, "created_at": created_at}


def get_service_bookings_for_user(user_id: str) -> List[Dict[str, Any]]:
    """Return all room & transport bookings created by user_id."""
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT * FROM service_bookings WHERE user_id = {ph} ORDER BY created_at DESC",
            (user_id,),
        )
        return [dict(r) for r in cursor.fetchall()]
    finally:
        conn.close()


# ---------- Agent Persistence ----------

def _normalize_digits(phone_str: str) -> str:
    return "".join(ch for ch in str(phone_str or "") if ch.isdigit())


def _parse_json_list(raw_val: Any, fallback: List[str]) -> List[str]:
    if isinstance(raw_val, list):
        return raw_val
    if isinstance(raw_val, str):
        try:
            parsed = json.loads(raw_val)
            if isinstance(parsed, list):
                return [str(x) for x in parsed]
        except Exception:
            pass
    return fallback


def _normalize_partner_types(raw_val: Any) -> List[str]:
    if isinstance(raw_val, list):
        items = [str(x).strip().lower() for x in raw_val if str(x).strip().lower() in ALLOWED_PARTNER_TYPES]
    elif isinstance(raw_val, str):
        items = [x.strip().lower() for x in raw_val.split(",") if x.strip().lower() in ALLOWED_PARTNER_TYPES]
    else:
        items = []
    # Deduplicate preserving order
    seen = set()
    cleaned = [x for x in items if not (x in seen or seen.add(x))]
    return cleaned or ["guide"]


def _sanitize_agent_row(row: Any) -> Dict[str, Any]:
    data = dict(row)
    has_custom_password = bool(data.pop("password_hash", ""))
    data["languages"] = _parse_json_list(data.get("languages"), ["English", "Hindi"])
    data["specialties"] = _parse_json_list(data.get("specialties"), ["Local Guided Tours"])
    data["partner_types"] = _normalize_partner_types(data.get("partner_types"))
    data["has_custom_password"] = has_custom_password
    return data


def get_all_agents_records(destination_id: Optional[str] = None, state: Optional[str] = None) -> List[Dict[str, Any]]:
    """Fetch all verified/registered agents from Postgres or SQLite."""
    _ensure_initialized()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        clauses = []
        params: List[Any] = []
        ph = _ph()
        if destination_id and isinstance(destination_id, str) and destination_id.lower() != "all":
            clauses.append(f"destination_id = {ph}")
            params.append(destination_id)
        if state and isinstance(state, str) and state.lower() != "all":
            clauses.append(f"LOWER(state) = {ph}")
            params.append(state.lower())

        where_sql = f" WHERE {' AND '.join(clauses)}" if clauses else ""
        cursor.execute(f"SELECT * FROM agents{where_sql} ORDER BY rating DESC, review_count DESC", tuple(params))
        return [_sanitize_agent_row(r) for r in cursor.fetchall()]
    finally:
        conn.close()


def get_agent_record(agent_id: str) -> Optional[Dict[str, Any]]:
    _ensure_initialized()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT * FROM agents WHERE id = {_ph()}", (agent_id,))
        row = cursor.fetchone()
        return _sanitize_agent_row(row) if row else None
    finally:
        conn.close()


def authenticate_agent(identifier: str, password: str) -> Optional[Dict[str, Any]]:
    """Authenticate an agent by agent ID, phone, or WhatsApp digits."""
    _ensure_initialized()
    ident_clean = (identifier or "").strip()
    ident_digits = _normalize_digits(ident_clean)
    has_phone_digits = len(ident_digits) >= 7
    if not ident_clean:
        return None

    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM agents")
        for row in cursor.fetchall():
            rec = dict(row)
            matches_id = rec["id"].lower() == ident_clean.lower()
            matches_phone = has_phone_digits and (
                _normalize_digits(rec["phone"]).endswith(ident_digits[-10:])
                or _normalize_digits(rec["whatsapp"]).endswith(ident_digits[-10:])
            )
            if matches_id or matches_phone:
                if verify_password(password, rec.get("password_hash", "")):
                    return _sanitize_agent_row(rec)
                return None
        return None
    finally:
        conn.close()

def create_agent_record(payload: Dict[str, Any], password: str) -> Dict[str, Any]:
    """Register a new local guide/agent account in Postgres or SQLite."""
    _ensure_initialized()
    dest = next((d for d in DESTINATIONS if d.id == payload["destination_id"]), None)
    if not dest:
        raise ValueError("Selected destination was not found.")

    phone = payload["phone"].strip()
    whatsapp_digits = _normalize_digits(payload.get("whatsapp") or phone)
    if len(whatsapp_digits) == 10:
        whatsapp_digits = f"91{whatsapp_digits}"

    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    agent_id = f"agent_{uuid.uuid4().hex[:6]}"
    pw_hash = hash_password(password)
    languages = payload.get("languages") or ["English", "Hindi"]
    specialties = payload.get("specialties") or ["Local Guided Tours", "Custom Itineraries"]
    partner_types_str = ",".join(_normalize_partner_types(payload.get("partner_types")))
    bio = (payload.get("bio") or "").strip() or (
        f"Verified local travel specialist in {dest.name}, {dest.state}."
    )

    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            INSERT INTO agents (
                id, name, agency_name, destination_id, destination_name, state,
                phone, whatsapp, rating, review_count, badge, languages, specialties,
                price_starts_from, price_unit, bio, experience_years, partner_types,
                password_hash, created_at, updated_at
            ) VALUES ({', '.join([ph] * 21)})
            """,
            (
                agent_id,
                payload["name"].strip(),
                payload["agency_name"].strip(),
                dest.id,
                dest.name,
                dest.state,
                phone,
                whatsapp_digits,
                4.9,
                1,
                "Verified Partner",
                json.dumps(languages),
                json.dumps(specialties),
                int(payload.get("price_starts_from") or 2000),
                payload.get("price_unit") or "per day (Full Guide Service)",
                bio,
                int(payload.get("experience_years") or 1),
                partner_types_str,
                pw_hash,
                now_str,
                now_str,
            ),
        )
        conn.commit()
    finally:
        conn.close()

    return get_agent_record(agent_id)


def update_agent_profile(agent_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Update an existing agent's profile, pricing, or password."""
    _ensure_initialized()
    current = get_agent_record(agent_id)
    if not current:
        return None

    dest_id = updates.get("destination_id") or current["destination_id"]
    dest = next((d for d in DESTINATIONS if d.id == dest_id), None)
    if not dest:
        raise ValueError("Selected destination was not found.")

    phone = (updates.get("phone") or current["phone"]).strip()
    whatsapp_raw = updates.get("whatsapp")
    if whatsapp_raw:
        whatsapp = _normalize_digits(whatsapp_raw)
        if len(whatsapp) == 10:
            whatsapp = f"91{whatsapp}"
    else:
        whatsapp = current["whatsapp"]

    languages = updates.get("languages") if updates.get("languages") is not None else current["languages"]
    specialties = updates.get("specialties") if updates.get("specialties") is not None else current["specialties"]
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    fields = [
        ("name", (updates.get("name") or current["name"]).strip()),
        ("agency_name", (updates.get("agency_name") or current["agency_name"]).strip()),
        ("destination_id", dest.id),
        ("destination_name", dest.name),
        ("state", dest.state),
        ("phone", phone),
        ("whatsapp", whatsapp),
        ("experience_years", int(updates["experience_years"]) if updates.get("experience_years") is not None else current["experience_years"]),
        ("price_starts_from", int(updates["price_starts_from"]) if updates.get("price_starts_from") is not None else current["price_starts_from"]),
        ("price_unit", (updates.get("price_unit") or current["price_unit"]).strip()),
        ("languages", json.dumps(languages)),
        ("specialties", json.dumps(specialties)),
        ("bio", (updates.get("bio") if updates.get("bio") is not None else current["bio"]).strip()),
        ("updated_at", now_str),
    ]
    if updates.get("partner_types") is not None:
        fields.append(("partner_types", ",".join(_normalize_partner_types(updates["partner_types"]))))
    if updates.get("new_password"):
        fields.append(("password_hash", hash_password(updates["new_password"])))

    ph = _ph()
    set_clause = ", ".join(f"{col} = {ph}" for col, _ in fields)
    params = [val for _, val in fields] + [agent_id]

    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"UPDATE agents SET {set_clause} WHERE id = {ph}", tuple(params))
        conn.commit()
    finally:
        conn.close()

    return get_agent_record(agent_id)


def delete_agent_record(agent_id: str) -> bool:
    """Delete an agent account, its stays/transports, and any enquiries assigned to it."""
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"DELETE FROM partner_stays WHERE partner_id = {ph}", (agent_id,))
        cursor.execute(f"DELETE FROM partner_transports WHERE partner_id = {ph}", (agent_id,))
        cursor.execute(f"DELETE FROM enquiries WHERE agent_id = {ph}", (agent_id,))
        cursor.execute(f"DELETE FROM agents WHERE id = {ph}", (agent_id,))
        deleted = cursor.rowcount > 0
        conn.commit()
        return deleted
    finally:
        conn.close()


# ---------- Partner Hotels / Stays & Transports ----------

def _sanitize_stay_row(row: Any) -> Dict[str, Any]:
    data = dict(row)
    data["amenities"] = _parse_json_list(data.get("amenities"), ["Free Wi-Fi"])
    data["free_cancel"] = bool(data.get("free_cancel"))
    data["is_active"] = bool(data.get("is_active", 1))
    data["price"] = int(data.get("price") or 0)
    data["rating"] = float(data.get("rating") or 4.8)
    data["reviews"] = int(data.get("reviews") or 0)
    return data


def _sanitize_transport_row(row: Any) -> Dict[str, Any]:
    data = dict(row)
    data["tags"] = _parse_json_list(data.get("tags"), ["AC"])
    data["is_active"] = bool(data.get("is_active", 1))
    data["base_price"] = int(data.get("base_price") or 0)
    data["rating"] = float(data.get("rating") or 4.8)
    return data


def get_partner_stays(partner_id: Optional[str] = None, active_only: bool = False) -> List[Dict[str, Any]]:
    _ensure_initialized()
    ph = _ph()
    clauses = []
    params: List[Any] = []
    if partner_id:
        clauses.append(f"partner_id = {ph}")
        params.append(partner_id)
    if active_only:
        clauses.append("is_active = 1")
    where_sql = f" WHERE {' AND '.join(clauses)}" if clauses else ""
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT * FROM partner_stays{where_sql} ORDER BY created_at DESC", tuple(params))
        return [_sanitize_stay_row(r) for r in cursor.fetchall()]
    finally:
        conn.close()


def create_partner_stay(partner_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    _ensure_initialized()
    dest = next((d for d in DESTINATIONS if d.id == payload.get("dest_id")), None)
    city = (payload.get("city") or (dest.name if dest else "")).strip() or "India"
    state = (payload.get("state") or (dest.state if dest else "")).strip() or "India"
    image_url = (payload.get("image_url") or (dest.image_url if dest else "")).strip()
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    stay_id = f"stay_p_{uuid.uuid4().hex[:6]}"
    amenities = [str(a).strip() for a in (payload.get("amenities") or []) if str(a).strip()] or ["Free Wi-Fi"]
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            INSERT INTO partner_stays (
                id, partner_id, dest_id, name, city, state, category, room_type,
                price, rating, reviews, amenities, image_url, free_cancel,
                is_active, created_at, updated_at
            ) VALUES ({', '.join([ph] * 17)})
            """,
            (
                stay_id,
                partner_id,
                payload.get("dest_id") or "ooty_coonoor",
                payload["name"].strip(),
                city,
                state,
                (payload.get("category") or "boutique").strip().lower(),
                payload["room_type"].strip(),
                int(payload["price"]),
                4.9,
                1,
                json.dumps(amenities),
                image_url,
                1 if payload.get("free_cancel", True) else 0,
                1 if payload.get("is_active", True) else 0,
                now_str,
                now_str,
            ),
        )
        conn.commit()
        cursor.execute(f"SELECT * FROM partner_stays WHERE id = {ph}", (stay_id,))
        return _sanitize_stay_row(cursor.fetchone())
    finally:
        conn.close()


def update_partner_stay(stay_id: str, partner_id: str, payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT * FROM partner_stays WHERE id = {ph} AND partner_id = {ph}", (stay_id, partner_id))
        if not cursor.fetchone():
            return None
        dest = next((d for d in DESTINATIONS if d.id == payload.get("dest_id")), None)
        city = (payload.get("city") or (dest.name if dest else "")).strip() or "India"
        state = (payload.get("state") or (dest.state if dest else "")).strip() or "India"
        image_url = (payload.get("image_url") or (dest.image_url if dest else "")).strip()
        amenities = [str(a).strip() for a in (payload.get("amenities") or []) if str(a).strip()] or ["Free Wi-Fi"]
        now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        cursor.execute(
            f"""
            UPDATE partner_stays
            SET dest_id = {ph}, name = {ph}, city = {ph}, state = {ph}, category = {ph},
                room_type = {ph}, price = {ph}, amenities = {ph}, image_url = {ph},
                free_cancel = {ph}, is_active = {ph}, updated_at = {ph}
            WHERE id = {ph} AND partner_id = {ph}
            """,
            (
                payload.get("dest_id") or "ooty_coonoor",
                payload["name"].strip(),
                city,
                state,
                (payload.get("category") or "boutique").strip().lower(),
                payload["room_type"].strip(),
                int(payload["price"]),
                json.dumps(amenities),
                image_url,
                1 if payload.get("free_cancel", True) else 0,
                1 if payload.get("is_active", True) else 0,
                now_str,
                stay_id,
                partner_id,
            ),
        )
        conn.commit()
        cursor.execute(f"SELECT * FROM partner_stays WHERE id = {ph}", (stay_id,))
        return _sanitize_stay_row(cursor.fetchone())
    finally:
        conn.close()


def delete_partner_stay(stay_id: str, partner_id: str) -> bool:
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"DELETE FROM partner_stays WHERE id = {ph} AND partner_id = {ph}", (stay_id, partner_id))
        deleted = cursor.rowcount > 0
        conn.commit()
        return deleted
    finally:
        conn.close()


def get_partner_transports(partner_id: Optional[str] = None, active_only: bool = False) -> List[Dict[str, Any]]:
    _ensure_initialized()
    ph = _ph()
    clauses = []
    params: List[Any] = []
    if partner_id:
        clauses.append(f"partner_id = {ph}")
        params.append(partner_id)
    if active_only:
        clauses.append("is_active = 1")
    where_sql = f" WHERE {' AND '.join(clauses)}" if clauses else ""
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT * FROM partner_transports{where_sql} ORDER BY created_at DESC", tuple(params))
        return [_sanitize_transport_row(r) for r in cursor.fetchall()]
    finally:
        conn.close()


def create_partner_transport(partner_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    _ensure_initialized()
    t_type = (payload.get("type") or "cab").strip().lower()
    if t_type not in ("cab", "train", "bus"):
        raise ValueError("Transport type must be 'cab', 'train', or 'bus'.")
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    trn_id = f"trn_p_{uuid.uuid4().hex[:6]}"
    unit_default = "per day" if t_type == "cab" else "per seat (est.)"
    tags = [str(t).strip() for t in (payload.get("tags") or []) if str(t).strip()] or ["AC"]
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            INSERT INTO partner_transports (
                id, partner_id, type, title, provider, capacity, base_price,
                unit_label, rate_note, tags, rating, is_active, created_at, updated_at
            ) VALUES ({', '.join([ph] * 14)})
            """,
            (
                trn_id,
                partner_id,
                t_type,
                payload["title"].strip(),
                (payload.get("provider") or "Travel Hub Verified Partner").strip(),
                (payload.get("capacity") or ("4 Seats • 2 Bags" if t_type == "cab" else "Per Seat")).strip(),
                int(payload["base_price"]),
                (payload.get("unit_label") or unit_default).strip(),
                (payload.get("rate_note") or "Direct booking with zero commission").strip(),
                json.dumps(tags),
                4.9,
                1 if payload.get("is_active", True) else 0,
                now_str,
                now_str,
            ),
        )
        conn.commit()
        cursor.execute(f"SELECT * FROM partner_transports WHERE id = {ph}", (trn_id,))
        return _sanitize_transport_row(cursor.fetchone())
    finally:
        conn.close()


def update_partner_transport(transport_id: str, partner_id: str, payload: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    _ensure_initialized()
    t_type = (payload.get("type") or "cab").strip().lower()
    if t_type not in ("cab", "train", "bus"):
        raise ValueError("Transport type must be 'cab', 'train', or 'bus'.")
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT * FROM partner_transports WHERE id = {ph} AND partner_id = {ph}", (transport_id, partner_id))
        if not cursor.fetchone():
            return None
        unit_default = "per day" if t_type == "cab" else "per seat (est.)"
        tags = [str(t).strip() for t in (payload.get("tags") or []) if str(t).strip()] or ["AC"]
        now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        cursor.execute(
            f"""
            UPDATE partner_transports
            SET type = {ph}, title = {ph}, provider = {ph}, capacity = {ph}, base_price = {ph},
                unit_label = {ph}, rate_note = {ph}, tags = {ph}, is_active = {ph}, updated_at = {ph}
            WHERE id = {ph} AND partner_id = {ph}
            """,
            (
                t_type,
                payload["title"].strip(),
                (payload.get("provider") or "Travel Hub Verified Partner").strip(),
                (payload.get("capacity") or "4 Seats • 2 Bags").strip(),
                int(payload["base_price"]),
                (payload.get("unit_label") or unit_default).strip(),
                (payload.get("rate_note") or "").strip(),
                json.dumps(tags),
                1 if payload.get("is_active", True) else 0,
                now_str,
                transport_id,
                partner_id,
            ),
        )
        conn.commit()
        cursor.execute(f"SELECT * FROM partner_transports WHERE id = {ph}", (transport_id,))
        return _sanitize_transport_row(cursor.fetchone())
    finally:
        conn.close()


def delete_partner_transport(transport_id: str, partner_id: str) -> bool:
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"DELETE FROM partner_transports WHERE id = {ph} AND partner_id = {ph}", (transport_id, partner_id))
        deleted = cursor.rowcount > 0
        conn.commit()
        return deleted
    finally:
        conn.close()


def get_service_bookings_for_partner(partner_id: str) -> List[Dict[str, Any]]:
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT * FROM service_bookings WHERE partner_id = {ph} ORDER BY created_at DESC",
            (partner_id,),
        )
        return [dict(r) for r in cursor.fetchall()]
    finally:
        conn.close()


def update_service_booking_status(
    booking_id: str,
    partner_id: str,
    status: str,
    room_number: Optional[str] = None,
    provider_phone: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    if status not in ALLOWED_BOOKING_STATUSES:
        raise ValueError(f"Invalid status. Must be one of: {', '.join(sorted(ALLOWED_BOOKING_STATUSES))}")
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT * FROM service_bookings WHERE id = {ph} AND partner_id = {ph}",
            (booking_id, partner_id),
        )
        existing = cursor.fetchone()
        if not existing:
            return None
        row = dict(existing)
        new_room = room_number.strip() if room_number is not None else (row.get("room_number") or "")
        new_phone = provider_phone.strip() if provider_phone is not None else (row.get("provider_phone") or "")
        cursor.execute(
            f"UPDATE service_bookings SET status = {ph}, room_number = {ph}, provider_phone = {ph} WHERE id = {ph} AND partner_id = {ph}",
            (status, new_room, new_phone, booking_id, partner_id),
        )
        conn.commit()
        cursor.execute(f"SELECT * FROM service_bookings WHERE id = {ph}", (booking_id,))
        updated = cursor.fetchone()
        return dict(updated) if updated else None
    finally:
        conn.close()


def modify_user_service_booking(
    booking_id: str,
    user_id: str,
    action: str,
    check_in: Optional[str] = None,
    check_out: Optional[str] = None,
    guests: Optional[int] = None,
    adults_count: Optional[int] = None,
    children_count: Optional[int] = None,
    notes: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """Allow a signed-in traveler to cancel or reschedule their own room/transport booking."""
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT * FROM service_bookings WHERE id = {ph} AND user_id = {ph}",
            (booking_id, user_id),
        )
        existing = cursor.fetchone()
        if not existing:
            return None
        row = dict(existing)
        act = (action or "reschedule").strip().lower()
        if act == "cancel":
            cursor.execute(
                f"UPDATE service_bookings SET status = {ph} WHERE id = {ph} AND user_id = {ph}",
                ("Cancelled", booking_id, user_id),
            )
        elif act == "reschedule":
            new_ci = check_in.strip() if check_in is not None else (row.get("check_in") or "")
            new_co = check_out.strip() if check_out is not None else (row.get("check_out") or "")
            new_adults = int(adults_count) if adults_count is not None else int(row.get("adults_count") or row.get("guests") or 2)
            new_children = int(children_count) if children_count is not None else int(row.get("children_count") or 0)
            new_guests = int(guests) if guests is not None else max(1, new_adults + new_children)
            new_notes = notes.strip() if notes is not None else (row.get("notes") or "")
            next_status = "Requested" if row.get("status") == "Cancelled" else (row.get("status") or "Requested")
            cursor.execute(
                f"""
                UPDATE service_bookings
                SET check_in = {ph}, check_out = {ph}, guests = {ph},
                    adults_count = {ph}, children_count = {ph}, notes = {ph}, status = {ph}
                WHERE id = {ph} AND user_id = {ph}
                """,
                (new_ci, new_co, new_guests, new_adults, new_children, new_notes, next_status, booking_id, user_id),
            )
        else:
            raise ValueError("action must be 'reschedule' or 'cancel'.")
        conn.commit()
        cursor.execute(f"SELECT * FROM service_bookings WHERE id = {ph}", (booking_id,))
        updated = cursor.fetchone()
        return dict(updated) if updated else None
    finally:
        conn.close()


def modify_user_enquiry(
    enquiry_id: str,
    user_id: str,
    action: str,
    travel_dates: Optional[str] = None,
    num_travelers: Optional[int] = None,
    adults_count: Optional[int] = None,
    children_count: Optional[int] = None,
    notes: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """Allow a signed-in traveler to cancel or reschedule their own guide trip enquiry."""
    _ensure_initialized()
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT * FROM enquiries WHERE id = {ph} AND user_id = {ph}",
            (enquiry_id, user_id),
        )
        existing = cursor.fetchone()
        if not existing:
            return None
        row = dict(existing)
        act = (action or "reschedule").strip().lower()
        if act == "cancel":
            cursor.execute(
                f"UPDATE enquiries SET status = {ph}, updated_at = {ph} WHERE id = {ph} AND user_id = {ph}",
                ("Cancelled", now_str, enquiry_id, user_id),
            )
        elif act == "reschedule":
            new_dates = travel_dates.strip() if travel_dates is not None else (row.get("travel_dates") or "")
            new_adults = int(adults_count) if adults_count is not None else int(row.get("adults_count") or row.get("num_travelers") or 2)
            new_children = int(children_count) if children_count is not None else int(row.get("children_count") or 0)
            new_num = int(num_travelers) if num_travelers is not None else max(1, new_adults + new_children)
            new_notes = notes.strip() if notes is not None else (row.get("notes") or "")
            next_status = "New Lead" if row.get("status") == "Cancelled" else (row.get("status") or "New Lead")
            cursor.execute(
                f"""
                UPDATE enquiries
                SET travel_dates = {ph}, num_travelers = {ph},
                    adults_count = {ph}, children_count = {ph},
                    notes = {ph}, status = {ph}, updated_at = {ph}
                WHERE id = {ph} AND user_id = {ph}
                """,
                (new_dates, new_num, new_adults, new_children, new_notes, next_status, now_str, enquiry_id, user_id),
            )
        else:
            raise ValueError("action must be 'reschedule' or 'cancel'.")
        conn.commit()
        cursor.execute(f"SELECT * FROM enquiries WHERE id = {ph}", (enquiry_id,))
        updated = cursor.fetchone()
        return dict(updated) if updated else None
    finally:
        conn.close()


# ---------- Destination Reviews & Public QR Verification ----------

def get_destination_reviews(destination_id: str) -> List[Dict[str, Any]]:
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT id, destination_id, author_name, rating, comment, created_at FROM destination_reviews WHERE destination_id = {ph} ORDER BY created_at DESC",
            (destination_id,),
        )
        return [dict(r) for r in cursor.fetchall()]
    finally:
        conn.close()


def save_destination_review(
    destination_id: str,
    author_name: str,
    rating: int,
    comment: str,
    user_id: str = "",
) -> Dict[str, Any]:
    _ensure_initialized()
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    rev_id = f"rev_{uuid.uuid4().hex[:8]}"
    clean_rating = max(1, min(5, int(rating)))
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""
            INSERT INTO destination_reviews (id, destination_id, user_id, author_name, rating, comment, created_at)
            VALUES ({', '.join([ph] * 7)})
            """,
            (rev_id, destination_id, user_id, author_name.strip(), clean_rating, comment.strip(), now_str),
        )
        conn.commit()
    finally:
        conn.close()
    return {
        "id": rev_id,
        "destination_id": destination_id,
        "author_name": author_name.strip(),
        "rating": clean_rating,
        "comment": comment.strip(),
        "created_at": now_str,
    }


def _mask_name(name: str) -> str:
    parts = str(name or "Traveler").strip().split()
    out = []
    for p in parts:
        out.append(p[0] + "*" * max(1, min(4, len(p) - 1)) if len(p) > 1 else p)
    return " ".join(out) or "Traveler"


def lookup_booking_verification(booking_id: str) -> Optional[Dict[str, Any]]:
    """Return a privacy-safe verification summary for QR code scanning."""
    _ensure_initialized()
    bid = (booking_id or "").strip()
    if not bid:
        return None
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT * FROM service_bookings WHERE UPPER(id) = UPPER({ph})", (bid,))
        row = cursor.fetchone()
        if row:
            r = dict(row)
            yr = str(r.get("created_at") or "2026")[:4] or "2026"
            suffix = "".join(c for c in r["id"] if c.isalnum())[-6:].upper()
            return {
                "valid": True,
                "kind": r.get("booking_type") or "room",
                "booking_id": r["id"],
                "receipt_id": f"TH-RCP-{yr}-{suffix}",
                "status": r.get("status") or "Requested",
                "title": r.get("item_title") or "Service Booking",
                "destination_name": r.get("destination_name") or "",
                "dates": f"{r.get('check_in') or 'Flexible'}" + (f" - {r.get('check_out')}" if r.get("check_out") else ""),
                "adults_count": int(r.get("adults_count") or r.get("guests") or 2),
                "children_count": int(r.get("children_count") or 0),
                "provider_name": r.get("provider_name") or "Travel Hub Partner",
                "room_number": r.get("room_number") or "",
                "masked_traveler": _mask_name(r.get("customer_name") or "Traveler"),
            }
        cursor.execute(f"SELECT * FROM enquiries WHERE UPPER(id) = UPPER({ph})", (bid,))
        row2 = cursor.fetchone()
        if row2:
            r = dict(row2)
            yr = str(r.get("created_at") or "2026")[:4] or "2026"
            suffix = "".join(c for c in r["id"] if c.isalnum())[-6:].upper()
            return {
                "valid": True,
                "kind": "guide",
                "booking_id": r["id"],
                "receipt_id": f"TH-RCP-{yr}-{suffix}",
                "status": r.get("status") or "New Lead",
                "title": r.get("destination_name") or "India Trip Itinerary",
                "destination_name": r.get("destination_name") or "",
                "dates": r.get("travel_dates") or "Flexible",
                "adults_count": int(r.get("adults_count") or r.get("num_travelers") or 2),
                "children_count": int(r.get("children_count") or 0),
                "provider_name": f"{r.get('agent_name') or 'Local Guide'} ({r.get('agency_name') or 'Partner'})",
                "room_number": "",
                "masked_traveler": _mask_name(r.get("traveler_name") or "Traveler"),
            }
    finally:
        conn.close()


# ---------- Payments & Owner Admin Helpers ----------

def confirm_booking_payment(
    booking_kind: str,
    booking_id: str,
    user_id: str,
    payment_method: str,
    payment_ref: str,
    amount: int,
) -> Optional[Dict[str, Any]]:
    _ensure_initialized()
    ph = _ph()
    kind = (booking_kind or "service").strip().lower()
    table = "service_bookings" if kind == "service" else "enquiries"
    clean_ref = (payment_ref or "").strip() or f"PAY-{uuid.uuid4().hex[:8].upper()}"
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"SELECT * FROM {table} WHERE id = {ph} AND user_id = {ph}", (booking_id, user_id))
        existing = cursor.fetchone()
        if not existing:
            return None
        row = dict(existing)
        paid_val = int(amount) if int(amount or 0) > 0 else int(row.get("total_estimate") or 0)
        cursor.execute(
            f"""
            UPDATE {table}
            SET payment_status = {ph}, payment_ref = {ph}, payment_method = {ph}, paid_amount = {ph}
            WHERE id = {ph} AND user_id = {ph}
            """,
            ("Paid", clean_ref, (payment_method or "UPI").strip(), paid_val, booking_id, user_id),
        )
        conn.commit()
        cursor.execute(f"SELECT * FROM {table} WHERE id = {ph}", (booking_id,))
        updated = cursor.fetchone()
        return dict(updated) if updated else None
    finally:
        conn.close()


def set_partner_approval(agent_id: str, is_approved: bool) -> Optional[Dict[str, Any]]:
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"UPDATE agents SET is_approved = {ph} WHERE id = {ph}",
            (1 if is_approved else 0, agent_id),
        )
        if cursor.rowcount == 0:
            return None
        conn.commit()
        cursor.execute(f"SELECT * FROM agents WHERE id = {ph}", (agent_id,))
        row = cursor.fetchone()
        return _sanitize_agent_row(row) if row else None
    finally:
        conn.close()


def delete_review_record(review_id: str) -> bool:
    _ensure_initialized()
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(f"DELETE FROM destination_reviews WHERE id = {ph}", (review_id,))
        deleted = cursor.rowcount > 0
        conn.commit()
        return deleted
    finally:
        conn.close()


def get_admin_overview() -> Dict[str, Any]:
    _ensure_initialized()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM agents ORDER BY created_at DESC")
        partners = [_sanitize_agent_row(r) for r in cursor.fetchall()]
        cursor.execute("SELECT * FROM enquiries ORDER BY created_at DESC LIMIT 200")
        enquiries = [dict(r) for r in cursor.fetchall()]
        cursor.execute("SELECT * FROM service_bookings ORDER BY created_at DESC LIMIT 200")
        service_bookings = [dict(r) for r in cursor.fetchall()]
        cursor.execute("SELECT id, destination_id, author_name, rating, comment, created_at FROM destination_reviews ORDER BY created_at DESC LIMIT 200")
        reviews = [dict(r) for r in cursor.fetchall()]
        cursor.execute("SELECT * FROM partner_stays ORDER BY created_at DESC LIMIT 200")
        stays = [_sanitize_stay_row(r) for r in cursor.fetchall()]
        cursor.execute("SELECT * FROM partner_transports ORDER BY created_at DESC LIMIT 200")
        transports = [_sanitize_transport_row(r) for r in cursor.fetchall()]
        cursor.execute("SELECT COUNT(*) AS cnt FROM users")
        u_row = cursor.fetchone()
        users_count = int(u_row["cnt"] if isinstance(u_row, dict) else u_row[0]) if u_row else 0

        paid_revenue = sum(int(b.get("paid_amount") or 0) for b in service_bookings if b.get("payment_status") == "Paid") + \
                       sum(int(e.get("paid_amount") or 0) for e in enquiries if e.get("payment_status") == "Paid")
        return {
            "kpis": {
                "users_count": users_count,
                "partners_count": len(partners),
                "enquiries_count": len(enquiries),
                "service_bookings_count": len(service_bookings),
                "stays_count": len(stays),
                "transports_count": len(transports),
                "reviews_count": len(reviews),
                "paid_volume_inr": paid_revenue,
            },
            "partners": partners,
            "enquiries": enquiries,
            "service_bookings": service_bookings,
            "stays": stays,
            "transports": transports,
            "reviews": reviews,
        }
    finally:
        conn.close()


# ---------- Enquiry Persistence ----------

def save_enquiry(record: Dict[str, Any]) -> Dict[str, Any]:
    """Persist a traveler enquiry in Vercel Neon Postgres or local SQLite."""
    _ensure_initialized()
    created_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    values = (
        record["id"],
        created_at,
        record.get("destination_id", ""),
        record.get("destination_name", ""),
        record.get("agent_id", ""),
        record.get("agent_name", ""),
        record.get("agency_name", ""),
        record.get("traveler_name", ""),
        record.get("traveler_phone", ""),
        record.get("travel_dates", ""),
        record.get("num_travelers", 2),
        int(record.get("adults_count", record.get("num_travelers", 2))),
        int(record.get("children_count", 0)),
        record.get("notes", ""),
        record.get("whatsapp_url", ""),
        record.get("status", "New Lead"),
        record.get("agent_notes", ""),
        created_at,
        record.get("user_id", ""),
    )

    conn = get_connection()
    try:
        cursor = conn.cursor()
        if _is_postgres():
            cursor.execute(
                """
                INSERT INTO enquiries (
                    id, created_at, destination_id, destination_name, agent_id,
                    agent_name, agency_name, traveler_name, traveler_phone,
                    travel_dates, num_travelers, adults_count, children_count,
                    notes, whatsapp_url, status, agent_notes, updated_at, user_id
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (id) DO UPDATE SET
                    created_at = EXCLUDED.created_at,
                    destination_id = EXCLUDED.destination_id,
                    destination_name = EXCLUDED.destination_name,
                    agent_id = EXCLUDED.agent_id,
                    agent_name = EXCLUDED.agent_name,
                    agency_name = EXCLUDED.agency_name,
                    traveler_name = EXCLUDED.traveler_name,
                    traveler_phone = EXCLUDED.traveler_phone,
                    travel_dates = EXCLUDED.travel_dates,
                    num_travelers = EXCLUDED.num_travelers,
                    adults_count = EXCLUDED.adults_count,
                    children_count = EXCLUDED.children_count,
                    notes = EXCLUDED.notes,
                    whatsapp_url = EXCLUDED.whatsapp_url,
                    status = EXCLUDED.status,
                    agent_notes = EXCLUDED.agent_notes,
                    updated_at = EXCLUDED.updated_at,
                    user_id = EXCLUDED.user_id
                """,
                values,
            )
        else:
            cursor.execute(
                """
                INSERT OR REPLACE INTO enquiries (
                    id, created_at, destination_id, destination_name, agent_id,
                    agent_name, agency_name, traveler_name, traveler_phone,
                    travel_dates, num_travelers, adults_count, children_count,
                    notes, whatsapp_url, status, agent_notes, updated_at, user_id
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                values,
            )
        conn.commit()
    finally:
        conn.close()

    record["created_at"] = created_at
    record["updated_at"] = created_at
    return record


def get_all_enquiries() -> List[Dict[str, Any]]:
    """Return all saved enquiries ordered newest first."""
    _ensure_initialized()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM enquiries ORDER BY created_at DESC")
        rows = cursor.fetchall()
        return [dict(row) for row in rows]
    finally:
        conn.close()


def get_enquiries_for_agent(agent_id: str) -> List[Dict[str, Any]]:
    """Return only enquiries assigned to a specific agent."""
    _ensure_initialized()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT * FROM enquiries WHERE agent_id = {_ph()} ORDER BY created_at DESC",
            (agent_id,),
        )
        return [dict(row) for row in cursor.fetchall()]
    finally:
        conn.close()


def get_enquiries_for_user(user_id: str) -> List[Dict[str, Any]]:
    """Return only trip bookings/enquiries created by a specific signed-in user."""
    _ensure_initialized()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT * FROM enquiries WHERE user_id = {_ph()} ORDER BY created_at DESC",
            (user_id,),
        )
        return [dict(row) for row in cursor.fetchall()]
    finally:
        conn.close()


def update_enquiry_status(
    enquiry_id: str,
    agent_id: str,
    status: str,
    agent_notes: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """Update status and notes for an enquiry owned by agent_id."""
    if status not in ALLOWED_LEAD_STATUSES:
        raise ValueError(f"Invalid status. Must be one of: {', '.join(sorted(ALLOWED_LEAD_STATUSES))}")

    _ensure_initialized()
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    ph = _ph()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT * FROM enquiries WHERE id = {ph} AND agent_id = {ph}",
            (enquiry_id, agent_id),
        )
        existing = cursor.fetchone()
        if not existing:
            return None

        existing_dict = dict(existing)
        new_notes = agent_notes if agent_notes is not None else (existing_dict.get("agent_notes") or "")
        cursor.execute(
            f"UPDATE enquiries SET status = {ph}, agent_notes = {ph}, updated_at = {ph} WHERE id = {ph} AND agent_id = {ph}",
            (status, new_notes, now_str, enquiry_id, agent_id),
        )
        conn.commit()
        cursor.execute(f"SELECT * FROM enquiries WHERE id = {ph}", (enquiry_id,))
        updated = cursor.fetchone()
        return dict(updated) if updated else None
    finally:
        conn.close()


def get_enquiries_count() -> int:
    """Return the total number of saved enquiries."""
    _ensure_initialized()
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) AS total FROM enquiries")
        row = cursor.fetchone()
        if row is None:
            return 0
        return int(row["total"] if isinstance(row, dict) else row[0])
    finally:
        conn.close()
