import { BBox } from '../types/lightning.js';

const EARTH_RADIUS_KM = 6371.0088;

export function isValidCoordinate(lat: unknown, lon: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isInBbox(lat: number, lon: number, bbox: BBox): boolean {
  const latOk = lat >= bbox.south && lat <= bbox.north;
  if (!latOk) return false;
  if (bbox.west <= bbox.east) {
    return lon >= bbox.west && lon <= bbox.east;
  }
  // Antimeridian crossing
  return lon >= bbox.west || lon <= bbox.east;
}

interface RegionBox {
  name: string;
  south: number;
  north: number;
  west: number;
  east: number;
}

// Ordered from specific (Indonesia & key hotspots) to broader continental regions
const REGION_BOXES: RegionBox[] = [
  { name: 'Java & Bali, Indonesia', south: -9.2, north: -5.4, west: 105.0, east: 116.0 },
  { name: 'Sumatra, Indonesia', south: -6.2, north: 6.0, west: 95.0, east: 106.5 },
  { name: 'Kalimantan, Indonesia', south: -4.5, north: 5.0, west: 108.5, east: 119.0 },
  { name: 'Sulawesi, Indonesia', south: -6.2, north: 2.2, west: 118.5, east: 125.5 },
  { name: 'Maluku & Papua, Indonesia', south: -9.5, north: 2.5, west: 125.5, east: 141.1 },
  { name: 'Nusa Tenggara, Indonesia', south: -11.0, north: -7.5, west: 116.0, east: 125.5 },
  { name: 'Maritime Southeast Asia', south: -11.0, north: 21.0, west: 92.0, east: 130.0 },
  { name: 'South Asia & Bay of Bengal', south: 5.0, north: 35.0, west: 66.0, east: 96.0 },
  { name: 'East Asia', south: 18.0, north: 50.0, west: 96.0, east: 148.0 },
  { name: 'Northern Australia', south: -25.0, north: -9.5, west: 112.0, east: 154.0 },
  { name: 'Oceania & Australia', south: -48.0, north: -9.5, west: 110.0, east: 180.0 },
  { name: 'Congo Basin, Central Africa', south: -12.0, north: 10.0, west: 8.0, east: 36.0 },
  { name: 'West Africa', south: 3.0, north: 20.0, west: -18.0, east: 15.0 },
  { name: 'Southern Africa', south: -36.0, north: -12.0, west: 10.0, east: 42.0 },
  { name: 'Europe & Mediterranean', south: 35.0, north: 70.0, west: -12.0, east: 45.0 },
  { name: 'Middle East', south: 12.0, north: 40.0, west: 34.0, east: 65.0 },
  { name: 'Lake Maracaibo & Northern South America', south: -5.0, north: 13.0, west: -80.0, east: -50.0 },
  { name: 'Amazon Basin, South America', south: -18.0, north: 5.0, west: -78.0, east: -44.0 },
  { name: 'Paraná & Southern South America', south: -45.0, north: -18.0, west: -75.0, east: -34.0 },
  { name: 'Central America & Caribbean', south: 7.0, north: 25.0, west: -96.0, east: -59.0 },
  { name: 'US Gulf & Southeast', south: 24.0, north: 37.0, west: -99.0, east: -75.0 },
  { name: 'North America', south: 24.0, north: 70.0, west: -168.0, east: -52.0 },
];

export function classifyRegion(lat: number, lon: number): string {
  for (const box of REGION_BOXES) {
    if (lat >= box.south && lat <= box.north && lon >= box.west && lon <= box.east) {
      return box.name;
    }
  }
  if (lon >= -180 && lon <= -70) return 'Eastern Pacific / Americas';
  if (lon > -70 && lon <= 20) return 'Atlantic Ocean';
  if (lon > 20 && lon <= 110) return 'Indian Ocean';
  return 'Western Pacific';
}
