import {Archive, Bookmark, Check, CircleDot, Compass, Copy, Crosshair, Download, FileJson, Image as ImageIcon, Lock, MapPin, Minus, MousePointer2, Package, Pencil, Plus, Route, Search, Sparkles, Trash2, Unlock, Upload, Wrench, X} from 'lucide-react';
import maplibregl, {type Map as MapLibreMap, type Marker} from 'maplibre-gl';
import {useEffect, useMemo, useRef, useState} from 'react';
import {
  exportBookmarksJson,
  parseImportedBookmarksJson,
  type BookmarkItem,
} from '../lib/bookmarks';
import {copyTextToClipboard} from '../lib/clipboard';
import {formatCoordDD, formatCoordDMS, formatCoordGeoJson, parseCoordinateInput} from '../lib/coords';
import {getCountyBbox} from '../lib/countyLinks';
import {searchCountiesOffline} from '../lib/countySearch';
import type {ExpansionSlot} from '../lib/expansionSlots';
import {buildNotesGeoJson, buildRoutesGeoJson, type EvClickerState, type FieldNote, type MapInteractionMode, type RouteWaypoint, type SavedRouteOverlay} from '../lib/fieldTools';
import {buildLocalGraticule, CONUS_BOUNDS, extractCountyCentroids, TEXAS_BOUNDS} from '../lib/graticule';
import {isLayerClearedInRegistry, LAYER_BY_ID, LAYER_REGISTRY, NTX_COUNTY_BOUNDS} from '../lib/layerRegistry';
import type {UploadedLayerMeta} from '../lib/mapUploads';
import {DEFAULT_PREFERENCES, getMapPalette, type AppPreferences} from '../lib/preferences';
import {searchTxPlaces} from '../lib/txPlaces';
import {
  buildRadiusOverlayGeoJson,
  countNotesInsideRadius,
  formatRadiusValue,
  KM_PER_MILE,
  RADIUS_PRESETS_MI,
  type RadiusCircleState,
} from '../lib/radiusTool';
import {
  buildOfflineBundleJson,
  buildViewportGeoJsonExport,
  downloadBlob,
  EXPORT_AREA_PRESETS,
  formatSnapshotFilename,
  gzipStringToBlob,
  type ExportAreaPresetId,
  type ViewportBounds,
} from '../lib/staticExport';
import type {
  GeoJSONFeatureCollection,
  InspectedFeature,
  InstalledPackRecord,
} from '../lib/types';
import type {UserLayerUnlock} from '../lib/unlocks';

interface MapCanvasProps {
  layerData: Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}>;
  visibility: Record<string, boolean>;
  unlocks: Record<string, UserLayerUnlock>;
  uploadedMetas?: UploadedLayerMeta[];
  preferences?: AppPreferences;
  selectedFeature: InspectedFeature | null;
  onSelectFeature: (feature: InspectedFeature | null) => void;
  hasInstalledData: boolean;
  mode: MapInteractionMode;
  onSetMode?: (mode: MapInteractionMode) => void;
  onCancelMode: () => void;
  fieldNotes: FieldNote[];
  savedRoutes: SavedRouteOverlay[];
  draftWaypoints: RouteWaypoint[];
  onMapDropNote: (lng: number, lat: number) => void;
  onMapAddRoutePoint: (lng: number, lat: number) => void;
  focusTarget: {lng: number; lat: number; seq: number} | null;
  fitBboxTarget?: {bbox: [number, number, number, number]; seq: number} | null;
  externalCountyAction?:
    | {type: 'recenter'; geoid: string; seq: number}
    | {type: 'radius'; lng: number; lat: number; seq: number}
    | {type: 'open_downloads'; seq: number}
    | {type: 'fit_us'; seq: number}
    | {type: 'fit_tx'; seq: number}
    | {type: 'fit_dfw'; seq: number}
    | {type: 'fly_to'; lng: number; lat: number; zoom: number; seq: number}
    | null;
  evClicker?: EvClickerState;
  expansionSlots?: ExpansionSlot[];
  rotationLocked?: boolean;
  onToggleRotationLocked?: (locked: boolean) => void;
  preferredUnit?: 'mi' | 'km';
  onChangeUnit?: (unit: 'mi' | 'km') => void;
  crosshairEnabled?: boolean;
  onToggleCrosshair?: (enabled: boolean) => void;
  bookmarks?: BookmarkItem[];
  onAddBookmark?: (partial: Omit<BookmarkItem, 'id' | 'createdAt'>) => void;
  onUpdateBookmark?: (id: string, patch: {label?: string; tag?: string}) => void;
  onRemoveBookmark?: (id: string) => void;
  onClearBookmarks?: () => void;
  onImportBookmarks?: (items: BookmarkItem[]) => void;
  onJumpToBookmark?: (bm: BookmarkItem) => void;
  onDownloadSetupBackup?: () => void;
  onImportSetupBackup?: (file: File) => void;
  onOpenSetupWizard?: () => void;
}

const EMPTY_FC: GeoJSONFeatureCollection = {type: 'FeatureCollection', features: []};
const BUILTIN_LAYER_IDS = new Set([
  'county_lines',
  'train_tracks',
  'freight_routes',
  'airports',
  'harbors',
  'shipping_docks',
]);
const MAJOR_TX_COUNTY_GEOIDS = new Set([
  '48085', // Collin
  '48113', // Dallas
  '48439', // Tarrant
  '48121', // Denton
  '48201', // Harris (Houston)
  '48029', // Bexar (San Antonio)
  '48453', // Travis (Austin)
  '48141', // El Paso
  '48215', // Hidalgo (McAllen)
  '48061', // Cameron (Brownsville)
  '48303', // Lubbock
  '48309', // McLennan (Waco)
  '48355', // Nueces (Corpus Christi)
  '48375', // Potter (Amarillo)
  '48423', // Smith (Tyler)
  '48245', // Jefferson (Beaumont)
  '48479', // Webb (Laredo)
  '48041', // Brazos (College Station)
  '48027', // Bell (Killeen/Temple)
  '48329', // Midland
]);

export function MapCanvas({
  layerData,
  visibility,
  unlocks,
  uploadedMetas = [],
  preferences = DEFAULT_PREFERENCES,
  selectedFeature,
  onSelectFeature,
  hasInstalledData,
  mode,
  onSetMode,
  onCancelMode,
  fieldNotes,
  savedRoutes,
  draftWaypoints,
  onMapDropNote,
  onMapAddRoutePoint,
  focusTarget,
  fitBboxTarget,
  externalCountyAction,
  evClicker,
  expansionSlots,
  rotationLocked = true,
  onToggleRotationLocked,
  preferredUnit = 'mi',
  onChangeUnit,
  crosshairEnabled: crosshairEnabledProp,
  onToggleCrosshair,
  bookmarks = [],
  onAddBookmark,
  onUpdateBookmark,
  onRemoveBookmark,
  onClearBookmarks,
  onImportBookmarks,
  onJumpToBookmark,
  onDownloadSetupBackup,
  onImportSetupBackup,
  onOpenSetupWizard,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const onSelectRef = useRef(onSelectFeature);
  const layerDataRef = useRef(layerData);
  const uploadedMetasRef = useRef(uploadedMetas);
  const modeRef = useRef(mode);
  const onDropNoteRef = useRef(onMapDropNote);
  const onAddRoutePtRef = useRef(onMapAddRoutePoint);
  const onCancelModeRef = useRef(onCancelMode);
  const onToggleRotationLockedRef = useRef(onToggleRotationLocked);
  const resetToastTimerRef = useRef<number | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [zoomReadout, setZoomReadout] = useState<number>(5.4);
  const [cursorCoords, setCursorCoords] = useState<{lat: number; lng: number}>({
    lat: 31.1,
    lng: -99.3,
  });
  const [centerCoords, setCenterCoords] = useState<{lat: number; lng: number}>({
    lat: 31.1,
    lng: -99.3,
  });
  const [localCrosshairEnabled, setLocalCrosshairEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pip-pipe:crosshair:v1');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const crosshairEnabled = crosshairEnabledProp ?? localCrosshairEnabled;
  const setCrosshairEnabled = (next: boolean) => {
    setLocalCrosshairEnabled(next);
    onToggleCrosshair?.(next);
  };
  const [centerMenuOpen, setCenterMenuOpen] = useState(false);
  const [quickMenu, setQuickMenu] = useState<{
    x: number;
    y: number;
    lat: number;
    lng: number;
  } | null>(null);
  const [resetToast, setResetToast] = useState<{
    prevCenter: [number, number];
    prevZoom: number;
    prevBearing: number;
  } | null>(null);
  const [bookmarkFilter, setBookmarkFilter] = useState<'all' | 'county' | 'airport' | 'water' | 'radius' | 'point'>('all');
  const [editingBookmarkId, setEditingBookmarkId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [editingTag, setEditingTag] = useState('');
  const [bearingDeg, setBearingDeg] = useState<number>(0);
  const [coordsCopied, setCoordsCopied] = useState<boolean>(false);
  const [viewportRev, setViewportRev] = useState<number>(0);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportPreset, setExportPreset] = useState<ExportAreaPresetId>('current');
  const [pngScale, setPngScale] = useState<1 | 2>(1);
  const [includeFrame, setIncludeFrame] = useState(true);
  const [includeLabels, setIncludeLabels] = useState(true);
  const [busyExport, setBusyExport] = useState(false);

  const [radiusOpen, setRadiusOpen] = useState(false);
  const [radiusPicking, setRadiusPicking] = useState(false);
  const [radiusUnit, setRadiusUnit] = useState<'mi' | 'km'>(preferredUnit);
  const [radiusMiles, setRadiusMiles] = useState<number>(25);
  const [radiusConcentric, setRadiusConcentric] = useState(false);
  const [radiusCenter, setRadiusCenter] = useState<{lng: number; lat: number} | null>(null);
  const scaleCtrlRef = useRef<maplibregl.ScaleControl | null>(null);
  const radiusPickingRef = useRef(false);

  const [finderOpen, setFinderOpen] = useState(false);
  const [finderPicking, setFinderPicking] = useState(false);
  const [toolPickerOpen, setToolPickerOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [bookmarkFeedback, setBookmarkFeedback] = useState<string | null>(null);
  const bookmarkImportRef = useRef<HTMLInputElement | null>(null);
  const setupImportRef = useRef<HTMLInputElement | null>(null);
  const [finderInput, setFinderInput] = useState('');
  const [finderSearchMode, setFinderSearchMode] = useState<'city' | 'zip'>('city');
  const finderInputRef = useRef<HTMLInputElement | null>(null);
  const [finderZoomMode, setFinderZoomMode] = useState<'keep' | 11 | 14>(11);
  const [finderTarget, setFinderTarget] = useState<{lat: number; lng: number; swapped?: boolean; format?: string} | null>(null);
  const [finderError, setFinderError] = useState<string | null>(null);
  const [finderCopiedKey, setFinderCopiedKey] = useState<string | null>(null);
  const finderPickingRef = useRef(false);
  const lastFocusedCountyRef = useRef<string | null>(null);

  radiusPickingRef.current = radiusPicking;
  finderPickingRef.current = finderPicking;

  const radiusState: RadiusCircleState | null = useMemo(() => {
    if (!radiusCenter) return null;
    return {
      centerLng: radiusCenter.lng,
      centerLat: radiusCenter.lat,
      radiusMiles,
      unit: radiusUnit,
      showConcentric: radiusConcentric,
    };
  }, [radiusCenter, radiusMiles, radiusUnit, radiusConcentric]);

  const notesInRadius = useMemo(
    () => countNotesInsideRadius(fieldNotes, radiusState),
    [fieldNotes, radiusState],
  );

  onSelectRef.current = onSelectFeature;
  layerDataRef.current = layerData;
  uploadedMetasRef.current = uploadedMetas;
  modeRef.current = mode;
  onDropNoteRef.current = onMapDropNote;
  onAddRoutePtRef.current = onMapAddRoutePoint;
  onCancelModeRef.current = onCancelMode;
  onToggleRotationLockedRef.current = onToggleRotationLocked;

  const graticule = useMemo(() => buildLocalGraticule(), []);

  // Initialize MapLibre with a 100% offline local style (zero tiles, sprites, glyphs, or CDN calls)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let map: MapLibreMap;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: {
          version: 8,
          sources: {
            'local-graticule': {
              type: 'geojson',
              data: graticule as unknown as GeoJSON.GeoJSON,
            },
            county_lines: {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
            train_tracks: {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
            freight_routes: {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
            airports: {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
            harbors: {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
            shipping_docks: {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
            'route-lines': {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
            'route-points': {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
            'field-notes': {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
            'radius-polygons': {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
            'radius-center': {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
            'finder-target': {
              type: 'geojson',
              data: EMPTY_FC as unknown as GeoJSON.GeoJSON,
            },
          },
          layers: [
            {
              id: 'drafting-canvas',
              type: 'background',
              paint: {
                'background-color': '#f4f3ef',
              },
            },
            {
              id: 'local-graticule-lines',
              type: 'line',
              source: 'local-graticule',
              paint: {
                'line-color': '#dcd9cf',
                'line-width': 1,
                'line-opacity': 0.9,
              },
            },
            {
              id: 'county_lines-fill',
              type: 'fill',
              source: 'county_lines',
              paint: {
                'fill-color': '#e7ecef',
                'fill-opacity': 0.85,
              },
            },
            {
              id: 'county_lines-selected-fill',
              type: 'fill',
              source: 'county_lines',
              filter: ['==', ['get', 'GEOID'], '__none__'],
              paint: {
                'fill-color': '#1f4e5f',
                'fill-opacity': 0.24,
              },
            },
            {
              id: 'county_lines-casing',
              type: 'line',
              source: 'county_lines',
              layout: {
                'line-join': 'round',
                'line-cap': 'round',
              },
              paint: {
                'line-color': '#ffffff',
                'line-width': ['interpolate', ['linear'], ['zoom'], 7, 3.2, 12, 5],
                'line-opacity': 0.7,
              },
            },
            {
              id: 'county_lines-stroke',
              type: 'line',
              source: 'county_lines',
              layout: {
                'line-join': 'round',
                'line-cap': 'round',
              },
              paint: {
                'line-color': '#1f4e5f',
                'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.8, 12, 2.8],
              },
            },
            {
              id: 'county_lines-selected-stroke',
              type: 'line',
              source: 'county_lines',
              filter: ['==', ['get', 'GEOID'], '__none__'],
              layout: {
                'line-join': 'round',
                'line-cap': 'round',
              },
              paint: {
                'line-color': '#b54224',
                'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.8, 9, 4.2, 12, 5.2],
                'line-opacity': 0.96,
              },
            },
            {
              id: 'harbors-fill',
              type: 'fill',
              source: 'harbors',
              paint: {
                'fill-color': '#2b6cb0',
                'fill-opacity': 0.2,
              },
            },
            {
              id: 'harbors-selected-fill',
              type: 'fill',
              source: 'harbors',
              filter: ['==', ['to-string', ['get', 'OID']], '__none__'],
              paint: {
                'fill-color': '#1e4fa3',
                'fill-opacity': 0.34,
              },
            },
            {
              id: 'harbors-stroke',
              type: 'line',
              source: 'harbors',
              layout: {
                'line-join': 'round',
                'line-cap': 'round',
              },
              paint: {
                'line-color': '#1e4fa3',
                'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.0, 9, 2.0, 13, 2.8],
                'line-opacity': 0.88,
              },
            },
            {
              id: 'freight_routes-line',
              type: 'line',
              source: 'freight_routes',
              layout: {
                'line-join': 'round',
                'line-cap': 'round',
              },
              paint: {
                'line-color': '#8f6218',
                'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.8, 11, 3.0, 14, 4.2],
                'line-opacity': 0.85,
              },
            },
            {
              id: 'freight_routes-selected',
              type: 'line',
              source: 'freight_routes',
              filter: ['==', ['to-string', ['get', 'OBJECTID']], '__none__'],
              layout: {
                'line-join': 'round',
                'line-cap': 'round',
              },
              paint: {
                'line-color': '#18222b',
                'line-width': ['interpolate', ['linear'], ['zoom'], 7, 4.5, 13, 6.5],
                'line-opacity': 0.88,
              },
            },
            {
              id: 'train_tracks-line',
              type: 'line',
              source: 'train_tracks',
              layout: {
                'line-join': 'round',
                'line-cap': 'round',
              },
              paint: {
                'line-color': '#b54224',
                'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.15, 11, 1.9, 14, 2.8],
                'line-opacity': 0.92,
              },
            },
            {
              id: 'train_tracks-ties',
              type: 'line',
              source: 'train_tracks',
              minzoom: 10.5,
              layout: {
                'line-cap': 'butt',
              },
              paint: {
                'line-color': '#6f2916',
                'line-width': ['interpolate', ['linear'], ['zoom'], 10.5, 2.8, 14, 5],
                'line-dasharray': [0.22, 1.8],
                'line-opacity': 0.55,
              },
            },
            {
              id: 'train_tracks-selected',
              type: 'line',
              source: 'train_tracks',
              filter: ['==', ['to-string', ['get', 'OID']], '__none__'],
              layout: {
                'line-join': 'round',
                'line-cap': 'round',
              },
              paint: {
                'line-color': '#18222b',
                'line-width': ['interpolate', ['linear'], ['zoom'], 7, 4, 13, 6],
                'line-opacity': 0.85,
              },
            },
            {
              id: 'airports-hangar-ring',
              type: 'circle',
              source: 'airports',
              minzoom: 6.5,
              filter: ['==', ['get', 'HANGAR'], 'Yes'],
              paint: {
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 6.5, 5.5, 11, 9.5, 14, 12.5],
                'circle-color': 'transparent',
                'circle-stroke-color': '#0b7a75',
                'circle-stroke-width': 1.6,
                'circle-stroke-opacity': 0.85,
              },
            },
            {
              id: 'airports-circle',
              type: 'circle',
              source: 'airports',
              paint: {
                'circle-radius': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  3,
                  ['case', ['==', ['get', 'USE'], 'Public'], 2.2, 1.1],
                  6,
                  ['case', ['==', ['get', 'USE'], 'Public'], 3.8, 2.2],
                  10,
                  ['case', ['==', ['get', 'USE'], 'Public'], 6, 4.2],
                  14,
                  ['case', ['==', ['get', 'USE'], 'Public'], 8, 6],
                ],
                'circle-color': [
                  'case',
                  ['==', ['get', 'USE'], 'Public'],
                  '#0b7a75',
                  '#9c5221',
                ],
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 4, 0.4, 9, 1.5],
                'circle-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  3,
                  ['case', ['==', ['get', 'USE'], 'Public'], 0.85, 0.45],
                  7,
                  0.94,
                ],
              },
            },
            {
              id: 'airports-selected',
              type: 'circle',
              source: 'airports',
              filter: ['==', ['to-string', ['get', 'OID']], '__none__'],
              paint: {
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 8, 12, 14],
                'circle-color': 'transparent',
                'circle-stroke-color': '#18222b',
                'circle-stroke-width': 2.6,
              },
            },
            {
              id: 'shipping_docks-circle',
              type: 'circle',
              source: 'shipping_docks',
              paint: {
                'circle-radius': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  3,
                  ['case', ['==', ['get', 'TYPE'], 'Dock'], 1.5, 1.1],
                  6,
                  ['case', ['==', ['get', 'TYPE'], 'Dock'], 3.1, 2.4],
                  10,
                  ['case', ['==', ['get', 'TYPE'], 'Dock'], 5.2, 4.4],
                  14,
                  ['case', ['==', ['get', 'TYPE'], 'Dock'], 7.2, 6.2],
                ],
                'circle-color': [
                  'case',
                  ['==', ['get', 'TYPE'], 'Dock'],
                  '#1d4ed8',
                  '#0e7490',
                ],
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 4, 0.35, 9, 1.3],
                'circle-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  3,
                  0.65,
                  7,
                  0.92,
                ],
              },
            },
            {
              id: 'shipping_docks-selected',
              type: 'circle',
              source: 'shipping_docks',
              filter: ['==', ['to-string', ['get', 'OID']], '__none__'],
              paint: {
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 8, 12, 13],
                'circle-color': 'transparent',
                'circle-stroke-color': '#18222b',
                'circle-stroke-width': 2.6,
              },
            },
            {
              id: 'route-lines-saved',
              type: 'line',
              source: 'route-lines',
              layout: {
                'line-join': 'round',
                'line-cap': 'round',
              },
              paint: {
                'line-color': ['case', ['get', 'isDraft'], '#b54224', '#1f4e5f'],
                'line-width': ['interpolate', ['linear'], ['zoom'], 7, 2.5, 13, 4],
                'line-dasharray': [2.2, 1.4],
                'line-opacity': 0.95,
              },
            },
            {
              id: 'route-points-circle',
              type: 'circle',
              source: 'route-points',
              paint: {
                'circle-radius': ['case', ['get', 'isEndpoint'], 6, 4.2],
                'circle-color': ['case', ['get', 'isDraft'], '#b54224', '#1f4e5f'],
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 2,
              },
            },
            {
              id: 'radius-fill',
              type: 'fill',
              source: 'radius-polygons',
              paint: {
                'fill-color': '#1f4e5f',
                'fill-opacity': ['case', ['get', 'isPrimary'], 0.11, 0.04],
              },
            },
            {
              id: 'radius-stroke',
              type: 'line',
              source: 'radius-polygons',
              paint: {
                'line-color': '#1f4e5f',
                'line-width': ['case', ['get', 'isPrimary'], 2.4, 1.3],
                'line-dasharray': [3, 2],
                'line-opacity': 0.9,
              },
            },
            {
              id: 'radius-center-dot',
              type: 'circle',
              source: 'radius-center',
              paint: {
                'circle-radius': 6,
                'circle-color': '#1f4e5f',
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 2.2,
              },
            },
            {
              id: 'finder-target-ring',
              type: 'circle',
              source: 'finder-target',
              paint: {
                'circle-radius': 14,
                'circle-color': 'rgba(181, 66, 36, 0.14)',
                'circle-stroke-color': '#b54224',
                'circle-stroke-width': 2.2,
              },
            },
            {
              id: 'finder-target-dot',
              type: 'circle',
              source: 'finder-target',
              paint: {
                'circle-radius': 5,
                'circle-color': '#b54224',
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 2,
              },
            },
            {
              id: 'field-notes-circle',
              type: 'circle',
              source: 'field-notes',
              paint: {
                'circle-radius': 7,
                'circle-color': ['coalesce', ['get', 'color'], '#1f4e5f'],
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 2.2,
              },
            },
          ],
        },
        bounds: TEXAS_BOUNDS,
        fitBoundsOptions: {padding: {top: 56, right: 32, bottom: 72, left: 32}},
        minZoom: 2.5,
        maxZoom: 16,
        attributionControl: false,
        clickTolerance: 8,
        dragRotate: !rotationLocked,
        pitchWithRotate: false,
        preserveDrawingBuffer: true,
      });

      map.addControl(
        new maplibregl.AttributionControl({
          compact: false,
          customAttribution: 'U.S. Census TIGER/Line · USDOT/BTS/FRA Rail · FHWA NHFN · FAA Airports · USACE Ports & Docks',
        }),
        'bottom-right',
      );

      const scaleCtrl = new maplibregl.ScaleControl({
        maxWidth: 110,
        unit: 'imperial',
      });
      scaleCtrlRef.current = scaleCtrl;
      map.addControl(scaleCtrl, 'bottom-left');

      map.on('load', () => {
        setMapReady(true);
        setZoomReadout(Number(map.getZoom().toFixed(1)));
        const c = map.getCenter();
        setCursorCoords({lat: c.lat, lng: c.lng});
        setBearingDeg(map.getBearing());
      });

      map.on('zoom', () => {
        setZoomReadout(Number(map.getZoom().toFixed(1)));
      });

      map.on('rotate', () => {
        setBearingDeg(map.getBearing());
      });

      map.on('mousemove', (e) => {
        setCursorCoords({lat: e.lngLat.lat, lng: e.lngLat.lng});
      });

      map.on('move', () => {
        const c = map.getCenter();
        setCenterCoords({lat: c.lat, lng: c.lng});
      });

      map.on('moveend', () => {
        setViewportRev((n) => n + 1);
        const c = map.getCenter();
        setCenterCoords({lat: c.lat, lng: c.lng});
        setCursorCoords({lat: c.lat, lng: c.lng});
        setBearingDeg(map.getBearing());
      });

      // Interactive pointer feedback on inspectable layers
      const inspectableLayers = [
        'field-notes-circle',
        'route-lines-saved',
        'shipping_docks-circle',
        'airports-circle',
        'train_tracks-line',
        'freight_routes-line',
        'harbors-fill',
        'county_lines-fill',
      ];
      for (const id of inspectableLayers) {
        map.on('mouseenter', id, () => {
          if (modeRef.current === 'inspect') {
            map.getCanvas().style.cursor = 'pointer';
          }
        });
        map.on('mouseleave', id, () => {
          if (modeRef.current === 'inspect') {
            map.getCanvas().style.cursor = '';
          }
        });
      }

      map.on('click', (e) => {
        if (finderPickingRef.current) {
          const picked = {lat: e.lngLat.lat, lng: e.lngLat.lng, format: 'Map pick'};
          setFinderTarget(picked);
          setFinderInput(formatCoordDD(picked.lat, picked.lng, 5));
          setFinderError(null);
          setFinderPicking(false);
          setFinderOpen(true);
          return;
        }
        if (radiusPickingRef.current) {
          setRadiusCenter({lng: e.lngLat.lng, lat: e.lngLat.lat});
          setRadiusPicking(false);
          return;
        }
        if (modeRef.current === 'add_note') {
          onDropNoteRef.current(e.lngLat.lng, e.lngLat.lat);
          return;
        }
        if (modeRef.current === 'draw_route') {
          onAddRoutePtRef.current(e.lngLat.lng, e.lngLat.lat);
          return;
        }

        // Query with a generous touch bbox so pins/lines are effortless to tap on mobile
        const pad = 10;
        const bbox: [[number, number], [number, number]] = [
          [e.point.x - pad, e.point.y - pad],
          [e.point.x + pad, e.point.y + pad],
        ];

        const noteHits = map.queryRenderedFeatures(bbox, {layers: ['field-notes-circle']});
        if (noteHits.length > 0) {
          const f = noteHits[0];
          onSelectRef.current({
            layerId: 'field_notes',
            layerLabel: 'Pinned note',
            attribution: 'Saved locally on this device',
            packName: 'Local notes',
            geometryType: 'Point',
            properties: (f.properties ?? {}) as Record<string, unknown>,
            lngLat: [e.lngLat.lng, e.lngLat.lat],
          });
          return;
        }

        const routeHits = map.queryRenderedFeatures(bbox, {layers: ['route-lines-saved']});
        if (routeHits.length > 0) {
          const f = routeHits[0];
          onSelectRef.current({
            layerId: 'route_overlay',
            layerLabel: 'Manual route overlay',
            attribution: 'Saved locally on this device (straight-line distance)',
            packName: 'Local routes',
            geometryType: 'LineString',
            properties: (f.properties ?? {}) as Record<string, unknown>,
            lngLat: [e.lngLat.lng, e.lngLat.lat],
          });
          return;
        }

        const dockHits = map.queryRenderedFeatures(bbox, {layers: ['shipping_docks-circle']});
        if (dockHits.length > 0 && isLayerClearedInRegistry('shipping_docks')) {
          const f = dockHits[0];
          const entry = layerDataRef.current.shipping_docks;
          onSelectRef.current({
            layerId: 'shipping_docks',
            layerLabel: LAYER_BY_ID.get('shipping_docks')?.label ?? 'Shipping docks & terminals (USACE)',
            attribution:
              entry?.pack.attribution ?? 'U.S. Army Corps of Engineers (USACE) Navigation Data Center — Docks (17 U.S.C. § 105)',
            packName: entry?.pack.name ?? 'us-docks',
            geometryType: 'Point',
            properties: (f.properties ?? {}) as Record<string, unknown>,
            lngLat: [e.lngLat.lng, e.lngLat.lat],
          });
          return;
        }

        const airportHits = map.queryRenderedFeatures(bbox, {layers: ['airports-circle']});
        if (airportHits.length > 0 && isLayerClearedInRegistry('airports')) {
          const f = airportHits[0];
          const entry = layerDataRef.current.airports;
          onSelectRef.current({
            layerId: 'airports',
            layerLabel: LAYER_BY_ID.get('airports')?.label ?? 'Airports & private airfields (FAA/BTS)',
            attribution:
              entry?.pack.attribution ?? 'FAA / USDOT / BTS NTAD — Aviation Facilities (17 U.S.C. § 101)',
            packName: entry?.pack.name ?? 'us-airports',
            geometryType: 'Point',
            properties: (f.properties ?? {}) as Record<string, unknown>,
            lngLat: [e.lngLat.lng, e.lngLat.lat],
          });
          return;
        }

        const railHits = map.queryRenderedFeatures(bbox, {layers: ['train_tracks-line']});
        if (railHits.length > 0 && isLayerClearedInRegistry('train_tracks')) {
          const f = railHits[0];
          const entry = layerDataRef.current.train_tracks;
          onSelectRef.current({
            layerId: 'train_tracks',
            layerLabel: LAYER_BY_ID.get('train_tracks')?.label ?? 'Train tracks',
            attribution:
              entry?.pack.attribution ?? 'USDOT / BTS / FRA NTAD - North American Rail Network Lines',
            packName: entry?.pack.name ?? 'us-rails',
            geometryType: f.geometry?.type ?? 'LineString',
            properties: (f.properties ?? {}) as Record<string, unknown>,
            lngLat: [e.lngLat.lng, e.lngLat.lat],
          });
          return;
        }

        const freightHits = map.queryRenderedFeatures(bbox, {layers: ['freight_routes-line']});
        if (freightHits.length > 0 && isLayerClearedInRegistry('freight_routes')) {
          const f = freightHits[0];
          const entry = layerDataRef.current.freight_routes;
          onSelectRef.current({
            layerId: 'freight_routes',
            layerLabel: LAYER_BY_ID.get('freight_routes')?.label ?? 'Freight routes (FHWA NHFN)',
            attribution: entry?.pack.attribution ?? 'FHWA / USDOT / BTS NTAD — NHFN 2023.02.08',
            packName: entry?.pack.name ?? 'ntx-freight',
            geometryType: f.geometry?.type ?? 'LineString',
            properties: (f.properties ?? {}) as Record<string, unknown>,
            lngLat: [e.lngLat.lng, e.lngLat.lat],
          });
          return;
        }

        // Inspect any dynamically mounted API/unlocked layer
        const dynamicLayerIds = LAYER_REGISTRY.filter((l) => !BUILTIN_LAYER_IDS.has(l.id))
          .map((l) => `dyn-${l.id}`)
          .filter((id) => Boolean(map.getLayer(id)));
        if (dynamicLayerIds.length > 0) {
          const dynHits = map.queryRenderedFeatures(bbox, {layers: dynamicLayerIds});
          if (dynHits.length > 0) {
            const f = dynHits[0];
            const layerId = f.layer.id.replace(/^dyn-/, '');
            const entry = layerDataRef.current[layerId];
            onSelectRef.current({
              layerId,
              layerLabel: LAYER_BY_ID.get(layerId)?.label ?? layerId,
              attribution: entry?.pack.attribution ?? 'Live API connector',
              packName: entry?.pack.name ?? 'API Connector',
              geometryType: f.geometry?.type ?? 'Feature',
              properties: (f.properties ?? {}) as Record<string, unknown>,
              lngLat: [e.lngLat.lng, e.lngLat.lat],
            });
            return;
          }
        }

        // Inspect any custom uploaded Texas/regional map layer
        const customUploadLayerIds = uploadedMetasRef.current
          .filter((m) => m.isCustom)
          .map((m) => `upload-${m.layerId}`)
          .filter((id) => Boolean(map.getLayer(id)));
        if (customUploadLayerIds.length > 0) {
          const uploadHits = map.queryRenderedFeatures(bbox, {layers: customUploadLayerIds});
          if (uploadHits.length > 0) {
            const f = uploadHits[0];
            const layerId = f.layer.id.replace(/^upload-/, '');
            const meta = uploadedMetasRef.current.find((m) => m.layerId === layerId);
            const entry = layerDataRef.current[layerId];
            onSelectRef.current({
              layerId,
              layerLabel: meta?.label ?? layerId,
              attribution: entry?.pack.attribution ?? 'Uploaded locally',
              packName: meta?.fileName ?? 'Local upload',
              geometryType: f.geometry?.type ?? 'Feature',
              properties: (f.properties ?? {}) as Record<string, unknown>,
              lngLat: [e.lngLat.lng, e.lngLat.lat],
            });
            return;
          }
        }

        const harborHits = map.queryRenderedFeatures(e.point, {layers: ['harbors-fill']});
        if (harborHits.length > 0 && isLayerClearedInRegistry('harbors')) {
          const f = harborHits[0];
          const entry = layerDataRef.current.harbors;
          onSelectRef.current({
            layerId: 'harbors',
            layerLabel: LAYER_BY_ID.get('harbors')?.label ?? 'Principal ports & harbors (USACE)',
            attribution:
              entry?.pack.attribution ?? 'U.S. Army Corps of Engineers (USACE) Navigation Data Center — Principal Ports (17 U.S.C. § 105)',
            packName: entry?.pack.name ?? 'us-harbors',
            geometryType: f.geometry?.type ?? 'Polygon',
            properties: (f.properties ?? {}) as Record<string, unknown>,
            lngLat: [e.lngLat.lng, e.lngLat.lat],
          });
          return;
        }

        const countyHits = map.queryRenderedFeatures(e.point, {layers: ['county_lines-fill']});
        if (countyHits.length > 0 && isLayerClearedInRegistry('county_lines')) {
          const f = countyHits[0];
          const entry = layerDataRef.current.county_lines;
          onSelectRef.current({
            layerId: 'county_lines',
            layerLabel: LAYER_BY_ID.get('county_lines')?.label ?? 'County lines',
            attribution:
              entry?.pack.attribution ?? 'U.S. Census Bureau, TIGER/Line (via TIGERweb)',
            packName: entry?.pack.name ?? 'core-ntx',
            geometryType: f.geometry?.type ?? 'Polygon',
            properties: (f.properties ?? {}) as Record<string, unknown>,
            lngLat: [e.lngLat.lng, e.lngLat.lat],
          });
          return;
        }

        onSelectRef.current(null);
      });

      map.on('error', (ev) => {
        const msg = ev.error?.message;
        if (msg && !mapReady) {
          setMapError(msg);
        }
      });

      mapRef.current = map;
    } catch (err) {
      setMapError(
        err instanceof Error
          ? err.message
          : 'WebGL map renderer could not initialize on this device.',
      );
      return;
    }

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graticule]);

  // Sync verified GeoJSON sources & visibility (re-checking registry hard clearance gate)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const countyCleared = isLayerClearedInRegistry('county_lines');
    const railCleared = isLayerClearedInRegistry('train_tracks');
    const freightCleared = isLayerClearedInRegistry('freight_routes');
    const airportsCleared = isLayerClearedInRegistry('airports');
    const harborsCleared = isLayerClearedInRegistry('harbors');
    const docksCleared = isLayerClearedInRegistry('shipping_docks');

    const countySrc = map.getSource('county_lines') as maplibregl.GeoJSONSource | undefined;
    const railSrc = map.getSource('train_tracks') as maplibregl.GeoJSONSource | undefined;
    const freightSrc = map.getSource('freight_routes') as maplibregl.GeoJSONSource | undefined;
    const airportsSrc = map.getSource('airports') as maplibregl.GeoJSONSource | undefined;
    const harborsSrc = map.getSource('harbors') as maplibregl.GeoJSONSource | undefined;
    const docksSrc = map.getSource('shipping_docks') as maplibregl.GeoJSONSource | undefined;

    if (countySrc) {
      countySrc.setData(
        (countyCleared && layerData.county_lines?.fc
          ? layerData.county_lines.fc
          : EMPTY_FC) as unknown as GeoJSON.GeoJSON,
      );
    }
    if (railSrc) {
      railSrc.setData(
        (railCleared && layerData.train_tracks?.fc
          ? layerData.train_tracks.fc
          : EMPTY_FC) as unknown as GeoJSON.GeoJSON,
      );
    }
    if (freightSrc) {
      freightSrc.setData(
        (freightCleared && layerData.freight_routes?.fc
          ? layerData.freight_routes.fc
          : EMPTY_FC) as unknown as GeoJSON.GeoJSON,
      );
    }
    if (airportsSrc) {
      airportsSrc.setData(
        (airportsCleared && layerData.airports?.fc
          ? layerData.airports.fc
          : EMPTY_FC) as unknown as GeoJSON.GeoJSON,
      );
    }
    if (harborsSrc) {
      harborsSrc.setData(
        (harborsCleared && layerData.harbors?.fc
          ? layerData.harbors.fc
          : EMPTY_FC) as unknown as GeoJSON.GeoJSON,
      );
    }
    if (docksSrc) {
      docksSrc.setData(
        (docksCleared && layerData.shipping_docks?.fc
          ? layerData.shipping_docks.fc
          : EMPTY_FC) as unknown as GeoJSON.GeoJSON,
      );
    }

    const showCounties = Boolean(countyCleared && visibility.county_lines && layerData.county_lines);
    const showRails = Boolean(railCleared && visibility.train_tracks && layerData.train_tracks);
    const showFreight = Boolean(
      freightCleared && visibility.freight_routes && layerData.freight_routes,
    );
    const showAirports = Boolean(airportsCleared && visibility.airports && layerData.airports);
    const showHarbors = Boolean(harborsCleared && visibility.harbors && layerData.harbors);
    const showDocks = Boolean(docksCleared && visibility.shipping_docks && layerData.shipping_docks);

    const countyLayerIds = [
      'county_lines-fill',
      'county_lines-selected-fill',
      'county_lines-casing',
      'county_lines-stroke',
      'county_lines-selected-stroke',
    ];
    for (const id of countyLayerIds) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', showCounties ? 'visible' : 'none');
      }
    }

    const railLayerIds = ['train_tracks-line', 'train_tracks-ties', 'train_tracks-selected'];
    for (const id of railLayerIds) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', showRails ? 'visible' : 'none');
      }
    }

    const freightLayerIds = ['freight_routes-line', 'freight_routes-selected'];
    for (const id of freightLayerIds) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', showFreight ? 'visible' : 'none');
      }
    }

    const airportLayerIds = ['airports-hangar-ring', 'airports-circle', 'airports-selected'];
    for (const id of airportLayerIds) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', showAirports ? 'visible' : 'none');
      }
    }

    const harborLayerIds = ['harbors-fill', 'harbors-selected-fill', 'harbors-stroke'];
    for (const id of harborLayerIds) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', showHarbors ? 'visible' : 'none');
      }
    }

    const dockLayerIds = ['shipping_docks-circle', 'shipping_docks-selected'];
    for (const id of dockLayerIds) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', showDocks ? 'visible' : 'none');
      }
    }

    // Dynamically sync any additional registry-cleared layers (hard gate: never draw uncleared layers)
    for (const def of LAYER_REGISTRY) {
      if (BUILTIN_LAYER_IDS.has(def.id)) continue;
      const srcId = `dyn-src-${def.id}`;
      const lyrId = `dyn-${def.id}`;
      const allowed = isLayerClearedInRegistry(def.id);
      const entry = layerData[def.id];
      const shouldShow = Boolean(allowed && entry && visibility[def.id]);

      const existingSrc = map.getSource(srcId) as maplibregl.GeoJSONSource | undefined;
      if (entry && allowed) {
        if (!existingSrc) {
          map.addSource(srcId, {
            type: 'geojson',
            data: entry.fc as unknown as GeoJSON.GeoJSON,
          });
        } else {
          existingSrc.setData(entry.fc as unknown as GeoJSON.GeoJSON);
        }

        if (!map.getLayer(lyrId)) {
          const beforeId = map.getLayer('field-notes-circle') ? 'field-notes-circle' : undefined;
          if (def.geometry === 'polygon') {
            map.addLayer(
              {
                id: lyrId,
                type: 'fill',
                source: srcId,
                paint: {
                  'fill-color': def.color,
                  'fill-opacity': 0.25,
                  'fill-outline-color': def.color,
                },
              },
              beforeId,
            );
          } else if (def.geometry === 'point') {
            map.addLayer(
              {
                id: lyrId,
                type: 'circle',
                source: srcId,
                paint: {
                  'circle-radius': 5,
                  'circle-color': def.color,
                  'circle-stroke-color': '#ffffff',
                  'circle-stroke-width': 1.5,
                },
              },
              beforeId,
            );
          } else {
            map.addLayer(
              {
                id: lyrId,
                type: 'line',
                source: srcId,
                paint: {
                  'line-color': def.color,
                  'line-width': 2.1,
                  'line-opacity': 0.85,
                },
              },
              beforeId,
            );
          }
        }
        map.setLayoutProperty(lyrId, 'visibility', shouldShow ? 'visible' : 'none');
      } else if (map.getLayer(lyrId)) {
        map.setLayoutProperty(lyrId, 'visibility', 'none');
      }
    }

    // Dynamically sync custom uploaded Texas/regional map layers
    const activeUploadIds = new Set<string>();
    for (const meta of uploadedMetas) {
      if (!meta.isCustom) continue;
      activeUploadIds.add(meta.layerId);
      const srcId = `upload-src-${meta.layerId}`;
      const lyrId = `upload-${meta.layerId}`;
      const entry = layerData[meta.layerId];
      if (!entry) continue;

      const existingSrc = map.getSource(srcId) as maplibregl.GeoJSONSource | undefined;
      if (!existingSrc) {
        map.addSource(srcId, {
          type: 'geojson',
          data: entry.fc as unknown as GeoJSON.GeoJSON,
        });
      } else {
        existingSrc.setData(entry.fc as unknown as GeoJSON.GeoJSON);
      }

      if (!map.getLayer(lyrId)) {
        const beforeId = map.getLayer('field-notes-circle') ? 'field-notes-circle' : undefined;
        if (meta.geometry === 'polygon') {
          map.addLayer(
            {
              id: lyrId,
              type: 'fill',
              source: srcId,
              paint: {
                'fill-color': meta.color,
                'fill-opacity': 0.28,
                'fill-outline-color': meta.color,
              },
            },
            beforeId,
          );
        } else if (meta.geometry === 'point') {
          map.addLayer(
            {
              id: lyrId,
              type: 'circle',
              source: srcId,
              paint: {
                'circle-radius': 5.5,
                'circle-color': meta.color,
                'circle-stroke-color': '#ffffff',
                'circle-stroke-width': 1.5,
              },
            },
            beforeId,
          );
        } else {
          map.addLayer(
            {
              id: lyrId,
              type: 'line',
              source: srcId,
              paint: {
                'line-color': meta.color,
                'line-width': 2.4,
                'line-opacity': 0.9,
              },
            },
            beforeId,
          );
        }
      }
      map.setLayoutProperty(lyrId, 'visibility', meta.visible ? 'visible' : 'none');
    }

    // Remove deleted custom upload layers cleanly from MapLibre style
    const styleLayers = map.getStyle().layers ?? [];
    for (const l of styleLayers) {
      if (l.id.startsWith('upload-')) {
        const id = l.id.slice('upload-'.length);
        if (!activeUploadIds.has(id)) {
          map.removeLayer(l.id);
          if (map.getSource(`upload-src-${id}`)) {
            map.removeSource(`upload-src-${id}`);
          }
        }
      }
    }

    // Update local DOM county name labels (zero external glyph PBF CDN!)
    // For 254 Texas counties: show major metro anchors when zoomed out,
    // and viewport-visible counties when zoomed in to keep labels crisp and fast.
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    if (showCounties) {
      const zoom = map.getZoom();
      const mapBounds = map.getBounds();
      const centroids = extractCountyCentroids(layerData.county_lines?.fc);
      const isStatewide = centroids.length > 10;
      const isNationwide = centroids.length > 500;
      const visibleCentroids = isStatewide
        ? isNationwide && zoom < 4.6
          ? []
          : zoom < 6.5
            ? centroids.filter((c) => MAJOR_TX_COUNTY_GEOIDS.has(c.geoid))
            : centroids.filter((c) => mapBounds.contains([c.lng, c.lat]))
        : centroids;
      const maxLabels = zoom < 8 ? 32 : 80;
      for (const c of visibleCentroids.slice(0, maxLabels)) {
        const el = document.createElement('div');
        el.className =
          preferences.theme === 'dark'
            ? 'pointer-events-none select-none text-[10px] font-semibold tracking-[0.05em] uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]'
            : 'pointer-events-none select-none text-[10px] font-semibold tracking-[0.05em] uppercase drop-shadow-[0_1px_0_rgba(255,255,255,0.95)]';
        el.style.color = getMapPalette(preferences).countyLabel;
        el.textContent = c.name;
        el.setAttribute('aria-hidden', 'true');
        const marker = new maplibregl.Marker({element: el, anchor: 'center'})
          .setLngLat([c.lng, c.lat])
          .addTo(map);
        markersRef.current.push(marker);
      }
    }
  }, [layerData, visibility, unlocks, uploadedMetas, preferences, mapReady, viewportRev]);

  // Apply live theme, colorblind-safe palette, and high-contrast stroke widths
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const p = getMapPalette(preferences);
    const scale = preferences.highContrastStrokes ? 1.55 : 1;

    if (map.getLayer('drafting-canvas')) {
      map.setPaintProperty('drafting-canvas', 'background-color', p.canvasBg);
    }
    if (map.getLayer('local-graticule-lines')) {
      map.setPaintProperty('local-graticule-lines', 'line-color', p.graticule);
    }
    if (map.getLayer('county_lines-fill')) {
      map.setPaintProperty('county_lines-fill', 'fill-color', p.countyFill);
    }
    if (map.getLayer('county_lines-selected-fill')) {
      map.setPaintProperty('county_lines-selected-fill', 'fill-color', p.selectedHighlight);
    }
    if (map.getLayer('county_lines-selected-stroke')) {
      map.setPaintProperty('county_lines-selected-stroke', 'line-color', p.routeDraft);
    }
    if (map.getLayer('county_lines-casing')) {
      map.setPaintProperty('county_lines-casing', 'line-color', p.countyCasing);
    }
    if (map.getLayer('county_lines-stroke')) {
      map.setPaintProperty('county_lines-stroke', 'line-color', p.countyStroke);
      map.setPaintProperty('county_lines-stroke', 'line-width', [
        'interpolate',
        ['linear'],
        ['zoom'],
        7,
        1.8 * scale,
        12,
        2.8 * scale,
      ]);
    }
    if (map.getLayer('freight_routes-line')) {
      map.setPaintProperty('freight_routes-line', 'line-color', p.freightLine);
      map.setPaintProperty('freight_routes-line', 'line-width', [
        'interpolate',
        ['linear'],
        ['zoom'],
        7,
        1.8 * scale,
        11,
        3.0 * scale,
        14,
        4.2 * scale,
      ]);
      // Add subtle dash in colorblind modes so freight is distinguishable by pattern + hue
      map.setPaintProperty(
        'freight_routes-line',
        'line-dasharray',
        preferences.colorblindMode === 'standard' ? [1, 0] : [3.2, 1.4],
      );
    }
    if (map.getLayer('freight_routes-selected')) {
      map.setPaintProperty('freight_routes-selected', 'line-color', p.selectedHighlight);
    }
    if (map.getLayer('train_tracks-line')) {
      map.setPaintProperty('train_tracks-line', 'line-color', p.railLine);
      map.setPaintProperty('train_tracks-line', 'line-width', [
        'interpolate',
        ['linear'],
        ['zoom'],
        7,
        1.15 * scale,
        11,
        1.9 * scale,
        14,
        2.8 * scale,
      ]);
    }
    if (map.getLayer('train_tracks-ties')) {
      map.setPaintProperty('train_tracks-ties', 'line-color', p.railTies);
    }
    if (map.getLayer('train_tracks-selected')) {
      map.setPaintProperty('train_tracks-selected', 'line-color', p.selectedHighlight);
    }
    if (map.getLayer('route-lines-saved')) {
      map.setPaintProperty('route-lines-saved', 'line-color', [
        'case',
        ['get', 'isDraft'],
        p.routeDraft,
        p.routeSaved,
      ]);
    }
    if (map.getLayer('route-points-circle')) {
      map.setPaintProperty('route-points-circle', 'circle-color', [
        'case',
        ['get', 'isDraft'],
        p.routeDraft,
        p.routeSaved,
      ]);
    }
    if (map.getLayer('field-notes-circle')) {
      map.setPaintProperty('field-notes-circle', 'circle-color', [
        'coalesce',
        ['get', 'color'],
        p.notePin,
      ]);
    }
    if (map.getLayer('airports-selected')) {
      map.setPaintProperty('airports-selected', 'circle-stroke-color', p.selectedHighlight);
    }
    if (map.getLayer('airports-hangar-ring')) {
      map.setPaintProperty(
        'airports-hangar-ring',
        'circle-stroke-color',
        preferences.theme === 'dark' ? '#5cd6b3' : '#0b7a75',
      );
    }
    if (map.getLayer('airports-circle')) {
      map.setPaintProperty('airports-circle', 'circle-color', [
        'case',
        ['==', ['get', 'USE'], 'Public'],
        preferences.theme === 'dark' ? '#5cd6b3' : '#0b7a75',
        preferences.theme === 'dark' ? '#f2a663' : '#9c5221',
      ]);
      map.setPaintProperty(
        'airports-circle',
        'circle-stroke-color',
        preferences.theme === 'dark' ? '#0d141c' : '#ffffff',
      );
    }
    if (map.getLayer('harbors-fill')) {
      map.setPaintProperty(
        'harbors-fill',
        'fill-color',
        preferences.theme === 'dark' ? '#60a5fa' : '#2b6cb0',
      );
    }
    if (map.getLayer('harbors-stroke')) {
      map.setPaintProperty(
        'harbors-stroke',
        'line-color',
        preferences.theme === 'dark' ? '#93c5fd' : '#1e4fa3',
      );
    }
    if (map.getLayer('harbors-selected-fill')) {
      map.setPaintProperty(
        'harbors-selected-fill',
        'fill-color',
        preferences.theme === 'dark' ? '#93c5fd' : '#1e4fa3',
      );
    }
    if (map.getLayer('shipping_docks-circle')) {
      map.setPaintProperty('shipping_docks-circle', 'circle-color', [
        'case',
        ['==', ['get', 'TYPE'], 'Dock'],
        preferences.theme === 'dark' ? '#60a5fa' : '#1d4ed8',
        preferences.theme === 'dark' ? '#22d3ee' : '#0e7490',
      ]);
      map.setPaintProperty(
        'shipping_docks-circle',
        'circle-stroke-color',
        preferences.theme === 'dark' ? '#0d141c' : '#ffffff',
      );
    }
    if (map.getLayer('shipping_docks-selected')) {
      map.setPaintProperty('shipping_docks-selected', 'circle-stroke-color', p.selectedHighlight);
    }
    if (map.getLayer('radius-fill')) {
      map.setPaintProperty('radius-fill', 'fill-color', p.countyStroke);
    }
    if (map.getLayer('radius-stroke')) {
      map.setPaintProperty('radius-stroke', 'line-color', p.countyStroke);
    }
    if (map.getLayer('radius-center-dot')) {
      map.setPaintProperty('radius-center-dot', 'circle-color', p.countyStroke);
    }
    if (map.getLayer('finder-target-ring')) {
      map.setPaintProperty('finder-target-ring', 'circle-stroke-color', p.routeDraft);
    }
    if (map.getLayer('finder-target-dot')) {
      map.setPaintProperty('finder-target-dot', 'circle-color', p.routeDraft);
    }
  }, [preferences, mapReady]);

  // Sync offline lat/lng finder crosshair target
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('finder-target') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    const fc: GeoJSONFeatureCollection = finderTarget
      ? {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              geometry: {type: 'Point', coordinates: [finderTarget.lng, finderTarget.lat]},
              properties: {},
            },
          ],
        }
      : EMPTY_FC;
    src.setData(fc as unknown as GeoJSON.GeoJSON);
  }, [finderTarget, mapReady]);

  // Sync offline radius tool overlay & ScaleControl units
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const {polygons, center} = buildRadiusOverlayGeoJson(radiusState);
    const polySrc = map.getSource('radius-polygons') as maplibregl.GeoJSONSource | undefined;
    const centerSrc = map.getSource('radius-center') as maplibregl.GeoJSONSource | undefined;
    if (polySrc) polySrc.setData(polygons as unknown as GeoJSON.GeoJSON);
    if (centerSrc) centerSrc.setData(center as unknown as GeoJSON.GeoJSON);
  }, [radiusState, mapReady]);

  useEffect(() => {
    setRadiusUnit(preferredUnit);
  }, [preferredUnit]);

  useEffect(() => {
    scaleCtrlRef.current?.setUnit(radiusUnit === 'km' ? 'metric' : 'imperial');
  }, [radiusUnit]);

  // Keep map rotation calm (North-locked) or free depending on user preference
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (rotationLocked) {
      map.dragRotate.disable();
      map.touchZoomRotate.disableRotation();
      if (Math.abs(map.getBearing()) > 0.5) {
        map.easeTo({bearing: 0, pitch: 0, duration: 220});
      }
    } else {
      map.dragRotate.enable();
      map.touchZoomRotate.enableRotation();
    }
  }, [rotationLocked, mapReady]);

  // Escape key clears active pointer tools / selection cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      setToolPickerOpen(false);
      setFinderOpen(false);
      setRadiusOpen(false);
      setExportOpen(false);
      setBookmarksOpen(false);
      setFinderPicking(false);
      setRadiusPicking(false);
      onCancelMode();
      onSelectRef.current(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancelMode]);

  // Highlight currently inspected feature
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const selectedCountyGeoid =
      selectedFeature?.layerId === 'county_lines'
        ? String(selectedFeature.properties.GEOID ?? '__none__')
        : '__none__';
    const selectedRailOid =
      selectedFeature?.layerId === 'train_tracks'
        ? String(selectedFeature.properties.OID ?? '__none__')
        : '__none__';
    const selectedFreightOid =
      selectedFeature?.layerId === 'freight_routes'
        ? String(selectedFeature.properties.OBJECTID ?? '__none__')
        : '__none__';
    const selectedAirportOid =
      selectedFeature?.layerId === 'airports'
        ? String(selectedFeature.properties.OID ?? '__none__')
        : '__none__';
    const selectedHarborOid =
      selectedFeature?.layerId === 'harbors'
        ? String(selectedFeature.properties.OID ?? '__none__')
        : '__none__';
    const selectedDockOid =
      selectedFeature?.layerId === 'shipping_docks'
        ? String(selectedFeature.properties.OID ?? '__none__')
        : '__none__';

    if (map.getLayer('county_lines-selected-fill')) {
      map.setFilter('county_lines-selected-fill', ['==', ['get', 'GEOID'], selectedCountyGeoid]);
    }
    if (map.getLayer('county_lines-selected-stroke')) {
      map.setFilter('county_lines-selected-stroke', ['==', ['get', 'GEOID'], selectedCountyGeoid]);
    }
    if (map.getLayer('train_tracks-selected')) {
      map.setFilter('train_tracks-selected', [
        '==',
        ['to-string', ['get', 'OID']],
        selectedRailOid,
      ]);
    }
    if (map.getLayer('freight_routes-selected')) {
      map.setFilter('freight_routes-selected', [
        '==',
        ['to-string', ['get', 'OBJECTID']],
        selectedFreightOid,
      ]);
    }
    if (map.getLayer('airports-selected')) {
      map.setFilter('airports-selected', [
        '==',
        ['to-string', ['get', 'OID']],
        selectedAirportOid,
      ]);
    }
    if (map.getLayer('harbors-selected-fill')) {
      map.setFilter('harbors-selected-fill', [
        '==',
        ['to-string', ['get', 'OID']],
        selectedHarborOid,
      ]);
    }
    if (map.getLayer('shipping_docks-selected')) {
      map.setFilter('shipping_docks-selected', [
        '==',
        ['to-string', ['get', 'OID']],
        selectedDockOid,
      ]);
    }
  }, [selectedFeature, mapReady]);

  // Smoothly position selected county inside the unobstructed visible map area
  const fitCountyInVisibleArea = (geoid: string) => {
    const map = mapRef.current;
    if (!map || !geoid) return;
    const bbox = getCountyBbox(layerDataRef.current.county_lines?.fc, geoid);
    if (!bbox) return;
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
    const padding = isDesktop
      ? {top: 88, right: 68, bottom: 96, left: 384}
      : {top: 76, right: 36, bottom: 320, left: 36};
    map.fitBounds(
      [
        [bbox[0], bbox[1]],
        [bbox[2], bbox[3]],
      ],
      {padding, maxZoom: 10.5, duration: 450},
    );
  };

  useEffect(() => {
    if (!mapReady) return;
    if (selectedFeature?.layerId !== 'county_lines') {
      lastFocusedCountyRef.current = null;
      return;
    }
    const geoid = String(selectedFeature.properties.GEOID ?? '');
    if (!geoid || lastFocusedCountyRef.current === geoid) return;
    lastFocusedCountyRef.current = geoid;
    fitCountyInVisibleArea(geoid);
  }, [selectedFeature, mapReady]);

  useEffect(() => {
    if (!mapReady || !externalCountyAction) return;
    if (externalCountyAction.type === 'recenter') {
      fitCountyInVisibleArea(externalCountyAction.geoid);
    } else if (externalCountyAction.type === 'radius') {
      setRadiusCenter({lng: externalCountyAction.lng, lat: externalCountyAction.lat});
      setRadiusOpen(true);
      setFinderOpen(false);
      setToolPickerOpen(false);
      setBookmarksOpen(false);
      setExportOpen(false);
    } else if (externalCountyAction.type === 'open_downloads') {
      setToolPickerOpen(false);
      setFinderOpen(false);
      setRadiusOpen(false);
      setBookmarksOpen(false);
      setExportStatus(null);
      setExportOpen(true);
    } else if (externalCountyAction.type === 'fit_us') {
      mapRef.current?.fitBounds(CONUS_BOUNDS, {
        padding: {top: 56, right: 32, bottom: 72, left: 32},
        duration: 380,
      });
    } else if (externalCountyAction.type === 'fit_tx') {
      mapRef.current?.fitBounds(TEXAS_BOUNDS, {
        padding: {top: 56, right: 32, bottom: 72, left: 32},
        duration: 380,
      });
    } else if (externalCountyAction.type === 'fit_dfw') {
      mapRef.current?.fitBounds(NTX_COUNTY_BOUNDS, {
        padding: {top: 56, right: 36, bottom: 72, left: 36},
        duration: 380,
      });
    } else if (externalCountyAction.type === 'fly_to') {
      mapRef.current?.flyTo({
        center: [externalCountyAction.lng, externalCountyAction.lat],
        zoom: externalCountyAction.zoom,
        duration: 420,
      });
    }
  }, [externalCountyAction, mapReady]);

  useEffect(() => {
    try {
      localStorage.setItem('pip-pipe:crosshair:v1', crosshairEnabled ? '1' : '0');
    } catch {
      // Ignore storage quota errors
    }
  }, [crosshairEnabled]);

  // Gestures: Long-tap quick menu, Shift+double-click & two-finger tap zoom out, 3-finger triple-tap reset
  useEffect(() => {
    const el = containerRef.current;
    const map = mapRef.current;
    if (!el || !map || !mapReady) return;

    let holdTimer: number | null = null;
    let startX = 0;
    let startY = 0;
    let twoFingerStart: {t: number; moved: boolean} | null = null;
    let threeFingerTaps: number[] = [];

    const isInteractiveTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      return Boolean(
        target.closest('button, a, input, textarea, select, label, [role="dialog"], [role="menu"], [role="status"]'),
      );
    };

    const clearHold = () => {
      if (holdTimer !== null) {
        window.clearTimeout(holdTimer);
        holdTimer = null;
      }
    };

    const triggerQuickMenuAt = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      const lngLat = map.unproject([px, py]);
      const clampedX = Math.max(12, Math.min(rect.width - 236, px));
      const clampedY = Math.max(56, Math.min(rect.height - 230, py));
      setQuickMenu({x: clampedX, y: clampedY, lat: lngLat.lat, lng: lngLat.lng});
      setCenterMenuOpen(false);
    };

    const performTripleReset = () => {
      const c = map.getCenter();
      const prev = {
        prevCenter: [c.lng, c.lat] as [number, number],
        prevZoom: map.getZoom(),
        prevBearing: map.getBearing(),
      };
      setToolPickerOpen(false);
      setFinderOpen(false);
      setRadiusOpen(false);
      setExportOpen(false);
      setBookmarksOpen(false);
      setQuickMenu(null);
      setCenterMenuOpen(false);
      setFinderPicking(false);
      setRadiusPicking(false);
      onCancelModeRef.current();
      onSelectRef.current(null);
      onToggleRotationLockedRef.current?.(true);
      map.fitBounds(TEXAS_BOUNDS, {
        padding: {top: 56, right: 32, bottom: 72, left: 32},
        bearing: 0,
        duration: 380,
      });
      setResetToast(prev);
      if (resetToastTimerRef.current !== null) window.clearTimeout(resetToastTimerRef.current);
      resetToastTimerRef.current = window.setTimeout(() => {
        setResetToast((cur) => (cur === prev ? null : cur));
        resetToastTimerRef.current = null;
      }, 6500);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isInteractiveTarget(e.target)) {
        clearHold();
        twoFingerStart = null;
        return;
      }
      setQuickMenu(null);
      setCenterMenuOpen(false);
      if (e.touches.length === 1) {
        const t = e.touches[0];
        startX = t.clientX;
        startY = t.clientY;
        clearHold();
        holdTimer = window.setTimeout(() => {
          triggerQuickMenuAt(startX, startY);
        }, 550);
        twoFingerStart = null;
      } else if (e.touches.length === 2) {
        clearHold();
        twoFingerStart = {t: Date.now(), moved: false};
      } else if (e.touches.length === 3) {
        clearHold();
        twoFingerStart = null;
        const now = Date.now();
        threeFingerTaps = threeFingerTaps.filter((ts) => now - ts < 1800);
        threeFingerTaps.push(now);
        if (threeFingerTaps.length >= 3) {
          threeFingerTaps = [];
          performTripleReset();
        }
      } else {
        clearHold();
        twoFingerStart = null;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1 && holdTimer !== null) {
        const t = e.touches[0];
        if (Math.hypot(t.clientX - startX, t.clientY - startY) > 10) {
          clearHold();
        }
      }
      if (twoFingerStart) {
        twoFingerStart.moved = true;
      }
    };

    const onTouchEnd = () => {
      clearHold();
      if (twoFingerStart && !twoFingerStart.moved && Date.now() - twoFingerStart.t < 260) {
        map.zoomOut({duration: 200});
      }
      twoFingerStart = null;
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || isInteractiveTarget(e.target)) {
        clearHold();
        return;
      }
      setQuickMenu(null);
      setCenterMenuOpen(false);
      startX = e.clientX;
      startY = e.clientY;
      clearHold();
      holdTimer = window.setTimeout(() => {
        triggerQuickMenuAt(startX, startY);
      }, 600);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (holdTimer !== null && Math.hypot(e.clientX - startX, e.clientY - startY) > 10) {
        clearHold();
      }
    };

    const onMouseUp = () => clearHold();

    const onDblClick = (e: MouseEvent) => {
      if (e.shiftKey && !isInteractiveTarget(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        map.zoomOut({duration: 200});
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQuickMenu(null);
        setCenterMenuOpen(false);
      }
    };

    el.addEventListener('touchstart', onTouchStart, {passive: true});
    el.addEventListener('touchmove', onTouchMove, {passive: true});
    el.addEventListener('touchend', onTouchEnd, {passive: true});
    el.addEventListener('touchcancel', clearHold, {passive: true});
    el.addEventListener('mousedown', onMouseDown);
    el.addEventListener('mousemove', onMouseMove);
    el.addEventListener('mouseup', onMouseUp);
    el.addEventListener('mouseleave', clearHold);
    el.addEventListener('dblclick', onDblClick, true);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      clearHold();
      if (resetToastTimerRef.current !== null) {
        window.clearTimeout(resetToastTimerRef.current);
        resetToastTimerRef.current = null;
      }
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', clearHold);
      el.removeEventListener('mousedown', onMouseDown);
      el.removeEventListener('mousemove', onMouseMove);
      el.removeEventListener('mouseup', onMouseUp);
      el.removeEventListener('mouseleave', clearHold);
      el.removeEventListener('dblclick', onDblClick, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mapReady]);

  // Sync local field notes and manual route overlays
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const notesSrc = map.getSource('field-notes') as maplibregl.GeoJSONSource | undefined;
    if (notesSrc) {
      notesSrc.setData(buildNotesGeoJson(fieldNotes) as unknown as GeoJSON.GeoJSON);
    }
    const {lines, points} = buildRoutesGeoJson(savedRoutes, draftWaypoints);
    const linesSrc = map.getSource('route-lines') as maplibregl.GeoJSONSource | undefined;
    const pointsSrc = map.getSource('route-points') as maplibregl.GeoJSONSource | undefined;
    if (linesSrc) linesSrc.setData(lines as unknown as GeoJSON.GeoJSON);
    if (pointsSrc) pointsSrc.setData(points as unknown as GeoJSON.GeoJSON);
  }, [fieldNotes, savedRoutes, draftWaypoints, mapReady]);

  // Update cursor when switching between inspect / add_note / draw_route / radius / finder pick
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.getCanvas().style.cursor =
      mode === 'inspect' && !radiusPicking && !finderPicking ? '' : 'crosshair';
  }, [mode, radiusPicking, finderPicking, mapReady]);

  // Smooth pan when focusing a saved note or route from the Notes tab
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !focusTarget) return;
    map.flyTo({
      center: [focusTarget.lng, focusTarget.lat],
      zoom: Math.max(map.getZoom(), 11),
      duration: 350,
    });
  }, [focusTarget, mapReady]);

  // Smooth fit when zooming to an uploaded Texas map layer's bounding box
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !fitBboxTarget) return;
    const [minLng, minLat, maxLng, maxLat] = fitBboxTarget.bbox;
    if (minLng === maxLng && minLat === maxLat) {
      map.flyTo({center: [minLng, minLat], zoom: 12, duration: 350});
    } else {
      map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        {padding: 48, duration: 400, maxZoom: 13},
      );
    }
  }, [fitBboxTarget, mapReady]);

  const handleFitBounds = () => {
    const map = mapRef.current;
    if (!map) return;
    map.fitBounds(NTX_COUNTY_BOUNDS, {
      padding: {top: 72, right: 32, bottom: 96, left: 32},
      duration: 300,
    });
  };

  const handleFitUS = () => {
    const map = mapRef.current;
    if (!map) return;
    map.fitBounds(CONUS_BOUNDS, {
      padding: {top: 56, right: 32, bottom: 72, left: 32},
      duration: 380,
    });
  };

  const handleFitTexas = () => {
    const map = mapRef.current;
    if (!map) return;
    map.fitBounds(TEXAS_BOUNDS, {
      padding: {top: 56, right: 32, bottom: 72, left: 32},
      duration: 350,
    });
  };

  const handleZoomIn = () => mapRef.current?.zoomIn({duration: 180});
  const handleZoomOut = () => mapRef.current?.zoomOut({duration: 180});
  const handleResetNorth = () => {
    if (isRotated) {
      mapRef.current?.easeTo({bearing: 0, pitch: 0, duration: 240});
    } else {
      // Avoid accidental rotation change: open Tools where lock toggle lives
      const next = !toolPickerOpen;
      closeAllPopovers();
      setToolPickerOpen(next);
    }
  };
  const handleCopyCoords = async () => {
    const text = `${cursorCoords.lat.toFixed(4)}, ${cursorCoords.lng.toFixed(4)}`;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCoordsCopied(true);
      window.setTimeout(() => setCoordsCopied(false), 1600);
    }
  };
  const normalizedBearing = ((Math.round(bearingDeg) % 360) + 360) % 360;
  const isRotated = normalizedBearing !== 0;
  const hasAnythingActive = Boolean(
    selectedFeature ||
      finderTarget ||
      radiusCenter ||
      finderPicking ||
      radiusPicking ||
      mode !== 'inspect',
  );
  const closeAllPopovers = () => {
    setToolPickerOpen(false);
    setFinderOpen(false);
    setRadiusOpen(false);
    setExportOpen(false);
    setBookmarksOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      onSelectFeature(null);
    }
  };
  const finderPlaceMatches = useMemo(
    () => searchTxPlaces(finderInput, 6, finderSearchMode),
    [finderInput, finderSearchMode],
  );
  const finderCountyMatches = useMemo(
    () =>
      finderSearchMode === 'zip'
        ? []
        : searchCountiesOffline(layerData.county_lines?.fc, finderInput, 5),
    [layerData.county_lines, finderInput, finderSearchMode],
  );
  const filteredBookmarks = useMemo(() => {
    if (bookmarkFilter === 'all') return bookmarks;
    if (bookmarkFilter === 'water') {
      return bookmarks.filter((b) => b.kind === 'harbor' || b.kind === 'dock');
    }
    return bookmarks.filter((b) => b.kind === bookmarkFilter);
  }, [bookmarks, bookmarkFilter]);
  const leftPopoverPosClass = selectedFeature
    ? 'left-3 top-16 lg:left-[384px] lg:top-14'
    : 'left-3 top-16 sm:top-14';
  const handleDeselectAll = () => {
    onSelectFeature(null);
    setFinderTarget(null);
    setFinderError(null);
    setRadiusCenter(null);
    setFinderPicking(false);
    setRadiusPicking(false);
    onCancelMode();
  };
  const handleExportBookmarks = () => {
    const json = exportBookmarksJson(bookmarks);
    downloadBlob(new Blob([json], {type: 'application/json'}), 'pip-pipe-bookmarks.json');
    setBookmarkFeedback(`Exported ${bookmarks.length} bookmark${bookmarks.length === 1 ? '' : 's'}.`);
  };
  const handleImportBookmarksFile = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseImportedBookmarksJson(text);
      onImportBookmarks?.(imported);
      setBookmarkFeedback(`Imported ${imported.length} bookmark${imported.length === 1 ? '' : 's'}.`);
    } catch (err) {
      setBookmarkFeedback(err instanceof Error ? err.message : 'Invalid bookmarks file.');
    }
  };

  const handleFindCoordinates = () => {
    const parsed = parseCoordinateInput(finderInput);
    if (!parsed) {
      const firstPlace = searchTxPlaces(finderInput, 1, finderSearchMode)[0];
      if (firstPlace) {
        const {place, matchedZip} = firstPlace;
        setFinderError(null);
        setFinderTarget({
          lat: place.lat,
          lng: place.lng,
          format: matchedZip ? `${place.city} ${matchedZip}` : `${place.city}, TX`,
        });
        const map = mapRef.current;
        if (map) {
          const targetZoom =
            finderZoomMode === 'keep' ? map.getZoom() : Math.max(place.zoom, finderZoomMode);
          map.flyTo({center: [place.lng, place.lat], zoom: targetZoom, duration: 420});
        }
        return;
      }
      setFinderError(
        finderSearchMode === 'zip'
          ? 'Enter a 3–5 digit ZIP code (e.g., 75201, 78701) or coordinates.'
          : 'Enter a city/county (e.g., Austin, Plano) or coordinates.',
      );
      return;
    }
    setFinderError(null);
    setFinderTarget({
      lat: parsed.lat,
      lng: parsed.lng,
      swapped: parsed.swappedFromLngLat,
      format: parsed.detectedFormat,
    });
    const map = mapRef.current;
    if (map) {
      const targetZoom = finderZoomMode === 'keep' ? map.getZoom() : Math.max(map.getZoom(), finderZoomMode);
      map.flyTo({center: [parsed.lng, parsed.lat], zoom: targetZoom, duration: 420});
    }
  };

  const handleCopyFinderFormat = async (key: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setFinderCopiedKey(key);
      window.setTimeout(() => setFinderCopiedKey((cur) => (cur === key ? null : cur)), 1600);
    }
  };

  const getSelectedExportBounds = (map: MapLibreMap): {bounds: ViewportBounds; label: string} => {
    const preset = EXPORT_AREA_PRESETS.find((p) => p.id === exportPreset);
    if (preset && preset.bounds) {
      const [[west, south], [east, north]] = preset.bounds;
      return {bounds: {west, south, east, north}, label: preset.label};
    }
    const b = map.getBounds();
    return {
      bounds: {
        west: b.getWest(),
        south: b.getSouth(),
        east: b.getEast(),
        north: b.getNorth(),
      },
      label: 'Current view',
    };
  };

  const handleSelectExportPreset = (presetId: ExportAreaPresetId) => {
    setExportPreset(presetId);
    setExportStatus(null);
    const map = mapRef.current;
    const preset = EXPORT_AREA_PRESETS.find((p) => p.id === presetId);
    if (map && preset?.bounds) {
      map.fitBounds(preset.bounds, {
        padding: {top: 56, right: 32, bottom: 72, left: 32},
        duration: 280,
      });
    }
  };

  const handleDownloadStaticPng = () => {
    const map = mapRef.current;
    if (!map) return;
    try {
      // Force synchronous repaint so WebGL buffer matches latest layers/viewport
      map.redraw();
      const glCanvas = map.getCanvas();
      const w = glCanvas.width * pngScale;
      const h = glCanvas.height * pngScale;
      const headerH = includeFrame ? 48 * pngScale : 0;
      const footerH = includeFrame ? 38 * pngScale : 0;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h + headerH + footerH;
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      const palette = getMapPalette(preferences);
      const isDark = preferences.theme === 'dark';

      // Frame background
      ctx.fillStyle = isDark ? '#182026' : '#ffffff';
      ctx.fillRect(0, 0, out.width, out.height);

      // Draw rendered MapLibre WebGL canvas
      ctx.drawImage(glCanvas, 0, headerH, w, h);

      // Project visible county centroid labels onto the static PNG
      const showCounties =
        includeLabels &&
        Boolean(
          isLayerClearedInRegistry('county_lines') &&
            visibility.county_lines &&
            layerData.county_lines,
        );
      if (showCounties) {
        const zoom = map.getZoom();
        const mapBounds = map.getBounds();
        const centroids = extractCountyCentroids(layerData.county_lines?.fc);
        const isStatewide = centroids.length > 10;
        const isNationwide = centroids.length > 500;
        const visibleCentroids = isStatewide
          ? isNationwide && zoom < 4.6
            ? []
            : zoom < 6.5
              ? centroids.filter((c) => MAJOR_TX_COUNTY_GEOIDS.has(c.geoid))
              : centroids.filter((c) => mapBounds.contains([c.lng, c.lat]))
          : centroids;
        const maxLabels = zoom < 8 ? 32 : 80;
        const dpr = glCanvas.clientWidth > 0 ? w / glCanvas.clientWidth : pngScale;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, headerH, w, h);
        ctx.clip();
        ctx.font = `600 ${Math.round(10 * dpr)}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const c of visibleCentroids.slice(0, maxLabels)) {
          const pt = map.project([c.lng, c.lat]);
          const px = pt.x * dpr;
          const py = pt.y * dpr + headerH;
          if (px < 0 || px > w || py < headerH || py > headerH + h) continue;
          const label = c.name.toUpperCase();
          ctx.lineWidth = Math.max(2, 2.5 * dpr);
          ctx.strokeStyle = isDark ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.92)';
          ctx.strokeText(label, px, py);
          ctx.fillStyle = palette.countyLabel;
          ctx.fillText(label, px, py);
        }
        ctx.restore();
      }

      const bounds = map.getBounds();
      const center = map.getCenter();
      const zoom = map.getZoom();

      if (includeFrame) {
        // Header bar
        ctx.fillStyle = isDark ? '#182026' : '#ffffff';
        ctx.fillRect(0, 0, w, headerH);
        ctx.fillStyle = isDark ? '#2f3a44' : '#d4d1c9';
        ctx.fillRect(0, headerH - 1, w, pngScale);

        ctx.fillStyle = isDark ? '#f1f5f9' : '#1a2026';
        ctx.font = `bold ${16 * pngScale}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('pip pipe maps — Static Local Area Snapshot', 16 * pngScale, headerH / 2);

        const dateStr = new Date().toISOString().slice(0, 10);
        ctx.fillStyle = isDark ? '#cbd5e1' : '#525c66';
        ctx.font = `${12 * pngScale}px ui-monospace, SFMono-Regular, monospace`;
        ctx.textAlign = 'right';
        ctx.fillText(
          `z${zoom.toFixed(1)} · ${center.lat.toFixed(3)}, ${center.lng.toFixed(3)} · ${dateStr}`,
          w - 16 * pngScale,
          headerH / 2,
        );

        // Footer bar
        ctx.fillStyle = isDark ? '#182026' : '#f4f3ef';
        ctx.fillRect(0, headerH + h, w, footerH);
        ctx.fillStyle = isDark ? '#2f3a44' : '#d4d1c9';
        ctx.fillRect(0, headerH + h, w, pngScale);

        ctx.fillStyle = isDark ? '#cbd5e1' : '#39444f';
        ctx.font = `${11 * pngScale}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText(
          'Offline extract: U.S. Census TIGER/Line · USDOT/BTS/FRA Rail · FHWA NHFN · No external basemap tiles',
          16 * pngScale,
          headerH + h + footerH / 2,
        );
        ctx.font = `${11 * pngScale}px ui-monospace, SFMono-Regular, monospace`;
        ctx.textAlign = 'right';
        ctx.fillText(
          `BBox [${bounds.getWest().toFixed(2)}, ${bounds.getSouth().toFixed(2)}, ${bounds.getEast().toFixed(2)}, ${bounds.getNorth().toFixed(2)}]`,
          w - 16 * pngScale,
          headerH + h + footerH / 2,
        );
      }

      const filename = formatSnapshotFilename(
        'png',
        {lat: center.lat, lng: center.lng},
        zoom,
        exportPreset,
      );
      out.toBlob((blob) => {
        if (!blob) {
          setExportStatus('Could not encode PNG image on this device.');
          return;
        }
        downloadBlob(blob, filename);
        setExportStatus(`Saved ${pngScale}× PNG (${w}×${out.height}px).`);
      }, 'image/png');
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Static PNG export failed.');
    }
  };

  const handleDownloadViewportGeoJson = async (compressed: boolean) => {
    const map = mapRef.current;
    if (!map) return;
    setBusyExport(true);
    try {
      const {bounds, label} = getSelectedExportBounds(map);
      const center = map.getCenter();
      const zoom = map.getZoom();
      const {featureCollection, stats} = buildViewportGeoJsonExport({
        bounds,
        zoom,
        layerData,
        visibility,
        uploadedMetas,
        fieldNotes,
        savedRoutes,
      });
      const jsonText = JSON.stringify(featureCollection);
      if (compressed) {
        const gzBlob = await gzipStringToBlob(jsonText);
        if (!gzBlob) {
          setExportStatus('Gzip compression unavailable in this browser — use GeoJSON instead.');
          return;
        }
        const filename = formatSnapshotFilename(
          'geojson.gz',
          {lat: center.lat, lng: center.lng},
          zoom,
          exportPreset,
        );
        downloadBlob(gzBlob, filename);
        const kb = (gzBlob.size / 1024).toFixed(1);
        setExportStatus(
          `Saved ${label} (.gz): ${stats.featureCount.toLocaleString()} feat. (${kb} KB).`,
        );
      } else {
        const blob = new Blob([jsonText], {type: 'application/geo+json'});
        const filename = formatSnapshotFilename(
          'geojson',
          {lat: center.lat, lng: center.lng},
          zoom,
          exportPreset,
        );
        downloadBlob(blob, filename);
        const kb = (stats.bytes / 1024).toFixed(1);
        setExportStatus(
          stats.featureCount > 0
            ? `Saved ${label}: ${stats.featureCount.toLocaleString()} feat. (${kb} KB).`
            : `Saved ${label}: empty FeatureCollection (no visible cleared features).`,
        );
      }
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'GeoJSON clip export failed.');
    } finally {
      setBusyExport(false);
    }
  };

  const handleDownloadOfflineBundle = () => {
    const map = mapRef.current;
    if (!map) return;
    try {
      const {bounds, label} = getSelectedExportBounds(map);
      const center = map.getCenter();
      const zoom = map.getZoom();
      const {featureCollection, stats} = buildViewportGeoJsonExport({
        bounds,
        zoom,
        layerData,
        visibility,
        uploadedMetas,
        fieldNotes,
        savedRoutes,
      });
      const bundleText = buildOfflineBundleJson({
        areaLabel: label,
        featureCollection,
        fieldNotes,
        savedRoutes,
        evClicker,
        expansionSlots,
      });
      const blob = new Blob([bundleText], {type: 'application/json'});
      const filename = formatSnapshotFilename(
        'json',
        {lat: center.lat, lng: center.lng},
        zoom,
        exportPreset,
      );
      downloadBlob(blob, filename);
      const kb = (blob.size / 1024).toFixed(1);
      setExportStatus(
        `Saved bundle (${label}): ${stats.featureCount.toLocaleString()} map feat., ${fieldNotes.length} notes, ${savedRoutes.length} routes (${kb} KB).`,
      );
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Offline bundle export failed.');
    }
  };

  if (mapError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#f4f3ef] p-6">
        <div className="max-w-md rounded-2xl border border-[#d4d1c9] bg-white p-6 text-center shadow-sm">
          <h2 className="text-base font-semibold text-[#1a2026]">Map renderer unavailable</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#525c66]">{mapError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-[#f4f3ef]">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Interactive U.S. infrastructure map with nationwide counties, mainline railroads, and FHWA freight corridors"
      />

      {/* Stagnant center scrolling crosshair reticle (default pointer reads center lat/lng; tap pill for quick actions) */}
      {mapReady && crosshairEnabled && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-[6] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
          <svg
            aria-hidden="true"
            width="36"
            height="36"
            viewBox="0 0 36 36"
            fill="none"
            className="drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]"
          >
            <circle cx="18" cy="18" r="9" stroke="#1f4e5f" strokeWidth="1.4" strokeOpacity="0.65" />
            <line x1="18" y1="2" x2="18" y2="12" stroke="#1f4e5f" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="18" y1="24" x2="18" y2="34" stroke="#1f4e5f" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="2" y1="18" x2="12" y2="18" stroke="#1f4e5f" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="24" y1="18" x2="34" y2="18" stroke="#1f4e5f" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="18" cy="18" r="2" fill="#b54224" stroke="#ffffff" strokeWidth="1" />
          </svg>
          <button
            type="button"
            onClick={() => {
              setQuickMenu(null);
              setCenterMenuOpen((open) => !open);
            }}
            aria-expanded={centerMenuOpen}
            title="Tap for quick actions at center crosshair"
            className="pointer-events-auto mt-0.5 whitespace-nowrap rounded-md border border-[#d4d1c9] bg-white/92 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#1a2026] shadow-sm backdrop-blur-[2px] hover:border-[#1f4e5f] hover:bg-[#eef4f6] tabular-nums"
          >
            {centerCoords.lat.toFixed(4)}, {centerCoords.lng.toFixed(4)}
          </button>
          {centerMenuOpen && (
            <div
              role="menu"
              aria-label="Center crosshair quick actions"
              className="pointer-events-auto mt-1 flex items-center gap-1 rounded-xl border border-[#c8c5bc] bg-white/98 p-1 shadow-lg"
            >
              <button
                type="button"
                onClick={() => {
                  void copyTextToClipboard(formatCoordDD(centerCoords.lat, centerCoords.lng, 5));
                  setCenterMenuOpen(false);
                }}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2 text-[10.5px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
              >
                <Copy className="h-3 w-3 text-[#1f4e5f]" aria-hidden="true" />
                Copy
              </button>
              {onAddBookmark && (
                <button
                  type="button"
                  onClick={() => {
                    onAddBookmark({
                      label: `${centerCoords.lat.toFixed(4)}, ${centerCoords.lng.toFixed(4)}`,
                      kind: 'point',
                      lat: centerCoords.lat,
                      lng: centerCoords.lng,
                      zoom: Number((mapRef.current?.getZoom() ?? 10).toFixed(1)),
                      subtitle: 'Crosshair pin',
                    });
                    setCenterMenuOpen(false);
                  }}
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2 text-[10.5px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
                >
                  <Bookmark className="h-3 w-3 text-[#1f4e5f]" aria-hidden="true" />
                  Save
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onDropNoteRef.current(centerCoords.lng, centerCoords.lat);
                  setCenterMenuOpen(false);
                }}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2 text-[10.5px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
              >
                <MapPin className="h-3 w-3 text-[#1f4e5f]" aria-hidden="true" />
                Note
              </button>
              <button
                type="button"
                onClick={() => {
                  setRadiusCenter({lng: centerCoords.lng, lat: centerCoords.lat});
                  setRadiusOpen(true);
                  setCenterMenuOpen(false);
                }}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-lg px-2 text-[10.5px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
              >
                <CircleDot className="h-3 w-3 text-[#1f4e5f]" aria-hidden="true" />
                Radius
              </button>
            </div>
          )}
        </div>
      )}

      {/* Long-tap Quick Action Menu anchored at tapped point */}
      {quickMenu && (
        <div
          role="dialog"
          aria-label="Quick actions at tapped point"
          style={{left: `${quickMenu.x}px`, top: `${quickMenu.y}px`}}
          className="absolute z-30 w-[224px] space-y-1.5 rounded-2xl border border-[#c8c5bc] bg-white/98 p-2.5 text-xs shadow-xl backdrop-blur-sm"
        >
          <div className="flex items-start justify-between gap-2 border-b border-[#e4e1d9] pb-1.5">
            <div className="min-w-0">
              <p className="font-mono text-[10.5px] font-semibold text-[#1a2026] tabular-nums">
                {formatCoordDD(quickMenu.lat, quickMenu.lng, 5)}
              </p>
              <p className="truncate font-mono text-[9.5px] text-[#525c66]">
                {formatCoordDMS(quickMenu.lat, quickMenu.lng)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setQuickMenu(null)}
              aria-label="Close quick menu"
              className="-mr-1 -mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#525c66] hover:bg-[#f4f3ef]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-1">
            <button
              type="button"
              onClick={() => {
                void copyTextToClipboard(formatCoordDD(quickMenu.lat, quickMenu.lng, 5));
                setQuickMenu(null);
              }}
              className="flex min-h-[32px] items-center gap-2 rounded-lg px-2 text-left text-[11px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
            >
              <Copy className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
              Copy coordinates
            </button>
            {onAddBookmark && (
              <button
                type="button"
                onClick={() => {
                  onAddBookmark({
                    label: `${quickMenu.lat.toFixed(4)}, ${quickMenu.lng.toFixed(4)}`,
                    kind: 'point',
                    lat: quickMenu.lat,
                    lng: quickMenu.lng,
                    zoom: Number((mapRef.current?.getZoom() ?? 11).toFixed(1)),
                    subtitle: 'Quick pin',
                  });
                  setQuickMenu(null);
                }}
                className="flex min-h-[32px] items-center gap-2 rounded-lg px-2 text-left text-[11px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
              >
                <Bookmark className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
                Save bookmark here
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onDropNoteRef.current(quickMenu.lng, quickMenu.lat);
                setQuickMenu(null);
              }}
              className="flex min-h-[32px] items-center gap-2 rounded-lg px-2 text-left text-[11px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
              Pin field note
            </button>
            <button
              type="button"
              onClick={() => {
                setRadiusCenter({lng: quickMenu.lng, lat: quickMenu.lat});
                setRadiusOpen(true);
                setQuickMenu(null);
              }}
              className="flex min-h-[32px] items-center gap-2 rounded-lg px-2 text-left text-[11px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
            >
              <CircleDot className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
              Start radius here
            </button>
            <button
              type="button"
              onClick={() => {
                onAddRoutePtRef.current(quickMenu.lng, quickMenu.lat);
                setQuickMenu(null);
              }}
              className="flex min-h-[32px] items-center gap-2 rounded-lg px-2 text-left text-[11px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
            >
              <Route className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
              Add route waypoint
            </button>
          </div>
        </div>
      )}

      {/* Three-finger triple-tap reset toast with Undo */}
      {resetToast && (
        <div
          role="status"
          className="absolute bottom-14 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-[#1f4e5f] bg-white/98 px-3.5 py-2 text-xs font-medium text-[#1a2026] shadow-lg"
        >
          <span>Reset to default Texas view (North-locked)</span>
          <button
            type="button"
            onClick={() => {
              if (resetToastTimerRef.current !== null) {
                window.clearTimeout(resetToastTimerRef.current);
                resetToastTimerRef.current = null;
              }
              mapRef.current?.flyTo({
                center: resetToast.prevCenter,
                zoom: resetToast.prevZoom,
                bearing: resetToast.prevBearing,
                duration: 320,
              });
              setResetToast(null);
            }}
            className="rounded-lg bg-[#1f4e5f] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#173c4a]"
          >
            Undo
          </button>
        </div>
      )}

      {/* Empty canvas guidance when user deletes all packs */}
      {mapReady && !hasInstalledData && (
        <div className="pointer-events-none fixed inset-x-4 top-20 z-10 mx-auto max-w-sm rounded-2xl border border-[#d4d1c9] bg-white/95 p-4 text-center shadow-sm backdrop-blur-sm lg:absolute lg:inset-x-auto lg:left-1/2 lg:top-16 lg:-translate-x-1/2">
          <p className="text-sm font-semibold text-[#1a2026]">No packs installed</p>
          <p className="mt-1 text-xs leading-relaxed text-[#525c66]">
            Open the Packs tab to install and verify the Texas core pack.
          </p>
        </div>
      )}

      {/* Active drawing / note-pin / radius-pick / finder-pick mode banner */}
      {(mode !== 'inspect' || radiusPicking || finderPicking) && (
        <div
          role="status"
          className="absolute inset-x-3 top-14 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-[#1f4e5f] bg-white/95 px-3.5 py-2 text-xs font-medium text-[#1a2026] shadow-md backdrop-blur-sm sm:top-12 lg:top-3"
        >
          <div className="min-w-0">
            <p className="truncate font-semibold text-[#173c4a]">
              {finderPicking
                ? 'Lat/Lng pointer active — tap map to capture'
                : radiusPicking
                  ? 'Radius pointer active — tap center point'
                  : mode === 'add_note'
                    ? 'Note pointer active — tap map to pin note'
                    : `Route pointer active — tap waypoints (${draftWaypoints.length})`}
            </p>
            <p className="font-mono text-[10.5px] text-[#525c66] tabular-nums">
              {cursorCoords.lat.toFixed(5)}, {cursorCoords.lng.toFixed(5)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFinderPicking(false);
              setRadiusPicking(false);
              onCancelMode();
            }}
            className="shrink-0 rounded-lg bg-[#1f4e5f] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#173c4a]"
          >
            Done
          </button>
        </div>
      )}

      {/* Quiet offline telemetry: county scope, zoom, live cursor coords + pointer selector, Tools picker, compass */}
      <div className="absolute left-3 top-3 z-10 flex max-w-[calc(100%-4.5rem)] flex-wrap items-center gap-1.5">
        <div
          className="pointer-events-none hidden rounded-lg border border-[#d4d1c9] bg-[#f4f3ef]/92 px-2.5 py-1 text-[11px] font-medium text-[#39444f] shadow-sm md:flex md:items-center md:gap-2"
          aria-hidden="true"
        >
          <span>
            {(layerData.county_lines?.fc.features.length ?? 0) > 500
              ? `${layerData.county_lines.fc.features.length.toLocaleString()} U.S. counties`
              : 'Texas · 254 counties'}
          </span>
          <span className="text-[#8a9299]">·</span>
          <span className="font-mono tabular-nums">z{zoomReadout.toFixed(1)}</span>
        </div>
        <div className="inline-flex min-h-[34px] overflow-hidden rounded-lg border border-[#d4d1c9] bg-white/95 shadow-sm">
          <button
            type="button"
            onClick={() => void handleCopyCoords()}
            title="Tap to copy cursor/center coordinates (offline)"
            aria-label={`Copy coordinates ${cursorCoords.lat.toFixed(4)}, ${cursorCoords.lng.toFixed(4)}`}
            className="hidden items-center gap-1.5 px-2.5 py-1 font-mono text-[11px] font-medium text-[#1a2026] transition-colors hover:bg-[#eef4f6] tabular-nums sm:inline-flex"
          >
            <span>
              {cursorCoords.lat.toFixed(4)}, {cursorCoords.lng.toFixed(4)}
            </span>
            {coordsCopied ? (
              <Check className="h-3 w-3 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3 shrink-0 text-[#525c66]" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              onCancelMode();
              setRadiusPicking(false);
              closeAllPopovers();
              setFinderPicking((p) => !p);
            }}
            title="Pick lat/lng point on map"
            aria-label="Toggle lat/lng map pointer selector"
            aria-pressed={finderPicking}
            className={`inline-flex items-center justify-center px-2 transition-colors sm:border-l sm:border-[#e4e1d9] ${
              finderPicking
                ? 'bg-[#1f4e5f] text-white'
                : 'text-[#1f4e5f] hover:bg-[#eef4f6]'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = !toolPickerOpen;
            closeAllPopovers();
            setToolPickerOpen(next);
          }}
          aria-expanded={toolPickerOpen}
          title="Open map pointer & tool selector"
          className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-sm transition-colors ${
            toolPickerOpen || mode !== 'inspect' || finderPicking || radiusPicking
              ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
              : 'border-[#d4d1c9] bg-white/95 text-[#1f4e5f] hover:bg-[#eef4f6]'
          }`}
        >
          <Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {finderPicking
              ? 'Lat/Lng'
              : radiusPicking
                ? 'Radius'
                : mode === 'add_note'
                  ? 'Note'
                  : mode === 'draw_route'
                    ? 'Route'
                    : 'Tools'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            const next = !finderOpen;
            closeAllPopovers();
            setFinderOpen(next);
          }}
          aria-expanded={finderOpen}
          title="Find & jump to any latitude/longitude (offline)"
          className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-sm transition-colors ${
            finderOpen || finderTarget
              ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
              : 'border-[#d4d1c9] bg-white/95 text-[#1f4e5f] hover:bg-[#eef4f6]'
          }`}
        >
          <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Find</span>
        </button>
        <button
          type="button"
          onClick={() => {
            const next = !bookmarksOpen;
            closeAllPopovers();
            setBookmarkFeedback(null);
            setBookmarksOpen(next);
          }}
          aria-expanded={bookmarksOpen}
          title="Saved bookmarks (counties, points, airports, ports & radius)"
          className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-sm transition-colors ${
            bookmarksOpen
              ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
              : 'border-[#d4d1c9] bg-white/95 text-[#1f4e5f] hover:bg-[#eef4f6]'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Saved{bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}</span>
        </button>
        <button
          type="button"
          onClick={handleResetNorth}
          title={
            isRotated
              ? 'Tap to reset map bearing to North'
              : rotationLocked
                ? 'North-locked (steady map). Open Tools to change rotation lock.'
                : 'Free rotate enabled. Open Tools to lock North.'
          }
          aria-label={
            isRotated
              ? `Compass bearing ${normalizedBearing} degrees. Tap to reset North.`
              : rotationLocked
                ? 'Map North-locked. Tap to open rotation settings in Tools.'
                : 'Map free rotate enabled. Tap to open rotation settings in Tools.'
          }
          className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold shadow-sm transition-colors tabular-nums ${
            isRotated
              ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
              : rotationLocked
                ? 'border-[#d4d1c9] bg-white/95 text-[#39444f] hover:bg-[#eef4f6]'
                : 'border-[#1f4e5f]/50 bg-[#eef4f6] text-[#173c4a] hover:bg-[#e1ecef]'
          }`}
        >
          <Compass
            className="h-3.5 w-3.5 shrink-0 transition-transform"
            style={{transform: `rotate(${-bearingDeg}deg)`}}
            aria-hidden="true"
          />
          <span>{isRotated ? `${normalizedBearing}°` : 'N'}</span>
          {!isRotated &&
            (rotationLocked ? (
              <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
            ) : (
              <Unlock className="h-3 w-3 shrink-0 opacity-85" aria-hidden="true" />
            ))}
        </button>
        {hasAnythingActive && (
          <button
            type="button"
            onClick={handleDeselectAll}
            title="Deselect feature, clear markers, and return to Inspect pointer (Esc)"
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#b54224]/45 bg-[#fdf3f0] px-2.5 py-1 text-[11px] font-semibold text-[#6f2916] shadow-sm transition-colors hover:bg-[#f9e5df]"
          >
            <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Deselect</span>
          </button>
        )}
      </div>

      {/* Unified Tool & Pointer Selector GUI popover */}
      {toolPickerOpen && (
        <div
          role="dialog"
          aria-label="Map tool and pointer selector"
          className={`absolute ${leftPopoverPosClass} z-20 max-h-[calc(100%-5rem)] w-[min(308px,calc(100%-4.75rem))] space-y-2 overflow-y-auto rounded-2xl border border-[#c8c5bc] bg-white/98 p-3.5 text-xs shadow-lg backdrop-blur-sm`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-[#1a2026]">Pointer &amp; tool selector</p>
              <p className="mt-0.5 text-[10.5px] leading-snug text-[#525c66]">
                Choose how taps on the map behave. Pointer tools use a crosshair cursor.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setToolPickerOpen(false)}
              aria-label="Close tool selector"
              className="-mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#525c66] hover:bg-[#f4f3ef] hover:text-[#1a2026]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {(
              [
                {
                  id: 'inspect',
                  title: 'Inspect (default pointer)',
                  desc: 'Tap counties, ports, docks, airports, rail, or notes',
                  icon: MousePointer2,
                  active: mode === 'inspect' && !finderPicking && !radiusPicking,
                  onPick: () => {
                    setFinderPicking(false);
                    setRadiusPicking(false);
                    onCancelMode();
                    setToolPickerOpen(false);
                  },
                },
                {
                  id: 'coord',
                  title: 'Lat / Lng pointer selector',
                  desc: 'Tap map to capture & copy DD, DMS, or [lng, lat]',
                  icon: Crosshair,
                  active: finderPicking,
                  onPick: () => {
                    onCancelMode();
                    setRadiusPicking(false);
                    setFinderPicking(true);
                    setFinderOpen(true);
                    setToolPickerOpen(false);
                  },
                },
                {
                  id: 'radius',
                  title: 'Radius pointer selector',
                  desc: 'Tap map center to draw offline geodesic rings',
                  icon: CircleDot,
                  active: radiusPicking,
                  onPick: () => {
                    onCancelMode();
                    setFinderPicking(false);
                    setRadiusPicking(true);
                    setRadiusOpen(true);
                    setToolPickerOpen(false);
                  },
                },
                {
                  id: 'note',
                  title: 'Pin field note pointer',
                  desc: 'Tap map to save a local note, height, or hazard pin',
                  icon: MapPin,
                  active: mode === 'add_note',
                  onPick: () => {
                    setFinderPicking(false);
                    setRadiusPicking(false);
                    if (onSetMode) {
                      onSetMode('add_note');
                    }
                    setToolPickerOpen(false);
                  },
                },
                {
                  id: 'route',
                  title: 'Route waypoint pointer',
                  desc: 'Tap map waypoints to sketch straight-line distance',
                  icon: Route,
                  active: mode === 'draw_route',
                  onPick: () => {
                    setFinderPicking(false);
                    setRadiusPicking(false);
                    if (onSetMode) {
                      onSetMode('draw_route');
                    }
                    setToolPickerOpen(false);
                  },
                },
              ] as const
            ).map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={tool.onPick}
                  aria-pressed={tool.active}
                  className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                    tool.active
                      ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#173c4a]'
                      : 'border-[#e4e1d9] bg-white text-[#1a2026] hover:bg-[#f4f3ef]'
                  }`}
                >
                  <span
                    className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      tool.active ? 'bg-[#1f4e5f] text-white' : 'bg-[#f4f3ef] text-[#1f4e5f]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11.5px] font-semibold leading-tight">{tool.title}</p>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-[#525c66]">{tool.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5 border-t border-[#e4e1d9] pt-2.5">
            <button
              type="button"
              onClick={() => setCrosshairEnabled(!crosshairEnabled)}
              aria-pressed={crosshairEnabled}
              className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-xl border border-[#d4d1c9] bg-[#faf9f6] px-3 py-1.5 text-left text-[11px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Crosshair className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
                Center scroll crosshair
              </span>
              <span className="text-[10px] font-medium text-[#525c66]">
                {crosshairEnabled ? 'On' : 'Off'}
              </span>
            </button>
            {onToggleRotationLocked && (
              <button
                type="button"
                onClick={() => onToggleRotationLocked(!rotationLocked)}
                aria-pressed={rotationLocked}
                className="flex min-h-[36px] w-full items-center justify-between gap-2 rounded-xl border border-[#d4d1c9] bg-[#faf9f6] px-3 py-1.5 text-left text-[11px] font-semibold text-[#1a2026] hover:bg-[#eef4f6]"
              >
                <span className="inline-flex items-center gap-1.5">
                  {rotationLocked ? (
                    <Lock className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
                  )}
                  {rotationLocked ? 'Steady (North-locked)' : 'Free rotate enabled'}
                </span>
                <span className="text-[10px] font-medium text-[#525c66]">
                  {rotationLocked ? 'Allow rotation' : 'Lock north'}
                </span>
              </button>
            )}
            {onOpenSetupWizard && (
              <button
                type="button"
                onClick={() => {
                  setToolPickerOpen(false);
                  onOpenSetupWizard();
                }}
                className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#1f4e5f]/30 bg-white px-3 text-[11px] font-semibold text-[#173c4a] hover:bg-[#eef4f6]"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Run first-time setup wizard
              </button>
            )}
          </div>
        </div>
      )}

      {/* Long-term Saved Bookmarks popover */}
      {bookmarksOpen && (
        <div
          role="dialog"
          aria-label="Saved bookmarks"
          className={`absolute ${leftPopoverPosClass} z-20 flex max-h-[calc(100%-5rem)] w-[min(320px,calc(100%-4.75rem))] flex-col space-y-2.5 overflow-hidden rounded-2xl border border-[#c8c5bc] bg-white/98 p-3.5 text-xs shadow-lg backdrop-blur-sm`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-[#1a2026]">Saved bookmarks ({bookmarks.length})</p>
              <p className="mt-0.5 text-[10.5px] leading-snug text-[#525c66]">
                Pin counties, coordinates, airports, ports, or radius spots for one-tap return.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBookmarksOpen(false)}
              aria-label="Close saved bookmarks"
              className="-mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#525c66] hover:bg-[#f4f3ef] hover:text-[#1a2026]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {onAddBookmark && (
            <button
              type="button"
              onClick={() => {
                const c = mapRef.current?.getCenter();
                if (!c) return;
                const zoom = Number((mapRef.current?.getZoom() ?? 7).toFixed(1));
                onAddBookmark({
                  label: `View ${c.lat.toFixed(3)}, ${c.lng.toFixed(3)}`,
                  kind: 'point',
                  lat: c.lat,
                  lng: c.lng,
                  zoom,
                  subtitle: `Saved map view (z${zoom})`,
                });
                setBookmarkFeedback('Saved current map view.');
              }}
              className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#1f4e5f] px-3 text-[11px] font-semibold text-white hover:bg-[#173c4a]"
            >
              <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Bookmark current map view
            </button>
          )}

          <div className="flex flex-wrap gap-1">
            {(
              [
                {id: 'all', label: 'All'},
                {id: 'county', label: 'Counties'},
                {id: 'airport', label: 'Airports'},
                {id: 'water', label: 'Ports'},
                {id: 'radius', label: 'Radius'},
                {id: 'point', label: 'Points'},
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setBookmarkFilter(f.id)}
                aria-pressed={bookmarkFilter === f.id}
                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                  bookmarkFilter === f.id
                    ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                    : 'border-[#d4d1c9] bg-white text-[#39444f] hover:bg-[#eef4f6]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {filteredBookmarks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#d4d1c9] bg-[#faf9f6] p-3 text-center text-[11px] text-[#525c66]">
                {bookmarks.length === 0 ? (
                  <>
                    No bookmarks yet. Select any county, port, airport, or coordinate and tap{' '}
                    <strong className="font-semibold text-[#1a2026]">Save</strong>.
                  </>
                ) : (
                  'No bookmarks match this filter.'
                )}
              </p>
            ) : (
              filteredBookmarks.map((bm) => {
                const isEditing = editingBookmarkId === bm.id;
                return (
                  <div
                    key={bm.id}
                    className="rounded-xl border border-[#e4e1d9] bg-[#faf9f6] px-2.5 py-2"
                  >
                    {isEditing ? (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={editingLabel}
                          onChange={(e) => setEditingLabel(e.target.value)}
                          placeholder="Custom name"
                          aria-label="Bookmark name"
                          className="min-h-[30px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2 text-[11px] text-[#1a2026] focus:border-[#1f4e5f] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={editingTag}
                          onChange={(e) => setEditingTag(e.target.value)}
                          placeholder="Optional folder / tag (e.g., Home, Yard)"
                          aria-label="Bookmark tag"
                          className="min-h-[28px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2 text-[10.5px] text-[#1a2026] focus:border-[#1f4e5f] focus:outline-none"
                        />
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const nextLabel = editingLabel.trim() || bm.label;
                              onUpdateBookmark?.(bm.id, {
                                label: nextLabel,
                                tag: editingTag.trim(),
                              });
                              setEditingBookmarkId(null);
                              setBookmarkFeedback('Updated bookmark.');
                            }}
                            className="inline-flex min-h-[26px] flex-1 items-center justify-center rounded-lg bg-[#1f4e5f] px-2 text-[10.5px] font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingBookmarkId(null)}
                            className="inline-flex min-h-[26px] items-center justify-center rounded-lg border border-[#c8c5bc] bg-white px-2 text-[10.5px] font-semibold text-[#39444f]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToBookmark?.(bm);
                            setBookmarksOpen(false);
                          }}
                          className="min-w-0 flex-1 text-left hover:opacity-80"
                        >
                          <p className="truncate text-[11.5px] font-semibold text-[#1a2026]">
                            {bm.label}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[10px] text-[#525c66] tabular-nums">
                            {bm.lat.toFixed(4)}, {bm.lng.toFixed(4)}
                            {bm.tag ? ` · #${bm.tag}` : ''}
                            {bm.subtitle ? ` · ${bm.subtitle}` : ''}
                          </p>
                        </button>
                        {onUpdateBookmark && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBookmarkId(bm.id);
                              setEditingLabel(bm.label);
                              setEditingTag(bm.tag ?? '');
                            }}
                            aria-label={`Rename bookmark ${bm.label}`}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#1f4e5f] hover:bg-[#eef4f6]"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                        {onRemoveBookmark && (
                          <button
                            type="button"
                            onClick={() => onRemoveBookmark(bm.id)}
                            aria-label={`Remove bookmark ${bm.label}`}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#6f2916] hover:bg-[#f9e5df]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {bookmarkFeedback && (
            <p role="status" className="text-[10.5px] font-medium text-[#173c4a]">
              {bookmarkFeedback}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#e4e1d9] pt-2">
            <button
              type="button"
              disabled={bookmarks.length === 0}
              onClick={handleExportBookmarks}
              className="inline-flex min-h-[30px] flex-1 items-center justify-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2 text-[10.5px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef] disabled:opacity-45"
            >
              <Download className="h-3 w-3 shrink-0" aria-hidden="true" />
              Export
            </button>
            <button
              type="button"
              onClick={() => bookmarkImportRef.current?.click()}
              className="inline-flex min-h-[30px] flex-1 items-center justify-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2 text-[10.5px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
            >
              <Upload className="h-3 w-3 shrink-0" aria-hidden="true" />
              Import
            </button>
            {onClearBookmarks && bookmarks.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearBookmarks();
                  setBookmarkFeedback('Cleared all bookmarks.');
                }}
                className="inline-flex min-h-[30px] items-center justify-center rounded-lg border border-[#b54224]/35 bg-[#fdf3f0] px-2 text-[10.5px] font-semibold text-[#6f2916] hover:bg-[#f9e5df]"
              >
                Clear
              </button>
            )}
            <input
              ref={bookmarkImportRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportBookmarksFile(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      )}

      {/* Offline Latitude / Longitude Finder popover */}
      {finderOpen && (
        <div
          role="dialog"
          aria-label="Offline latitude, longitude, and Texas city or ZIP finder"
          className={`absolute ${leftPopoverPosClass} z-20 max-h-[calc(100%-5rem)] w-[min(312px,calc(100%-4.75rem))] space-y-2.5 overflow-y-auto rounded-2xl border border-[#c8c5bc] bg-white/98 p-3.5 text-xs shadow-lg backdrop-blur-sm`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-[#1a2026]">Find by city, ZIP, or coords</p>
              <p className="mt-0.5 text-[10.5px] leading-snug text-[#525c66]">
                Switch between City and ZIP code below, or paste DD/DMS/DDM coordinates.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFinderOpen(false);
                setFinderPicking(false);
              }}
              aria-label="Close coordinate finder"
              className="-mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#525c66] hover:bg-[#f4f3ef] hover:text-[#1a2026]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <fieldset className="grid grid-cols-2 gap-1.5">
            <legend className="sr-only">Search by city or ZIP code</legend>
            {(
              [
                {id: 'city', label: 'City'},
                {id: 'zip', label: 'ZIP code'},
              ] as const
            ).map((opt) => {
              const active = finderSearchMode === opt.id;
              return (
                <label
                  key={opt.id}
                  className={`flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#173c4a]'
                      : 'border-[#c8c5bc] bg-white text-[#39444f] hover:bg-[#f4f3ef]'
                  }`}
                >
                  <input
                    type="radio"
                    name="finder-search-mode"
                    value={opt.id}
                    checked={active}
                    onChange={() => {
                      setFinderSearchMode(opt.id);
                      setFinderError(null);
                      setFinderInput('');
                      window.setTimeout(() => finderInputRef.current?.focus(), 0);
                    }}
                    className="h-3.5 w-3.5 accent-[#1f4e5f]"
                  />
                  {opt.label}
                </label>
              );
            })}
          </fieldset>

          <div className="flex gap-1.5">
            <input
              ref={finderInputRef}
              type="text"
              inputMode={finderSearchMode === 'zip' ? 'numeric' : 'text'}
              value={finderInput}
              onChange={(e) => {
                setFinderInput(e.target.value);
                if (finderError) setFinderError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleFindCoordinates();
              }}
              placeholder={
                finderSearchMode === 'zip'
                  ? '75201, 78701, or lat, lng'
                  : 'Austin, Plano, or 32.77, -96.79'
              }
              aria-label={
                finderSearchMode === 'zip'
                  ? 'ZIP code or coordinates input'
                  : 'City, county, or coordinates input'
              }
              className="min-h-[36px] min-w-0 flex-1 rounded-xl border border-[#c8c5bc] bg-[#faf9f6] px-2.5 font-mono text-[11px] text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleFindCoordinates}
              className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-xl bg-[#1f4e5f] px-3 text-[11px] font-semibold text-white hover:bg-[#173c4a]"
            >
              Go
            </button>
          </div>

          {(finderPlaceMatches.length > 0 || finderCountyMatches.length > 0) &&
            !parseCoordinateInput(finderInput) && (
              <div className="max-h-48 space-y-1 overflow-y-auto">
                {finderPlaceMatches.map(({place, matchedZip}) => (
                  <button
                    key={`${place.city}-${matchedZip ?? 'city'}`}
                    type="button"
                    onClick={() => {
                      setFinderError(null);
                      setFinderInput(matchedZip ? `${place.city} ${matchedZip}` : place.city);
                      setFinderTarget({
                        lat: place.lat,
                        lng: place.lng,
                        format: matchedZip ? `${place.city} ${matchedZip}` : `${place.city}, TX`,
                      });
                      const map = mapRef.current;
                      if (map) {
                        const targetZoom =
                          finderZoomMode === 'keep'
                            ? map.getZoom()
                            : Math.max(place.zoom, finderZoomMode);
                        map.flyTo({center: [place.lng, place.lat], zoom: targetZoom, duration: 420});
                      }
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#e4e1d9] bg-[#faf9f6] px-2.5 py-1.5 text-left text-[11px] text-[#1a2026] hover:bg-[#eef4f6]"
                  >
                    <span className="truncate font-semibold">
                      {place.city}, TX{matchedZip ? ` · ${matchedZip}` : ''}
                    </span>
                    <span className="shrink-0 text-[10px] text-[#525c66]">
                      {place.county} Co.
                    </span>
                  </button>
                ))}
                {finderCountyMatches.map((c) => (
                  <button
                    key={`county-${c.geoid}`}
                    type="button"
                    onClick={() => {
                      setFinderError(null);
                      setFinderOpen(false);
                      const entry = layerData.county_lines;
                      onSelectFeature({
                        layerId: 'county_lines',
                        layerLabel: 'County lines',
                        attribution:
                          entry?.pack.attribution ?? 'U.S. Census Bureau, TIGER/Line (via TIGERweb)',
                        packName: entry?.pack.name ?? 'us-counties',
                        geometryType: 'Polygon',
                        properties: c.properties,
                        lngLat: [c.lng, c.lat],
                      });
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#1f4e5f]/25 bg-[#eef4f6]/75 px-2.5 py-1.5 text-left text-[11px] text-[#173c4a] hover:bg-[#eef4f6]"
                  >
                    <span className="truncate font-semibold">
                      {c.name} County{c.stateAbbr ? `, ${c.stateAbbr}` : ''}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-[#525c66]">
                      FIPS {c.geoid}
                    </span>
                  </button>
                ))}
              </div>
            )}

          {finderError && (
            <p role="alert" className="text-[10.5px] leading-snug text-[#6f2916]">
              {finderError}
            </p>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-medium text-[#525c66]">Zoom on jump</span>
            <div className="flex overflow-hidden rounded-lg border border-[#c8c5bc] bg-white text-[10px] font-semibold">
              {(
                [
                  {val: 'keep', label: 'Keep'},
                  {val: 11, label: 'City'},
                  {val: 14, label: 'Close'},
                ] as const
              ).map((opt) => (
                <button
                  key={String(opt.val)}
                  type="button"
                  onClick={() => setFinderZoomMode(opt.val)}
                  aria-pressed={finderZoomMode === opt.val}
                  className={`min-h-[24px] px-2 ${
                    finderZoomMode === opt.val ? 'bg-[#1f4e5f] text-white' : 'text-[#39444f]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onCancelMode();
                setRadiusPicking(false);
                setFinderPicking((p) => !p);
              }}
              aria-pressed={finderPicking}
              className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-semibold transition-colors ${
                finderPicking
                  ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                  : 'border-[#c8c5bc] bg-white text-[#1a2026] hover:bg-[#f4f3ef]'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {finderPicking ? 'Tap map…' : 'Pick on map'}
            </button>
            <button
              type="button"
              onClick={() => {
                const c = mapRef.current?.getCenter();
                if (!c) return;
                setFinderTarget({lat: c.lat, lng: c.lng, format: 'View center'});
                setFinderInput(formatCoordDD(c.lat, c.lng, 5));
                setFinderError(null);
                setFinderPicking(false);
              }}
              className="inline-flex min-h-[34px] items-center justify-center rounded-xl border border-[#c8c5bc] bg-white px-2 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
            >
              View center
            </button>
          </div>

          {finderTarget && (
            <div className="space-y-2 rounded-xl border border-[#1f4e5f]/25 bg-[#eef4f6] p-2.5">
              <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[#173c4a]">
                <span>
                  Marked point{finderTarget.format ? ` · ${finderTarget.format}` : ''}
                  {finderTarget.swapped ? ' (swapped lng/lat)' : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFinderTarget(null);
                    setFinderError(null);
                  }}
                  className="underline underline-offset-2 hover:text-[#1a2026]"
                >
                  Clear
                </button>
              </div>

              {(
                [
                  {key: 'dd', label: 'DD', value: formatCoordDD(finderTarget.lat, finderTarget.lng, 5)},
                  {key: 'dms', label: 'DMS', value: formatCoordDMS(finderTarget.lat, finderTarget.lng)},
                  {key: 'geojson', label: '[lng,lat]', value: formatCoordGeoJson(finderTarget.lat, finderTarget.lng, 5)},
                ] as const
              ).map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="mr-1.5 text-[9.5px] font-semibold uppercase text-[#525c66]">
                      {row.label}
                    </span>
                    <span className="truncate font-mono text-[10.5px] text-[#1a2026] tabular-nums">
                      {row.value}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyFinderFormat(row.key, row.value)}
                    aria-label={`Copy ${row.label} coordinates`}
                    className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-[#1f4e5f]/30 bg-white px-1.5 text-[10px] font-semibold text-[#1f4e5f] hover:bg-[#f4f3ef]"
                  >
                    {finderCopiedKey === row.key ? (
                      <Check className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3" aria-hidden="true" />
                    )}
                    {finderCopiedKey === row.key ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ))}

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onDropNoteRef.current(finderTarget.lng, finderTarget.lat);
                    setFinderOpen(false);
                  }}
                  className="inline-flex min-h-[30px] items-center justify-center gap-1 rounded-lg bg-[#1f4e5f] px-1.5 text-[10.5px] font-semibold text-white hover:bg-[#173c4a]"
                >
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Note
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRadiusCenter({lng: finderTarget.lng, lat: finderTarget.lat});
                    setRadiusOpen(true);
                    setFinderOpen(false);
                  }}
                  className="inline-flex min-h-[30px] items-center justify-center gap-1 rounded-lg border border-[#1f4e5f]/35 bg-white px-1.5 text-[10.5px] font-semibold text-[#173c4a] hover:bg-[#f4f3ef]"
                >
                  <CircleDot className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Radius
                </button>
                {onAddBookmark && (
                  <button
                    type="button"
                    onClick={() => {
                      onAddBookmark({
                        label: `${finderTarget.lat.toFixed(4)}, ${finderTarget.lng.toFixed(4)}`,
                        kind: 'point',
                        lat: finderTarget.lat,
                        lng: finderTarget.lng,
                        zoom: Math.max(10, Number((mapRef.current?.getZoom() ?? 10).toFixed(1))),
                        subtitle: finderTarget.format ? `${finderTarget.format} point` : 'Coordinate',
                      });
                      setFinderCopiedKey('saved');
                      window.setTimeout(() => setFinderCopiedKey(null), 1500);
                    }}
                    className="inline-flex min-h-[30px] items-center justify-center gap-1 rounded-lg border border-[#1f4e5f]/35 bg-white px-1.5 text-[10.5px] font-semibold text-[#173c4a] hover:bg-[#f4f3ef]"
                  >
                    {finderCopiedKey === 'saved' ? (
                      <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                    ) : (
                      <Bookmark className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    {finderCopiedKey === 'saved' ? 'Saved' : 'Save'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Compact thumb-friendly zoom & fit-bounds controls (NOT GPS, NOT routing) */}
      <div
        className="absolute right-3 top-3 z-10 flex flex-col gap-1.5"
        role="group"
        aria-label="Map view controls"
      >
        <div className="flex flex-col overflow-hidden rounded-xl border border-[#d4d1c9] bg-white/95 shadow-sm">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in"
            className="inline-flex h-11 w-11 items-center justify-center border-b border-[#e4e1d9] text-[#1a2026] transition-colors hover:bg-[#f4f3ef] active:bg-[#e7e4dc]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out"
            className="inline-flex h-11 w-11 items-center justify-center text-[#1a2026] transition-colors hover:bg-[#f4f3ef] active:bg-[#e7e4dc]"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          onClick={handleFitUS}
          aria-label="Fit view to the contiguous United States"
          title="View United States"
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#d4d1c9] bg-white/95 text-xs font-bold tracking-tight text-[#1f4e5f] shadow-sm transition-colors hover:bg-[#f4f3ef] active:bg-[#e7e4dc]"
        >
          US
        </button>
        <div
          role="radiogroup"
          aria-label="Search by ZIP code or city"
          className="flex flex-col overflow-hidden rounded-xl border border-[#d4d1c9] bg-white/95 shadow-sm"
        >
          <button
            type="button"
            role="radio"
            aria-checked={finderOpen && finderSearchMode === 'city'}
            aria-label="Search by city"
            title="Search by city"
            onClick={() => {
              closeAllPopovers();
              setFinderSearchMode('city');
              setFinderError(null);
              setFinderOpen(true);
              window.setTimeout(() => finderInputRef.current?.focus(), 0);
            }}
            className={`inline-flex h-11 w-11 items-center justify-center border-b border-[#e4e1d9] text-[10.5px] font-bold tracking-tight transition-colors ${
              finderOpen && finderSearchMode === 'city'
                ? 'bg-[#1f4e5f] text-white'
                : 'text-[#1f4e5f] hover:bg-[#f4f3ef] active:bg-[#e7e4dc]'
            }`}
          >
            City
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={finderOpen && finderSearchMode === 'zip'}
            aria-label="Search by ZIP code"
            title="Search by ZIP code"
            onClick={() => {
              closeAllPopovers();
              setFinderSearchMode('zip');
              setFinderError(null);
              setFinderOpen(true);
              window.setTimeout(() => finderInputRef.current?.focus(), 0);
            }}
            className={`inline-flex h-11 w-11 items-center justify-center text-[10.5px] font-bold tracking-tight transition-colors ${
              finderOpen && finderSearchMode === 'zip'
                ? 'bg-[#1f4e5f] text-white'
                : 'text-[#1f4e5f] hover:bg-[#f4f3ef] active:bg-[#e7e4dc]'
            }`}
          >
            ZIP
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = !radiusOpen;
            closeAllPopovers();
            setRadiusOpen(next);
          }}
          aria-expanded={radiusOpen}
          aria-label="Open distance radius tool"
          title="Distance radius tool (offline)"
          className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border shadow-sm transition-colors ${
            radiusOpen || radiusCenter
              ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
              : 'border-[#d4d1c9] bg-white/95 text-[#1f4e5f] hover:bg-[#f4f3ef] active:bg-[#e7e4dc]'
          }`}
        >
          <CircleDot className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => {
            const next = !exportOpen;
            closeAllPopovers();
            setExportStatus(null);
            setExportOpen(next);
          }}
          aria-expanded={exportOpen}
          aria-label="Download local area static map and setup backup"
          title="Download offline map, bundle, or setup backup"
          className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border shadow-sm transition-colors ${
            exportOpen
              ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
              : 'border-[#d4d1c9] bg-white/95 text-[#1f4e5f] hover:bg-[#f4f3ef] active:bg-[#e7e4dc]'
          }`}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Offline geodesic radius tool popover */}
      {radiusOpen && (
        <div
          role="dialog"
          aria-label="Offline distance radius tool"
          className="absolute right-16 top-3 z-20 w-[276px] space-y-2.5 rounded-2xl border border-[#c8c5bc] bg-white/98 p-3.5 text-xs shadow-lg backdrop-blur-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-[#1a2026]">Radius tool</p>
              <p className="mt-0.5 text-[11px] leading-snug text-[#525c66]">
                Draw offline distance rings from any point on the map.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRadiusOpen(false)}
              aria-label="Close radius tool"
              className="-mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#525c66] hover:bg-[#f4f3ef] hover:text-[#1a2026]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                onCancelMode();
                setRadiusPicking((p) => !p);
              }}
              aria-pressed={radiusPicking}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border px-2 text-[11px] font-semibold transition-colors ${
                radiusPicking
                  ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                  : 'border-[#c8c5bc] bg-white text-[#1a2026] hover:bg-[#f4f3ef]'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {radiusPicking ? 'Tap map…' : 'Tap center'}
            </button>
            <button
              type="button"
              onClick={() => {
                const c = mapRef.current?.getCenter();
                if (c) setRadiusCenter({lng: c.lng, lat: c.lat});
                setRadiusPicking(false);
              }}
              className="inline-flex min-h-[36px] items-center justify-center rounded-xl border border-[#c8c5bc] bg-white px-2 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
            >
              Use view center
            </button>
          </div>

          {/* Quick city anchors */}
          <div className="flex flex-wrap gap-1">
            {[
              {label: 'DFW', lng: -96.95, lat: 32.78},
              {label: 'Houston', lng: -95.37, lat: 29.76},
              {label: 'Austin', lng: -97.74, lat: 30.27},
              {label: 'San Antonio', lng: -98.49, lat: 29.42},
              {label: 'El Paso', lng: -106.49, lat: 31.76},
            ].map((city) => (
              <button
                key={city.label}
                type="button"
                onClick={() => {
                  setRadiusCenter({lng: city.lng, lat: city.lat});
                  mapRef.current?.flyTo({center: [city.lng, city.lat], zoom: Math.max(mapRef.current.getZoom(), 7), duration: 280});
                }}
                className="rounded-md border border-[#d4d1c9] bg-[#faf9f6] px-2 py-1 text-[10px] font-semibold text-[#1f4e5f] hover:bg-[#eef4f6]"
              >
                {city.label}
              </button>
            ))}
          </div>

          {/* Distance slider + presets + unit toggle */}
          <div className="space-y-1.5 rounded-xl border border-[#e4e1d9] bg-[#faf9f6] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-bold text-[#1a2026] tabular-nums">
                {formatRadiusValue(radiusMiles, radiusUnit)}
              </span>
              <div className="flex overflow-hidden rounded-md border border-[#c8c5bc] bg-white text-[10px] font-semibold">
                {(['mi', 'km'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => {
                      setRadiusUnit(u);
                      onChangeUnit?.(u);
                    }}
                    aria-pressed={radiusUnit === u}
                    className={`min-h-[24px] px-2 ${
                      radiusUnit === u ? 'bg-[#1f4e5f] text-white' : 'text-[#39444f]'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="range"
              min={1}
              max={500}
              value={Math.min(500, Math.max(1, Math.round(radiusMiles)))}
              onChange={(e) => setRadiusMiles(Number(e.target.value))}
              aria-label="Radius distance in miles"
              className="w-full accent-[#1f4e5f]"
            />

            <div className="grid grid-cols-6 gap-1">
              {RADIUS_PRESETS_MI.map((mi) => (
                <button
                  key={mi}
                  type="button"
                  onClick={() => setRadiusMiles(mi)}
                  className={`min-h-[26px] rounded-md border text-[10px] font-semibold tabular-nums ${
                    Math.round(radiusMiles) === mi
                      ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#1f4e5f]'
                      : 'border-[#c8c5bc] bg-white text-[#39444f] hover:bg-[#f4f3ef]'
                  }`}
                >
                  {radiusUnit === 'km' ? Math.round(mi * KM_PER_MILE) : mi}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-[11px] text-[#39444f]">
            <input
              type="checkbox"
              checked={radiusConcentric}
              onChange={(e) => setRadiusConcentric(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[#1f4e5f]"
            />
            Show 3 concentric rings (0.5×, 1×, 1.5×)
          </label>

          {radiusCenter && (
            <div className="space-y-1.5 rounded-lg border border-[#1f4e5f]/25 bg-[#eef4f6] px-2.5 py-2 text-[11px] text-[#173c4a]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono tabular-nums">
                  {radiusCenter.lat.toFixed(2)}, {radiusCenter.lng.toFixed(2)} · {notesInRadius} note
                  {notesInRadius === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setRadiusCenter(null);
                    setRadiusPicking(false);
                  }}
                  className="font-semibold underline underline-offset-2 hover:text-[#1a2026]"
                >
                  Clear
                </button>
              </div>
              {onAddBookmark && (
                <button
                  type="button"
                  onClick={() =>
                    onAddBookmark({
                      label: `Radius ${formatRadiusValue(radiusMiles, radiusUnit)}`,
                      kind: 'radius',
                      lat: radiusCenter.lat,
                      lng: radiusCenter.lng,
                      radiusMiles,
                      subtitle: `Radius center (${formatRadiusValue(radiusMiles, radiusUnit)})`,
                    })
                  }
                  className="inline-flex min-h-[28px] w-full items-center justify-center gap-1 rounded-lg border border-[#1f4e5f]/30 bg-white px-2 text-[10.5px] font-semibold text-[#173c4a] hover:bg-[#f4f3ef]"
                >
                  <Bookmark className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Save radius center to bookmarks
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Offline local-area static map export popover */}
      {exportOpen && (
        <div
          role="dialog"
          aria-label="Offline local map download options"
          className="absolute right-16 top-3 z-20 w-[290px] max-h-[82dvh] space-y-2.5 overflow-y-auto rounded-2xl border border-[#c8c5bc] bg-white/98 p-3.5 text-xs shadow-lg backdrop-blur-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-[#1a2026]">Offline local map downloads</p>
              <p className="mt-0.5 text-[11px] leading-snug text-[#525c66]">
                Choose an area scope, image options, and offline export format.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setExportOpen(false)}
              aria-label="Close download menu"
              className="-mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#525c66] hover:bg-[#f4f3ef] hover:text-[#1a2026]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Area scope presets */}
          <div className="space-y-1">
            <span className="text-[10.5px] font-semibold text-[#39444f]">Area scope</span>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#eceae3] p-0.5">
              {EXPORT_AREA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectExportPreset(preset.id)}
                  aria-pressed={exportPreset === preset.id}
                  className={`min-h-[28px] rounded-md px-1 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                    exportPreset === preset.id
                      ? 'bg-white text-[#1a2026] shadow-sm'
                      : 'text-[#525c66] hover:text-[#1a2026]'
                  }`}
                >
                  {preset.id === 'current' ? 'View' : preset.label}
                </button>
              ))}
            </div>
            <p className="text-[10px] leading-snug text-[#525c66]">
              PNG captures the current screen; GeoJSON/.gz/bundle use the selected scope.
            </p>
          </div>

          {/* PNG snapshot customization */}
          <div className="space-y-1.5 rounded-xl border border-[#e4e1d9] bg-[#faf9f6] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-semibold text-[#39444f]">PNG resolution</span>
              <div className="flex overflow-hidden rounded-md border border-[#c8c5bc] bg-white text-[10px] font-semibold">
                {([1, 2] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setPngScale(sc)}
                    aria-pressed={pngScale === sc}
                    className={`min-h-[24px] px-2 ${
                      pngScale === sc ? 'bg-[#1f4e5f] text-white' : 'text-[#39444f]'
                    }`}
                  >
                    {sc}×
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-[11px] text-[#39444f]">
              <input
                type="checkbox"
                checked={includeFrame}
                onChange={(e) => setIncludeFrame(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#1f4e5f]"
              />
              Include header &amp; attribution footer
            </label>
            <label className="flex items-center gap-2 text-[11px] text-[#39444f]">
              <input
                type="checkbox"
                checked={includeLabels}
                onChange={(e) => setIncludeLabels(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#1f4e5f]"
              />
              Include county labels
            </label>
          </div>

          {/* Download format buttons */}
          <div className="space-y-1.5">
            <button
              type="button"
              disabled={busyExport}
              onClick={handleDownloadStaticPng}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl bg-[#1f4e5f] px-3 text-xs font-semibold text-white hover:bg-[#173c4a] disabled:opacity-45"
            >
              <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              Download static PNG ({pngScale}×)
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={busyExport}
                onClick={() => void handleDownloadViewportGeoJson(false)}
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#c8c5bc] bg-white px-2 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef] disabled:opacity-45"
              >
                <FileJson className="h-3.5 w-3.5 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
                GeoJSON
              </button>
              <button
                type="button"
                disabled={busyExport}
                onClick={() => void handleDownloadViewportGeoJson(true)}
                className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#c8c5bc] bg-white px-2 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef] disabled:opacity-45"
              >
                <Archive className="h-3.5 w-3.5 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
                GeoJSON .gz
              </button>
            </div>
            <button
              type="button"
              disabled={busyExport}
              onClick={handleDownloadOfflineBundle}
              className="inline-flex min-h-[36px] w-full items-center justify-center gap-2 rounded-xl border border-[#1f4e5f]/35 bg-[#eef4f6] px-3 text-[11px] font-semibold text-[#173c4a] hover:bg-[#e1ecef] disabled:opacity-45"
            >
              <Package className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Full offline bundle (.json)
            </button>
            {(onDownloadSetupBackup || onImportSetupBackup) && (
              <div className="grid grid-cols-2 gap-1.5 border-t border-[#e4e1d9] pt-2">
                {onDownloadSetupBackup && (
                  <button
                    type="button"
                    onClick={() => {
                      onDownloadSetupBackup();
                      setExportStatus('Saved setup & bookmarks backup (.json).');
                    }}
                    className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-[#1f4e5f]/35 bg-white px-2 text-[10.5px] font-semibold text-[#173c4a] hover:bg-[#eef4f6]"
                  >
                    <Download className="h-3 w-3 shrink-0" aria-hidden="true" />
                    Setup backup
                  </button>
                )}
                {onImportSetupBackup && (
                  <>
                    <button
                      type="button"
                      onClick={() => setupImportRef.current?.click()}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-[#c8c5bc] bg-white px-2 text-[10.5px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
                    >
                      <Upload className="h-3 w-3 shrink-0" aria-hidden="true" />
                      Restore setup
                    </button>
                    <input
                      ref={setupImportRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onImportSetupBackup(file);
                        e.target.value = '';
                      }}
                    />
                  </>
                )}
              </div>
            )}
          </div>

          {exportStatus && (
            <p
              role="status"
              className="rounded-lg border border-[#1f4e5f]/25 bg-[#eef4f6] px-2.5 py-1.5 text-[11px] font-medium text-[#173c4a]"
            >
              {exportStatus}
            </p>
          )}

          <p className="text-[10.5px] leading-snug text-[#525c66]">
            Offline snapshot from local device cache — bundle includes visible cleared layers,
            custom layers, notes, routes, EV stats &amp; expansion slots. No external basemap tiles
            or blocked layers.
          </p>
        </div>
      )}
    </div>
  );
}
