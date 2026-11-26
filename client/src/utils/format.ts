import { LightningClassification, Polarity } from '../types/lightning';

export function formatCoordinates(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
}

export function formatUtcTime(isoOrMs: string | number | null): string {
  if (isoOrMs === null) return '—';
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

export function formatLocalTime(isoOrMs: string | number | null): string {
  if (isoOrMs === null) return '—';
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatLocalDate(isoOrMs: string | number | null): string {
  if (isoOrMs === null) return '—';
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function formatRelativeAge(timestampMs: number | null, nowMs = Date.now()): string {
  if (!timestampMs) return 'Never';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `${diffHr}h ${diffMin % 60}m ago`;
}

export function formatIntensity(intensityKA: number | null): string {
  if (intensityKA === null || !Number.isFinite(intensityKA)) return 'Not reported';
  const sign = intensityKA > 0 ? '+' : '';
  return `${sign}${intensityKA.toFixed(1)} kA`;
}

export function formatPolarity(polarity: Polarity): string {
  switch (polarity) {
    case 'positive':
      return 'Positive (+)';
    case 'negative':
      return 'Negative (−)';
    default:
      return 'Unknown';
  }
}

export function formatClassification(classification: LightningClassification): string {
  switch (classification) {
    case 'CG':
      return 'Cloud-to-Ground (CG)';
    case 'IC':
      return 'Intra-Cloud (IC)';
    default:
      return 'Unknown';
  }
}

export function formatCompactNumber(n: number): string {
  return n.toLocaleString('en-US');
}
