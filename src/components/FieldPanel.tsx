import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Route,
  Search,
  Trash2,
  Undo2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {useMemo, useRef, useState} from 'react';
import {
  exportRouteToGeoJson,
  exportRouteToGpx,
  MAX_ROUTE_WAYPOINTS,
  NOTE_CATEGORY_META,
  ROUTE_HUB_POINTS,
  routeLegMiles,
  routeTotalStraightLineMiles,
  todayKey,
  type EvClickerState,
  type FieldNote,
  type MapInteractionMode,
  type NoteCategory,
  type RouteWaypoint,
  type SavedRouteOverlay,
} from '../lib/fieldTools';
import {downloadBlob} from '../lib/staticExport';

interface FieldPanelProps {
  mode: MapInteractionMode;
  onSetMode: (mode: MapInteractionMode) => void;
  notes: FieldNote[];
  pendingNoteCoords: {lng: number; lat: number} | null;
  onClearPendingNoteCoords: () => void;
  onAddNote: (note: Omit<FieldNote, 'id' | 'createdAt'>) => void;
  onDeleteNote: (id: string) => void;
  onFocusCoords: (lng: number, lat: number) => void;
  savedRoutes: SavedRouteOverlay[];
  draftWaypoints: RouteWaypoint[];
  onAddDraftPoint: (lng: number, lat: number, label?: string) => void;
  onRemoveDraftPoint: (index: number) => void;
  onMoveDraftPoint: (index: number, direction: -1 | 1) => void;
  onReverseDraft: () => void;
  onUndoDraftPoint: () => void;
  onClearDraft: () => void;
  onSaveDraftRoute: (name: string, notes: string) => void;
  onToggleRouteVisible: (id: string) => void;
  onDeleteRoute: (id: string) => void;
  evClicker: EvClickerState;
  onEvIncrement: () => void;
  onEvDecrement: () => void;
  onEvResetSession: () => void;
  onExportFieldData: () => void;
  onImportFieldData: (file: File) => void;
  fieldFeedback: {kind: 'success' | 'error'; message: string} | null;
}

const CATEGORIES = Object.keys(NOTE_CATEGORY_META) as NoteCategory[];

export function FieldPanel({
  mode,
  onSetMode,
  notes,
  pendingNoteCoords,
  onClearPendingNoteCoords,
  onAddNote,
  onDeleteNote,
  onFocusCoords,
  savedRoutes,
  draftWaypoints,
  onAddDraftPoint,
  onRemoveDraftPoint,
  onMoveDraftPoint,
  onReverseDraft,
  onUndoDraftPoint,
  onClearDraft,
  onSaveDraftRoute,
  onToggleRouteVisible,
  onDeleteRoute,
  evClicker,
  onEvIncrement,
  onEvDecrement,
  onEvResetSession,
  onExportFieldData,
  onImportFieldData,
  fieldFeedback,
}: FieldPanelProps) {
  const [section, setSection] = useState<'notes' | 'routes' | 'ev'>('notes');
  const [category, setCategory] = useState<NoteCategory>('overpass_height');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [clearanceHeight, setClearanceHeight] = useState('');
  const [signCode, setSignCode] = useState('');
  const [zoningCode, setZoningCode] = useState('');

  const [routeName, setRouteName] = useState('');
  const [routeNotes, setRouteNotes] = useState('');
  const [hubDrawerOpen, setHubDrawerOpen] = useState(true);
  const [hubRegion, setHubRegion] = useState<'ALL' | 'TX' | 'US'>('ALL');
  const [hubQuery, setHubQuery] = useState('');

  const importRef = useRef<HTMLInputElement | null>(null);

  // Automatically jump into the relevant subsection when user dropped a point on the map
  const effectiveSection = pendingNoteCoords ? 'notes' : section;
  const draftMiles = routeTotalStraightLineMiles(draftWaypoints);
  const draftLegs = useMemo(() => routeLegMiles(draftWaypoints), [draftWaypoints]);
  const todayTotal = evClicker.byDay[todayKey()] ?? 0;

  const filteredHubs = useMemo(() => {
    const q = hubQuery.trim().toLowerCase();
    return ROUTE_HUB_POINTS.filter((hub) => {
      if (hubRegion !== 'ALL' && hub.region !== hubRegion) return false;
      if (!q) return true;
      return `${hub.name} ${hub.state}`.toLowerCase().includes(q);
    });
  }, [hubQuery, hubRegion]);

  const handleExportRoute = (
    format: 'geojson' | 'gpx',
    name: string,
    waypoints: RouteWaypoint[],
    notesText: string,
  ) => {
    if (waypoints.length < 2) return;
    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32) || 'pip-pipe-route';
    if (format === 'geojson') {
      const text = exportRouteToGeoJson(name, waypoints, notesText);
      downloadBlob(new Blob([text], {type: 'application/geo+json'}), `${slug}.geojson`);
    } else {
      const text = exportRouteToGpx(name, waypoints, notesText);
      downloadBlob(new Blob([text], {type: 'application/gpx+xml'}), `${slug}.gpx`);
    }
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingNoteCoords) return;
    const cleanTitle =
      title.trim() ||
      (zoningCode.trim() ? `Zone ${zoningCode.trim()}` : '') ||
      (clearanceHeight.trim() ? `Clearance ${clearanceHeight.trim()}` : '') ||
      (signCode.trim() ? signCode.trim() : NOTE_CATEGORY_META[category].label);
    onAddNote({
      category,
      title: cleanTitle,
      body: body.trim(),
      clearanceHeight: clearanceHeight.trim() || undefined,
      signCode: signCode.trim() || undefined,
      zoningCode: zoningCode.trim() || undefined,
      lng: pendingNoteCoords.lng,
      lat: pendingNoteCoords.lat,
    });
    setTitle('');
    setBody('');
    setClearanceHeight('');
    setSignCode('');
    setZoningCode('');
    onClearPendingNoteCoords();
    onSetMode('inspect');
  };

  const handleSaveRoute = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftWaypoints.length < 2) return;
    onSaveDraftRoute(
      routeName.trim() || `Route ${savedRoutes.length + 1}`,
      routeNotes.trim(),
    );
    setRouteName('');
    setRouteNotes('');
    onSetMode('inspect');
  };

  return (
    <div className="space-y-4">
      {/* Segmented switcher */}
      <div
        className="grid grid-cols-3 gap-1 rounded-xl bg-[#eceae3] p-1"
        role="tablist"
        aria-label="Notes, routes, and EV counter sections"
      >
        {(
          [
            {id: 'notes', label: `Notes (${notes.length})`},
            {id: 'routes', label: `Routes (${savedRoutes.length})`},
            {id: 'ev', label: 'EV clicker'},
          ] as const
        ).map((item) => {
          const active = effectiveSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSection(item.id);
                if (item.id !== 'notes') onClearPendingNoteCoords();
              }}
              className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white text-[#1a2026] shadow-sm'
                  : 'text-[#525c66] hover:text-[#1a2026]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {fieldFeedback && (
        <div
          role={fieldFeedback.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-3 py-2 text-xs ${
            fieldFeedback.kind === 'error'
              ? 'border-[#b54224]/35 bg-[#fdf3f0] text-[#6f2916]'
              : 'border-[#1f4e5f]/25 bg-[#eef4f6] text-[#173c4a]'
          }`}
        >
          {fieldFeedback.message}
        </div>
      )}

      {/* NOTES SECTION */}
      {effectiveSection === 'notes' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSetMode(mode === 'add_note' ? 'inspect' : 'add_note')}
              aria-pressed={mode === 'add_note'}
              className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                mode === 'add_note'
                  ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                  : 'border-[#c8c5bc] bg-white text-[#1a2026] hover:bg-[#f4f3ef]'
              }`}
            >
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              {mode === 'add_note' ? 'Tap map to place pin (cancel)' : 'Drop note pin on map'}
            </button>
          </div>

          {pendingNoteCoords && (
            <form
              onSubmit={handleSaveNote}
              className="space-y-3 rounded-xl border border-[#1f4e5f]/35 bg-white p-3.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-semibold text-[#1a2026]">New pinned note</p>
                <span className="font-mono text-[11px] text-[#525c66] tabular-nums">
                  {pendingNoteCoords.lat.toFixed(4)}, {pendingNoteCoords.lng.toFixed(4)}
                </span>
              </div>

              <label className="block">
                <span className="text-[11px] font-medium text-[#525c66]">Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as NoteCategory)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-[#faf9f6] px-2.5 text-xs text-[#1a2026] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {NOTE_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </label>

              {category === 'overpass_height' || category === 'hazard' ? (
                <label className="block">
                  <span className="text-[11px] font-medium text-[#525c66]">
                    Posted clearance height
                  </span>
                  <input
                    type="text"
                    value={clearanceHeight}
                    onChange={(e) => setClearanceHeight(e.target.value)}
                    placeholder={`e.g. 13' 6"`}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-[#faf9f6] px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
                  />
                </label>
              ) : null}

              {category === 'exit_sign' || category === 'intersection' ? (
                <label className="block">
                  <span className="text-[11px] font-medium text-[#525c66]">
                    Exit / sign label
                  </span>
                  <input
                    type="text"
                    value={signCode}
                    onChange={(e) => setSignCode(e.target.value)}
                    placeholder="e.g. Exit 428A · I-35E N"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-[#faf9f6] px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
                  />
                </label>
              ) : null}

              {category === 'zoning' ? (
                <label className="block">
                  <span className="text-[11px] font-medium text-[#525c66]">
                    Zoned as (district code)
                  </span>
                  <input
                    type="text"
                    value={zoningCode}
                    onChange={(e) => setZoningCode(e.target.value)}
                    placeholder="e.g. R-7.5, MF-2, CR, IR, MU-1, PD-193"
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-[#faf9f6] px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
                  />
                </label>
              ) : null}

              <label className="block">
                <span className="text-[11px] font-medium text-[#525c66]">Title</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Short label"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-[#faf9f6] px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-medium text-[#525c66]">Notes</span>
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={2}
                  placeholder="Details, direction, lane restrictions..."
                  className="mt-1 w-full rounded-lg border border-[#c8c5bc] bg-[#faf9f6] px-2.5 py-2 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
                />
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1f4e5f] px-3 text-xs font-semibold text-white hover:bg-[#173c4a]"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Save note
                </button>
                <button
                  type="button"
                  onClick={onClearPendingNoteCoords}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-[#c8c5bc] bg-white px-3 text-xs font-semibold text-[#525c66] hover:bg-[#f4f3ef]"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {notes.length === 0 && !pendingNoteCoords ? (
            <p className="rounded-xl border border-dashed border-[#c8c5bc] bg-[#faf9f6] p-4 text-xs leading-relaxed text-[#525c66]">
              No pinned notes yet. Tap <strong>Drop note pin on map</strong> to log zoning codes,
              power lines, bridges, highway construction, floodplains, sewer/tunnels, overpass
              heights, exit signs, intersections, or EV sightings locally on this device.
            </p>
          ) : (
            <ul className="divide-y divide-[#eceae3] border-y border-[#eceae3]">
              {notes.map((n) => {
                const meta = NOTE_CATEGORY_META[n.category];
                return (
                  <li key={n.id} className="flex items-start gap-2.5 py-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{backgroundColor: meta.color}}
                    />
                    <button
                      type="button"
                      onClick={() => onFocusCoords(n.lng, n.lat)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-medium text-[#1a2026]">{n.title}</p>
                      <p className="mt-0.5 text-[11px] text-[#525c66]">
                        {meta.label}
                        {n.zoningCode ? ` · ${n.zoningCode}` : ''}
                        {n.clearanceHeight ? ` · ${n.clearanceHeight}` : ''}
                        {n.signCode ? ` · ${n.signCode}` : ''}
                      </p>
                      {n.body && (
                        <p className="mt-0.5 text-xs leading-snug text-[#39444f]">{n.body}</p>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(n.id)}
                      aria-label={`Delete note ${n.title}`}
                      className="-mr-1 inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-[#6f2916] hover:bg-[#fdf3f0]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* ROUTES SECTION (offline straight-line waypoint router — 35 built-in hubs, up to 50 waypoints, NO routing API, NO GPS) */}
      {effectiveSection === 'routes' && (
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[#525c66]">
            Offline straight-line waypoint planner supporting up to{' '}
            <strong className="text-[#1a2026]">{MAX_ROUTE_WAYPOINTS} points</strong> per route. Pick
            from <strong className="text-[#1a2026]">{ROUTE_HUB_POINTS.length} built-in TX &amp; U.S. hubs</strong>{' '}
            or tap anywhere on the map. No turn-by-turn navigation or GPS tracking is used.
          </p>

          <button
            type="button"
            onClick={() => onSetMode(mode === 'draw_route' ? 'inspect' : 'draw_route')}
            aria-pressed={mode === 'draw_route'}
            className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ${
              mode === 'draw_route'
                ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                : 'border-[#c8c5bc] bg-white text-[#1a2026] hover:bg-[#f4f3ef]'
            }`}
          >
            <Route className="h-4 w-4 shrink-0" aria-hidden="true" />
            {mode === 'draw_route'
              ? `Done tapping waypoints (${draftWaypoints.length}/${MAX_ROUTE_WAYPOINTS})`
              : 'Tap map to add custom waypoints'}
          </button>

          {/* Collapsible 35-point Texas & U.S. hub quick-add drawer */}
          <div className="rounded-xl border border-[#d4d1c9] bg-white">
            <button
              type="button"
              onClick={() => setHubDrawerOpen((open) => !open)}
              aria-expanded={hubDrawerOpen}
              className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-[#1a2026]"
            >
              <span>
                Quick-add hub points ({ROUTE_HUB_POINTS.length} available)
              </span>
              {hubDrawerOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[#525c66]" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#525c66]" aria-hidden="true" />
              )}
            </button>

            {hubDrawerOpen && (
              <div className="space-y-2 border-t border-[#eceae3] p-3">
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#525c66]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={hubQuery}
                      onChange={(e) => setHubQuery(e.target.value)}
                      placeholder="Filter city, highway, port..."
                      aria-label="Search quick-add hub points"
                      className="min-h-[34px] w-full rounded-lg border border-[#c8c5bc] bg-[#faf9f6] pl-8 pr-2 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="flex shrink-0 overflow-hidden rounded-lg border border-[#c8c5bc] bg-[#faf9f6] text-[10.5px] font-semibold">
                    {(['ALL', 'TX', 'US'] as const).map((reg) => (
                      <button
                        key={reg}
                        type="button"
                        onClick={() => setHubRegion(reg)}
                        aria-pressed={hubRegion === reg}
                        className={`min-h-[34px] px-2 transition-colors ${
                          hubRegion === reg
                            ? 'bg-[#1f4e5f] text-white'
                            : 'text-[#39444f] hover:bg-[#eceae3]'
                        }`}
                      >
                        {reg === 'ALL' ? 'All' : reg}
                      </button>
                    ))}
                  </div>
                </div>

                <ul className="max-h-[196px] divide-y divide-[#eceae3] overflow-y-auto rounded-lg border border-[#eceae3] bg-[#faf9f6]">
                  {filteredHubs.length === 0 ? (
                    <li className="px-3 py-3 text-center text-[11px] text-[#525c66]">
                      No hubs match "{hubQuery}".
                    </li>
                  ) : (
                    filteredHubs.map((hub) => {
                      const atMax = draftWaypoints.length >= MAX_ROUTE_WAYPOINTS;
                      return (
                        <li
                          key={hub.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => onFocusCoords(hub.lng, hub.lat)}
                            className="min-w-0 flex-1 text-left"
                            title="Pan map to hub"
                          >
                            <span className="block truncate text-[11.5px] font-medium text-[#1a2026]">
                              {hub.name}
                            </span>
                            <span className="block font-mono text-[10px] text-[#525c66] tabular-nums">
                              {hub.state} · {hub.lat.toFixed(2)}, {hub.lng.toFixed(2)}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={atMax}
                            onClick={() => onAddDraftPoint(hub.lng, hub.lat, hub.name)}
                            aria-label={`Add ${hub.name} to route`}
                            className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-md border border-[#1f4e5f]/35 bg-white px-2 text-[11px] font-semibold text-[#1f4e5f] hover:bg-[#eef4f6] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            Add
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>
              </div>
            )}
          </div>

          {(draftWaypoints.length > 0 || mode === 'draw_route') && (
            <form
              onSubmit={handleSaveRoute}
              className="space-y-3 rounded-xl border border-[#1f4e5f]/35 bg-white p-3.5"
            >
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-[#1a2026]">Draft route</span>
                <span className="font-mono text-[#525c66] tabular-nums">
                  {draftWaypoints.length}/{MAX_ROUTE_WAYPOINTS} pts · {draftMiles.toFixed(1)} mi
                </span>
              </div>

              {/* Ordered waypoint list with leg distances & reorder/remove controls */}
              {draftWaypoints.length > 0 && (
                <ol className="max-h-[210px] divide-y divide-[#eceae3] overflow-y-auto rounded-lg border border-[#eceae3] bg-[#faf9f6]">
                  {draftWaypoints.map((wp, idx) => (
                    <li
                      key={`${wp.lat}-${wp.lng}-${idx}`}
                      className="flex items-center gap-1.5 px-2 py-1.5 text-[11px]"
                    >
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1f4e5f] font-mono text-[10px] font-semibold text-white tabular-nums">
                        {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => onFocusCoords(wp.lng, wp.lat)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="block truncate font-medium text-[#1a2026]">
                          {wp.label ?? `Point ${idx + 1} (${wp.lat.toFixed(3)}, ${wp.lng.toFixed(3)})`}
                        </span>
                        <span className="block font-mono text-[10px] text-[#525c66] tabular-nums">
                          {idx === 0 ? 'Start' : `+${(draftLegs[idx] ?? 0).toFixed(1)} mi leg`}
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveDraftPoint(idx, -1)}
                          aria-label={`Move waypoint ${idx + 1} up`}
                          className="inline-flex h-6 w-6 items-center justify-center rounded text-[#525c66] hover:bg-[#e7e4dc] hover:text-[#1a2026] disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draftWaypoints.length - 1}
                          onClick={() => onMoveDraftPoint(idx, 1)}
                          aria-label={`Move waypoint ${idx + 1} down`}
                          className="inline-flex h-6 w-6 items-center justify-center rounded text-[#525c66] hover:bg-[#e7e4dc] hover:text-[#1a2026] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveDraftPoint(idx)}
                          aria-label={`Remove waypoint ${idx + 1}`}
                          className="inline-flex h-6 w-6 items-center justify-center rounded text-[#6f2916] hover:bg-[#fdf3f0]"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={draftWaypoints.length === 0}
                  onClick={onUndoDraftPoint}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef] disabled:opacity-45"
                >
                  <Undo2 className="h-3 w-3" aria-hidden="true" />
                  Undo
                </button>
                <button
                  type="button"
                  disabled={draftWaypoints.length < 2}
                  onClick={onReverseDraft}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef] disabled:opacity-45"
                >
                  <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                  Reverse
                </button>
                <button
                  type="button"
                  disabled={draftWaypoints.length === 0}
                  onClick={onClearDraft}
                  className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[#c8c5bc] bg-white px-2 text-[11px] font-semibold text-[#6f2916] hover:bg-[#fdf3f0] disabled:opacity-45"
                >
                  Clear
                </button>
              </div>

              <label className="block">
                <span className="text-[11px] font-medium text-[#525c66]">Route name</span>
                <input
                  type="text"
                  value={routeName}
                  onChange={(e) => setRouteName(e.target.value)}
                  placeholder="e.g. TX Triangle to Midwest corridor"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-[#faf9f6] px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-medium text-[#525c66]">Trip notes</span>
                <input
                  type="text"
                  value={routeNotes}
                  onChange={(e) => setRouteNotes(e.target.value)}
                  placeholder="Optional clearance, exits, or reminders"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#c8c5bc] bg-[#faf9f6] px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
                />
              </label>

              <div className="space-y-1.5">
                <button
                  type="submit"
                  disabled={draftWaypoints.length < 2}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#1f4e5f] px-3 text-xs font-semibold text-white hover:bg-[#173c4a] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Save route overlay ({draftWaypoints.length < 2 ? 'add 2+ pts' : `${draftMiles.toFixed(1)} mi`})
                </button>
                {draftWaypoints.length >= 2 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleExportRoute(
                          'geojson',
                          routeName.trim() || 'Draft route',
                          draftWaypoints,
                          routeNotes.trim(),
                        )
                      }
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Export GeoJSON
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleExportRoute(
                          'gpx',
                          routeName.trim() || 'Draft route',
                          draftWaypoints,
                          routeNotes.trim(),
                        )
                      }
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Export GPX
                    </button>
                  </div>
                )}
              </div>
            </form>
          )}

          {savedRoutes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#c8c5bc] bg-[#faf9f6] p-4 text-xs leading-relaxed text-[#525c66]">
              No saved route overlays yet. Quick-add hubs above or tap waypoints on the map, then
              save or export as GeoJSON / GPX for offline reference.
            </p>
          ) : (
            <ul className="divide-y divide-[#eceae3] border-y border-[#eceae3]">
              {savedRoutes.map((route) => {
                const miles = routeTotalStraightLineMiles(route.waypoints);
                return (
                  <li key={route.id} className="space-y-1.5 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={route.visible}
                        onChange={() => onToggleRouteVisible(route.id)}
                        aria-label={`Show route ${route.name}`}
                        className="h-5 w-5 shrink-0 rounded border-[#8a9299] accent-[#1f4e5f]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (route.waypoints[0]) {
                            onFocusCoords(route.waypoints[0].lng, route.waypoints[0].lat);
                          }
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-medium text-[#1a2026]">{route.name}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#525c66] tabular-nums">
                          {route.waypoints.length} waypoints · {miles.toFixed(1)} mi straight-line
                        </p>
                        {route.notes && (
                          <p className="mt-0.5 text-xs text-[#39444f]">{route.notes}</p>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRoute(route.id)}
                        aria-label={`Delete route ${route.name}`}
                        className="-mr-1 inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg text-[#6f2916] hover:bg-[#fdf3f0]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 pl-7">
                      <button
                        type="button"
                        onClick={() =>
                          handleExportRoute('geojson', route.name, route.waypoints, route.notes)
                        }
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[#c8c5bc] bg-white px-2 text-[10.5px] font-semibold text-[#1f4e5f] hover:bg-[#eef4f6]"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        GeoJSON
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleExportRoute('gpx', route.name, route.waypoints, route.notes)
                        }
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[#c8c5bc] bg-white px-2 text-[10.5px] font-semibold text-[#1f4e5f] hover:bg-[#eef4f6]"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        GPX
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* EV CLICKER SECTION */}
      {effectiveSection === 'ev' && (
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[#525c66]">
            One-thumb counter for electric vehicles spotted along a corridor. Saves automatically
            on this device.
          </p>

          <div className="rounded-2xl border border-[#d4d1c9] bg-white p-5 text-center">
            <p className="text-xs font-medium text-[#525c66]">Current session</p>
            <p className="mt-1 font-mono text-5xl font-bold tracking-tight text-[#1a2026] tabular-nums">
              {evClicker.sessionCount}
            </p>

            <button
              type="button"
              onClick={onEvIncrement}
              className="mt-4 inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-xl bg-[#2d6a4f] px-4 text-base font-semibold text-white transition-transform hover:bg-[#245640] active:scale-[0.98]"
            >
              <Zap className="h-5 w-5 shrink-0" aria-hidden="true" />
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              Count EV
            </button>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={evClicker.sessionCount === 0}
                onClick={onEvDecrement}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#c8c5bc] bg-white text-xs font-semibold text-[#1a2026] hover:bg-[#f4f3ef] disabled:opacity-45"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                Undo (-1)
              </button>
              <button
                type="button"
                disabled={evClicker.sessionCount === 0}
                onClick={onEvResetSession}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#c8c5bc] bg-white text-xs font-semibold text-[#525c66] hover:bg-[#f4f3ef] disabled:opacity-45"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset session
              </button>
            </div>
          </div>

          <dl className="divide-y divide-[#eceae3] border-y border-[#eceae3] text-xs">
            <div className="flex justify-between py-2">
              <dt className="text-[#525c66]">Today ({todayKey()})</dt>
              <dd className="font-mono font-semibold text-[#1a2026] tabular-nums">{todayTotal}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-[#525c66]">All-time total</dt>
              <dd className="font-mono font-semibold text-[#1a2026] tabular-nums">
                {evClicker.totalCount}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {/* Local Backup Export/Import */}
      <section className="border-t border-[#e4e1d9] pt-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExportFieldData}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json"
            className="sr-only"
            aria-label="Import saved notes, routes, and EV counts JSON"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                onImportFieldData(f);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import JSON
          </button>
        </div>
      </section>
    </div>
  );
}
