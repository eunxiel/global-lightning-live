import { env, hasXweatherCredentials } from '../config/env.js';

const BASE_URL = 'https://data.api.xweather.com';

interface EndpointCheck {
  label: string;
  path: string;
  query: Record<string, string>;
  tierNote: string;
}

const CHECKS: EndpointCheck[] = [
  {
    label: '/lightning/closest (Real-time strikes, 100km)',
    path: '/lightning/closest',
    query: {
      p: `${env.defaultMonitorLat},${env.defaultMonitorLon}`,
      radius: '100km',
      limit: '5',
    },
    tierNote: 'Standard / Base Lightning',
  },
  {
    label: '/lightning/within (Bounding box)',
    path: '/lightning/within',
    query: {
      p: '-5.0,105.0,-8.5,111.0',
      limit: '5',
    },
    tierNote: 'Lightning Enterprise add-on',
  },
  {
    label: '/lightning/flash/closest (Consolidated flashes, 40km)',
    path: '/lightning/flash/closest',
    query: {
      p: `${env.defaultMonitorLat},${env.defaultMonitorLon}`,
      radius: '40km',
      limit: '5',
    },
    tierNote: 'Flash dataset',
  },
  {
    label: '/lightning/summary/closest (24h strike summary)',
    path: '/lightning/summary/closest',
    query: {
      p: `${env.defaultMonitorLat},${env.defaultMonitorLon}`,
      radius: '100km',
    },
    tierNote: 'Summary dataset',
  },
  {
    label: '/lightning/threats/closest (60m lightning nowcast)',
    path: '/lightning/threats/closest',
    query: {
      p: `${env.defaultMonitorLat},${env.defaultMonitorLon}`,
      radius: '100km',
    },
    tierNote: 'Threats dataset',
  },
  {
    label: '/lightning/analytics/closest (Damage & error ellipse)',
    path: '/lightning/analytics/closest',
    query: {
      p: `${env.defaultMonitorLat},${env.defaultMonitorLon}`,
      radius: '100km',
      limit: '5',
    },
    tierNote: 'Enterprise Analytics',
  },
];

interface XweatherEnvelope {
  success?: boolean;
  error?: { code?: string; description?: string } | null;
  response?: unknown[];
}

async function run(): Promise<void> {
  console.log('=== Xweather Lightning API Entitlement & Connection Check ===\n');

  if (!hasXweatherCredentials()) {
    console.log('Status: CREDENTIALS MISSING');
    console.log('Please set XWEATHER_CLIENT_ID and XWEATHER_CLIENT_SECRET in server/.env');
    console.log('(Never put credentials in frontend code or commit server/.env to GitHub.)\n');
    process.exitCode = 1;
    return;
  }

  const maskedId =
    env.xweatherClientId.length > 6
      ? `${env.xweatherClientId.slice(0, 4)}...${env.xweatherClientId.slice(-2)}`
      : '***';
  console.log(`Client ID:     ${maskedId}`);
  console.log('Client Secret: [REDACTED]');
  console.log(`Test Location: ${env.defaultMonitorLat}, ${env.defaultMonitorLon}\n`);

  let accessibleCount = 0;

  for (const check of CHECKS) {
    const qs = new URLSearchParams({
      ...check.query,
      client_id: env.xweatherClientId,
      client_secret: env.xweatherClientSecret,
    });

    try {
      const res = await fetch(`${BASE_URL}${check.path}?${qs.toString()}`, {
        signal: AbortSignal.timeout(10000),
      });
      const body = (await res.json().catch(() => null)) as XweatherEnvelope | null;
      const costTokens = res.headers.get('x-cost-tokens') ?? '—';
      const costMult = res.headers.get('x-cost-multiplier') ?? '—';
      const rateLimit = res.headers.get('x-ratelimit-limit-minute') ?? '—';

      const ok = res.ok && body?.success !== false;
      if (ok) {
        accessibleCount++;
        const count = Array.isArray(body?.response) ? body.response.length : 0;
        console.log(`[PASS] ${check.label}`);
        console.log(
          `       HTTP ${res.status} | Records returned: ${count} | Tokens: ${costTokens} (${costMult}) | RateLimit/min: ${rateLimit}`,
        );
      } else {
        const code = body?.error?.code ?? `http_${res.status}`;
        const desc = body?.error?.description ?? `HTTP ${res.status}`;
        console.log(`[DENY] ${check.label} (${check.tierNote})`);
        console.log(`       HTTP ${res.status} | ${code}: ${desc}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`[ERR ] ${check.label}`);
      console.log(`       Network failure: ${msg}`);
    }
  }

  console.log('\n-------------------------------------------------------------');
  if (accessibleCount === 0) {
    console.log(
      'RESULT: Your Xweather account does NOT currently have access to Lightning endpoints.',
    );
    console.log(
      'Check your Xweather subscription / plan entitlement before enabling live lightning mode.',
    );
    process.exitCode = 2;
  } else {
    console.log(`RESULT: ${accessibleCount}/${CHECKS.length} Xweather Lightning endpoints accessible.`);
  }
}

run().catch((err) => {
  console.error('Unexpected error during Xweather verification:', err instanceof Error ? err.message : err);
  process.exit(1);
});
