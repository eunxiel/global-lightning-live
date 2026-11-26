import {
  LightningClassification,
  NormalizedStrike,
  Polarity,
} from '../types/lightning.js';
import { classifyRegion, isValidCoordinate } from '../utils/geo.js';

export interface XweatherRawStrike {
  id?: string | number;
  loc?: {
    lat?: number;
    long?: number;
    lon?: number;
  };
  ob?: {
    timestamp?: number;
    timestampMS?: number;
    dateTimeISO?: string;
    dateTimeISOMS?: string;
    type?: string;
    polarity?: string | number;
    peakAmpKA?: number;
    amperage?: number;
    ic?: boolean;
    pulse?: {
      type?: string;
      peakamp?: number;
      numSensors?: number;
      icHeightM?: number;
      icHeightFT?: number;
    };
  };
}

const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

export class LightningNormalizer {
  /**
   * Normalizes an official Xweather /lightning observation into our unified schema.
   * Strictly preserves null/unknown for missing fields — NEVER fabricates values.
   */
  static fromXweather(raw: XweatherRawStrike, sourceName = 'Xweather Lightning API (GLD360)'): NormalizedStrike | null {
    if (!raw || !raw.loc || !raw.ob) return null;

    const lat = Number(raw.loc.lat);
    const lon = Number(raw.loc.long ?? raw.loc.lon);
    if (!isValidCoordinate(lat, lon)) return null;

    const nowMs = Date.now();
    let timestampMs: number | null = null;
    if (typeof raw.ob.timestampMS === 'number' && Number.isFinite(raw.ob.timestampMS)) {
      timestampMs = raw.ob.timestampMS;
    } else if (typeof raw.ob.timestamp === 'number' && Number.isFinite(raw.ob.timestamp)) {
      timestampMs = raw.ob.timestamp > 1e12 ? raw.ob.timestamp : raw.ob.timestamp * 1000;
    } else if (typeof raw.ob.dateTimeISOMS === 'string') {
      const parsed = Date.parse(raw.ob.dateTimeISOMS);
      if (Number.isFinite(parsed)) timestampMs = parsed;
    } else if (typeof raw.ob.dateTimeISO === 'string') {
      const parsed = Date.parse(raw.ob.dateTimeISO);
      if (Number.isFinite(parsed)) timestampMs = parsed;
    }

    if (timestampMs === null || timestampMs <= 0 || timestampMs > nowMs + MAX_FUTURE_SKEW_MS) {
      return null;
    }

    // Parse intensity in kA strictly if provided
    let intensityKA: number | null = null;
    if (typeof raw.ob.peakAmpKA === 'number' && Number.isFinite(raw.ob.peakAmpKA)) {
      intensityKA = Number(raw.ob.peakAmpKA.toFixed(2));
    } else if (typeof raw.ob.pulse?.peakamp === 'number' && Number.isFinite(raw.ob.pulse.peakamp)) {
      // Official Xweather ob.pulse.peakamp is reported in Amperes (e.g., -17000 A = -17.0 kA)
      intensityKA = Number((raw.ob.pulse.peakamp / 1000).toFixed(2));
    } else if (typeof raw.ob.amperage === 'number' && Number.isFinite(raw.ob.amperage)) {
      intensityKA = Number(raw.ob.amperage.toFixed(2));
    }

    // Parse polarity strictly if provided or directly encoded in signed peak current
    let polarity: Polarity = 'unknown';
    const rawPol = raw.ob.polarity;
    if (rawPol === '+' || rawPol === 'positive' || rawPol === 1) {
      polarity = 'positive';
    } else if (rawPol === '-' || rawPol === 'negative' || rawPol === -1) {
      polarity = 'negative';
    } else if (intensityKA !== null && intensityKA !== 0) {
      polarity = intensityKA > 0 ? 'positive' : 'negative';
    }

    // Parse lightning classification strictly if provided
    let classification: LightningClassification = 'unknown';
    const rawType = (raw.ob.pulse?.type ?? raw.ob.type ?? '').toString().toLowerCase();
    if (rawType === 'cg' || rawType === 'cloud-to-ground' || raw.ob.ic === false) {
      classification = 'CG';
    } else if (rawType === 'ic' || rawType === 'intracloud' || rawType === 'cc' || raw.ob.ic === true) {
      classification = 'IC';
    }

    const numSensors =
      typeof raw.ob.pulse?.numSensors === 'number' && Number.isFinite(raw.ob.pulse.numSensors)
        ? raw.ob.pulse.numSensors
        : null;

    const icHeightM =
      typeof raw.ob.pulse?.icHeightM === 'number' && Number.isFinite(raw.ob.pulse.icHeightM) && raw.ob.pulse.icHeightM > 0
        ? raw.ob.pulse.icHeightM
        : null;

    const id =
      raw.id !== undefined && String(raw.id).trim().length > 0
        ? `xw-${String(raw.id)}`
        : `xw-${timestampMs}-${lat.toFixed(4)}-${lon.toFixed(4)}`;

    return {
      id,
      latitude: Number(lat.toFixed(5)),
      longitude: Number(lon.toFixed(5)),
      timestampMs,
      detectedAtISO: new Date(timestampMs).toISOString(),
      receivedAtMs: nowMs,
      intensityKA,
      polarity,
      classification,
      numSensors,
      icHeightM,
      regionHint: classifyRegion(lat, lon),
      source: sourceName,
      isDemo: false,
    };
  }
}
