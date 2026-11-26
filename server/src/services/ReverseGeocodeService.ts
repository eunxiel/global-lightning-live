import { LocationSearchResult, ReverseGeocodeResult } from '../types/lightning.js';
import { logger } from '../utils/logger.js';

const NOMINATIM_USER_AGENT = 'GlobalLightningLive/1.0 (meteorological-monitor)';
const MAX_CACHE_ENTRIES = 1000;

interface NominatimReverseResponse {
  display_name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    county?: string;
    state?: string;
    region?: string;
    country?: string;
    country_code?: string;
    sea?: string;
    ocean?: string;
  };
}

interface NominatimSearchItem {
  place_id: number;
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
  type?: string;
  address?: {
    country?: string;
  };
  boundingbox?: [string, string, string, string];
}

// Curated instant-match fallback catalog for major global cities, countries & Indonesian cities
// ONLY used for user-initiated search when Nominatim is unreachable (never fabricates reverse-geocoded strike data).
const BUILTIN_PLACES: LocationSearchResult[] = [
  { id: 'builtin-id', displayName: 'Indonesia', name: 'Indonesia', country: 'Indonesia', type: 'country', latitude: -2.5489, longitude: 118.0149 },
  { id: 'builtin-jkt', displayName: 'Jakarta, Indonesia', name: 'Jakarta', country: 'Indonesia', type: 'city', latitude: -6.2088, longitude: 106.8456 },
  { id: 'builtin-bgr', displayName: 'Bogor, West Java, Indonesia', name: 'Bogor', country: 'Indonesia', type: 'city', latitude: -6.5971, longitude: 106.806 },
  { id: 'builtin-bdg', displayName: 'Bandung, West Java, Indonesia', name: 'Bandung', country: 'Indonesia', type: 'city', latitude: -6.9175, longitude: 107.6191 },
  { id: 'builtin-sby', displayName: 'Surabaya, East Java, Indonesia', name: 'Surabaya', country: 'Indonesia', type: 'city', latitude: -7.2575, longitude: 112.7521 },
  { id: 'builtin-mdn', displayName: 'Medan, North Sumatra, Indonesia', name: 'Medan', country: 'Indonesia', type: 'city', latitude: 3.5952, longitude: 98.6722 },
  { id: 'builtin-dps', displayName: 'Denpasar, Bali, Indonesia', name: 'Denpasar', country: 'Indonesia', type: 'city', latitude: -8.6705, longitude: 115.2126 },
  { id: 'builtin-mks', displayName: 'Makassar, South Sulawesi, Indonesia', name: 'Makassar', country: 'Indonesia', type: 'city', latitude: -5.1477, longitude: 119.4327 },
  { id: 'builtin-bpn', displayName: 'Balikpapan, East Kalimantan, Indonesia', name: 'Balikpapan', country: 'Indonesia', type: 'city', latitude: -1.2379, longitude: 116.8529 },
  { id: 'builtin-plm', displayName: 'Palembang, South Sumatra, Indonesia', name: 'Palembang', country: 'Indonesia', type: 'city', latitude: -2.9761, longitude: 104.7754 },
  { id: 'builtin-sg', displayName: 'Singapore', name: 'Singapore', country: 'Singapore', type: 'city', latitude: 1.3521, longitude: 103.8198 },
  { id: 'builtin-kl', displayName: 'Kuala Lumpur, Malaysia', name: 'Kuala Lumpur', country: 'Malaysia', type: 'city', latitude: 3.139, longitude: 101.6869 },
  { id: 'builtin-kin', displayName: 'Kinshasa, Democratic Republic of the Congo', name: 'Kinshasa', country: 'DR Congo', type: 'city', latitude: -4.4419, longitude: 15.2663 },
  { id: 'builtin-mar', displayName: 'Maracaibo, Venezuela', name: 'Maracaibo', country: 'Venezuela', type: 'city', latitude: 10.6427, longitude: -71.6125 },
  { id: 'builtin-mia', displayName: 'Miami, Florida, United States', name: 'Miami', country: 'United States', type: 'city', latitude: 25.7617, longitude: -80.1918 },
  { id: 'builtin-lon', displayName: 'London, United Kingdom', name: 'London', country: 'United Kingdom', type: 'city', latitude: 51.5072, longitude: -0.1276 },
  { id: 'builtin-tok', displayName: 'Tokyo, Japan', name: 'Tokyo', country: 'Japan', type: 'city', latitude: 35.6762, longitude: 139.6503 },
  { id: 'builtin-drw', displayName: 'Darwin, Northern Territory, Australia', name: 'Darwin', country: 'Australia', type: 'city', latitude: -12.4634, longitude: 130.8456 },
  { id: 'builtin-sao', displayName: 'São Paulo, Brazil', name: 'São Paulo', country: 'Brazil', type: 'city', latitude: -23.5505, longitude: -46.6333 },
  { id: 'builtin-del', displayName: 'New Delhi, India', name: 'New Delhi', country: 'India', type: 'city', latitude: 28.6139, longitude: 77.209 },
];

export class ReverseGeocodeService {
  private reverseCache = new Map<string, ReverseGeocodeResult>();
  private searchCache = new Map<string, LocationSearchResult[]>();
  private lastNominatimCallMs = 0;

  private async throttleNominatim(): Promise<void> {
    const elapsed = Date.now() - this.lastNominatimCallMs;
    if (elapsed < 1050) {
      await new Promise((r) => setTimeout(r, 1050 - elapsed));
    }
    this.lastNominatimCallMs = Date.now();
  }

  async reverse(lat: number, lon: number): Promise<ReverseGeocodeResult> {
    const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    const cached = this.reverseCache.get(key);
    if (cached) return cached;

    try {
      await this.throttleNominatim();
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&zoom=10&accept-language=en`;
      const res = await fetch(url, {
        headers: { 'User-Agent': NOMINATIM_USER_AGENT },
        signal: AbortSignal.timeout(6000),
      });

      if (!res.ok) {
        throw new Error(`Nominatim HTTP ${res.status}`);
      }

      const data = (await res.json()) as NominatimReverseResponse;
      const addr = data.address ?? {};
      const nearestCity =
        addr.city ?? addr.town ?? addr.village ?? addr.municipality ?? addr.county ?? null;
      const region = addr.state ?? addr.region ?? addr.sea ?? addr.ocean ?? null;
      const country = addr.country ?? null;

      const result: ReverseGeocodeResult = {
        latitude: lat,
        longitude: lon,
        country,
        countryCode: addr.country_code ? addr.country_code.toUpperCase() : null,
        nearestCity,
        region,
        displayName: data.display_name ?? null,
        status: 'ok',
        provider: 'OpenStreetMap Nominatim',
      };

      if (this.reverseCache.size >= MAX_CACHE_ENTRIES) {
        const firstKey = this.reverseCache.keys().next().value;
        if (firstKey) this.reverseCache.delete(firstKey);
      }
      this.reverseCache.set(key, result);
      return result;
    } catch (err) {
      logger.warn('Reverse geocoding unavailable; returning honest null fields', {
        error: err instanceof Error ? err.message : String(err),
      });
      return {
        latitude: lat,
        longitude: lon,
        country: null,
        countryCode: null,
        nearestCity: null,
        region: null,
        displayName: null,
        status: 'unavailable',
        provider: 'OpenStreetMap Nominatim',
      };
    }
  }

  async search(query: string): Promise<LocationSearchResult[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    // Direct coordinate parsing: "lat, lon"
    const coordMatch = trimmed.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lon = Number(coordMatch[2]);
      if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
        return [
          {
            id: `coord-${lat}-${lon}`,
            displayName: `Coordinates (${lat.toFixed(4)}, ${lon.toFixed(4)})`,
            name: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
            country: null,
            type: 'coordinates',
            latitude: lat,
            longitude: lon,
          },
        ];
      }
    }

    const cacheKey = trimmed.toLowerCase();
    const cached = this.searchCache.get(cacheKey);
    if (cached) return cached;

    try {
      await this.throttleNominatim();
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&accept-language=en&q=${encodeURIComponent(trimmed)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': NOMINATIM_USER_AGENT },
        signal: AbortSignal.timeout(6000),
      });

      if (!res.ok) throw new Error(`Nominatim search HTTP ${res.status}`);

      const items = (await res.json()) as NominatimSearchItem[];
      const mapped: LocationSearchResult[] = items.map((item) => ({
        id: `nom-${item.place_id}`,
        displayName: item.display_name,
        name: item.name || item.display_name.split(',')[0],
        country: item.address?.country ?? null,
        type: item.type ?? 'place',
        latitude: Number(item.lat),
        longitude: Number(item.lon),
        bbox: item.boundingbox
          ? [
              Number(item.boundingbox[2]),
              Number(item.boundingbox[0]),
              Number(item.boundingbox[3]),
              Number(item.boundingbox[1]),
            ]
          : undefined,
      }));

      this.searchCache.set(cacheKey, mapped);
      return mapped;
    } catch {
      const q = trimmed.toLowerCase();
      return BUILTIN_PLACES.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.displayName.toLowerCase().includes(q) ||
          (p.country?.toLowerCase().includes(q) ?? false),
      ).slice(0, 6);
    }
  }
}
