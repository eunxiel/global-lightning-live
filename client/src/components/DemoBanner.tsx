import { useState } from 'react';
import { AlertTriangle, FlaskConical, KeyRound, Radar, RefreshCw } from 'lucide-react';
import { SystemStatus } from '../types/lightning';

interface DemoBannerProps {
  status: SystemStatus | null;
  onOpenSettings: () => void;
  onToggleDemo: (demo: boolean) => void;
  onVerify: () => void;
  onScanIndonesia: () => Promise<void>;
  onScanViewport: () => Promise<void>;
}

export function DemoBanner({
  status,
  onOpenSettings,
  onToggleDemo,
  onVerify,
  onScanIndonesia,
  onScanViewport,
}: DemoBannerProps) {
  const [scanningId, setScanningId] = useState(false);
  const [scanningVp, setScanningVp] = useState(false);

  if (!status) return null;

  if (
    !status.isDemoMode &&
    status.connectionState === 'LIVE' &&
    status.verification.entitlement === 'standard'
  ) {
    const handleScanId = async () => {
      setScanningId(true);
      try {
        await onScanIndonesia();
      } finally {
        setScanningId(false);
      }
    };

    const handleScanVp = async () => {
      setScanningVp(true);
      try {
        await onScanViewport();
      } finally {
        setScanningVp(false);
      }
    };

    return (
      <div className="fixed top-[60px] left-1/2 -translate-x-1/2 z-20 w-[calc(100%-24px)] max-w-2xl pointer-events-auto">
        <div className="glass-panel border-amber-400/25 bg-[#0a1322]/85 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 text-slate-100 min-w-0">
            <Radar className="w-3.5 h-3.5 text-[#FFD43B] shrink-0" />
            <span className="truncate">
              <strong className="text-[#FFD43B] font-semibold">XWEATHER LIVE</strong>
              <span className="text-slate-300 ml-1.5">
                Auto-sweep 36 zona Indonesia aktif (Sabang–Merauke).
              </span>
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              disabled={scanningVp}
              onClick={handleScanVp}
              className="px-2 py-0.5 rounded bg-slate-800/85 hover:bg-slate-700/85 text-slate-200 border border-slate-600/45 transition-colors flex items-center gap-1 disabled:opacity-50"
              title="Pindai 9 titik 100 km pada area peta yang sedang tampil saat ini"
            >
              <RefreshCw className={`w-3 h-3 ${scanningVp ? 'animate-spin' : ''}`} />
              {scanningVp ? 'Memindai...' : 'Scan Area Ini'}
            </button>
            <button
              disabled={scanningId}
              onClick={handleScanId}
              className="px-2.5 py-0.5 rounded bg-[#FFD43B]/15 hover:bg-[#FFD43B]/25 text-[#FFD43B] border border-[#FFD43B]/35 transition-colors flex items-center gap-1 disabled:opacity-50"
              title="Pindai penuh 36 zona seluruh Indonesia sekarang"
            >
              <RefreshCw className={`w-3 h-3 ${scanningId ? 'animate-spin' : ''}`} />
              {scanningId ? 'Memindai 36 Zona...' : 'Full Scan Indonesia'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (status.isDemoMode) {
    return (
      <div className="fixed top-[60px] left-1/2 -translate-x-1/2 z-20 w-[calc(100%-24px)] max-w-2xl pointer-events-auto">
        <div className="glass-panel border-violet-400/35 bg-[#120d26]/85 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 text-violet-100 min-w-0">
            <FlaskConical className="w-3.5 h-3.5 text-violet-300 shrink-0" />
            <span className="truncate">
              <strong className="text-violet-200 font-semibold">UI TEST DEMO MODE</strong>
              <span className="text-slate-300 ml-1.5">
                Synthetic strikes for visual &amp; interaction testing — not real detections.
              </span>
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onOpenSettings}
              className="px-2 py-0.5 rounded bg-violet-500/25 hover:bg-violet-500/35 text-violet-100 border border-violet-400/30 transition-colors flex items-center gap-1"
            >
              <KeyRound className="w-3 h-3" />
              API Setup
            </button>
            <button
              onClick={() => onToggleDemo(false)}
              className="px-2 py-0.5 rounded bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border border-slate-600/40 transition-colors"
            >
              Exit Demo
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (status.connectionState === 'API_ERROR' || status.connectionState === 'OFFLINE') {
    return (
      <div className="fixed top-[60px] left-1/2 -translate-x-1/2 z-20 w-[calc(100%-24px)] max-w-2xl pointer-events-auto">
        <div className="glass-panel border-rose-500/40 bg-[#1f0b14]/88 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-start gap-2 text-rose-100 min-w-0 flex-1">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="font-semibold text-rose-200">
                Xweather Lightning API Unavailable ({status.verification.errorCode ?? status.connectionState}):
              </span>{' '}
              <span className="text-slate-300">
                {status.verification.errorDescription ??
                  'Configure valid Xweather credentials with Lightning dataset entitlement in server/.env.'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={onVerify}
              className="px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-600/40 transition-colors flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              Retry
            </button>
            {status.demoAvailable && (
              <button
                onClick={() => onToggleDemo(true)}
                className="px-2 py-1 rounded bg-violet-500/25 hover:bg-violet-500/35 text-violet-100 border border-violet-400/35 transition-colors flex items-center gap-1"
              >
                <FlaskConical className="w-3 h-3" />
                Enable UI Test Demo
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
