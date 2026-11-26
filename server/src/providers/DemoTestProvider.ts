import {
  LightningClassification,
  NormalizedStrike,
  Polarity,
  ProviderFetchParams,
  ProviderVerificationResult,
} from '../types/lightning.js';
import { classifyRegion } from '../utils/geo.js';
import { ILightningProvider } from './ILightningProvider.js';

interface SyntheticStormCell {
  id: string;
  name: string;
  lat: number;
  lon: number;
  driftLatPerMin: number;
  driftLonPerMin: number;
  spreadLat: number;
  spreadLon: number;
  angleRad: number;
  /** Average strikes per minute in this synthetic test storm cell */
  intensityRate: number;
  /** Number of initial historical strikes to seed across 3 hours */
  seedCount: number;
}

/**
 * EXPLICITLY LABELED UI-TESTING DEMO PROVIDER.
 *
 * Used ONLY when real Xweather Lightning API access is unavailable so developers
 * and reviewers can verify dense individual SVG bolt rendering, timeline replay,
 * zoom levels, density heatmaps, and mobile responsiveness.
 *
 * Every record is tagged `isDemo: true` and NEVER presented as real/LIVE data.
 */
export class DemoTestProvider implements ILightningProvider {
  readonly name = 'UI Test Simulator (Synthetic — Not Real Detections)';
  readonly isDemo = true;

  private seq = 1;
  private cells: SyntheticStormCell[];

  constructor() {
    this.cells = this.createInitialStormCells();
  }

  private createInitialStormCells(): SyntheticStormCell[] {
    return [
      // Indonesia — West Java / Bogor–Bandung–Jakarta convective cluster (very dense)
      {
        id: 'id-wjava',
        name: 'West Java & Bogor Convective Line',
        lat: -6.62,
        lon: 106.92,
        driftLatPerMin: 0.002,
        driftLonPerMin: 0.004,
        spreadLat: 0.55,
        spreadLon: 1.35,
        angleRad: -0.22,
        intensityRate: 28,
        seedCount: 220,
      },
      // Indonesia — Central & East Java squall line
      {
        id: 'id-ejava',
        name: 'East Java & Bali Strait',
        lat: -7.75,
        lon: 112.6,
        driftLatPerMin: -0.001,
        driftLonPerMin: 0.005,
        spreadLat: 0.45,
        spreadLon: 1.1,
        angleRad: 0.12,
        intensityRate: 16,
        seedCount: 120,
      },
      // Indonesia — Sumatra (Medan / Riau / South Sumatra)
      {
        id: 'id-sumatra-n',
        name: 'North Sumatra Highlands',
        lat: 2.95,
        lon: 98.85,
        driftLatPerMin: 0.002,
        driftLonPerMin: 0.003,
        spreadLat: 1.1,
        spreadLon: 0.75,
        angleRad: -0.58,
        intensityRate: 18,
        seedCount: 135,
      },
      {
        id: 'id-sumatra-s',
        name: 'South Sumatra & Lampung',
        lat: -3.45,
        lon: 104.2,
        driftLatPerMin: 0.001,
        driftLonPerMin: 0.004,
        spreadLat: 0.9,
        spreadLon: 0.85,
        angleRad: -0.45,
        intensityRate: 14,
        seedCount: 105,
      },
      // Indonesia — Kalimantan & Sulawesi & Papua
      {
        id: 'id-kalimantan',
        name: 'Central Kalimantan Basin',
        lat: -0.95,
        lon: 113.8,
        driftLatPerMin: 0.002,
        driftLonPerMin: -0.002,
        spreadLat: 1.25,
        spreadLon: 1.4,
        angleRad: 0.3,
        intensityRate: 17,
        seedCount: 130,
      },
      {
        id: 'id-sulawesi',
        name: 'South & Central Sulawesi',
        lat: -3.2,
        lon: 120.1,
        driftLatPerMin: -0.002,
        driftLonPerMin: 0.002,
        spreadLat: 1.0,
        spreadLon: 0.7,
        angleRad: 0.4,
        intensityRate: 11,
        seedCount: 85,
      },
      {
        id: 'id-papua',
        name: 'Papua Central Highlands',
        lat: -4.2,
        lon: 137.4,
        driftLatPerMin: 0.001,
        driftLonPerMin: -0.003,
        spreadLat: 0.85,
        spreadLon: 1.5,
        angleRad: -0.15,
        intensityRate: 12,
        seedCount: 90,
      },
      // Southeast Asia — Malay Peninsula & Philippines
      {
        id: 'sea-malacca',
        name: 'Strait of Malacca & Peninsular Malaysia',
        lat: 3.4,
        lon: 101.7,
        driftLatPerMin: 0.002,
        driftLonPerMin: 0.002,
        spreadLat: 1.05,
        spreadLon: 0.7,
        angleRad: -0.5,
        intensityRate: 14,
        seedCount: 95,
      },
      {
        id: 'sea-mindanao',
        name: 'Mindanao & Sulu Sea',
        lat: 7.4,
        lon: 124.8,
        driftLatPerMin: 0.002,
        driftLonPerMin: -0.003,
        spreadLat: 0.9,
        spreadLon: 1.0,
        angleRad: 0.2,
        intensityRate: 10,
        seedCount: 70,
      },
      // Central Africa — Congo Basin (World #1 lightning zone, super dense)
      {
        id: 'af-congo',
        name: 'Congo Basin Mesoscale Complex',
        lat: -1.4,
        lon: 24.5,
        driftLatPerMin: 0.001,
        driftLonPerMin: -0.005,
        spreadLat: 2.8,
        spreadLon: 3.6,
        angleRad: 0.18,
        intensityRate: 36,
        seedCount: 280,
      },
      {
        id: 'af-victoria',
        name: 'Lake Victoria Basin',
        lat: -0.8,
        lon: 32.8,
        driftLatPerMin: 0.002,
        driftLonPerMin: -0.003,
        spreadLat: 1.5,
        spreadLon: 1.4,
        angleRad: -0.2,
        intensityRate: 16,
        seedCount: 115,
      },
      // South America — Lake Maracaibo & Amazon & Paraná
      {
        id: 'sa-maracaibo',
        name: 'Lake Maracaibo Catatumbo System',
        lat: 9.45,
        lon: -71.75,
        driftLatPerMin: 0.001,
        driftLonPerMin: -0.002,
        spreadLat: 0.95,
        spreadLon: 1.15,
        angleRad: 0.35,
        intensityRate: 24,
        seedCount: 185,
      },
      {
        id: 'sa-amazon',
        name: 'Central Amazon Convective Cluster',
        lat: -4.2,
        lon: -61.5,
        driftLatPerMin: -0.002,
        driftLonPerMin: -0.004,
        spreadLat: 2.5,
        spreadLon: 3.4,
        angleRad: -0.15,
        intensityRate: 22,
        seedCount: 170,
      },
      {
        id: 'sa-parana',
        name: 'Paraná River Supercell Line',
        lat: -26.8,
        lon: -56.4,
        driftLatPerMin: -0.003,
        driftLonPerMin: 0.006,
        spreadLat: 1.8,
        spreadLon: 2.4,
        angleRad: 0.55,
        intensityRate: 19,
        seedCount: 145,
      },
      // North America — US Gulf Coast & Florida
      {
        id: 'na-gulf',
        name: 'US Gulf Coast & Florida Front',
        lat: 28.4,
        lon: -82.6,
        driftLatPerMin: 0.003,
        driftLonPerMin: 0.005,
        spreadLat: 1.7,
        spreadLon: 2.6,
        angleRad: 0.42,
        intensityRate: 18,
        seedCount: 140,
      },
      {
        id: 'na-plains',
        name: 'Central Plains Squall Line',
        lat: 35.6,
        lon: -96.8,
        driftLatPerMin: 0.002,
        driftLonPerMin: 0.006,
        spreadLat: 1.9,
        spreadLon: 1.4,
        angleRad: 0.72,
        intensityRate: 12,
        seedCount: 85,
      },
      // South Asia — Bay of Bengal & Eastern India
      {
        id: 'as-bengal',
        name: 'Bay of Bengal & Assam Squall',
        lat: 22.8,
        lon: 89.2,
        driftLatPerMin: 0.002,
        driftLonPerMin: 0.004,
        spreadLat: 1.6,
        spreadLon: 2.1,
        angleRad: -0.25,
        intensityRate: 15,
        seedCount: 110,
      },
      // Europe — Central Mediterranean / Adriatic
      {
        id: 'eu-med',
        name: 'Adriatic & Northern Italy Front',
        lat: 44.2,
        lon: 13.8,
        driftLatPerMin: 0.002,
        driftLonPerMin: 0.004,
        spreadLat: 1.1,
        spreadLon: 1.8,
        angleRad: 0.3,
        intensityRate: 9,
        seedCount: 65,
      },
      // Northern Australia — Top End Darwin storm
      {
        id: 'au-darwin',
        name: 'Top End & Timor Sea Cell',
        lat: -12.6,
        lon: 131.5,
        driftLatPerMin: -0.002,
        driftLonPerMin: -0.003,
        spreadLat: 1.2,
        spreadLon: 1.7,
        angleRad: -0.2,
        intensityRate: 13,
        seedCount: 95,
      },
    ];
  }

  private gaussianRandom(): number {
    let u = 0;
    let v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  private generateStrikeForCell(
    cell: SyntheticStormCell,
    timestampMs: number,
    receivedAtMs: number,
  ): NormalizedStrike {
    // Organic rotated bivariate Gaussian distribution + occasional anvil outlier
    const isOutlier = Math.random() < 0.08;
    const scale = isOutlier ? 1.8 : 0.65;
    const gx = this.gaussianRandom() * cell.spreadLon * scale;
    const gy = this.gaussianRandom() * cell.spreadLat * scale;

    const cosA = Math.cos(cell.angleRad);
    const sinA = Math.sin(cell.angleRad);
    const dLon = gx * cosA - gy * sinA;
    const dLat = gx * sinA + gy * cosA;

    const lat = Math.max(-85, Math.min(85, Number((cell.lat + dLat).toFixed(5))));
    let lon = Number((cell.lon + dLon).toFixed(5));
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;

    // Realistic meteorological polarity distribution + small unknown subset to test all 3 color states
    const roll = Math.random();
    let polarity: Polarity;
    let classification: LightningClassification;
    let intensityKA: number | null;

    if (roll < 0.07) {
      polarity = 'unknown';
      classification = Math.random() < 0.5 ? 'IC' : 'unknown';
      intensityKA = null; // Explicitly null to verify honest "Not reported" rendering
    } else if (roll < 0.29) {
      polarity = 'positive';
      classification = Math.random() < 0.85 ? 'CG' : 'IC';
      // Positive CG strikes tend to carry higher peak currents (+25 to +165 kA)
      const mag = 22 + Math.abs(this.gaussianRandom()) * 42;
      intensityKA = Number(Math.min(195, mag).toFixed(1));
    } else {
      polarity = 'negative';
      classification = Math.random() < 0.68 ? 'CG' : 'IC';
      // Negative strikes typically -8 to -75 kA
      const mag = 9 + Math.abs(this.gaussianRandom()) * 22;
      intensityKA = Number((-Math.min(115, mag)).toFixed(1));
    }

    const numSensors = Math.floor(4 + Math.random() * 14);
    const icHeightM =
      classification === 'IC' ? Math.round(6200 + Math.random() * 6800) : null;

    return {
      id: `demo-${timestampMs}-${this.seq++}`,
      latitude: lat,
      longitude: lon,
      timestampMs,
      detectedAtISO: new Date(timestampMs).toISOString(),
      receivedAtMs,
      intensityKA,
      polarity,
      classification,
      numSensors,
      icHeightM,
      regionHint: classifyRegion(lat, lon),
      source: this.name,
      isDemo: true,
    };
  }

  /**
   * Generates an initial 3-hour synthetic dataset so timeline replay, regional zoom,
   * and dense multi-hundred-bolt visualization can be thoroughly verified in UI test mode.
   */
  generateInitialSeed(): NormalizedStrike[] {
    const now = Date.now();
    const strikes: NormalizedStrike[] = [];

    for (const cell of this.cells) {
      for (let i = 0; i < cell.seedCount; i++) {
        // Weight timestamps toward recent 30–60 minutes while spanning up to 3 hours for replay
        const ageFactor = Math.pow(Math.random(), 1.65);
        const ageMs = Math.floor(ageFactor * 3 * 60 * 60 * 1000);
        const ts = now - ageMs;
        // Slightly backtrack cell drift so storm movement looks natural during timeline replay!
        const ageMin = ageMs / 60000;
        const historicalCell: SyntheticStormCell = {
          ...cell,
          lat: cell.lat - cell.driftLatPerMin * ageMin,
          lon: cell.lon - cell.driftLonPerMin * ageMin,
        };
        // Older strikes should NOT flash on initial load
        const receivedAtMs = ageMs < 6000 ? now - ageMs : ts;
        strikes.push(this.generateStrikeForCell(historicalCell, ts, receivedAtMs));
      }
    }

    return strikes.sort((a, b) => a.timestampMs - b.timestampMs);
  }

  /**
   * Produces a realistic incremental tick of new individual lightning strikes
   * across active synthetic storm cells (~2s cadence).
   */
  generateLiveTick(intervalMs = 2000): NormalizedStrike[] {
    const now = Date.now();
    const dtMin = intervalMs / 60000;
    const batch: NormalizedStrike[] = [];

    for (const cell of this.cells) {
      // Gentle realistic storm drift with soft bounding around origin hemisphere
      cell.lat = Math.max(-55, Math.min(55, cell.lat + cell.driftLatPerMin * dtMin));
      cell.lon += cell.driftLonPerMin * dtMin;
      if (cell.lon > 180) cell.lon -= 360;
      if (cell.lon < -180) cell.lon += 360;

      // Poisson-like expected strikes in this tick
      const expected = cell.intensityRate * dtMin;
      let count = Math.floor(expected);
      if (Math.random() < expected - count) count += 1;

      for (let i = 0; i < count; i++) {
        const jitterMs = Math.floor(Math.random() * Math.min(intervalMs, 1500));
        const ts = now - jitterMs;
        batch.push(this.generateStrikeForCell(cell, ts, now));
      }
    }

    return batch;
  }

  async verify(): Promise<ProviderVerificationResult> {
    return {
      ok: true,
      provider: this.name,
      entitlement: 'none',
      httpStatus: null,
      errorCode: 'demo_mode_active',
      errorDescription:
        'UI Test Demo Mode is active using synthetic test detections. Configure XWEATHER_CLIENT_ID and XWEATHER_CLIENT_SECRET in server/.env for real observations.',
      checkedAtISO: new Date().toISOString(),
      endpointTested: 'internal://demo-simulator',
      supportsWithin: true,
      maxRadiusKm: 500,
      maxResultsPerQuery: 5000,
      historicalAvailable: true,
      realtimeWindowMinutes: 180,
      costMultiplierNote: 'Synthetic test dataset — zero external API calls.',
      rateLimitMinute: null,
      lastCostTokens: 0,
    };
  }

  async fetchStrikes(_params?: ProviderFetchParams) {
    return {
      strikes: this.generateLiveTick(2000),
      rateLimitMinute: null,
      costTokens: 0,
      costMultiplier: null,
    };
  }
}
