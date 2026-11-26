import {
  AlertTriangle,
  Loader2,
  LocateFixed,
  Radio,
  Search,
  SlidersHorizontal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ConnectionState, SystemStatus } from '../types/lightning';
import { formatLocalTime, formatRelativeAge } from '../utils/format';

interface TopStatusBarProps {
  status: SystemStatus | null;
  wsConnected: boolean;
  locatingUser: boolean;
  hasUserLocation: boolean;
  onDetectMyLocation: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  onFocusIndonesia: () => void;
  onResetGlobal: () => void;
}

function getStatusBadgeConfig(state: ConnectionState, wsConnected: boolean) {
  if (!wsConnected) {
    return {
      label: 'CONNECTING',
      dotClass: 'bg-sky-400 animate-pulse',
      pillClass: 'border-sky-400/30 bg-sky-500/10 text-sky-300',
      icon: Radio,
    };
  }
  switch (state) {
    case 'LIVE':
      return {
        label: 'LIVE',
        dotClass: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
        pillClass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
        icon: Wifi,
      };
    case 'CONNECTING':
      return {
        label: 'CONNECTING',
        dotClass: 'bg-sky-400 animate-pulse',
        pillClass: 'border-sky-400/30 bg-sky-500/10 text-sky-300',
        icon: Radio,
      };
    case 'DELAYED':
      return {
        label: 'DELAYED',
        dotClass: 'bg-amber-400 animate-pulse',
        pillClass: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
        icon: AlertTriangle,
      };
    case 'API_ERROR':
      return {
        label: 'API ERROR',
        dotClass: 'bg-rose-500',
        pillClass: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
        icon: AlertTriangle,
      };
    case 'DEMO_MODE':
      return {
        label: 'DEMO MODE',
        dotClass: 'bg-violet-400 shadow-[0_0_8px_#a78bfa]',
        pillClass: 'border-violet-400/40 bg-violet-500/15 text-violet-200',
        icon: AlertTriangle,
      };
    case 'OFFLINE':
    default:
      return {
        label: 'OFFLINE',
        dotClass: 'bg-slate-400',
        pillClass: 'border-slate-500/40 bg-slate-500/15 text-slate-300',
        icon: WifiOff,
      };
  }
}

export function TopStatusBar({
  status,
  wsConnected,
  locatingUser,
  hasUserLocation,
  onDetectMyLocation,
  onOpenSearch,
  onOpenSettings,
  onFocusIndonesia,
  onResetGlobal,
}: TopStatusBarProps) {
  const effectiveState: ConnectionState = status?.connectionState ?? 'CONNECTING';
  const badge = getStatusBadgeConfig(effectiveState, wsConnected);

  return (
    <header className="fixed top-3 left-3 right-3 z-30 pointer-events-none flex items-center justify-between gap-2">
      {/* Brand + Quick Focus */}
      <div className="pointer-events-auto glass-panel rounded-xl px-3 py-2 flex items-center gap-3">
        <button
          onClick={onResetGlobal}
          className="flex items-center gap-2 text-left group"
          title="Reset to global view"
        >
          <svg
            viewBox="0 0 64 64"
            className="w-5 h-5 shrink-0 drop-shadow-[0_0_8px_rgba(255,212,59,0.75)] transition-transform group-hover:scale-110"
            aria-hidden="true"
          >
            <path
              d="M37 5 L15 35 L29.5 35 L24.5 59 L49 27.5 L34 27.5 Z"
              fill="#FFD43B"
              stroke="#FFF9DB"
              strokeWidth="1.8"
            />
          </svg>
          <div className="leading-tight">
            <div className="text-xs sm:text-sm font-semibold tracking-wider text-white flex items-center gap-1.5">
              GLOBAL LIGHTNING
              <span className="text-[#FFD43B]">LIVE</span>
            </div>
            <div className="hidden md:block text-[10px] text-slate-400 tracking-wide truncate max-w-[230px]">
              {status ? status.providerName : 'Initializing lightning telemetry...'}
            </div>
          </div>
        </button>

        <div className="hidden lg:flex items-center gap-1 pl-2 border-l border-slate-700/60">
          <button
            onClick={onResetGlobal}
            className="px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 rounded-md transition-colors"
          >
            Global
          </button>
          <button
            onClick={onFocusIndonesia}
            className="px-2 py-1 text-[11px] font-medium text-amber-300/90 hover:text-amber-200 hover:bg-amber-400/10 rounded-md transition-colors"
          >
            Indonesia
          </button>
        </div>
      </div>

      {/* Right telemetry pill + My Location + search */}
      <div className="pointer-events-auto flex items-center gap-2">
        {/* Detect My Location (GPS) button */}
        <button
          disabled={locatingUser}
          onClick={onDetectMyLocation}
          className={`glass-panel rounded-xl px-2.5 sm:px-3 py-2 flex items-center gap-1.5 text-xs transition-all disabled:opacity-60 ${
            hasUserLocation
              ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
              : 'hover:border-emerald-400/40 text-slate-200 hover:text-emerald-200'
          }`}
          title="Deteksi lokasi saya (GPS) untuk memantau petir di sekitar Anda"
        >
          {locatingUser ? (
            <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
          ) : (
            <LocateFixed className="w-3.5 h-3.5 text-emerald-400" />
          )}
          <span className="hidden sm:inline font-medium">
            {locatingUser ? 'Mendeteksi...' : 'Lokasi Saya'}
          </span>
        </button>

        {/* Global Location Search trigger */}
        <button
          onClick={onOpenSearch}
          className="glass-panel hover:border-slate-500/40 rounded-xl px-2.5 sm:px-3.5 py-2 flex items-center gap-2 text-xs text-slate-300 hover:text-white transition-all"
          title="Search countries, cities, regions, or coordinates (Ctrl+K)"
        >
          <Search className="w-3.5 h-3.5 text-sky-400" />
          <span className="hidden sm:inline">Search location...</span>
          <kbd className="hidden lg:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-400 border border-slate-700/70">
            Ctrl K
          </kbd>
        </button>

        {/* Connection Status + Last Update */}
        <button
          onClick={onOpenSettings}
          className="glass-panel hover:border-slate-500/40 rounded-xl px-2.5 sm:px-3 py-1.5 flex items-center gap-2.5 transition-all"
          title="View Xweather API status & diagnostics"
        >
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold tracking-wider border ${badge.pillClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
            {badge.label}
          </span>

          <div className="hidden md:flex flex-col items-end leading-tight">
            <span className="text-[10px] text-slate-400">Last update</span>
            <span className="text-[11px] font-mono text-slate-200">
              {status?.lastUpdateMs
                ? `${formatLocalTime(status.lastUpdateMs)} (${formatRelativeAge(status.lastUpdateMs)})`
                : 'No updates'}
            </span>
          </div>

          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
        </button>
      </div>
    </header>
  );
}
