"""Lightweight local/self-hosted REST API server for manual checks, settings & push."""

from __future__ import annotations

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from typing import Any
from urllib.parse import urlparse

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

from monitor.models import ist_now_formatted, utc_now_iso
from monitor.notifier import dispatch_notifications
from monitor.run_check import execute_monitoring_cycle
from monitor.storage import MonitoringStorage


class MonitorAPIHandler(BaseHTTPRequestHandler):
    storage = MonitoringStorage()

    def _send_json(self, status: int, payload: Any) -> None:
        body = json.dumps(payload, indent=2, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw) if raw else {}

    def do_OPTIONS(self) -> None:  # noqa: N802
        self._send_json(200, {"ok": True})

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path == "/api/health":
            self._send_json(200, {"ok": True, "service": "cm-kamal-monitor-api"})
        elif path == "/api/status":
            latest = self.storage._read_json(self.storage.latest_path, None)
            self._send_json(200, latest or {"latest_check": None, "stats": None})
        elif path == "/api/history":
            self._send_json(200, self.storage.load_history())
        elif path == "/api/notifications":
            self._send_json(200, self.storage.load_notifications())
        elif path == "/api/config":
            cfg = self.storage.load_config()
            cfg["vapid_public_key"] = os.getenv("VAPID_PUBLIC_KEY", "")
            self._send_json(200, cfg)
        else:
            self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json(400, {"error": f"Invalid JSON body: {exc}"})
            return

        if path == "/api/check-now":
            mock_scenario = body.get("mock_scenario")
            result = execute_monitoring_cycle(
                storage=self.storage,
                force=True,
                mock_scenario=mock_scenario,
                source="manual-dashboard",
            )
            self._send_json(200, result)
        elif path == "/api/config":
            saved = self.storage.save_config(body)
            saved["vapid_public_key"] = os.getenv("VAPID_PUBLIC_KEY", "")
            self._send_json(200, saved)
        elif path == "/api/push-subscribe":
            subscription = body.get("subscription") or body
            if not isinstance(subscription, dict) or not subscription.get("endpoint"):
                self._send_json(400, {"error": "Missing PushSubscription endpoint"})
                return
            self.storage.save_push_subscription(subscription)
            self._send_json(200, {"ok": True, "saved_at": utc_now_iso()})
        elif path == "/api/test-notification":
            cfg = self.storage.load_config()
            subs = self.storage.load_push_subscriptions()
            test_alert = [
                {
                    "event_type": "test_alert",
                    "priority": "high",
                    "title": "Test Alert: CM KAMAL Portal Monitor",
                    "message": f"Notification test triggered successfully at {ist_now_formatted()}.",
                }
            ]
            records, expired = dispatch_notifications(
                alerts=test_alert,
                status="YELLOW",
                config=cfg,
                push_subscriptions=subs,
            )
            if expired:
                self.storage.remove_push_subscriptions(expired)
            existing = self.storage.load_notifications()
            self.storage._write_json(
                self.storage.notifications_path,
                ([r.to_dict() for r in records] + existing)[:500],
            )
            self._send_json(200, {"ok": True, "results": [r.to_dict() for r in records]})
        else:
            self._send_json(404, {"error": "Not found"})

    def log_message(self, format: str, *args: Any) -> None:
        return


def run_server(host: str = "127.0.0.1", port: int = 8787) -> None:
    server = ThreadingHTTPServer((host, port), MonitorAPIHandler)
    print(f"CM KAMAL Monitor API running on http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run_server(
        host=os.getenv("MONITOR_API_HOST", "127.0.0.1"),
        port=int(os.getenv("MONITOR_API_PORT", "8787")),
    )
