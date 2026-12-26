import {
  AlertTriangle,
  CheckCircle2,
  LocateFixed,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {isLayerClearedInRegistry, LAYER_REGISTRY} from '../lib/layerRegistry';
import {
  MAX_UPLOAD_FEATURES,
  MAX_UPLOAD_GZ_BYTES,
  MAX_UPLOAD_RAW_BYTES,
  UPLOAD_COLOR_SWATCHES,
  type UploadedLayerMeta,
} from '../lib/mapUploads';
import {formatBytes} from '../lib/packEngine';

interface MapFileUploaderProps {
  uploadedMetas: UploadedLayerMeta[];
  busy: boolean;
  preselectedTargetLayerId?: string | null;
  onClearPreselected?: () => void;
  onUploadMapFile: (params: {
    file: File;
    targetLayerId: string;
    customLabel: string;
    color: string;
  }) => Promise<void>;
  onZoomToLayer: (bbox: [number, number, number, number]) => void;
  onDeleteUploadedLayer: (layerId: string) => Promise<void>;
}

export function MapFileUploader({
  uploadedMetas,
  busy,
  preselectedTargetLayerId,
  onClearPreselected,
  onUploadMapFile,
  onZoomToLayer,
  onDeleteUploadedLayer,
}: MapFileUploaderProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [targetLayerId, setTargetLayerId] = useState<string>('__new__');
  const [customLabel, setCustomLabel] = useState<string>('');
  const [color, setColor] = useState<string>(UPLOAD_COLOR_SWATCHES[0]);
  const [dragOver, setDragOver] = useState(false);
  const [msg, setMsg] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);

  useEffect(() => {
    if (!preselectedTargetLayerId) return;
    setTargetLayerId(
      preselectedTargetLayerId === 'external_web_map' ? '__new__' : preselectedTargetLayerId,
    );
    setMsg(null);
    const id = window.setTimeout(() => {
      sectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    }, 60);
    onClearPreselected?.();
    return () => window.clearTimeout(id);
  }, [preselectedTargetLayerId, onClearPreselected]);

  const handleFile = async (file: File) => {
    setMsg(null);
    try {
      await onUploadMapFile({
        file,
        targetLayerId,
        customLabel,
        color,
      });
      setCustomLabel('');
      setMsg({
        kind: 'ok',
        text: `Uploaded & cached "${file.name}" locally for offline viewing.`,
      });
    } catch (err) {
      setMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not import downloaded map file.',
      });
    }
  };

  return (
    <section
      ref={sectionRef}
      aria-labelledby="map-upload-heading"
      className="space-y-3 border-t border-[#e4e1d9] pt-4"
    >
      <div>
        <h3
          id="map-upload-heading"
          className="flex items-center gap-1.5 text-xs font-semibold text-[#39444f]"
        >
          <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
          Upload downloaded map (any region)
        </h3>
        <p className="mt-1 text-[11px] leading-relaxed text-[#525c66]">
          Drop any cleared <code>.geojson</code>, <code>.json</code>, <code>.geojson.gz</code>,{' '}
          <code>.kml</code>, or <code>.gpx</code> file — no manifest needed. Files stay cached
          locally for offline viewing.
        </p>
      </div>

      <div className="space-y-2.5">
        <label className="block">
          <span className="text-[11px] font-medium text-[#525c66]">Save as</span>
          <select
            value={targetLayerId}
            onChange={(e) => setTargetLayerId(e.target.value)}
            className="mt-1 min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs text-[#1a2026] focus:border-[#1f4e5f] focus:outline-none"
          >
            <option value="__new__">+ New custom map layer (personal/cleared file)</option>
            {LAYER_REGISTRY.filter((l) => l.id !== 'external_web_map').map((layer) => {
              const cleared = isLayerClearedInRegistry(layer.id);
              return (
                <option key={layer.id} value={layer.id} disabled={!cleared}>
                  Replace/fill: {layer.label}
                  {cleared ? '' : ` (${layer.statusLabel} - blocked)`}
                </option>
              );
            })}
          </select>
        </label>

        {targetLayerId === '__new__' && (
          <div className="space-y-2">
            <label className="block">
              <span className="text-[11px] font-medium text-[#525c66]">
                Layer name (optional — defaults to filename)
              </span>
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="e.g. Site zones, Survey pins, Truck corridors"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:outline-none"
              />
            </label>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#525c66]">Layer color</span>
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Layer color">
                {UPLOAD_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    role="radio"
                    aria-checked={color === hex}
                    aria-label={`Color ${hex}`}
                    onClick={() => setColor(hex)}
                    className={`h-6 w-6 rounded-full border-2 transition-transform ${
                      color === hex ? 'scale-110 border-[#1a2026]' : 'border-transparent'
                    }`}
                    style={{backgroundColor: hex}}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".geojson,.json,.gz,.kml,.gpx"
          className="sr-only"
          aria-label="Choose downloaded map file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFile(f);
          }}
          className={`flex min-h-[78px] w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-3 text-center transition-colors disabled:opacity-45 ${
            dragOver
              ? 'border-[#1f4e5f] bg-[#eef4f6]'
              : 'border-[#c8c5bc] bg-[#faf9f6] hover:border-[#1f4e5f]/60 hover:bg-[#f4f3ef]'
          }`}
        >
          <UploadCloud className="h-5 w-5 text-[#1f4e5f]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[#1a2026]">
            {busy ? 'Importing map…' : 'Tap to choose or drop map file'}
          </span>
          <span className="text-[10px] text-[#525c66]">
            GeoJSON · KML · GPX · .gz (up to {formatBytes(MAX_UPLOAD_RAW_BYTES)} raw /{' '}
            {formatBytes(MAX_UPLOAD_GZ_BYTES)} .gz · {MAX_UPLOAD_FEATURES.toLocaleString()} feat.)
          </span>
        </button>

        {msg && (
          <div
            role={msg.kind === 'err' ? 'alert' : 'status'}
            className={`flex items-start gap-2 rounded-lg border p-2.5 text-[11px] leading-snug ${
              msg.kind === 'err'
                ? 'border-[#b54224]/35 bg-[#fdf3f0] text-[#6f2916]'
                : 'border-[#1f4e5f]/25 bg-[#eef4f6] text-[#173c4a]'
            }`}
          >
            {msg.kind === 'err' ? (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#b54224]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
            )}
            <span>{msg.text}</span>
          </div>
        )}
      </div>

      {uploadedMetas.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-[#39444f]">
            Uploaded offline maps ({uploadedMetas.length})
          </p>
          <ul className="divide-y divide-[#eceae3] border-y border-[#eceae3]">
            {uploadedMetas.map((meta) => (
              <li
                key={meta.layerId}
                className="flex items-center justify-between gap-2 py-2 text-[11px]"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm border border-black/15"
                    style={{backgroundColor: meta.color}}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#1a2026]">{meta.label}</p>
                    <p className="font-mono text-[10px] text-[#525c66] tabular-nums">
                      {meta.format} · {meta.featureCount.toLocaleString()} feat. ·{' '}
                      {formatBytes(meta.bytes)}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onZoomToLayer(meta.bbox)}
                    aria-label={`Zoom map to ${meta.label}`}
                    title="Zoom to map"
                    className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#1f4e5f] hover:bg-[#eef4f6]"
                  >
                    <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onDeleteUploadedLayer(meta.layerId)}
                    aria-label={`Remove uploaded map ${meta.label}`}
                    className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#6f2916] hover:bg-[#fdf3f0]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
