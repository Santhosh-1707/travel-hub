"""
Travel Hub — Lightweight Supabase Auth REST helper (zero extra SDK dependencies).
Uses `requests` (already in requirements.txt) so Vercel serverless cold starts stay fast.
"""

import os
from typing import Any, Dict, Optional
import requests


def get_supabase_url() -> str:
    url = (os.environ.get("SUPABASE_URL") or os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or "").strip().rstrip("/")
    return url if url.startswith("https://") else ""


def get_supabase_anon_key() -> str:
    return (
        os.environ.get("SUPABASE_ANON_KEY")
        or os.environ.get("NEXT_PUBLIC_SUPABASE_ANON_KEY")
        or os.environ.get("SUPABASE_PUBLISHABLE_KEY")
        or os.environ.get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY")
        or ""
    ).strip()


def get_supabase_service_key() -> str:
    return (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SUPABASE_SECRET_KEY")
        or ""
    ).strip()


def is_supabase_auth_configured() -> bool:
    return bool(get_supabase_url() and get_supabase_anon_key())


def get_supabase_public_config() -> Dict[str, Any]:
    """Return ONLY non-secret public flags for the frontend."""
    url = get_supabase_url()
    anon = get_supabase_anon_key()
    return {
        "auth_provider": "supabase" if (url and anon) else "local",
        "supabase_configured": bool(url and anon),
        "supabase_url": url if (url and anon) else "",
    }


def _headers(api_key: str, bearer_token: Optional[str] = None) -> Dict[str, str]:
    h = {
        "apikey": api_key,
        "Content-Type": "application/json",
    }
    if bearer_token:
        h["Authorization"] = f"Bearer {bearer_token}"
    return h


def supabase_signup(
    email: str,
    password: str,
    name: str,
    phone: str,
    home_city: str = "",
) -> Dict[str, Any]:
    """Create a user in Supabase Auth. Returns {'auth_user_id', 'email', 'access_token'}."""
    base_url = get_supabase_url()
    anon_key = get_supabase_anon_key()
    if not base_url or not anon_key:
        raise RuntimeError("Supabase Auth is not configured.")

    resp = requests.post(
        f"{base_url}/auth/v1/signup",
        headers=_headers(anon_key),
        json={
            "email": email.strip().lower(),
            "password": password,
            "data": {
                "name": name.strip(),
                "phone": phone.strip(),
                "home_city": (home_city or "").strip(),
            },
        },
        timeout=12,
    )
    data = resp.json() if resp.content else {}
    if resp.status_code >= 400:
        msg = data.get("msg") or data.get("error_description") or data.get("message") or "Supabase signup failed."
        raise ValueError(msg)

    user_obj = data.get("user") or data
    auth_uid = user_obj.get("id") or ""
    if not auth_uid:
        raise ValueError("Supabase Auth did not return a user ID.")
    return {
        "auth_user_id": auth_uid,
        "email": user_obj.get("email") or email.strip().lower(),
        "access_token": data.get("access_token") or "",
    }


def supabase_login(email: str, password: str) -> Optional[Dict[str, Any]]:
    """Authenticate an email + password against Supabase Auth."""
    base_url = get_supabase_url()
    anon_key = get_supabase_anon_key()
    if not base_url or not anon_key:
        return None

    resp = requests.post(
        f"{base_url}/auth/v1/token?grant_type=password",
        headers=_headers(anon_key),
        json={"email": email.strip().lower(), "password": password},
        timeout=12,
    )
    if resp.status_code >= 400:
        return None
    data = resp.json() if resp.content else {}
    user_obj = data.get("user") or {}
    if not user_obj.get("id"):
        return None
    return {
        "auth_user_id": user_obj["id"],
        "email": user_obj.get("email") or email.strip().lower(),
        "access_token": data.get("access_token") or "",
        "user_metadata": user_obj.get("user_metadata") or {},
    }


def supabase_delete_auth_user(auth_user_id: str) -> bool:
    """Delete a user from Supabase Auth when SUPABASE_SERVICE_ROLE_KEY is configured."""
    base_url = get_supabase_url()
    service_key = get_supabase_service_key()
    if not base_url or not service_key or not auth_user_id:
        return False
    resp = requests.delete(
        f"{base_url}/auth/v1/admin/users/{auth_user_id}",
        headers=_headers(service_key, service_key),
        timeout=12,
    )
    return resp.status_code in (200, 204)
