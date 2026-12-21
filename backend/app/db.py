import os
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

try:
    import psycopg
    from psycopg.rows import dict_row
except ImportError:
    psycopg = None
    dict_row = None

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bharatyatra.db")
_ROOT_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

_SCHEMA_SQL = """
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
    notes TEXT,
    whatsapp_url TEXT,
    status TEXT DEFAULT 'New Lead'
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
    """Return the configured Vercel/Neon PostgreSQL connection URL, if any."""
    _load_local_env()
    for key in (
        "TRAVEL_HUB_DB_DATABASE_URL",
        "TRAVEL_HUB_DB_POSTGRES_URL",
        "TRAVEL_HUB_DB_POSTGRES_PRISMA_URL",
        "DATABASE_URL",
        "POSTGRES_URL",
        "POSTGRES_PRISMA_URL",
    ):
        val = (os.environ.get(key) or "").strip()
        if val.startswith(("postgres://", "postgresql://")):
            return val
    return None


def get_database_info() -> Dict[str, Any]:
    """Describe the active database backend without exposing credentials."""
    pg_url = _get_postgres_url()
    if pg_url:
        return {"backend": "postgres", "provider": "vercel-neon", "configured": True}
    return {"backend": "sqlite", "provider": "local", "configured": True}


def get_connection():
    """Return a database connection for Postgres (when configured) or local SQLite."""
    pg_url = _get_postgres_url()
    if pg_url:
        if psycopg is None:
            raise RuntimeError(
                "DATABASE_URL is configured for PostgreSQL, but 'psycopg' is not installed. "
                "Install it with: pip install \"psycopg[binary]>=3.2.0\""
            )
        return psycopg.connect(pg_url, row_factory=dict_row)

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _is_postgres() -> bool:
    return _get_postgres_url() is not None


def init_db() -> None:
    """Create the enquiries table if it does not already exist."""
    target_key = _get_postgres_url() or DB_PATH
    conn = get_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(_SCHEMA_SQL)
        conn.commit()
        _initialized_targets.add(target_key)
    finally:
        conn.close()


def _ensure_initialized() -> None:
    target_key = _get_postgres_url() or DB_PATH
    if target_key not in _initialized_targets:
        init_db()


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
        record.get("notes", ""),
        record.get("whatsapp_url", ""),
        record.get("status", "New Lead"),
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
                    travel_dates, num_travelers, notes, whatsapp_url, status
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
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
                    notes = EXCLUDED.notes,
                    whatsapp_url = EXCLUDED.whatsapp_url,
                    status = EXCLUDED.status
                """,
                values,
            )
        else:
            cursor.execute(
                """
                INSERT OR REPLACE INTO enquiries (
                    id, created_at, destination_id, destination_name, agent_id,
                    agent_name, agency_name, traveler_name, traveler_phone,
                    travel_dates, num_travelers, notes, whatsapp_url, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                values,
            )
        conn.commit()
    finally:
        conn.close()

    record["created_at"] = created_at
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
