export type Polarity = 'positive' | 'negative' | 'unknown';

export type LightningClassification = 'CG' | 'IC' | 'unknown';

export type ConnectionState =
  | 'LIVE'
  | 'CONNECTING'
  | 'DELAYED'
  | 'OFFLINE'
  | 'API_ERROR'
  | 'DEMO_MODE';

export type MapStyleId = 'dark' | 'satellite' | 'standard';

export type LayerMode = 'bolts' | 'density' | 'both';

export type TimelineWindowId = 'live' | '5m' | '15m' | '30m' | '1h' | '3h' | '24h';

export interface NormalizedStrike {
  id: string;
  latitude: number;
  longitude: number;
  timestampMs: number;
  detectedAtISO: string;
  receivedAtMs: number;
  intensityKA: number | null;
  polarity: Polarity;
  classification: LightningClassification;
  numSensors: number | null;
  icHeightM: number | null;
  regionHint: string;
  source: string;
  isDemo: boolean;
}

export interface ProviderVerificationResult {
  ok: boolean;
  provider: string;
  entitlement: 'enterprise' | 'standard' | 'none';
  httpStatus: number | null;
  errorCode: string | null;
  errorDescription: string | null;
  checkedAtISO: string;
  endpointTested: string;
  supportsWithin: boolean;
  maxRadiusKm: number | null;
  maxResultsPerQuery: number | null;
  historicalAvailable: boolean;
  realtimeWindowMinutes: number;
  costMultiplierNote: string;
  rateLimitMinute: number | null;
  lastCostTokens: number | null;
}

export interface ApiUsageMetrics {
  totalRequests: number;
  failedRequests: number;
  totalTokensConsumed: number;
  lastRateLimitMinute: number | null;
  lastCostTokens: number | null;
  lastCostMultiplier: string | null;
  lastRequestAtISO: string | null;
  lastError: string | null;
}

export interface SystemStatus {
  connectionState: ConnectionState;
  providerName: string;
  isDemoMode: boolean;
  demoAvailable: boolean;
  hasCredentials: boolean;
  lastUpdateMs: number | null;
  lastUpdateISO: string | null;
  pollIntervalMs: number;
  pollingPausedIdle?: boolean;
  monitoringFocus?: {
    latitude: number;
    longitude: number;
    radiusKm: number;
  };
  coverageDescription: string;
  historicalWindowHours: number;
  verification: ProviderVerificationResult;
  apiUsage: ApiUsageMetrics;
  activeClients: number;
}

export interface GlobalStats {
  total: number;
  last5m: number;
  last15m: number;
  last30m: number;
  last1h: number;
  last3h: number;
  strongestStrike: {
    id: string;
    intensityKA: number;
    polarity: Polarity;
    latitude: number;
    longitude: number;
    regionHint: string;
    detectedAtISO: string;
  } | null;
  mostActiveRegion: {
    name: string;
    count: number;
  } | null;
  latestStrike: {
    id: string;
    latitude: number;
    longitude: number;
    regionHint: string;
    detectedAtISO: string;
    timestampMs: number;
    polarity: Polarity;
    intensityKA: number | null;
  } | null;
  timePeriodLabel: string;
  coverageLabel: string;
  isDemo: boolean;
  computedAtISO: string;
}

export interface ReverseGeocodeResult {
  latitude: number;
  longitude: number;
  country: string | null;
  countryCode: string | null;
  nearestCity: string | null;
  region: string | null;
  displayName: string | null;
  status: 'ok' | 'unavailable';
  provider: string;
}

export interface LocationSearchResult {
  id: string;
  displayName: string;
  name: string;
  country: string | null;
  type: string;
  latitude: number;
  longitude: number;
  bbox?: [number, number, number, number];
}

export interface ActiveLocationFocus {
  name: string;
  displayName: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
}

export interface UserLocationState {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  placeName: string | null;
  country: string | null;
  radiusKm: number;
}
