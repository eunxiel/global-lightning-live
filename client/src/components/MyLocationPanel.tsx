import { useMemo } from 'react';
import {
  AlertTriangle,
  Compass,
  LocateFixed,
  Navigation,
  RefreshCw,
  ShieldCheck,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { NormalizedStrike, UserLocationState } from '../types/lightning';
import {
  formatCompactNumber,
  formatCoordinates,
  formatIntensity,
  formatRelativeAge,
} from '../utils/format';
import { getCompassDirection, haversineKm } from '../utils/geo';

interface MyLocationPanelProps {
  userLocation: UserLocationState;
  strikes: NormalizedStrike[];
  scanning: boolean;
  isMobile: boolean;
  onScanNearby: () => void;
  onCenterUser: () => void;
  onUpdateRadius: (radiusKm: number) => void;
  onSelectStrike: (strike: NormalizedStrike) => void;
  onClose: () => void;
}

type SafetyLevel = 'danger' | 'warning' | 'advisory' | 'safe';

export function MyLocationPanel({
  userLocation,
  strikes,
  scanning,
  isMobile,
  onScanNearby,
  onCenterUser,
  onUpdateRadius,
  onSelectStrike,
  onClose,
}: MyLocationPanelProps) {
  const analysis = useMemo(() => {
    let within10 = 0;
    let within25 = 0;
    let within50 = 0;
    let within100 = 0;
    let nearest: { strike: NormalizedStrike; distanceKm: number } | null = null;

    for (const s of strikes) {
      const dist = haversineKm(
        userLocation.latitude,
        userLocation.longitude,
        s.latitude,
        s.longitude,
      );
      if (dist <= 10) within10++;
      if (dist <= 25) within25++;
      if (dist <= 50) within50++;
      if (dist <= 100) within100++;
      if (dist <= Math.max(100, userLocation.radiusKm)) {
        if (!nearest || dist < nearest.distanceKm) {
          nearest = { strike: s, distanceKm: dist };
        }
      }
    }

    let level: SafetyLevel = 'safe';
    if (within10 > 0) level = 'danger';
    else if (within25 > 0) level = 'warning';
    else if (within50 > 0 || (nearest && nearest.distanceKm <= userLocation.radiusKm)) {
      level = 'advisory';
    }

    const direction = nearest
      ? getCompassDirection(
          userLocation.latitude,
          userLocation.longitude,
          nearest.strike.latitude,
          nearest.strike.longitude,
        )
      : null;

    // Speed of sound ≈ 0.343 km/s (flash-to-bang acoustic delay)
    const thunderDelaySec = nearest ? Math.round(nearest.distanceKm / 0.343) : null;

    return {
      within10,
      within25,
      within50,
      within100,
      nearest,
      direction,
      thunderDelaySec,
      level,
    };
  }, [strikes, userLocation]);

  const statusConfig: Record<
    SafetyLevel,
    {
      label: string;
      advice: string;
      badgeClass: string;
      borderClass: string;
      icon: typeof ShieldCheck;
    }
  > = {
    danger: {
      label: 'BAHAYA (≤ 10 km)',
      advice: 'Sambaran petir sangat dekat! Segera berlindung di dalam bangunan tertutup.',
      badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-500/45',
      borderClass: 'border-rose-500/45',
      icon: AlertTriangle,
    },
    warning: {
      label: 'SIAGA (10–25 km)',
      advice: 'Badai petir mendekati lokasi Anda. Hindari area terbuka & pohon tinggi.',
      badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
      borderClass: 'border-amber-400/40',
      icon: AlertTriangle,
    },
    advisory: {
      label: 'WASPADA (25–100 km)',
      advice: 'Terdeteksi aktivitas petir di wilayah sekitar Anda. Pantau perkembangan cuaca.',
      badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
      borderClass: 'border-sky-400/35',
      icon: Zap,
    },
    safe: {
      label: 'AMAN (Tidak Ada Petir Terdekat)',
      advice: `Tidak ada sambaran petir terdeteksi dalam radius ${userLocation.radiusKm} km.`,
      badgeClass: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35',
      borderClass: 'border-emerald-400/30',
      icon: ShieldCheck,
    },
  };

  const cfg = statusConfig[analysis.level];
  const StatusIcon = cfg.icon;

  return (
    <section
      aria-label="Kondisi Petir di Sekitar Lokasi Saya"
      className={`fixed z-20 pointer-events-auto transition-all ${
        isMobile
          ? 'bottom-[112px] left-3 right-14 max-w-[330px]'
          : 'bottom-[104px] left-3 w-[312px]'
      }`}
    >
      <div className={`glass-panel-strong rounded-xl p-3.5 space-y-2.5 text-xs border ${cfg.borderClass}`}>
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-emerald-300 font-semibold text-xs">
              <LocateFixed className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {userLocation.placeName ?? 'Lokasi Saya'}
              </span>
            </div>
            <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1 mt-0.5">
              <Compass className="w-3 h-3 shrink-0" />
              {formatCoordinates(userLocation.latitude, userLocation.longitude)}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={onCenterUser}
              className="p-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
              title="Pusatkan peta ke lokasi saya"
            >
              <Navigation className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
              title="Matikan pelacakan lokasi saya"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Safety Status Banner */}
        <div className={`rounded-lg border px-2.5 py-2 space-y-1 ${cfg.badgeClass}`}>
          <div className="flex items-center gap-1.5 font-semibold text-[11px] tracking-wide">
            <StatusIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{cfg.label}</span>
          </div>
          <p className="text-[10px] opacity-90 leading-snug">{cfg.advice}</p>
        </div>

        {/* Nearest Strike Card */}
        {analysis.nearest ? (
          <button
            onClick={() => onSelectStrike(analysis.nearest!.strike)}
            className="w-full text-left rounded-lg bg-slate-900/85 hover:bg-slate-800/85 border border-slate-800 px-2.5 py-2 transition-colors space-y-1"
            title="Klik untuk melihat detail sambaran terdekat"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-slate-400">
                Petir Terdekat
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                {formatRelativeAge(analysis.nearest.strike.timestampMs)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-mono font-bold text-[#FFD43B]">
                {analysis.nearest.distanceKm.toFixed(1)} km{' '}
                <span className="text-[11px] font-sans font-medium text-slate-200">
                  arah {analysis.direction?.label}
                </span>
              </span>
              <span className="text-[11px] font-mono text-sky-300">
                {formatIntensity(analysis.nearest.strike.intensityKA)}
              </span>
            </div>
            {analysis.thunderDelaySec !== null && (
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Volume2 className="w-3 h-3 text-violet-400 shrink-0" />
                Estimasi jeda suara guntur: <strong className="font-mono text-slate-200">~{analysis.thunderDelaySec} detik</strong>
              </div>
            )}
          </button>
        ) : null}

        {/* Concentric Ring Counters */}
        <div className="grid grid-cols-4 gap-1.5 text-center">
          {[
            { label: '≤10km', val: analysis.within10, color: 'text-rose-300' },
            { label: '≤25km', val: analysis.within25, color: 'text-amber-300' },
            { label: '≤50km', val: analysis.within50, color: 'text-sky-300' },
            { label: '≤100km', val: analysis.within100, color: 'text-slate-200' },
          ].map((r) => (
            <div
              key={r.label}
              className="rounded-lg bg-slate-900/75 border border-slate-800/80 py-1.5 px-1"
            >
              <div className="text-[9px] font-mono text-slate-400">{r.label}</div>
              <div className={`text-xs font-mono font-bold mt-0.5 ${r.val > 0 ? r.color : 'text-slate-500'}`}>
                {formatCompactNumber(r.val)}
              </div>
            </div>
          ))}
        </div>

        {/* Radius Slider + Rescan Button */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5 flex-1 text-[10px] text-slate-400">
            <span>Radius</span>
            <input
              type="range"
              min={25}
              max={100}
              step={25}
              value={Math.min(100, userLocation.radiusKm)}
              onChange={(e) => onUpdateRadius(Number(e.target.value))}
              className="lightning-slider flex-1"
            />
            <span className="font-mono text-sky-300 w-10 text-right">
              {userLocation.radiusKm}km
            </span>
          </div>

          <button
            disabled={scanning}
            onClick={onScanNearby}
            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[10px] font-medium flex items-center gap-1 shrink-0 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Scan...' : 'Refresh'}
          </button>
        </div>
      </div>
    </section>
  );
}
