import { useState } from 'react';
import {
  Flame,
  Globe,
  Layers,
  LocateFixed,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Search,
  Settings,
  Zap,
} from 'lucide-react';
import { LayerMode, MapStyleId } from '../types/lightning';

interface MapControlsProps {
  mapStyle: MapStyleId;
  layerMode: LayerMode;
  isFullscreen: boolean;
  hasUserLocation: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetGlobal: () => void;
  onFocusIndonesia: () => void;
  onDetectMyLocation: () => void;
  onToggleFullscreen: () => void;
  onChangeMapStyle: (style: MapStyleId) => void;
  onChangeLayerMode: (mode: LayerMode) => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
}

export function MapControls({
  mapStyle,
  layerMode,
  isFullscreen,
  hasUserLocation,
  onZoomIn,
  onZoomOut,
  onResetGlobal,
  onFocusIndonesia,
  onDetectMyLocation,
  onToggleFullscreen,
  onChangeMapStyle,
  onChangeLayerMode,
  onOpenSearch,
  onOpenSettings,
}: MapControlsProps) {
  const [openMenu, setOpenMenu] = useState<'style' | 'layer' | null>(null);

  return (
    <div className="fixed right-3 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-2 pointer-events-auto">
      {/* Zoom & View group */}
      <div className="glass-panel rounded-xl p-1 flex flex-col gap-0.5">
        <ControlBtn onClick={onZoomIn} title="Zoom in">
          <Plus className="w-4 h-4" />
        </ControlBtn>
        <ControlBtn onClick={onZoomOut} title="Zoom out">
          <Minus className="w-4 h-4" />
        </ControlBtn>
        <div className="h-px bg-slate-800/80 my-0.5" />
        <ControlBtn onClick={onResetGlobal} title="Reset global view">
          <Globe className="w-4 h-4" />
        </ControlBtn>
        <ControlBtn onClick={onFocusIndonesia} title="Focus Indonesia">
          <span className="text-[10px] font-mono font-bold text-[#FFD43B]">ID</span>
        </ControlBtn>
        <ControlBtn
          active={hasUserLocation}
          onClick={onDetectMyLocation}
          title="Deteksi lokasi saya (GPS)"
        >
          <LocateFixed className="w-4 h-4 text-emerald-400" />
        </ControlBtn>
        <ControlBtn onClick={onToggleFullscreen} title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </ControlBtn>
      </div>

      {/* Layers, Style, Search, Settings group */}
      <div className="glass-panel rounded-xl p-1 flex flex-col gap-0.5 relative">
        {/* Layer Visibility Mode (Bolts / Density / Both) */}
        <div className="relative">
          <ControlBtn
            active={openMenu === 'layer' || layerMode !== 'bolts'}
            onClick={() => setOpenMenu((m) => (m === 'layer' ? null : 'layer'))}
            title="Lightning & density layers"
          >
            {layerMode === 'density' ? (
              <Flame className="w-4 h-4 text-[#FFD43B]" />
            ) : (
              <Layers className="w-4 h-4" />
            )}
          </ControlBtn>

          {openMenu === 'layer' && (
            <div className="absolute right-12 top-0 glass-panel-strong rounded-xl p-2 w-48 space-y-1">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Visualization Layer
              </div>
              {(
                [
                  { id: 'bolts', label: 'Lightning Bolts (Default)', icon: Zap },
                  { id: 'density', label: 'Density Heatmap', icon: Flame },
                  { id: 'both', label: 'Bolts + Density', icon: Layers },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = layerMode === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onChangeLayerMode(item.id);
                      setOpenMenu(null);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 text-left transition-colors ${
                      active
                        ? 'bg-[#FFD43B]/15 text-[#FFD43B] border border-[#FFD43B]/35'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Map Style Selector */}
        <div className="relative">
          <ControlBtn
            active={openMenu === 'style'}
            onClick={() => setOpenMenu((m) => (m === 'style' ? null : 'style'))}
            title="Map style (Dark / Satellite / Standard)"
          >
            <MapIcon className="w-4 h-4" />
          </ControlBtn>

          {openMenu === 'style' && (
            <div className="absolute right-12 top-0 glass-panel-strong rounded-xl p-2 w-40 space-y-1">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Base Map Style
              </div>
              {(
                [
                  { id: 'dark', label: 'Dark Radar' },
                  { id: 'satellite', label: 'Satellite' },
                  { id: 'standard', label: 'Standard' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    onChangeMapStyle(s.id);
                    setOpenMenu(null);
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors ${
                    mapStyle === s.id
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <ControlBtn onClick={onOpenSearch} title="Search location">
          <Search className="w-4 h-4" />
        </ControlBtn>
        <ControlBtn onClick={onOpenSettings} title="Settings & API Diagnostics">
          <Settings className="w-4 h-4" />
        </ControlBtn>
      </div>
    </div>
  );
}

function ControlBtn({
  children,
  onClick,
  title,
  active,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
        active
          ? 'bg-sky-500/20 text-sky-300 border border-sky-400/35'
          : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
      }`}
    >
      {children}
    </button>
  );
}
