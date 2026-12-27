import hmac
import os
import urllib.parse
import uuid
from typing import List, Optional
from fastapi import FastAPI, HTTPException, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from .models import (
    Destination,
    TouristAgent,
    AIRecommendationRequest,
    EnquiryRequest,
    AgentRegisterRequest,
    AgentLoginRequest,
    AgentProfileUpdateRequest,
    EnquiryUpdateRequest,
    UserRegisterRequest,
    UserLoginRequest,
    UserProfileUpdateRequest,
    WalletTxnRequest,
    ServiceBookingRequest,
    PartnerStayRequest,
    PartnerTransportRequest,
    BookingStatusUpdateRequest,
    TravelerEnquiryModifyRequest,
    TravelerServiceBookingModifyRequest,
    DestinationReviewRequest,
    AIChatRequest,
    AdminLoginRequest,
    AdminPartnerStatusRequest,
    PaymentConfirmRequest,
)
from .data import DESTINATIONS, AGENTS
from .ai_service import get_travel_recommendation, chat_with_travel_assistant
from .db import (
    init_db,
    save_enquiry,
    get_all_enquiries,
    get_enquiries_count,
    get_database_info,
    get_all_agents_records,
    get_agent_record,
    authenticate_agent,
    create_agent_record,
    update_agent_profile,
    delete_agent_record,
    create_agent_token,
    verify_agent_token,
    get_enquiries_for_agent,
    update_enquiry_status,
    create_user_record,
    authenticate_user,
    get_user_record,
    get_user_by_email,
    update_user_profile,
    delete_user_record,
    create_user_token,
    verify_user_token,
    verify_user_token_session,
    get_enquiries_for_user,
    create_user_session,
    get_user_sessions,
    revoke_user_session,
    revoke_other_user_sessions,
    get_user_wallet,
    add_user_wallet_txn,
    save_service_booking,
    get_service_bookings_for_user,
    get_service_bookings_for_partner,
    update_service_booking_status,
    modify_user_service_booking,
    modify_user_enquiry,
    get_partner_stays,
    create_partner_stay,
    update_partner_stay,
    delete_partner_stay,
    get_partner_transports,
    create_partner_transport,
    update_partner_transport,
    delete_partner_transport,
    get_destination_reviews,
    save_destination_review,
    lookup_booking_verification,
    create_admin_token,
    verify_admin_token,
    confirm_booking_payment,
    set_partner_approval,
    delete_review_record,
    get_admin_overview,
)
from .supabase_auth import (
    is_supabase_auth_configured,
    get_supabase_public_config,
    supabase_signup,
    supabase_login,
    supabase_delete_auth_user,
)

# Initialize local DB if no external DB is needed at import time
try:
    init_db()
except Exception:
    # Serverless cold starts / build steps will initialize lazily on first query
    pass

app = FastAPI(
    title="Travel Hub — India Adventure & Local Guides Platform",
    description="Curated destination recommendations and verified local guide connections across India.",
    version="2.1.0",
)

# Enable CORS for mobile apps, emulators, and local web views
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _to_tourist_agent(row: dict) -> TouristAgent:
    return TouristAgent(**{k: row[k] for k in TouristAgent.model_fields if k in row})


def _load_agents(destination_id: Optional[str] = None, state: Optional[str] = None) -> List[TouristAgent]:
    try:
        rows = get_all_agents_records(destination_id=destination_id, state=state)
        return [_to_tourist_agent(r) for r in rows]
    except Exception:
        results = AGENTS
        if destination_id and isinstance(destination_id, str) and destination_id.lower() != "all":
            results = [a for a in results if a.destination_id == destination_id]
        if state and isinstance(state, str) and state.lower() != "all":
            results = [a for a in results if a.state.lower() == state.lower()]
        return results


def _require_authenticated_agent(x_agent_token: Optional[str]) -> dict:
    if not isinstance(x_agent_token, str) or not x_agent_token.strip():
        raise HTTPException(status_code=401, detail="Agent sign-in required")
    agent_id = verify_agent_token(x_agent_token.strip())
    if not agent_id:
        raise HTTPException(status_code=401, detail="Invalid or expired agent session")
    agent = get_agent_record(agent_id)
    if not agent:
        raise HTTPException(status_code=404, detail="Agent account not found")
    return agent


def _require_authenticated_user(x_user_token: Optional[str]) -> dict:
    if not isinstance(x_user_token, str) or not x_user_token.strip():
        raise HTTPException(status_code=401, detail="Traveler sign-in required")
    user_id = verify_user_token(x_user_token.strip())
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid or expired traveler session")
    user = get_user_record(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Traveler account not found")
    return user


@app.get("/api/health")
def health_check():
    agents_list = _load_agents()
    return {
        "status": "healthy",
        "app": "Travel Hub",
        "database": get_database_info(),
        "auth_provider": "supabase" if is_supabase_auth_configured() else "local",
        "gemini_api_configured": bool(os.environ.get("GEMINI_API_KEY")),
        "destinations_count": len(DESTINATIONS),
        "agents_count": len(agents_list),
        "enquiries_logged": get_enquiries_count(),
    }


@app.get("/api/config")
def public_config():
    """Returns only non-secret public runtime flags for the frontend."""
    return {
        "database_provider": get_database_info()["provider"],
        **get_supabase_public_config(),
    }


@app.get("/api/stats")
def platform_stats():
    """Live stats for platform transparency and trust metrics."""
    agents_list = _load_agents()
    unique_states = sorted(list({d.state for d in DESTINATIONS}))
    avg_rating = round(sum(a.rating for a in agents_list) / len(agents_list), 2) if agents_list else 4.9
    total_reviews = sum(a.review_count for a in agents_list)

    return {
        "total_destinations": len(DESTINATIONS),
        "total_verified_agents": len(agents_list),
        "states_covered": len(unique_states),
        "states_list": unique_states,
        "average_agent_rating": avg_rating,
        "total_verified_reviews": total_reviews,
        "enquiries_captured": get_enquiries_count(),
        "zero_commission_guarantee": True,
    }


@app.get("/api/enquiries")
def list_enquiries(x_admin_key: Optional[str] = Header(None, alias="X-Admin-Key")):
    """Returns captured enquiries for authorized operators (blocked publicly in production)."""
    admin_key = os.environ.get("ADMIN_API_KEY", "").strip()
    is_deployed = bool(os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV"))
    if is_deployed or admin_key:
        if not admin_key or not isinstance(x_admin_key, str) or not hmac.compare_digest(x_admin_key, admin_key):
            raise HTTPException(status_code=403, detail="Admin authorization required")
    return get_all_enquiries()


@app.get("/api/destinations", response_model=List[Destination])
def get_destinations(
    category: Optional[str] = None,
    region: Optional[str] = None,
):
    agents_list = _load_agents()
    counts_by_dest = {}
    for a in agents_list:
        counts_by_dest[a.destination_id] = counts_by_dest.get(a.destination_id, 0) + 1

    results = []
    for d in DESTINATIONS:
        if category and isinstance(category, str) and category.lower() != "all":
            if d.category.lower() != category.lower():
                continue
        if region and isinstance(region, str) and region.lower() != "all":
            if d.region.lower() != region.lower():
                continue
        dest_copy = d.model_copy(update={"agents_count": counts_by_dest.get(d.id, d.agents_count)})
        results.append(dest_copy)
    return results


@app.get("/api/destinations/{dest_id}")
def get_destination_details(dest_id: str):
    dest = next((d for d in DESTINATIONS if d.id == dest_id), None)
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")

    assigned_agents = _load_agents(destination_id=dest_id)
    return {
        "destination": dest.model_copy(update={"agents_count": len(assigned_agents)}),
        "agents": assigned_agents,
    }


@app.get("/api/agents", response_model=List[TouristAgent])
def get_agents(
    destination_id: Optional[str] = None,
    state: Optional[str] = None,
):
    return _load_agents(destination_id=destination_id, state=state)


@app.get("/api/agents/{agent_id}", response_model=TouristAgent)
def get_agent_by_id(agent_id: str):
    row = get_agent_record(agent_id)
    if row:
        return _to_tourist_agent(row)
    agent = next((a for a in AGENTS if a.id == agent_id), None)
    if not agent:
        raise HTTPException(status_code=404, detail="Tourist Agent not found")
    return agent


@app.post("/api/recommend")
def recommend_travel(
    req: AIRecommendationRequest,
    x_gemini_api_key: Optional[str] = Header(None, alias="X-Gemini-API-Key"),
):
    """Evaluates travel preferences and pairs recommendations with verified local guides."""
    return get_travel_recommendation(req, custom_api_key=x_gemini_api_key)


@app.post("/api/chat")
def travel_ai_chat(req: AIChatRequest):
    """Floating Gemini 3.5 Flash Lite travel assistant chat endpoint."""
    hist = [{"role": m.role, "text": m.text} for m in req.history]
    return chat_with_travel_assistant(req.message, history=hist)


# ================= PAYMENTS (UPI / RAZORPAY TEST) =================

@app.post("/api/user/payments/confirm")
def confirm_user_payment(
    req: PaymentConfirmRequest,
    x_user_token: Optional[str] = Header(None, alias="X-User-Token"),
):
    """Marks a traveler's own booking or enquiry as Paid with payment reference (UPI / Razorpay Test)."""
    user = _require_authenticated_user(x_user_token)
    updated = confirm_booking_payment(
        booking_kind=req.booking_kind,
        booking_id=req.booking_id,
        user_id=user["id"],
        payment_method=req.payment_method,
        payment_ref=req.payment_ref or "",
        amount=req.amount,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Booking not found for your account")
    return {"status": "success", "booking": updated}


# ================= OWNER ADMIN DASHBOARD API =================

def _get_admin_passcode() -> str:
    return (os.environ.get("ADMIN_PASSCODE") or os.environ.get("ADMIN_API_KEY") or "admin123").strip()


def _require_authenticated_admin(x_admin_token: Optional[str]) -> str:
    if not isinstance(x_admin_token, str) or not x_admin_token.strip():
        raise HTTPException(status_code=401, detail="Admin sign-in required")
    sub = verify_admin_token(x_admin_token.strip())
    if not sub:
        raise HTTPException(status_code=401, detail="Invalid or expired admin session")
    return sub


@app.post("/api/admin/login")
def login_admin(req: AdminLoginRequest):
    expected = _get_admin_passcode()
    if not hmac.compare_digest((req.passcode or "").strip(), expected):
        raise HTTPException(status_code=401, detail="Invalid admin passcode")
    return {
        "status": "success",
        "token": create_admin_token(),
        "demo_passcode_active": expected == "admin123",
    }


@app.get("/api/admin/overview")
def admin_overview(x_admin_token: Optional[str] = Header(None, alias="X-Admin-Token")):
    _require_authenticated_admin(x_admin_token)
    return get_admin_overview()


@app.patch("/api/admin/partners/{agent_id}")
def admin_toggle_partner(
    agent_id: str,
    req: AdminPartnerStatusRequest,
    x_admin_token: Optional[str] = Header(None, alias="X-Admin-Token"),
):
    _require_authenticated_admin(x_admin_token)
    updated = set_partner_approval(agent_id, req.is_approved)
    if not updated:
        raise HTTPException(status_code=404, detail="Partner not found")
    return {"status": "success", "partner": updated}


@app.delete("/api/admin/reviews/{review_id}")
def admin_delete_review(
    review_id: str,
    x_admin_token: Optional[str] = Header(None, alias="X-Admin-Token"),
):
    _require_authenticated_admin(x_admin_token)
    deleted = delete_review_record(review_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Review not found")
    return {"status": "success", "deleted_id": review_id}


@app.delete("/api/admin/partners/{agent_id}")
def admin_delete_partner(
    agent_id: str,
    x_admin_token: Optional[str] = Header(None, alias="X-Admin-Token"),
):
    _require_authenticated_admin(x_admin_token)
    deleted = delete_agent_record(agent_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Partner not found")
    return {"status": "success", "deleted_id": agent_id}


@app.post("/api/enquiry")
def submit_enquiry(
    enquiry: EnquiryRequest,
    x_user_token: Optional[str] = Header(None, alias="X-User-Token"),
):
    """Connects a traveler with a chosen local agent and registers a persistent lead."""
    row = get_agent_record(enquiry.agent_id)
    agent = _to_tourist_agent(row) if row else next((a for a in AGENTS if a.id == enquiry.agent_id), None)
    dest = next((d for d in DESTINATIONS if d.id == enquiry.destination_id), None)

    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")

    user_id = ""
    if isinstance(x_user_token, str) and x_user_token.strip():
        resolved_user_id = verify_user_token(x_user_token.strip())
        if resolved_user_id:
            user_id = resolved_user_id

    dest_name = dest.name if dest else "India Tour"

    total_travelers = max(1, enquiry.adults_count + enquiry.children_count) if (enquiry.adults_count or enquiry.children_count) else enquiry.num_travelers
    msg = (
        f"Hello {agent.name}! I found your profile on Travel Hub.\n"
        f"I am planning a trip to *{dest_name}* for {total_travelers} people ({enquiry.adults_count} Adults, {enquiry.children_count} Children).\n"
        f"Traveler Name: {enquiry.traveler_name}\n"
        f"Dates: {enquiry.travel_dates or 'Flexible'}\n"
        f"Notes: {enquiry.notes or 'Looking forward to customized packages and quotes.'}"
    )
    encoded_msg = urllib.parse.quote(msg)
    whatsapp_url = f"https://wa.me/{agent.whatsapp}?text={encoded_msg}"

    record = {
        "id": f"ENQ-{uuid.uuid4().hex[:6].upper()}",
        "destination_id": enquiry.destination_id,
        "destination_name": dest_name,
        "agent_id": agent.id,
        "agent_name": agent.name,
        "agency_name": agent.agency_name,
        "traveler_name": enquiry.traveler_name,
        "traveler_phone": enquiry.traveler_phone,
        "travel_dates": enquiry.travel_dates or "Flexible",
        "num_travelers": total_travelers,
        "adults_count": enquiry.adults_count,
        "children_count": enquiry.children_count,
        "notes": enquiry.notes or "Looking forward to customized packages and quotes.",
        "whatsapp_url": whatsapp_url,
        "status": "New Lead",
        "user_id": user_id,
    }
    saved_record = save_enquiry(record)

    return {
        "status": "success",
        "message": f"Enquiry successfully registered for {agent.name} at {agent.agency_name}!",
        "enquiry_id": saved_record["id"],
        "whatsapp_chat_url": whatsapp_url,
        "agent_contact": {
            "name": agent.name,
            "agency": agent.agency_name,
            "phone": agent.phone,
            "badge": agent.badge,
        },
    }


# ================= USER (TRAVELER) ACCOUNT API =================

@app.post("/api/user/register")
def register_user(req: UserRegisterRequest, request: Request):
    """Creates a traveler account (using Supabase Auth when configured) and returns an active session."""
    auth_uid = ""
    if is_supabase_auth_configured():
        try:
            sb = supabase_signup(
                email=req.email,
                password=req.password,
                name=req.name,
                phone=req.phone,
                home_city=req.home_city or "",
            )
            auth_uid = sb.get("auth_user_id", "")
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=502, detail="Could not reach Supabase Auth.") from exc

    try:
        user = create_user_record(
            name=req.name,
            email=req.email,
            phone=req.phone,
            password=req.password,
            home_city=req.home_city or "",
            auth_user_id=auth_uid,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    ua = request.headers.get("user-agent", "")
    ip = request.headers.get("x-forwarded-for") or (request.client.host if request.client else "")
    session = create_user_session(user["id"], ua, ip)
    token = create_user_token(user["id"], session_id=session["id"])
    return {
        "status": "success",
        "token": token,
        "user": user,
        "session_id": session["id"],
        "auth_provider": "supabase" if auth_uid else "local",
    }


@app.post("/api/user/login")
def login_user(req: UserLoginRequest, request: Request):
    """Authenticates a traveler via Supabase Auth (when configured) or email/phone + password."""
    user = None
    ident = (req.identifier or "").strip()
    auth_provider = "local"

    if is_supabase_auth_configured() and "@" in ident:
        sb_user = supabase_login(ident, req.password)
        if sb_user:
            auth_provider = "supabase"
            user = get_user_by_email(sb_user["email"])
            if not user:
                meta = sb_user.get("user_metadata") or {}
                user = create_user_record(
                    name=meta.get("name") or ident.split("@")[0],
                    email=sb_user["email"],
                    phone=meta.get("phone") or "",
                    password=req.password,
                    home_city=meta.get("home_city") or "",
                    auth_user_id=sb_user["auth_user_id"],
                )

    if not user:
        user = authenticate_user(ident, req.password)

    if not user:
        raise HTTPException(status_code=401, detail="Invalid email/phone or password")
    ua = request.headers.get("user-agent", "")
    ip = request.headers.get("x-forwarded-for") or (request.client.host if request.client else "")
    session = create_user_session(user["id"], ua, ip)
    token = create_user_token(user["id"], session_id=session["id"])
    return {
        "status": "success",
        "token": token,
        "user": user,
        "session_id": session["id"],
        "auth_provider": auth_provider,
    }


@app.get("/api/user/me")
def get_user_profile(x_user_token: Optional[str] = Header(None, alias="X-User-Token")):
    """Returns the signed-in traveler's profile."""
    user = _require_authenticated_user(x_user_token)
    return {"user": user}


@app.get("/api/user/enquiries")
def list_my_user_enquiries(x_user_token: Optional[str] = Header(None, alias="X-User-Token")):
    """Returns trip bookings/enquiries created by the signed-in traveler."""
    user = _require_authenticated_user(x_user_token)
    return get_enquiries_for_user(user["id"])


@app.put("/api/user/profile")
def update_my_user_profile(
    req: UserProfileUpdateRequest,
    x_user_token: Optional[str] = Header(None, alias="X-User-Token"),
):
    """Updates the signed-in traveler's profile details or password."""
    user = _require_authenticated_user(x_user_token)
    updated = update_user_profile(user["id"], req.model_dump(exclude_unset=True))
    if not updated:
        raise HTTPException(status_code=404, detail="Account not found")
    return {"status": "success", "user": updated}


@app.delete("/api/user/profile")
def delete_my_user_profile(x_user_token: Optional[str] = Header(None, alias="X-User-Token")):
    """Permanently deletes the signed-in traveler's account and their saved enquiries."""
    user = _require_authenticated_user(x_user_token)
    auth_uid = user.get("auth_user_id", "")
    if auth_uid:
        try:
            supabase_delete_auth_user(auth_uid)
        except Exception:
            pass
    deleted = delete_user_record(user["id"])
    if not deleted:
        raise HTTPException(status_code=404, detail="Account not found")
    return {"status": "deleted", "user_id": user["id"]}


@app.get("/api/user/wallet")
def get_my_wallet(x_user_token: Optional[str] = Header(None, alias="X-User-Token")):
    """Returns the signed-in traveler's demo travel credits wallet and history."""
    user = _require_authenticated_user(x_user_token)
    return get_user_wallet(user["id"])


@app.post("/api/user/wallet/txn")
def post_my_wallet_txn(
    req: WalletTxnRequest,
    x_user_token: Optional[str] = Header(None, alias="X-User-Token"),
):
    """Adds a demo credit or debit entry to the signed-in traveler's wallet."""
    user = _require_authenticated_user(x_user_token)
    try:
        wallet = add_user_wallet_txn(user["id"], req.txn_type, req.amount, req.description or "")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"status": "success", **wallet}


@app.get("/api/user/sessions")
def list_my_sessions(x_user_token: Optional[str] = Header(None, alias="X-User-Token")):
    """Returns active logged-in devices for the signed-in traveler."""
    info = verify_user_token_session((x_user_token or "").strip())
    if not info:
        raise HTTPException(status_code=401, detail="User sign-in required")
    sessions = get_user_sessions(info["user_id"], current_session_id=info.get("session_id"))
    return {"sessions": sessions, "current_session_id": info.get("session_id")}


@app.delete("/api/user/sessions/{session_id}")
def logout_specific_session(
    session_id: str,
    x_user_token: Optional[str] = Header(None, alias="X-User-Token"),
):
    """Revokes a specific logged-in device session."""
    user = _require_authenticated_user(x_user_token)
    ok = revoke_user_session(user["id"], session_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Device session not found")
    return {"status": "revoked", "session_id": session_id}


@app.post("/api/user/sessions/revoke-others")
def logout_all_other_sessions(x_user_token: Optional[str] = Header(None, alias="X-User-Token")):
    """Logs out all other active device sessions except the current one."""
    info = verify_user_token_session((x_user_token or "").strip())
    if not info:
        raise HTTPException(status_code=401, detail="User sign-in required")
    count = revoke_other_user_sessions(info["user_id"], info.get("session_id"))
    return {"status": "success", "revoked_count": count}


# ================= ROOM & TRANSPORT BOOKINGS API =================

@app.post("/api/booking")
def submit_service_booking(
    req: ServiceBookingRequest,
    x_user_token: Optional[str] = Header(None, alias="X-User-Token"),
):
    """Creates a room (stay) or transport (cab/train/bus) booking request."""
    btype = (req.booking_type or "").strip().lower()
    if btype not in ("room", "transport"):
        raise HTTPException(status_code=400, detail="booking_type must be 'room' or 'transport'")

    user_id = ""
    if isinstance(x_user_token, str) and x_user_token.strip():
        uid = verify_user_token(x_user_token.strip())
        if uid:
            user_id = uid

    prefix = "STAY" if btype == "room" else "TRN"
    booking_id = f"{prefix}-{uuid.uuid4().hex[:6].upper()}"
    label = "Room / Stay" if btype == "room" else "Transport"
    route_line = f"Route: {req.from_location} -> {req.destination_name}\n" if req.from_location else f"Destination: {req.destination_name}\n"
    dates_line = f"Dates: {req.check_in or 'Flexible'}" + (f" to {req.check_out}" if req.check_out else "") + "\n"
    msg = (
        f"Hello Travel Hub Desk! New {label} Booking Request ({booking_id}).\n"
        f"Option: {req.item_title}\n"
        f"{route_line}{dates_line}"
        f"Units: {req.quantity} | Guests: {req.guests}\n"
        f"Est. Total: INR {req.total_estimate:,}\n"
        f"Name: {req.customer_name} ({req.customer_phone})\n"
        f"Notes: {req.notes or 'Please confirm availability'}"
    )
    wa_url = f"https://wa.me/919000000000?text={urllib.parse.quote(msg)}"

    record = {
        "id": booking_id,
        "user_id": user_id,
        "booking_type": btype,
        "item_id": req.item_id,
        "item_title": req.item_title.strip(),
        "provider_name": (req.provider_name or "Travel Hub Verified Desk").strip(),
        "destination_name": req.destination_name.strip(),
        "from_location": (req.from_location or "").strip(),
        "check_in": (req.check_in or "").strip(),
        "check_out": (req.check_out or "").strip(),
        "quantity": req.quantity,
        "guests": max(1, req.adults_count + req.children_count) if (req.adults_count or req.children_count) else req.guests,
        "adults_count": req.adults_count,
        "children_count": req.children_count,
        "total_estimate": req.total_estimate,
        "customer_name": req.customer_name.strip(),
        "customer_phone": req.customer_phone.strip(),
        "notes": (req.notes or "").strip(),
        "status": "Requested",
        "whatsapp_url": wa_url,
        "partner_id": (req.partner_id or "").strip(),
        "room_number": "",
        "provider_phone": (req.provider_phone or "").strip(),
    }
    saved = save_service_booking(record)
    return {
        "status": "success",
        "booking_id": booking_id,
        "booking": saved,
        "whatsapp_url": wa_url,
    }


@app.get("/api/user/bookings")
def list_my_service_bookings(x_user_token: Optional[str] = Header(None, alias="X-User-Token")):
    """Returns room and transport bookings created by the signed-in traveler."""
    user = _require_authenticated_user(x_user_token)
    return get_service_bookings_for_user(user["id"])


@app.patch("/api/user/bookings/{booking_id}")
def modify_my_service_booking(
    booking_id: str,
    req: TravelerServiceBookingModifyRequest,
    x_user_token: Optional[str] = Header(None, alias="X-User-Token"),
):
    """Lets a signed-in traveler cancel or reschedule their own room or transport booking."""
    user = _require_authenticated_user(x_user_token)
    try:
        updated = modify_user_service_booking(
            booking_id=booking_id,
            user_id=user["id"],
            action=req.action,
            check_in=req.check_in,
            check_out=req.check_out,
            guests=req.guests,
            adults_count=req.adults_count,
            children_count=req.children_count,
            notes=req.notes,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not updated:
        raise HTTPException(status_code=404, detail="Booking not found for your account")
    return {"status": "success", "booking": updated}


@app.patch("/api/user/enquiries/{enquiry_id}")
def modify_my_user_enquiry(
    enquiry_id: str,
    req: TravelerEnquiryModifyRequest,
    x_user_token: Optional[str] = Header(None, alias="X-User-Token"),
):
    """Lets a signed-in traveler cancel or reschedule their own guide trip enquiry."""
    user = _require_authenticated_user(x_user_token)
    try:
        updated = modify_user_enquiry(
            enquiry_id=enquiry_id,
            user_id=user["id"],
            action=req.action,
            travel_dates=req.travel_dates,
            num_travelers=req.num_travelers,
            adults_count=req.adults_count,
            children_count=req.children_count,
            notes=req.notes,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not updated:
        raise HTTPException(status_code=404, detail="Trip enquiry not found for your account")
    return {"status": "success", "enquiry": updated}


# ================= PUBLIC PARTNER CATALOG (STAYS & TRANSPORTS) =================

@app.get("/api/stays")
def list_public_stays():
    """Returns all active partner-registered hotels and rooms."""
    try:
        return get_partner_stays(active_only=True)
    except Exception:
        return []


@app.get("/api/transports")
def list_public_transports():
    """Returns all active partner-registered cabs, trains, and buses."""
    try:
        return get_partner_transports(active_only=True)
    except Exception:
        return []


# ================= REAL SUPABASE REVIEWS & PUBLIC QR VERIFICATION =================

@app.get("/api/reviews/{dest_id}")
def list_destination_reviews(dest_id: str):
    """Returns verified Supabase traveler reviews for a destination."""
    try:
        reviews = get_destination_reviews(dest_id)
        avg = round(sum(r["rating"] for r in reviews) / len(reviews), 1) if reviews else 4.9
        return {"destination_id": dest_id, "average_rating": avg, "count": len(reviews), "reviews": reviews}
    except Exception:
        return {"destination_id": dest_id, "average_rating": 4.9, "count": 0, "reviews": []}


@app.post("/api/reviews/{dest_id}")
def add_destination_review(
    dest_id: str,
    req: DestinationReviewRequest,
    x_user_token: Optional[str] = Header(None, alias="X-User-Token"),
):
    """Adds a traveler review stored persistently in Supabase/SQLite."""
    user_id = ""
    if isinstance(x_user_token, str) and x_user_token.strip():
        uid = verify_user_token(x_user_token.strip())
        if uid:
            user_id = uid
    saved = save_destination_review(dest_id, req.author_name, req.rating, req.comment, user_id=user_id)
    return {"status": "success", "review": saved}


@app.get("/api/verify/{booking_id}")
def verify_booking_qr(booking_id: str):
    """Privacy-safe public endpoint backing the Travel Hub receipt verification QR code."""
    result = lookup_booking_verification(booking_id)
    if not result:
        return {"valid": False, "booking_id": booking_id, "message": "No matching Travel Hub booking found."}
    return result


# ================= PARTNER STAYS, TRANSPORTS & BOOKINGS API =================

@app.get("/api/partner/stays")
def list_my_partner_stays(x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token")):
    agent = _require_authenticated_agent(x_agent_token)
    return get_partner_stays(partner_id=agent["id"])


@app.post("/api/partner/stays")
def add_my_partner_stay(
    req: PartnerStayRequest,
    x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token"),
):
    agent = _require_authenticated_agent(x_agent_token)
    stay = create_partner_stay(agent["id"], req.model_dump())
    return {"status": "success", "stay": stay}


@app.put("/api/partner/stays/{stay_id}")
def edit_my_partner_stay(
    stay_id: str,
    req: PartnerStayRequest,
    x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token"),
):
    agent = _require_authenticated_agent(x_agent_token)
    stay = update_partner_stay(stay_id, agent["id"], req.model_dump())
    if not stay:
        raise HTTPException(status_code=404, detail="Stay listing not found for your account")
    return {"status": "success", "stay": stay}


@app.delete("/api/partner/stays/{stay_id}")
def remove_my_partner_stay(
    stay_id: str,
    x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token"),
):
    agent = _require_authenticated_agent(x_agent_token)
    deleted = delete_partner_stay(stay_id, agent["id"])
    if not deleted:
        raise HTTPException(status_code=404, detail="Stay listing not found for your account")
    return {"status": "success", "deleted_id": stay_id}


@app.get("/api/partner/transports")
def list_my_partner_transports(x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token")):
    agent = _require_authenticated_agent(x_agent_token)
    return get_partner_transports(partner_id=agent["id"])


@app.post("/api/partner/transports")
def add_my_partner_transport(
    req: PartnerTransportRequest,
    x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token"),
):
    agent = _require_authenticated_agent(x_agent_token)
    payload = req.model_dump()
    if not (payload.get("provider") or "").strip():
        payload["provider"] = agent.get("agency_name") or agent.get("name") or "Travel Hub Partner"
    try:
        trn = create_partner_transport(agent["id"], payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"status": "success", "transport": trn}


@app.put("/api/partner/transports/{transport_id}")
def edit_my_partner_transport(
    transport_id: str,
    req: PartnerTransportRequest,
    x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token"),
):
    agent = _require_authenticated_agent(x_agent_token)
    payload = req.model_dump()
    if not (payload.get("provider") or "").strip():
        payload["provider"] = agent.get("agency_name") or agent.get("name") or "Travel Hub Partner"
    try:
        trn = update_partner_transport(transport_id, agent["id"], payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not trn:
        raise HTTPException(status_code=404, detail="Transport listing not found for your account")
    return {"status": "success", "transport": trn}


@app.delete("/api/partner/transports/{transport_id}")
def remove_my_partner_transport(
    transport_id: str,
    x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token"),
):
    agent = _require_authenticated_agent(x_agent_token)
    deleted = delete_partner_transport(transport_id, agent["id"])
    if not deleted:
        raise HTTPException(status_code=404, detail="Transport listing not found for your account")
    return {"status": "success", "deleted_id": transport_id}


@app.get("/api/partner/bookings")
def list_my_partner_bookings(x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token")):
    agent = _require_authenticated_agent(x_agent_token)
    return get_service_bookings_for_partner(agent["id"])


@app.patch("/api/partner/bookings/{booking_id}")
def patch_my_partner_booking(
    booking_id: str,
    req: BookingStatusUpdateRequest,
    x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token"),
):
    agent = _require_authenticated_agent(x_agent_token)
    try:
        updated = update_service_booking_status(
            booking_id,
            agent["id"],
            req.status,
            room_number=req.room_number,
            provider_phone=req.provider_phone,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not updated:
        raise HTTPException(status_code=404, detail="Booking not found for your account")
    return {"status": "success", "booking": updated}


# ================= AGENT PORTAL API =================

@app.post("/api/agent/register")
def register_agent(req: AgentRegisterRequest):
    """Registers a new verified local guide account and returns an authenticated session."""
    try:
        agent = create_agent_record(req.model_dump(exclude={"password"}), req.password)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    token = create_agent_token(agent["id"])
    return {"status": "success", "token": token, "agent": agent}


@app.post("/api/agent/login")
def login_agent(req: AgentLoginRequest):
    """Authenticates a local guide by Agent ID, phone, or WhatsApp number + password."""
    agent = authenticate_agent(req.identifier, req.password)
    if not agent:
        raise HTTPException(status_code=401, detail="Invalid Agent ID/phone or password")
    token = create_agent_token(agent["id"])
    return {"status": "success", "token": token, "agent": agent}


@app.get("/api/agent/me")
def get_agent_dashboard(x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token")):
    """Returns the signed-in agent profile and live lead pipeline stats."""
    agent = _require_authenticated_agent(x_agent_token)
    enquiries = get_enquiries_for_agent(agent["id"])
    stays = get_partner_stays(partner_id=agent["id"])
    transports = get_partner_transports(partner_id=agent["id"])
    svc_bookings = get_service_bookings_for_partner(agent["id"])
    status_counts = {}
    for e in enquiries:
        st = e.get("status") or "New Lead"
        status_counts[st] = status_counts.get(st, 0) + 1

    return {
        "agent": agent,
        "metrics": {
            "total_leads": len(enquiries),
            "new_leads": status_counts.get("New Lead", 0),
            "in_progress": status_counts.get("Contacted", 0) + status_counts.get("Quoted", 0),
            "booked_leads": status_counts.get("Booked", 0),
            "stays_count": len(stays),
            "transports_count": len(transports),
            "service_bookings_count": len(svc_bookings),
        },
    }


@app.put("/api/agent/profile")
def update_my_agent_profile(
    req: AgentProfileUpdateRequest,
    x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token"),
):
    """Updates the signed-in agent's profile, pricing, or password."""
    agent = _require_authenticated_agent(x_agent_token)
    try:
        updated = update_agent_profile(agent["id"], req.model_dump(exclude_none=True))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"status": "success", "agent": updated}


@app.delete("/api/agent/profile")
def delete_my_agent_account(x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token")):
    """Deletes the signed-in agent's account and assigned enquiries."""
    agent = _require_authenticated_agent(x_agent_token)
    deleted = delete_agent_record(agent["id"])
    if not deleted:
        raise HTTPException(status_code=404, detail="Agent account not found")
    return {"status": "success", "deleted_agent_id": agent["id"]}


@app.get("/api/agent/enquiries")
def list_my_agent_enquiries(x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token")):
    """Returns traveler enquiries assigned to the authenticated agent."""
    agent = _require_authenticated_agent(x_agent_token)
    return get_enquiries_for_agent(agent["id"])


@app.patch("/api/agent/enquiries/{enquiry_id}")
def update_my_enquiry_status(
    enquiry_id: str,
    req: EnquiryUpdateRequest,
    x_agent_token: Optional[str] = Header(None, alias="X-Agent-Token"),
):
    """Updates status and private notes for an enquiry owned by the signed-in agent."""
    agent = _require_authenticated_agent(x_agent_token)
    try:
        updated = update_enquiry_status(enquiry_id, agent["id"], req.status, req.agent_notes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not updated:
        raise HTTPException(status_code=404, detail="Enquiry not found for your account")
    return {"status": "success", "enquiry": updated}


# ================= STATIC FRONTEND ROUTES =================

frontend_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "..", "frontend")
if os.path.exists(frontend_dir):
    app.mount("/static", StaticFiles(directory=frontend_dir), name="static")


@app.get("/")
def serve_mobile_app():
    index_file = os.path.join(frontend_dir, "index.html")
    if os.path.exists(index_file):
        return FileResponse(index_file)
    return {"message": "Travel Hub Backend running. Static frontend not yet compiled."}


@app.get("/agent")
@app.get("/agent/")
@app.get("/agent.html")
def serve_agent_portal():
    agent_file = os.path.join(frontend_dir, "agent.html")
    if os.path.exists(agent_file):
        return FileResponse(agent_file)
    raise HTTPException(status_code=404, detail="Agent portal not found")


@app.get("/login")
@app.get("/signup")
@app.get("/auth.html")
def serve_user_auth_page():
    auth_file = os.path.join(frontend_dir, "auth.html")
    if os.path.exists(auth_file):
        return FileResponse(auth_file)
    raise HTTPException(status_code=404, detail="Auth page not found")


@app.get("/account")
@app.get("/account/")
@app.get("/account.html")
def serve_user_account_page():
    account_file = os.path.join(frontend_dir, "account.html")
    if os.path.exists(account_file):
        return FileResponse(account_file)
    raise HTTPException(status_code=404, detail="Account page not found")


@app.get("/admin")
@app.get("/admin/")
@app.get("/admin.html")
def serve_admin_portal():
    admin_file = os.path.join(frontend_dir, "admin.html")
    if os.path.exists(admin_file):
        return FileResponse(admin_file)
    raise HTTPException(status_code=404, detail="Admin dashboard not found")


@app.get("/service-worker.js")
def serve_service_worker():
    sw_path = os.path.join(frontend_dir, "service-worker.js")
    if os.path.exists(sw_path):
        return FileResponse(sw_path, media_type="application/javascript")
    raise HTTPException(status_code=404, detail="Service worker not found")


# Fallback mount for direct root and asset requests (e.g. /css/styles.css, /js/app.js, /assets/logo.png)
if os.path.exists(frontend_dir):
    app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend_root")
