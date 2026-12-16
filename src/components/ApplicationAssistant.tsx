import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { MonitoringCheckRecord } from '../types';

const SecurityIcon = ShieldCheck;

interface ApplicationAssistantProps {
  latestCheck: MonitoringCheckRecord | null;
}

interface ReadinessItem {
  id: string;
  label: string;
  hint: string;
}

const READINESS_ITEMS: ReadinessItem[] = [
  {
    id: 'voter',
    label: 'UP Electoral Roll / Voter ID Ready',
    hint: 'Scheme targets permanent women residents of Uttar Pradesh listed on the electoral roll (18–60 yrs).',
  },
  {
    id: 'aadhaar_mobile',
    label: 'Aadhaar-Linked Mobile Phone Near You',
    hint: 'Required so you can receive and enter Aadhaar e-KYC OTP directly on cmkamal.up.gov.in.',
  },
  {
    id: 'bank',
    label: 'Bank Account Passbook / IFSC Details',
    hint: 'Needed for DBT transfer verification on the official portal.',
  },
  {
    id: 'clean_network',
    label: 'VPN / Proxy Turned Off on Phone',
    hint: 'CloudFront WAF frequently blocks VPN or datacenter IPs with 403 errors.',
  },
];

export const ApplicationAssistant: React.FC<ApplicationAssistantProps> = ({ latestCheck }) => {
  // Strictly ephemeral session state — NEVER saved to localStorage or sent to any server
  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>({});
  const [applicantName, setApplicantName] = useState('');
  const [districtName, setDistrictName] = useState('');
  const [reviewConfirmed, setReviewConfirmed] = useState(false);

  const toggleDoc = (id: string) => {
    setCheckedDocs((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const allDocsReady = READINESS_ITEMS.every((item) => Boolean(checkedDocs[item.id]));
  const portalLive = Boolean(latestCheck?.portal_accessible);
  const formLive = Boolean(latestCheck?.application_form_accessible);

  const discoveredApplyUrl =
    latestCheck?.pages?.application_form?.url ||
    latestCheck?.pages?.registration?.url ||
    'https://cmkamal.up.gov.in/';

  return (
    <div className="space-y-5">
      {/* Privacy & Security Pledge */}
      <div className="rounded-2xl border border-indigo-500/40 bg-indigo-500/10 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <SecurityIcon className="mt-0.5 h-6 w-6 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Manual Application Assistant — Strict Privacy & User-Control Mode
            </h2>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              This assistant helps you prepare and walk through the official CM KAMAL application cleanly.
              <strong> We never collect or store Aadhaar numbers or OTPs</strong>, never bypass CAPTCHA or
              security verification, and never auto-submit forms. All final entries and submission remain 100% under your control on{' '}
              <span className="font-mono font-semibold">cmkamal.up.gov.in</span>.
            </p>
          </div>
        </div>
      </div>

      {/* Portal Readiness Banner */}
      <div
        className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          formLive
            ? 'border-emerald-500/50 bg-emerald-500/10'
            : portalLive
            ? 'border-amber-500/50 bg-amber-500/10'
            : 'border-rose-500/40 bg-rose-500/10'
        }`}
      >
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Current Portal State
          </div>
          <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
            {formLive
              ? 'Application Form is LIVE — Proceed Manually'
              : portalLive
              ? 'Homepage Online — Application Form Not Open Yet'
              : 'Portal Currently Inaccessible / High Load'}
          </h3>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {formLive
              ? 'Complete the readiness checklist below and launch the official portal to enter your details and Aadhaar OTP.'
              : 'Prepare your checklist below so you are ready the instant you receive a GREEN priority alert.'}
          </p>
        </div>

        <a
          href={discoveredApplyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base font-bold text-white shadow-lg transition ${
            formLive
              ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30'
              : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/20'
          }`}
        >
          <ExternalLink className="h-5 w-5" />
          Apply Now on Official Portal
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Step 1: Document Readiness Checklist */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <ClipboardCheck className="h-5 w-5 text-indigo-500" />
              1. Pre-Application Readiness Checklist
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                allDocsReady
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {Object.values(checkedDocs).filter(Boolean).length}/{READINESS_ITEMS.length} ready
            </span>
          </div>

          <div className="space-y-2.5">
            {READINESS_ITEMS.map((item) => {
              const checked = Boolean(checkedDocs[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleDoc(item.id)}
                  className={`w-full text-left rounded-xl border p-3.5 transition flex items-start gap-3 min-h-[54px] ${
                    checked
                      ? 'border-emerald-500/50 bg-emerald-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-indigo-500/40'
                  }`}
                >
                  <CheckCircle2
                    className={`mt-0.5 h-5 w-5 shrink-0 ${
                      checked ? 'text-emerald-500' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.label}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.hint}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Ephemeral Non-Sensitive Reference & Guided Steps */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
            <UserCheck className="h-5 w-5 text-indigo-500" />
            2. Guided Manual Walkthrough
          </h3>

          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <Lock className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              <strong>Do NOT enter Aadhaar number or OTP here.</strong> Optional notes below stay in
              temporary browser RAM only and vanish when you close this tab.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Applicant Name (Optional Scratchpad)
              </label>
              <input
                type="text"
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                placeholder="For quick copy/reference"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                District (UP)
              </label>
              <input
                type="text"
                value={districtName}
                onChange={(e) => setDistrictName(e.target.value)}
                placeholder="e.g., Lucknow"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5">
            <li>
              Tap <strong>Apply Now on Official Portal</strong> to open{' '}
              <span className="font-mono">cmkamal.up.gov.in</span> in a clean browser tab.
            </li>
            <li>
              Navigate to <strong>Applicant Registration / Apply Online</strong> from the official menu.
            </li>
            <li>
              Enter your personal, Voter ID, and bank details manually on the government site.
            </li>
            <li>
              Complete <strong>CAPTCHA</strong> and enter your <strong>Aadhaar OTP</strong> personally when prompted.
            </li>
            <li>
              Review every field carefully on the preview screen before pressing final <strong>Submit</strong>.
            </li>
          </ol>

          <label className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={reviewConfirmed}
              onChange={(e) => setReviewConfirmed(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
              I will personally review all fields and enter Aadhaar OTP & CAPTCHA only on the official portal.
            </span>
          </label>

          <a
            href={discoveredApplyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`w-full inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white transition ${
              reviewConfirmed
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-slate-700 hover:bg-slate-600'
            }`}
          >
            <ExternalLink className="h-4 w-4" />
            Launch Official CM KAMAL Portal
          </a>
        </div>
      </div>
    </div>
  );
};

export default ApplicationAssistant;
