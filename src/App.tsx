import { Component, ErrorInfo, ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { DragonLairViewport, ExplorationMode, RenderTelemetry } from './components/DragonLairViewport';
import { ExplorerHud } from './components/ExplorerHud';
import { LairAudioEngine } from './lair/audioEngine';
import { CHAMBER_VISTAS, ChamberId, LoreHotspot } from './lair/worldConfig';

interface BoundaryState {
  error: string | null;
}

class ViewportErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error: error.message || 'Unexpected rendering error.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Sanctum viewport boundary caught error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#080706] text-[#f3eee7] p-8 text-center">
          <h2 className="font-display text-2xl text-amber-400 mb-3">Sanctum Render Interrupted</h2>
          <p className="text-sm text-stone-300 max-w-md mb-6">{this.state.error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm rounded-lg cursor-pointer"
          >
            Reload Sanctum
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [entered, setEntered] = useState(autostart);
  const [activeChamber, setActiveChamber] = useState<ChamberId>('corridor');
  const [explorationMode, setExplorationMode] = useState<ExplorationMode>('orbit');
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [audioMuted, setAudioMuted] = useState(true);
  const [controllerState, setControllerState] = useState<{ connected: boolean; name: string }>({
    connected: false,
    name: '',
  });
  const [exposure, setExposure] = useState(0.86);
  const [bloomEnabled, setBloomEnabled] = useState(true);
  const [torchIntensity, setTorchIntensity] = useState(0.98);
  const [fogDensity, setFogDensity] = useState(0.0165);
  const [walkSpeed, setWalkSpeed] = useState(5.5);
  const [selectedHotspot, setSelectedHotspot] = useState<LoreHotspot | null>(null);
  const [vistaRequestNonce, setVistaRequestNonce] = useState(0);
  const [telemetry, setTelemetry] = useState<RenderTelemetry>({
    fps: 0,
    drawCalls: 0,
    triangles: 0,
    isSoftwareGl: false,
  });

  const audioEngine = useMemo(() => new LairAudioEngine(), []);

  useEffect(() => {
    return () => {
      audioEngine.dispose();
    };
  }, [audioEngine]);

  // Expose live exploration state on document.body for accessibility & verification
  useEffect(() => {
    document.body.dataset.state = entered ? 'exploring' : 'intro';
    document.body.dataset.chamber = activeChamber;
    document.body.dataset.mode = explorationMode;
    document.body.dataset.controller = controllerState.connected ? 'connected' : 'none';
  }, [entered, activeChamber, explorationMode, controllerState.connected]);

  // Global keyboard shortcut: H toggles HUD Cinema Mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && entered) {
        setHudCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entered]);

  const handleEnterLair = useCallback(() => {
    setEntered(true);
    setActiveChamber('corridor');
    setVistaRequestNonce((n) => n + 1);
  }, []);

  const handleSelectChamber = useCallback((id: ChamberId) => {
    setActiveChamber(id);
    setSelectedHotspot(null);
    setVistaRequestNonce((n) => n + 1);
  }, []);

  const handleStepVista = useCallback((direction: -1 | 1) => {
    setSelectedHotspot(null);
    setActiveChamber((prev) => {
      const idx = CHAMBER_VISTAS.findIndex((v) => v.id === prev);
      const safeIdx = idx === -1 ? 0 : idx;
      const nextIdx = (safeIdx + direction + CHAMBER_VISTAS.length) % CHAMBER_VISTAS.length;
      return CHAMBER_VISTAS[nextIdx].id;
    });
    setVistaRequestNonce((n) => n + 1);
  }, []);

  const handleToggleMode = useCallback(() => {
    setExplorationMode((prev) => (prev === 'orbit' ? 'walk' : 'orbit'));
  }, []);

  const handleToggleHud = useCallback(() => {
    setHudCollapsed((prev) => !prev);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioMuted((prev) => {
      const next = !prev;
      audioEngine.setMuted(next);
      return next;
    });
  }, [audioEngine]);

  const handleHotspotSelect = useCallback((spot: LoreHotspot | null) => {
    setSelectedHotspot(spot);
    if (spot) {
      setExplorationMode('orbit');
      setActiveChamber(spot.chamberId);
    }
  }, []);

  const handleControllerChange = useCallback((connected: boolean, name: string) => {
    setControllerState({ connected, name });
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#080706]">
      <ViewportErrorBoundary>
        <DragonLairViewport
          entered={entered}
          activeChamber={activeChamber}
          explorationMode={explorationMode}
          exposure={exposure}
          bloomEnabled={bloomEnabled}
          torchIntensity={torchIntensity}
          fogDensity={fogDensity}
          walkSpeed={walkSpeed}
          selectedHotspot={selectedHotspot}
          vistaRequestNonce={vistaRequestNonce}
          onEnterLair={handleEnterLair}
          onChamberDetected={setActiveChamber}
          onHotspotSelect={handleHotspotSelect}
          onStepVista={handleStepVista}
          onToggleMode={handleToggleMode}
          onToggleAudio={handleToggleAudio}
          onToggleHud={handleToggleHud}
          onControllerChange={handleControllerChange}
          onTelemetryUpdate={setTelemetry}
          audioEngine={audioEngine}
        />

        <ExplorerHud
          entered={entered}
          activeChamber={activeChamber}
          explorationMode={explorationMode}
          hudCollapsed={hudCollapsed}
          audioMuted={audioMuted}
          controllerConnected={controllerState.connected}
          controllerName={controllerState.name}
          exposure={exposure}
          bloomEnabled={bloomEnabled}
          torchIntensity={torchIntensity}
          fogDensity={fogDensity}
          walkSpeed={walkSpeed}
          selectedHotspot={selectedHotspot}
          telemetry={telemetry}
          onEnterLair={handleEnterLair}
          onSelectChamber={handleSelectChamber}
          onChangeMode={setExplorationMode}
          onToggleHud={handleToggleHud}
          onToggleAudio={handleToggleAudio}
          onChangeExposure={setExposure}
          onToggleBloom={() => setBloomEnabled((b) => !b)}
          onChangeTorchIntensity={setTorchIntensity}
          onChangeFogDensity={setFogDensity}
          onChangeWalkSpeed={setWalkSpeed}
          onSelectHotspot={handleHotspotSelect}
        />
      </ViewportErrorBoundary>
    </main>
  );
}
