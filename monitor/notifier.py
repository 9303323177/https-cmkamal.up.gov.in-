"""Instant multi-channel notification engine (Web Push, Email, Telegram)."""

from __future__ import annotations

from email.message import EmailMessage
import json
import os
import smtplib
import time
from typing import Any

import requests

from monitor.models import (
    PORTAL_BASE_URL,
    MonitoringCheckRecord,
    NotificationRecord,
    ist_now_formatted,
    utc_now_iso,
)

try:
    from pywebpush import WebPushException, webpush  # type: ignore
except ImportError:
    WebPushException = Exception  # type: ignore
    webpush = None  # type: ignore


def detect_notification_events(
    previous: dict[str, Any] | None,
    current: MonitoringCheckRecord,
    events_config: dict[str, bool],
) -> list[dict[str, str]]:
    """Determine which state-transition alerts should fire for this check."""
    alerts: list[dict[str, str]] = []

    if previous is None:
        # First baseline check: immediately fire priority alert if application form is already open!
        if current.application_form_accessible and events_config.get("application_form_accessible", True):
            alerts.append(
                {
                    "event_type": "application_form_accessible",
                    "priority": "priority",
                    "title": "PRIORITY: CM KAMAL Application Form is LIVE!",
                    "message": (
                        f"Application form detected as accessible at {current.checked_at_ist}. "
                        f"Open {PORTAL_BASE_URL} manually to complete your application."
                    ),
                }
            )
        elif current.portal_accessible and events_config.get("website_accessible", True):
            alerts.append(
                {
                    "event_type": "website_accessible",
                    "priority": "high",
                    "title": "CM KAMAL Portal is Accessible",
                    "message": f"Official portal responded cleanly ({current.status_headline}) at {current.checked_at_ist}.",
                }
            )
        return alerts

    prev_accessible = bool(previous.get("portal_accessible", False))
    prev_reg = bool(previous.get("registration_open", False))
    prev_form = bool(previous.get("application_form_accessible", False))
    prev_status_page = bool(previous.get("status_page_available", False))

    # 3. Application form becomes accessible (highest priority)
    if not prev_form and current.application_form_accessible and events_config.get("application_form_accessible", True):
        alerts.append(
            {
                "event_type": "application_form_accessible",
                "priority": "priority",
                "title": "PRIORITY ALERT: CM KAMAL Application Form Open!",
                "message": (
                    f"The CM KAMAL application form is now accessible ({current.homepage_response_time_ms or 0:.0f} ms). "
                    f"Tap to open the official portal and fill in your details manually."
                ),
            }
        )

    # 1. Website becomes accessible
    if not prev_accessible and current.portal_accessible and events_config.get("website_accessible", True):
        alerts.append(
            {
                "event_type": "website_accessible",
                "priority": "high",
                "title": "CM KAMAL Website is Back Online!",
                "message": (
                    f"Portal became accessible ({current.status_headline}) at {current.checked_at_ist}."
                ),
            }
        )

    # 2. Application registration opens
    if not prev_reg and current.registration_open and events_config.get("registration_opened", True):
        alerts.append(
            {
                "event_type": "registration_opened",
                "priority": "high",
                "title": "CM KAMAL Registration Option Detected!",
                "message": f"Applicant registration is now visible on {PORTAL_BASE_URL} ({current.checked_at_ist}).",
            }
        )

    # 5. Application status page becomes available
    if not prev_status_page and current.status_page_available and events_config.get("status_page_available", True):
        alerts.append(
            {
                "event_type": "status_page_available",
                "priority": "normal",
                "title": "CM KAMAL Status Page Available",
                "message": f"The application status tracking page is now reachable ({current.checked_at_ist}).",
            }
        )

    # 4. Website crashes again
    if prev_accessible and not current.portal_accessible and events_config.get("website_crashed", True):
        alerts.append(
            {
                "event_type": "website_crashed",
                "priority": "high",
                "title": "Alert: CM KAMAL Portal Crashed / Inaccessible",
                "message": f"Portal became unreachable ({current.status_headline}) at {current.checked_at_ist}.",
            }
        )

    return alerts


def send_telegram_alert(
    bot_token: str,
    chat_id: str,
    title: str,
    message: str,
    priority: str = "normal",
    portal_url: str = PORTAL_BASE_URL,
) -> tuple[bool, str | None]:
    """Send an instant Telegram alert with a direct official portal link button."""
    if not bot_token or not chat_id:
        return False, "Missing Telegram bot token or chat ID"

    badge = "🚨 PRIORITY" if priority == "priority" else ("⚡ ALERT" if priority == "high" else "ℹ️ INFO")
    text = f"*{badge}: {title}*\n\n{message}\n\n🔗 Official Portal: {portal_url}"
    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    payload = {
        "chat_id": chat_id,
        "text": text,
        "parse_mode": "Markdown",
        "reply_markup": {
            "inline_keyboard": [
                [{"text": "Open Official Portal", "url": portal_url}]
            ]
        },
    }
    try:
        resp = requests.post(url, json=payload, timeout=10)
        if resp.status_code == 200 and resp.json().get("ok"):
            return True, None
        return False, f"Telegram API HTTP {resp.status_code}: {resp.text[:200]}"
    except requests.RequestException as exc:
        return False, f"Telegram request error: {exc}"


def send_email_alert(
    recipient_email: str,
    title: str,
    message: str,
    status: str,
    priority: str = "normal",
    portal_url: str = PORTAL_BASE_URL,
) -> tuple[bool, str | None]:
    """Send an instant SMTP email alert (compatible with Gmail App Password or free SMTP)."""
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", "465"))
    smtp_user = os.getenv("SMTP_USER", "")
    smtp_password = os.getenv("SMTP_PASSWORD", "")
    sender_email = os.getenv("SMTP_FROM", smtp_user)

    if not recipient_email or not smtp_user or not smtp_password:
        return False, "Missing SMTP credentials or recipient email"

    msg = EmailMessage()
    prefix = "[PRIORITY] " if priority == "priority" else ""
    msg["Subject"] = f"{prefix}CM KAMAL Monitor: {title}"
    msg["From"] = sender_email
    msg["To"] = recipient_email

    plain_body = (
        f"CM KAMAL AI PORTAL MONITOR\n"
        f"Status: {status}\n"
        f"Alert: {title}\n\n"
        f"{message}\n\n"
        f"Official Portal: {portal_url}\n"
        f"Note: Never share Aadhaar numbers or OTPs outside the official government portal."
    )
    html_body = f"""
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
      <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;color:#4f46e5;text-transform:uppercase;">CM KAMAL AI Portal Monitor</div>
      <h2 style="margin:8px 0 12px;color:#0f172a;">{title}</h2>
      <p style="display:inline-block;padding:4px 10px;border-radius:999px;font-weight:700;font-size:12px;background:#f1f5f9;color:#0f172a;">Status: {status}</p>
      <p style="color:#334155;line-height:1.6;">{message}</p>
      <p style="margin:20px 0;">
        <a href="{portal_url}" style="background:#16a34a;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;">Open Official Portal</a>
      </p>
      <p style="font-size:12px;color:#64748b;">Manual Security Reminder: Enter Aadhaar, OTP, and CAPTCHA only on cmkamal.up.gov.in.</p>
    </div>
    """
    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")

    try:
        if smtp_port == 465:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15) as server:
                server.login(smtp_user, smtp_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
                server.starttls()
                server.login(smtp_user, smtp_password)
                server.send_message(msg)
        return True, None
    except Exception as exc:
        return False, f"SMTP error: {exc}"


def send_web_push_alerts(
    subscriptions: list[dict[str, Any]],
    title: str,
    message: str,
    priority: str = "normal",
    portal_url: str = PORTAL_BASE_URL,
) -> tuple[int, list[str], list[str]]:
    """
    Send VAPID-signed Web Push notifications to registered browsers/Android PWAs.
    Returns (sent_count, expired_endpoints, errors).
    """
    if webpush is None:
        return 0, [], ["pywebpush is not installed"]

    vapid_private_key = os.getenv("VAPID_PRIVATE_KEY", "").strip()
    vapid_subject = os.getenv("VAPID_SUBJECT", "mailto:admin@cmkamal-monitor.local").strip()
    if not vapid_private_key:
        return 0, [], ["VAPID_PRIVATE_KEY is not configured"]
    if not subscriptions:
        return 0, [], ["No browser push subscriptions registered"]

    payload = json.dumps(
        {
            "title": title,
            "body": message,
            "priority": priority,
            "url": portal_url,
            "tag": f"cmkamal-{priority}",
            "requireInteraction": priority == "priority",
        }
    )

    sent_count = 0
    expired_endpoints: list[str] = []
    errors: list[str] = []

    for sub in subscriptions:
        endpoint = sub.get("endpoint", "")
        if not endpoint:
            continue
        try:
            webpush(
                subscription_info=sub,
                data=payload,
                vapid_private_key=vapid_private_key,
                vapid_claims={"sub": vapid_subject},
                ttl=300 if priority == "priority" else 1800,
            )
            sent_count += 1
        except WebPushException as exc:  # type: ignore
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code in (404, 410):
                expired_endpoints.append(endpoint)
            else:
                errors.append(f"WebPush error ({status_code}): {exc}")
        except Exception as exc:
            errors.append(f"WebPush unexpected error: {exc}")

    return sent_count, expired_endpoints, errors


def dispatch_notifications(
    alerts: list[dict[str, str]],
    status: str,
    config: dict[str, Any],
    push_subscriptions: list[dict[str, Any]] | None = None,
) -> tuple[list[NotificationRecord], list[str]]:
    """Dispatch each detected alert across configured notification channels."""
    notif_cfg = config.get("notifications", {})
    portal_url = config.get("portal_url", PORTAL_BASE_URL)
    records: list[NotificationRecord] = []
    all_expired_endpoints: list[str] = []

    telegram_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    telegram_chat_id = (
        os.getenv("TELEGRAM_CHAT_ID", "").strip()
        or str(notif_cfg.get("telegram_chat_id", "")).strip()
    )
    recipient_email = (
        os.getenv("ALERT_EMAIL_TO", "").strip()
        or str(notif_cfg.get("email_address", "")).strip()
    )
    smtp_configured = bool(os.getenv("SMTP_USER", "").strip() and os.getenv("SMTP_PASSWORD", "").strip())
    email_should_send = bool((notif_cfg.get("email_enabled", False) or smtp_configured) and recipient_email)
    telegram_should_send = bool((notif_cfg.get("telegram_enabled", False) or (telegram_token and os.getenv("TELEGRAM_CHAT_ID", "").strip())) and telegram_token and telegram_chat_id)

    for idx, alert in enumerate(alerts):
        attempted: list[str] = []
        succeeded: list[str] = []
        errors: dict[str, str] = {}

        if notif_cfg.get("browser_push_enabled", True):
            attempted.append("browser_push")
            sent, expired, push_errs = send_web_push_alerts(
                subscriptions=push_subscriptions or [],
                title=alert["title"],
                message=alert["message"],
                priority=alert["priority"],
                portal_url=portal_url,
            )
            all_expired_endpoints.extend(expired)
            if sent > 0:
                succeeded.append("browser_push")
            elif push_errs:
                errors["browser_push"] = "; ".join(push_errs)

        if email_should_send:
            attempted.append("email")
            ok, err = send_email_alert(
                recipient_email=recipient_email,
                title=alert["title"],
                message=alert["message"],
                status=status,
                priority=alert["priority"],
                portal_url=portal_url,
            )
            if ok:
                succeeded.append("email")
            elif err:
                errors["email"] = err

        if telegram_should_send:
            attempted.append("telegram")
            ok, err = send_telegram_alert(
                bot_token=telegram_token,
                chat_id=telegram_chat_id,
                title=alert["title"],
                message=alert["message"],
                priority=alert["priority"],
                portal_url=portal_url,
            )
            if ok:
                succeeded.append("telegram")
            elif err:
                errors["telegram"] = err

        records.append(
            NotificationRecord(
                id=f"ntf_{int(time.time() * 1000)}_{idx}",
                created_at=utc_now_iso(),
                created_at_ist=ist_now_formatted(),
                event_type=alert["event_type"],
                priority=alert["priority"],
                title=alert["title"],
                message=alert["message"],
                status=status,  # type: ignore[arg-type]
                channels_attempted=attempted,
                channels_succeeded=succeeded,
                errors=errors,
            )
        )

    return records, all_expired_endpoints
