import { useEffect, useRef, useState } from 'react';
import { Compass, Globe, Loader2, MapPin, Search, X } from 'lucide-react';
import { ActiveLocationFocus, LocationSearchResult } from '../types/lightning';
import { formatCompactNumber, formatCoordinates } from '../utils/format';

interface LocationSearchModalProps {
  open: boolean;
  defaultRadiusKm: number;
  onClose: () => void;
  onSelectLocation: (loc: ActiveLocationFocus) => void;
}

const QUICK_LOCATIONS: LocationSearchResult[] = [
  { id: 'q-id', displayName: 'Indonesia (Archipelago)', name: 'Indonesia', country: 'Indonesia', type: 'country', latitude: -2.5, longitude: 117.5 },
  { id: 'q-bgr', displayName: 'Bogor & West Java, Indonesia', name: 'Bogor', country: 'Indonesia', type: 'city', latitude: -6.5971, longitude: 106.806 },
  { id: 'q-jkt', displayName: 'Jakarta, Indonesia', name: 'Jakarta', country: 'Indonesia', type: 'city', latitude: -6.2088, longitude: 106.8456 },
  { id: 'q-sby', displayName: 'Surabaya, East Java, Indonesia', name: 'Surabaya', country: 'Indonesia', type: 'city', latitude: -7.2575, longitude: 112.7521 },
  { id: 'q-congo', displayName: 'Congo Basin, DR Congo', name: 'Congo Basin', country: 'DR Congo', type: 'region', latitude: -1.4, longitude: 24.5 },
  { id: 'q-maracaibo', displayName: 'Lake Maracaibo, Venezuela', name: 'Lake Maracaibo', country: 'Venezuela', type: 'region', latitude: 9.45, longitude: -71.75 },
  { id: 'q-florida', displayName: 'Tampa / Central Florida, USA', name: 'Florida', country: 'United States', type: 'region', latitude: 27.95, longitude: -82.45 },
  { id: 'q-darwin', displayName: 'Darwin, Northern Territory, Australia', name: 'Darwin', country: 'Australia', type: 'city', latitude: -12.4634, longitude: 130.8456 },
];

export function LocationSearchModal({
  open,
  defaultRadiusKm,
  onClose,
  onSelectLocation,
}: LocationSearchModalProps) {
  const [query, setQuery] = useState('');
  const [radiusKm, setRadiusKm] = useState(defaultRadiusKm);
  const [results, setResults] = useState<LocationSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/geocode/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { results: LocationSearchResult[] };
          setResults(data.results ?? []);
        }
      } catch {
        // aborted or failed
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  if (!open) return null;

  const displayedList = query.trim().length >= 2 ? results : QUICK_LOCATIONS;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-24 px-3"
      onClick={onClose}
    >
      <div
        className="glass-panel-strong rounded-2xl w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center gap-2.5">
          {loading ? (
            <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-sky-400 shrink-0" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search country, city, region, or lat, lon (e.g. -6.59, 106.80)..."
            className="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Configurable Search Radius */}
        <div className="px-4 py-2.5 bg-slate-900/60 border-b border-slate-800/70 flex items-center justify-between gap-4 text-xs">
          <span className="text-slate-400 shrink-0">Monitoring Radius</span>
          <input
            type="range"
            min={25}
            max={500}
            step={25}
            value={radiusKm}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
            className="lightning-slider flex-1"
          />
          <span className="font-mono font-semibold text-sky-300 w-16 text-right">
            {radiusKm} km
          </span>
        </div>

        {/* Results */}
        <div className="max-h-72 overflow-y-auto p-2 space-y-0.5">
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {query.trim().length >= 2 ? 'Search Results' : 'Quick Global & Indonesia Hotspots'}
          </div>

          {displayedList.length === 0 && !loading && (
            <div className="px-3 py-6 text-center text-xs text-slate-400">
              No matching locations found. Try a city name or coordinates like{' '}
              <code className="font-mono text-sky-300">-6.2088, 106.8456</code>.
            </div>
          )}

          {displayedList.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                onSelectLocation({
                  name: item.name,
                  displayName: item.displayName,
                  latitude: item.latitude,
                  longitude: item.longitude,
                  radiusKm,
                });
                onClose();
              }}
              className="w-full px-3 py-2 rounded-xl hover:bg-slate-800/70 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-[#FFD43B] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-100 truncate">
                    {item.name}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {item.displayName}
                  </div>
                </div>
              </div>
              <span className="text-[10px] font-mono text-slate-500 shrink-0">
                {item.latitude.toFixed(2)}, {item.longitude.toFixed(2)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface ActiveLocationBadgeProps {
  location: ActiveLocationFocus;
  nearbyStrikeCount: number;
  onUpdateRadius: (radiusKm: number) => void;
  onReturnGlobal: () => void;
}

export function ActiveLocationBadge({
  location,
  nearbyStrikeCount,
  onUpdateRadius,
  onReturnGlobal,
}: ActiveLocationBadgeProps) {
  return (
    <div className="fixed bottom-[118px] sm:bottom-[104px] left-3 z-20 pointer-events-auto max-w-[310px] w-[calc(100%-70px)]">
      <div className="glass-panel-strong rounded-xl p-3 border-sky-400/35 space-y-2 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sky-300 font-semibold text-xs truncate">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{location.name}</span>
            </div>
            <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1 mt-0.5">
              <Compass className="w-3 h-3 shrink-0" />
              {formatCoordinates(location.latitude, location.longitude)}
            </div>
          </div>

          <button
            onClick={onReturnGlobal}
            className="px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-[10px] text-slate-200 flex items-center gap-1 shrink-0 transition-colors"
            title="Return to global view"
          >
            <Globe className="w-3 h-3 text-sky-400" />
            Global
          </button>
        </div>

        <div className="flex items-center justify-between bg-slate-900/80 rounded-lg px-2.5 py-1.5 border border-slate-800/80">
          <span className="text-[11px] text-slate-400">
            Strikes within {location.radiusKm} km
          </span>
          <span className="font-mono font-bold text-[#FFD43B] text-sm">
            {formatCompactNumber(nearbyStrikeCount)}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[10px] text-slate-400">
          <span>Radius</span>
          <input
            type="range"
            min={25}
            max={500}
            step={25}
            value={location.radiusKm}
            onChange={(e) => onUpdateRadius(Number(e.target.value))}
            className="lightning-slider flex-1"
          />
          <span className="font-mono text-sky-300 w-11 text-right">{location.radiusKm} km</span>
        </div>
      </div>
    </div>
  );
}
