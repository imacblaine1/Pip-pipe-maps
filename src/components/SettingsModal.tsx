import {
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  Contrast,
  Copy,
  Download,
  ExternalLink,
  Eye,
  MessageSquare,
  Moon,
  Palette,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {User} from 'firebase/auth';
import {useEffect, useRef, useState} from 'react';
import {copyTextToClipboard} from '../lib/clipboard';
import {FeedbackPanel} from './FeedbackPanel';
import {
  BUILT_IN_DISPLAY_PROFILES,
  COLORBLIND_OPTIONS,
  DEFAULT_CUSTOM_PALETTE,
  DEFAULT_PREFERENCES,
  exportDisplayProfilesJson,
  getMapPalette,
  loadDisplayProfiles,
  parseImportedDisplayProfilesJson,
  saveDisplayProfiles,
  VISION_OPTIONS,
  type AppPreferences,
  type ColorblindMode,
  type CustomPaletteColors,
  type DisplayProfile,
  type VisionMode,
} from '../lib/preferences';
import {downloadBlob} from '../lib/staticExport';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  preferences: AppPreferences;
  onChangePreferences: (next: AppPreferences) => void;
  onJumpToPacksApi: () => void;
  onOpenSetupWizard?: () => void;
  onDownloadSetupBackup?: () => void;
  user?: User | null;
  isOnline?: boolean;
}

type CodeTab = 'curl' | 'python' | 'js' | 'agent';
type SettingsTab = 'display' | 'api' | 'guides' | 'feedback';

const CUSTOM_SWATCH_FIELDS: Array<{key: keyof CustomPaletteColors; label: string}> = [
  {key: 'county', label: 'County lines'},
  {key: 'rail', label: 'Train tracks'},
  {key: 'freight', label: 'Freight routes'},
  {key: 'routeSaved', label: 'Saved routes'},
  {key: 'routeDraft', label: 'Draft route'},
  {key: 'notePin', label: 'Note pins'},
];

const TUTORIALS: Array<{id: string; title: string; steps: string[]}> = [
  {
    id: 'layers-api',
    title: 'How layers work & "Is it one API per layer?"',
    steps: [
      'Yes — every cleared layer has its own separate API connection and offline cache. County lines (U.S.), Train tracks (U.S.), and Freight routes (FHWA NHFN) come bundled locally and work immediately offline.',
      'Hard clearance gate: blocked (TxDOT), terms-pending (zoning, floodplains, local transit GTFS, low clearance, major roads), and unavailable layers remain strictly undrawn even if data is uploaded.',
      'Tap the API or Upload button next to any cleared layer to link its own ArcGIS/GeoJSON feed or upload a local file.',
      'You can also upload personal/cleared map files (GeoJSON, KML, GPX, .gz) from the "+ Custom" tab inside Layers.',
    ],
  },
  {
    id: 'arcgis',
    title: 'Connecting ArcGIS REST & GeoJSON sources',
    steps: [
      'Paste any public HTTPS ArcGIS FeatureServer or MapServer layer URL ending in a layer number (like /FeatureServer/0 or /MapServer/2), or any direct .geojson file URL.',
      'Requests go through the built-in server proxy (/api/v1/proxy), which validates URLs and handles cross-origin access safely.',
      'Safety caps stay enforced: 8 MB max per layer and 15,000 features max. Raster tile servers and external web map tiles remain blocked from offline caching.',
      'After fetching once, the GeoJSON stays cached on your device so it renders offline with zero network calls.',
    ],
  },
  {
    id: 'notes-routes',
    title: 'Using Notes, Radius Tool, Manual Route Overlays & EV Clicker',
    steps: [
      'Open the Notes tab to drop pinned notes (for overpass heights, exit signs, hazards, or EV chargers) anywhere on the map.',
      'Tap the Radius tool icon on the map to draw offline distance rings (mi or km) and count pinned notes inside the circle.',
      'Switch to Draw route or the 50-waypoint planner to sketch straight-line route overlays (not turn-by-turn navigation).',
      'Use the EV clicker to track sightings by session and day; sign in with Google in the header to optionally sync notes, routes, and EV counts across devices.',
    ],
  },
  {
    id: 'software-agents',
    title: 'Connecting external software & scripts',
    steps: [
      'External scripts and GIS tools can read this app directly over HTTPS using the /api/v1/* endpoints listed in the API tab.',
      'Point OpenAPI-compatible clients, scripts, or custom GIS tools at /api/v1/openapi.json to discover every endpoint and parameter.',
      'Use GET /api/v1/layers/{layerId}/geojson to pull bundled GeoJSON (county_lines, train_tracks, freight_routes).',
      'Use POST /api/v1/proxy with {"url": "https://..."} to fetch and validate external ArcGIS or GeoJSON feeds through the same server route.',
    ],
  },
  {
    id: 'offline-mobile',
    title: 'Offline PWA install & mobile Airplane Mode test',
    steps: [
      'Open the app in your mobile browser over HTTPS, tap Install in the header (or browser menu → Add to Home screen).',
      'Verify your bundled packs show inside the Packs tab and request Persistent storage so your device does not evict offline data.',
      'Turn on Airplane Mode and reopen pip pipe maps from your home screen — counties, rail tracks, freight corridors, saved notes, routes, and cached API layers stay usable.',
      'Use the Tests tab anytime to log pass/fail notes against the checklist.',
    ],
  },
];

export function SettingsModal({
  open,
  onClose,
  preferences,
  onChangePreferences,
  onJumpToPacksApi,
  onOpenSetupWizard,
  onDownloadSetupBackup,
  user = null,
  isOnline = true,
}: SettingsModalProps) {
  const [modalTab, setModalTab] = useState<SettingsTab>('display');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [codeTab, setCodeTab] = useState<CodeTab>('curl');
  const [openTutorial, setOpenTutorial] = useState<string>('layers-api');
  const [savedProfiles, setSavedProfiles] = useState<DisplayProfile[]>(() => loadDisplayProfiles());
  const [profileNameInput, setProfileNameInput] = useState('');
  const [profileStatus, setProfileStatus] = useState<{kind: 'ok' | 'err'; text: string} | null>(
    null,
  );
  const importProfileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveProfile = () => {
    const trimmed = profileNameInput.trim();
    if (!trimmed) {
      setProfileStatus({kind: 'err', text: 'Enter a profile name first.'});
      return;
    }
    const nextProfile: DisplayProfile = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed.slice(0, 48),
      preferences: {
        ...preferences,
        customPalette: {...preferences.customPalette},
      },
      createdAt: Date.now(),
    };
    const next = [nextProfile, ...savedProfiles].slice(0, 30);
    setSavedProfiles(next);
    saveDisplayProfiles(next);
    setProfileNameInput('');
    setProfileStatus({kind: 'ok', text: `Saved profile "${nextProfile.name}".`});
  };

  const handleDeleteProfile = (id: string) => {
    const next = savedProfiles.filter((p) => p.id !== id);
    setSavedProfiles(next);
    saveDisplayProfiles(next);
    setProfileStatus({kind: 'ok', text: 'Removed saved profile.'});
  };

  const handleExportProfiles = () => {
    const json = exportDisplayProfilesJson(savedProfiles, preferences);
    const blob = new Blob([json], {type: 'application/json'});
    downloadBlob(blob, `pip-pipe-display-profiles-${new Date().toISOString().slice(0, 10)}.json`);
    setProfileStatus({
      kind: 'ok',
      text: `Exported ${savedProfiles.length} saved profile${savedProfiles.length === 1 ? '' : 's'} + current settings.`,
    });
  };

  const handleImportProfilesFile = async (file: File) => {
    try {
      const text = await file.text();
      const {profiles: imported, activePreferences} = parseImportedDisplayProfilesJson(text);
      const next = [...imported, ...savedProfiles].slice(0, 30);
      setSavedProfiles(next);
      saveDisplayProfiles(next);
      if (activePreferences) {
        onChangePreferences(activePreferences);
      }
      setProfileStatus({
        kind: 'ok',
        text: `Imported ${imported.length} profile${imported.length === 1 ? '' : 's'}${activePreferences ? ' & applied active settings' : ''}.`,
      });
    } catch (err) {
      setProfileStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not import display profiles.',
      });
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://your-app-url';

  const copyText = (key: string, text: string) => {
    void copyTextToClipboard(text).then((ok) => {
      if (!ok) return;
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
    });
  };

  const previewPalette = getMapPalette(preferences);

  const updateCustomColor = (key: keyof CustomPaletteColors, value: string) => {
    onChangePreferences({
      ...preferences,
      colorblindMode: 'custom',
      customPalette: {
        ...preferences.customPalette,
        [key]: value,
      },
    });
  };

  const apiEndpoints = [
    {key: 'openapi', label: 'OpenAPI 3.1 spec', method: 'GET', path: '/api/v1/openapi.json'},
    {key: 'layers', label: 'Layer registry & metadata', method: 'GET', path: '/api/v1/layers'},
    {key: 'bounds', label: 'County bounds & FIPS', method: 'GET', path: '/api/v1/bounds'},
    {key: 'counties', label: 'Counties GeoJSON', method: 'GET', path: '/api/v1/layers/county_lines/geojson'},
    {key: 'rails', label: 'Train tracks GeoJSON', method: 'GET', path: '/api/v1/layers/train_tracks/geojson'},
    {key: 'freight', label: 'Freight routes GeoJSON', method: 'GET', path: '/api/v1/layers/freight_routes/geojson'},
    {key: 'proxy', label: 'ArcGIS / GeoJSON proxy', method: 'POST', path: '/api/v1/proxy'},
  ];

  const snippets: Record<CodeTab, string> = {
    curl: `# List layers and download county lines
curl -s "${origin}/api/v1/layers" | jq .
curl -s "${origin}/api/v1/layers/county_lines/geojson" -o counties.geojson

# Proxy & bbox-clip an ArcGIS FeatureServer layer
curl -s -X POST "${origin}/api/v1/proxy" \\
  -H "Content-Type: application/json" \\
  -d '{"url":"https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/2","maxFeatures":500}'`,
    python: `import requests

BASE = "${origin}"
layers = requests.get(f"{BASE}/api/v1/layers", timeout=10).json()
print([l["id"] for l in layers["layers"]])

rails = requests.get(f"{BASE}/api/v1/layers/train_tracks/geojson", timeout=15).json()
print("Rail features:", len(rails["features"]))

# Fetch external ArcGIS layer clipped to Collin/Dallas/Tarrant
roads = requests.post(
    f"{BASE}/api/v1/proxy",
    json={"url": "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/2"},
    timeout=20,
).json()`,
    js: `const BASE = "${origin}";

// Fetch layer catalog
const { layers } = await fetch(\`\${BASE}/api/v1/layers\`).then((r) => r.json());
console.log(layers.map((l) => l.id));

// Fetch freight corridors GeoJSON
const freight = await fetch(\`\${BASE}/api/v1/layers/freight_routes/geojson\`).then((r) => r.json());
console.log("Freight features:", freight.features.length);`,
    agent: `{
  "name": "query_pip_pipe_maps",
  "description": "Query nationwide U.S. cleared infrastructure layers (counties, rail, freight) or fetch a validated ArcGIS/GeoJSON layer.",
  "openapi_spec_url": "${origin}/api/v1/openapi.json",
  "endpoints": {
    "list_layers": "GET ${origin}/api/v1/layers",
    "get_geojson": "GET ${origin}/api/v1/layers/{layerId}/geojson",
    "proxy_arcgis": "POST ${origin}/api/v1/proxy"
  }
}`,
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#18222b]/55 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#d4d1c9] bg-[#fbfaf7] text-[#1a2026] shadow-2xl sm:rounded-2xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#e4e1d9] bg-white px-5 py-3.5">
          <div>
            <h2 id="settings-modal-title" className="text-base font-bold text-[#1a2026]">
              Settings, API &amp; Tutorials
            </h2>
            <p className="text-xs text-[#525c66]">
              Display, external API, guides, and feedback
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#525c66] hover:bg-[#eceae3] hover:text-[#1a2026]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* 4-Tab navigation bar */}
        <div
          role="tablist"
          aria-label="Settings sections"
          className="grid shrink-0 grid-cols-4 border-b border-[#e4e1d9] bg-[#f4f3ef] px-4 pt-2"
        >
          {(
            [
              {id: 'display' as SettingsTab, label: 'Display', Icon: Eye},
              {id: 'api' as SettingsTab, label: 'API', Icon: Code2},
              {id: 'guides' as SettingsTab, label: 'Guides', Icon: BookOpen},
              {id: 'feedback' as SettingsTab, label: 'Feedback', Icon: MessageSquare},
            ] as const
          ).map(({id, label, Icon}) => {
            const active = modalTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setModalTab(id)}
                className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 border-b-2 px-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#1f4e5f] bg-[#fbfaf7] text-[#1f4e5f] rounded-t-lg'
                    : 'border-transparent text-[#525c66] hover:text-[#1a2026]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {/* 1. Display & Accessibility */}
          {modalTab === 'display' && (
            <section aria-labelledby="pref-heading" className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h3 id="pref-heading" className="flex items-center gap-2 text-sm font-semibold text-[#1a2026]">
                  <Palette className="h-4 w-4 text-[#1f4e5f]" aria-hidden="true" />
                  Appearance, vision &amp; palette
                </h3>
                <button
                  type="button"
                  onClick={() => onChangePreferences(DEFAULT_PREFERENCES)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-[11px] font-semibold text-[#39444f] hover:bg-[#f4f3ef] hover:text-[#1a2026]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset defaults
                </button>
              </div>

              {/* Live miniature map preview strip */}
              <div
                aria-label="Live map palette preview"
                className="overflow-hidden rounded-xl border border-[#d4d1c9] shadow-sm"
                style={{backgroundColor: previewPalette.canvasBg}}
              >
                <div className="flex items-center justify-between border-b border-black/10 px-3 py-1.5 text-[10.5px] font-semibold" style={{color: previewPalette.countyLabel}}>
                  <span>Live map preview</span>
                  <span className="font-mono uppercase opacity-75">
                    {preferences.theme.replace('_', ' ')} · {preferences.visionMode} · {preferences.colorblindMode}
                  </span>
                </div>
                <div className="relative h-14 w-full px-3 py-2">
                  {/* County polygon tint box */}
                  <div
                    className="absolute inset-y-2 left-3 right-1/2 rounded border-[1.5px]"
                    style={{
                      backgroundColor: previewPalette.countyFill,
                      borderColor: previewPalette.countyStroke,
                    }}
                  />
                  {/* Graticule hairline */}
                  <div
                    className="absolute inset-y-0 left-2/3 w-px"
                    style={{backgroundColor: previewPalette.graticule}}
                  />
                  {/* Lines & note dot */}
                  <svg
                    viewBox="0 0 320 40"
                    className="relative h-full w-full"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <line
                      x1="8"
                      y1="14"
                      x2="155"
                      y2="14"
                      stroke={previewPalette.railLine}
                      strokeWidth={preferences.highContrastStrokes ? 3.5 : 2.5}
                      strokeLinecap="round"
                    />
                    <line
                      x1="12"
                      y1="27"
                      x2="195"
                      y2="27"
                      stroke={previewPalette.freightLine}
                      strokeWidth={preferences.highContrastStrokes ? 3.5 : 2.5}
                      strokeDasharray={preferences.colorblindMode === 'achromatopsia' ? '8 4 2 4' : '6 4'}
                      strokeLinecap="round"
                    />
                    <polyline
                      points="170,30 220,12 268,22"
                      fill="none"
                      stroke={previewPalette.routeSaved}
                      strokeWidth={preferences.highContrastStrokes ? 3.5 : 2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <line
                      x1="220"
                      y1="12"
                      x2="295"
                      y2="8"
                      stroke={previewPalette.routeDraft}
                      strokeWidth={preferences.highContrastStrokes ? 3 : 2}
                      strokeDasharray="4 4"
                      strokeLinecap="round"
                    />
                    <circle
                      cx="268"
                      cy="22"
                      r="5"
                      fill={previewPalette.notePin}
                      stroke={previewPalette.canvasBg}
                      strokeWidth="2"
                    />
                  </svg>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-black/10 bg-white/80 px-3 py-1.5 text-[10px] font-medium text-[#39444f]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-[2px] border" style={{borderColor: previewPalette.countyStroke, backgroundColor: previewPalette.countyFill}} />
                    County
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-[2.5px] w-3 rounded" style={{backgroundColor: previewPalette.railLine}} />
                    Rail
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-3 border-t-2 border-dashed" style={{borderColor: previewPalette.freightLine}} />
                    Freight
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-[2.5px] w-3 rounded" style={{backgroundColor: previewPalette.routeSaved}} />
                    Route
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-3 border-t-2 border-dashed" style={{borderColor: previewPalette.routeDraft}} />
                    Draft
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{backgroundColor: previewPalette.notePin}} />
                    Pin
                  </span>
                </div>
              </div>

              {/* Saved display profiles (built-in + custom, export/import JSON) */}
              <div className="space-y-2.5 rounded-xl border border-[#d4d1c9] bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1a2026]">
                    <Bookmark className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
                    Display profiles
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleExportProfiles}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[#c8c5bc] bg-[#faf9f6] px-2 text-[10.5px] font-semibold text-[#39444f] hover:bg-[#eceae3]"
                    >
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Export
                    </button>
                    <input
                      ref={importProfileInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="sr-only"
                      aria-label="Import display profiles JSON"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleImportProfilesFile(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => importProfileInputRef.current?.click()}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[#c8c5bc] bg-[#faf9f6] px-2 text-[10.5px] font-semibold text-[#39444f] hover:bg-[#eceae3]"
                    >
                      <Upload className="h-3 w-3" aria-hidden="true" />
                      Import
                    </button>
                  </div>
                </div>

                {/* One-tap profile chips */}
                <div className="flex flex-wrap gap-1.5">
                  {[...BUILT_IN_DISPLAY_PROFILES, ...savedProfiles].map((profile) => {
                    const p = getMapPalette(profile.preferences);
                    return (
                      <div
                        key={profile.id}
                        className="inline-flex items-center overflow-hidden rounded-lg border border-[#d4d1c9] bg-[#faf9f6]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onChangePreferences({
                              ...profile.preferences,
                              customPalette: {...profile.preferences.customPalette},
                            });
                            setProfileStatus({kind: 'ok', text: `Applied "${profile.name}".`});
                          }}
                          className="inline-flex min-h-[30px] items-center gap-1.5 px-2.5 text-[11px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
                        >
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20"
                            style={{backgroundColor: p.countyStroke}}
                          />
                          <span>{profile.name}</span>
                        </button>
                        {!profile.builtIn && (
                          <button
                            type="button"
                            onClick={() => handleDeleteProfile(profile.id)}
                            aria-label={`Delete profile ${profile.name}`}
                            className="inline-flex min-h-[30px] w-7 items-center justify-center border-l border-[#e4e1d9] text-[#6f2916] hover:bg-[#fdf3f0]"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Save current setup */}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={profileNameInput}
                    onChange={(e) => setProfileNameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveProfile();
                    }}
                    placeholder="Save current setup as…"
                    aria-label="Profile name"
                    className="min-h-[34px] min-w-0 flex-1 rounded-lg border border-[#c8c5bc] bg-[#faf9f6] px-2.5 text-[11px] text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-[#1f4e5f] px-3 text-[11px] font-semibold text-white hover:bg-[#173c4a]"
                  >
                    Save
                  </button>
                </div>

                {profileStatus && (
                  <p
                    role={profileStatus.kind === 'err' ? 'alert' : 'status'}
                    className={`text-[10.5px] font-medium ${
                      profileStatus.kind === 'err' ? 'text-[#6f2916]' : 'text-[#173c4a]'
                    }`}
                  >
                    {profileStatus.text}
                  </p>
                )}
              </div>

              {/* Light / Dark / Low hue */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#525c66]">View mode</p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangePreferences({...preferences, theme: 'light'})}
                    aria-pressed={preferences.theme === 'light'}
                    className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors ${
                      preferences.theme === 'light'
                        ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#1f4e5f]'
                        : 'border-[#c8c5bc] bg-white text-[#39444f] hover:bg-[#f4f3ef]'
                    }`}
                  >
                    <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Light
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangePreferences({...preferences, theme: 'dark'})}
                    aria-pressed={preferences.theme === 'dark'}
                    className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors ${
                      preferences.theme === 'dark'
                        ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#1f4e5f]'
                        : 'border-[#c8c5bc] bg-white text-[#39444f] hover:bg-[#f4f3ef]'
                    }`}
                  >
                    <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Dark
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangePreferences({...preferences, theme: 'low_hue'})}
                    aria-pressed={preferences.theme === 'low_hue'}
                    className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors ${
                      preferences.theme === 'low_hue'
                        ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#1f4e5f]'
                        : 'border-[#c8c5bc] bg-white text-[#39444f] hover:bg-[#f4f3ef]'
                    }`}
                  >
                    <Contrast className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Low hue
                  </button>
                </div>
              </div>

              {/* Dull / Balanced / Bright vision intensity */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#525c66]">Vision intensity (map brightness &amp; contrast)</p>
                <div className="grid grid-cols-3 gap-2">
                  {VISION_OPTIONS.map((opt) => {
                    const active = preferences.visionMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChangePreferences({
                            ...preferences,
                            visionMode: opt.id as VisionMode,
                          })
                        }
                        aria-pressed={active}
                        className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                          active
                            ? 'border-[#1f4e5f] bg-[#eef4f6]'
                            : 'border-[#c8c5bc] bg-white hover:bg-[#f4f3ef]'
                        }`}
                      >
                        <span className={`text-xs font-semibold ${active ? 'text-[#1f4e5f]' : 'text-[#1a2026]'}`}>
                          {opt.label}
                        </span>
                        <span className="mt-0.5 text-[10.5px] leading-tight text-[#525c66]">
                          {opt.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Colorblind & Custom palette */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#525c66]">Colorblind &amp; custom palette</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {COLORBLIND_OPTIONS.map((opt) => {
                    const active = preferences.colorblindMode === opt.id;
                    const swatches =
                      opt.id === 'custom'
                        ? [
                            preferences.customPalette.county,
                            preferences.customPalette.rail,
                            preferences.customPalette.freight,
                          ]
                        : opt.swatches;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChangePreferences({
                            ...preferences,
                            colorblindMode: opt.id as ColorblindMode,
                          })
                        }
                        aria-pressed={active}
                        className={`flex flex-col gap-1 rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#1f4e5f] bg-[#eef4f6]'
                            : 'border-[#d4d1c9] bg-white hover:bg-[#f4f3ef]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#1a2026]">{opt.label}</span>
                          <span className="flex items-center gap-1" aria-hidden="true">
                            {swatches.map((hex, i) => (
                              <span
                                key={`${opt.id}-${i}`}
                                className="h-3 w-3 rounded-full border border-black/20"
                                style={{backgroundColor: hex}}
                              />
                            ))}
                          </span>
                        </div>
                        <span className="text-[11px] leading-snug text-[#525c66]">
                          {opt.description}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom hex color pickers */}
                {preferences.colorblindMode === 'custom' && (
                  <div className="mt-2 space-y-2.5 rounded-xl border border-[#1f4e5f]/35 bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#1a2026]">Customize map colors</p>
                      <button
                        type="button"
                        onClick={() =>
                          onChangePreferences({
                            ...preferences,
                            colorblindMode: 'custom',
                            customPalette: {...DEFAULT_CUSTOM_PALETTE},
                          })
                        }
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[#c8c5bc] bg-[#faf9f6] px-2 text-[10.5px] font-semibold text-[#39444f] hover:bg-[#eceae3]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Reset palette
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {CUSTOM_SWATCH_FIELDS.map(({key, label}) => (
                        <label
                          key={key}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#d4d1c9] bg-[#faf9f6] px-2 py-1.5 hover:bg-[#f4f3ef]"
                        >
                          <input
                            type="color"
                            value={preferences.customPalette[key]}
                            onChange={(e) => updateCustomColor(key, e.target.value)}
                            className="h-6 w-7 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                          />
                          <span className="min-w-0">
                            <span className="block truncate text-[11px] font-semibold text-[#1a2026]">
                              {label}
                            </span>
                            <span className="block font-mono text-[9.5px] uppercase text-[#525c66]">
                              {preferences.customPalette[key]}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* High-contrast strokes */}
              <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#d4d1c9] bg-white px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-[#1a2026]">Thicker high-contrast map lines</p>
                  <p className="text-[11px] text-[#525c66]">
                    Increases corridor width and label contrast for bright daylight viewing.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.highContrastStrokes}
                  onChange={(e) =>
                    onChangePreferences({
                      ...preferences,
                      highContrastStrokes: e.target.checked,
                    })
                  }
                  className="h-5 w-5 shrink-0 accent-[#1f4e5f]"
                />
              </label>

              {/* Setup wizard & full offline backup */}
              {(onOpenSetupWizard || onDownloadSetupBackup) && (
                <div className="space-y-2 rounded-xl border border-[#d4d1c9] bg-[#faf9f6] p-3.5">
                  <div>
                    <p className="text-xs font-semibold text-[#1a2026]">Setup wizard &amp; backup</p>
                    <p className="mt-0.5 text-[11px] text-[#525c66]">
                      Re-run the guided setup anytime or download a backup of your display settings,
                      rotation lock, units, bookmarks, notes, routes, and expansion slots.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {onOpenSetupWizard && (
                      <button
                        type="button"
                        onClick={onOpenSetupWizard}
                        className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#1f4e5f]/35 bg-white px-3 text-xs font-semibold text-[#173c4a] hover:bg-[#eef4f6]"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Run first-time wizard
                      </button>
                    )}
                    {onDownloadSetupBackup && (
                      <button
                        type="button"
                        onClick={onDownloadSetupBackup}
                        className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1f4e5f] px-3 text-xs font-semibold text-white hover:bg-[#173c4a]"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Download setup (.json)
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 2. External Software API */}
          {modalTab === 'api' && (
            <section aria-labelledby="agent-api-heading" className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 id="agent-api-heading" className="flex items-center gap-2 text-sm font-semibold text-[#1a2026]">
                    <Code2 className="h-4 w-4 text-[#1f4e5f]" aria-hidden="true" />
                    API for external software
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#525c66]">
                    Live read-only REST endpoints + OpenAPI 3.1 spec. Connect scripts, GIS tools, or
                    external clients directly to this app.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onJumpToPacksApi();
                  }}
                  className="shrink-0 rounded-lg border border-[#c8c5bc] bg-white px-2.5 py-2 text-[11px] font-semibold text-[#1f4e5f] hover:bg-[#f4f3ef]"
                >
                  Open connector
                </button>
              </div>

              <ul className="divide-y divide-[#eceae3] rounded-xl border border-[#d4d1c9] bg-white">
                {apiEndpoints.map((ep) => {
                  const fullUrl = `${origin}${ep.path}`;
                  const isCopied = copiedKey === ep.key;
                  return (
                    <li key={ep.key} className="flex items-center justify-between gap-2 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-[#1f4e5f]">
                            {ep.method}
                          </span>
                          <span className="truncate text-xs font-medium text-[#1a2026]">
                            {ep.label}
                          </span>
                        </div>
                        <p className="truncate font-mono text-[10px] text-[#525c66]">{ep.path}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {ep.method === 'GET' && (
                          <a
                            href={ep.path}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${ep.label}`}
                            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg text-[#525c66] hover:bg-[#f4f3ef] hover:text-[#1a2026]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => copyText(ep.key, fullUrl)}
                          aria-label={`Copy ${ep.label} URL`}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#d4d1c9] px-2 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
                        >
                          {isCopied ? (
                            <Check className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {isCopied ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Copyable integration snippets */}
              <div className="overflow-hidden rounded-xl border border-[#d4d1c9] bg-white">
                <div className="flex items-center justify-between gap-2 border-b border-[#e4e1d9] px-2 py-1.5">
                  <div className="flex items-center gap-1">
                    {(['curl', 'python', 'js', 'agent'] as CodeTab[]).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setCodeTab(tab)}
                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                          codeTab === tab
                            ? 'bg-[#1f4e5f] text-white'
                            : 'text-[#525c66] hover:bg-[#f4f3ef] hover:text-[#1a2026]'
                        }`}
                      >
                        {tab === 'js' ? 'JavaScript' : tab === 'agent' ? 'Schema' : tab}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(`snippet-${codeTab}`, snippets[codeTab])}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#1f4e5f] hover:bg-[#eef4f6]"
                  >
                    {copiedKey === `snippet-${codeTab}` ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {copiedKey === `snippet-${codeTab}` ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="overflow-x-auto bg-[#141a20] p-3 font-mono text-[11px] leading-relaxed text-[#e6edf3]">
                  <code>{snippets[codeTab]}</code>
                </pre>
              </div>
            </section>
          )}

          {/* 3. Tutorials */}
          {modalTab === 'guides' && (
            <section aria-labelledby="tutorials-heading" className="space-y-3">
              <h3 id="tutorials-heading" className="flex items-center gap-2 text-sm font-semibold text-[#1a2026]">
                <BookOpen className="h-4 w-4 text-[#1f4e5f]" aria-hidden="true" />
                Tutorials &amp; how-to guides
              </h3>

              <div className="divide-y divide-[#eceae3] rounded-xl border border-[#d4d1c9] bg-white">
                {TUTORIALS.map((tut) => {
                  const expanded = openTutorial === tut.id;
                  return (
                    <div key={tut.id}>
                      <button
                        type="button"
                        onClick={() => setOpenTutorial(expanded ? '' : tut.id)}
                        aria-expanded={expanded}
                        className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
                      >
                        <span>{tut.title}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[#525c66] transition-transform ${
                            expanded ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {expanded && (
                        <ol className="list-decimal space-y-1.5 pb-3.5 pl-8 pr-4 text-xs leading-relaxed text-[#525c66]">
                          {tut.steps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4. Feedback */}
          {modalTab === 'feedback' && <FeedbackPanel user={user} isOnline={isOnline} />}
        </div>
      </section>
    </div>
  );
}
