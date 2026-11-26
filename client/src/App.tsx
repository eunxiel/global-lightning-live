import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActiveLocationFocus,
  LayerMode,
  MapStyleId,
  NormalizedStrike,
  ReverseGeocodeResult,
  TimelineWindowId,
  UserLocationState,
} from './types/lightning';
import { useLightningStream } from './hooks/useLightningStream';
import { useIsMobile } from './hooks/useWindowSize';
import { haversineKm } from './utils/geo';
import { LightningMap, LightningMapHandle } from './components/LightningMap';
import { TopStatusBar } from './components/TopStatusBar';
import { DemoBanner } from './components/DemoBanner';
import { StatsPanel } from './components/StatsPanel';
import { StrikeDetailPanel } from './components/StrikeDetailPanel';
import { MyLocationPanel } from './components/MyLocationPanel';
import { TimelineBar } from './components/TimelineBar';
import { MapControls } from './components/MapControls';
import {
  ActiveLocationBadge,
  LocationSearchModal,
} from './components/LocationSearchModal';
import { SettingsApiModal } from './components/SettingsApiModal';

const WINDOW_DURATION_MS: Record<TimelineWindowId, number> = {
  live: 60 * 60 * 1000, // LIVE shows rolling last 60m with age fade
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '30m': 30 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '3h': 3 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
};

const WINDOW_LABELS: Record<TimelineWindowId, string> = {
  live: 'Live 1h',
  '5m': '5m',
  '15m': '15m',
  '30m': '30m',
  '1h': '1h',
  '3h': '3h',
  '24h': '24h',
};

export default function App() {
  const isMobile = useIsMobile();
  const mapRef = useRef<LightningMapHandle | null>(null);

  const {
    strikes,
    status,
    stats,
    wsConnected,
    sendViewport,
    sendFocusLocation,
    toggleDemoMode,
    verifyProvider,
  } = useLightningStream();

  const [mapStyle, setMapStyle] = useState<MapStyleId>('dark');
  const [layerMode, setLayerMode] = useState<LayerMode>('bolts');
  const [selectedStrike, setSelectedStrike] = useState<NormalizedStrike | null>(null);
  const [activeLocation, setActiveLocation] = useState<ActiveLocationFocus | null>(null);
  const [userLocation, setUserLocation] = useState<UserLocationState | null>(null);
  const [locatingUser, setLocatingUser] = useState(false);
  const [scanningNearby, setScanningNearby] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [enableFlashAnimation, setEnableFlashAnimation] = useState(true);
  const [declutterGlobal, setDeclutterGlobal] = useState(false);

  // Timeline state
  const [selectedWindow, setSelectedWindow] = useState<TimelineWindowId>('live');
  const [playbackRatio, setPlaybackRatio] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [clockNowMs, setClockNowMs] = useState<number>(() => Date.now());

  const isLivePlayback = playbackRatio >= 0.999 && !isPlaying;

  // Keep live reference clock ticking smoothly every 1s
  useEffect(() => {
    const id = window.setInterval(() => setClockNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Timeline playback advancement loop
  useEffect(() => {
    if (!isPlaying) return;
    const stepMs = 120;
    const id = window.setInterval(() => {
      setPlaybackRatio((prev) => {
        const next = prev + 0.008;
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  // Global keyboard shortcuts (Ctrl+K search, Esc close)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (selectedStrike) setSelectedStrike(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, settingsOpen, selectedStrike]);

  // Track fullscreen state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const windowDurationMs = WINDOW_DURATION_MS[selectedWindow];

  // Reference timestamp driven by timeline scrubber
  const referenceTimeMs = useMemo(() => {
    const startMs = clockNowMs - windowDurationMs;
    return Math.round(startMs + playbackRatio * windowDurationMs);
  }, [clockNowMs, windowDurationMs, playbackRatio]);

  // Filter cached strikes strictly within the active time window (and <= scrubbed reference timestamp)
  const visibleStrikes = useMemo(() => {
    const windowStart = clockNowMs - windowDurationMs;
    const trailStart = isLivePlayback
      ? windowStart
      : Math.max(windowStart, referenceTimeMs - Math.min(windowDurationMs, 30 * 60 * 1000));

    return strikes.filter(
      (s) => s.timestampMs >= trailStart && s.timestampMs <= referenceTimeMs,
    );
  }, [strikes, clockNowMs, windowDurationMs, referenceTimeMs, isLivePlayback]);

  // Nearby strike count for selected search location
  const nearbyStrikeCount = useMemo(() => {
    if (!activeLocation) return 0;
    let count = 0;
    for (const s of visibleStrikes) {
      if (
        haversineKm(
          activeLocation.latitude,
          activeLocation.longitude,
          s.latitude,
          s.longitude,
        ) <= activeLocation.radiusKm
      ) {
        count++;
      }
    }
    return count;
  }, [activeLocation, visibleStrikes]);

  const handleSelectWindow = useCallback((w: TimelineWindowId) => {
    setSelectedWindow(w);
    setIsPlaying(false);
    setPlaybackRatio(1);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    setPlaybackRatio((prev) => (prev >= 0.99 ? 0 : prev));
    setIsPlaying(true);
  }, [isPlaying]);

  const handleReplay = useCallback(() => {
    setPlaybackRatio(0);
    setIsPlaying(true);
  }, []);

  const handleScrub = useCallback((ratio: number) => {
    setIsPlaying(false);
    setPlaybackRatio(ratio);
  }, []);

  const handleReturnToLive = useCallback(() => {
    setIsPlaying(false);
    setSelectedWindow('live');
    setPlaybackRatio(1);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    } else {
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  const handleSelectLocation = useCallback(
    (loc: ActiveLocationFocus) => {
      setUserLocation(null);
      setActiveLocation(loc);
      const zoom = loc.radiusKm >= 350 ? 5.5 : loc.radiusKm >= 150 ? 7.0 : 8.5;
      mapRef.current?.flyTo(loc.longitude, loc.latitude, zoom);
      sendFocusLocation(loc.latitude, loc.longitude, loc.radiusKm);
    },
    [sendFocusLocation],
  );

  const scanAroundCoordinates = useCallback(
    async (lat: number, lon: number, radiusKm: number) => {
      setScanningNearby(true);
      try {
        await fetch('/api/focus', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat, lon, radiusKm }),
        });
      } catch {
        // fallback via WS focus
        sendFocusLocation(lat, lon, radiusKm);
      } finally {
        setScanningNearby(false);
      }
    },
    [sendFocusLocation],
  );

  const handleDetectMyLocation = useCallback(() => {
    setGeoError(null);
    if (!('geolocation' in navigator)) {
      setGeoError('Browser Anda tidak mendukung deteksi lokasi GPS. Gunakan pencarian lokasi (Ctrl+K).');
      return;
    }

    setLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lon = Number(pos.coords.longitude.toFixed(5));
        const accuracyM = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : null;
        const radiusKm = 100;

        setActiveLocation(null);
        setUserLocation({
          latitude: lat,
          longitude: lon,
          accuracyM,
          placeName: 'Mendeteksi nama wilayah...',
          country: null,
          radiusKm,
        });
        setLocatingUser(false);
        mapRef.current?.flyTo(lon, lat, 8.8);

        // Immediately scan real Xweather lightning around user's GPS coordinates
        void scanAroundCoordinates(lat, lon, radiusKm);

        // Reverse geocode user's city/district/country
        try {
          const res = await fetch(`/api/geocode/reverse?lat=${lat}&lon=${lon}`);
          if (res.ok) {
            const geo = (await res.json()) as ReverseGeocodeResult;
            const place =
              [geo.nearestCity, geo.region].filter(Boolean).join(', ') ||
              geo.country ||
              'Lokasi Saya';
            setUserLocation((prev) =>
              prev && prev.latitude === lat && prev.longitude === lon
                ? { ...prev, placeName: place, country: geo.country }
                : prev,
            );
          }
        } catch {
          setUserLocation((prev) =>
            prev ? { ...prev, placeName: 'Lokasi Saya' } : prev,
          );
        }
      },
      (err) => {
        setLocatingUser(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            'Izin lokasi ditolak browser. Aktifkan izin lokasi di bilah alamat browser atau pilih kota lewat Search.',
          );
        } else if (err.code === err.TIMEOUT) {
          setGeoError('Deteksi GPS timeout. Coba lagi atau pilih lokasi manual lewat Search.');
        } else {
          setGeoError('Lokasi tidak dapat dideteksi saat ini. Anda bisa memilih kota lewat Search.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, [scanAroundCoordinates]);

  const handleUpdateUserRadius = useCallback(
    (radiusKm: number) => {
      setUserLocation((prev) => {
        if (!prev) return null;
        void scanAroundCoordinates(prev.latitude, prev.longitude, radiusKm);
        return { ...prev, radiusKm };
      });
    },
    [scanAroundCoordinates],
  );

  const handleUpdateLocationRadius = useCallback(
    (radiusKm: number) => {
      setActiveLocation((prev) => {
        if (!prev) return null;
        sendFocusLocation(prev.latitude, prev.longitude, radiusKm);
        return { ...prev, radiusKm };
      });
    },
    [sendFocusLocation],
  );

  const handleReturnGlobal = useCallback(() => {
    setActiveLocation(null);
    mapRef.current?.resetGlobalView();
  }, []);

  const handleFlyToStrike = useCallback(
    (lat: number, lon: number, id?: string) => {
      mapRef.current?.flyTo(lon, lat, 9.2);
      if (id) {
        const found = strikes.find((s) => s.id === id);
        if (found) setSelectedStrike(found);
      }
    },
    [strikes],
  );

  const handleScanIndonesia = useCallback(async () => {
    mapRef.current?.focusIndonesia();
    await fetch('/api/scan-indonesia', { method: 'POST' });
  }, []);

  const handleScanViewport = useCallback(async () => {
    const bbox = mapRef.current?.getViewportBbox();
    if (!bbox) return;
    await fetch('/api/scan-viewport', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bbox),
    });
  }, []);

  const hasTopBanner = Boolean(
    status &&
      (status.isDemoMode ||
        status.connectionState === 'API_ERROR' ||
        status.connectionState === 'OFFLINE' ||
        (status.connectionState === 'LIVE' && status.verification.entitlement === 'standard')),
  );

  // Show the search location ring only when user explicitly searches a location (user GPS has its own 3 safety rings)
  const displayedLocationRing = useMemo<ActiveLocationFocus | null>(() => {
    if (userLocation) return null;
    return activeLocation;
  }, [userLocation, activeLocation]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#050812] select-none">
      {/* Full-Screen Interactive World Map (90%+ screen occupancy) */}
      <LightningMap
        ref={mapRef}
        strikes={visibleStrikes}
        referenceTimeMs={referenceTimeMs}
        windowDurationMs={windowDurationMs}
        mapStyle={mapStyle}
        layerMode={layerMode}
        selectedStrikeId={selectedStrike?.id ?? null}
        activeLocation={displayedLocationRing}
        userLocation={userLocation}
        enableFlashAnimation={enableFlashAnimation}
        declutterGlobal={declutterGlobal}
        isLivePlayback={isLivePlayback}
        onSelectStrike={setSelectedStrike}
        onClearSelection={() => setSelectedStrike(null)}
        onViewportChange={sendViewport}
      />

      {/* Minimal Floating Top Status Bar */}
      <TopStatusBar
        status={status}
        wsConnected={wsConnected}
        locatingUser={locatingUser}
        hasUserLocation={Boolean(userLocation)}
        onDetectMyLocation={handleDetectMyLocation}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onFocusIndonesia={() => mapRef.current?.focusIndonesia()}
        onResetGlobal={handleReturnGlobal}
      />

      {/* Geolocation Error Toast */}
      {geoError && (
        <div className="fixed top-[104px] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-md pointer-events-auto">
          <div className="glass-panel-strong border-amber-400/40 bg-[#1f1608]/90 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-100">
            <span>{geoError}</span>
            <button
              onClick={() => setGeoError(null)}
              className="px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 shrink-0"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Explicit Demo Mode / API Entitlement / Standard Tier Banner */}
      <DemoBanner
        status={status}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleDemo={(demo) => void toggleDemoMode(demo)}
        onVerify={() => void verifyProvider()}
        onScanIndonesia={handleScanIndonesia}
        onScanViewport={handleScanViewport}
      />

      {/* Floating Global Statistics HUD */}
      <StatsPanel
        stats={stats}
        visibleCount={visibleStrikes.length}
        windowLabel={WINDOW_LABELS[selectedWindow]}
        isMobile={isMobile}
        hasBanner={hasTopBanner}
        onFlyToStrike={handleFlyToStrike}
      />

      {/* Minimal Right Floating Map Controls */}
      <MapControls
        mapStyle={mapStyle}
        layerMode={layerMode}
        isFullscreen={isFullscreen}
        hasUserLocation={Boolean(userLocation)}
        onZoomIn={() => mapRef.current?.zoomIn()}
        onZoomOut={() => mapRef.current?.zoomOut()}
        onResetGlobal={handleReturnGlobal}
        onFocusIndonesia={() => mapRef.current?.focusIndonesia()}
        onDetectMyLocation={handleDetectMyLocation}
        onToggleFullscreen={handleToggleFullscreen}
        onChangeMapStyle={setMapStyle}
        onChangeLayerMode={setLayerMode}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* My Location Nearby Lightning Safety Panel */}
      {userLocation && (
        <MyLocationPanel
          userLocation={userLocation}
          strikes={visibleStrikes}
          scanning={scanningNearby}
          isMobile={isMobile}
          onScanNearby={() =>
            void scanAroundCoordinates(
              userLocation.latitude,
              userLocation.longitude,
              userLocation.radiusKm,
            )
          }
          onCenterUser={() =>
            mapRef.current?.flyTo(userLocation.longitude, userLocation.latitude, 9.0)
          }
          onUpdateRadius={handleUpdateUserRadius}
          onSelectStrike={(s) => {
            setSelectedStrike(s);
            mapRef.current?.flyTo(s.longitude, s.latitude, 10.5);
          }}
          onClose={() => setUserLocation(null)}
        />
      )}

      {/* Active Location Focus Telemetry Pill */}
      {activeLocation && !userLocation && (
        <ActiveLocationBadge
          location={activeLocation}
          nearbyStrikeCount={nearbyStrikeCount}
          onUpdateRadius={handleUpdateLocationRadius}
          onReturnGlobal={handleReturnGlobal}
        />
      )}

      {/* Floating Individual Lightning Observation Panel / Mobile Bottom Sheet */}
      <StrikeDetailPanel
        strike={selectedStrike}
        isMobile={isMobile}
        onClose={() => setSelectedStrike(null)}
      />

      {/* Bottom Interactive Horizontal Timeline */}
      <TimelineBar
        selectedWindow={selectedWindow}
        maxAvailableHours={status?.historicalWindowHours ?? 1}
        isPlaying={isPlaying}
        playbackOffsetRatio={playbackRatio}
        referenceTimeMs={referenceTimeMs}
        isLiveMode={isLivePlayback}
        onSelectWindow={handleSelectWindow}
        onTogglePlay={handleTogglePlay}
        onReplay={handleReplay}
        onScrub={handleScrub}
        onReturnToLive={handleReturnToLive}
      />

      {/* Global Location Search Modal */}
      <LocationSearchModal
        open={searchOpen}
        defaultRadiusKm={activeLocation?.radiusKm ?? 100}
        onClose={() => setSearchOpen(false)}
        onSelectLocation={handleSelectLocation}
      />

      {/* Xweather API Diagnostics & Display Settings Modal */}
      <SettingsApiModal
        open={settingsOpen}
        status={status}
        enableFlashAnimation={enableFlashAnimation}
        declutterGlobal={declutterGlobal}
        onClose={() => setSettingsOpen(false)}
        onToggleFlash={setEnableFlashAnimation}
        onToggleDeclutter={setDeclutterGlobal}
        onToggleDemoMode={toggleDemoMode}
        onVerifyProvider={verifyProvider}
      />
    </main>
  );
}
