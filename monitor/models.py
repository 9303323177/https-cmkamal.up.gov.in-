"""Data models and default configuration for CM KAMAL AI Portal Monitor."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone, timedelta
from typing import Any, Literal

IST = timezone(timedelta(hours=5, minutes=30))

StatusLevel = Literal["RED", "ORANGE", "YELLOW", "GREEN"]

PORTAL_BASE_URL = "https://cmkamal.up.gov.in/"
ALLOWED_HOST = "cmkamal.up.gov.in"

TRACKED_HTTP_CODES = (200, 301, 302, 403, 404, 429, 500, 502, 503, 504)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def ist_now_formatted() -> str:
    return datetime.now(IST).strftime("%d %b %Y, %I:%M:%S %p IST")


@dataclass
class PageCheckResult:
    page_type: str  # homepage | registration | application_form | application_status
    label: str
    url: str | None
    discovered_from_nav: bool
    loaded: bool
    status_code: int | None
    response_time_ms: float | None
    error_type: str | None  # cloudfront_block | timeout | dns_failure | server_overload | http_error | ssl_error | not_discovered | none
    cloudfront_error: bool = False
    server_overload: bool = False
    timeout_error: bool = False
    dns_error: bool = False
    registration_visible: bool = False
    apply_button_available: bool = False
    form_accessible: bool = False
    blocked_by_error: bool = False
    redirect_location: str | None = None
    page_title: str | None = None
    error_detail: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class MonitoringCheckRecord:
    id: str
    checked_at: str
    checked_at_ist: str
    overall_status: StatusLevel
    status_headline: str
    status_explanation: str
    portal_accessible: bool
    registration_open: bool
    application_form_accessible: bool
    status_page_available: bool
    apply_button_available: bool
    homepage_response_time_ms: float | None
    primary_http_code: int | None
    error_category: str | None
    cloudfront_detected: bool
    server_overload_detected: bool
    pages: dict[str, PageCheckResult] = field(default_factory=dict)
    discovered_links_count: int = 0
    is_mock: bool = False
    source: str = "github-actions"

    def to_dict(self) -> dict[str, Any]:
        payload = asdict(self)
        payload["pages"] = {k: v.to_dict() for k, v in self.pages.items()}
        return payload


@dataclass
class NotificationRecord:
    id: str
    created_at: str
    created_at_ist: str
    event_type: str  # website_accessible | registration_opened | application_form_accessible | website_crashed | status_page_available | test_alert
    priority: str  # priority | high | normal
    title: str
    message: str
    status: StatusLevel
    channels_attempted: list[str] = field(default_factory=list)
    channels_succeeded: list[str] = field(default_factory=list)
    errors: dict[str, str] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


DEFAULT_CONFIG: dict[str, Any] = {
    "portal_url": PORTAL_BASE_URL,
    "monitoring_enabled": True,
    "check_interval_minutes": 10,
    "slow_threshold_ms": 4000,
    "request_timeout_seconds": 15,
    "history_retention_days": 30,
    "notifications": {
        "browser_push_enabled": True,
        "email_enabled": False,
        "telegram_enabled": False,
        "email_address": "",
        "telegram_chat_id": "",
        "events": {
            "website_accessible": True,
            "registration_opened": True,
            "application_form_accessible": True,
            "website_crashed": True,
            "status_page_available": True,
        },
    },
    "updated_at": utc_now_iso(),
}
