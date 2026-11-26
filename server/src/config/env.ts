import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true' || value === '1';
}

function parseNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const env = {
  port: parseNumber(process.env.PORT, 3000),
  xweatherClientId: (process.env.XWEATHER_CLIENT_ID ?? '').trim(),
  xweatherClientSecret: (process.env.XWEATHER_CLIENT_SECRET ?? '').trim(),
  pollIntervalMs: Math.max(5000, parseNumber(process.env.POLL_INTERVAL_MS, 15000)),
  defaultMonitorLat: parseNumber(process.env.DEFAULT_MONITOR_LAT, -6.2088),
  defaultMonitorLon: parseNumber(process.env.DEFAULT_MONITOR_LON, 106.8456),
  defaultMonitorRadiusKm: Math.min(500, Math.max(10, parseNumber(process.env.DEFAULT_MONITOR_RADIUS_KM, 100))),
  allowUiTestDemo: parseBool(process.env.ALLOW_UI_TEST_DEMO, true),
  autoEnableUiTestDemo: parseBool(process.env.AUTO_ENABLE_UI_TEST_DEMO, true),
  nodeEnv: process.env.NODE_ENV ?? 'development',
} as const;

export function hasXweatherCredentials(): boolean {
  return env.xweatherClientId.length > 0 && env.xweatherClientSecret.length > 0;
}
