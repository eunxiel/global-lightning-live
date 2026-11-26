import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GlobalStats,
  NormalizedStrike,
  SystemStatus,
} from '../types/lightning';

type WSServerMessage =
  | {
      type: 'snapshot';
      strikes: NormalizedStrike[];
      status: SystemStatus;
      stats: GlobalStats;
    }
  | {
      type: 'strikes_batch';
      strikes: NormalizedStrike[];
      removedCount: number;
      status: SystemStatus;
      stats: GlobalStats;
    }
  | {
      type: 'status';
      status: SystemStatus;
      stats: GlobalStats;
    }
  | {
      type: 'pong';
      serverTimeMs: number;
    };

const MAX_CLIENT_STRIKES = 12000;

export function useLightningStream() {
  const [strikes, setStrikes] = useState<NormalizedStrike[]>([]);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [stats, setStats] = useState<GlobalStats | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const strikeMapRef = useRef<Map<string, NormalizedStrike>>(new Map());
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);

  const commitMapToState = useCallback(() => {
    const all = Array.from(strikeMapRef.current.values());
    if (all.length > MAX_CLIENT_STRIKES) {
      all.sort((a, b) => b.timestampMs - a.timestampMs);
      const trimmed = all.slice(0, MAX_CLIENT_STRIKES);
      const nextMap = new Map<string, NormalizedStrike>();
      for (const s of trimmed) nextMap.set(s.id, s);
      strikeMapRef.current = nextMap;
      setStrikes(trimmed);
      return;
    }
    setStrikes(all);
  }, []);

  const sendViewport = useCallback(
    (bbox: { west: number; south: number; east: number; north: number }) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'viewport', bbox }));
      }
    },
    [],
  );

  const sendFocusLocation = useCallback((lat: number, lon: number, radiusKm: number) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'focus_location', lat, lon, radiusKm }));
    }
  }, []);

  const toggleDemoMode = useCallback(async (demo: boolean) => {
    const res = await fetch('/api/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demo }),
    });
    if (res.ok) {
      const data = (await res.json()) as { status: SystemStatus; stats: GlobalStats };
      setStatus(data.status);
      setStats(data.stats);
    }
  }, []);

  const verifyProvider = useCallback(async () => {
    const res = await fetch('/api/provider/verify', { method: 'POST' });
    if (res.ok) {
      const data = (await res.json()) as { status: SystemStatus };
      setStatus(data.status);
    }
  }, []);

  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) return;
        reconnectAttemptRef.current = 0;
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        try {
          const msg = JSON.parse(event.data as string) as WSServerMessage;
          if (msg.type === 'snapshot') {
            const nextMap = new Map<string, NormalizedStrike>();
            for (const s of msg.strikes) nextMap.set(s.id, s);
            strikeMapRef.current = nextMap;
            setStrikes(msg.strikes);
            setStatus(msg.status);
            setStats(msg.stats);
          } else if (msg.type === 'strikes_batch') {
            const now = Date.now();
            let changed = false;
            for (const s of msg.strikes) {
              if (!strikeMapRef.current.has(s.id)) {
                strikeMapRef.current.set(s.id, { ...s, receivedAtMs: now });
                changed = true;
              }
            }
            if (changed) commitMapToState();
            setStatus(msg.status);
            setStats(msg.stats);
          } else if (msg.type === 'status') {
            setStatus(msg.status);
            setStats(msg.stats);
          }
        } catch {
          // Ignore invalid JSON frames
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setWsConnected(false);
        const attempt = reconnectAttemptRef.current++;
        const delay = Math.min(15000, 1000 * Math.pow(1.6, attempt));
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [commitMapToState]);

  return {
    strikes,
    status,
    stats,
    wsConnected,
    sendViewport,
    sendFocusLocation,
    toggleDemoMode,
    verifyProvider,
  };
}
