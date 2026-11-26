import { useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe2,
  MapPin,
  Zap,
} from 'lucide-react';
import { GlobalStats } from '../types/lightning';
import {
  formatCompactNumber,
  formatIntensity,
  formatRelativeAge,
} from '../utils/format';

interface StatsPanelProps {
  stats: GlobalStats | null;
  visibleCount: number;
  windowLabel: string;
  isMobile: boolean;
  hasBanner: boolean;
  onFlyToStrike: (lat: number, lon: number, id?: string) => void;
}

export function StatsPanel({
  stats,
  visibleCount,
  windowLabel,
  isMobile,
  hasBanner,
  onFlyToStrike,
}: StatsPanelProps) {
  const [expanded, setExpanded] = useState(!isMobile);

  if (!stats) return null;

  const topOffsetClass = isMobile
    ? hasBanner
      ? 'top-[128px]'
      : 'top-[68px]'
    : hasBanner
      ? 'top-[106px]'
      : 'top-[68px]';

  return (
    <aside
      className={`fixed z-20 pointer-events-auto transition-all duration-200 ${topOffsetClass} ${
        isMobile
          ? 'left-3 right-14 max-w-[300px]'
          : 'left-3 w-[276px]'
      }`}
    >
      <div className="glass-panel rounded-xl overflow-hidden">
        {/* Compact Header */}
        <button
          onClick={() => setExpanded((v) => !v)}
          className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-slate-800/35 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-3.5 h-3.5 text-[#FFD43B] shrink-0" />
            <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-200">
              Global Telemetry
            </span>
            {stats.isDemo && (
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300 border border-violet-400/25">
                SIM
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-mono font-semibold text-[#FFD43B]">
              {formatCompactNumber(visibleCount)}
            </span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </div>
        </button>

        {expanded && (
          <div className="px-3.5 pb-3 pt-1 space-y-3 border-t border-slate-800/70">
            {/* Primary Total Counter */}
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Total Detected ({windowLabel})
                </div>
                <div className="text-2xl font-mono font-bold text-white tracking-tight mt-0.5">
                  {formatCompactNumber(visibleCount)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-400">Cached Total</div>
                <div className="text-xs font-mono text-slate-300">
                  {formatCompactNumber(stats.total)}
                </div>
              </div>
            </div>

            {/* Time Bucket Grid */}
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { label: '5m', val: stats.last5m },
                { label: '15m', val: stats.last15m },
                { label: '30m', val: stats.last30m },
                { label: '1h', val: stats.last1h },
              ].map((b) => (
                <div
                  key={b.label}
                  className="rounded-lg bg-slate-900/75 border border-slate-800/80 px-2 py-1.5 text-center"
                >
                  <div className="text-[10px] text-slate-400 font-mono">{b.label}</div>
                  <div className="text-xs font-mono font-semibold text-slate-100 mt-0.5">
                    {formatCompactNumber(b.val)}
                  </div>
                </div>
              ))}
            </div>

            {/* Key Metrics */}
            <div className="space-y-2 text-[11px]">
              {/* Strongest Strike */}
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
                  <Zap className="w-3 h-3 text-[#FFD43B]" />
                  Strongest
                </span>
                {stats.strongestStrike ? (
                  <button
                    onClick={() =>
                      onFlyToStrike(
                        stats.strongestStrike!.latitude,
                        stats.strongestStrike!.longitude,
                        stats.strongestStrike!.id,
                      )
                    }
                    className="text-right font-mono font-semibold text-[#FFD43B] hover:underline truncate"
                    title={`Inspect strongest strike in ${stats.strongestStrike.regionHint}`}
                  >
                    {formatIntensity(stats.strongestStrike.intensityKA)}
                  </button>
                ) : (
                  <span className="font-mono text-slate-500">Not reported</span>
                )}
              </div>

              {/* Most Active Region */}
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
                  <MapPin className="w-3 h-3 text-sky-400" />
                  Most Active
                </span>
                {stats.mostActiveRegion ? (
                  <span className="text-right text-slate-200 truncate" title={stats.mostActiveRegion.name}>
                    {stats.mostActiveRegion.name}{' '}
                    <span className="font-mono text-sky-300">
                      ({formatCompactNumber(stats.mostActiveRegion.count)})
                    </span>
                  </span>
                ) : (
                  <span className="text-slate-500">—</span>
                )}
              </div>

              {/* Latest Strike */}
              <div className="flex items-start justify-between gap-2">
                <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
                  <Clock className="w-3 h-3 text-violet-400" />
                  Latest
                </span>
                {stats.latestStrike ? (
                  <button
                    onClick={() =>
                      onFlyToStrike(
                        stats.latestStrike!.latitude,
                        stats.latestStrike!.longitude,
                        stats.latestStrike!.id,
                      )
                    }
                    className="text-right text-slate-200 hover:text-sky-300 transition-colors truncate"
                  >
                    <span className="font-mono text-slate-100">
                      {formatRelativeAge(stats.latestStrike.timestampMs)}
                    </span>{' '}
                    <span className="text-slate-400">• {stats.latestStrike.regionHint.split(',')[0]}</span>
                  </button>
                ) : (
                  <span className="text-slate-500">—</span>
                )}
              </div>
            </div>

            {/* Polarity Legend (Gold Lightning Theme) */}
            <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between text-[10px] text-slate-400">
              <div className="flex items-center gap-1">
                <svg viewBox="0 0 64 64" className="w-3 h-3">
                  <path d="M37 5 L15 35 L29.5 35 L24.5 59 L49 27.5 L34 27.5 Z" fill="#FFBE0B" />
                </svg>
                <span>Positive</span>
              </div>
              <div className="flex items-center gap-1">
                <svg viewBox="0 0 64 64" className="w-3 h-3">
                  <path d="M37 5 L15 35 L29.5 35 L24.5 59 L49 27.5 L34 27.5 Z" fill="#FFD43B" />
                </svg>
                <span>Negative</span>
              </div>
              <div className="flex items-center gap-1">
                <svg viewBox="0 0 64 64" className="w-3 h-3">
                  <path d="M37 5 L15 35 L29.5 35 L24.5 59 L49 27.5 L34 27.5 Z" fill="#FDE68A" />
                </svg>
                <span>Unknown</span>
              </div>
            </div>

            {/* Period & Coverage Metadata */}
            <div className="pt-1.5 border-t border-slate-800/60 text-[10px] text-slate-500 space-y-0.5 leading-snug">
              <div className="flex items-center gap-1.5">
                <Globe2 className="w-3 h-3 shrink-0 text-slate-500" />
                <span className="truncate" title={stats.coverageLabel}>
                  {stats.coverageLabel}
                </span>
              </div>
              <div className="font-mono text-[9px] text-slate-500">
                {stats.timePeriodLabel}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
