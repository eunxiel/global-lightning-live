import { Pause, Play, Radio, RotateCcw } from 'lucide-react';
import { TimelineWindowId } from '../types/lightning';
import { formatLocalTime, formatUtcTime } from '../utils/format';

interface TimelineBarProps {
  selectedWindow: TimelineWindowId;
  maxAvailableHours: number;
  isPlaying: boolean;
  playbackOffsetRatio: number; // 0 = start of window, 1 = live/end of window
  referenceTimeMs: number;
  isLiveMode: boolean;
  onSelectWindow: (w: TimelineWindowId) => void;
  onTogglePlay: () => void;
  onReplay: () => void;
  onScrub: (ratio: number) => void;
  onReturnToLive: () => void;
}

const WINDOWS: { id: TimelineWindowId; label: string; hoursRequired: number }[] = [
  { id: 'live', label: 'LIVE', hoursRequired: 0 },
  { id: '5m', label: '5m', hoursRequired: 0 },
  { id: '15m', label: '15m', hoursRequired: 0 },
  { id: '30m', label: '30m', hoursRequired: 0 },
  { id: '1h', label: '1h', hoursRequired: 0 },
  { id: '3h', label: '3h', hoursRequired: 3 },
  { id: '24h', label: '24h', hoursRequired: 24 },
];

export function TimelineBar({
  selectedWindow,
  maxAvailableHours,
  isPlaying,
  playbackOffsetRatio,
  referenceTimeMs,
  isLiveMode,
  onSelectWindow,
  onTogglePlay,
  onReplay,
  onScrub,
  onReturnToLive,
}: TimelineBarProps) {
  return (
    <div className="fixed bottom-3 left-3 right-3 z-20 pointer-events-none flex justify-center">
      <div className="pointer-events-auto glass-panel rounded-xl px-3 py-2 w-full max-w-4xl flex flex-col gap-2">
        {/* Top row: Playback controls + Scrubber + Timestamp */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={onTogglePlay}
              className="w-7 h-7 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/60 flex items-center justify-center text-slate-100 transition-colors"
              title={isPlaying ? 'Pause playback' : 'Play historical timeline'}
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5 text-[#FFD43B]" />
              ) : (
                <Play className="w-3.5 h-3.5 text-[#FFD43B] ml-0.5" />
              )}
            </button>

            <button
              onClick={onReplay}
              className="w-7 h-7 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/60 flex items-center justify-center text-slate-300 hover:text-white transition-colors"
              title="Replay selected time window from beginning"
              aria-label="Replay"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Interactive Timeline Slider */}
          <div className="flex-1 flex items-center gap-2 min-w-0">
            <input
              type="range"
              min={0}
              max={1000}
              value={Math.round(playbackOffsetRatio * 1000)}
              onChange={(e) => onScrub(Number(e.target.value) / 1000)}
              className="lightning-slider w-full"
              aria-label="Timeline scrubber"
            />
          </div>

          {/* Selected Timestamp & Return to Live */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right leading-tight hidden sm:block">
              <div className="text-[11px] font-mono font-semibold text-white">
                {formatLocalTime(referenceTimeMs)}
              </div>
              <div className="text-[9px] font-mono text-slate-400">
                {formatUtcTime(referenceTimeMs).slice(11)}
              </div>
            </div>

            {!isLiveMode && (
              <button
                onClick={onReturnToLive}
                className="px-2.5 py-1 rounded-lg bg-[#FFD43B]/15 hover:bg-[#FFD43B]/25 border border-[#FFD43B]/40 text-[#FFD43B] text-[11px] font-mono font-semibold flex items-center gap-1 transition-colors"
              >
                <Radio className="w-3 h-3" />
                <span className="hidden xs:inline">Return to Live</span>
                <span className="xs:hidden">Live</span>
              </button>
            )}
          </div>
        </div>

        {/* Bottom row: Horizontally scrollable window filters */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto pb-0.5">
          <div className="flex items-center gap-1 shrink-0">
            {WINDOWS.map((w) => {
              const unavailable = w.hoursRequired > 0 && maxAvailableHours < w.hoursRequired;
              const active = selectedWindow === w.id && (w.id !== 'live' || isLiveMode);

              return (
                <button
                  key={w.id}
                  disabled={unavailable}
                  onClick={() => onSelectWindow(w.id)}
                  title={
                    unavailable
                      ? `Requires ${w.hoursRequired}h historical archive (Xweather Lightning Enterprise)`
                      : `Show ${w.label} window`
                  }
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-medium transition-all shrink-0 ${
                    active
                      ? 'bg-[#FFD43B] text-slate-950 font-semibold shadow-[0_0_12px_rgba(255,212,59,0.45)]'
                      : unavailable
                        ? 'bg-slate-900/40 text-slate-600 cursor-not-allowed border border-slate-800/50'
                        : 'bg-slate-900/70 text-slate-300 hover:text-white hover:bg-slate-800/90 border border-slate-800/80'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>

          <div className="text-[10px] font-mono text-slate-400 shrink-0 sm:hidden">
            {formatLocalTime(referenceTimeMs)}
          </div>

          <div className="hidden md:flex items-center gap-1.5 text-[10px] text-slate-400 shrink-0">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#FFD43B]" />
            <span>Fresh</span>
            <span className="text-slate-600">→</span>
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#FFD43B]/30" />
            <span>Aging fade</span>
          </div>
        </div>
      </div>
    </div>
  );
}
