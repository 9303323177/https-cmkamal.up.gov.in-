"""CLI runner for scheduled GitHub Actions checks and manual CLI executions."""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import sys
import time
from typing import Any

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

from monitor.models import PORTAL_BASE_URL, MonitoringCheckRecord, PageCheckResult, ist_now_formatted, utc_now_iso
from monitor.navigator import run_portal_inspection
from monitor.notifier import detect_notification_events, dispatch_notifications
from monitor.storage import MonitoringStorage


def build_mock_record(scenario: str) -> MonitoringCheckRecord:
    """Create deterministic mock check records for local testing and verification."""
    now_iso = utc_now_iso()
    now_ist = ist_now_formatted()
    cid = f"chk_mock_{int(time.time() * 1000)}"

    if scenario == "green":
        pages = {
            "homepage": PageCheckResult(
                page_type="homepage",
                label="Official Homepage",
                url=PORTAL_BASE_URL,
                discovered_from_nav=False,
                loaded=True,
                status_code=200,
                response_time_ms=420.5,
                error_type=None,
                registration_visible=True,
                apply_button_available=True,
                form_accessible=False,
                page_title="CM KAMAL Portal — Government of Uttar Pradesh",
            ),
            "registration": PageCheckResult(
                page_type="registration",
                label="Applicant Registration Page",
                url=f"{PORTAL_BASE_URL}registration",
                discovered_from_nav=True,
                loaded=True,
                status_code=200,
                response_time_ms=510.2,
                error_type=None,
                registration_visible=True,
                apply_button_available=True,
                form_accessible=True,
            ),
            "application_form": PageCheckResult(
                page_type="application_form",
                label="Application Form Page",
                url=f"{PORTAL_BASE_URL}apply",
                discovered_from_nav=True,
                loaded=True,
                status_code=200,
                response_time_ms=615.0,
                error_type=None,
                registration_visible=True,
                apply_button_available=True,
                form_accessible=True,
            ),
            "application_status": PageCheckResult(
                page_type="application_status",
                label="Application Status Page",
                url=f"{PORTAL_BASE_URL}status",
                discovered_from_nav=True,
                loaded=True,
                status_code=200,
                response_time_ms=390.8,
                error_type=None,
            ),
        }
        return MonitoringCheckRecord(
            id=cid,
            checked_at=now_iso,
            checked_at_ist=now_ist,
            overall_status="GREEN",
            status_headline="Application Form Accessible — Ready for Manual Use",
            status_explanation="All checked public services (Homepage, Registration, Application Form, Status Tracker) loaded cleanly in 420 ms with no CloudFront or server errors.",
            portal_accessible=True,
            registration_open=True,
            application_form_accessible=True,
            status_page_available=True,
            apply_button_available=True,
            homepage_response_time_ms=420.5,
            primary_http_code=200,
            error_category=None,
            cloudfront_detected=False,
            server_overload_detected=False,
            pages=pages,
            discovered_links_count=12,
            is_mock=True,
            source="mock-test",
        )

    if scenario == "yellow":
        pages = {
            "homepage": PageCheckResult(
                page_type="homepage",
                label="Official Homepage",
                url=PORTAL_BASE_URL,
                discovered_from_nav=False,
                loaded=True,
                status_code=200,
                response_time_ms=540.0,
                error_type=None,
                registration_visible=False,
                apply_button_available=False,
                form_accessible=False,
            ),
            "registration": PageCheckResult(
                page_type="registration",
                label="Applicant Registration Page",
                url=None,
                discovered_from_nav=False,
                loaded=False,
                status_code=None,
                response_time_ms=None,
                error_type="not_discovered",
                error_detail="Not linked in official homepage navigation yet.",
            ),
            "application_form": PageCheckResult(
                page_type="application_form",
                label="Application Form Page",
                url=None,
                discovered_from_nav=False,
                loaded=False,
                status_code=None,
                response_time_ms=None,
                error_type="not_discovered",
                error_detail="Not linked in official homepage navigation yet.",
            ),
            "application_status": PageCheckResult(
                page_type="application_status",
                label="Application Status Page",
                url=None,
                discovered_from_nav=False,
                loaded=False,
                status_code=None,
                response_time_ms=None,
                error_type="not_discovered",
                error_detail="Not linked in official homepage navigation yet.",
            ),
        }
        return MonitoringCheckRecord(
            id=cid,
            checked_at=now_iso,
            checked_at_ist=now_ist,
            overall_status="YELLOW",
            status_headline="Homepage Online — Application Unavailable",
            status_explanation="Official homepage loaded in 540 ms (HTTP 200); no active registration or application form link was detected in public navigation.",
            portal_accessible=True,
            registration_open=False,
            application_form_accessible=False,
            status_page_available=False,
            apply_button_available=False,
            homepage_response_time_ms=540.0,
            primary_http_code=200,
            error_category=None,
            cloudfront_detected=False,
            server_overload_detected=False,
            pages=pages,
            discovered_links_count=4,
            is_mock=True,
            source="mock-test",
        )

    if scenario == "orange":
        pages = {
            "homepage": PageCheckResult(
                page_type="homepage",
                label="Official Homepage",
                url=PORTAL_BASE_URL,
                discovered_from_nav=False,
                loaded=True,
                status_code=200,
                response_time_ms=5320.4,
                error_type=None,
                registration_visible=True,
                apply_button_available=False,
                form_accessible=False,
            ),
            "registration": PageCheckResult(
                page_type="registration",
                label="Applicant Registration Page",
                url=f"{PORTAL_BASE_URL}registration",
                discovered_from_nav=True,
                loaded=False,
                status_code=503,
                response_time_ms=6100.0,
                error_type="server_overload",
                server_overload=True,
                blocked_by_error=True,
                error_detail="Server returned HTTP 503 indicating overload or gateway failure",
            ),
            "application_form": PageCheckResult(
                page_type="application_form",
                label="Application Form Page",
                url=None,
                discovered_from_nav=False,
                loaded=False,
                status_code=None,
                response_time_ms=None,
                error_type="not_discovered",
                error_detail="Not linked in official homepage navigation yet.",
            ),
            "application_status": PageCheckResult(
                page_type="application_status",
                label="Application Status Page",
                url=None,
                discovered_from_nav=False,
                loaded=False,
                status_code=None,
                response_time_ms=None,
                error_type="not_discovered",
                error_detail="Not linked in official homepage navigation yet.",
            ),
        }
        return MonitoringCheckRecord(
            id=cid,
            checked_at=now_iso,
            checked_at_ist=now_ist,
            overall_status="ORANGE",
            status_headline="Website Degraded / Slow or Partial Errors",
            status_explanation="Portal is partially reachable, but homepage responded slowly in 5320 ms; sub-pages returned errors: Applicant Registration Page (503).",
            portal_accessible=True,
            registration_open=False,
            application_form_accessible=False,
            status_page_available=False,
            apply_button_available=False,
            homepage_response_time_ms=5320.4,
            primary_http_code=200,
            error_category="server_overload",
            cloudfront_detected=False,
            server_overload_detected=True,
            pages=pages,
            discovered_links_count=6,
            is_mock=True,
            source="mock-test",
        )

    # Default RED (403 CloudFront block or timeout)
    is_timeout = scenario == "red_timeout"
    pages = {
        "homepage": PageCheckResult(
            page_type="homepage",
            label="Official Homepage",
            url=PORTAL_BASE_URL,
            discovered_from_nav=False,
            loaded=False,
            status_code=None if is_timeout else 403,
            response_time_ms=15000.0 if is_timeout else 245.3,
            error_type="timeout" if is_timeout else "cloudfront_block",
            cloudfront_error=not is_timeout,
            timeout_error=is_timeout,
            blocked_by_error=True,
            error_detail="Request timed out after 15s" if is_timeout else "CloudFront X-Cache returned error (403)",
        ),
        "registration": PageCheckResult(
            page_type="registration",
            label="Applicant Registration Page",
            url=None,
            discovered_from_nav=False,
            loaded=False,
            status_code=None,
            response_time_ms=None,
            error_type="not_discovered",
            error_detail="Skipped because homepage could not load.",
        ),
        "application_form": PageCheckResult(
            page_type="application_form",
            label="Application Form Page",
            url=None,
            discovered_from_nav=False,
            loaded=False,
            status_code=None,
            response_time_ms=None,
            error_type="not_discovered",
            error_detail="Skipped because homepage could not load.",
        ),
        "application_status": PageCheckResult(
            page_type="application_status",
            label="Application Status Page",
            url=None,
            discovered_from_nav=False,
            loaded=False,
            status_code=None,
            response_time_ms=None,
            error_type="not_discovered",
            error_detail="Skipped because homepage could not load.",
        ),
    }
    return MonitoringCheckRecord(
        id=cid,
        checked_at=now_iso,
        checked_at_ist=now_ist,
        overall_status="RED",
        status_headline="Portal Inaccessible (Connection Timeout)" if is_timeout else "Blocked by CloudFront (403)",
        status_explanation=(
            "Connection to cmkamal.up.gov.in timed out. Servers are unresponsive due to heavy load."
            if is_timeout
            else "Amazon CloudFront/WAF blocked or failed to reach the origin server (HTTP 403)."
        ),
        portal_accessible=False,
        registration_open=False,
        application_form_accessible=False,
        status_page_available=False,
        apply_button_available=False,
        homepage_response_time_ms=15000.0 if is_timeout else 245.3,
        primary_http_code=None if is_timeout else 403,
        error_category="timeout" if is_timeout else "cloudfront_block",
        cloudfront_detected=not is_timeout,
        server_overload_detected=False,
        pages=pages,
        discovered_links_count=0,
        is_mock=True,
        source="mock-test",
    )


def execute_monitoring_cycle(
    storage: MonitoringStorage | None = None,
    force: bool = False,
    dry_run: bool = False,
    mock_scenario: str | None = None,
    source: str = "github-actions",
) -> dict[str, Any]:
    """Run one complete monitoring check, persist logs, and dispatch alerts."""
    store = storage or MonitoringStorage()
    config = store.load_config()

    if not force and not config.get("monitoring_enabled", True):
        return {"skipped": True, "reason": "Monitoring is paused in Admin Settings"}

    previous = store.load_latest()
    interval_minutes = max(10, int(config.get("check_interval_minutes", 10)))

    # Enforce polite rate-limit cadence on scheduled runs
    if not force and previous and previous.get("checked_at"):
        try:
            prev_dt = datetime.fromisoformat(previous["checked_at"])
            if prev_dt.tzinfo is None:
                prev_dt = prev_dt.replace(tzinfo=timezone.utc)
            elapsed_min = (datetime.now(timezone.utc) - prev_dt).total_seconds() / 60.0
            if elapsed_min < (interval_minutes - 1.0):
                return {
                    "skipped": True,
                    "reason": f"Rate-limit guard: only {elapsed_min:.1f}m elapsed (interval {interval_minutes}m)",
                }
        except Exception:
            pass

    if mock_scenario:
        check_record = build_mock_record(mock_scenario)
    else:
        check_record = run_portal_inspection(
            portal_url=config.get("portal_url", PORTAL_BASE_URL),
            timeout_seconds=int(config.get("request_timeout_seconds", 15)),
            slow_threshold_ms=int(config.get("slow_threshold_ms", 4000)),
            source=source,
        )

    notif_events_cfg = config.get("notifications", {}).get("events", {})
    alerts = detect_notification_events(previous, check_record, notif_events_cfg)

    if dry_run:
        return {
            "skipped": False,
            "dry_run": True,
            "check": check_record.to_dict(),
            "pending_alerts": alerts,
        }

    push_subs = store.load_push_subscriptions()
    notif_records, expired_endpoints = dispatch_notifications(
        alerts=alerts,
        status=check_record.overall_status,
        config=config,
        push_subscriptions=push_subs,
    )
    if expired_endpoints:
        store.remove_push_subscriptions(expired_endpoints)

    latest_bundle = store.record_check(check_record, notif_records, config)
    return {
        "skipped": False,
        "latest": latest_bundle,
        "notifications_sent": [n.to_dict() for n in notif_records],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="CM KAMAL AI Portal Monitor CLI")
    parser.add_argument("--force", action="store_true", help="Ignore pause flag and interval guard")
    parser.add_argument("--dry-run", action="store_true", help="Inspect portal without saving or notifying")
    parser.add_argument(
        "--mock-scenario",
        choices=["green", "yellow", "orange", "red_403", "red_timeout"],
        default=None,
        help="Run using a deterministic mock scenario instead of live HTTP",
    )
    parser.add_argument("--source", default="github-actions", help="Check source label")
    args = parser.parse_args(argv)

    result = execute_monitoring_cycle(
        force=args.force,
        dry_run=args.dry_run,
        mock_scenario=args.mock_scenario,
        source=args.source,
    )
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
