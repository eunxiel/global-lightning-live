import { BBox } from '../types/lightning.js';

export interface GridPoint {
  id: string;
  label: string;
  lat: number;
  lon: number;
  radiusKm: number;
}

/**
 * 36 strategically spaced 100 km-radius monitoring centers covering the entire
 * Indonesian archipelago from Sumatra (Aceh) to Papua (Merauke).
 * Each circle covers ~200 km diameter (~1.8 deg), ensuring high real-time detection
 * coverage across all major islands using Xweather /lightning/closest.
 */
export const INDONESIA_GRID_36: GridPoint[] = [
  // Sumatra (8 zones)
  { id: 'sum-aceh', label: 'Aceh', lat: 4.9, lon: 96.3, radiusKm: 100 },
  { id: 'sum-medan', label: 'North Sumatra', lat: 3.1, lon: 98.7, radiusKm: 100 },
  { id: 'sum-sibolga', label: 'Tapanuli & Nias', lat: 1.5, lon: 99.1, radiusKm: 100 },
  { id: 'sum-riau', label: 'Riau & Pekanbaru', lat: 0.5, lon: 101.5, radiusKm: 100 },
  { id: 'sum-padang', label: 'West Sumatra', lat: -0.9, lon: 100.4, radiusKm: 100 },
  { id: 'sum-jambi', label: 'Jambi & Bengkulu', lat: -2.0, lon: 102.7, radiusKm: 100 },
  { id: 'sum-palembang', label: 'South Sumatra', lat: -3.2, lon: 104.5, radiusKm: 100 },
  { id: 'sum-lampung', label: 'Lampung & Sunda Strait', lat: -5.1, lon: 105.1, radiusKm: 100 },

  // Java, Bali & Lombok (6 zones — seamless island-wide coverage)
  { id: 'jav-west', label: 'Jabodetabek & Bogor', lat: -6.4, lon: 106.8, radiusKm: 100 },
  { id: 'jav-bandung', label: 'West Java / Bandung', lat: -6.9, lon: 108.1, radiusKm: 100 },
  { id: 'jav-central', label: 'Central Java & DIY', lat: -7.3, lon: 110.2, radiusKm: 100 },
  { id: 'jav-east', label: 'East Java & Surabaya', lat: -7.5, lon: 112.4, radiusKm: 100 },
  { id: 'jav-bali', label: 'East Tip Java & Bali', lat: -8.3, lon: 114.8, radiusKm: 100 },
  { id: 'ntb-lombok', label: 'Lombok & Sumbawa', lat: -8.6, lon: 117.1, radiusKm: 100 },

  // Kalimantan (7 zones)
  { id: 'kal-pontianak', label: 'West Kalimantan', lat: 0.1, lon: 109.7, radiusKm: 100 },
  { id: 'kal-sintang', label: 'Kapuas / Interior West Kal', lat: 0.2, lon: 112.1, radiusKm: 100 },
  { id: 'kal-ketapang', label: 'Southwest Kalimantan', lat: -2.0, lon: 111.1, radiusKm: 100 },
  { id: 'kal-palangkaraya', label: 'Central Kalimantan', lat: -1.6, lon: 113.8, radiusKm: 100 },
  { id: 'kal-banjarmasin', label: 'South Kalimantan', lat: -3.1, lon: 115.3, radiusKm: 100 },
  { id: 'kal-balikpapan', label: 'East Kalimantan', lat: -0.6, lon: 116.8, radiusKm: 100 },
  { id: 'kal-kaltara', label: 'North Kalimantan', lat: 2.7, lon: 116.8, radiusKm: 100 },

  // Sulawesi (5 zones)
  { id: 'sul-makassar', label: 'South Sulawesi', lat: -4.8, lon: 119.7, radiusKm: 100 },
  { id: 'sul-mamuju', label: 'West & Central Sulawesi', lat: -2.4, lon: 119.8, radiusKm: 100 },
  { id: 'sul-palu', label: 'Palu & Poso', lat: -1.0, lon: 120.7, radiusKm: 100 },
  { id: 'sul-kendari', label: 'Southeast Sulawesi', lat: -3.8, lon: 122.1, radiusKm: 100 },
  { id: 'sul-manado', label: 'North Sulawesi & Gorontalo', lat: 1.0, lon: 124.2, radiusKm: 100 },

  // Nusa Tenggara & Maluku (4 zones)
  { id: 'ntt-flores', label: 'Flores & Sumba', lat: -8.9, lon: 120.7, radiusKm: 100 },
  { id: 'ntt-kupang', label: 'Timor & Kupang', lat: -9.8, lon: 124.0, radiusKm: 100 },
  { id: 'mal-ambon', label: 'Ambon & Seram', lat: -3.3, lon: 128.8, radiusKm: 100 },
  { id: 'mal-halmahera', label: 'North Maluku & Halmahera', lat: 0.8, lon: 127.8, radiusKm: 100 },

  // Papua (6 zones)
  { id: 'pap-sorong', label: 'Sorong & West Papua', lat: -1.1, lon: 131.8, radiusKm: 100 },
  { id: 'pap-manokwari', label: 'Manokwari & Bird Head', lat: -1.5, lon: 134.1, radiusKm: 100 },
  { id: 'pap-nabire', label: 'Nabire & Timika', lat: -3.9, lon: 136.4, radiusKm: 100 },
  { id: 'pap-wamena', label: 'Papua Central Highlands', lat: -4.2, lon: 138.8, radiusKm: 100 },
  { id: 'pap-jayapura', label: 'Jayapura & North Papua', lat: -2.6, lon: 140.1, radiusKm: 100 },
  { id: 'pap-merauke', label: 'South Papua & Merauke', lat: -7.5, lon: 139.8, radiusKm: 100 },
];

/**
 * Generates up to 9 evenly distributed 100 km scan points inside any viewport bounding box.
 */
export function buildViewportScanPoints(bbox: BBox): GridPoint[] {
  const latSpan = Math.max(0.5, Math.min(40, bbox.north - bbox.south));
  const lonSpan = Math.max(0.5, Math.min(60, bbox.east - bbox.west));
  const centerLat = (bbox.north + bbox.south) / 2;
  const centerLon = (bbox.east + bbox.west) / 2;

  const cols = lonSpan > 4.5 ? 3 : lonSpan > 2 ? 2 : 1;
  const rows = latSpan > 4.5 ? 3 : latSpan > 2 ? 2 : 1;

  const pts: GridPoint[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const latFrac = rows === 1 ? 0.5 : (r + 0.5) / rows;
      const lonFrac = cols === 1 ? 0.5 : (c + 0.5) / cols;
      const lat = Math.max(-85, Math.min(85, centerLat - latSpan / 2 + latSpan * latFrac));
      const lon = Math.max(-180, Math.min(180, centerLon - lonSpan / 2 + lonSpan * lonFrac));
      pts.push({
        id: `vp-${r}-${c}`,
        label: `Viewport (${lat.toFixed(1)}, ${lon.toFixed(1)})`,
        lat: Number(lat.toFixed(3)),
        lon: Number(lon.toFixed(3)),
        radiusKm: 100,
      });
    }
  }
  return pts;
}
