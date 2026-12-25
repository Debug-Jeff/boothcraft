import React, { useRef } from 'react';
import {
  Calculator,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Upload,
} from 'lucide-react';
import { ArchitecturalStyle, BuildingStats, CurrencyCode } from '../core/types';

interface SpaceEstimatorCardProps {
  stats: BuildingStats;
  style: ArchitecturalStyle;
  currency: CurrencyCode;
  open: boolean;
  statusMsg: string | null;
  onToggleOpen: () => void;
  onCurrencyChange: (currency: CurrencyCode) => void;
  onExportSnapshot: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

// Rough modular / light-commercial planning rates per m² of floor area (KES)
const STYLE_RATES_KES: Record<ArchitecturalStyle, { label: string; kesPerSqm: number }> = {
  contemporary: { label: 'Plaster & Steel Frame', kesPerSqm: 58000 },
  'brick-loft': { label: 'Exposed Brick & Glazing', kesPerSqm: 66000 },
  'travertine-bronze': { label: 'Timber & Stone Cladding', kesPerSqm: 74000 },
};

const KES_PER_USD = 129;

function formatMoney(kesAmount: number, currency: CurrencyCode): string {
  if (currency === 'USD') {
    const usd = Math.round(kesAmount / KES_PER_USD);
    return `$${usd.toLocaleString()}`;
  }
  return `KES ${Math.round(kesAmount).toLocaleString()}`;
}

export const SpaceEstimatorCard: React.FC<SpaceEstimatorCardProps> = ({
  stats,
  style,
  currency,
  open,
  statusMsg,
  onToggleOpen,
  onCurrencyChange,
  onExportSnapshot,
  onExportJson,
  onImportJson,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const rate = STYLE_RATES_KES[style];
  const lowEstimateKes = stats.grossFloorArea * rate.kesPerSqm * 0.88;
  const highEstimateKes = stats.grossFloorArea * rate.kesPerSqm * 1.12;

  return (
    <aside className={`estimator-card ${open ? 'is-open' : 'is-collapsed'}`} aria-label="Space Spec & Estimator">
      <button
        type="button"
        className="estimator-header"
        onClick={onToggleOpen}
        aria-expanded={open}
      >
        <span className="estimator-header-left">
          <Calculator size={14} />
          <span>Space Spec &amp; Export</span>
        </span>
        <span className="estimator-header-right">
          <span className="estimator-preview-val">
            {formatMoney(stats.grossFloorArea * rate.kesPerSqm, currency)}
          </span>
          {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </span>
      </button>

      {open && (
        <div className="estimator-body">
          <div className="estimator-row-top">
            <span className="estimator-finish-tag">{rate.label}</span>
            <div className="currency-switch" role="group" aria-label="Currency">
              <button
                type="button"
                className={currency === 'KES' ? 'active' : ''}
                onClick={() => onCurrencyChange('KES')}
              >
                KES
              </button>
              <button
                type="button"
                className={currency === 'USD' ? 'active' : ''}
                onClick={() => onCurrencyChange('USD')}
              >
                USD
              </button>
            </div>
          </div>

          <div className="estimator-metrics">
            <div className="estimator-metric">
              <span>Footprint</span>
              <strong>{stats.footprintArea.toLocaleString()} m²</strong>
            </div>
            <div className="estimator-metric">
              <span>Floor Area</span>
              <strong>{stats.grossFloorArea.toLocaleString()} m²</strong>
            </div>
            <div className="estimator-metric">
              <span>Facade Wall</span>
              <strong>{stats.facadeArea.toLocaleString()} m²</strong>
            </div>
            <div className="estimator-metric">
              <span>Volume</span>
              <strong>{stats.volume.toLocaleString()} m³</strong>
            </div>
          </div>

          <div className="estimator-budget">
            <span className="estimator-budget-label">Rough Build Range (planning only)</span>
            <div className="estimator-budget-value">
              {formatMoney(lowEstimateKes, currency)} &ndash; {formatMoney(highEstimateKes, currency)}
            </div>
            <span className="estimator-budget-sub">
              Based on {formatMoney(rate.kesPerSqm, currency)} / m² &middot; {stats.boxCount} modules
            </span>
          </div>

          <div className="estimator-actions">
            <button type="button" className="est-btn est-btn-primary" onClick={onExportSnapshot}>
              <Camera size={13} />
              <span>Snapshot PNG</span>
            </button>
            <button type="button" className="est-btn" onClick={onExportJson}>
              <Download size={13} />
              <span>Save JSON</span>
            </button>
            <button
              type="button"
              className="est-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} />
              <span>Load JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJson(file);
                e.target.value = '';
              }}
            />
          </div>

          {statusMsg && <div className="estimator-toast">{statusMsg}</div>}

          <div className="estimator-credit">
            <span>BoothCraft Studio</span>
            <span>3D Massing &amp; PBR</span>
          </div>
        </div>
      )}
    </aside>
  );
};
