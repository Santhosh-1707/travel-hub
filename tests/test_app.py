"""
Travel Hub - End-to-End Application Test Suite
Tests all FastAPI endpoints, SQLite persistence, AI matcher, and WhatsApp generation.
"""

import sys
import os
import tempfile

# Ensure project root is importable when running `python tests/test_app.py`
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

import backend.app.db as _db_mod

# Isolate tests to a temporary SQLite database so live data is never modified
_tmp_db_fd, _tmp_db_path = tempfile.mkstemp(prefix="travelhub_test_", suffix=".db")
os.close(_tmp_db_fd)
_db_mod.DB_PATH = _tmp_db_path
_db_mod._get_postgres_url = lambda: None
_db_mod.init_db()

from backend.app.main import (
    app,
    health_check,
    platform_stats,
    list_enquiries,
    get_destinations,
    get_destination_details,
    get_agents,
    get_agent_by_id,
    recommend_travel,
    submit_enquiry,
    serve_mobile_app
)
from backend.app.models import AIRecommendationRequest, EnquiryRequest
from backend.app.data import DESTINATIONS, AGENTS
from backend.app.db import get_all_enquiries

def run_tests():
    print("=" * 60)
    print("🚀 Running Travel Hub Full Integration Tests")
    print("=" * 60)

    # 1. Test Health Endpoint
    health = health_check()
    assert health["status"] == "healthy"
    assert health["destinations_count"] >= 12
    assert health["agents_count"] >= 20
    print(f"✓ [1/7] Health Check Passed: {health['app']} (Destinations: {health['destinations_count']}, Agents: {health['agents_count']})")

    # 2. Test Platform Stats Endpoint
    stats = platform_stats()
    assert stats["total_destinations"] >= 12
    assert stats["total_verified_agents"] >= 20
    assert stats["states_covered"] >= 8
    assert stats["zero_commission_guarantee"] is True
    print(f"✓ [2/7] Platform Stats Passed: {stats['states_covered']} States, {stats['total_verified_agents']} Guides across India, Rating {stats['average_agent_rating']}★")

    # 3. Test Destinations Catalog & Filtering
    all_dests = get_destinations()
    assert len(all_dests) >= 12
    mountain_dests = get_destinations(category="mountains")
    assert len(mountain_dests) >= 3
    south_dests = get_destinations(region="South")
    assert len(south_dests) >= 3
    kashmir = get_destination_details("kashmir")
    assert kashmir["destination"].name == "Srinagar, Gulmarg & Pahalgam"
    assert len(kashmir["agents"]) >= 2
    print(f"✓ [3/15] Destinations API Passed: {len(all_dests)} Destinations cataloged with regional and category filters")

    # 4. Test Verified Tourist Agents Directory & Search
    all_agents = get_agents()
    assert len(all_agents) >= 20
    kashmir_agents = get_agents(destination_id="kashmir")
    assert len(kashmir_agents) >= 2
    agent = get_agent_by_id("agent_ks1")
    assert agent.name == "Ghulam Nabi Mir"
    assert "Houseboat" in str(agent.specialties)
    print(f"✓ [4/7] Verified Agents API Passed: {len(all_agents)} Certified local guides & trek specialists loaded")

    # 5. Test AI Travel Recommendation & Itinerary Planner
    rec_req = AIRecommendationRequest(
        vibe="mountains",
        budget="moderate",
        duration_days=5,
        companions="couple",
        preferred_region="North"
    )
    rec = recommend_travel(rec_req)
    assert "primary_destination" in rec
    assert rec["primary_destination"]["id"] in ["manali", "kashmir", "ladakh"]
    assert len(rec["suggested_itinerary"]) == 5
    assert len(rec["recommended_agents"]) >= 1
    assert len(rec["alternative_destinations"]) >= 1
    print(f"✓ [5/7] AI Recommendation Engine Passed: Recommended {rec['primary_destination']['name']} with {len(rec['suggested_itinerary'])}-day tailored itinerary")

    # 6. Test SQLite Persistent Booking Enquiry & Direct WhatsApp Integration
    enq_req = EnquiryRequest(
        destination_id="kashmir",
        agent_id="agent_ks1",
        traveler_name="Aditi Verma",
        traveler_phone="+919876543210",
        travel_dates="2026-12-15",
        num_travelers=2,
        notes="Dal Lake houseboat stay and Gulmarg Gondola Phase 2 package"
    )
    enq_res = submit_enquiry(enq_req)
    assert enq_res["status"] == "success"
    assert "https://wa.me/" in enq_res["whatsapp_chat_url"]
    assert "Aditi%20Verma" in enq_res["whatsapp_chat_url"]
    
    # Verify in SQLite database
    saved_enqs = list_enquiries()
    assert len(saved_enqs) >= 1
    latest_lead = saved_enqs[0]
    assert latest_lead["traveler_name"] == "Aditi Verma"
    assert latest_lead["agent_name"] == "Ghulam Nabi Mir"
    print(f"✓ [6/7] SQLite Persistent Enquiries & WhatsApp Passed: Lead {enq_res['enquiry_id']} saved & direct link verified")

    # 7. Test Frontend Static Asset Route
    static_res = serve_mobile_app()
    assert static_res is not None
    print("✓ [7/9] Frontend Static App Routing Passed: User UI ready")

    # 8. Test Agent Portal Routes & Workflow (Register, Login, Profile, Scoped Leads)
    from fastapi.testclient import TestClient
    client = TestClient(app)

    agent_html = client.get("/agent")
    assert agent_html.status_code == 200
    assert "Partner Hub" in agent_html.text

    reg_res = client.post("/api/agent/register", json={
        "name": "Test Guide",
        "agency_name": "Test Alpine Tours",
        "destination_id": "manali",
        "phone": "+919900112233",
        "experience_years": 4,
        "price_starts_from": 2400,
        "password": "secret123"
    })
    assert reg_res.status_code == 200
    reg_data = reg_res.json()
    new_agent_id = reg_data["agent"]["id"]
    token = reg_data["token"]

    login_res = client.post("/api/agent/login", json={
        "identifier": new_agent_id,
        "password": "secret123"
    })
    assert login_res.status_code == 200

    prof_res = client.put("/api/agent/profile", headers={"X-Agent-Token": token}, json={
        "price_starts_from": 2800
    })
    assert prof_res.status_code == 200
    assert prof_res.json()["agent"]["price_starts_from"] == 2800
    print(f"✓ [8/9] Agent Portal Auth & Profile Passed: {new_agent_id} registered, authenticated & updated")

    # 9. Test Scoped Enquiry Creation & Status Update
    new_enq = client.post("/api/enquiry", json={
        "destination_id": "manali",
        "agent_id": new_agent_id,
        "traveler_name": "Rohan Kapoor",
        "traveler_phone": "+919811223344",
        "travel_dates": "2027-01-10",
        "num_travelers": 3,
        "notes": "Snow trek package"
    })
    assert new_enq.status_code == 200
    created_enq_id = new_enq.json()["enquiry_id"]

    agent_leads_res = client.get("/api/agent/enquiries", headers={"X-Agent-Token": token})
    assert agent_leads_res.status_code == 200
    leads = agent_leads_res.json()
    assert any(l["id"] == created_enq_id for l in leads)

    patch_res = client.patch(f"/api/agent/enquiries/{created_enq_id}", headers={"X-Agent-Token": token}, json={
        "status": "Contacted",
        "agent_notes": "Sent quote on WhatsApp"
    })
    assert patch_res.status_code == 200
    assert patch_res.json()["enquiry"]["status"] == "Contacted"
    print(f"✓ [9/10] Agent Lead Pipeline Passed: {created_enq_id} scoped & updated to Contacted")

    # 10. Test Traveler (User) Account Register, Login, Authenticated Booking & Live Status Sync
    login_page = client.get("/login")
    assert login_page.status_code == 200
    assert "auth-slider-tabs" in login_page.text

    import uuid as _uuid
    test_email = f"traveler_{_uuid.uuid4().hex[:6]}@example.com"
    u_reg = client.post("/api/user/register", json={
        "name": "Priya Nair",
        "email": test_email,
        "phone": "+919822334455",
        "home_city": "Kochi",
        "password": "trip123"
    })
    assert u_reg.status_code == 200
    u_token = u_reg.json()["token"]

    u_login = client.post("/api/user/login", json={
        "identifier": test_email,
        "password": "trip123"
    })
    assert u_login.status_code == 200

    u_me = client.get("/api/user/me", headers={"X-User-Token": u_token})
    assert u_me.status_code == 200
    assert u_me.json()["user"]["name"] == "Priya Nair"

    u_book = client.post("/api/enquiry", headers={"X-User-Token": u_token}, json={
        "destination_id": "manali",
        "agent_id": new_agent_id,
        "traveler_name": "Priya Nair",
        "traveler_phone": "+919822334455",
        "travel_dates": "2027-02-14",
        "num_travelers": 2,
        "notes": "Honeymoon mountain cottage"
    })
    assert u_book.status_code == 200
    u_enq_id = u_book.json()["enquiry_id"]

    # Agent marks traveler booking as Booked
    client.patch(f"/api/agent/enquiries/{u_enq_id}", headers={"X-Agent-Token": token}, json={
        "status": "Booked",
        "agent_notes": "Advance confirmed"
    })

    u_bookings = client.get("/api/user/enquiries", headers={"X-User-Token": u_token})
    assert u_bookings.status_code == 200
    u_list = u_bookings.json()
    assert any(b["id"] == u_enq_id and b["status"] == "Booked" for b in u_list)
    print(f"✓ [10/12] Traveler Account & Booking Sync Passed: {test_email} booked {u_enq_id} -> status Booked")

    # 11. Test Separate My Account Page + Profile Update & Self-Delete
    acct_page = client.get("/account")
    assert acct_page.status_code == 200
    assert "acct-hero-card" in acct_page.text

    u_upd = client.put("/api/user/profile", headers={"X-User-Token": u_token}, json={
        "name": "Priya Menon",
        "home_city": "Chennai"
    })
    assert u_upd.status_code == 200
    assert u_upd.json()["user"]["name"] == "Priya Menon"
    assert u_upd.json()["user"]["home_city"] == "Chennai"

    # Wallet credit/debit & logged-in devices check
    w_init = client.get("/api/user/wallet", headers={"X-User-Token": u_token})
    assert w_init.status_code == 200 and w_init.json()["balance"] == 0
    w_add = client.post("/api/user/wallet/txn", headers={"X-User-Token": u_token}, json={
        "txn_type": "credit",
        "amount": 1500,
        "description": "Test travel credit"
    })
    assert w_add.status_code == 200 and w_add.json()["balance"] == 1500
    w_sub = client.post("/api/user/wallet/txn", headers={"X-User-Token": u_token}, json={
        "txn_type": "debit",
        "amount": 500,
        "description": "Test debit"
    })
    assert w_sub.status_code == 200 and w_sub.json()["balance"] == 1000

    # Create a second device session and verify revoke works immediately
    u_login2 = client.post("/api/user/login", headers={"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1"}, json={
        "identifier": test_email,
        "password": "trip123"
    })
    assert u_login2.status_code == 200
    u_token2 = u_login2.json()["token"]
    sess_res = client.get("/api/user/sessions", headers={"X-User-Token": u_token})
    assert sess_res.status_code == 200
    sessions = sess_res.json()["sessions"]
    assert len(sessions) >= 2
    other_sid = u_login2.json()["session_id"]
    rev_res = client.delete(f"/api/user/sessions/{other_sid}", headers={"X-User-Token": u_token})
    assert rev_res.status_code == 200
    assert client.get("/api/user/me", headers={"X-User-Token": u_token2}).status_code == 401

    # Room & Transport booking check
    rb = client.post("/api/booking", headers={"X-User-Token": u_token}, json={
        "booking_type": "room",
        "item_id": "stay_ooty_tea",
        "item_title": "Emerald Tea Estate Bungalow",
        "destination_name": "Ooty & Coonoor, Tamil Nadu",
        "check_in": "2027-03-10",
        "check_out": "2027-03-12",
        "quantity": 1,
        "guests": 2,
        "total_estimate": 6400,
        "customer_name": "Priya Menon",
        "customer_phone": "+919822334455"
    })
    assert rb.status_code == 200 and rb.json()["booking_id"].startswith("STAY-")
    tb = client.post("/api/booking", headers={"X-User-Token": u_token}, json={
        "booking_type": "transport",
        "item_id": "trn_suv",
        "item_title": "SUV Innova Crysta (6+1 Seater)",
        "destination_name": "Ooty, Tamil Nadu",
        "from_location": "Coimbatore",
        "check_in": "2027-03-10",
        "quantity": 2,
        "guests": 4,
        "total_estimate": 6800,
        "customer_name": "Priya Menon",
        "customer_phone": "+919822334455"
    })
    assert tb.status_code == 200 and tb.json()["booking_id"].startswith("TRN-")
    sb_list = client.get("/api/user/bookings", headers={"X-User-Token": u_token})
    assert sb_list.status_code == 200 and len(sb_list.json()) == 2

    # Traveler Reschedule & Cancel check on room booking & guide enquiry
    rb_id = rb.json()["booking_id"]
    rb_resch = client.patch(f"/api/user/bookings/{rb_id}", headers={"X-User-Token": u_token}, json={
        "action": "reschedule",
        "check_in": "2027-03-18",
        "check_out": "2027-03-21",
        "guests": 3,
        "notes": "Early check-in requested"
    })
    assert rb_resch.status_code == 200 and rb_resch.json()["booking"]["check_in"] == "2027-03-18" and rb_resch.json()["booking"]["guests"] == 3
    rb_cancel = client.patch(f"/api/user/bookings/{rb_id}", headers={"X-User-Token": u_token}, json={"action": "cancel"})
    assert rb_cancel.status_code == 200 and rb_cancel.json()["booking"]["status"] == "Cancelled"

    enq_resch = client.patch(f"/api/user/enquiries/{u_enq_id}", headers={"X-User-Token": u_token}, json={
        "action": "reschedule",
        "travel_dates": "2027-02-22",
        "num_travelers": 3
    })
    assert enq_resch.status_code == 200 and enq_resch.json()["enquiry"]["travel_dates"] == "2027-02-22"
    enq_cancel = client.patch(f"/api/user/enquiries/{u_enq_id}", headers={"X-User-Token": u_token}, json={"action": "cancel"})
    assert enq_cancel.status_code == 200 and enq_cancel.json()["enquiry"]["status"] == "Cancelled"

    # Supabase readiness public config check (must expose no secrets)
    cfg = client.get("/api/config")
    assert cfg.status_code == 200
    cfg_json = cfg.json()
    assert "database_provider" in cfg_json and "auth_provider" in cfg_json
    assert "service_role" not in str(cfg_json).lower()

    u_del = client.delete("/api/user/profile", headers={"X-User-Token": u_token})
    assert u_del.status_code == 200
    assert u_del.json()["status"] == "deleted"
    print(f"✓ [11/12] My Account, Wallet, Devices, Room/Transport, Supabase Config & Delete Passed")

    # 12. Test Unified Partner Hub: Hotels/Rooms, Transports & Routed Bookings
    p_types_res = client.put("/api/agent/profile", headers={"X-Agent-Token": token}, json={
        "partner_types": ["guide", "stay", "transport"]
    })
    assert p_types_res.status_code == 200
    assert set(p_types_res.json()["agent"]["partner_types"]) == {"guide", "stay", "transport"}

    stay_add = client.post("/api/partner/stays", headers={"X-Agent-Token": token}, json={
        "dest_id": "ooty_coonoor",
        "name": "Mist Crest Partner Homestay",
        "room_type": "Valley Balcony Room",
        "category": "hill",
        "price": 3100,
        "amenities": ["Breakfast", "Wi-Fi", "Bonfire"],
        "free_cancel": True,
        "is_active": True
    })
    assert stay_add.status_code == 200
    p_stay_id = stay_add.json()["stay"]["id"]
    pub_stays = client.get("/api/stays")
    assert pub_stays.status_code == 200 and any(s["id"] == p_stay_id for s in pub_stays.json())

    trn_add = client.post("/api/partner/transports", headers={"X-Agent-Token": token}, json={
        "type": "cab",
        "title": "Partner Innova AC (Ooty & Mysore)",
        "capacity": "6 Seats • 4 Bags",
        "base_price": 3500,
        "unit_label": "per day",
        "rate_note": "Includes 200 km/day",
        "tags": ["AC", "Hill Permit"],
        "is_active": True
    })
    assert trn_add.status_code == 200
    p_trn_id = trn_add.json()["transport"]["id"]
    pub_trns = client.get("/api/transports")
    assert pub_trns.status_code == 200 and any(t["id"] == p_trn_id for t in pub_trns.json())

    # Traveler books the partner's room -> appears in partner's bookings dashboard
    p_bk = client.post("/api/booking", json={
        "booking_type": "room",
        "item_id": p_stay_id,
        "item_title": "Mist Crest Partner Homestay — Valley Balcony Room",
        "destination_name": "Ooty & Coonoor, Tamil Nadu",
        "check_in": "2027-04-01",
        "check_out": "2027-04-03",
        "quantity": 1,
        "guests": 2,
        "total_estimate": 6200,
        "customer_name": "Arjun Kumar",
        "customer_phone": "+919800112233",
        "partner_id": new_agent_id
    })
    assert p_bk.status_code == 200
    p_bk_id = p_bk.json()["booking_id"]
    p_bk_list = client.get("/api/partner/bookings", headers={"X-Agent-Token": token})
    assert p_bk_list.status_code == 200 and any(b["id"] == p_bk_id for b in p_bk_list.json())
    p_bk_upd = client.patch(f"/api/partner/bookings/{p_bk_id}", headers={"X-Agent-Token": token}, json={"status": "Confirmed"})
    assert p_bk_upd.status_code == 200 and p_bk_upd.json()["booking"]["status"] == "Confirmed"
    print(f"✓ [12/13] Unified Partner Hub Passed: stays ({p_stay_id}), transports ({p_trn_id}), routed booking ({p_bk_id} -> Confirmed)")

    # 13. Test Real Reviews, 41 Unique Guides, Room Number & QR Verification Endpoint
    all_guides = client.get("/api/agents").json()
    assert len(all_guides) >= 41, f"Expected >=41 unique guides, got {len(all_guides)}"
    assert any(g["id"] == "agent_kutch1" for g in all_guides)

    rev_post = client.post("/api/reviews/manali", json={
        "author_name": "Meera S.",
        "rating": 5,
        "comment": "Wonderful snow trip and helpful guide!"
    })
    assert rev_post.status_code == 200
    rev_id = rev_post.json()["review"]["id"]
    rev_get = client.get("/api/reviews/manali")
    assert rev_get.status_code == 200 and any(r["author_name"] == "Meera S." for r in rev_get.json()["reviews"])

    # Assign room number & provider phone from Partner Hub and verify QR lookup
    p_bk_room = client.patch(f"/api/partner/bookings/{p_bk_id}", headers={"X-Agent-Token": token}, json={
        "status": "Confirmed",
        "room_number": "204",
        "provider_phone": "+919876500111"
    })
    assert p_bk_room.status_code == 200 and p_bk_room.json()["booking"]["room_number"] == "204"
    qr = client.get(f"/api/verify/{p_bk_id}")
    assert qr.status_code == 200 and qr.json()["valid"] is True and qr.json()["room_number"] == "204"
    assert "Arjun" not in qr.json()["masked_traveler"]  # Masked for privacy
    print(f"✓ [13/15] Reviews, 41 Guides, Room #204 & Public QR Verify Passed ({qr.json()['receipt_id']})")

    # 14. Test AI Chat Assistant, Owner Admin Dashboard & UPI Payment Confirmation
    chat_res = client.post("/api/chat", json={"message": "Best 3-day Tamil Nadu trip under 18000?"})
    assert chat_res.status_code == 200 and len(chat_res.json()["reply"]) > 10

    adm_page = client.get("/admin")
    assert adm_page.status_code == 200 and "Owner Admin" in adm_page.text
    adm_login = client.post("/api/admin/login", json={"passcode": os.environ.get("ADMIN_PASSCODE", "admin123")})
    assert adm_login.status_code == 200
    adm_tok = adm_login.json()["token"]
    ov = client.get("/api/admin/overview", headers={"X-Admin-Token": adm_tok})
    assert ov.status_code == 200 and ov.json()["kpis"]["partners_count"] >= 41
    ap = client.patch(f"/api/admin/partners/{new_agent_id}", headers={"X-Admin-Token": adm_tok}, json={"is_approved": False})
    assert ap.status_code == 200 and ap.json()["partner"]["is_approved"] == 0
    dr = client.delete(f"/api/admin/reviews/{rev_id}", headers={"X-Admin-Token": adm_tok})
    assert dr.status_code == 200

    # Traveler payment confirmation test (re-create quick traveler & booking)
    p_u = client.post("/api/user/register", json={"name": "Pay Tester", "email": f"pay_{_uuid.uuid4().hex[:6]}@example.com", "phone": "+919800001122", "password": "pay123"})
    p_tok = p_u.json()["token"]
    pb = client.post("/api/booking", headers={"X-User-Token": p_tok}, json={
        "booking_type": "room", "item_id": p_stay_id, "item_title": "Test Stay",
        "destination_name": "Ooty", "total_estimate": 3500, "customer_name": "Pay Tester", "customer_phone": "+919800001122"
    })
    pay_res = client.post("/api/user/payments/confirm", headers={"X-User-Token": p_tok}, json={
        "booking_kind": "service", "booking_id": pb.json()["booking_id"], "payment_method": "UPI", "payment_ref": "UPI-TEST-99", "amount": 3500
    })
    assert pay_res.status_code == 200 and pay_res.json()["booking"]["payment_status"] == "Paid"
    client.delete("/api/user/profile", headers={"X-User-Token": p_tok})
    print("✓ [14/15] AI Chat, Owner Admin Dashboard & UPI Payment Confirmation Passed")

    # 15. Test Agent Self-Delete Account (cascades stays & transports)
    del_res = client.delete("/api/agent/profile", headers={"X-Agent-Token": token})
    assert del_res.status_code == 200
    assert del_res.json()["deleted_agent_id"] == new_agent_id
    assert not any(s["id"] == p_stay_id for s in client.get("/api/stays").json())
    assert not any(t["id"] == p_trn_id for t in client.get("/api/transports").json())
    print(f"✓ [15/15] Partner Account Deletion Passed: {new_agent_id}, stays, transports & enquiries removed")

    print("\n" + "=" * 60)
    print("🎉 ALL 15 SYSTEM TESTS PASSED CLEANLY! TRAVEL HUB v11.0 SUPER SUITE READY!")
    print("=" * 60)

if __name__ == "__main__":
    try:
        run_tests()
    finally:
        try:
            if os.path.exists(_tmp_db_path):
                os.remove(_tmp_db_path)
        except OSError:
            pass
