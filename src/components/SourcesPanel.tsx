import {BookOpen, Check, ChevronDown, ChevronUp, Copy, ExternalLink, Globe2, Search, X} from 'lucide-react';
import {useMemo, useState} from 'react';
import type {ApiLayerMeta} from '../lib/apiConnector';
import {copyTextToClipboard} from '../lib/clipboard';
import {getLayerHowToGuide} from '../lib/layerGuides';
import {isLayerClearedInRegistry, LAYER_REGISTRY} from '../lib/layerRegistry';
import {
  NATIONAL_LINK_CATEGORIES,
  NATIONAL_LINKS_INDEX,
  type NationalLinkCategory,
} from '../lib/nationalLinks';
import type {GeoJSONFeatureCollection, InstalledPackRecord, LayerDefinition} from '../lib/types';

export type DirectoryStatusFilter =
  | 'all'
  | 'connected'
  | 'terms-pending'
  | 'blocked'
  | 'no-source';

interface SourcesPanelProps {
  layerData: Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}>;
  apiMetas: Record<string, ApiLayerMeta>;
  isOnline: boolean;
}

type EntryStatus = Exclude<DirectoryStatusFilter, 'all'>;

function classifyLayer(
  layer: LayerDefinition,
  hasData: boolean,
): {status: EntryStatus; label: string} {
  if (layer.clearance === 'blocked') {
    return {status: 'blocked', label: 'Blocked'};
  }
  if (layer.clearance === 'terms-to-capture') {
    return {status: 'terms-pending', label: 'Terms pending'};
  }
  if (layer.clearance === 'unavailable') {
    return {status: 'no-source', label: 'No source yet'};
  }
  if (isLayerClearedInRegistry(layer.id) && hasData) {
    return {status: 'connected', label: 'Connected'};
  }
  return {status: 'connected', label: 'Connected (pack not installed)'};
}

const FILTER_OPTIONS: Array<{id: DirectoryStatusFilter; label: string}> = [
  {id: 'all', label: 'All'},
  {id: 'connected', label: 'Connected'},
  {id: 'terms-pending', label: 'Terms pending'},
  {id: 'blocked', label: 'Blocked'},
  {id: 'no-source', label: 'No source yet'},
];

const STATUS_STYLES: Record<EntryStatus, string> = {
  connected: 'border-[#1f4e5f]/35 bg-[#eef4f6] text-[#1f4e5f]',
  'terms-pending': 'border-[#c8c5bc] bg-[#f4f3ef] text-[#39444f]',
  blocked: 'border-[#6f2916]/35 bg-[#fdf3f0] text-[#6f2916]',
  'no-source': 'border-[#d4d1c9] bg-[#f4f3ef] text-[#525c66]',
};

export function SourcesPanel({layerData, apiMetas, isOnline}: SourcesPanelProps) {
  const [view, setView] = useState<'layers' | 'national'>('layers');
  const [nationalCat, setNationalCat] = useState<'all' | NationalLinkCategory>('all');
  const [nationalQuery, setNationalQuery] = useState('');
  const [filter, setFilter] = useState<DirectoryStatusFilter>('all');
  const [query, setQuery] = useState('');
  const [openGuideId, setOpenGuideId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyEmail = async (layerId: string, subject: string, body: string) => {
    const ok = await copyTextToClipboard(`Subject: ${subject}\n\n${body}`);
    if (ok) {
      setCopiedId(layerId);
      window.setTimeout(() => setCopiedId((cur) => (cur === layerId ? null : cur)), 2000);
    }
  };

  const entries = useMemo(() => {
    return LAYER_REGISTRY.map((layer) => {
      const dataEntry = layerData[layer.id];
      const hasData = Boolean(dataEntry);
      const apiMeta = apiMetas[layer.id];
      const {status, label} = classifyLayer(layer, hasData);
      return {
        layer,
        dataEntry,
        apiMeta,
        hasData,
        status,
        statusLabel: label,
      };
    });
  }, [layerData, apiMetas]);

  const counts = useMemo(() => {
    const map: Record<DirectoryStatusFilter, number> = {
      all: entries.length,
      connected: 0,
      'terms-pending': 0,
      blocked: 0,
      'no-source': 0,
    };
    for (const item of entries) {
      map[item.status] += 1;
    }
    return map;
  }, [entries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false;
      if (!q) return true;
      const haystack = [
        item.layer.label,
        item.layer.sourceName,
        item.layer.publisher,
        item.layer.reason,
        item.layer.sourceNote,
        item.statusLabel,
        item.layer.group,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [entries, filter, query]);

  const filteredNational = useMemo(() => {
    const q = nationalQuery.trim().toLowerCase();
    return NATIONAL_LINKS_INDEX.filter((item) => {
      if (nationalCat !== 'all' && item.category !== nationalCat) return false;
      if (!q) return true;
      return `${item.name} ${item.agency} ${item.category} ${item.summary}`
        .toLowerCase()
        .includes(q);
    });
  }, [nationalCat, nationalQuery]);

  return (
    <div className="space-y-4">
      {/* Top toggle between registered layer sources and National Links & Directory Index */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#eceae3] p-1">
        <button
          type="button"
          onClick={() => setView('layers')}
          aria-pressed={view === 'layers'}
          className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
            view === 'layers'
              ? 'bg-white text-[#1a2026] shadow-sm'
              : 'text-[#525c66] hover:text-[#1a2026]'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Layer sources ({entries.length})
        </button>
        <button
          type="button"
          onClick={() => setView('national')}
          aria-pressed={view === 'national'}
          className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
            view === 'national'
              ? 'bg-white text-[#1a2026] shadow-sm'
              : 'text-[#525c66] hover:text-[#1a2026]'
          }`}
        >
          <Globe2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          National index ({NATIONAL_LINKS_INDEX.length})
        </button>
      </div>

      {view === 'national' ? (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-[#525c66]">
            Curated index of official U.S. government, mapping, rail, freight, aviation, port,
            utility, and hazard portals. Links open in a new tab (requires internet).
          </p>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#525c66]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={nationalQuery}
              onChange={(e) => setNationalQuery(e.target.value)}
              placeholder="Search agency, category, or portal"
              aria-label="Search national links index"
              className="min-h-[38px] w-full rounded-lg border border-[#c8c5bc] bg-white pl-8 pr-8 text-xs text-[#1a2026] placeholder:text-[#525c66] focus:border-[#1f4e5f] focus:outline-none"
            />
            {nationalQuery && (
              <button
                type="button"
                onClick={() => setNationalQuery('')}
                aria-label="Clear national search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#525c66] hover:text-[#1a2026]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', ...NATIONAL_LINK_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setNationalCat(cat)}
                aria-pressed={nationalCat === cat}
                className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                  nationalCat === cat
                    ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                    : 'border-[#d4d1c9] bg-white text-[#39444f] hover:bg-[#eef4f6]'
                }`}
              >
                {cat === 'all' ? 'All' : cat}
              </button>
            ))}
          </div>
          {filteredNational.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#c8c5bc] bg-[#faf9f6] p-4 text-center text-xs text-[#525c66]">
              No matching national portals found.
            </p>
          ) : (
            <ul className="space-y-2">
              {filteredNational.map((link) => (
                <li
                  key={link.id}
                  className="rounded-xl border border-[#d4d1c9] bg-white p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#1f4e5f] hover:underline"
                      >
                        <span className="truncate">{link.name}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </a>
                      <p className="mt-0.5 text-[10.5px] font-medium text-[#525c66]">
                        {link.agency} · {link.category}
                      </p>
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#39444f]">{link.summary}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
      <>
      <div className="space-y-1.5 border-b border-[#e4e1d9] pb-3">
        <p className="text-xs leading-relaxed text-[#525c66]">
          Complete offline directory of all{' '}
          <span className="font-mono font-semibold text-[#1a2026] tabular-nums">
            {entries.length}
          </span>{' '}
          registered layers, their publishers, clearance status, and terms notes.
          {!isOnline && ' You are offline — this directory remains readable; external links need internet.'}
        </p>

        {/* Search input */}
        <div className="relative pt-1">
          <Search
            className="pointer-events-none absolute left-3 top-[calc(50%+2px)] h-3.5 w-3.5 -translate-y-1/2 text-[#525c66]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search layer, source, or publisher"
            aria-label="Search sources directory"
            className="min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-white pl-8 pr-8 text-xs text-[#1a2026] placeholder:text-[#525c66] focus:border-[#1f4e5f] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-1.5 top-[calc(50%+2px)] inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#525c66] hover:bg-[#f4f3ef] hover:text-[#1a2026]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Status filter bar */}
        <div
          role="group"
          aria-label="Filter sources by clearance status"
          className="flex flex-wrap gap-1.5 pt-1.5"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(opt.id)}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                    : 'border-[#c8c5bc] bg-white text-[#39444f] hover:bg-[#f4f3ef] hover:text-[#1a2026]'
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-white/85' : 'text-[#525c66]'
                  }`}
                >
                  {counts[opt.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Directory list */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#e4e1d9] bg-white px-4 py-6 text-center">
          <p className="text-xs font-medium text-[#1a2026]">No sources match your filter.</p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
            className="mt-2 inline-flex min-h-[36px] items-center rounded-lg border border-[#c8c5bc] bg-white px-3 text-xs font-semibold text-[#1f4e5f] hover:bg-[#f4f3ef]"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-[#eceae3] border-y border-[#eceae3]">
          {filtered.map(({layer, dataEntry, apiMeta, status, statusLabel}) => {
            const featureCount = dataEntry?.fc.features.length ?? 0;
            return (
              <li key={layer.id} className="space-y-1.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 text-sm font-semibold leading-tight text-[#1a2026]">
                    {layer.label}
                  </h3>
                  <span
                    className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${STATUS_STYLES[status]}`}
                  >
                    {statusLabel}
                  </span>
                </div>

                <dl className="space-y-1 text-xs leading-snug">
                  <div className="flex gap-1.5">
                    <dt className="shrink-0 font-semibold text-[#39444f]">Source:</dt>
                    <dd className="min-w-0 text-[#1a2026]">{layer.sourceName}</dd>
                  </div>
                  <div className="flex gap-1.5">
                    <dt className="shrink-0 font-semibold text-[#39444f]">Publisher:</dt>
                    <dd className="min-w-0 text-[#525c66]">{layer.publisher}</dd>
                  </div>
                  <div className="flex gap-1.5">
                    <dt className="shrink-0 font-semibold text-[#39444f]">Clearance:</dt>
                    <dd className="min-w-0 text-[#525c66]">
                      {layer.reason}
                      {status === 'connected' && dataEntry && (
                        <span className="mt-0.5 block font-mono text-[11px] text-[#39444f] tabular-nums">
                          {apiMeta ? 'API linked & cached' : `Bundled pack (${dataEntry.pack.packId})`}
                          {' · '}
                          {featureCount.toLocaleString()} features
                        </span>
                      )}
                      {layer.id === 'external_web_map' && (
                        <span className="mt-0.5 block font-semibold text-[#39444f]">
                          Online-only — never cached for offline use.
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {layer.candidateUrls && layer.candidateUrls.length > 0 && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                    {layer.candidateUrls.map((link) => (
                      <a
                        key={link.url}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1f4e5f] underline decoration-[#1f4e5f]/40 underline-offset-2 hover:text-[#173c4a] hover:decoration-[#173c4a]"
                      >
                        <span>{link.label}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                )}

                {(() => {
                  const guide = getLayerHowToGuide(layer);
                  if (!guide) return null;
                  const isOpen = openGuideId === layer.id;
                  return (
                    <div className="pt-1">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenGuideId(isOpen ? null : layer.id)}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-[11px] font-semibold text-[#1f4e5f] transition-colors hover:bg-[#f4f3ef]"
                      >
                        <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{isOpen ? 'Hide how-to guide' : 'How-to guide'}</span>
                        {isOpen ? (
                          <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="mt-2 space-y-2 rounded-xl border border-[#d4d1c9] bg-[#f4f3ef] px-3 py-2.5 text-[11px] leading-snug text-[#39444f]">
                          <p className="font-semibold text-[#1a2026]">{guide.heading}</p>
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
                                      void handleCopyEmail(
                                        layer.id,
                                        guide.permissionWalkthrough!.emailSubject!,
                                        guide.permissionWalkthrough!.emailBody!,
                                      )
                                    }
                                    className="mt-1 inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[#1f4e5f]/35 bg-[#eef4f6] px-2 text-[10.5px] font-semibold text-[#173c4a] hover:bg-[#e1ecef]"
                                  >
                                    {copiedId === layer.id ? (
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
                        </div>
                      )}
                    </div>
                  );
                })()}
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-[11px] leading-relaxed text-[#525c66]">
        Hard rule: only cleared sources are ever drawn on the map. Blocked (TxDOT), terms-pending,
        and no-source-yet layers stay strictly undrawn even if data is uploaded. No external raster
        tile caching; third-party web maps stay online-only.
      </p>
      </>
      )}
    </div>
  );
}
