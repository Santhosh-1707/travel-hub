from typing import List, Optional
from pydantic import BaseModel, Field

class DestinationFilter(BaseModel):
    category: Optional[str] = "all"  # mountains, beaches, heritage, spiritual, northeast, wildlife
    budget: Optional[str] = None     # budget, moderate, luxury
    season: Optional[str] = None     # winter, summer, monsoon, autumn
    duration_days: Optional[int] = None
    travelers_type: Optional[str] = None # solo, couple, family, friends

class AIRecommendationRequest(BaseModel):
    prompt: Optional[str] = None
    vibe: Optional[str] = "any"       # adventure, relaxation, cultural, spiritual, romantic, nature
    budget: Optional[str] = "moderate" # budget, moderate, luxury
    duration_days: int = 4
    companions: str = "couple"        # solo, couple, family, friends
    month_or_season: Optional[str] = "current"
    preferred_region: Optional[str] = "all" # north, south, east, west, northeast, central

class TouristAgent(BaseModel):
    id: str
    name: str
    agency_name: str
    destination_id: str
    destination_name: str
    state: str
    phone: str
    whatsapp: str
    rating: float
    review_count: int
    badge: str # "Govt. Approved", "Top Rated 2026", "Verified Local Expert", "Trek Specialist"
    languages: List[str]
    specialties: List[str]
    price_starts_from: int # in INR
    price_unit: str # per day or per package
    bio: str
    experience_years: int
    partner_types: List[str] = Field(default_factory=lambda: ["guide"])

class Destination(BaseModel):
    id: str
    name: str
    state: str
    region: str # North, South, East, West, Northeast, Central
    tagline: str
    category: str # mountains, beaches, heritage, spiritual, northeast, wildlife
    best_time: str
    ideal_duration: str
    estimated_budget: str
    highlights: List[str]
    overview: str
    image_url: str
    weather_summary: str
    agents_count: int = 0

class EnquiryRequest(BaseModel):
    destination_id: str
    agent_id: str
    traveler_name: str
    traveler_phone: str
    traveler_email: Optional[str] = None
    travel_dates: Optional[str] = None
    num_travelers: int = 2
    adults_count: int = Field(default=2, ge=1, le=30)
    children_count: int = Field(default=0, ge=0, le=20)
    notes: Optional[str] = None

class AgentRegisterRequest(BaseModel):
    name: str
    agency_name: str
    destination_id: str
    phone: str
    whatsapp: Optional[str] = None
    experience_years: int = 2
    price_starts_from: int = 2000
    price_unit: str = "per day (Full Guide Service)"
    languages: List[str] = Field(default_factory=lambda: ["English", "Hindi"])
    specialties: List[str] = Field(default_factory=lambda: ["Local Guided Tours", "Custom Itineraries"])
    bio: Optional[str] = None
    partner_types: List[str] = Field(default_factory=lambda: ["guide"])
    password: str = Field(..., min_length=4)

class AgentLoginRequest(BaseModel):
    identifier: str
    password: str

class AgentProfileUpdateRequest(BaseModel):
    name: Optional[str] = None
    agency_name: Optional[str] = None
    destination_id: Optional[str] = None
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    experience_years: Optional[int] = None
    price_starts_from: Optional[int] = None
    price_unit: Optional[str] = None
    languages: Optional[List[str]] = None
    specialties: Optional[List[str]] = None
    bio: Optional[str] = None
    partner_types: Optional[List[str]] = None
    new_password: Optional[str] = Field(default=None, min_length=4)

class EnquiryUpdateRequest(BaseModel):
    status: str
    agent_notes: Optional[str] = None

class UserRegisterRequest(BaseModel):
    name: str
    email: str
    phone: str
    home_city: Optional[str] = ""
    password: str = Field(..., min_length=4)

class UserLoginRequest(BaseModel):
    identifier: str
    password: str

class UserProfileUpdateRequest(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    home_city: Optional[str] = None
    new_password: Optional[str] = Field(default=None, min_length=4)

class WalletTxnRequest(BaseModel):
    txn_type: str  # "credit" or "debit"
    amount: int = Field(..., gt=0, le=100000)
    description: Optional[str] = ""

class ServiceBookingRequest(BaseModel):
    booking_type: str  # "room" or "transport"
    item_id: str
    item_title: str
    provider_name: Optional[str] = "Travel Hub Verified Partner"
    destination_name: str
    from_location: Optional[str] = ""
    check_in: Optional[str] = ""
    check_out: Optional[str] = ""
    quantity: int = Field(default=1, ge=1, le=20)
    guests: int = Field(default=2, ge=1, le=30)
    adults_count: int = Field(default=2, ge=1, le=30)
    children_count: int = Field(default=0, ge=0, le=20)
    total_estimate: int = Field(default=0, ge=0, le=10000000)
    customer_name: str
    customer_phone: str
    notes: Optional[str] = ""
    partner_id: Optional[str] = ""
    provider_phone: Optional[str] = ""


class PartnerStayRequest(BaseModel):
    dest_id: str
    name: str
    city: Optional[str] = ""
    state: Optional[str] = ""
    category: str = "boutique"
    room_type: str
    price: int = Field(..., ge=200, le=500000)
    amenities: List[str] = Field(default_factory=list)
    image_url: Optional[str] = ""
    free_cancel: bool = True
    is_active: bool = True


class PartnerTransportRequest(BaseModel):
    type: str = "cab"  # "cab", "train", "bus"
    title: str
    provider: Optional[str] = ""
    capacity: Optional[str] = ""
    base_price: int = Field(..., ge=100, le=500000)
    unit_label: Optional[str] = ""
    rate_note: Optional[str] = ""
    tags: List[str] = Field(default_factory=list)
    is_active: bool = True


class BookingStatusUpdateRequest(BaseModel):
    status: str
    room_number: Optional[str] = None
    provider_phone: Optional[str] = None


class TravelerEnquiryModifyRequest(BaseModel):
    action: str = "reschedule"  # "reschedule" or "cancel"
    travel_dates: Optional[str] = None
    num_travelers: Optional[int] = Field(default=None, ge=1, le=30)
    adults_count: Optional[int] = Field(default=None, ge=1, le=30)
    children_count: Optional[int] = Field(default=None, ge=0, le=20)
    notes: Optional[str] = None


class TravelerServiceBookingModifyRequest(BaseModel):
    action: str = "reschedule"  # "reschedule" or "cancel"
    check_in: Optional[str] = None
    check_out: Optional[str] = None
    guests: Optional[int] = Field(default=None, ge=1, le=30)
    adults_count: Optional[int] = Field(default=None, ge=1, le=30)
    children_count: Optional[int] = Field(default=None, ge=0, le=20)
    notes: Optional[str] = None


class DestinationReviewRequest(BaseModel):
    author_name: str
    rating: int = Field(..., ge=1, le=5)
    comment: str = Field(..., min_length=3, max_length=600)


class AIChatMessage(BaseModel):
    role: str = "user"  # "user" or "assistant"
    text: str


class AIChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    history: List[AIChatMessage] = Field(default_factory=list)


class AdminLoginRequest(BaseModel):
    passcode: str


class AdminPartnerStatusRequest(BaseModel):
    is_approved: bool


class PaymentConfirmRequest(BaseModel):
    booking_kind: str  # "service" or "enquiry"
    booking_id: str
    payment_method: str = "UPI"  # "UPI", "Razorpay Test", "Card Demo"
    payment_ref: Optional[str] = ""
    amount: int = Field(default=0, ge=0, le=10000000)
