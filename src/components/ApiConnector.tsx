import {AlertTriangle, CheckCircle2, Globe, RefreshCw, Trash2} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {PUBLIC_API_PRESETS, type ApiLayerMeta} from '../lib/apiConnector';
import {isLayerClearedInRegistry, LAYER_REGISTRY} from '../lib/layerRegistry';
import {formatBytes} from '../lib/packEngine';
import type {UserLayerUnlock} from '../lib/unlocks';

interface ApiConnectorProps {
  unlocks: Record<string, UserLayerUnlock>;
  apiMetas: Record<string, ApiLayerMeta>;
  busy: boolean;
  preselectedLayerId?: string | null;
  onClearPreselected?: () => void;
  onUnlockLayer: (layerId: string) => void;
  onConnectApiLayer: (layerId: string, url: string, scope: 'dfw' | 'texas') => Promise<void>;
  onDeleteApiLayer: (layerId: string) => Promise<void>;
}

function defaultUrlForLayer(layerId: string, apiMetas: Record<string, ApiLayerMeta>): string {
  const existing = apiMetas[layerId];
  if (existing?.sourceUrl) return existing.sourceUrl;
  const preset = PUBLIC_API_PRESETS.find((p) => p.layerId === layerId);
  if (preset) return preset.url;
  return '';
}

export function ApiConnector({
  unlocks,
  apiMetas,
  busy,
  preselectedLayerId,
  onClearPreselected,
  onUnlockLayer,
  onConnectApiLayer,
  onDeleteApiLayer,
}: ApiConnectorProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [selectedLayerId, setSelectedLayerId] = useState<string>('freight_routes');
  const [urlInput, setUrlInput] = useState<string>(PUBLIC_API_PRESETS[2].url);
  const [scope, setScope] = useState<'dfw' | 'texas'>('texas');
  const [localMsg, setLocalMsg] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);

  // Jump straight to the chosen layer when triggered from the Layers tab
  useEffect(() => {
    if (!preselectedLayerId || !isLayerClearedInRegistry(preselectedLayerId)) return;
    setSelectedLayerId(preselectedLayerId);
    setUrlInput(defaultUrlForLayer(preselectedLayerId, apiMetas));
    setLocalMsg(null);
    const id = window.setTimeout(() => {
      sectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
      inputRef.current?.focus();
    }, 60);
    onClearPreselected?.();
    return () => window.clearTimeout(id);
  }, [preselectedLayerId, apiMetas, onClearPreselected]);

  const handleSelectLayer = (nextId: string) => {
    setSelectedLayerId(nextId);
    setUrlInput(defaultUrlForLayer(nextId, apiMetas));
    setLocalMsg(null);
  };

  const selectedLayer = LAYER_REGISTRY.find((l) => l.id === selectedLayerId);
  const selectedCleared = Boolean(selectedLayer && isLayerClearedInRegistry(selectedLayer.id));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalMsg(null);
    if (!selectedLayerId || !urlInput.trim()) return;
    if (!selectedCleared) {
      setLocalMsg({
        kind: 'err',
        text: `"${selectedLayer?.label ?? selectedLayerId}" is not cleared (${selectedLayer?.statusLabel ?? 'blocked'}). Only cleared layers can be linked and drawn.`,
      });
      return;
    }
    try {
      await onConnectApiLayer(selectedLayerId, urlInput.trim(), scope);
      setLocalMsg({
        kind: 'ok',
        text: `Linked & cached live GeoJSON for "${selectedLayer?.label ?? selectedLayerId}" (${scope === 'texas' ? 'All of Texas' : 'DFW'}). Toggle it in the Layers tab anytime.`,
      });
    } catch (err) {
      setLocalMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'API connector failed.',
      });
    }
  };

  const handleRefresh = async (meta: ApiLayerMeta) => {
    setLocalMsg(null);
    try {
      await onConnectApiLayer(meta.layerId, meta.sourceUrl, scope);
      const def = LAYER_REGISTRY.find((l) => l.id === meta.layerId);
      setLocalMsg({
        kind: 'ok',
        text: `Refreshed "${def?.label ?? meta.layerId}".`,
      });
    } catch (err) {
      setLocalMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Refresh failed.',
      });
    }
  };

  const connectedList = Object.values(apiMetas);

  return (
    <section
      ref={sectionRef}
      aria-labelledby="api-connector-heading"
      className="space-y-3 border-t border-[#e4e1d9] pt-4"
    >
      <div>
        <h3
          id="api-connector-heading"
          className="flex items-center gap-1.5 text-xs font-semibold text-[#39444f]"
        >
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          Per-layer API connector (ArcGIS / GeoJSON)
        </h3>
        <p className="mt-1 text-[11px] leading-relaxed text-[#525c66]">
          <strong>Each layer has its own separate API slot.</strong> Paste an HTTPS ArcGIS{' '}
          <code>FeatureServer/0</code>, <code>MapServer/2</code>, or direct <code>.geojson</code>{' '}
          URL. Requests route through the built-in server proxy (avoids browser CORS blocks), clip
          to Texas (or North Texas), and cache offline.
        </p>
      </div>

      {/* Quick public presets (cleared layers only active; terms-pending shown for reference) */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-[#525c66]">Cleared public endpoints:</p>
        <div className="flex flex-col gap-1.5">
          {PUBLIC_API_PRESETS.filter((p) => isLayerClearedInRegistry(p.layerId)).map((preset) => (
            <button
              key={preset.url}
              type="button"
              onClick={() => {
                setSelectedLayerId(preset.layerId);
                setUrlInput(preset.url);
                setLocalMsg(null);
              }}
              className={`rounded-lg border px-2.5 py-2 text-left text-[11px] transition-colors ${
                selectedLayerId === preset.layerId && urlInput === preset.url
                  ? 'border-[#1f4e5f] bg-[#eef4f6]'
                  : 'border-[#d4d1c9] bg-[#faf9f6] hover:bg-[#f0eee8]'
              }`}
            >
              <span className="block font-semibold text-[#1a2026]">{preset.label}</span>
              <span className="block text-[#525c66]">{preset.note}</span>
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
        <label className="block">
          <span className="text-[11px] font-medium text-[#525c66]">
            Target layer (separate API per layer)
          </span>
          <select
            value={selectedLayerId}
            onChange={(e) => handleSelectLayer(e.target.value)}
            className="mt-1 min-h-[42px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs text-[#1a2026] focus:border-[#1f4e5f] focus:outline-none"
          >
            {LAYER_REGISTRY.filter((l) => l.id !== 'external_web_map').map((layer) => {
              const cleared = isLayerClearedInRegistry(layer.id);
              return (
                <option key={layer.id} value={layer.id} disabled={!cleared}>
                  {layer.label}
                  {apiMetas[layer.id]
                    ? ' (API linked)'
                    : cleared
                      ? ' (cleared)'
                      : ` (${layer.statusLabel} - not drawn)`}
                </option>
              );
            })}
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] font-medium text-[#525c66]">
            Target region clip
          </span>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value === 'dfw' ? 'dfw' : 'texas')}
            className="mt-1 min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs text-[#1a2026] focus:border-[#1f4e5f] focus:outline-none"
          >
            <option value="texas">All of Texas (statewide bbox)</option>
            <option value="dfw">North Texas (Collin, Dallas, Tarrant)</option>
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] font-medium text-[#525c66]">
            ArcGIS layer or GeoJSON HTTPS URL for{' '}
            <strong className="text-[#1a2026]">{selectedLayer?.label ?? selectedLayerId}</strong>
          </span>
          <input
            ref={inputRef}
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://.../FeatureServer/0"
            className="mt-1 min-h-[42px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2.5 font-mono text-[11px] text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:outline-none"
          />
        </label>

        {selectedLayer?.candidateUrls && selectedLayer.candidateUrls.length > 0 && (
          <div className="space-y-1 text-[11px] text-[#525c66]">
            <p className="font-medium">Reference portals for this layer:</p>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {selectedLayer.candidateUrls.map((c) => (
                <a
                  key={c.url}
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#1f4e5f] underline underline-offset-2"
                >
                  {c.label} ↗
                </a>
              ))}
            </div>
          </div>
        )}

        {localMsg && (
          <div
            role={localMsg.kind === 'err' ? 'alert' : 'status'}
            className={`flex items-start gap-2 rounded-lg border p-2.5 text-[11px] leading-snug ${
              localMsg.kind === 'err'
                ? 'border-[#b54224]/35 bg-[#fdf3f0] text-[#6f2916]'
                : 'border-[#1f4e5f]/25 bg-[#eef4f6] text-[#173c4a]'
            }`}
          >
            {localMsg.kind === 'err' ? (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#b54224]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
            )}
            <span>{localMsg.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={busy || !urlInput.trim()}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1f4e5f] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#173c4a] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
          {busy
            ? 'Fetching via proxy…'
            : apiMetas[selectedLayerId]
              ? 'Update & re-cache layer'
              : 'Fetch & link layer'}
        </button>
      </form>

      {connectedList.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-[#39444f]">
            Linked layer APIs ({connectedList.length})
          </p>
          <ul className="divide-y divide-[#eceae3] border-y border-[#eceae3]">
            {connectedList.map((meta) => {
              const def = LAYER_REGISTRY.find((l) => l.id === meta.layerId);
              return (
                <li
                  key={meta.layerId}
                  className="flex items-center justify-between gap-2 py-2 text-[11px]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-[#1a2026]">
                      {def?.label ?? meta.layerId}
                    </p>
                    <p className="truncate font-mono text-[10px] text-[#525c66]">
                      {meta.sourceUrl}
                    </p>
                    <p className="font-mono text-[#525c66] tabular-nums">
                      {meta.featureCount.toLocaleString()} feat. · {formatBytes(meta.bytes)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRefresh(meta)}
                      aria-label={`Refresh API layer ${def?.label ?? meta.layerId}`}
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#1f4e5f] hover:bg-[#eef4f6]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onDeleteApiLayer(meta.layerId)}
                      aria-label={`Remove cached API layer ${def?.label ?? meta.layerId}`}
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-[#6f2916] hover:bg-[#fdf3f0]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
