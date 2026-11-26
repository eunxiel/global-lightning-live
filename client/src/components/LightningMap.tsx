import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import maplibregl, { StyleSpecification } from 'maplibre-gl';
import {
  ActiveLocationFocus,
  LayerMode,
  MapStyleId,
  NormalizedStrike,
  UserLocationState,
} from '../types/lightning';
import { registerBoltSprites } from '../utils/boltSprites';
import { buildRadiusPolygon, buildUserSafetyRings } from '../utils/geo';

export interface LightningMapHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetGlobalView: () => void;
  focusIndonesia: () => void;
  flyTo: (lon: number, lat: number, zoom?: number) => void;
  getViewportBbox: () => { west: number; south: number; east: number; north: number } | null;
}

interface LightningMapProps {
  strikes: NormalizedStrike[];
  referenceTimeMs: number;
  windowDurationMs: number;
  mapStyle: MapStyleId;
  layerMode: LayerMode;
  selectedStrikeId: string | null;
  activeLocation: ActiveLocationFocus | null;
  userLocation: UserLocationState | null;
  enableFlashAnimation: boolean;
  declutterGlobal: boolean;
  isLivePlayback: boolean;
  onSelectStrike: (strike: NormalizedStrike) => void;
  onClearSelection: () => void;
  onViewportChange: (bbox: {
    west: number;
    south: number;
    east: number;
    north: number;
  }) => void;
}

// Initial view frames the entire Indonesian archipelago prominently while allowing seamless global pan/zoom
const INDONESIA_DEFAULT_CENTER: [number, number] = [116.5, -2.2];
const GLOBAL_DEFAULT_CENTER: [number, number] = [80, 4];

/**
 * 100% API-keyless, watermark-free global basemaps:
 * - Dark (default): Esri World Dark Gray Canvas + Dark Gray Reference labels/borders (instant dark radar look)
 * - Satellite: Esri World Imagery + Esri Reference Boundaries & Places
 * - Standard: OpenStreetMap Standard Tiles
 */
function getBasemapStyle(styleId: MapStyleId): StyleSpecification {
  if (styleId === 'satellite') {
    return {
      version: 8,
      sources: {
        esriSat: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 18,
          attribution: 'Tiles &copy; Esri &mdash; World Imagery',
        },
        esriBoundaries: {
          type: 'raster',
          tiles: [
            'https://services.arcgisonline.com/arcgis/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 18,
          attribution: '&copy; Esri Reference',
        },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#050812' } },
        {
          id: 'esri-sat',
          type: 'raster',
          source: 'esriSat',
          paint: { 'raster-brightness-max': 0.85, 'raster-contrast': 0.1 },
        },
        {
          id: 'esri-boundaries',
          type: 'raster',
          source: 'esriBoundaries',
          paint: { 'raster-opacity': 0.85 },
        },
      ],
    };
  }

  if (styleId === 'standard') {
    return {
      version: 8,
      sources: {
        osm: {
          type: 'raster',
          tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          maxzoom: 19,
          attribution: '&copy; OpenStreetMap contributors',
        },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#0b1324' } },
        { id: 'osm-tiles', type: 'raster', source: 'osm' },
      ],
    };
  }

  // Default: Esri World Dark Gray Canvas Base + Reference (crisp dark continents, deep oceans, borders & cities)
  return {
    version: 8,
    sources: {
      darkBase: {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 16,
        attribution: 'Tiles &copy; Esri &mdash; Dark Gray Canvas',
      },
      darkRef: {
        type: 'raster',
        tiles: [
          'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 16,
        attribution: '&copy; Esri Reference',
      },
    },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#050812' } },
      {
        id: 'dark-base',
        type: 'raster',
        source: 'darkBase',
        paint: {
          'raster-brightness-max': 0.92,
          'raster-contrast': 0.22,
          'raster-saturation': -0.1,
        },
      },
      {
        id: 'dark-ref',
        type: 'raster',
        source: 'darkRef',
        paint: {
          'raster-opacity': 0.92,
        },
      },
    ],
  };
}

function getIntensityScale(intensityKA: number | null): number {
  if (intensityKA === null || !Number.isFinite(intensityKA)) return 1.0;
  const abs = Math.abs(intensityKA);
  if (abs < 15) return 0.88;
  if (abs < 35) return 1.0;
  if (abs < 75) return 1.15;
  if (abs < 120) return 1.28;
  return 1.4;
}

function getBoltSpriteName(polarity: NormalizedStrike['polarity'], fresh = false): string {
  const base =
    polarity === 'positive'
      ? 'bolt-positive'
      : polarity === 'negative'
        ? 'bolt-negative'
        : 'bolt-unknown';
  return fresh ? `${base}-fresh` : base;
}

const EMPTY_FC: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

export const LightningMap = forwardRef<LightningMapHandle, LightningMapProps>(
  function LightningMap(
    {
      strikes,
      referenceTimeMs,
      windowDurationMs,
      mapStyle,
      layerMode,
      selectedStrikeId,
      activeLocation,
      userLocation,
      enableFlashAnimation,
      declutterGlobal,
      isLivePlayback,
      onSelectStrike,
      onClearSelection,
      onViewportChange,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<maplibregl.Map | null>(null);
    const styleReadyRef = useRef(false);
    const strikesByIdRef = useRef<Map<string, NormalizedStrike>>(new Map());
    const strikesRef = useRef<NormalizedStrike[]>(strikes);
    const layerModeRef = useRef<LayerMode>(layerMode);
    const declutterRef = useRef<boolean>(declutterGlobal);
    const enableFlashRef = useRef<boolean>(enableFlashAnimation);
    const isLiveRef = useRef<boolean>(isLivePlayback);
    const selectedIdRef = useRef<string | null>(selectedStrikeId);

    strikesRef.current = strikes;
    layerModeRef.current = layerMode;
    declutterRef.current = declutterGlobal;
    enableFlashRef.current = enableFlashAnimation;
    isLiveRef.current = isLivePlayback;
    selectedIdRef.current = selectedStrikeId;

    useEffect(() => {
      const m = new Map<string, NormalizedStrike>();
      for (const s of strikes) m.set(s.id, s);
      strikesByIdRef.current = m;
    }, [strikes]);

    useImperativeHandle(ref, () => ({
      zoomIn: () => mapRef.current?.zoomIn({ duration: 280 }),
      zoomOut: () => mapRef.current?.zoomOut({ duration: 280 }),
      resetGlobalView: () => {
        const isSmall = window.innerWidth < 768;
        mapRef.current?.flyTo({
          center: GLOBAL_DEFAULT_CENTER,
          zoom: isSmall ? 1.3 : 2.0,
          pitch: 0,
          bearing: 0,
          duration: 1100,
          essential: true,
        });
      },
      focusIndonesia: () => {
        const isSmall = window.innerWidth < 768;
        mapRef.current?.flyTo({
          center: [117.2, -2.4],
          zoom: isSmall ? 3.5 : 4.7,
          duration: 1100,
          essential: true,
        });
      },
      flyTo: (lon: number, lat: number, zoom = 8.5) => {
        mapRef.current?.flyTo({
          center: [lon, lat],
          zoom,
          duration: 1000,
          essential: true,
        });
      },
      getViewportBbox: () => {
        const map = mapRef.current;
        if (!map) return null;
        const b = map.getBounds();
        return {
          west: Math.max(-180, b.getWest()),
          south: Math.max(-85, b.getSouth()),
          east: Math.min(180, b.getEast()),
          north: Math.min(85, b.getNorth()),
        };
      },
    }));

    // Build main GeoJSON FeatureCollection for all visible individual lightning bolts
    const mainGeoJson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(() => {
      const safeWindow = Math.max(60000, windowDurationMs);
      const features: GeoJSON.Feature<GeoJSON.Point>[] = new Array(strikes.length);

      for (let i = 0; i < strikes.length; i++) {
        const s = strikes[i];
        const ageMs = Math.max(0, referenceTimeMs - s.timestampMs);
        const ageRatio = Math.min(1, ageMs / safeWindow);
        const intensityScale = getIntensityScale(s.intensityKA);
        const weight =
          s.intensityKA !== null ? Math.min(1, Math.max(0.25, Math.abs(s.intensityKA) / 90)) : 0.45;

        features[i] = {
          type: 'Feature',
          id: s.id,
          geometry: {
            type: 'Point',
            coordinates: [s.longitude, s.latitude],
          },
          properties: {
            id: s.id,
            icon: getBoltSpriteName(s.polarity, false),
            ageRatio,
            intensityScale,
            weight,
            timestampMs: s.timestampMs,
          },
        };
      }

      return { type: 'FeatureCollection', features };
    }, [strikes, referenceTimeMs, windowDurationMs]);

    const selectedGeoJson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(() => {
      if (!selectedStrikeId) return { type: 'FeatureCollection', features: [] };
      const s = strikes.find((item) => item.id === selectedStrikeId);
      if (!s) return { type: 'FeatureCollection', features: [] };
      return {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            id: s.id,
            geometry: {
              type: 'Point',
              coordinates: [s.longitude, s.latitude],
            },
            properties: {
              id: s.id,
              intensityScale: getIntensityScale(s.intensityKA) * 1.4,
            },
          },
        ],
      };
    }, [strikes, selectedStrikeId]);

    const searchRadiusGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
      if (!activeLocation) return EMPTY_FC;
      return buildRadiusPolygon(
        activeLocation.latitude,
        activeLocation.longitude,
        activeLocation.radiusKm,
      );
    }, [activeLocation]);

    const userRingsGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
      if (!userLocation) return EMPTY_FC;
      return buildUserSafetyRings(
        userLocation.latitude,
        userLocation.longitude,
        userLocation.radiusKm,
      );
    }, [userLocation]);

    const userPointGeoJson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(() => {
      if (!userLocation) return { type: 'FeatureCollection', features: [] };
      return {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: [userLocation.longitude, userLocation.latitude],
            },
            properties: {
              label: userLocation.placeName ?? 'Lokasi Saya',
            },
          },
        ],
      };
    }, [userLocation]);

    const mainGeoJsonRef = useRef(mainGeoJson);
    const selectedGeoJsonRef = useRef(selectedGeoJson);
    const searchRadiusRef = useRef(searchRadiusGeoJson);
    const userRingsRef = useRef(userRingsGeoJson);
    const userPointRef = useRef(userPointGeoJson);
    mainGeoJsonRef.current = mainGeoJson;
    selectedGeoJsonRef.current = selectedGeoJson;
    searchRadiusRef.current = searchRadiusGeoJson;
    userRingsRef.current = userRingsGeoJson;
    userPointRef.current = userPointGeoJson;

    const installCustomLayers = async (map: maplibregl.Map) => {
      try {
        await registerBoltSprites(map);
      } catch (err) {
        console.error('Failed to register SVG bolt sprites:', err);
        return;
      }

      // Guard in case map was unmounted during async sprite rasterization
      if (mapRef.current !== map) return;

      if (!map.getSource('search-radius')) {
        map.addSource('search-radius', {
          type: 'geojson',
          data: searchRadiusRef.current,
        });
      }

      if (!map.getSource('user-safety-rings')) {
        map.addSource('user-safety-rings', {
          type: 'geojson',
          data: userRingsRef.current,
        });
      }

      if (!map.getSource('user-location-point')) {
        map.addSource('user-location-point', {
          type: 'geojson',
          data: userPointRef.current,
        });
      }

      if (!map.getSource('lightning-main')) {
        map.addSource('lightning-main', {
          type: 'geojson',
          data: mainGeoJsonRef.current,
        });
      }

      if (!map.getSource('lightning-fresh')) {
        map.addSource('lightning-fresh', {
          type: 'geojson',
          data: EMPTY_FC,
        });
      }

      if (!map.getSource('lightning-selected')) {
        map.addSource('lightning-selected', {
          type: 'geojson',
          data: selectedGeoJsonRef.current,
        });
      }

      // 1. Optional Location Search / Active Monitor boundary ring (NOT a lightning marker)
      if (!map.getLayer('search-radius-fill')) {
        map.addLayer({
          id: 'search-radius-fill',
          type: 'fill',
          source: 'search-radius',
          paint: {
            'fill-color': '#38BDF8',
            'fill-opacity': 0.08,
          },
        });
      }
      if (!map.getLayer('search-radius-outline')) {
        map.addLayer({
          id: 'search-radius-outline',
          type: 'line',
          source: 'search-radius',
          paint: {
            'line-color': '#38BDF8',
            'line-width': 1.5,
            'line-dasharray': [4, 3],
            'line-opacity': 0.78,
          },
        });
      }

      // 1b. Concentric safety distance rings around user's GPS location (10 km danger / 25 km warning / outer advisory)
      if (!map.getLayer('user-safety-rings-fill')) {
        map.addLayer({
          id: 'user-safety-rings-fill',
          type: 'fill',
          source: 'user-safety-rings',
          paint: {
            'fill-color': [
              'match',
              ['get', 'tier'],
              'danger',
              '#F43F5E',
              'warning',
              '#F59E0B',
              '#10B981',
            ],
            'fill-opacity': [
              'match',
              ['get', 'tier'],
              'danger',
              0.08,
              'warning',
              0.04,
              0.03,
            ],
          },
        });
      }
      if (!map.getLayer('user-safety-rings-outline')) {
        map.addLayer({
          id: 'user-safety-rings-outline',
          type: 'line',
          source: 'user-safety-rings',
          paint: {
            'line-color': [
              'match',
              ['get', 'tier'],
              'danger',
              '#FB7185',
              'warning',
              '#FBBF24',
              '#34D399',
            ],
            'line-width': [
              'match',
              ['get', 'tier'],
              'danger',
              1.8,
              'warning',
              1.4,
              1.2,
            ],
            'line-dasharray': [4, 3],
            'line-opacity': 0.82,
          },
        });
      }

      // 2. Optional Lightning Density Heatmap Layer (calculated directly from actual points)
      if (!map.getLayer('lightning-density-heatmap')) {
        map.addLayer({
          id: 'lightning-density-heatmap',
          type: 'heatmap',
          source: 'lightning-main',
          layout: {
            visibility:
              layerModeRef.current === 'density' || layerModeRef.current === 'both'
                ? 'visible'
                : 'none',
          },
          paint: {
            'heatmap-weight': ['get', 'weight'],
            'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 1, 0.7, 6, 1.4, 11, 2.2],
            'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 1, 14, 5, 22, 10, 30],
            'heatmap-opacity': layerModeRef.current === 'both' ? 0.55 : 0.82,
            'heatmap-color': [
              'interpolate',
              ['linear'],
              ['heatmap-density'],
              0,
              'rgba(5, 8, 18, 0)',
              0.15,
              'rgba(91, 33, 182, 0.45)',
              0.38,
              'rgba(56, 189, 248, 0.68)',
              0.68,
              'rgba(255, 212, 59, 0.85)',
              1.0,
              'rgba(255, 255, 255, 0.96)',
            ],
          },
        });
      }

      const showBolts = layerModeRef.current === 'bolts' || layerModeRef.current === 'both';

      // 3. Primary Individual Lightning Bolt Symbol Layer (NO circles, NO dots, NO circular clusters!)
      if (!map.getLayer('lightning-bolts')) {
        map.addLayer({
          id: 'lightning-bolts',
          type: 'symbol',
          source: 'lightning-main',
          layout: {
            visibility: showBolts ? 'visible' : 'none',
            'icon-image': ['get', 'icon'],
            'icon-size': [
              'interpolate',
              ['linear'],
              ['zoom'],
              1.2,
              ['*', 0.44, ['get', 'intensityScale']],
              4.0,
              ['*', 0.58, ['get', 'intensityScale']],
              7.5,
              ['*', 0.78, ['get', 'intensityScale']],
              11.0,
              ['*', 0.96, ['get', 'intensityScale']],
              15.0,
              ['*', 1.18, ['get', 'intensityScale']],
            ],
            'icon-allow-overlap': !declutterRef.current,
            'icon-ignore-placement': !declutterRef.current,
            'symbol-sort-key': ['get', 'timestampMs'],
          },
          paint: {
            'icon-opacity': [
              'interpolate',
              ['linear'],
              ['get', 'ageRatio'],
              0,
              1.0,
              0.15,
              0.9,
              0.5,
              0.65,
              0.85,
              0.42,
              1.0,
              0.25,
            ],
          },
        });
      }

      // 4. Independent Fresh-Strike Flash Layer (newly detected strikes flash individually)
      if (!map.getLayer('lightning-bolts-fresh')) {
        map.addLayer({
          id: 'lightning-bolts-fresh',
          type: 'symbol',
          source: 'lightning-fresh',
          layout: {
            visibility: showBolts ? 'visible' : 'none',
            'icon-image': ['get', 'icon'],
            'icon-size': [
              'interpolate',
              ['linear'],
              ['zoom'],
              1.2,
              ['*', 0.5, ['get', 'flashScale']],
              4.0,
              ['*', 0.65, ['get', 'flashScale']],
              7.5,
              ['*', 0.85, ['get', 'flashScale']],
              11.0,
              ['*', 1.06, ['get', 'flashScale']],
              15.0,
              ['*', 1.28, ['get', 'flashScale']],
            ],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'symbol-sort-key': ['get', 'timestampMs'],
          },
          paint: {
            'icon-opacity': ['get', 'flashOpacity'],
          },
        });
      }

      // 5. Selected Individual Lightning Bolt Highlight (still a bolt SVG, never a circle)
      if (!map.getLayer('lightning-bolt-selected')) {
        map.addLayer({
          id: 'lightning-bolt-selected',
          type: 'symbol',
          source: 'lightning-selected',
          layout: {
            'icon-image': 'bolt-selected',
            'icon-size': [
              'interpolate',
              ['linear'],
              ['zoom'],
              1.2,
              ['*', 0.58, ['get', 'intensityScale']],
              4.0,
              ['*', 0.74, ['get', 'intensityScale']],
              8.0,
              ['*', 0.96, ['get', 'intensityScale']],
              13.0,
              ['*', 1.24, ['get', 'intensityScale']],
            ],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
          paint: {
            'icon-opacity': 1,
          },
        });
      }

      // 6. User GPS Location Crosshair Beacon
      if (!map.getLayer('user-location-beacon-layer')) {
        map.addLayer({
          id: 'user-location-beacon-layer',
          type: 'symbol',
          source: 'user-location-point',
          layout: {
            'icon-image': 'user-location-beacon',
            'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.55, 7, 0.78, 12, 0.95],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
      }

      // Immediately sync latest data refs in case WS data arrived while style/sprites loaded
      (map.getSource('lightning-main') as maplibregl.GeoJSONSource | undefined)?.setData(
        mainGeoJsonRef.current,
      );
      (map.getSource('lightning-selected') as maplibregl.GeoJSONSource | undefined)?.setData(
        selectedGeoJsonRef.current,
      );
      (map.getSource('search-radius') as maplibregl.GeoJSONSource | undefined)?.setData(
        searchRadiusRef.current,
      );
      (map.getSource('user-safety-rings') as maplibregl.GeoJSONSource | undefined)?.setData(
        userRingsRef.current,
      );
      (map.getSource('user-location-point') as maplibregl.GeoJSONSource | undefined)?.setData(
        userPointRef.current,
      );

      styleReadyRef.current = true;
    };

    // Initialize MapLibre GL JS instance once
    useEffect(() => {
      if (!containerRef.current) return;
      const isSmall = window.innerWidth < 768;

      const map = new maplibregl.Map({
        container: containerRef.current,
        style: getBasemapStyle(mapStyle),
        center: INDONESIA_DEFAULT_CENTER,
        zoom: isSmall ? 3.2 : 4.4,
        minZoom: 1.0,
        maxZoom: 16.5,
        attributionControl: false,
      });

      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
      mapRef.current = map;

      const handleStyleReady = () => {
        void installCustomLayers(map);
      };

      map.on('style.load', handleStyleReady);
      map.on('load', handleStyleReady);

      // Handle inline styles that complete synchronously during Map construction
      if (map.isStyleLoaded()) {
        handleStyleReady();
      }

      const handleBoltClick = (
        e: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] },
      ) => {
        const feat = e.features?.[0];
        const id = feat?.properties?.id as string | undefined;
        if (id) {
          const strike = strikesByIdRef.current.get(id);
          if (strike) {
            onSelectStrike(strike);
          }
        }
      };

      const setPointer = () => {
        map.getCanvas().style.cursor = 'pointer';
      };
      const clearPointer = () => {
        map.getCanvas().style.cursor = '';
      };

      map.on('click', 'lightning-bolts', handleBoltClick);
      map.on('click', 'lightning-bolts-fresh', handleBoltClick);
      map.on('mouseenter', 'lightning-bolts', setPointer);
      map.on('mouseleave', 'lightning-bolts', clearPointer);
      map.on('mouseenter', 'lightning-bolts-fresh', setPointer);
      map.on('mouseleave', 'lightning-bolts-fresh', clearPointer);

      map.on('click', (e) => {
        if (!styleReadyRef.current) return;
        const layers = ['lightning-bolts', 'lightning-bolts-fresh'].filter((id) =>
          map.getLayer(id),
        );
        if (layers.length === 0) return;
        const hit = map.queryRenderedFeatures(e.point, { layers });
        if (hit.length === 0 && selectedIdRef.current) {
          onClearSelection();
        }
      });

      let viewportTimer: number | null = null;
      map.on('moveend', () => {
        if (viewportTimer) window.clearTimeout(viewportTimer);
        viewportTimer = window.setTimeout(() => {
          const bounds = map.getBounds();
          onViewportChange({
            west: Math.max(-180, bounds.getWest()),
            south: Math.max(-85, bounds.getSouth()),
            east: Math.min(180, bounds.getEast()),
            north: Math.min(85, bounds.getNorth()),
          });
        }, 450);
      });

      return () => {
        if (viewportTimer) window.clearTimeout(viewportTimer);
        styleReadyRef.current = false;
        map.remove();
        mapRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Handle basemap style switch cleanly (handles both synchronous inline & async styles)
    const prevStyleRef = useRef<MapStyleId>(mapStyle);
    useEffect(() => {
      const map = mapRef.current;
      if (!map || prevStyleRef.current === mapStyle) return;
      prevStyleRef.current = mapStyle;
      styleReadyRef.current = false;
      map.setStyle(getBasemapStyle(mapStyle));
      window.setTimeout(() => {
        if (mapRef.current === map && !styleReadyRef.current && map.isStyleLoaded()) {
          void installCustomLayers(map);
        }
      }, 150);
    }, [mapStyle]);

    // Sync main lightning GeoJSON data
    useEffect(() => {
      const map = mapRef.current;
      if (!map || !styleReadyRef.current) return;
      const src = map.getSource('lightning-main') as maplibregl.GeoJSONSource | undefined;
      src?.setData(mainGeoJson);
    }, [mainGeoJson]);

    // Sync selected lightning bolt
    useEffect(() => {
      const map = mapRef.current;
      if (!map || !styleReadyRef.current) return;
      const src = map.getSource('lightning-selected') as maplibregl.GeoJSONSource | undefined;
      src?.setData(selectedGeoJson);
    }, [selectedGeoJson]);

    // Sync search radius boundary polygon
    useEffect(() => {
      const map = mapRef.current;
      if (!map || !styleReadyRef.current) return;
      const src = map.getSource('search-radius') as maplibregl.GeoJSONSource | undefined;
      src?.setData(searchRadiusGeoJson);
    }, [searchRadiusGeoJson]);

    // Sync user GPS safety rings & location beacon
    useEffect(() => {
      const map = mapRef.current;
      if (!map || !styleReadyRef.current) return;
      const ringsSrc = map.getSource('user-safety-rings') as maplibregl.GeoJSONSource | undefined;
      const pointSrc = map.getSource('user-location-point') as maplibregl.GeoJSONSource | undefined;
      ringsSrc?.setData(userRingsGeoJson);
      pointSrc?.setData(userPointGeoJson);
    }, [userRingsGeoJson, userPointGeoJson]);

    // Sync layer visibility & density heatmap mode
    useEffect(() => {
      const map = mapRef.current;
      if (!map || !styleReadyRef.current) return;
      const showBolts = layerMode === 'bolts' || layerMode === 'both';
      const showDensity = layerMode === 'density' || layerMode === 'both';

      if (map.getLayer('lightning-bolts')) {
        map.setLayoutProperty('lightning-bolts', 'visibility', showBolts ? 'visible' : 'none');
      }
      if (map.getLayer('lightning-bolts-fresh')) {
        map.setLayoutProperty('lightning-bolts-fresh', 'visibility', showBolts ? 'visible' : 'none');
      }
      if (map.getLayer('lightning-density-heatmap')) {
        map.setLayoutProperty(
          'lightning-density-heatmap',
          'visibility',
          showDensity ? 'visible' : 'none',
        );
        map.setPaintProperty(
          'lightning-density-heatmap',
          'heatmap-opacity',
          layerMode === 'both' ? 0.52 : 0.84,
        );
      }
    }, [layerMode]);

    // Sync optional anti-overlap setting
    useEffect(() => {
      const map = mapRef.current;
      if (!map || !styleReadyRef.current || !map.getLayer('lightning-bolts')) return;
      map.setLayoutProperty('lightning-bolts', 'icon-allow-overlap', !declutterGlobal);
      map.setLayoutProperty('lightning-bolts', 'icon-ignore-placement', !declutterGlobal);
    }, [declutterGlobal]);

    // Independent per-strike flash animation loop (updates ONLY fresh strikes < 6.5s old)
    useEffect(() => {
      const tick = () => {
        const map = mapRef.current;
        if (!map || !styleReadyRef.current) return;
        const src = map.getSource('lightning-fresh') as maplibregl.GeoJSONSource | undefined;
        if (!src) return;

        if (!enableFlashRef.current || !isLiveRef.current) {
          src.setData(EMPTY_FC);
          return;
        }

        const now = Date.now();
        const freshFeatures: GeoJSON.Feature<GeoJSON.Point>[] = [];

        for (const s of strikesRef.current) {
          const elapsed = now - s.receivedAtMs;
          if (elapsed < 0 || elapsed > 6500) continue;

          // Independent flash curve per strike based on its own arrival timestamp
          let pulse = 1.0;
          let opacity = 0.95;
          if (elapsed < 750) {
            const p = elapsed / 750;
            pulse = 1.42 - 0.25 * p;
            opacity = 1.0;
          } else if (elapsed < 1600) {
            const p = (elapsed - 750) / 850;
            pulse = 1.17 + 0.14 * Math.sin(p * Math.PI);
            opacity = 0.98;
          } else {
            const p = (elapsed - 1600) / 4900;
            pulse = 1.12 * (1 - 0.12 * p);
            opacity = 0.95 * (1 - p);
          }

          freshFeatures.push({
            type: 'Feature',
            id: s.id,
            geometry: {
              type: 'Point',
              coordinates: [s.longitude, s.latitude],
            },
            properties: {
              id: s.id,
              icon: getBoltSpriteName(s.polarity, true),
              flashScale: getIntensityScale(s.intensityKA) * pulse,
              flashOpacity: Math.max(0, Math.min(1, opacity)),
              timestampMs: s.timestampMs,
            },
          });
        }

        src.setData({ type: 'FeatureCollection', features: freshFeatures });
      };

      const interval = window.setInterval(tick, 220);
      return () => window.clearInterval(interval);
    }, []);

    return (
      <div className="fixed inset-0 w-screen h-screen bg-[#050812]">
        <div ref={containerRef} className="w-full h-full" />
      </div>
    );
  },
);
