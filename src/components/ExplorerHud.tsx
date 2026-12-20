import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Footprints,
  Gamepad2,
  Sliders,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CHAMBER_VISTAS,
  ChamberId,
  LORE_HOTSPOTS,
  LoreHotspot,
  getChamberById,
} from '../lair/worldConfig';
import type { ExplorationMode, RenderTelemetry } from './DragonLairViewport';

type DockTab = 'vistas' | 'explore' | 'atmosphere';

export interface ExplorerHudProps {
  entered: boolean;
  activeChamber: ChamberId;
  explorationMode: ExplorationMode;
  hudCollapsed: boolean;
  audioMuted: boolean;
  controllerConnected: boolean;
  controllerName: string;
  exposure: number;
  bloomEnabled: boolean;
  torchIntensity: number;
  fogDensity: number;
  walkSpeed: number;
  selectedHotspot: LoreHotspot | null;
  telemetry: RenderTelemetry;
  onEnterLair: () => void;
  onSelectChamber: (id: ChamberId) => void;
  onChangeMode: (mode: ExplorationMode) => void;
  onToggleHud: () => void;
  onToggleAudio: () => void;
  onChangeExposure: (val: number) => void;
  onToggleBloom: () => void;
  onChangeTorchIntensity: (val: number) => void;
  onChangeFogDensity: (val: number) => void;
  onChangeWalkSpeed: (val: number) => void;
  onSelectHotspot: (spot: LoreHotspot | null) => void;
}

export function ExplorerHud(props: ExplorerHudProps) {
  const [activeTab, setActiveTab] = useState<DockTab>('vistas');
  const chamber = getChamberById(props.activeChamber);

  if (!props.entered) {
    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-end p-8 sm:p-14 bg-gradient-to-t from-[#080706]/90 via-[#080706]/30 to-transparent">
        <div className="max-w-xl pointer-events-auto">
          <p className="text-xs tracking-wider text-amber-400/90 font-medium mb-2">
            Real-Time WebGL2 Spatial Environment
          </p>
          <h1
            className="font-display text-4xl sm:text-5xl font-semibold text-[#f7f2ea] tracking-tight leading-tight mb-4"
            style={{ textWrap: 'balance' }}
          >
            Sanctum of the Cinder Wyrm
          </h1>
          <p className="text-sm sm:text-base text-stone-300 leading-relaxed mb-7 max-w-lg">
            Explore four interconnected subterranean chambers rendered natively in the browser with procedural PBR stone and gold, custom GLSL magma shaders, and volumetric cavern lighting.
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={props.onEnterLair}
              className="px-7 py-3.5 bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
            >
              Enter Lair
            </button>
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-stone-400">
              <span>WASD / Left Stick Move</span>
              <span aria-hidden="true">·</span>
              <span>Drag / Right Stick Look</span>
              <span aria-hidden="true">·</span>
              <span>{props.controllerConnected ? `${props.controllerName} Ready` : 'Controller Supported'}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
      {/* Top Minimal Chamber Header & Quick Actions */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto px-4 py-2.5 rounded-lg bg-[#0d0b09]/85 border border-white/10">
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-display text-base sm:text-lg font-semibold text-[#f6f1e9] tracking-wide whitespace-nowrap">
              {chamber.name}
            </h1>
            <span className="hidden sm:inline text-xs text-stone-400 whitespace-nowrap">
              · {chamber.subtitle}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-stone-400 mt-0.5">
            <span>{props.explorationMode === 'walk' ? 'First-Person Walk' : 'Orbit Camera'}</span>
            <span aria-hidden="true">·</span>
            <span>
              {props.controllerConnected
                ? 'LS Move · RS Look · LB/RB Vistas'
                : props.explorationMode === 'walk'
                  ? 'WASD + Drag to Look'
                  : 'Drag Orbit · Scroll Zoom'}
            </span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {props.controllerConnected && (
            <div
              className="hidden sm:flex items-center gap-2 px-3 py-2.5 rounded-lg bg-[#0d0b09]/85 border border-amber-500/30 text-xs font-medium text-amber-300 whitespace-nowrap shrink-0"
              title={props.controllerName}
            >
              <Gamepad2 className="w-4 h-4" />
              <span>{props.controllerName}</span>
            </div>
          )}

          <button
            type="button"
            onClick={props.onToggleAudio}
            aria-label={props.audioMuted ? 'Enable Soundscape' : 'Mute Soundscape'}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#0d0b09]/85 hover:bg-[#191512] border border-white/10 text-xs font-medium text-stone-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {props.audioMuted ? <VolumeX className="w-4 h-4 text-stone-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            <span className="hidden sm:inline">{props.audioMuted ? 'Sound Off' : 'Sound On'}</span>
          </button>

          {props.hudCollapsed && (
            <button
              type="button"
              onClick={props.onToggleHud}
              aria-label="Show Controls"
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#0d0b09]/85 hover:bg-[#191512] border border-white/10 text-xs font-medium text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronUp className="w-4 h-4" />
              <span>Show Controls</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Dock Stack (Hotspot Detail + Collapsible Unified Control Bar) */}
      <div className="flex flex-col items-center gap-3 w-full">
        {/* Selected Landmark Detail Popover */}
        {props.selectedHotspot && (
          <div
            role="dialog"
            aria-label={props.selectedHotspot.title}
            className="pointer-events-auto w-[min(460px,92vw)] px-4 py-3.5 rounded-lg bg-[#0e0b09]/92 border border-amber-500/30 flex items-start justify-between gap-4"
          >
            <div>
              <h2 className="font-display text-sm font-semibold text-amber-300">
                {props.selectedHotspot.title}
              </h2>
              <p className="text-xs text-stone-300 mt-1 leading-relaxed">
                {props.selectedHotspot.summary}
              </p>
            </div>
            <button
              type="button"
              onClick={() => props.onSelectHotspot(null)}
              aria-label={`Close ${props.selectedHotspot.title}`}
              className="p-1.5 rounded-md text-stone-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Collapsible Bottom Control Dock */}
        <div
          className={`pointer-events-auto w-[min(860px,94vw)] transition-all duration-300 ease-out ${
            props.hudCollapsed ? 'translate-y-[120%] opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
          }`}
        >
          {/* Collapse Handle centered above dock */}
          <div className="flex justify-center mb-1.5">
            <button
              type="button"
              onClick={props.onToggleHud}
              aria-label="Hide Controls"
              className="flex items-center gap-1.5 px-3.5 py-1 rounded-t-md bg-[#0d0b09]/88 hover:bg-[#191512] border border-b-0 border-white/10 text-xs text-stone-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls (H)</span>
            </button>
          </div>

          <div className="rounded-xl bg-[#0d0b09]/90 border border-white/12 p-3 sm:p-4">
            {/* Dock Header: Segmented Tabs + Exploration Mode Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg" role="tablist" aria-label="Control Panels">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'vistas'}
                  onClick={() => setActiveTab('vistas')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'vistas'
                      ? 'bg-amber-500 text-stone-950'
                      : 'text-stone-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Vistas</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'explore'}
                  onClick={() => setActiveTab('explore')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'explore'
                      ? 'bg-amber-500 text-stone-950'
                      : 'text-stone-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Footprints className="w-3.5 h-3.5" />
                  <span>Explore</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'atmosphere'}
                  onClick={() => setActiveTab('atmosphere')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'atmosphere'
                      ? 'bg-amber-500 text-stone-950'
                      : 'text-stone-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Atmosphere</span>
                </button>
              </div>

              {/* Quick Camera Mode Toggle */}
              <div className="flex items-center gap-1 bg-black/40 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => props.onChangeMode('orbit')}
                  aria-pressed={props.explorationMode === 'orbit'}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    props.explorationMode === 'orbit'
                      ? 'bg-stone-700 text-white'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Orbit</span>
                </button>
                <button
                  type="button"
                  onClick={() => props.onChangeMode('walk')}
                  aria-pressed={props.explorationMode === 'walk'}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    props.explorationMode === 'walk'
                      ? 'bg-stone-700 text-white'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <Footprints className="w-3.5 h-3.5" />
                  <span>Walk (WASD)</span>
                </button>
              </div>
            </div>

            {/* Tab 1: Chamber Vistas */}
            {activeTab === 'vistas' && (
              <div className="pt-3 space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {CHAMBER_VISTAS.map((v) => {
                    const isActive = v.id === props.activeChamber;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => props.onSelectChamber(v.id)}
                        aria-pressed={isActive}
                        className={`px-3 py-2 rounded-lg text-left transition-colors cursor-pointer border ${
                          isActive
                            ? 'bg-amber-500/18 border-amber-500/60 text-amber-200'
                            : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/8 text-stone-300'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{v.name}</div>
                        <div className="text-[11px] text-stone-400 truncate mt-0.5">{v.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-400 pt-0.5">
                  <span className="truncate max-w-2xl">{chamber.description}</span>
                  <span className="text-stone-500 whitespace-nowrap hidden md:inline">
                    {chamber.highlights.join(' · ')}
                  </span>
                </div>
              </div>
            )}

            {/* Tab 2: Exploration & Landmarks */}
            {activeTab === 'explore' && (
              <div className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="walk-speed-slider" className="text-stone-300 font-medium">
                      Walk Speed
                    </label>
                    <span className="font-mono-tabular text-amber-400">{props.walkSpeed.toFixed(1)} m/s</span>
                  </div>
                  <input
                    id="walk-speed-slider"
                    type="range"
                    min={2.5}
                    max={11.0}
                    step={0.5}
                    value={props.walkSpeed}
                    onChange={(e) => props.onChangeWalkSpeed(parseFloat(e.target.value))}
                    className="w-full lair-slider"
                  />
                  <p className="text-[11px] text-stone-400 leading-relaxed">
                    Keyboard: WASD move, Shift sprint, drag look. Controller: LS move/pan, RS look/orbit, LT/RT sprint/zoom, LB/RB vistas, Y mode, A inspect.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs text-stone-300 font-medium">Inspect Architectural Landmarks</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {LORE_HOTSPOTS.map((spot) => (
                      <button
                        key={spot.id}
                        type="button"
                        onClick={() => props.onSelectHotspot(spot)}
                        className="px-2.5 py-1.5 rounded-md bg-white/[0.04] hover:bg-amber-500/20 border border-white/8 text-left text-xs text-stone-200 truncate transition-colors cursor-pointer"
                      >
                        {spot.title}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Atmosphere & Render Pipeline */}
            {activeTab === 'atmosphere' && (
              <div className="pt-3 grid grid-cols-1 sm:grid-cols-4 gap-4 items-center">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="exposure-slider" className="text-stone-300">Exposure</label>
                    <span className="font-mono-tabular text-amber-400">{props.exposure.toFixed(2)}</span>
                  </div>
                  <input
                    id="exposure-slider"
                    type="range"
                    min={0.7}
                    max={1.75}
                    step={0.05}
                    value={props.exposure}
                    onChange={(e) => props.onChangeExposure(parseFloat(e.target.value))}
                    className="w-full lair-slider"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="torch-slider" className="text-stone-300">Fire Glow</label>
                    <span className="font-mono-tabular text-amber-400">{props.torchIntensity.toFixed(2)}x</span>
                  </div>
                  <input
                    id="torch-slider"
                    type="range"
                    min={0.4}
                    max={1.8}
                    step={0.05}
                    value={props.torchIntensity}
                    onChange={(e) => props.onChangeTorchIntensity(parseFloat(e.target.value))}
                    className="w-full lair-slider"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="fog-slider" className="text-stone-300">Cavern Haze</label>
                    <span className="font-mono-tabular text-amber-400">{(props.fogDensity * 1000).toFixed(1)}</span>
                  </div>
                  <input
                    id="fog-slider"
                    type="range"
                    min={0.004}
                    max={0.025}
                    step={0.001}
                    value={props.fogDensity}
                    onChange={(e) => props.onChangeFogDensity(parseFloat(e.target.value))}
                    className="w-full lair-slider"
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={props.onToggleBloom}
                    aria-pressed={props.bloomEnabled}
                    disabled={props.telemetry.isSoftwareGl}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      props.telemetry.isSoftwareGl
                        ? 'bg-white/5 border-white/5 text-stone-500 cursor-not-allowed'
                        : props.bloomEnabled
                          ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                          : 'bg-white/5 border-white/10 text-stone-300'
                    }`}
                  >
                    {props.telemetry.isSoftwareGl
                      ? 'Bloom (GPU Only)'
                      : props.bloomEnabled
                        ? 'UnrealBloom: On'
                        : 'UnrealBloom: Off'}
                  </button>
                  <div className="flex items-center justify-between text-[11px] font-mono-tabular text-stone-400 px-0.5">
                    <span>{props.telemetry.fps} FPS</span>
                    <span>{props.telemetry.drawCalls} Draws</span>
                    <span>{Math.round(props.telemetry.triangles / 1000)}k Tris</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
