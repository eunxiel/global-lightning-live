import { useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { SystemStatus } from '../types/lightning';
import { formatUtcTime } from '../utils/format';

interface SettingsApiModalProps {
  open: boolean;
  status: SystemStatus | null;
  enableFlashAnimation: boolean;
  declutterGlobal: boolean;
  onClose: () => void;
  onToggleFlash: (val: boolean) => void;
  onToggleDeclutter: (val: boolean) => void;
  onToggleDemoMode: (demo: boolean) => Promise<void>;
  onVerifyProvider: () => Promise<void>;
}

export function SettingsApiModal({
  open,
  status,
  enableFlashAnimation,
  declutterGlobal,
  onClose,
  onToggleFlash,
  onToggleDeclutter,
  onToggleDemoMode,
  onVerifyProvider,
}: SettingsApiModalProps) {
  const [busy, setBusy] = useState(false);

  if (!open || !status) return null;

  const v = status.verification;

  const handleVerify = async () => {
    setBusy(true);
    try {
      await onVerifyProvider();
    } finally {
      setBusy(false);
    }
  };

  const handleDemoToggle = async (next: boolean) => {
    setBusy(true);
    try {
      await onToggleDemoMode(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="glass-panel-strong rounded-2xl w-full max-w-xl max-h-[88vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white tracking-wide">
              Data Provider, Xweather API &amp; Display Settings
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Credentials are stored server-side only in <code className="font-mono text-sky-300">server/.env</code>.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs">
          {/* Xweather Verification Card */}
          <div className="rounded-xl bg-slate-900/75 border border-slate-800/90 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {v.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <span className="font-semibold text-white">
                  Xweather Lightning API Verification
                </span>
              </div>
              <button
                disabled={busy}
                onClick={handleVerify}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} />
                Re-verify
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <InfoCell label="Credentials Configured" value={status.hasCredentials ? 'Yes (server/.env)' : 'No (empty)'} />
              <InfoCell label="Entitlement Tier" value={v.entitlement.toUpperCase()} />
              <InfoCell label="Endpoint Tested" value={v.endpointTested.replace('https://', '')} mono />
              <InfoCell label="HTTP Status" value={v.httpStatus ? String(v.httpStatus) : 'Not sent / Network'} mono />
              <InfoCell label="Bounding Box (/within)" value={v.supportsWithin ? 'Supported (Enterprise)' : 'Unavailable (Enterprise add-on)'} />
              <InfoCell label="Max Query Radius" value={v.maxRadiusKm ? `${v.maxRadiusKm} km` : '—'} mono />
              <InfoCell label="API Requests / Tokens" value={`${status.apiUsage.totalRequests} req / ${status.apiUsage.totalTokensConsumed} tok`} mono />
              <InfoCell label="Last Checked" value={formatUtcTime(v.checkedAtISO)} mono />
            </div>

            {v.errorDescription && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-2.5 text-[11px] text-rose-200 leading-relaxed">
                <strong className="font-mono text-rose-300">[{v.errorCode ?? 'error'}]</strong>{' '}
                {v.errorDescription}
              </div>
            )}

            <div className="text-[11px] text-slate-400 leading-relaxed border-t border-slate-800/80 pt-2.5">
              <strong className="text-slate-300">Official Xweather Limitations:</strong>{' '}
              {v.costMultiplierNote}
            </div>

            <div className="rounded-lg bg-slate-950/90 border border-slate-800 p-2.5 font-mono text-[10px] text-slate-300 space-y-1">
              <div className="text-slate-500 flex items-center gap-1.5">
                <KeyRound className="w-3 h-3" />
                Configure server/.env to enable real Xweather detections:
              </div>
              <div>XWEATHER_CLIENT_ID=your_client_id</div>
              <div>XWEATHER_CLIENT_SECRET=your_client_secret</div>
            </div>
          </div>

          {/* Explicit UI Test Demo Mode Switch */}
          {status.demoAvailable && (
            <div className="rounded-xl bg-violet-500/10 border border-violet-400/30 p-4 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-violet-100">
                  <FlaskConical className="w-4 h-4 text-violet-300" />
                  UI Test Demo Mode (Explicitly Labeled)
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Generates synthetic multi-hundred-strike storm clusters solely for visual &amp; UI
                  testing when Xweather API credentials are unavailable. Never displays LIVE status.
                </p>
              </div>
              <button
                disabled={busy}
                onClick={() => handleDemoToggle(!status.isDemoMode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                  status.isDemoMode
                    ? 'bg-violet-500 text-white hover:bg-violet-400'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-600'
                }`}
              >
                {status.isDemoMode ? 'Disable Demo' : 'Enable Demo'}
              </button>
            </div>
          )}

          {/* Rendering Preferences */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#FFD43B]" />
              Lightning Visualization Preferences
            </div>

            <ToggleRow
              title="Fresh Strike Flash Animation"
              description="Newly detected individual lightning bolts briefly flash independently upon arrival."
              checked={enableFlashAnimation}
              onChange={onToggleFlash}
            />

            <ToggleRow
              title="Overlap De-cluttering"
              description="Allow MapLibre symbol collision avoidance to thin densely stacked overlapping bolts at global zoom (never replaces bolts with circles)."
              checked={declutterGlobal}
              onChange={onToggleDeclutter}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoCell({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-lg bg-slate-950/70 border border-slate-800/70 px-2.5 py-1.5">
      <div className="text-[10px] text-slate-500">{label}</div>
      <div className={`text-slate-200 truncate mt-0.5 ${mono ? 'font-mono text-[10px]' : ''}`} title={value}>
        {value}
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-xl bg-slate-900/60 border border-slate-800/80 px-3.5 py-2.5 cursor-pointer">
      <div>
        <div className="text-xs font-medium text-slate-100">{title}</div>
        <div className="text-[11px] text-slate-400">{description}</div>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 accent-[#FFD43B] cursor-pointer shrink-0"
      />
    </label>
  );
}
