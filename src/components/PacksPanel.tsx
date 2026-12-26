import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HardDrive,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {useRef, useState} from 'react';
import type {ApiLayerMeta} from '../lib/apiConnector';
import type {UploadedLayerMeta} from '../lib/mapUploads';
import {
  BUNDLED_CORE_GZ_MANIFEST_URL,
  BUNDLED_CORE_MANIFEST_URL,
  BUNDLED_FREIGHT_MANIFEST_URL,
  BUNDLED_TEXAS_CORE_MANIFEST_URL,
  BUNDLED_TEXAS_FREIGHT_MANIFEST_URL,
  BUNDLED_US_AIRPORTS_GZ_MANIFEST_URL,
  BUNDLED_US_AIRPORTS_MANIFEST_URL,
  BUNDLED_US_COUNTIES_GZ_MANIFEST_URL,
  BUNDLED_US_COUNTIES_MANIFEST_URL,
  BUNDLED_US_DOCKS_GZ_MANIFEST_URL,
  BUNDLED_US_DOCKS_MANIFEST_URL,
  BUNDLED_US_FREIGHT_GZ_MANIFEST_URL,
  BUNDLED_US_FREIGHT_MANIFEST_URL,
  BUNDLED_US_HARBORS_GZ_MANIFEST_URL,
  BUNDLED_US_HARBORS_MANIFEST_URL,
  BUNDLED_US_RAILS_GZ_MANIFEST_URL,
  BUNDLED_US_RAILS_MANIFEST_URL,
  formatBytes,
  isSecureOfflineCapable,
  MAX_FEATURES_PER_LAYER,
  MAX_GZ_FILE_BYTES,
  MAX_PACK_TOTAL_BYTES,
  MAX_RAW_FILE_BYTES,
  PACK_SCHEMA,
} from '../lib/packEngine';
import type {InstalledPackRecord, PackStorageStatus} from '../lib/types';
import type {UserLayerUnlock} from '../lib/unlocks';
import {ApiConnector} from './ApiConnector';
import {MapFileUploader} from './MapFileUploader';

interface PacksPanelProps {
  installedPacks: InstalledPackRecord[];
  storageStatus: PackStorageStatus;
  busyPackAction: boolean;
  packFeedback: {kind: 'success' | 'error'; message: string} | null;
  layerFeatureCounts?: Record<string, number>;
  onVerifyAllPacks?: () => void;
  unlocks: Record<string, UserLayerUnlock>;
  apiMetas: Record<string, ApiLayerMeta>;
  uploadedMetas: UploadedLayerMeta[];
  preselectedApiLayerId?: string | null;
  onClearPreselectedApiLayer?: () => void;
  preselectedUploadLayerId?: string | null;
  onClearPreselectedUploadLayer?: () => void;
  onUnlockLayer: (layerId: string) => void;
  onConnectApiLayer: (layerId: string, url: string, scope: 'dfw' | 'texas') => Promise<void>;
  onDeleteApiLayer: (layerId: string) => Promise<void>;
  onUploadMapFile: (params: {
    file: File;
    targetLayerId: string;
    customLabel: string;
    color: string;
  }) => Promise<void>;
  onZoomToLayer: (bbox: [number, number, number, number]) => void;
  onDeleteUploadedLayer: (layerId: string) => Promise<void>;
  onInstallFromUrl: (manifestUrl: string, origin: 'bundled' | 'downloaded-gz') => void;
  onImportLocalFiles: (files: FileList) => void;
  onDeletePack: (packId: string) => void;
  onRequestPersistentStorage: () => Promise<void>;
}

export function PacksPanel({
  installedPacks,
  storageStatus,
  busyPackAction,
  packFeedback,
  layerFeatureCounts = {},
  onVerifyAllPacks,
  unlocks,
  apiMetas,
  uploadedMetas,
  preselectedApiLayerId,
  onClearPreselectedApiLayer,
  preselectedUploadLayerId,
  onClearPreselectedUploadLayer,
  onUnlockLayer,
  onConnectApiLayer,
  onDeleteApiLayer,
  onUploadMapFile,
  onZoomToLayer,
  onDeleteUploadedLayer,
  onInstallFromUrl,
  onImportLocalFiles,
  onDeletePack,
  onRequestPersistentStorage,
}: PacksPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [requestingPersist, setRequestingPersist] = useState(false);

  const canInstall = isSecureOfflineCapable() && !busyPackAction;
  const hasUsCounties = installedPacks.some((p) => p.packId === 'us-counties');
  const hasUsCountiesGz = installedPacks.some((p) => p.packId === 'us-counties-gz');
  const hasUsRails = installedPacks.some((p) => p.packId === 'us-rails');
  const hasUsRailsGz = installedPacks.some((p) => p.packId === 'us-rails-gz');
  const hasUsFreight = installedPacks.some((p) => p.packId === 'us-freight');
  const hasUsFreightGz = installedPacks.some((p) => p.packId === 'us-freight-gz');
  const hasUsAirports = installedPacks.some((p) => p.packId === 'us-airports');
  const hasUsAirportsGz = installedPacks.some((p) => p.packId === 'us-airports-gz');
  const hasUsHarbors = installedPacks.some((p) => p.packId === 'us-harbors');
  const hasUsHarborsGz = installedPacks.some((p) => p.packId === 'us-harbors-gz');
  const hasUsDocks = installedPacks.some((p) => p.packId === 'us-docks');
  const hasUsDocksGz = installedPacks.some((p) => p.packId === 'us-docks-gz');
  const hasTxCore = installedPacks.some((p) => p.packId === 'texas-core');
  const hasTxFreight = installedPacks.some((p) => p.packId === 'texas-freight');
  const hasCoreRaw = installedPacks.some((p) => p.packId === 'core-ntx');
  const hasCoreGz = installedPacks.some((p) => p.packId === 'core-ntx-gz');
  const hasFreight = installedPacks.some((p) => p.packId === 'ntx-freight');

  const handlePersistClick = async () => {
    setRequestingPersist(true);
    try {
      await onRequestPersistentStorage();
    } finally {
      setRequestingPersist(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Secure context guard (required for LAN HTTP on mobile) */}
      {!isSecureOfflineCapable() && (
        <div
          role="alert"
          className="rounded-xl border border-[#b54224]/35 bg-[#fdf3f0] p-3.5 text-xs leading-relaxed text-[#6f2916]"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#b54224]" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#6f2916]">HTTPS or localhost required</p>
              <p className="mt-1">
                Plain HTTP disables the service worker, Cache Storage, and crypto.subtle SHA-256
                verification on mobile browsers. Pack downloads and installs are disabled until opened over
                HTTPS or localhost.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Action feedback */}
      {packFeedback && (
        <div
          role={packFeedback.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border p-3 text-xs leading-relaxed ${
            packFeedback.kind === 'error'
              ? 'border-[#b54224]/35 bg-[#fdf3f0] text-[#6f2916]'
              : 'border-[#1f4e5f]/25 bg-[#eef4f6] text-[#173c4a]'
          }`}
        >
          <div className="flex items-start gap-2">
            {packFeedback.kind === 'error' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#b54224]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
            )}
            <span>{packFeedback.message}</span>
          </div>
        </div>
      )}

      {/* Offline region health card */}
      <section
        aria-label="Offline region health"
        className="space-y-2.5 rounded-xl border border-[#1f4e5f]/25 bg-[#eef4f6]/75 p-3.5 text-xs"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 font-semibold text-[#173c4a]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
              Offline readiness
            </p>
            <p className="mt-0.5 text-[10.5px] text-[#39444f]">
              {
                ['county_lines', 'train_tracks', 'freight_routes', 'airports', 'harbors', 'shipping_docks'].filter(
                  (id) => (layerFeatureCounts[id] ?? 0) > 0,
                ).length
              }{' '}
              of 6 core public-domain layers cached
              {storageStatus.usageBytes !== null
                ? ` · ${formatBytes(storageStatus.usageBytes)} used`
                : ''}
            </p>
          </div>
          {onVerifyAllPacks && (
            <button
              type="button"
              disabled={busyPackAction}
              onClick={onVerifyAllPacks}
              className="inline-flex min-h-[30px] shrink-0 items-center rounded-lg bg-[#1f4e5f] px-2.5 text-[10.5px] font-semibold text-white hover:bg-[#173c4a] disabled:opacity-45"
            >
              Verify all
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
          {(
            [
              {id: 'county_lines', label: 'Counties'},
              {id: 'train_tracks', label: 'Railroads'},
              {id: 'freight_routes', label: 'Freight'},
              {id: 'airports', label: 'Airports'},
              {id: 'harbors', label: 'Harbors'},
              {id: 'shipping_docks', label: 'Docks'},
            ] as const
          ).map((item) => {
            const count = layerFeatureCounts[item.id] ?? 0;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#d4d1c9] bg-white px-2.5 py-1.5"
              >
                <span className="font-medium text-[#1a2026]">{item.label}</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    count > 0 ? 'text-[#1f4e5f]' : 'text-[#6f2916]'
                  }`}
                >
                  {count > 0 ? count.toLocaleString() : 'Missing'}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Installed Packs */}
      <section aria-labelledby="installed-packs-heading">
        <h3 id="installed-packs-heading" className="mb-2 text-xs font-semibold text-[#39444f]">
          Installed offline packs ({installedPacks.length})
        </h3>
        {installedPacks.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#c8c5bc] bg-[#faf9f6] p-4 text-xs leading-relaxed text-[#525c66]">
            No packs installed in Cache Storage. Install the Texas core pack below to view
            all 254 counties and rail corridors offline.
          </p>
        ) : (
          <ul className="space-y-3">
            {installedPacks.map((pack) => (
              <li
                key={pack.packId}
                className="rounded-xl border border-[#d4d1c9] bg-white p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1a2026]">{pack.name}</p>
                    <p className="mt-0.5 text-[11px] text-[#525c66]">
                      <span className="font-mono">{pack.packId}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{pack.version}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{formatBytes(pack.totalBytes)}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyPackAction}
                    onClick={() => onDeletePack(pack.packId)}
                    aria-label={`Delete ${pack.name}`}
                    className="-mr-1 -mt-1 inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-[#6f2916] transition-colors hover:bg-[#fdf3f0] disabled:opacity-45"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[#1f4e5f]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="font-mono truncate">
                    packHash {pack.packHash.slice(0, 16)}…
                  </span>
                </div>

                <ul className="mt-2 divide-y divide-[#f0eee8] border-t border-[#f0eee8] text-[11px]">
                  {pack.layerOutcomes.map((o) => (
                    <li key={`${pack.packId}-${o.file}`} className="py-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-[#1a2026]">
                          {o.layerId.replace(/_/g, ' ')}
                        </span>
                        <span
                          className={
                            o.accepted ? 'text-[#1f4e5f] font-medium' : 'text-[#6f2916] font-medium'
                          }
                        >
                          {o.accepted ? `Accepted · ${o.featureCount.toLocaleString()}` : 'Rejected'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[#525c66]">
                        <span className="font-mono">{o.format}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono">sha256 {o.sha256Prefix}…</span>
                        {!o.accepted && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-[#6f2916]">{o.reason}</span>
                          </>
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Download / Reinstall bundled packs & Import local */}
      <section aria-labelledby="pack-actions-heading" className="space-y-2.5">
        <h3 id="pack-actions-heading" className="text-xs font-semibold text-[#39444f]">
          Install or import pack ({PACK_SCHEMA})
        </h3>

        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_COUNTIES_MANIFEST_URL, 'bundled')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1f4e5f] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#173c4a] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsCounties
              ? 'Re-verify & reinstall U.S. counties (3,144 · 50 states + DC)'
              : 'Install U.S. counties pack (3,144 · 1.6 MB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_COUNTIES_GZ_MANIFEST_URL, 'downloaded-gz')}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#1f4e5f]/35 bg-[#eef4f6] px-4 text-xs font-semibold text-[#173c4a] transition-colors hover:bg-[#e1ecef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsCountiesGz
              ? 'Re-verify U.S. counties (.gz)'
              : 'Install U.S. counties (.gz · 418 KB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_RAILS_MANIFEST_URL, 'bundled')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#1f4e5f]/35 bg-[#eef4f6] px-4 text-xs font-semibold text-[#173c4a] transition-colors hover:bg-[#e1ecef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsRails
              ? 'Re-verify U.S. railroads (14,848 · 49 states + DC)'
              : 'Install U.S. railroads pack (14,848 · 3.2 MB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_RAILS_GZ_MANIFEST_URL, 'downloaded-gz')}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#1f4e5f]/35 bg-[#eef4f6] px-4 text-xs font-semibold text-[#173c4a] transition-colors hover:bg-[#e1ecef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsRailsGz
              ? 'Re-verify U.S. railroads (.gz)'
              : 'Install U.S. railroads (.gz · 383 KB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_FREIGHT_MANIFEST_URL, 'bundled')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#1f4e5f]/35 bg-[#eef4f6] px-4 text-xs font-semibold text-[#173c4a] transition-colors hover:bg-[#e1ecef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsFreight
              ? 'Re-verify U.S. freight (12,989 · 50 states + DC + PR)'
              : 'Install U.S. freight pack (12,989 · 3.5 MB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_FREIGHT_GZ_MANIFEST_URL, 'downloaded-gz')}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#1f4e5f]/35 bg-[#eef4f6] px-4 text-xs font-semibold text-[#173c4a] transition-colors hover:bg-[#e1ecef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsFreightGz
              ? 'Re-verify U.S. freight (.gz)'
              : 'Install U.S. freight (.gz · 275 KB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_AIRPORTS_MANIFEST_URL, 'bundled')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#1f4e5f]/35 bg-[#eef4f6] px-4 text-xs font-semibold text-[#173c4a] transition-colors hover:bg-[#e1ecef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsAirports
              ? 'Re-verify U.S. airports & airfields (13,339)'
              : 'Install U.S. airports & private airfields (3.4 MB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_AIRPORTS_GZ_MANIFEST_URL, 'downloaded-gz')}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#1f4e5f]/35 bg-[#eef4f6] px-4 text-xs font-semibold text-[#173c4a] transition-colors hover:bg-[#e1ecef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsAirportsGz
              ? 'Re-verify U.S. airports (.gz)'
              : 'Install U.S. airports (.gz · 490 KB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_HARBORS_MANIFEST_URL, 'bundled')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#1e4fa3]/35 bg-[#eff6ff] px-4 text-xs font-semibold text-[#1e3a8a] transition-colors hover:bg-[#dbeafe] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsHarbors
              ? 'Re-verify U.S. principal ports & harbors (150)'
              : 'Install U.S. ports & harbors (150 · 305 KB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_HARBORS_GZ_MANIFEST_URL, 'downloaded-gz')}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#1e4fa3]/35 bg-[#eff6ff] px-4 text-xs font-semibold text-[#1e3a8a] transition-colors hover:bg-[#dbeafe] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsHarborsGz
              ? 'Re-verify U.S. harbors (.gz)'
              : 'Install U.S. harbors (.gz · 89 KB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_DOCKS_MANIFEST_URL, 'bundled')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#1e4fa3]/35 bg-[#eff6ff] px-4 text-xs font-semibold text-[#1e3a8a] transition-colors hover:bg-[#dbeafe] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsDocks
              ? 'Re-verify U.S. shipping docks & terminals (9,962)'
              : 'Install U.S. shipping docks (9,962 · 5.2 MB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_US_DOCKS_GZ_MANIFEST_URL, 'downloaded-gz')}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#1e4fa3]/35 bg-[#eff6ff] px-4 text-xs font-semibold text-[#1e3a8a] transition-colors hover:bg-[#dbeafe] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasUsDocksGz
              ? 'Re-verify U.S. shipping docks (.gz)'
              : 'Install U.S. shipping docks (.gz · 955 KB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_TEXAS_CORE_MANIFEST_URL, 'bundled')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#1f4e5f]/35 bg-[#eef4f6] px-4 text-xs font-semibold text-[#173c4a] transition-colors hover:bg-[#e1ecef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasTxCore
              ? 'Re-verify & reinstall Texas core (254 counties & rails)'
              : 'Install Texas core pack (2.5 MB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_TEXAS_FREIGHT_MANIFEST_URL, 'bundled')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#1f4e5f]/35 bg-[#eef4f6] px-4 text-xs font-semibold text-[#173c4a] transition-colors hover:bg-[#e1ecef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasTxFreight
              ? 'Re-verify & reinstall Texas freight (FHWA NHFN)'
              : 'Install Texas freight pack (94 KB)'}
          </button>

          <p className="pt-1 text-[11px] font-medium text-[#525c66]">
            Optional North Texas-only packs (Collin, Dallas, Tarrant)
          </p>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_CORE_MANIFEST_URL, 'bundled')}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#c8c5bc] bg-white px-4 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#f4f3ef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasCoreRaw ? 'Re-verify North Texas core (GeoJSON)' : 'Install North Texas core (544 KB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_CORE_GZ_MANIFEST_URL, 'downloaded-gz')}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#c8c5bc] bg-white px-4 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#f4f3ef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasCoreGz ? 'Re-verify North Texas core (.gz)' : 'Install North Texas core (.gz · 112 KB)'}
          </button>

          <button
            type="button"
            disabled={!canInstall}
            onClick={() => onInstallFromUrl(BUNDLED_FREIGHT_MANIFEST_URL, 'bundled')}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#c8c5bc] bg-white px-4 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#f4f3ef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            {hasFreight ? 'Re-verify North Texas freight' : 'Install North Texas freight (232 KB)'}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".json,.geojson,.gz"
            className="sr-only"
            aria-label="Import local pack manifest and data files"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onImportLocalFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            disabled={!canInstall}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#c8c5bc] bg-white px-4 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#f4f3ef] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
            Import local pack files (.json / .geojson / .gz)
          </button>
        </div>
      </section>

      {/* Direct downloaded map file uploader (GeoJSON, KML, GPX, .gz) */}
      <MapFileUploader
        uploadedMetas={uploadedMetas}
        busy={busyPackAction}
        preselectedTargetLayerId={preselectedUploadLayerId}
        onClearPreselected={onClearPreselectedUploadLayer}
        onUploadMapFile={onUploadMapFile}
        onZoomToLayer={onZoomToLayer}
        onDeleteUploadedLayer={onDeleteUploadedLayer}
      />

      {/* Live API Connector (ArcGIS REST / GeoJSON) */}
      <ApiConnector
        unlocks={unlocks}
        apiMetas={apiMetas}
        busy={busyPackAction}
        preselectedLayerId={preselectedApiLayerId}
        onClearPreselected={onClearPreselectedApiLayer}
        onUnlockLayer={onUnlockLayer}
        onConnectApiLayer={onConnectApiLayer}
        onDeleteApiLayer={onDeleteApiLayer}
      />

      {/* Storage & Limits */}
      <section
        aria-labelledby="storage-heading"
        className="border-t border-[#e4e1d9] pt-4 text-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 id="storage-heading" className="flex items-center gap-1.5 font-semibold text-[#39444f]">
            <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
            Device storage
          </h3>
          <span className="text-[#525c66]">
            {storageStatus.persisted === true
              ? 'Persistent'
              : storageStatus.persisted === false
                ? 'Best-effort'
                : 'Unknown'}
          </span>
        </div>

        <dl className="mt-2 divide-y divide-[#f0eee8] text-[11px]">
          <div className="flex justify-between gap-2 py-1.5">
            <dt className="text-[#525c66]">Browser usage</dt>
            <dd className="font-mono text-[#1a2026] tabular-nums">
              {storageStatus.usageBytes !== null ? formatBytes(storageStatus.usageBytes) : '—'}
              {storageStatus.quotaBytes !== null
                ? ` / ${formatBytes(storageStatus.quotaBytes)}`
                : ''}
            </dd>
          </div>
          <div className="flex justify-between gap-2 py-1.5">
            <dt className="text-[#525c66]">Verifier caps</dt>
            <dd className="font-mono text-[#1a2026] tabular-nums">
              {formatBytes(MAX_RAW_FILE_BYTES)} raw · {formatBytes(MAX_GZ_FILE_BYTES)} .gz
            </dd>
          </div>
          <div className="flex justify-between gap-2 py-1.5">
            <dt className="text-[#525c66]">Max pack / features</dt>
            <dd className="font-mono text-[#1a2026] tabular-nums">
              {formatBytes(MAX_PACK_TOTAL_BYTES)} · {MAX_FEATURES_PER_LAYER.toLocaleString()} feat.
            </dd>
          </div>
          <div className="flex justify-between gap-2 py-1.5">
            <dt className="text-[#525c66]">gzip stream support</dt>
            <dd className="text-[#1a2026]">
              {storageStatus.hasDecompressionStream ? 'Available' : 'Unavailable'}
            </dd>
          </div>
        </dl>

        {storageStatus.storageSupported && storageStatus.persisted !== true && (
          <button
            type="button"
            disabled={requestingPersist}
            onClick={() => void handlePersistClick()}
            className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center rounded-xl border border-[#c8c5bc] bg-white px-3 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#f4f3ef] disabled:opacity-45"
          >
            {requestingPersist ? 'Requesting…' : 'Request persistent storage'}
          </button>
        )}
      </section>
    </div>
  );
}
