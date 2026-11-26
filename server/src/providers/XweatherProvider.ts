import { env, hasXweatherCredentials } from '../config/env.js';
import {
  NormalizedStrike,
  ProviderFetchParams,
  ProviderVerificationResult,
  XweatherEntitlement,
} from '../types/lightning.js';
import { LightningNormalizer, XweatherRawStrike } from '../services/LightningNormalizer.js';
import { logger } from '../utils/logger.js';
import { ILightningProvider } from './ILightningProvider.js';

const XWEATHER_BASE_URL = 'https://data.api.xweather.com';

interface XweatherApiEnvelope {
  success?: boolean;
  error?: {
    code?: string;
    description?: string;
  } | null;
  response?: XweatherRawStrike[];
}

export class XweatherProvider implements ILightningProvider {
  readonly name = 'Xweather Lightning API (Vaisala GLD360)';
  readonly isDemo = false;

  private entitlement: XweatherEntitlement = 'none';
  private lastVerification: ProviderVerificationResult;

  constructor() {
    this.lastVerification = this.buildUnconfiguredResult();
  }

  getLastVerification(): ProviderVerificationResult {
    return this.lastVerification;
  }

  getEntitlement(): XweatherEntitlement {
    return this.entitlement;
  }

  private buildUnconfiguredResult(): ProviderVerificationResult {
    return {
      ok: false,
      provider: this.name,
      entitlement: 'none',
      httpStatus: null,
      errorCode: 'missing_credentials',
      errorDescription:
        'XWEATHER_CLIENT_ID and XWEATHER_CLIENT_SECRET are not configured in server/.env. Real lightning data requires a valid Xweather account with Lightning dataset entitlement.',
      checkedAtISO: new Date().toISOString(),
      endpointTested: `${XWEATHER_BASE_URL}/lightning/closest`,
      supportsWithin: false,
      maxRadiusKm: null,
      maxResultsPerQuery: null,
      historicalAvailable: false,
      realtimeWindowMinutes: 5,
      costMultiplierNote:
        'Standard Xweather Lightning queries carry a 10x token multiplier (100 km max radius, last 5 min, up to 1,000 strikes/query). Bounding-box (/within), 500 km radius, up to 50,000 strikes, and historical archives back to 2016 require the Lightning Enterprise add-on.',
      rateLimitMinute: null,
      lastCostTokens: null,
    };
  }

  private parseHeaderNumber(headers: Headers, key: string): number | null {
    const val = headers.get(key);
    if (!val) return null;
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private buildAuthParams(params: URLSearchParams): void {
    params.set('client_id', env.xweatherClientId);
    params.set('client_secret', env.xweatherClientSecret);
  }

  /**
   * Executes a real verification request against Xweather /lightning/closest,
   * and if authorized, probes /lightning/within to determine Standard vs Enterprise entitlement.
   */
  async verify(): Promise<ProviderVerificationResult> {
    if (!hasXweatherCredentials()) {
      this.entitlement = 'none';
      this.lastVerification = this.buildUnconfiguredResult();
      logger.warn('Xweather credentials missing; skipping live API verification');
      return this.lastVerification;
    }

    const endpoint = `${XWEATHER_BASE_URL}/lightning/closest`;
    const params = new URLSearchParams({
      p: `${env.defaultMonitorLat},${env.defaultMonitorLon}`,
      radius: `${Math.min(100, env.defaultMonitorRadiusKm)}km`,
      limit: '1',
    });
    this.buildAuthParams(params);

    try {
      const res = await fetch(`${endpoint}?${params.toString()}`, {
        signal: AbortSignal.timeout(10000),
      });
      const rateLimitMinute = this.parseHeaderNumber(res.headers, 'x-ratelimit-limit-minute');
      const lastCostTokens = this.parseHeaderNumber(res.headers, 'x-cost-tokens');

      let body: XweatherApiEnvelope | null = null;
      try {
        body = (await res.json()) as XweatherApiEnvelope;
      } catch {
        body = null;
      }

      const isEmptyWarning = body?.error?.code === 'warn_no_data';
      if (!res.ok || (body?.success === false && !isEmptyWarning)) {
        const code = body?.error?.code ?? `http_${res.status}`;
        const description =
          body?.error?.description ??
          `Xweather API returned HTTP ${res.status}. Verify credentials and confirm Lightning dataset entitlement on your Xweather subscription.`;

        this.entitlement = 'none';
        this.lastVerification = {
          ok: false,
          provider: this.name,
          entitlement: 'none',
          httpStatus: res.status,
          errorCode: code,
          errorDescription: description,
          checkedAtISO: new Date().toISOString(),
          endpointTested: endpoint,
          supportsWithin: false,
          maxRadiusKm: null,
          maxResultsPerQuery: null,
          historicalAvailable: false,
          realtimeWindowMinutes: 5,
          costMultiplierNote:
            'Standard Xweather Lightning queries carry a 10x token multiplier. Lightning access may be restricted depending on subscription tier.',
          rateLimitMinute,
          lastCostTokens,
        };
        logger.warn('Xweather Lightning verification failed', {
          status: res.status,
          code,
          description,
        });
        return this.lastVerification;
      }

      // Standard access verified! Now check if Lightning Enterprise (/within) is entitled.
      let supportsWithin = false;
      try {
        const withinParams = new URLSearchParams({
          p: '-5.0,105.0,-8.0,110.0',
          limit: '1',
        });
        this.buildAuthParams(withinParams);
        const withinRes = await fetch(
          `${XWEATHER_BASE_URL}/lightning/within?${withinParams.toString()}`,
          { signal: AbortSignal.timeout(8000) },
        );
        const withinBody = (await withinRes.json().catch(() => null)) as XweatherApiEnvelope | null;
        if (withinRes.ok && withinBody?.success !== false) {
          supportsWithin = true;
        }
      } catch {
        supportsWithin = false;
      }

      this.entitlement = supportsWithin ? 'enterprise' : 'standard';
      this.lastVerification = {
        ok: true,
        provider: this.name,
        entitlement: this.entitlement,
        httpStatus: res.status,
        errorCode: null,
        errorDescription: null,
        checkedAtISO: new Date().toISOString(),
        endpointTested: supportsWithin
          ? `${XWEATHER_BASE_URL}/lightning/within`
          : endpoint,
        supportsWithin,
        maxRadiusKm: supportsWithin ? 500 : 100,
        maxResultsPerQuery: supportsWithin ? 50000 : 1000,
        historicalAvailable: supportsWithin,
        realtimeWindowMinutes: 5,
        costMultiplierNote: supportsWithin
          ? 'Lightning Enterprise verified: /within bounding-box queries, up to 500 km radius, up to 50,000 strikes/query, and historical archive enabled.'
          : 'Standard Lightning tier verified: /closest radial queries up to 100 km, last 5 minutes real-time window, up to 1,000 strikes/query, 10x token multiplier.',
        rateLimitMinute,
        lastCostTokens,
      };
      logger.info('Xweather Lightning API verified', {
        entitlement: this.entitlement,
        supportsWithin,
        rateLimitMinute,
      });
      return this.lastVerification;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error connecting to Xweather';
      this.entitlement = 'none';
      this.lastVerification = {
        ok: false,
        provider: this.name,
        entitlement: 'none',
        httpStatus: null,
        errorCode: 'network_error',
        errorDescription: `Unable to reach Xweather API (${msg}).`,
        checkedAtISO: new Date().toISOString(),
        endpointTested: endpoint,
        supportsWithin: false,
        maxRadiusKm: null,
        maxResultsPerQuery: null,
        historicalAvailable: false,
        realtimeWindowMinutes: 5,
        costMultiplierNote:
          'Verify internet connectivity and Xweather endpoint availability.',
        rateLimitMinute: null,
        lastCostTokens: null,
      };
      logger.error('Xweather verification network failure', { error: msg });
      return this.lastVerification;
    }
  }

  async fetchStrikes(params: ProviderFetchParams = {}): Promise<{
    strikes: NormalizedStrike[];
    rateLimitMinute?: number | null;
    costTokens?: number | null;
    costMultiplier?: string | null;
  }> {
    if (!hasXweatherCredentials()) {
      throw new Error('Xweather API credentials are not configured');
    }

    const useWithin = this.entitlement === 'enterprise' && Boolean(params.bbox);
    const urlPath = useWithin ? '/lightning/within' : '/lightning/closest';
    const qs = new URLSearchParams();

    if (useWithin && params.bbox) {
      // Xweather bounding box order: topLat,leftLon,bottomLat,rightLon (north,west,south,east)
      qs.set(
        'p',
        `${params.bbox.north.toFixed(3)},${params.bbox.west.toFixed(3)},${params.bbox.south.toFixed(3)},${params.bbox.east.toFixed(3)}`,
      );
      qs.set('limit', String(Math.min(params.limit ?? 5000, 50000)));
    } else {
      const lat = params.lat ?? env.defaultMonitorLat;
      const lon = params.lon ?? env.defaultMonitorLon;
      const maxRadius = this.entitlement === 'enterprise' ? 500 : 100;
      const radiusKm = Math.min(params.radiusKm ?? env.defaultMonitorRadiusKm, maxRadius);
      qs.set('p', `${lat.toFixed(4)},${lon.toFixed(4)}`);
      qs.set('radius', `${radiusKm}km`);
      qs.set('limit', String(Math.min(params.limit ?? 1000, 1000)));
    }

    if (params.fromISO && this.entitlement === 'enterprise') {
      qs.set('from', params.fromISO);
    }
    if (params.toISO && this.entitlement === 'enterprise') {
      qs.set('to', params.toISO);
    }

    this.buildAuthParams(qs);

    const res = await fetch(`${XWEATHER_BASE_URL}${urlPath}?${qs.toString()}`, {
      signal: AbortSignal.timeout(12000),
    });

    const rateLimitMinute = this.parseHeaderNumber(res.headers, 'x-ratelimit-limit-minute');
    const costTokens = this.parseHeaderNumber(res.headers, 'x-cost-tokens');
    const costMultiplier = res.headers.get('x-cost-multiplier');

    const body = (await res.json().catch(() => null)) as XweatherApiEnvelope | null;
    const isEmptyWarning = body?.error?.code === 'warn_no_data';

    if (!res.ok || (body?.success === false && !isEmptyWarning)) {
      const code = body?.error?.code ?? `http_${res.status}`;
      const desc = body?.error?.description ?? `HTTP ${res.status}`;
      const err = new Error(`Xweather API error [${code}]: ${desc}`) as Error & {
        code?: string;
        httpStatus?: number;
      };
      err.code = code;
      err.httpStatus = res.status;
      throw err;
    }

    const rawItems = Array.isArray(body?.response) ? body.response : [];
    const strikes: NormalizedStrike[] = [];

    for (const item of rawItems) {
      const normalized = LightningNormalizer.fromXweather(item, this.name);
      if (normalized) strikes.push(normalized);
    }

    return {
      strikes,
      rateLimitMinute,
      costTokens,
      costMultiplier,
    };
  }
}
