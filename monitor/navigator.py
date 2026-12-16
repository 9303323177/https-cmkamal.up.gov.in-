"""Polite, public-navigation-only portal crawler and analyzer."""

from __future__ import annotations

from html.parser import HTMLParser
import re
import socket
import time
from typing import Any
from urllib.parse import urljoin, urlparse

import requests
import urllib3.util.connection as urllib3_conn

from monitor.classifier import (
    APPLY_BUTTON_KEYWORDS,
    REGISTRATION_KEYWORDS,
    STATUS_PAGE_KEYWORDS,
    analyze_html_signals,
    classify_portal_status,
    detect_cloudfront_error,
    detect_server_overload,
)
from monitor.models import (
    ALLOWED_HOST,
    PORTAL_BASE_URL,
    MonitoringCheckRecord,
    PageCheckResult,
    ist_now_formatted,
    utc_now_iso,
)

USER_AGENT = (
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
)


class _SimpleLinkTitleParser(HTMLParser):
    """Lightweight stdlib HTML parser fallback for extracting <title> and <a> links."""

    def __init__(self) -> None:
        super().__init__()
        self.in_title = False
        self.title_parts: list[str] = []
        self.current_href: str | None = None
        self.current_text: list[str] = []
        self.links: list[tuple[str, str]] = []
        self.onclicks: list[tuple[str, str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        tag_lower = tag.lower()
        if tag_lower == "title":
            self.in_title = True
        elif tag_lower == "a":
            self.current_href = attr_map.get("href", "")
            self.current_text = []
            if "onclick" in attr_map:
                self.onclicks.append((attr_map["onclick"], ""))
        elif tag_lower == "button" and "onclick" in attr_map:
            self.onclicks.append((attr_map["onclick"], attr_map.get("title", "")))

    def handle_endtag(self, tag: str) -> None:
        tag_lower = tag.lower()
        if tag_lower == "title":
            self.in_title = False
        elif tag_lower == "a" and self.current_href is not None:
            text = re.sub(r"\s+", " ", "".join(self.current_text)).strip()
            self.links.append((self.current_href, text))
            self.current_href = None
            self.current_text = []

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_parts.append(data)
        if self.current_href is not None:
            self.current_text.append(data)


def extract_title_and_nav_links(html_text: str, base_url: str) -> tuple[str | None, list[dict[str, str]]]:
    """Extract page title and same-domain public navigation links from HTML."""
    parser = _SimpleLinkTitleParser()
    try:
        parser.feed(html_text or "")
    except Exception:
        pass

    title = re.sub(r"\s+", " ", "".join(parser.title_parts)).strip() or None
    discovered: list[dict[str, str]] = []
    seen_urls: set[str] = set()

    raw_candidates = list(parser.links)
    for onclick_expr, label in parser.onclicks:
        match = re.search(r"['\"]((?:/|https?://)[^'\"]+)['\"]", onclick_expr)
        if match:
            raw_candidates.append((match.group(1), label))

    for href, link_text in raw_candidates:
        href = (href or "").strip()
        if not href or href.startswith(("#", "javascript:", "mailto:", "tel:")):
            continue
        abs_url = urljoin(base_url, href)
        parsed = urlparse(abs_url)
        if parsed.scheme not in ("http", "https"):
            continue
        if parsed.netloc.lower() != ALLOWED_HOST:
            continue
        normalized = abs_url.split("#")[0]
        if normalized in seen_urls:
            continue
        seen_urls.add(normalized)
        discovered.append({"url": normalized, "text": link_text})

    return title, discovered


def discover_portal_targets(nav_links: list[dict[str, str]], base_url: str) -> dict[str, str | None]:
    """
    Strictly select Registration, Application Form, and Application Status URLs
    ONLY from links discovered in official homepage navigation. Never guess hidden URLs.
    """
    targets: dict[str, str | None] = {
        "registration": None,
        "application_form": None,
        "application_status": None,
    }

    base_clean = base_url.rstrip("/")

    for link in nav_links:
        url = link["url"]
        if url.rstrip("/") == base_clean:
            continue
        haystack = f"{link.get('text', '')} {urlparse(url).path}".lower()

        if targets["application_status"] is None and any(
            kw in haystack for kw in (*STATUS_PAGE_KEYWORDS, "status", "track")
        ):
            targets["application_status"] = url
            continue

        if targets["application_form"] is None and any(
            kw in haystack for kw in (*APPLY_BUTTON_KEYWORDS, "apply", "application-form", "applicationform", "form")
        ):
            targets["application_form"] = url
            continue

        if targets["registration"] is None and any(
            kw in haystack for kw in (*REGISTRATION_KEYWORDS, "reg", "signup")
        ):
            targets["registration"] = url
            continue

    return targets


def _is_dns_error(exc: Exception) -> bool:
    text = str(exc).lower()
    if isinstance(exc.__cause__, socket.gaierror):
        return True
    return any(
        marker in text
        for marker in (
            "nameresolutionerror",
            "failed to resolve",
            "getaddrinfo failed",
            "name or service not known",
            "nodename nor servname",
        )
    )


def fetch_and_evaluate_page(
    session: requests.Session,
    page_type: str,
    label: str,
    url: str,
    discovered_from_nav: bool,
    timeout_seconds: int = 15,
    slow_threshold_ms: int = 4000,
) -> tuple[PageCheckResult, str]:
    """Fetch a single public page and evaluate HTTP codes, CloudFront, overload, and readiness."""
    started = time.perf_counter()
    connect_timeout = min(8, timeout_seconds)
    prev_gai_family = urllib3_conn.allowed_gai_family
    try:
        # Prefer IPv4 when resolving government CDN/origin hosts to avoid dead IPv6 timeouts
        urllib3_conn.allowed_gai_family = lambda: socket.AF_INET
        resp = session.get(
            url,
            timeout=(connect_timeout, timeout_seconds),
            allow_redirects=True,
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-IN,en;q=0.9,hi;q=0.8",
                "Cache-Control": "no-cache",
            },
        )
        elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
        status_code = resp.status_code
        body_text = resp.text or ""
        headers = dict(resp.headers)
        redirect_location = resp.url if resp.history and resp.url != url else None

        cf_error, cf_detail = detect_cloudfront_error(status_code, headers, body_text)
        overload, overload_detail = detect_server_overload(
            status_code, body_text, elapsed_ms, slow_threshold_ms
        )
        title, _ = extract_title_and_nav_links(body_text, resp.url or url)
        signals = analyze_html_signals(body_text, title=title)

        is_http_error = status_code >= 400
        blocked = cf_error or overload or is_http_error
        loaded = status_code < 400 and not cf_error

        error_type: str | None = None
        error_detail: str | None = None
        if cf_error:
            error_type = "cloudfront_block"
            error_detail = cf_detail
        elif overload:
            error_type = "server_overload"
            error_detail = overload_detail
        elif is_http_error:
            error_type = "http_error"
            error_detail = f"HTTP {status_code} returned by server"

        # Treat HTTP 200 alone cautiously: require positive form/apply indicators and no error blocks
        form_accessible = bool(
            loaded
            and not blocked
            and (signals["has_interactive_form"] or (page_type == "application_form" and signals["apply_button_available"]))
        )

        result = PageCheckResult(
            page_type=page_type,
            label=label,
            url=url,
            discovered_from_nav=discovered_from_nav,
            loaded=loaded,
            status_code=status_code,
            response_time_ms=elapsed_ms,
            error_type=error_type,
            cloudfront_error=cf_error,
            server_overload=overload,
            registration_visible=signals["registration_visible"] and not blocked,
            apply_button_available=signals["apply_button_available"] and not blocked,
            form_accessible=form_accessible,
            blocked_by_error=blocked,
            redirect_location=redirect_location,
            page_title=title,
            error_detail=error_detail,
        )
        return result, body_text

    except requests.Timeout as exc:
        elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
        return (
            PageCheckResult(
                page_type=page_type,
                label=label,
                url=url,
                discovered_from_nav=discovered_from_nav,
                loaded=False,
                status_code=None,
                response_time_ms=elapsed_ms,
                error_type="timeout",
                timeout_error=True,
                blocked_by_error=True,
                error_detail=f"Request timed out after {timeout_seconds}s: {exc}",
            ),
            "",
        )
    except requests.exceptions.SSLError as exc:
        elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
        return (
            PageCheckResult(
                page_type=page_type,
                label=label,
                url=url,
                discovered_from_nav=discovered_from_nav,
                loaded=False,
                status_code=None,
                response_time_ms=elapsed_ms,
                error_type="ssl_error",
                blocked_by_error=True,
                error_detail=f"TLS/SSL handshake failed: {exc}",
            ),
            "",
        )
    except requests.RequestException as exc:
        elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)
        dns_fail = _is_dns_error(exc)
        return (
            PageCheckResult(
                page_type=page_type,
                label=label,
                url=url,
                discovered_from_nav=discovered_from_nav,
                loaded=False,
                status_code=None,
                response_time_ms=elapsed_ms,
                error_type="dns_failure" if dns_fail else "connection_error",
                dns_error=dns_fail,
                blocked_by_error=True,
                error_detail=str(exc),
            ),
            "",
        )
    finally:
        urllib3_conn.allowed_gai_family = prev_gai_family


def run_portal_inspection(
    portal_url: str = PORTAL_BASE_URL,
    timeout_seconds: int = 15,
    slow_threshold_ms: int = 4000,
    polite_delay_seconds: float = 1.2,
    session: requests.Session | None = None,
    source: str = "github-actions",
) -> MonitoringCheckRecord:
    """
    Perform a single respectful monitoring sweep of CM KAMAL public portal pages.
    Discovers registration/form/status links strictly from official homepage navigation.
    """
    own_session = session is None
    sess = session or requests.Session()
    pages: dict[str, PageCheckResult] = {}
    discovered_links_count = 0

    try:
        homepage_res, homepage_html = fetch_and_evaluate_page(
            session=sess,
            page_type="homepage",
            label="Official Homepage",
            url=portal_url,
            discovered_from_nav=False,
            timeout_seconds=timeout_seconds,
            slow_threshold_ms=slow_threshold_ms,
        )
        pages["homepage"] = homepage_res

        if homepage_res.loaded and homepage_html:
            _, nav_links = extract_title_and_nav_links(homepage_html, portal_url)
            discovered_links_count = len(nav_links)
            targets = discover_portal_targets(nav_links, portal_url)
        else:
            targets = {
                "registration": None,
                "application_form": None,
                "application_status": None,
            }

        target_labels = {
            "registration": "Applicant Registration Page",
            "application_form": "Application Form Page",
            "application_status": "Application Status Page",
        }

        for target_key, label in target_labels.items():
            target_url = targets.get(target_key)
            if not target_url:
                pages[target_key] = PageCheckResult(
                    page_type=target_key,
                    label=label,
                    url=None,
                    discovered_from_nav=False,
                    loaded=False,
                    status_code=None,
                    response_time_ms=None,
                    error_type="not_discovered",
                    error_detail="Not linked in official homepage navigation yet.",
                )
                continue

            if polite_delay_seconds > 0:
                time.sleep(polite_delay_seconds)

            sub_res, _ = fetch_and_evaluate_page(
                session=sess,
                page_type=target_key,
                label=label,
                url=target_url,
                discovered_from_nav=True,
                timeout_seconds=timeout_seconds,
                slow_threshold_ms=slow_threshold_ms,
            )
            pages[target_key] = sub_res

        overall_status, headline, explanation = classify_portal_status(
            pages, slow_threshold_ms=slow_threshold_ms
        )

        reg_page = pages["registration"]
        form_page = pages["application_form"]
        status_page = pages["application_status"]

        registration_open = bool(
            (reg_page.loaded and not reg_page.blocked_by_error and (reg_page.registration_visible or reg_page.form_accessible))
            or (homepage_res.loaded and not homepage_res.blocked_by_error and homepage_res.registration_visible)
        )
        application_form_accessible = bool(
            (form_page.loaded and not form_page.blocked_by_error and (form_page.form_accessible or form_page.apply_button_available))
            or (reg_page.loaded and not reg_page.blocked_by_error and reg_page.form_accessible)
            or (homepage_res.loaded and not homepage_res.blocked_by_error and homepage_res.form_accessible and homepage_res.apply_button_available)
        )
        status_page_available = bool(
            status_page.loaded and not status_page.blocked_by_error
        )
        apply_button_available = bool(
            (form_page.loaded and form_page.apply_button_available)
            or (reg_page.loaded and reg_page.apply_button_available)
            or (homepage_res.loaded and homepage_res.apply_button_available)
        )

        now_iso = utc_now_iso()
        record_id = f"chk_{int(time.time() * 1000)}"
        return MonitoringCheckRecord(
            id=record_id,
            checked_at=now_iso,
            checked_at_ist=ist_now_formatted(),
            overall_status=overall_status,
            status_headline=headline,
            status_explanation=explanation,
            portal_accessible=homepage_res.loaded and not homepage_res.blocked_by_error,
            registration_open=registration_open,
            application_form_accessible=application_form_accessible,
            status_page_available=status_page_available,
            apply_button_available=apply_button_available,
            homepage_response_time_ms=homepage_res.response_time_ms,
            primary_http_code=homepage_res.status_code,
            error_category=homepage_res.error_type,
            cloudfront_detected=any(p.cloudfront_error for p in pages.values()),
            server_overload_detected=any(p.server_overload for p in pages.values()),
            pages=pages,
            discovered_links_count=discovered_links_count,
            is_mock=False,
            source=source,
        )
    finally:
        if own_session:
            sess.close()
