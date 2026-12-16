"""Persistence layer for GitHub-based JSON logs and optional Supabase Free Tier."""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
from typing import Any

import requests

from monitor.models import DEFAULT_CONFIG, MonitoringCheckRecord, NotificationRecord, utc_now_iso

ROOT_DIR = Path(__file__).resolve().parent.parent
PUBLIC_DATA_DIR = ROOT_DIR / "public" / "data"
LOCAL_SECRETS_DIR = ROOT_DIR / ".local_data"


def _deep_merge(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    result = deepcopy(base)
    for k, v in override.items():
        if isinstance(v, dict) and isinstance(result.get(k), dict):
            result[k] = _deep_merge(result[k], v)
        else:
            result[k] = v
    return result


class MonitoringStorage:
    """Stores monitoring snapshots, history, notification logs, and safe settings."""

    def __init__(self, data_dir: Path | None = None, local_dir: Path | None = None) -> None:
        self.data_dir = data_dir or PUBLIC_DATA_DIR
        self.local_dir = local_dir or LOCAL_SECRETS_DIR
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.local_dir.mkdir(parents=True, exist_ok=True)

        self.latest_path = self.data_dir / "latest.json"
        self.history_path = self.data_dir / "history.json"
        self.notifications_path = self.data_dir / "notifications.json"
        self.config_path = self.data_dir / "config.json"
        self.subscriptions_path = self.local_dir / "push_subscriptions.json"

        self.supabase_url = os.getenv("SUPABASE_URL", "").rstrip("/")
        self.supabase_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "") or os.getenv("SUPABASE_ANON_KEY", "")

    @staticmethod
    def _read_json(path: Path, default: Any) -> Any:
        if not path.exists():
            return deepcopy(default)
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return deepcopy(default)

    @staticmethod
    def _write_json(path: Path, data: Any) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")

    def load_config(self) -> dict[str, Any]:
        file_cfg = self._read_json(self.config_path, DEFAULT_CONFIG)
        merged = _deep_merge(DEFAULT_CONFIG, file_cfg)

        # Optionally overlay remote Supabase config if enabled
        if self.supabase_url and self.supabase_key:
            try:
                resp = requests.get(
                    f"{self.supabase_url}/rest/v1/monitor_settings?id=eq.1&select=config",
                    headers=self._supabase_headers(),
                    timeout=8,
                )
                if resp.status_code == 200 and resp.json():
                    remote_cfg = resp.json()[0].get("config") or {}
                    merged = _deep_merge(merged, remote_cfg)
            except Exception:
                pass
        return merged

    def save_config(self, config: dict[str, Any]) -> dict[str, Any]:
        # Strip any accidental secrets before writing to public/data/config.json
        safe_cfg = _deep_merge(DEFAULT_CONFIG, config)
        safe_cfg.pop("telegram_bot_token", None)
        safe_cfg.pop("smtp_password", None)
        safe_cfg.pop("vapid_private_key", None)
        safe_cfg["updated_at"] = utc_now_iso()
        self._write_json(self.config_path, safe_cfg)

        if self.supabase_url and self.supabase_key:
            try:
                requests.post(
                    f"{self.supabase_url}/rest/v1/monitor_settings",
                    headers={**self._supabase_headers(), "Prefer": "resolution=merge-duplicates"},
                    json={"id": 1, "config": safe_cfg, "updated_at": safe_cfg["updated_at"]},
                    timeout=8,
                )
            except Exception:
                pass
        return safe_cfg

    def load_latest(self) -> dict[str, Any] | None:
        data = self._read_json(self.latest_path, None)
        if isinstance(data, dict) and data.get("latest_check"):
            return data["latest_check"]
        return data if isinstance(data, dict) and data.get("id") else None

    def load_history(self) -> list[dict[str, Any]]:
        data = self._read_json(self.history_path, [])
        return data if isinstance(data, list) else []

    def load_notifications(self) -> list[dict[str, Any]]:
        data = self._read_json(self.notifications_path, [])
        return data if isinstance(data, list) else []

    def load_push_subscriptions(self) -> list[dict[str, Any]]:
        subs: list[dict[str, Any]] = []
        env_sub = os.getenv("PUSH_SUBSCRIPTION_JSON", "").strip()
        if env_sub:
            try:
                parsed = json.loads(env_sub)
                if isinstance(parsed, list):
                    subs.extend(parsed)
                elif isinstance(parsed, dict):
                    subs.append(parsed)
            except Exception:
                pass

        local_subs = self._read_json(self.subscriptions_path, [])
        if isinstance(local_subs, list):
            subs.extend(local_subs)

        if self.supabase_url and self.supabase_key:
            try:
                resp = requests.get(
                    f"{self.supabase_url}/rest/v1/push_subscriptions?select=subscription",
                    headers=self._supabase_headers(),
                    timeout=8,
                )
                if resp.status_code == 200:
                    for row in resp.json():
                        if isinstance(row.get("subscription"), dict):
                            subs.append(row["subscription"])
            except Exception:
                pass

        # Deduplicate by endpoint
        deduped: dict[str, dict[str, Any]] = {}
        for sub in subs:
            ep = sub.get("endpoint")
            if ep:
                deduped[ep] = sub
        return list(deduped.values())

    def save_push_subscription(self, subscription: dict[str, Any]) -> None:
        endpoint = subscription.get("endpoint")
        if not endpoint:
            return
        local_subs = self._read_json(self.subscriptions_path, [])
        if not isinstance(local_subs, list):
            local_subs = []
        filtered = [s for s in local_subs if s.get("endpoint") != endpoint]
        filtered.append(subscription)
        self._write_json(self.subscriptions_path, filtered)

        if self.supabase_url and self.supabase_key:
            try:
                requests.post(
                    f"{self.supabase_url}/rest/v1/push_subscriptions",
                    headers={**self._supabase_headers(), "Prefer": "resolution=merge-duplicates"},
                    json={"endpoint": endpoint, "subscription": subscription, "updated_at": utc_now_iso()},
                    timeout=8,
                )
            except Exception:
                pass

    def remove_push_subscriptions(self, endpoints: list[str]) -> None:
        if not endpoints:
            return
        ep_set = set(endpoints)
        local_subs = self._read_json(self.subscriptions_path, [])
        if isinstance(local_subs, list):
            self._write_json(
                self.subscriptions_path,
                [s for s in local_subs if s.get("endpoint") not in ep_set],
            )
        if self.supabase_url and self.supabase_key:
            for ep in endpoints:
                try:
                    requests.delete(
                        f"{self.supabase_url}/rest/v1/push_subscriptions",
                        params={"endpoint": f"eq.{ep}"},
                        headers=self._supabase_headers(),
                        timeout=8,
                    )
                except Exception:
                    pass

    def record_check(
        self,
        check: MonitoringCheckRecord,
        new_notifications: list[NotificationRecord],
        config: dict[str, Any],
    ) -> dict[str, Any]:
        retention_days = int(config.get("history_retention_days", 30))
        interval_minutes = int(config.get("check_interval_minutes", 10))
        cutoff = datetime.now(timezone.utc) - timedelta(days=retention_days)

        history = self.load_history()
        check_dict = check.to_dict()
        history.insert(0, check_dict)

        pruned_history: list[dict[str, Any]] = []
        for item in history:
            try:
                dt = datetime.fromisoformat(item["checked_at"])
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                if dt >= cutoff:
                    pruned_history.append(item)
            except Exception:
                pruned_history.append(item)

        pruned_history = pruned_history[:4500]
        self._write_json(self.history_path, pruned_history)

        # Update notifications log
        existing_notifs = self.load_notifications()
        notif_dicts = [n.to_dict() for n in new_notifications]
        combined_notifs = (notif_dicts + existing_notifs)[:500]
        self._write_json(self.notifications_path, combined_notifs)

        # Compute aggregate dashboard metrics
        total_checks = len(pruned_history)
        successful_checks = sum(1 for h in pruned_history if h.get("portal_accessible"))
        failed_checks = total_checks - successful_checks
        uptime_pct = round((successful_checks / total_checks) * 100.0, 2) if total_checks else 0.0

        checked_dt = datetime.fromisoformat(check.checked_at)
        next_dt = checked_dt + timedelta(minutes=interval_minutes)

        latest_bundle = {
            "generated_at": utc_now_iso(),
            "next_scheduled_check": next_dt.isoformat(),
            "monitoring_enabled": bool(config.get("monitoring_enabled", True)),
            "check_interval_minutes": interval_minutes,
            "stats": {
                "total_checks": total_checks,
                "successful_checks": successful_checks,
                "failed_checks": failed_checks,
                "uptime_percentage": uptime_pct,
            },
            "latest_check": check_dict,
        }
        self._write_json(self.latest_path, latest_bundle)

        # Optional Supabase mirror
        if self.supabase_url and self.supabase_key:
            self._sync_to_supabase(check_dict, notif_dicts)

        return latest_bundle

    def _supabase_headers(self) -> dict[str, str]:
        return {
            "apikey": self.supabase_key,
            "Authorization": f"Bearer {self.supabase_key}",
            "Content-Type": "application/json",
        }

    def _sync_to_supabase(
        self,
        check_dict: dict[str, Any],
        notif_dicts: list[dict[str, Any]],
    ) -> None:
        try:
            requests.post(
                f"{self.supabase_url}/rest/v1/monitoring_checks",
                headers=self._supabase_headers(),
                json={
                    "id": check_dict["id"],
                    "checked_at": check_dict["checked_at"],
                    "overall_status": check_dict["overall_status"],
                    "portal_accessible": check_dict["portal_accessible"],
                    "application_form_accessible": check_dict["application_form_accessible"],
                    "homepage_response_time_ms": check_dict["homepage_response_time_ms"],
                    "primary_http_code": check_dict["primary_http_code"],
                    "payload": check_dict,
                },
                timeout=8,
            )
            if notif_dicts:
                requests.post(
                    f"{self.supabase_url}/rest/v1/notification_history",
                    headers=self._supabase_headers(),
                    json=[
                        {
                            "id": n["id"],
                            "created_at": n["created_at"],
                            "event_type": n["event_type"],
                            "priority": n["priority"],
                            "title": n["title"],
                            "message": n["message"],
                            "payload": n,
                        }
                        for n in notif_dicts
                    ],
                    timeout=8,
                )
        except Exception:
            pass
