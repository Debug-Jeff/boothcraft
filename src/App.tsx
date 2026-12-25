import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three/webgpu';
import {
  ArchitecturalStyle,
  CurrencyCode,
  DragPreviewInfo,
  LightingPreset,
  MassingFace,
  MassingPresetKey,
  MassingState,
  SplitAxis,
  ToolMode,
} from './core/types';
import {
  applyExtrude,
  applyInsetFace,
  applySplitFace,
  computeBuildingStats,
  computeExposedFaces,
  createPresetMassing,
  parseMassingState,
} from './core/massingEngine';
import { dirLabel } from './core/math2d';
import { MassingViewport } from './viewports/MassingViewport';
import {
  BuildingLoadSnapshot,
  BuildingViewport,
  GPUBackendKind,
} from './viewports/BuildingViewport';
import { CameraSyncManager } from './viewports/CameraSync';
import { SplitPane } from './components/SplitPane';
import { TopBar } from './components/TopBar';
import { MassingToolbar } from './components/MassingToolbar';
import { BuildingControls } from './components/BuildingControls';
import { LoadingOverlay } from './components/LoadingOverlay';
import { SpaceEstimatorCard } from './components/SpaceEstimatorCard';

const STORAGE_KEY = 'boothcraft.layout.v1';

const INITIAL_LOAD_SNAPSHOT: BuildingLoadSnapshot = {
  gpuReady: false,
  gpuBackend: null,
  texturesLoaded: 0,
  texturesTotal: 39,
  hdrisLoaded: 0,
  hdrisTotal: 3,
  currentAsset: 'Initializing WebGPU backend…',
  warmedUp: false,
};

interface HistoryState {
  past: MassingState[];
  present: MassingState;
  future: MassingState[];
}

interface SavedBundle {
  version: 1;
  app: 'BoothCraft';
  style: ArchitecturalStyle;
  lighting: LightingPreset;
  massing: MassingState;
}

function findTopFaceId(state: MassingState): string | null {
  const faces = computeExposedFaces(state);
  const topFaces = faces.filter((f) => f.dir === '+y' && !f.locked);
  if (topFaces.length === 0) return null;
  topFaces.sort((a, b) => b.plane - a.plane);
  return topFaces[0].id;
}

function loadInitialLayout(): {
  massing: MassingState;
  preset: MassingPresetKey | null;
  style: ArchitecturalStyle;
  lighting: LightingPreset;
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedBundle>;
      const validMassing = parseMassingState(parsed.massing);
      if (validMassing) {
        return {
          massing: validMassing,
          preset: null,
          style:
            parsed.style === 'brick-loft' ||
            parsed.style === 'travertine-bronze' ||
            parsed.style === 'contemporary'
              ? parsed.style
              : 'brick-loft',
          lighting:
            parsed.lighting === 'daylight' ||
            parsed.lighting === 'twilight' ||
            parsed.lighting === 'golden-hour'
              ? parsed.lighting
              : 'golden-hour',
        };
      }
    }
  } catch {
    /* ignore storage errors */
  }
  return {
    massing: createPresetMassing('container-cafe'),
    preset: 'container-cafe',
    style: 'brick-loft',
    lighting: 'golden-hour',
  };
}

export const App: React.FC = () => {
  const initial = useMemo(() => loadInitialLayout(), []);

  const [history, setHistory] = useState<HistoryState>(() => ({
    past: [],
    present: initial.massing,
    future: [],
  }));
  const [selectedFaceId, setSelectedFaceId] = useState<string | null>(() =>
    findTopFaceId(initial.massing)
  );
  const [hoveredFace, setHoveredFace] = useState<MassingFace | null>(null);
  const [dragInfo, setDragInfo] = useState<DragPreviewInfo | null>(null);
  const [activePreset, setActivePreset] = useState<MassingPresetKey | null>(initial.preset);

  // CAD tool states
  const [toolMode, setToolMode] = useState<ToolMode>('extrude');
  const [splitAxis, setSplitAxis] = useState<SplitAxis>('auto');
  const [floorSnap, setFloorSnap] = useState<boolean>(true);

  // PBR & Estimator states
  const [style, setStyle] = useState<ArchitecturalStyle>(initial.style);
  const [lighting, setLighting] = useState<LightingPreset>(initial.lighting);
  const [showColumns, setShowColumns] = useState<boolean>(true);
  const [postFX, setPostFX] = useState<boolean>(false);
  const [cameraSync, setCameraSync] = useState<boolean>(true);
  const [currency, setCurrency] = useState<CurrencyCode>('KES');
  const [estimatorOpen, setEstimatorOpen] = useState<boolean>(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [gpuBackend, setGpuBackend] = useState<GPUBackendKind | null>(null);
  const [hdriLoading, setHdriLoading] = useState<boolean>(true);
  const [massingReady, setMassingReady] = useState<boolean>(false);
  const [loadSnapshot, setLoadSnapshot] = useState<BuildingLoadSnapshot>(INITIAL_LOAD_SNAPSHOT);

  // Live preview state during drag
  const [previewState, setPreviewState] = useState<MassingState | null>(null);

  const leftHostRef = useRef<HTMLDivElement | null>(null);
  const rightHostRef = useRef<HTMLDivElement | null>(null);
  const massingVpRef = useRef<MassingViewport | null>(null);
  const buildingVpRef = useRef<BuildingViewport | null>(null);
  const syncRef = useRef<CameraSyncManager | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const stateRef = useRef<MassingState>(history.present);
  stateRef.current = history.present;

  const flashStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setStatusMsg(null), 2600);
  }, []);

  // Auto-save layout locally so refreshes keep user edits
  useEffect(() => {
    try {
      const bundle: SavedBundle = {
        version: 1,
        app: 'BoothCraft',
        style,
        lighting,
        massing: history.present,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
    } catch {
      /* ignore quota errors */
    }
  }, [history.present, style, lighting]);

  const commitState = useCallback((next: MassingState, nextFocusFaceId: string | null) => {
    setHistory((h) => ({
      past: [...h.past.slice(-49), h.present],
      present: next,
      future: [],
    }));
    setActivePreset(null);
    setSelectedFaceId(nextFocusFaceId);
  }, []);

  const handleCommitExtrude = useCallback(
    (face: MassingFace, distance: number, insetMargin: number) => {
      const res = applyExtrude(stateRef.current, face, distance, insetMargin);
      if (res.state !== stateRef.current) {
        commitState(res.state, res.newFaceId);
      }
    },
    [commitState]
  );

  const handleCommitSplit = useCallback(
    (face: MassingFace, axis: SplitAxis, ratio: number) => {
      const res = applySplitFace(stateRef.current, face, axis, ratio);
      if (res.state !== stateRef.current) {
        commitState(res.state, res.newFaceId);
      }
    },
    [commitState]
  );

  const handleCommitInset = useCallback(
    (face: MassingFace, margin: number) => {
      const res = applyInsetFace(stateRef.current, face, margin);
      if (res.state !== stateRef.current) {
        commitState(res.state, res.newFaceId);
        setToolMode('extrude');
      }
    },
    [commitState]
  );

  // Mount Three.js Viewports + Camera Sync
  useEffect(() => {
    if (!leftHostRef.current || !rightHostRef.current) return;

    setMassingReady(false);
    setLoadSnapshot(INITIAL_LOAD_SNAPSHOT);

    const massingVp = new MassingViewport(leftHostRef.current, {
      onReady: () => setMassingReady(true),
      onSelectFace: (face) => setSelectedFaceId(face ? face.id : null),
      onHoverFace: (face) => setHoveredFace(face),
      onPreviewState: (preview) => setPreviewState(preview),
      onDragInfo: (info) => setDragInfo(info),
      onCommitExtrude: handleCommitExtrude,
      onCommitSplit: handleCommitSplit,
      onCommitInset: handleCommitInset,
    });

    const buildingVp = new BuildingViewport(rightHostRef.current, {
      onBackendReady: (backend) => setGpuBackend(backend),
      onHdriLoading: (loading) => setHdriLoading(loading),
      onLoadSnapshot: (snap) => setLoadSnapshot(snap),
    });
    const sync = new CameraSyncManager(massingVp, buildingVp, true);

    massingVpRef.current = massingVp;
    buildingVpRef.current = buildingVp;
    syncRef.current = sync;

    return () => {
      sync.dispose();
      massingVp.dispose();
      buildingVp.dispose();
      syncRef.current = null;
      massingVpRef.current = null;
      buildingVpRef.current = null;
    };
  }, [handleCommitExtrude, handleCommitInset, handleCommitSplit]);

  // Sync massing state to Left CAD Viewport
  useEffect(() => {
    massingVpRef.current?.setMassingState(history.present, selectedFaceId);
  }, [history.present, selectedFaceId]);

  useEffect(() => {
    massingVpRef.current?.setToolMode(toolMode);
  }, [toolMode]);

  useEffect(() => {
    massingVpRef.current?.setSplitAxis(splitAxis);
  }, [splitAxis]);

  useEffect(() => {
    massingVpRef.current?.setFloorSnap(floorSnap);
  }, [floorSnap]);

  // Sync live massing + style to Right PBR Building Viewport
  const activeBuildingState = previewState ?? history.present;
  useEffect(() => {
    buildingVpRef.current?.updateBuilding(activeBuildingState, style, showColumns);
  }, [activeBuildingState, style, showColumns]);

  useEffect(() => {
    buildingVpRef.current?.applyLightingPreset(lighting);
  }, [lighting]);

  useEffect(() => {
    buildingVpRef.current?.setPostFXEnabled(postFX);
  }, [postFX]);

  useEffect(() => {
    syncRef.current?.setEnabled(cameraSync);
  }, [cameraSync]);

  // Derived exposed faces & live space metrics
  const exposedFaces = useMemo(() => computeExposedFaces(history.present), [history.present]);
  const selectedFace = useMemo(
    () => exposedFaces.find((f) => f.id === selectedFaceId && !f.locked) ?? null,
    [exposedFaces, selectedFaceId]
  );

  const stats = useMemo(() => {
    const activeFaces = previewState ? computeExposedFaces(previewState) : exposedFaces;
    return computeBuildingStats(
      activeBuildingState,
      activeFaces.filter((f) => !f.locked).length
    );
  }, [activeBuildingState, exposedFaces, previewState]);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const previous = h.past[h.past.length - 1];
      setSelectedFaceId(findTopFaceId(previous));
      setActivePreset(null);
      return {
        past: h.past.slice(0, -1),
        present: previous,
        future: [h.present, ...h.future],
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = h.future[0];
      setSelectedFaceId(findTopFaceId(next));
      setActivePreset(null);
      return {
        past: [...h.past, h.present],
        present: next,
        future: h.future.slice(1),
      };
    });
  }, []);

  const frameStateCamera = useCallback((state: MassingState) => {
    let minX = Infinity,
      maxX = -Infinity,
      maxY = 7.8,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const b of state.boxes) {
      minX = Math.min(minX, b.min[0]);
      maxX = Math.max(maxX, b.max[0]);
      maxY = Math.max(maxY, b.max[1]);
      minZ = Math.min(minZ, b.min[2]);
      maxZ = Math.max(maxZ, b.max[2]);
    }
    const cx = Number.isFinite(minX) ? (minX + maxX) * 0.5 : 0;
    const cz = Number.isFinite(minZ) ? (minZ + maxZ) * 0.5 : 0;
    const span = Number.isFinite(minX) ? Math.max(maxX - minX, maxZ - minZ, 12) : 12;
    const radius = Math.hypot(span * 0.55, maxY * 0.65);
    const dist = Math.max(36, radius * 2.85);
    const targetY = Math.max(4.0, maxY * 0.44);
    syncRef.current?.resetBoth(
      new THREE.Vector3(cx, targetY, cz),
      new THREE.Vector3(cx + dist * 0.66, targetY + dist * 0.38, cz + dist * 0.74)
    );
  }, []);

  const handleSelectPreset = useCallback(
    (preset: MassingPresetKey) => {
      const next = createPresetMassing(preset);
      setHistory((h) => ({
        past: [...h.past.slice(-49), h.present],
        present: next,
        future: [],
      }));
      setActivePreset(preset);
      setSelectedFaceId(findTopFaceId(next));
      setToolMode('extrude');
      frameStateCamera(next);
    },
    [frameStateCamera]
  );

  const handleResetCamera = useCallback(() => {
    frameStateCamera(stateRef.current);
  }, [frameStateCamera]);

  const handleQuickExtrude = useCallback(
    (distance: number, insetMargin = 0) => {
      if (!selectedFace) return;
      handleCommitExtrude(selectedFace, distance, insetMargin);
    },
    [selectedFace, handleCommitExtrude]
  );

  const handleQuickSplit = useCallback(() => {
    if (!selectedFace) return;
    handleCommitSplit(selectedFace, splitAxis, 0.5);
  }, [selectedFace, splitAxis, handleCommitSplit]);

  const handleQuickInset = useCallback(() => {
    if (!selectedFace) return;
    handleCommitInset(selectedFace, 1.4);
  }, [selectedFace, handleCommitInset]);

  const handleExportSnapshot = useCallback(() => {
    const dataUrl = buildingVpRef.current?.captureSnapshot();
    if (!dataUrl) {
      flashStatus('Scene still loading—try again in a moment.');
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `boothcraft-${activePreset ?? 'custom'}-${Date.now()}.png`;
    link.click();
    flashStatus('PNG render saved.');
  }, [activePreset, flashStatus]);

  const handleExportJson = useCallback(() => {
    const bundle: SavedBundle = {
      version: 1,
      app: 'BoothCraft',
      style,
      lighting,
      massing: stateRef.current,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `boothcraft-layout-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    flashStatus('Layout JSON exported.');
  }, [lighting, style, flashStatus]);

  const handleImportJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as Partial<SavedBundle> & {
            boxes?: unknown;
          };
          const massing = parseMassingState(parsed.massing ?? parsed);
          if (!massing) {
            flashStatus('Invalid BoothCraft layout file.');
            return;
          }
          commitState(massing, findTopFaceId(massing));
          if (
            parsed.style === 'contemporary' ||
            parsed.style === 'brick-loft' ||
            parsed.style === 'travertine-bronze'
          ) {
            setStyle(parsed.style);
          }
          if (
            parsed.lighting === 'daylight' ||
            parsed.lighting === 'golden-hour' ||
            parsed.lighting === 'twilight'
          ) {
            setLighting(parsed.lighting);
          }
          frameStateCamera(massing);
          flashStatus(`Loaded layout (${massing.boxes.length} modules).`);
        } catch {
          flashStatus('Could not parse JSON file.');
        }
      };
      reader.readAsText(file);
    },
    [commitState, flashStatus, frameStateCamera]
  );

  // Global keyboard shortcuts (E, S, K, I, G, Ctrl+Z, Ctrl+Y)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (key === 'e') setToolMode('extrude');
      else if (key === 's') setToolMode('setback');
      else if (key === 'k') setToolMode('split');
      else if (key === 'i') setToolMode('inset');
      else if (key === 'g') setFloorSnap((v) => !v);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleUndo]);

  return (
    <div className="app-shell">
      <LoadingOverlay massingReady={massingReady} snapshot={loadSnapshot} />

      <TopBar
        activePreset={activePreset}
        stats={stats}
        cameraSync={cameraSync}
        onSelectPreset={handleSelectPreset}
        onToggleCameraSync={() => setCameraSync((v) => !v)}
        onResetCamera={handleResetCamera}
        onExportSnapshot={handleExportSnapshot}
      />

      <SplitPane
        left={
          <>
            <div ref={leftHostRef} className="viewport-canvas-host" />

            <div className="viewport-header">
              <div className="view-badge">
                <span className="view-dot cad" />
                <span className="view-badge-title">CAD MASSING</span>
                <span className="view-badge-sub">Drag any face to extrude or carve</span>
              </div>

              {hoveredFace && !dragInfo && (
                <div className="hover-pill">
                  {dirLabel(hoveredFace.dir)} · {hoveredFace.width.toFixed(1)}×
                  {hoveredFace.height.toFixed(1)}m
                </div>
              )}
            </div>

            {dragInfo && dragInfo.active && (
              <div
                className={`drag-badge ${
                  dragInfo.isCarve ? 'carve' : dragInfo.isSetback ? 'setback' : 'extrude'
                }`}
                style={{ left: dragInfo.screenX, top: dragInfo.screenY }}
              >
                {dragInfo.label}
              </div>
            )}

            <MassingToolbar
              toolMode={toolMode}
              splitAxis={splitAxis}
              floorSnap={floorSnap}
              canUndo={history.past.length > 0}
              canRedo={history.future.length > 0}
              selectedFace={selectedFace}
              onToolChange={setToolMode}
              onSplitAxisChange={setSplitAxis}
              onToggleFloorSnap={() => setFloorSnap((v) => !v)}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onResetBox={() => handleSelectPreset('container-cafe')}
              onQuickExtrude={handleQuickExtrude}
              onQuickSplit={handleQuickSplit}
              onQuickInset={handleQuickInset}
            />
          </>
        }
        right={
          <>
            <div ref={rightHostRef} className="viewport-canvas-host" />

            <div className="viewport-header">
              <div className="view-badge">
                <span className="view-dot pbr" />
                <span className="view-badge-title">LIVE PBR PREVIEW</span>
                <span className="view-badge-sub">Real-time Materials &amp; HDRI</span>
              </div>

              <div className="right-status-pills">
                {hdriLoading && <span className="status-pill loading">Loading HDRI…</span>}
                {gpuBackend && (
                  <span className={`status-pill ${gpuBackend === 'WebGPU' ? 'webgpu' : 'webgl'}`}>
                    <span className="status-dot" />
                    {gpuBackend}
                  </span>
                )}
              </div>
            </div>

            <BuildingControls
              style={style}
              lighting={lighting}
              showColumns={showColumns}
              postFX={postFX}
              onStyleChange={setStyle}
              onLightingChange={setLighting}
              onToggleColumns={() => setShowColumns((v) => !v)}
              onTogglePostFX={() => setPostFX((v) => !v)}
            />

            <SpaceEstimatorCard
              stats={stats}
              style={style}
              currency={currency}
              open={estimatorOpen}
              statusMsg={statusMsg}
              onToggleOpen={() => setEstimatorOpen((v) => !v)}
              onCurrencyChange={setCurrency}
              onExportSnapshot={handleExportSnapshot}
              onExportJson={handleExportJson}
              onImportJson={handleImportJson}
            />
          </>
        }
      />
    </div>
  );
};

export default App;
