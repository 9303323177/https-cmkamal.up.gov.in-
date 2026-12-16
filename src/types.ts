export type StatusLevel = 'RED' | 'ORANGE' | 'YELLOW' | 'GREEN';

export interface PageCheckResult {
  page_type: 'homepage' | 'registration' | 'application_form' | 'application_status' | string;
  label: string;
  url: string | null;
  discovered_from_nav: boolean;
  loaded: boolean;
  status_code: number | null;
  response_time_ms: number | null;
  error_type: string | null;
  cloudfront_error: boolean;
  server_overload: boolean;
  timeout_error: boolean;
  dns_error: boolean;
  registration_visible: boolean;
  apply_button_available: boolean;
  form_accessible: boolean;
  blocked_by_error: boolean;
  redirect_location: string | null;
  page_title: string | null;
  error_detail: string | null;
}

export interface MonitoringCheckRecord {
  id: string;
  checked_at: string;
  checked_at_ist: string;
  overall_status: StatusLevel;
  status_headline: string;
  status_explanation: string;
  portal_accessible: boolean;
  registration_open: boolean;
  application_form_accessible: boolean;
  status_page_available: boolean;
  apply_button_available: boolean;
  homepage_response_time_ms: number | null;
  primary_http_code: number | null;
  error_category: string | null;
  cloudfront_detected: boolean;
  server_overload_detected: boolean;
  pages: Record<string, PageCheckResult>;
  discovered_links_count: number;
  is_mock?: boolean;
  source?: string;
}

export interface LatestBundle {
  generated_at: string | null;
  next_scheduled_check: string | null;
  monitoring_enabled: boolean;
  check_interval_minutes: number;
  stats: {
    total_checks: number;
    successful_checks: number;
    failed_checks: number;
    uptime_percentage: number;
  } | null;
  latest_check: MonitoringCheckRecord | null;
}

export interface NotificationRecord {
  id: string;
  created_at: string;
  created_at_ist: string;
  event_type:
    | 'website_accessible'
    | 'registration_opened'
    | 'application_form_accessible'
    | 'website_crashed'
    | 'status_page_available'
    | 'test_alert'
    | string;
  priority: 'priority' | 'high' | 'normal';
  title: string;
  message: string;
  status: StatusLevel;
  channels_attempted: string[];
  channels_succeeded: string[];
  errors: Record<string, string>;
}

export interface MonitorConfig {
  portal_url: string;
  monitoring_enabled: boolean;
  check_interval_minutes: number;
  slow_threshold_ms: number;
  request_timeout_seconds: number;
  history_retention_days: number;
  vapid_public_key?: string;
  notifications: {
    browser_push_enabled: boolean;
    email_enabled: boolean;
    telegram_enabled: boolean;
    email_address: string;
    telegram_chat_id: string;
    events: {
      website_accessible: boolean;
      registration_opened: boolean;
      application_form_accessible: boolean;
      website_crashed: boolean;
      status_page_available: boolean;
    };
  };
  updated_at?: string;
}

export interface RemoteSyncSettings {
  mode: 'auto' | 'local' | 'github' | 'supabase';
  githubOwner: string;
  githubRepo: string;
  githubBranch: string;
  githubPat: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  vapidPublicKey: string;
}
