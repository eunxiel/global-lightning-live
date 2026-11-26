import { useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  Compass,
  Database,
  Globe,
  Loader2,
  MapPin,
  X,
  Zap,
} from 'lucide-react';
import { NormalizedStrike, ReverseGeocodeResult } from '../types/lightning';
import {
  formatClassification,
  formatCoordinates,
  formatIntensity,
  formatLocalDate,
  formatLocalTime,
  formatPolarity,
  formatUtcTime,
} from '../utils/format';

interface StrikeDetailPanelProps {
  strike: NormalizedStrike | null;
  isMobile: boolean;
  onClose: () => void;
}

export function StrikeDetailPanel({
  strike,
  isMobile,
  onClose,
}: StrikeDetailPanelProps) {
  const [geocode, setGeocode] = useState<ReverseGeocodeResult | null>(null);
  const [loadingGeo, setLoadingGeo] = useState(false);

  useEffect(() => {
    if (!strike) {
      setGeocode(null);
      return;
    }
    const controller = new AbortController();
    setLoadingGeo(true);
    setGeocode(null);

    fetch(
      `/api/geocode/reverse?lat=${strike.latitude}&lon=${strike.longitude}`,
      { signal: controller.signal },
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ReverseGeocodeResult | null) => {
        if (!controller.signal.aborted) {
          setGeocode(data);
          setLoadingGeo(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setGeocode(null);
          setLoadingGeo(false);
        }
      });

    return () => controller.abort();
  }, [strike]);

  if (!strike) return null;

  const boltColor =
    strike.polarity === 'positive'
      ? '#FFBE0B'
      : strike.polarity === 'negative'
        ? '#FFD43B'
        : '#FDE68A';

  const containerClass = isMobile
    ? 'fixed bottom-0 left-0 right-0 z-40 rounded-t-2xl glass-panel-strong max-h-[72vh] overflow-y-auto pb-safe animate-in slide-in-from-bottom duration-200'
    : 'fixed top-[104px] right-[62px] z-30 w-[320px] rounded-xl glass-panel-strong overflow-hidden';

  return (
    <section className={containerClass} aria-label="Lightning Strike Observation Details">
      {isMobile && (
        <div className="flex justify-center pt-2 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-600/70" />
        </div>
      )}

      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <svg viewBox="0 0 64 64" className="w-5 h-5 shrink-0" aria-hidden="true">
            <path
              d="M37 5 L15 35 L29.5 35 L24.5 59 L49 27.5 L34 27.5 Z"
              fill={boltColor}
              stroke="#FFFFFF"
              strokeWidth="1.4"
            />
          </svg>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold tracking-wider uppercase text-white">
              Lightning Observation
            </h3>
            <p className="text-[10px] font-mono text-slate-400 truncate">
              ID: {strike.id}
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors"
          aria-label="Close observation panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3 text-xs">
        {strike.isDemo && (
          <div className="rounded-lg bg-violet-500/15 border border-violet-400/30 px-2.5 py-1.5 text-[11px] text-violet-200">
            Synthetic UI-test observation (Demo Mode — not a real detection).
          </div>
        )}

        {/* Highlights row */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-slate-900/80 border border-slate-800/80 p-2.5">
            <div className="text-[10px] text-slate-400 uppercase tracking-wider">Intensity</div>
            <div
              className="text-base font-mono font-bold mt-0.5"
              style={{ color: strike.intensityKA !== null ? boltColor : '#94a3b8' }}
            >
              {formatIntensity(strike.intensityKA)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-900/80 border border-slate-800/80 p-2.5">
            <div className="text-[10px] text-slate-400 uppercase tracking-wider">Polarity</div>
            <div className="text-sm font-semibold text-white mt-1 flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: boltColor }}
              />
              {formatPolarity(strike.polarity)}
            </div>
          </div>
        </div>

        {/* Structured Telemetry Rows */}
        <div className="space-y-2 pt-1">
          <DetailRow
            icon={Calendar}
            label="Detection Date"
            value={formatLocalDate(strike.timestampMs)}
          />
          <DetailRow
            icon={Clock}
            label="Detection Time"
            value={`${formatLocalTime(strike.timestampMs)} (Local)`}
            subValue={formatUtcTime(strike.timestampMs)}
          />
          <DetailRow
            icon={Compass}
            label="Coordinates"
            value={formatCoordinates(strike.latitude, strike.longitude)}
            mono
          />
          <DetailRow
            icon={Globe}
            label="Country"
            value={
              loadingGeo ? (
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <Loader2 className="w-3 h-3 animate-spin" /> Resolving...
                </span>
              ) : geocode?.country ? (
                geocode.country
              ) : (
                <span className="text-slate-500">Not available (offshore / unmapped)</span>
              )
            }
          />
          <DetailRow
            icon={MapPin}
            label="Nearest City / Region"
            value={
              loadingGeo ? (
                <span className="inline-flex items-center gap-1 text-slate-400">
                  <Loader2 className="w-3 h-3 animate-spin" /> Resolving...
                </span>
              ) : geocode?.nearestCity || geocode?.region ? (
                [geocode.nearestCity, geocode.region].filter(Boolean).join(', ')
              ) : (
                <span className="text-slate-500">Not available</span>
              )
            }
          />
          <DetailRow
            icon={Zap}
            label="Classification"
            value={formatClassification(strike.classification)}
          />
          {strike.icHeightM !== null && (
            <DetailRow
              icon={Zap}
              label="IC Altitude"
              value={`${(strike.icHeightM / 1000).toFixed(1)} km (${strike.icHeightM.toLocaleString()} m)`}
              mono
            />
          )}
          {strike.numSensors !== null && (
            <DetailRow
              icon={Database}
              label="Reporting Sensors"
              value={`${strike.numSensors} sensors`}
              mono
            />
          )}
          <DetailRow icon={Database} label="Data Source" value={strike.source} />
        </div>
      </div>
    </section>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
  subValue,
  mono,
}: {
  icon: typeof Zap;
  label: string;
  value: React.ReactNode;
  subValue?: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-1 border-b border-slate-800/50 last:border-b-0">
      <span className="text-slate-400 flex items-center gap-1.5 shrink-0">
        <Icon className="w-3.5 h-3.5 text-slate-500" />
        {label}
      </span>
      <div className="text-right min-w-0">
        <div className={`text-slate-100 break-words ${mono ? 'font-mono text-[11px]' : ''}`}>
          {value}
        </div>
        {subValue && <div className="text-[10px] font-mono text-slate-500">{subValue}</div>}
      </div>
    </div>
  );
}
