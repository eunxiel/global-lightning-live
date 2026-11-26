import { EventEmitter } from 'node:events';
import { env, hasXweatherCredentials } from '../config/env.js';
import { DemoTestProvider } from '../providers/DemoTestProvider.js';
import { XweatherProvider } from '../providers/XweatherProvider.js';
import {
  ApiUsageMetrics,
  BBox,
  ConnectionState,
  GlobalStats,
  NormalizedStrike,
  ProviderVerificationResult,
  SystemStatus,
} from '../types/lightning.js';
import { logger } from '../utils/logger.js';
import {
  buildViewportScanPoints,
  GridPoint,
  INDONESIA_GRID_36,
} from '../utils/indonesiaGrid.js';
import { LightningCache } from './LightningCache.js';

export interface DataUpdateEvent {
  inserted: NormalizedStrike[];
  removedCount: number;
  status: SystemStatus;
  stats: GlobalStats;
}

export class LightningDataService extends EventEmitter {
  private readonly xweather = new XweatherProvider();
  private readonly demoProvider = new DemoTestProvider();
  private readonly cache = new LightningCache();

  private connectionState: ConnectionState = 'CONNECTING';
  private isDemoMode = false;
  private lastUpdateMs: number | null = null;
  private pollTimer: NodeJS.Timeout | null = null;
  private cleanupTimer: NodeJS.Timeout | null = null;
  private backoffMs = 0;
  private activeClients = 0;

  // Regional focus used when user explicitly picks a location or GPS
  private focusLat = env.defaultMonitorLat;
  private focusLon = env.defaultMonitorLon;
  private focusRadiusKm = env.defaultMonitorRadiusKm;
  private hasExplicitUserFocus = false;
  private activeViewportBbox: BBox | null = null;
  private pollingPausedIdle = false;
  private sweepCursor = 0;
  private sweepInProgress = false;

  private apiUsage: ApiUsageMetrics = {
    totalRequests: 0,
    failedRequests: 0,
    totalTokensConsumed: 0,
    lastRateLimitMinute: null,
    lastCostTokens: null,
    lastCostMultiplier: null,
    lastRequestAtISO: null,
    lastError: null,
  };

  async start(): Promise<void> {
    this.connectionState = 'CONNECTING';
    const verification = await this.xweather.verify();

    if (verification.ok) {
      this.isDemoMode = false;
      logger.info('Starting real-time Xweather polling', {
        entitlement: verification.entitlement,
        mode: verification.supportsWithin ? 'enterprise-within' : 'indonesia-36-zone-sweep',
      });
      if (verification.supportsWithin) {
        await this.pollXweatherOnce();
      } else {
        // Warm cache immediately with full 36-zone Indonesia sweep in the background so server starts instantly
        void this.scanFullIndonesia().then(() => this.schedulePolling());
      }
      if (verification.supportsWithin) {
        this.schedulePolling();
      }
    } else if (env.allowUiTestDemo && env.autoEnableUiTestDemo) {
      logger.warn('Xweather Lightning API unavailable; activating explicitly labeled UI Test Demo Mode', {
        reason: verification.errorCode,
      });
      this.activateDemoMode();
    } else {
      this.isDemoMode = false;
      this.connectionState = verification.errorCode === 'network_error' ? 'OFFLINE' : 'API_ERROR';
      this.emitStatusChange();
    }

    this.cleanupTimer = setInterval(() => {
      const removed = this.cache.pruneExpired();
      if (removed > 0) {
        logger.debug('Pruned expired lightning strikes from cache', { removed });
      }
      this.evaluateDelayedState();
    }, 30000);
  }

  stop(): void {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  setActiveClients(count: number): void {
    const prev = this.activeClients;
    this.activeClients = count;
    if (!this.isDemoMode && this.xweather.getLastVerification().ok) {
      if (prev === 0 && count > 0) {
        this.pollingPausedIdle = false;
        logger.info('Browser client connected; resuming live Xweather polling');
        void this.pollXweatherOnce().then(() => this.schedulePolling());
      } else if (count === 0) {
        this.pollingPausedIdle = true;
        if (this.pollTimer) {
          clearTimeout(this.pollTimer);
          this.pollTimer = null;
        }
        logger.info('No active browser clients; pausing Xweather polling to conserve API tokens');
      }
    }
  }

  async setMonitoringFocus(lat: number, lon: number, radiusKm?: number): Promise<void> {
    this.focusLat = lat;
    this.focusLon = lon;
    this.hasExplicitUserFocus = true;
    if (radiusKm !== undefined) {
      const maxCap = this.xweather.getEntitlement() === 'enterprise' ? 500 : 100;
      this.focusRadiusKm = Math.min(maxCap, Math.max(10, radiusKm));
    }
    if (!this.isDemoMode && this.xweather.getLastVerification().ok) {
      await this.pollSinglePoint(this.focusLat, this.focusLon, this.focusRadiusKm);
    }
  }

  setViewportBbox(bbox: BBox | null): void {
    this.activeViewportBbox = bbox;
  }

  async verifyXweather(): Promise<ProviderVerificationResult> {
    const verification = await this.xweather.verify();
    if (verification.ok && !this.isDemoMode) {
      this.backoffMs = 0;
      await this.pollXweatherOnce();
      this.schedulePolling();
    } else if (!verification.ok && !this.isDemoMode) {
      this.connectionState = verification.errorCode === 'network_error' ? 'OFFLINE' : 'API_ERROR';
      this.emitStatusChange();
    }
    return verification;
  }

  async setDemoMode(enable: boolean): Promise<SystemStatus> {
    if (enable) {
      if (!env.allowUiTestDemo) {
        throw new Error('UI Test Demo Mode is disabled by server configuration');
      }
      this.activateDemoMode();
      return this.getStatus();
    }

    // Switch back to real Xweather mode
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    this.isDemoMode = false;
    this.cache.clear();
    this.lastUpdateMs = null;
    this.connectionState = 'CONNECTING';
    this.emit('reset', this.getSnapshot());

    const verification = await this.xweather.verify();
    if (verification.ok) {
      await this.pollXweatherOnce();
      this.schedulePolling();
    } else {
      this.connectionState = verification.errorCode === 'network_error' ? 'OFFLINE' : 'API_ERROR';
      this.emitStatusChange();
    }
    return this.getStatus();
  }

  private activateDemoMode(): void {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    this.isDemoMode = true;
    this.connectionState = 'DEMO_MODE';
    this.cache.clear();

    const seed = this.demoProvider.generateInitialSeed();
    this.cache.upsertMany(seed);
    this.lastUpdateMs = Date.now();

    this.emit('reset', this.getSnapshot());

    // Stream incremental synthetic detections every 2 seconds for UI testing
    const tickMs = 2000;
    const loop = () => {
      if (!this.isDemoMode) return;
      const incoming = this.demoProvider.generateLiveTick(tickMs);
      const inserted = this.cache.upsertMany(incoming);
      const removedCount = this.cache.pruneExpired();
      this.lastUpdateMs = Date.now();
      // Always stays DEMO_MODE — NEVER switches to LIVE
      this.connectionState = 'DEMO_MODE';
      if (inserted.length > 0 || removedCount > 0) {
        this.emit('update', {
          inserted,
          removedCount,
          status: this.getStatus(),
          stats: this.getStats(),
        } satisfies DataUpdateEvent);
      }
      this.pollTimer = setTimeout(loop, tickMs);
    };
    this.pollTimer = setTimeout(loop, tickMs);
  }

  private getEffectivePollIntervalMs(): number {
    if (this.isDemoMode) return 2000;
    // Standard tier rolling wave: 6 points every 10s = 36 req/min (safely under 100 req/min limit)
    if (this.xweather.getEntitlement() === 'standard') {
      return 10000;
    }
    return env.pollIntervalMs;
  }

  private schedulePolling(): void {
    if (this.pollTimer) clearTimeout(this.pollTimer);
    if (this.isDemoMode) return;
    if (this.activeClients === 0) {
      this.pollingPausedIdle = true;
      return;
    }

    this.pollingPausedIdle = false;
    const delay = Math.max(this.getEffectivePollIntervalMs(), this.backoffMs);
    this.pollTimer = setTimeout(async () => {
      if (this.activeClients === 0) {
        this.pollingPausedIdle = true;
        return;
      }
      await this.pollXweatherOnce();
      this.schedulePolling();
    }, delay);
  }

  private async pollSinglePoint(lat: number, lon: number, radiusKm: number): Promise<NormalizedStrike[]> {
    this.apiUsage.totalRequests++;
    this.apiUsage.lastRequestAtISO = new Date().toISOString();
    try {
      const result = await this.xweather.fetchStrikes({
        lat,
        lon,
        radiusKm,
        limit: 1000,
      });
      if (result.rateLimitMinute !== undefined && result.rateLimitMinute !== null) {
        this.apiUsage.lastRateLimitMinute = result.rateLimitMinute;
      }
      if (result.costTokens !== undefined && result.costTokens !== null) {
        this.apiUsage.lastCostTokens = result.costTokens;
        this.apiUsage.totalTokensConsumed += result.costTokens;
      }
      if (result.costMultiplier) {
        this.apiUsage.lastCostMultiplier = result.costMultiplier;
      }
      this.apiUsage.lastError = null;
      this.backoffMs = 0;

      const inserted = this.cache.upsertMany(result.strikes);
      this.lastUpdateMs = Date.now();
      this.connectionState = 'LIVE';
      if (inserted.length > 0) {
        this.emit('update', {
          inserted,
          removedCount: 0,
          status: this.getStatus(),
          stats: this.getStats(),
        } satisfies DataUpdateEvent);
      }
      return inserted;
    } catch (err) {
      this.apiUsage.failedRequests++;
      const typedErr = err as Error & { code?: string; httpStatus?: number };
      this.apiUsage.lastError = typedErr.message;
      if (typedErr.httpStatus === 429) {
        this.backoffMs = Math.min(60000, Math.max(20000, this.backoffMs * 2 || 20000));
        this.connectionState = 'DELAYED';
        logger.warn('Xweather rate limit hit during wave; backing off', { backoffMs: this.backoffMs });
      } else if (typedErr.httpStatus === 401 || typedErr.httpStatus === 403) {
        this.connectionState = 'API_ERROR';
        this.backoffMs = 60000;
      }
      return [];
    }
  }

  private async scanGridWave(points: GridPoint[]): Promise<number> {
    const batchResults = await Promise.all(
      points.map((pt) => this.pollSinglePoint(pt.lat, pt.lon, pt.radiusKm)),
    );
    const totalInserted = batchResults.reduce((acc, list) => acc + list.length, 0);
    const removedCount = this.cache.pruneExpired();
    if (totalInserted === 0 && removedCount > 0) {
      this.emitStatusChange();
    }
    return totalInserted;
  }

  /**
   * Sweeps all 36 monitoring zones across Indonesia (Sumatra -> Papua) in fast
   * 6-way parallel waves (~5 seconds total, safely under 100 req/min rate limit).
   */
  async scanFullIndonesia(): Promise<{ scannedPoints: number; newlyInserted: number; totalCached: number }> {
    if (this.isDemoMode) {
      throw new Error('Indonesia live scan is only available in real Xweather mode');
    }
    const ver = this.xweather.getLastVerification();
    if (!ver.ok) {
      throw new Error('Xweather API is not verified');
    }
    if (this.sweepInProgress) {
      return {
        scannedPoints: 0,
        newlyInserted: 0,
        totalCached: this.cache.size(),
      };
    }

    this.sweepInProgress = true;
    let newlyInserted = 0;
    const waveSize = 6;
    try {
      for (let i = 0; i < INDONESIA_GRID_36.length; i += waveSize) {
        if (this.isDemoMode) break;
        const wave = INDONESIA_GRID_36.slice(i, i + waveSize);
        newlyInserted += await this.scanGridWave(wave);
        if (i + waveSize < INDONESIA_GRID_36.length) {
          await new Promise((r) => setTimeout(r, 450));
        }
      }
      this.emitStatusChange();
      logger.info('Completed full 36-zone Indonesia lightning sweep', {
        newlyInserted,
        totalCached: this.cache.size(),
      });
    } finally {
      this.sweepInProgress = false;
    }

    return {
      scannedPoints: INDONESIA_GRID_36.length,
      newlyInserted,
      totalCached: this.cache.size(),
    };
  }

  /**
   * Scans up to 9 evenly spaced 100 km circles inside any map viewport bounding box worldwide.
   */
  async scanViewport(bbox: BBox): Promise<{ scannedPoints: number; newlyInserted: number; totalCached: number }> {
    if (this.isDemoMode) {
      throw new Error('Viewport scan is only available in real Xweather mode');
    }
    const ver = this.xweather.getLastVerification();
    if (!ver.ok) {
      throw new Error('Xweather API is not verified');
    }

    const points = buildViewportScanPoints(bbox);
    let newlyInserted = 0;
    for (let i = 0; i < points.length; i += 5) {
      newlyInserted += await this.scanGridWave(points.slice(i, i + 5));
      if (i + 5 < points.length) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
    this.emitStatusChange();
    return {
      scannedPoints: points.length,
      newlyInserted,
      totalCached: this.cache.size(),
    };
  }

  async scanRegionalPoints(
    points: Array<{ lat: number; lon: number; radiusKm?: number }>,
  ): Promise<{ scannedPoints: number; newlyInserted: number; totalCached: number }> {
    const gridPts: GridPoint[] = points.slice(0, 36).map((p, idx) => ({
      id: `reg-${idx}`,
      label: `Region ${idx + 1}`,
      lat: p.lat,
      lon: p.lon,
      radiusKm: Math.min(p.radiusKm ?? 100, 100),
    }));
    let newlyInserted = 0;
    for (let i = 0; i < gridPts.length; i += 6) {
      newlyInserted += await this.scanGridWave(gridPts.slice(i, i + 6));
    }
    this.emitStatusChange();
    return {
      scannedPoints: gridPts.length,
      newlyInserted,
      totalCached: this.cache.size(),
    };
  }

  private async pollXweatherOnce(): Promise<void> {
    if (this.isDemoMode) return;
    const verification = this.xweather.getLastVerification();
    if (!verification.ok) {
      this.connectionState = verification.errorCode === 'network_error' ? 'OFFLINE' : 'API_ERROR';
      this.emitStatusChange();
      return;
    }

    // Standard Tier: continuously roll through the 36-zone Indonesia grid (6 zones per 10s wave = full sweep every 60s!)
    if (!verification.supportsWithin) {
      if (this.sweepInProgress) return;
      const wave: GridPoint[] = [];
      const count = this.hasExplicitUserFocus ? 5 : 6;
      for (let i = 0; i < count; i++) {
        wave.push(INDONESIA_GRID_36[this.sweepCursor % INDONESIA_GRID_36.length]);
        this.sweepCursor = (this.sweepCursor + 1) % INDONESIA_GRID_36.length;
      }
      if (this.hasExplicitUserFocus) {
        wave.push({
          id: 'user-focus',
          label: 'Active Focus',
          lat: this.focusLat,
          lon: this.focusLon,
          radiusKm: this.focusRadiusKm,
        });
      }
      await this.scanGridWave(wave);
      this.emitStatusChange();
      return;
    }

    this.apiUsage.totalRequests++;
    this.apiUsage.lastRequestAtISO = new Date().toISOString();

    try {
      const fetchParams = this.activeViewportBbox
        ? { bbox: this.activeViewportBbox, limit: 5000 }
        : {
            lat: this.focusLat,
            lon: this.focusLon,
            radiusKm: this.focusRadiusKm,
            limit: 1000,
          };

      const result = await this.xweather.fetchStrikes(fetchParams);

      if (result.rateLimitMinute !== undefined && result.rateLimitMinute !== null) {
        this.apiUsage.lastRateLimitMinute = result.rateLimitMinute;
      }
      if (result.costTokens !== undefined && result.costTokens !== null) {
        this.apiUsage.lastCostTokens = result.costTokens;
        this.apiUsage.totalTokensConsumed += result.costTokens;
      }
      if (result.costMultiplier) {
        this.apiUsage.lastCostMultiplier = result.costMultiplier;
      }
      this.apiUsage.lastError = null;
      this.backoffMs = 0;

      const inserted = this.cache.upsertMany(result.strikes);
      const removedCount = this.cache.pruneExpired();
      this.lastUpdateMs = Date.now();
      this.connectionState = 'LIVE';

      this.emit('update', {
        inserted,
        removedCount,
        status: this.getStatus(),
        stats: this.getStats(),
      } satisfies DataUpdateEvent);
    } catch (err) {
      this.apiUsage.failedRequests++;
      const typedErr = err as Error & { code?: string; httpStatus?: number };
      this.apiUsage.lastError = typedErr.message;

      if (typedErr.httpStatus === 429) {
        this.backoffMs = Math.min(120000, Math.max(env.pollIntervalMs * 2, this.backoffMs * 2 || 30000));
        this.connectionState = 'DELAYED';
        logger.warn('Xweather rate limit hit; applying backoff', { backoffMs: this.backoffMs });
      } else if (typedErr.httpStatus === 401 || typedErr.httpStatus === 403) {
        this.connectionState = 'API_ERROR';
        this.backoffMs = 60000;
        logger.error('Xweather authentication or entitlement error', { error: typedErr.message });
      } else {
        this.connectionState = 'OFFLINE';
        this.backoffMs = Math.min(60000, Math.max(env.pollIntervalMs * 2, this.backoffMs * 2 || 20000));
        logger.error('Xweather polling failed', { error: typedErr.message });
      }

      this.emitStatusChange();
    }
  }

  private evaluateDelayedState(): void {
    if (this.isDemoMode || this.pollingPausedIdle || this.connectionState !== 'LIVE' || !this.lastUpdateMs) return;
    const staleThreshold = Math.max(this.getEffectivePollIntervalMs() * 3, 180000);
    if (Date.now() - this.lastUpdateMs > staleThreshold) {
      this.connectionState = 'DELAYED';
      this.emitStatusChange();
    }
  }

  private emitStatusChange(): void {
    this.emit('status', {
      status: this.getStatus(),
      stats: this.getStats(),
    });
  }

  getCoverageDescription(): string {
    if (this.isDemoMode) {
      return 'Synthetic Global UI Test Dataset (19 Storm Regions — Not Real Observations)';
    }
    const ver = this.xweather.getLastVerification();
    if (!ver.ok) {
      return 'Unavailable — Xweather Lightning API credentials/entitlement required';
    }
    if (ver.supportsWithin) {
      return 'Global / Viewport Bounding Box (Xweather Lightning Enterprise — GLD360)';
    }
    return 'Indonesia Archipelago 36-Zone Continuous Sweep (Xweather Standard — GLD360)';
  }

  getStatus(): SystemStatus {
    const verification = this.xweather.getLastVerification();
    return {
      connectionState: this.connectionState,
      providerName: this.isDemoMode ? this.demoProvider.name : this.xweather.name,
      isDemoMode: this.isDemoMode,
      demoAvailable: env.allowUiTestDemo,
      hasCredentials: hasXweatherCredentials(),
      lastUpdateMs: this.lastUpdateMs,
      lastUpdateISO: this.lastUpdateMs ? new Date(this.lastUpdateMs).toISOString() : null,
      pollIntervalMs: this.getEffectivePollIntervalMs(),
      pollingPausedIdle: this.pollingPausedIdle,
      monitoringFocus: {
        latitude: this.focusLat,
        longitude: this.focusLon,
        radiusKm: this.focusRadiusKm,
      },
      coverageDescription: this.getCoverageDescription(),
      historicalWindowHours: this.isDemoMode
        ? 3
        : verification.historicalAvailable
          ? 24
          : 1,
      verification,
      apiUsage: { ...this.apiUsage },
      activeClients: this.activeClients,
    };
  }

  getStats(): GlobalStats {
    return this.cache.computeStats({
      coverageLabel: this.getCoverageDescription(),
      isDemo: this.isDemoMode,
    });
  }

  getStrikes(options: {
    fromMs?: number;
    toMs?: number;
    bbox?: BBox;
    lat?: number;
    lon?: number;
    radiusKm?: number;
    limit?: number;
  } = {}): NormalizedStrike[] {
    return this.cache.query(options);
  }

  getSnapshot(): {
    strikes: NormalizedStrike[];
    status: SystemStatus;
    stats: GlobalStats;
  } {
    return {
      strikes: this.cache.query({ limit: 8000 }),
      status: this.getStatus(),
      stats: this.getStats(),
    };
  }
}
