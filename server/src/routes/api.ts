import { Router } from 'express';
import { LightningDataService } from '../services/LightningDataService.js';
import { ReverseGeocodeService } from '../services/ReverseGeocodeService.js';
import { isValidCoordinate } from '../utils/geo.js';

export function createApiRouter(
  dataService: LightningDataService,
  geocodeService: ReverseGeocodeService,
): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'global-lightning-live',
      uptimeSec: Math.round(process.uptime()),
      timestampISO: new Date().toISOString(),
    });
  });

  router.get('/status', (_req, res) => {
    res.json({
      status: dataService.getStatus(),
      stats: dataService.getStats(),
    });
  });

  router.get('/stats', (_req, res) => {
    res.json(dataService.getStats());
  });

  router.get('/strikes', (req, res) => {
    const fromMs = req.query.fromMs ? Number(req.query.fromMs) : undefined;
    const toMs = req.query.toMs ? Number(req.query.toMs) : undefined;
    const limit = req.query.limit ? Math.min(15000, Math.max(1, Number(req.query.limit))) : 8000;
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    const lon = req.query.lon !== undefined ? Number(req.query.lon) : undefined;
    const radiusKm = req.query.radiusKm !== undefined ? Number(req.query.radiusKm) : undefined;

    let bbox;
    if (typeof req.query.bbox === 'string') {
      const parts = req.query.bbox.split(',').map(Number);
      if (parts.length === 4 && parts.every(Number.isFinite)) {
        bbox = { west: parts[0], south: parts[1], east: parts[2], north: parts[3] };
      }
    }

    const strikes = dataService.getStrikes({
      fromMs: Number.isFinite(fromMs) ? fromMs : undefined,
      toMs: Number.isFinite(toMs) ? toMs : undefined,
      bbox,
      lat: Number.isFinite(lat) ? lat : undefined,
      lon: Number.isFinite(lon) ? lon : undefined,
      radiusKm: Number.isFinite(radiusKm) ? radiusKm : undefined,
      limit,
    });

    const format = String(req.query.format ?? 'json').toLowerCase();
    if (format === 'geojson') {
      return res.json({
        type: 'FeatureCollection',
        metadata: {
          count: strikes.length,
          status: dataService.getStatus().connectionState,
          isDemo: dataService.getStatus().isDemoMode,
        },
        features: strikes.map((s) => ({
          type: 'Feature',
          id: s.id,
          geometry: {
            type: 'Point',
            coordinates: [s.longitude, s.latitude],
          },
          properties: s,
        })),
      });
    }

    return res.json({
      count: strikes.length,
      isDemo: dataService.getStatus().isDemoMode,
      strikes,
    });
  });

  router.post('/provider/verify', async (_req, res) => {
    const verification = await dataService.verifyXweather();
    res.json({
      verification,
      status: dataService.getStatus(),
    });
  });

  router.post('/mode', async (req, res) => {
    try {
      const demo = Boolean(req.body?.demo);
      const status = await dataService.setDemoMode(demo);
      res.json({ status, stats: dataService.getStats() });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to switch mode',
      });
    }
  });

  router.post('/focus', async (req, res) => {
    const lat = Number(req.body?.lat);
    const lon = Number(req.body?.lon);
    const radiusKm = req.body?.radiusKm !== undefined ? Number(req.body.radiusKm) : undefined;
    if (!isValidCoordinate(lat, lon)) {
      return res.status(400).json({ error: 'Invalid coordinates' });
    }
    await dataService.setMonitoringFocus(lat, lon, radiusKm);
    return res.json({
      ok: true,
      status: dataService.getStatus(),
      stats: dataService.getStats(),
    });
  });

  // Full 36-zone Indonesia archipelago sweep (Sumatra -> Papua)
  router.post('/scan-indonesia', async (_req, res) => {
    try {
      const result = await dataService.scanFullIndonesia();
      return res.json({ ok: true, ...result, status: dataService.getStatus(), stats: dataService.getStats() });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to scan Indonesia regions',
      });
    }
  });

  // On-demand 9-point scan of any current map viewport worldwide
  router.post('/scan-viewport', async (req, res) => {
    try {
      const west = Number(req.body?.west);
      const south = Number(req.body?.south);
      const east = Number(req.body?.east);
      const north = Number(req.body?.north);
      if (![west, south, east, north].every(Number.isFinite)) {
        return res.status(400).json({ error: 'Invalid viewport bbox' });
      }
      const result = await dataService.scanViewport({ west, south, east, north });
      return res.json({ ok: true, ...result, status: dataService.getStatus(), stats: dataService.getStats() });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to scan current viewport',
      });
    }
  });

  router.get('/geocode/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!isValidCoordinate(lat, lon)) {
      return res.status(400).json({ error: 'Invalid lat/lon query parameters' });
    }
    const result = await geocodeService.reverse(lat, lon);
    return res.json(result);
  });

  router.get('/geocode/search', async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) {
      return res.json({ results: [] });
    }
    const results = await geocodeService.search(q);
    return res.json({ results });
  });

  return router;
}
