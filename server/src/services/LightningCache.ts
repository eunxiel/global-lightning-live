import {
  BBox,
  GlobalStats,
  NormalizedStrike,
} from '../types/lightning.js';
import { haversineKm, isInBbox } from '../utils/geo.js';

const MAX_CACHE_SIZE = 25000;
const DEFAULT_RETENTION_MS = 24 * 60 * 60 * 1000; // 24 hours

export class LightningCache {
  private strikes = new Map<string, NormalizedStrike>();
  private retentionMs: number;

  constructor(retentionMs = DEFAULT_RETENTION_MS) {
    this.retentionMs = retentionMs;
  }

  clear(): void {
    this.strikes.clear();
  }

  size(): number {
    return this.strikes.size;
  }

  /**
   * Inserts strikes while deduplicating by unique strike ID.
   * Returns only newly inserted strikes.
   */
  upsertMany(incoming: NormalizedStrike[]): NormalizedStrike[] {
    const inserted: NormalizedStrike[] = [];
    for (const strike of incoming) {
      if (!this.strikes.has(strike.id)) {
        this.strikes.set(strike.id, strike);
        inserted.push(strike);
      }
    }
    this.enforceMaxCapacity();
    return inserted;
  }

  /**
   * Removes expired observations older than retention window.
   */
  pruneExpired(nowMs = Date.now()): number {
    const cutoff = nowMs - this.retentionMs;
    let removed = 0;
    for (const [id, strike] of this.strikes) {
      if (strike.timestampMs < cutoff) {
        this.strikes.delete(id);
        removed++;
      }
    }
    return removed;
  }

  private enforceMaxCapacity(): void {
    if (this.strikes.size <= MAX_CACHE_SIZE) return;
    // Evict oldest strikes first
    const sorted = Array.from(this.strikes.values()).sort(
      (a, b) => a.timestampMs - b.timestampMs,
    );
    const toRemove = this.strikes.size - MAX_CACHE_SIZE;
    for (let i = 0; i < toRemove; i++) {
      this.strikes.delete(sorted[i].id);
    }
  }

  query(options: {
    fromMs?: number;
    toMs?: number;
    bbox?: BBox;
    lat?: number;
    lon?: number;
    radiusKm?: number;
    limit?: number;
  } = {}): NormalizedStrike[] {
    const results: NormalizedStrike[] = [];
    for (const strike of this.strikes.values()) {
      if (options.fromMs !== undefined && strike.timestampMs < options.fromMs) continue;
      if (options.toMs !== undefined && strike.timestampMs > options.toMs) continue;
      if (options.bbox && !isInBbox(strike.latitude, strike.longitude, options.bbox)) continue;
      if (
        options.lat !== undefined &&
        options.lon !== undefined &&
        options.radiusKm !== undefined
      ) {
        if (haversineKm(options.lat, options.lon, strike.latitude, strike.longitude) > options.radiusKm) {
          continue;
        }
      }
      results.push(strike);
    }

    results.sort((a, b) => b.timestampMs - a.timestampMs);
    if (options.limit && results.length > options.limit) {
      return results.slice(0, options.limit);
    }
    return results;
  }

  computeStats(options: {
    coverageLabel: string;
    isDemo: boolean;
    nowMs?: number;
  }): GlobalStats {
    const now = options.nowMs ?? Date.now();
    const t5m = now - 5 * 60 * 1000;
    const t15m = now - 15 * 60 * 1000;
    const t30m = now - 30 * 60 * 1000;
    const t1h = now - 60 * 60 * 1000;
    const t3h = now - 3 * 60 * 60 * 1000;

    let total = 0;
    let last5m = 0;
    let last15m = 0;
    let last30m = 0;
    let last1h = 0;
    let last3h = 0;
    let oldestMs = Infinity;

    let strongest: NormalizedStrike | null = null;
    let strongestAbs = -1;
    let latest: NormalizedStrike | null = null;
    const regionCounts = new Map<string, number>();

    for (const s of this.strikes.values()) {
      total++;
      if (s.timestampMs < oldestMs) oldestMs = s.timestampMs;
      if (s.timestampMs >= t5m) last5m++;
      if (s.timestampMs >= t15m) last15m++;
      if (s.timestampMs >= t30m) last30m++;
      if (s.timestampMs >= t1h) last1h++;
      if (s.timestampMs >= t3h) last3h++;

      if (s.intensityKA !== null) {
        const absVal = Math.abs(s.intensityKA);
        if (absVal > strongestAbs) {
          strongestAbs = absVal;
          strongest = s;
        }
      }

      if (!latest || s.timestampMs > latest.timestampMs) {
        latest = s;
      }

      // Count active regions from the most recent hour (or all cached if fewer)
      if (s.timestampMs >= t1h) {
        regionCounts.set(s.regionHint, (regionCounts.get(s.regionHint) ?? 0) + 1);
      }
    }

    if (regionCounts.size === 0 && total > 0) {
      for (const s of this.strikes.values()) {
        regionCounts.set(s.regionHint, (regionCounts.get(s.regionHint) ?? 0) + 1);
      }
    }

    let mostActiveRegion: { name: string; count: number } | null = null;
    for (const [name, count] of regionCounts.entries()) {
      if (!mostActiveRegion || count > mostActiveRegion.count) {
        mostActiveRegion = { name, count };
      }
    }

    const spanHours =
      total > 0 && Number.isFinite(oldestMs)
        ? Math.max(0.1, (now - oldestMs) / (60 * 60 * 1000))
        : 0;
    const timePeriodLabel =
      total === 0
        ? 'No observations cached'
        : spanHours >= 1
          ? `Cached window (last ${spanHours.toFixed(1)}h)`
          : `Cached window (last ${Math.max(1, Math.round(spanHours * 60))}m)`;

    return {
      total,
      last5m,
      last15m,
      last30m,
      last1h,
      last3h,
      strongestStrike:
        strongest && strongest.intensityKA !== null
          ? {
              id: strongest.id,
              intensityKA: strongest.intensityKA,
              polarity: strongest.polarity,
              latitude: strongest.latitude,
              longitude: strongest.longitude,
              regionHint: strongest.regionHint,
              detectedAtISO: strongest.detectedAtISO,
            }
          : null,
      mostActiveRegion,
      latestStrike: latest
        ? {
            id: latest.id,
            latitude: latest.latitude,
            longitude: latest.longitude,
            regionHint: latest.regionHint,
            detectedAtISO: latest.detectedAtISO,
            timestampMs: latest.timestampMs,
            polarity: latest.polarity,
            intensityKA: latest.intensityKA,
          }
        : null,
      timePeriodLabel,
      coverageLabel: options.coverageLabel,
      isDemo: options.isDemo,
      computedAtISO: new Date(now).toISOString(),
    };
  }
}
