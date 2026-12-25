import React from 'react';
import { Box, Camera, Link2, RotateCcw, Unlink2 } from 'lucide-react';
import { BuildingStats, MassingPresetKey } from '../core/types';

interface TopBarProps {
  activePreset: MassingPresetKey | null;
  stats: BuildingStats;
  cameraSync: boolean;
  onSelectPreset: (preset: MassingPresetKey) => void;
  onToggleCameraSync: () => void;
  onResetCamera: () => void;
  onExportSnapshot: () => void;
}

const PRESETS: { id: MassingPresetKey; label: string }[] = [
  { id: 'container-cafe', label: 'Container Café' },
  { id: 'makerspace-pod', label: 'Makerspace Pod' },
  { id: 'expo-pavilion', label: 'Expo Pavilion' },
  { id: 'courtyard-studio', label: 'Courtyard Studio' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activePreset,
  stats,
  cameraSync,
  onSelectPreset,
  onToggleCameraSync,
  onResetCamera,
  onExportSnapshot,
}) => {
  return (
    <header className="top-bar">
      <div className="brand">
        <div className="brand-mark">
          <Box size={15} />
        </div>
        <span className="brand-title">BOOTHCRAFT</span>
        <span className="brand-sub">Modular Space &amp; Booth Planner</span>
      </div>

      <div className="preset-group" role="group" aria-label="Space Presets">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            className={`preset-btn ${activePreset === p.id ? 'active' : ''}`}
            onClick={() => onSelectPreset(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="stats-strip" aria-label="Space Metrics">
        <div className="stat-item">
          <span className="stat-label">Height</span>
          <span className="stat-value">{stats.totalHeight.toFixed(1)}m</span>
        </div>
        <div className="stat-divider" />
        <div className="stat-item">
          <span className="stat-label">Levels</span>
          <span className="stat-value">{stats.floors}</span>
        </div>
        <div className="stat-divider" />
        <div className="stat-item">
          <span className="stat-label">Area</span>
          <span className="stat-value">{stats.grossFloorArea.toLocaleString()} m²</span>
        </div>
        <div className="stat-divider" />
        <div className="stat-item">
          <span className="stat-label">Facade</span>
          <span className="stat-value">{stats.facadeArea.toLocaleString()} m²</span>
        </div>
      </div>

      <div className="header-actions">
        <button
          className="icon-pill-btn"
          onClick={onExportSnapshot}
          title="Download PNG render of current 3D view"
        >
          <Camera size={13} />
          <span>Snapshot</span>
        </button>
        <button
          className={`icon-pill-btn ${cameraSync ? 'active' : ''}`}
          onClick={onToggleCameraSync}
          title="Synchronize camera orbit between CAD and PBR views"
        >
          {cameraSync ? <Link2 size={14} /> : <Unlink2 size={14} />}
          <span>Sync</span>
        </button>
        <button
          className="icon-pill-btn"
          onClick={onResetCamera}
          title="Reset camera angle on both viewports"
        >
          <RotateCcw size={13} />
          <span>Reset</span>
        </button>
      </div>
    </header>
  );
};
