const EARTH_RADIUS_KM = 6371.0088;

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Generates a GeoJSON Polygon approximating a geographic search boundary ring.
 * Used exclusively to visualize the user's configured location search radius (NOT a lightning marker).
 */
export function buildRadiusPolygon(
  lat: number,
  lon: number,
  radiusKm: number,
  steps = 72,
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const coords: [number, number][] = [];
  const angularDistance = radiusKm / EARTH_RADIUS_KM;
  const latRad = (lat * Math.PI) / 180;
  const lonRad = (lon * Math.PI) / 180;

  for (let i = 0; i <= steps; i++) {
    const bearing = (2 * Math.PI * i) / steps;
    const destLat = Math.asin(
      Math.sin(latRad) * Math.cos(angularDistance) +
        Math.cos(latRad) * Math.sin(angularDistance) * Math.cos(bearing),
    );
    const destLon =
      lonRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(latRad),
        Math.cos(angularDistance) - Math.sin(latRad) * Math.sin(destLat),
      );
    coords.push([(destLon * 180) / Math.PI, (destLat * 180) / Math.PI]);
  }

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { radiusKm },
        geometry: {
          type: 'Polygon',
          coordinates: [coords],
        },
      },
    ],
  };
}

export function buildUserSafetyRings(
  lat: number,
  lon: number,
  outerRadiusKm: number,
): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  const radii = [
    { km: 10, tier: 'danger' },
    { km: 25, tier: 'warning' },
    { km: Math.max(50, outerRadiusKm), tier: 'advisory' },
  ];

  const features: GeoJSON.Feature<GeoJSON.Polygon>[] = radii.map(({ km, tier }) => {
    const poly = buildRadiusPolygon(lat, lon, km, 64).features[0];
    return {
      ...poly,
      properties: { radiusKm: km, tier },
    };
  });

  return { type: 'FeatureCollection', features };
}

export function getCompassDirection(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
): { degrees: number; label: string; short: string } {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const dLon = toRad(toLon - fromLon);
  const y = Math.sin(dLon) * Math.cos(toRad(toLat));
  const x =
    Math.cos(toRad(fromLat)) * Math.sin(toRad(toLat)) -
    Math.sin(toRad(fromLat)) * Math.cos(toRad(toLat)) * Math.cos(dLon);
  const degrees = (toDeg(Math.atan2(y, x)) + 360) % 360;

  const directions = [
    { label: 'Utara', short: 'U' },
    { label: 'Timur Laut', short: 'TL' },
    { label: 'Timur', short: 'T' },
    { label: 'Tenggara', short: 'TG' },
    { label: 'Selatan', short: 'S' },
    { label: 'Barat Daya', short: 'BD' },
    { label: 'Barat', short: 'B' },
    { label: 'Barat Laut', short: 'BL' },
  ];
  const idx = Math.round(degrees / 45) % 8;
  return { degrees: Math.round(degrees), ...directions[idx] };
}
