import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Link2,
  LocateFixed,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {useRef, useState} from 'react';
import type {ApiLayerMeta} from '../lib/apiConnector';
import {copyTextToClipboard} from '../lib/clipboard';
import type {ExpansionSlot} from '../lib/expansionSlots';
import {getLayerHowToGuide} from '../lib/layerGuides';
import {isLayerClearedInRegistry, LAYER_GROUPS, LAYER_REGISTRY} from '../lib/layerRegistry';
import {UPLOAD_COLOR_SWATCHES, type UploadedLayerMeta} from '../lib/mapUploads';
import type {GeoJSONFeatureCollection, InstalledPackRecord} from '../lib/types';
import type {UserLayerUnlock} from '../lib/unlocks';
import {ExpansionSlotsPanel} from './ExpansionSlotsPanel';

interface LayersPanelProps {
  visibility: Record<string, boolean>;
  layerData: Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}>;
  unlocks: Record<string, UserLayerUnlock>;
  apiMetas: Record<string, ApiLayerMeta>;
  uploadedMetas: UploadedLayerMeta[];
  busy?: boolean;
  onToggleLayer: (layerId: string) => void;
  onToggleUploadedLayer: (layerId: string) => void;
  onZoomToLayer: (bbox: [number, number, number, number]) => void;
  onDeleteUploadedLayer: (layerId: string) => Promise<void>;
  onUploadMapFile?: (params: {
    file: File;
    targetLayerId: string;
    customLabel: string;
    color: string;
  }) => Promise<void>;
  onUnlockLayer: (layerId: string) => void;
  onRelockLayer: (layerId: string) => void;
  onUnlockAll: () => void;
  onRelockAll: () => void;
  onShowAll: () => void;
  onHideAll: () => void;
  onResetDefaults?: () => void;
  onOpenApiForLayer: (layerId: string) => void;
  onOpenUploadForLayer: (layerId: string) => void;
  onOpenUploads: () => void;
  onOpenSources?: () => void;
  expansionSlots?: ExpansionSlot[];
  onAddExpansionSlot?: (partial: Omit<ExpansionSlot, 'id' | 'createdAt'>) => void;
  onUpdateExpansionSlot?: (id: string, patch: Partial<ExpansionSlot>) => void;
  onDeleteExpansionSlot?: (id: string) => void;
}

export function LayersPanel({
  visibility,
  layerData,
  apiMetas,
  uploadedMetas,
  busy = false,
  onToggleLayer,
  onToggleUploadedLayer,
  onZoomToLayer,
  onDeleteUploadedLayer,
  onUploadMapFile,
  onShowAll,
  onHideAll,
  onResetDefaults,
  onOpenApiForLayer,
  onOpenUploadForLayer,
  onOpenUploads,
  onOpenSources,
  expansionSlots,
  onAddExpansionSlot,
  onUpdateExpansionSlot,
  onDeleteExpansionSlot,
}: LayersPanelProps) {
  const [panelTab, setPanelTab] = useState<'layers' | 'slots' | 'custom'>('layers');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    'Base & Corridors': true,
  });
  const [hintLayerId, setHintLayerId] = useState<string | null>(null);
  const [copiedGuideId, setCopiedGuideId] = useState<string | null>(null);
  const [customInputMode, setCustomInputMode] = useState<'file' | 'paste'>('file');
  const [customName, setCustomName] = useState('');
  const [customColor, setCustomColor] = useState(UPLOAD_COLOR_SWATCHES[0]);
  const [pastedJson, setPastedJson] = useState('');
  const [customFeedback, setCustomFeedback] = useState<{kind: 'ok' | 'err'; text: string} | null>(
    null,
  );
  const customFileRef = useRef<HTMLInputElement | null>(null);
  const customFormSectionRef = useRef<HTMLDivElement | null>(null);
  const customUploads = uploadedMetas.filter((m) => m.isCustom);
  const hasSlotsPanel = Boolean(
    expansionSlots && onAddExpansionSlot && onUpdateExpansionSlot && onDeleteExpansionSlot,
  );

  const toggleGroup = (groupName: string) => {
    setOpenGroups((prev) => ({...prev, [groupName]: !prev[groupName]}));
  };

  const handleCopyGuideEmail = async (layerId: string, subject: string, body: string) => {
    const ok = await copyTextToClipboard(`Subject: ${subject}\n\n${body}`);
    if (ok) {
      setCopiedGuideId(layerId);
      window.setTimeout(() => setCopiedGuideId((cur) => (cur === layerId ? null : cur)), 2000);
    }
  };

  const handleCustomFileSelected = async (file: File) => {
    if (!onUploadMapFile) {
      onOpenUploads();
      return;
    }
    setCustomFeedback(null);
    try {
      await onUploadMapFile({
        file,
        targetLayerId: '__new__',
        customLabel: customName.trim(),
        color: customColor,
      });
      setCustomName('');
      setCustomFeedback({
        kind: 'ok',
        text: `Added custom layer "${customName.trim() || file.name}" offline.`,
      });
    } catch (err) {
      setCustomFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not add custom layer.',
      });
    }
  };

  const handleCreateFromPaste = async () => {
    if (!onUploadMapFile) {
      onOpenUploads();
      return;
    }
    const trimmed = pastedJson.trim();
    if (!trimmed) {
      setCustomFeedback({kind: 'err', text: 'Paste a GeoJSON FeatureCollection first.'});
      return;
    }
    setCustomFeedback(null);
    try {
      const label = customName.trim() || 'Custom layer';
      const safeName = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28) || 'custom'}.geojson`;
      const file = new File([trimmed], safeName, {type: 'application/geo+json'});
      await onUploadMapFile({
        file,
        targetLayerId: '__new__',
        customLabel: label,
        color: customColor,
      });
      setCustomName('');
      setPastedJson('');
      setCustomFeedback({kind: 'ok', text: `Added custom layer "${label}" offline.`});
    } catch (err) {
      setCustomFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Invalid GeoJSON.',
      });
    }
  };

  // Hard rule: ONLY layers cleared in the registry may ever be toggled or drawn
  const isAllowed = (id: string) => isLayerClearedInRegistry(id);
  const toggleableCount =
    LAYER_REGISTRY.filter((l) => isAllowed(l.id) && Boolean(layerData[l.id])).length +
    customUploads.length;
  const visibleCount =
    LAYER_REGISTRY.filter(
      (l) => isAllowed(l.id) && Boolean(layerData[l.id]) && Boolean(visibility[l.id]),
    ).length + customUploads.filter((m) => m.visible).length;

  return (
    <div className="space-y-4">
      {/* Compact segmented sub-tabs */}
      <div
        role="tablist"
        aria-label="Layers panel sections"
        className={`grid gap-1 rounded-xl bg-[#eceae3] p-1 ${
          hasSlotsPanel ? 'grid-cols-3' : 'grid-cols-2'
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={panelTab === 'layers'}
          onClick={() => setPanelTab('layers')}
          className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
            panelTab === 'layers'
              ? 'bg-white text-[#1a2026] shadow-sm'
              : 'text-[#525c66] hover:text-[#1a2026]'
          }`}
        >
          <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Layers ({visibleCount}/{toggleableCount})
        </button>
        {hasSlotsPanel && (
          <button
            type="button"
            role="tab"
            aria-selected={panelTab === 'slots'}
            onClick={() => setPanelTab('slots')}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              panelTab === 'slots'
                ? 'bg-white text-[#1a2026] shadow-sm'
                : 'text-[#525c66] hover:text-[#1a2026]'
            }`}
          >
            Slots ({expansionSlots?.length ?? 0})
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={panelTab === 'custom'}
          onClick={() => setPanelTab('custom')}
          className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
            panelTab === 'custom'
              ? 'bg-white text-[#1a2026] shadow-sm'
              : 'text-[#525c66] hover:text-[#1a2026]'
          }`}
        >
          <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Custom{customUploads.length > 0 ? ` (${customUploads.length})` : ''}
        </button>
      </div>

      {/* TAB 1: Layers (summary + collapsible group accordions) */}
      {panelTab === 'layers' && (
        <div className="space-y-4">
          <div className="space-y-2 border-b border-[#e4e1d9] pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#525c66]">
                <span className="font-mono font-semibold text-[#1a2026] tabular-nums">
                  {visibleCount}/{toggleableCount}
                </span>{' '}
                cleared layers visible
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onShowAll}
                  disabled={toggleableCount === 0}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#f4f3ef] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Show all
                </button>
                <button
                  type="button"
                  onClick={onHideAll}
                  disabled={toggleableCount === 0}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#f4f3ef] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Hide all
                </button>
                {onResetDefaults && (
                  <button
                    type="button"
                    onClick={() => {
                      setHintLayerId(null);
                      onResetDefaults();
                    }}
                    title="Reset all layers to default visibility (cleared layers ON, blocked/pending OFF)"
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1f4e5f]/35 bg-[#eef4f6] px-2.5 text-xs font-semibold text-[#1f4e5f] transition-colors hover:bg-[#e1ecef] whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Defaults
                  </button>
                )}
              </div>
            </div>
            <p className="text-[11px] leading-snug text-[#525c66]">
              Only cleared layers draw. Expand a locked group below to view guides and permission
              checklists.
            </p>
          </div>

          {LAYER_GROUPS.map((groupName) => {
            const layers = LAYER_REGISTRY.filter((l) => l.group === groupName);
            const isOpen = Boolean(openGroups[groupName]);
            const clearedInGroup = layers.filter((l) => isLayerClearedInRegistry(l.id)).length;
            const visibleInGroup = layers.filter(
              (l) => isLayerClearedInRegistry(l.id) && Boolean(layerData[l.id]) && Boolean(visibility[l.id]),
            ).length;
            return (
              <section key={groupName} aria-labelledby={`layer-group-${groupName}`} className="overflow-hidden rounded-xl border border-[#e4e1d9] bg-white">
                <button
                  type="button"
                  onClick={() => toggleGroup(groupName)}
                  aria-expanded={isOpen}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 bg-[#faf9f6] px-3 py-2 text-left transition-colors hover:bg-[#f1f0ec]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <h3
                      id={`layer-group-${groupName}`}
                      className="truncate text-xs font-semibold text-[#1a2026]"
                    >
                      {groupName}
                    </h3>
                    <span className="shrink-0 font-mono text-[10.5px] text-[#525c66] tabular-nums">
                      {clearedInGroup > 0 ? `${visibleInGroup}/${clearedInGroup} on` : `${layers.length}`}
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#525c66] transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <ul className="divide-y divide-[#eceae3] border-t border-[#e4e1d9] px-2">
              {layers.map((layer) => {
                const allowed = isLayerClearedInRegistry(layer.id);
                const dataEntry = layerData[layer.id];
                const hasData = Boolean(dataEntry);
                const hasApi = Boolean(apiMetas[layer.id]);
                const canToggle = allowed && hasData;
                const checked = canToggle && Boolean(visibility[layer.id]);
                const featureCount = dataEntry?.fc.features.length ?? 0;
                const showHint = hintLayerId === layer.id;

                return (
                  <li key={layer.id}>
                    <div className="flex min-h-[54px] items-center gap-2 py-2.5 pr-1">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        aria-disabled={!canToggle}
                        aria-label={`${layer.label}${canToggle ? '' : allowed ? ' (no data installed)' : ` (${layer.statusLabel} - not drawn)`}`}
                        onClick={() => {
                          if (canToggle) {
                            setHintLayerId(null);
                            onToggleLayer(layer.id);
                          } else {
                            setHintLayerId(showHint ? null : layer.id);
                          }
                        }}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
                          checked
                            ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                            : canToggle
                              ? 'border-[#8a9299] bg-white text-transparent hover:border-[#1f4e5f]'
                              : 'border-[#c8c5bc] bg-[#f4f3ef] text-[#8a9299]'
                        }`}
                      >
                        {canToggle ? (
                          <svg
                            viewBox="0 0 16 16"
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M3.5 8.5L6.5 11.5L12.5 4.5" />
                          </svg>
                        ) : (
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>

                      <div
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5"
                        onClick={() => {
                          if (canToggle) {
                            setHintLayerId(null);
                            onToggleLayer(layer.id);
                          } else {
                            setHintLayerId(showHint ? null : layer.id);
                          }
                        }}
                      >
                        {/* Symbol indicator matching map rendering */}
                        <span
                          aria-hidden="true"
                          className="flex h-4 w-5 shrink-0 items-center justify-center"
                        >
                          {layer.geometry === 'polygon' && (
                            <span
                              className="block h-3.5 w-4 rounded-[2px] border-[1.75px]"
                              style={{
                                borderColor: allowed ? layer.color : '#9aa2a9',
                                backgroundColor: allowed ? layer.accentColor ?? '#e7ecef' : '#f1f0ec',
                              }}
                            />
                          )}
                          {layer.geometry === 'line' && (
                            <span
                              className="block w-5 border-t-[2.5px]"
                              style={{
                                borderColor: allowed ? layer.color : '#9aa2a9',
                                borderTopStyle: layer.dashed ? 'dashed' : 'solid',
                              }}
                            />
                          )}
                          {layer.geometry === 'point' && (
                            <span
                              className="block h-2.5 w-2.5 rounded-full border-[1.5px]"
                              style={{
                                borderColor: allowed ? layer.color : '#9aa2a9',
                                backgroundColor: '#ffffff',
                              }}
                            />
                          )}
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium leading-tight text-[#1a2026]">
                            {layer.label}
                          </span>
                          <span
                            id={`layer-meta-${layer.id}`}
                            className="mt-0.5 block text-[11px] leading-snug text-[#525c66]"
                          >
                            {hasData && allowed ? (
                              <>
                                {hasApi ? 'API linked' : layer.statusLabel}
                                <span aria-hidden="true"> · </span>
                                <span className="font-mono tabular-nums">
                                  {featureCount.toLocaleString()} feat.
                                </span>
                              </>
                            ) : allowed && !hasData ? (
                              'Cleared · pack not installed'
                            ) : (
                              layer.statusLabel
                            )}
                          </span>
                        </span>
                      </div>

                      {allowed && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenApiForLayer(layer.id)}
                            aria-label={`Connect or edit API source for ${layer.label}`}
                            title="Connect API"
                            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              hasApi
                                ? 'border-[#1f4e5f]/40 bg-[#eef4f6] text-[#1f4e5f] hover:bg-[#e1ecef]'
                                : 'border-[#c8c5bc] bg-white text-[#1f4e5f] hover:bg-[#f4f3ef]'
                            }`}
                          >
                            <Link2 className="h-3 w-3" aria-hidden="true" />
                            {hasApi ? 'Edit' : 'API'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenUploadForLayer(layer.id)}
                            aria-label={`Upload map file for ${layer.label}`}
                            title="Upload map file"
                            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#c8c5bc] bg-white text-[#1f4e5f] transition-colors hover:bg-[#f4f3ef]"
                          >
                            <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                      {!allowed && (
                        <button
                          type="button"
                          onClick={() => setHintLayerId(showHint ? null : layer.id)}
                          aria-expanded={showHint}
                          aria-label={`How-to guide for ${layer.label}`}
                          className={`inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            showHint
                              ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                              : 'border-[#c8c5bc] bg-white text-[#39444f] hover:bg-[#f4f3ef] hover:text-[#1a2026]'
                          }`}
                        >
                          <BookOpen className="h-3 w-3" aria-hidden="true" />
                          {showHint ? 'Hide' : 'Guide'}
                        </button>
                      )}
                    </div>

                    {showHint && (() => {
                      const guide = getLayerHowToGuide(layer);
                      return (
                        <div className="mb-2.5 ml-11 mr-1 space-y-2 rounded-xl border border-[#d4d1c9] bg-[#f4f3ef] px-3 py-2.5 text-[11px] leading-snug text-[#39444f]">
                          <div>
                            <p className="font-semibold text-[#1a2026]">
                              {guide ? guide.heading : layer.statusLabel}
                            </p>
                            <p className="mt-0.5">{guide ? guide.summary : layer.reason}</p>
                            <p className="mt-0.5 text-[#525c66]">Source: {layer.sourceNote}</p>
                          </div>
                          {guide && (
                            <>
                              <ol className="list-decimal space-y-1 pl-4 text-[#1a2026]">
                                {guide.steps.map((step, idx) => (
                                  <li key={idx}>{step}</li>
                                ))}
                              </ol>
                              {guide.permissionWalkthrough && (
                                <div className="space-y-1.5 rounded-lg border border-[#d4d1c9] bg-white p-2.5">
                                  <p className="text-[10.5px] font-semibold text-[#1a2026]">
                                    Permission walkthrough — who to contact
                                  </p>
                                  <p className="text-[10.5px] text-[#525c66]">
                                    {guide.permissionWalkthrough.whoToContact}
                                  </p>
                                  <ul className="list-disc space-y-0.5 pl-4 text-[10.5px] text-[#39444f]">
                                    {guide.permissionWalkthrough.checklist.map((item, idx) => (
                                      <li key={idx}>{item}</li>
                                    ))}
                                  </ul>
                                  {guide.permissionWalkthrough.emailSubject &&
                                    guide.permissionWalkthrough.emailBody && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopyGuideEmail(
                                            layer.id,
                                            guide.permissionWalkthrough!.emailSubject!,
                                            guide.permissionWalkthrough!.emailBody!,
                                          )
                                        }
                                        className="mt-1 inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[#1f4e5f]/35 bg-[#eef4f6] px-2 text-[10.5px] font-semibold text-[#173c4a] hover:bg-[#e1ecef]"
                                      >
                                        {copiedGuideId === layer.id ? (
                                          <>
                                            <Check className="h-3 w-3" aria-hidden="true" />
                                            Email template copied
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="h-3 w-3" aria-hidden="true" />
                                            Copy permission email
                                          </>
                                        )}
                                      </button>
                                    )}
                                </div>
                              )}
                              <p className="rounded-lg border border-[#1f4e5f]/20 bg-[#eef4f6] px-2.5 py-1.5 text-[10.5px] font-medium text-[#173c4a]">
                                {guide.interimTip}
                              </p>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {layer.candidateUrls && layer.candidateUrls.length > 0 && (
                      <div className="-mt-0.5 flex flex-wrap gap-x-3 gap-y-1 pb-2.5 pl-11 pr-2">
                        {layer.candidateUrls.map((link) => (
                          <a
                            key={link.url}
                            href={link.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-medium text-[#1f4e5f] underline decoration-[#1f4e5f]/40 underline-offset-2 hover:text-[#173c4a] hover:decoration-[#173c4a]"
                          >
                            {link.label} ↗
                          </a>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
                  </ul>
                )}
              </section>
            );
          })}

          <div className="space-y-2">
            <p className="text-[11px] leading-relaxed text-[#525c66]">
              Only cleared layers can be drawn on the map. External web map tiles remain online-only
              and are never cached offline.
            </p>
            {onOpenSources && (
              <button
                type="button"
                onClick={onOpenSources}
                className="text-xs font-semibold text-[#1f4e5f] underline decoration-[#1f4e5f]/40 underline-offset-2 hover:text-[#173c4a]"
              >
                Browse full Sources directory →
              </button>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Expansion Slots */}
      {panelTab === 'slots' && hasSlotsPanel && (
        <ExpansionSlotsPanel
          defaultOpen={true}
          slots={expansionSlots!}
          onAddSlot={onAddExpansionSlot!}
          onUpdateSlot={onUpdateExpansionSlot!}
          onDeleteSlot={onDeleteExpansionSlot!}
          onLoadIntoCustomLayer={(suggestedName, suggestedColor) => {
            setCustomName(suggestedName);
            const matchedSwatch = UPLOAD_COLOR_SWATCHES.includes(suggestedColor)
              ? suggestedColor
              : UPLOAD_COLOR_SWATCHES[0];
            setCustomColor(matchedSwatch);
            setCustomFeedback(null);
            setPanelTab('custom');
            window.setTimeout(() => {
              customFormSectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
            }, 50);
          }}
        />
      )}

      {/* TAB 3: + Custom layer creator & uploaded custom layers */}
      {panelTab === 'custom' && (
        <div ref={customFormSectionRef} className="space-y-4">
          {customFeedback && (
            <div
              role={customFeedback.kind === 'err' ? 'alert' : 'status'}
              className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px] leading-snug ${
                customFeedback.kind === 'err'
                  ? 'border-[#b54224]/35 bg-[#fdf3f0] text-[#6f2916]'
                  : 'border-[#1f4e5f]/25 bg-[#eef4f6] text-[#173c4a]'
              }`}
            >
              {customFeedback.kind === 'err' ? (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#b54224]" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
              )}
              <span>{customFeedback.text}</span>
            </div>
          )}

          <div className="space-y-2.5 rounded-xl border border-[#d4d1c9] bg-white p-3">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#eceae3] p-0.5">
              <button
                type="button"
                onClick={() => setCustomInputMode('file')}
                className={`min-h-[32px] rounded-md text-[11px] font-semibold transition-colors ${
                  customInputMode === 'file'
                    ? 'bg-white text-[#1a2026] shadow-sm'
                    : 'text-[#525c66] hover:text-[#1a2026]'
                }`}
              >
                Upload file
              </button>
              <button
                type="button"
                onClick={() => setCustomInputMode('paste')}
                className={`min-h-[32px] rounded-md text-[11px] font-semibold transition-colors ${
                  customInputMode === 'paste'
                    ? 'bg-white text-[#1a2026] shadow-sm'
                    : 'text-[#525c66] hover:text-[#1a2026]'
                }`}
              >
                Paste GeoJSON
              </button>
            </div>

            <label className="block">
              <span className="text-[11px] font-medium text-[#525c66]">Layer name</span>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Site zones, Survey pins, Truck route"
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[#c8c5bc] bg-[#faf9f6] px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
              />
            </label>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#525c66]">Color</span>
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Custom layer color">
                {UPLOAD_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    role="radio"
                    aria-checked={customColor === hex}
                    aria-label={`Color ${hex}`}
                    onClick={() => setCustomColor(hex)}
                    className={`h-6 w-6 rounded-full border-2 transition-transform ${
                      customColor === hex ? 'scale-110 border-[#1a2026]' : 'border-transparent'
                    }`}
                    style={{backgroundColor: hex}}
                  />
                ))}
              </div>
            </div>

            {!onUploadMapFile ? (
              <button
                type="button"
                onClick={onOpenUploads}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#1f4e5f] px-3 text-xs font-semibold text-white hover:bg-[#173c4a]"
              >
                <UploadCloud className="h-4 w-4 shrink-0" aria-hidden="true" />
                Open Uploads manager
              </button>
            ) : customInputMode === 'file' ? (
              <>
                <input
                  ref={customFileRef}
                  type="file"
                  accept=".geojson,.json,.gz,.kml,.gpx"
                  className="sr-only"
                  aria-label="Choose custom map layer file"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleCustomFileSelected(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => customFileRef.current?.click()}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#1f4e5f] px-3 text-xs font-semibold text-white hover:bg-[#173c4a] disabled:opacity-45"
                >
                  <UploadCloud className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {busy ? 'Adding layer…' : 'Choose GeoJSON, KML, GPX, or .gz'}
                </button>
              </>
            ) : (
              <div className="space-y-2">
                <textarea
                  value={pastedJson}
                  onChange={(e) => setPastedJson(e.target.value)}
                  rows={4}
                  placeholder='{"type":"FeatureCollection","features":[...]}'
                  aria-label="Paste GeoJSON FeatureCollection"
                  className="w-full rounded-lg border border-[#c8c5bc] bg-[#faf9f6] p-2 font-mono text-[11px] text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreateFromPaste()}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#1f4e5f] px-3 text-xs font-semibold text-white hover:bg-[#173c4a] disabled:opacity-45"
                >
                  <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {busy ? 'Adding layer…' : 'Add custom layer offline'}
                </button>
              </div>
            )}

            <p className="text-[10.5px] leading-snug text-[#525c66]">
              Saved locally in Cache Storage for offline viewing. Cannot change blocked or
              terms-pending registry layers.
            </p>
          </div>

          {customUploads.length > 0 ? (
            <section aria-labelledby="layer-group-uploaded">
              <h3 id="layer-group-uploaded" className="mb-1.5 text-xs font-semibold text-[#39444f]">
                Saved custom layers ({customUploads.length})
              </h3>
              <ul className="divide-y divide-[#eceae3] overflow-hidden rounded-xl border border-[#e4e1d9] bg-white px-2">
                {customUploads.map((meta) => (
                  <li key={meta.layerId} className="flex min-h-[54px] items-center gap-2 py-2.5 pr-1">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={meta.visible}
                      aria-label={meta.label}
                      onClick={() => onToggleUploadedLayer(meta.layerId)}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
                        meta.visible
                          ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                          : 'border-[#8a9299] bg-white text-transparent hover:border-[#1f4e5f]'
                      }`}
                    >
                      <svg
                        viewBox="0 0 16 16"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3.5 8.5L6.5 11.5L12.5 4.5" />
                      </svg>
                    </button>
                    <div
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5"
                      onClick={() => onToggleUploadedLayer(meta.layerId)}
                    >
                      <span
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 rounded-[3px] border border-black/15"
                        style={{backgroundColor: meta.color}}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium leading-tight text-[#1a2026]">
                          {meta.label}
                        </span>
                        <span className="mt-0.5 block font-mono text-[11px] text-[#525c66] tabular-nums">
                          {meta.format} · {meta.featureCount.toLocaleString()} feat.
                        </span>
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onZoomToLayer(meta.bbox)}
                        aria-label={`Zoom to ${meta.label}`}
                        title="Zoom to map"
                        className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#1f4e5f] hover:bg-[#eef4f6]"
                      >
                        <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteUploadedLayer(meta.layerId)}
                        aria-label={`Delete uploaded map ${meta.label}`}
                        className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#6f2916] hover:bg-[#fdf3f0]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="rounded-xl border border-dashed border-[#d4d1c9] bg-[#faf9f6] px-3 py-4 text-center text-xs text-[#525c66]">
              No custom layers added yet. Upload a cleared GeoJSON, KML, GPX, or paste GeoJSON
              above.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
