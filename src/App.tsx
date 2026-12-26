import {onAuthStateChanged, signInWithPopup, signOut, type User} from 'firebase/auth';
import {BookOpen, ClipboardCheck, Layers, List, MapPin, Package, Settings, WifiOff, X} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {AccountMenu} from './components/AccountMenu';
import {FeatureInspector} from './components/FeatureInspector';
import {FieldPanel} from './components/FieldPanel';
import {LayersPanel} from './components/LayersPanel';
import {LegendPanel} from './components/LegendPanel';
import {MapCanvas} from './components/MapCanvas';
import {PacksPanel} from './components/PacksPanel';
import {PWAInstallButton} from './components/PWAInstallButton';
import {SettingsModal} from './components/SettingsModal';
import {SetupWizard, type StartPlaceSelection, type StartRegionId} from './components/SetupWizard';
import {SourcesPanel} from './components/SourcesPanel';
import {TestGuidePanel} from './components/TestGuidePanel';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {
  buildSetupBackupJson,
  createBookmark,
  findMatchingBookmark,
  hasCompletedOnboarding,
  loadBookmarks,
  loadCrosshairEnabled,
  loadPreferredUnit,
  loadRotationLocked,
  parseSetupBackupJson,
  saveBookmarks,
  saveCrosshairEnabled,
  savePreferredUnit,
  saveRotationLocked,
  setOnboardingCompleted,
  type BookmarkItem,
  type BookmarkKind,
} from './lib/bookmarks';
import {getCountyBriefLinks, getCountyCenterCoords} from './lib/countyLinks';
import {
  deleteCachedApiLayer,
  fetchAndCacheApiLayer,
  loadAllCachedApiLayers,
  loadApiLayerMetas,
  type ApiLayerMeta,
} from './lib/apiConnector';
import {
  createCloudNote,
  createCloudRoute,
  deleteCloudBookmark,
  deleteCloudNote,
  deleteCloudRoute,
  ensureUserAccount,
  loadCloudFieldData,
  saveCloudBookmark,
  saveCloudEvStats,
  saveCloudSettings,
  updateCloudBookmark,
  updateCloudRouteVisible,
} from './lib/cloudSync';
import {
  createExpansionSlot,
  loadExpansionSlots,
  saveExpansionSlots,
  type ExpansionSlot,
} from './lib/expansionSlots';
import {auth, googleProvider} from './lib/firebase';
import {
  createId,
  loadEvClicker,
  loadFieldNotes,
  loadSavedRoutes,
  MAX_ROUTE_WAYPOINTS,
  saveEvClicker,
  saveFieldNotes,
  saveSavedRoutes,
  todayKey,
  type EvClickerState,
  type FieldNote,
  type MapInteractionMode,
  type RouteWaypoint,
  type SavedRouteOverlay,
} from './lib/fieldTools';
import {isLayerClearedInRegistry, LAYER_REGISTRY} from './lib/layerRegistry';
import {
  buildSyntheticUploadPack,
  deleteCachedUploadedLayer,
  loadAllCachedUploadedLayers,
  parseAndCacheUploadedMap,
  saveUploadedLayerMetas,
  type UploadedLayerMeta,
} from './lib/mapUploads';
import {
  BUNDLED_US_AIRPORTS_MANIFEST_URL,
  BUNDLED_US_COUNTIES_MANIFEST_URL,
  BUNDLED_US_DOCKS_MANIFEST_URL,
  BUNDLED_US_FREIGHT_MANIFEST_URL,
  BUNDLED_US_HARBORS_MANIFEST_URL,
  BUNDLED_US_RAILS_MANIFEST_URL,
  deleteInstalledPack,
  getPackStorageStatus,
  installPackFromLocalFiles,
  installPackFromUrl,
  isSecureOfflineCapable,
  isUsAirportsDismissed,
  isUsCountiesDismissed,
  isUsDocksDismissed,
  isUsFreightDismissed,
  isUsHarborsDismissed,
  isUsRailsDismissed,
  loadAllCachedPackData,
  loadInstalledPackRecords,
  requestPersistentStorage,
  STORAGE_KEY_VISIBILITY,
} from './lib/packEngine';
import {
  applyPreferencesToDocument,
  loadPreferences,
  savePreferences,
  type AppPreferences,
} from './lib/preferences';
import {STORAGE_KEY_TESTS} from './lib/testChecklist';
import {loadUserUnlocks, saveUserUnlocks, type UserLayerUnlock} from './lib/unlocks';
import type {
  GeoJSONFeatureCollection,
  InspectedFeature,
  InstalledPackRecord,
  PackStorageStatus,
  TestResultStatus,
  TestStepState,
} from './lib/types';

type TabId = 'layers' | 'notes' | 'legend' | 'sources' | 'packs' | 'tests';

const DEFAULT_VISIBILITY: Record<string, boolean> = Object.fromEntries(
  LAYER_REGISTRY.map((l) => [l.id, l.defaultVisible]),
);

function loadPersistedVisibility(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VISIBILITY);
    if (!raw) return DEFAULT_VISIBILITY;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const next: Record<string, boolean> = {...DEFAULT_VISIBILITY};
    for (const layer of LAYER_REGISTRY) {
      if (isLayerClearedInRegistry(layer.id) && typeof parsed[layer.id] === 'boolean') {
        next[layer.id] = parsed[layer.id] as boolean;
      } else {
        // Hard rule: never allow persisted state to enable blocked, pending, or unavailable layers
        next[layer.id] = false;
      }
    }
    return next;
  } catch {
    return DEFAULT_VISIBILITY;
  }
}

function loadPersistedTests(): Record<string, TestStepState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TESTS);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, TestStepState>;
  } catch {
    return {};
  }
}

const TAB_ITEMS: Array<{id: TabId; label: string; icon: typeof Layers}> = [
  {id: 'layers', label: 'Layers', icon: Layers},
  {id: 'notes', label: 'Notes', icon: MapPin},
  {id: 'legend', label: 'Legend', icon: List},
  {id: 'sources', label: 'Sources', icon: BookOpen},
  {id: 'packs', label: 'Packs', icon: Package},
  {id: 'tests', label: 'Tests', icon: ClipboardCheck},
];

const TAB_TITLES: Record<TabId, string> = {
  layers: 'Layers',
  notes: 'Notes, routes & EV',
  legend: 'Legend',
  sources: 'Sources directory',
  packs: 'Offline packs',
  tests: 'Browser test steps',
};

export default function App() {
  const isOnline = useOnlineStatus();

  const [desktopTab, setDesktopTab] = useState<TabId>('layers');
  const [mobileSheetTab, setMobileSheetTab] = useState<TabId | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [preferences, setPreferences] = useState<AppPreferences>(loadPreferences);
  const [preselectedApiLayerId, setPreselectedApiLayerId] = useState<string | null>(null);
  const [preselectedUploadLayerId, setPreselectedUploadLayerId] = useState<string | null>(null);

  const [visibility, setVisibility] = useState<Record<string, boolean>>(loadPersistedVisibility);
  const [installedPacks, setInstalledPacks] = useState<InstalledPackRecord[]>([]);
  const [layerData, setLayerData] = useState<
    Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}>
  >({});
  const [unlocks, setUnlocks] = useState<Record<string, UserLayerUnlock>>(loadUserUnlocks);
  const [apiMetas, setApiMetas] = useState<Record<string, ApiLayerMeta>>(loadApiLayerMetas);
  const [apiLayerData, setApiLayerData] = useState<
    Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}>
  >({});
  const [uploadedMetas, setUploadedMetas] = useState<UploadedLayerMeta[]>([]);
  const [uploadedLayerData, setUploadedLayerData] = useState<
    Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}>
  >({});
  const [fitBboxTarget, setFitBboxTarget] = useState<{
    bbox: [number, number, number, number];
    seq: number;
  } | null>(null);
  const [selectedFeature, setSelectedFeature] = useState<InspectedFeature | null>(null);

  const [storageStatus, setStorageStatus] = useState<PackStorageStatus>({
    secureContext: typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false,
    hasCacheStorage: typeof window !== 'undefined' && 'caches' in window,
    hasCryptoSubtle:
      typeof window !== 'undefined' && 'crypto' in window && Boolean(window.crypto?.subtle),
    hasServiceWorker: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    hasDecompressionStream: typeof DecompressionStream !== 'undefined',
    storageSupported: false,
    persisted: null,
    usageBytes: null,
    quotaBytes: null,
  });

  const [busyPackAction, setBusyPackAction] = useState(false);
  const [packFeedback, setPackFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const [testResults, setTestResults] = useState<Record<string, TestStepState>>(loadPersistedTests);

  // Local field tools (notes, manual route overlays, EV clicker)
  const [mapMode, setMapMode] = useState<MapInteractionMode>('inspect');
  const [fieldNotes, setFieldNotes] = useState<FieldNote[]>(loadFieldNotes);
  const [pendingNoteCoords, setPendingNoteCoords] = useState<{lng: number; lat: number} | null>(
    null,
  );
  const [savedRoutes, setSavedRoutes] = useState<SavedRouteOverlay[]>(loadSavedRoutes);
  const [draftWaypoints, setDraftWaypoints] = useState<RouteWaypoint[]>([]);
  const [evClicker, setEvClicker] = useState<EvClickerState>(loadEvClicker);
  const [expansionSlots, setExpansionSlots] = useState<ExpansionSlot[]>(loadExpansionSlots);
  const [focusTarget, setFocusTarget] = useState<{lng: number; lat: number; seq: number} | null>(
    null,
  );
  const [externalCountyAction, setExternalCountyAction] = useState<
    | {type: 'recenter'; geoid: string; seq: number}
    | {type: 'radius'; lng: number; lat: number; seq: number}
    | {type: 'open_downloads'; seq: number}
    | {type: 'fit_us'; seq: number}
    | {type: 'fit_tx'; seq: number}
    | {type: 'fit_dfw'; seq: number}
    | {type: 'fly_to'; lng: number; lat: number; zoom: number; seq: number}
    | null
  >(null);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(loadBookmarks);
  const [rotationLocked, setRotationLocked] = useState<boolean>(loadRotationLocked);
  const [preferredUnit, setPreferredUnit] = useState<'mi' | 'km'>(loadPreferredUnit);
  const [crosshairEnabled, setCrosshairEnabled] = useState<boolean>(loadCrosshairEnabled);
  const [wizardOpen, setWizardOpen] = useState<boolean>(() => !hasCompletedOnboarding());
  const [fieldFeedback, setFieldFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  // Firebase Google Auth state (optional — offline map always works without signing in)
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [syncState, setSyncState] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const evSyncTimerRef = useRef<number | null>(null);
  const settingsSyncTimerRef = useRef<number | null>(null);
  const skipNextSettingsSyncRef = useRef(false);
  const bookmarksRef = useRef<BookmarkItem[]>(bookmarks);

  const refreshStorage = useCallback(async () => {
    const status = await getPackStorageStatus();
    setStorageStatus(status);
  }, []);

  const hydrateFromCache = useCallback(async (records: InstalledPackRecord[]) => {
    const unlockedIds = new Set(Object.keys(loadUserUnlocks()));
    const {dataByLayer} = await loadAllCachedPackData(records, unlockedIds);
    setLayerData(dataByLayer);
    return dataByLayer;
  }, []);

  // Boot: read existing installed packs from Cache Storage + localStorage;
  // on first load (never dismissed), automatically verify & install the bundled core pack.
  useEffect(() => {
    let cancelled = false;

    async function boot() {
      const existing = loadInstalledPackRecords();
      if (!cancelled) setInstalledPacks(existing);

      await hydrateFromCache(existing);
      const cachedApi = await loadAllCachedApiLayers();
      const cachedUploads = await loadAllCachedUploadedLayers();
      if (!cancelled) {
        const mappedApi: Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}> = {};
        for (const [k, v] of Object.entries(cachedApi.entries)) {
          mappedApi[k] = {fc: v.fc, pack: v.pack};
        }
        setApiLayerData(mappedApi);
        setUploadedMetas(cachedUploads.metas);
        setUploadedLayerData(cachedUploads.dataByLayer);
      }
      await refreshStorage();

      // Auto-install all 6 nationwide public-domain packs:
      // U.S. counties (3,144), mainline railroads (14,848), FHWA freight (12,989),
      // FAA airports (13,339), USACE principal ports (150), and shipping docks (9,962).
      const hasUsCounties = existing.some(
        (p) => p.packId === 'us-counties' || p.packId === 'us-counties-gz',
      );
      const hasUsRails = existing.some(
        (p) => p.packId === 'us-rails' || p.packId === 'us-rails-gz',
      );
      const hasUsFreight = existing.some(
        (p) => p.packId === 'us-freight' || p.packId === 'us-freight-gz',
      );
      const hasUsAirports = existing.some(
        (p) => p.packId === 'us-airports' || p.packId === 'us-airports-gz',
      );
      const hasUsHarbors = existing.some(
        (p) => p.packId === 'us-harbors' || p.packId === 'us-harbors-gz',
      );
      const hasUsDocks = existing.some(
        (p) => p.packId === 'us-docks' || p.packId === 'us-docks-gz',
      );
      const shouldInstallUsCounties = !hasUsCounties && !isUsCountiesDismissed();
      const shouldInstallUsRails = !hasUsRails && !isUsRailsDismissed();
      const shouldInstallUsFreight = !hasUsFreight && !isUsFreightDismissed();
      const shouldInstallUsAirports = !hasUsAirports && !isUsAirportsDismissed();
      const shouldInstallUsHarbors = !hasUsHarbors && !isUsHarborsDismissed();
      const shouldInstallUsDocks = !hasUsDocks && !isUsDocksDismissed();

      if (
        (shouldInstallUsCounties ||
          shouldInstallUsRails ||
          shouldInstallUsFreight ||
          shouldInstallUsAirports ||
          shouldInstallUsHarbors ||
          shouldInstallUsDocks) &&
        isSecureOfflineCapable()
      ) {
        try {
          if (!cancelled) setBusyPackAction(true);
          if (shouldInstallUsCounties) {
            await installPackFromUrl(BUNDLED_US_COUNTIES_MANIFEST_URL, 'bundled');
          }
          if (shouldInstallUsRails) {
            await installPackFromUrl(BUNDLED_US_RAILS_MANIFEST_URL, 'bundled');
          }
          if (shouldInstallUsFreight) {
            await installPackFromUrl(BUNDLED_US_FREIGHT_MANIFEST_URL, 'bundled');
          }
          if (shouldInstallUsAirports) {
            await installPackFromUrl(BUNDLED_US_AIRPORTS_MANIFEST_URL, 'bundled');
          }
          if (shouldInstallUsHarbors) {
            await installPackFromUrl(BUNDLED_US_HARBORS_MANIFEST_URL, 'bundled');
          }
          if (shouldInstallUsDocks) {
            await installPackFromUrl(BUNDLED_US_DOCKS_MANIFEST_URL, 'bundled');
          }
          if (!cancelled) {
            const updated = loadInstalledPackRecords();
            setInstalledPacks(updated);
            await hydrateFromCache(updated);
            await refreshStorage();
            setPackFeedback({
              kind: 'success',
              message: `Verified and installed nationwide U.S. counties, railroads, freight, airports, harbors & docks packs (${updated.length} installed).`,
            });
          }
        } catch (err) {
          if (!cancelled) {
            setPackFeedback({
              kind: 'error',
              message:
                err instanceof Error ? err.message : 'Could not verify bundled U.S. packs.',
            });
          }
        } finally {
          if (!cancelled) setBusyPackAction(false);
        }
      }
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, [hydrateFromCache, refreshStorage]);

  // Persist layer visibility choices
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_VISIBILITY, JSON.stringify(visibility));
    } catch {
      // Ignore storage quota issues
    }
  }, [visibility]);

  // Close mobile sheet on Escape
  useEffect(() => {
    if (!mobileSheetTab) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !selectedFeature) {
        setMobileSheetTab(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSheetTab, selectedFeature]);

  // Persist unlock overrides
  useEffect(() => {
    saveUserUnlocks(unlocks);
  }, [unlocks]);

  // Apply and persist theme / colorblind / contrast preferences
  useEffect(() => {
    applyPreferencesToDocument(preferences);
    savePreferences(preferences);
  }, [preferences]);

  const handleOpenApiForLayer = useCallback((layerId: string) => {
    setPreselectedApiLayerId(layerId);
    setDesktopTab('packs');
    setMobileSheetTab('packs');
  }, []);

  const handleOpenUploadForLayer = useCallback((layerId: string) => {
    setPreselectedUploadLayerId(layerId);
    setDesktopTab('packs');
    setMobileSheetTab('packs');
  }, []);

  const combinedLayerData = {...layerData, ...apiLayerData, ...uploadedLayerData};

  const handleZoomToBbox = useCallback((bbox: [number, number, number, number]) => {
    setFitBboxTarget((prev) => ({bbox, seq: (prev?.seq ?? 0) + 1}));
    setMobileSheetTab(null);
  }, []);

  const handleUploadMapFile = useCallback(
    async (params: {
      file: File;
      targetLayerId: string;
      customLabel: string;
      color: string;
    }) => {
      if (params.targetLayerId !== '__new__' && !isLayerClearedInRegistry(params.targetLayerId)) {
        throw new Error(
          'Blocked, terms-pending, and unavailable registry layers cannot be drawn even if uploaded. Choose a cleared layer or "+ New custom map layer".',
        );
      }
      setBusyPackAction(true);
      try {
        const {meta, fc} = await parseAndCacheUploadedMap(params);
        setUploadedMetas((prev) => [meta, ...prev.filter((m) => m.layerId !== meta.layerId)]);
        setUploadedLayerData((prev) => ({
          ...prev,
          [meta.layerId]: {fc, pack: buildSyntheticUploadPack(meta)},
        }));
        if (!meta.isCustom && isLayerClearedInRegistry(meta.layerId)) {
          setVisibility((prev) => ({...prev, [meta.layerId]: true}));
        }
        handleZoomToBbox(meta.bbox);
        await refreshStorage();
      } finally {
        setBusyPackAction(false);
      }
    },
    [handleZoomToBbox, refreshStorage],
  );

  const handleToggleUploadedLayer = useCallback((layerId: string) => {
    setUploadedMetas((prev) => {
      const next = prev.map((m) => (m.layerId === layerId ? {...m, visible: !m.visible} : m));
      saveUploadedLayerMetas(next);
      return next;
    });
  }, []);

  const handleDeleteUploadedLayer = useCallback(
    async (layerId: string) => {
      setBusyPackAction(true);
      try {
        const remaining = await deleteCachedUploadedLayer(layerId);
        setUploadedMetas(remaining);
        setUploadedLayerData((prev) => {
          const next = {...prev};
          delete next[layerId];
          return next;
        });
        setSelectedFeature((cur) => (cur?.layerId === layerId ? null : cur));
        await refreshStorage();
      } finally {
        setBusyPackAction(false);
      }
    },
    [refreshStorage],
  );

  const handleToggleLayer = useCallback((layerId: string) => {
    if (!isLayerClearedInRegistry(layerId)) return;
    setVisibility((prev) => ({
      ...prev,
      [layerId]: !prev[layerId],
    }));
  }, []);

  const handleUnlockLayer = useCallback((layerId: string) => {
    if (layerId === 'external_web_map') return;
    setUnlocks((prev) => ({
      ...prev,
      [layerId]: {
        layerId,
        unlockedAt: new Date().toISOString(),
        note: 'Manually unlocked by user on this device.',
      },
    }));
  }, []);

  const handleRelockLayer = useCallback((layerId: string) => {
    setUnlocks((prev) => {
      const next = {...prev};
      delete next[layerId];
      return next;
    });
    setVisibility((prev) => ({...prev, [layerId]: false}));
    setSelectedFeature((cur) => (cur?.layerId === layerId ? null : cur));
  }, []);

  const handleUnlockAll = useCallback(() => {
    const now = new Date().toISOString();
    setUnlocks((prev) => {
      const next = {...prev};
      for (const layer of LAYER_REGISTRY) {
        if (!isLayerClearedInRegistry(layer.id) && layer.id !== 'external_web_map') {
          next[layer.id] = {
            layerId: layer.id,
            unlockedAt: now,
            note: 'Manually unlocked by user on this device.',
          };
        }
      }
      return next;
    });
  }, []);

  const handleRelockAll = useCallback(() => {
    setUnlocks({});
    setVisibility((prev) => {
      const next = {...prev};
      for (const layer of LAYER_REGISTRY) {
        if (!isLayerClearedInRegistry(layer.id)) {
          next[layer.id] = false;
        }
      }
      return next;
    });
  }, []);

  const handleConnectApiLayer = useCallback(
    async (layerId: string, url: string, scope: 'dfw' | 'texas' = 'texas') => {
      if (!isLayerClearedInRegistry(layerId)) {
        throw new Error(
          `Layer "${layerId}" is not cleared. Only cleared layers can be linked and drawn.`,
        );
      }
      setBusyPackAction(true);
      try {
        const {meta, fc} = await fetchAndCacheApiLayer(layerId, url, scope);
        const syntheticPack: InstalledPackRecord = {
          packId: `api-${layerId}`,
          name: 'API Connector',
          version: 'live',
          region: scope === 'texas' ? 'Texas (statewide)' : 'North Texas (Collin, Dallas, Tarrant)',
          attribution: meta.attribution,
          packHash: 'api-live',
          installedAt: meta.fetchedAt,
          origin: 'local-import',
          totalBytes: meta.bytes,
          acceptedLayers: [layerId],
          rejectedLayers: [],
          layerOutcomes: [],
          bbox: [-97.58, 32.51, -96.26, 33.44],
          cacheName: 'ntx-api-v1',
        };
        setApiMetas(loadApiLayerMetas());
        setApiLayerData((prev) => ({...prev, [layerId]: {fc, pack: syntheticPack}}));
        setVisibility((prev) => ({...prev, [layerId]: true}));
        await refreshStorage();
      } finally {
        setBusyPackAction(false);
      }
    },
    [refreshStorage],
  );

  const handleDeleteApiLayer = useCallback(
    async (layerId: string) => {
      setBusyPackAction(true);
      try {
        const nextMetas = await deleteCachedApiLayer(layerId);
        setApiMetas(nextMetas);
        setApiLayerData((prev) => {
          const next = {...prev};
          delete next[layerId];
          return next;
        });
        setSelectedFeature((cur) => (cur?.layerId === layerId ? null : cur));
        await refreshStorage();
      } finally {
        setBusyPackAction(false);
      }
    },
    [refreshStorage],
  );

  const handleShowAll = useCallback(() => {
    setVisibility((prev) => {
      const next = {...prev};
      for (const layer of LAYER_REGISTRY) {
        if (isLayerClearedInRegistry(layer.id) && combinedLayerData[layer.id]) {
          next[layer.id] = true;
        }
      }
      return next;
    });
    setUploadedMetas((prev) => {
      const next = prev.map((m) => ({...m, visible: true}));
      saveUploadedLayerMetas(next);
      return next;
    });
  }, [combinedLayerData]);

  const handleHideAll = useCallback(() => {
    setVisibility((prev) => {
      const next = {...prev};
      for (const layer of LAYER_REGISTRY) {
        next[layer.id] = false;
      }
      return next;
    });
    setUploadedMetas((prev) => {
      const next = prev.map((m) => ({...m, visible: false}));
      saveUploadedLayerMetas(next);
      return next;
    });
    setSelectedFeature(null);
  }, []);

  const handleResetDefaults = useCallback(() => {
    setVisibility({...DEFAULT_VISIBILITY});
    setUploadedMetas((prev) => {
      const next = prev.map((m) => ({...m, visible: true}));
      saveUploadedLayerMetas(next);
      return next;
    });
    setSelectedFeature(null);
  }, []);

  const handleInstallFromUrl = useCallback(
    async (manifestUrl: string, origin: 'bundled' | 'downloaded-gz') => {
      setBusyPackAction(true);
      setPackFeedback(null);
      try {
        const unlockedIds = new Set(Object.keys(unlocks));
        const {record} = await installPackFromUrl(manifestUrl, origin, unlockedIds);
        const updated = loadInstalledPackRecords();
        setInstalledPacks(updated);
        await hydrateFromCache(updated);
        await refreshStorage();
        const rejectedNote =
          record.rejectedLayers.length > 0
            ? ` ${record.rejectedLayers.length} blocked/un-cleared layer(s) refused.`
            : '';
        setPackFeedback({
          kind: 'success',
          message: `Verified & installed ${record.name} (${record.acceptedLayers.length} accepted).${rejectedNote}`,
        });
      } catch (err) {
        setPackFeedback({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Pack verification failed.',
        });
      } finally {
        setBusyPackAction(false);
      }
    },
    [hydrateFromCache, refreshStorage, unlocks],
  );

  const handleImportLocalFiles = useCallback(
    async (files: FileList) => {
      setBusyPackAction(true);
      setPackFeedback(null);
      try {
        const unlockedIds = new Set(Object.keys(unlocks));
        const {record} = await installPackFromLocalFiles(files, unlockedIds);
        const updated = loadInstalledPackRecords();
        setInstalledPacks(updated);
        await hydrateFromCache(updated);
        await refreshStorage();
        const rejectedNote =
          record.rejectedLayers.length > 0
            ? ` ${record.rejectedLayers.length} blocked/un-cleared layer(s) refused.`
            : '';
        setPackFeedback({
          kind: 'success',
          message: `Verified & imported ${record.name} (${record.acceptedLayers.length} accepted).${rejectedNote}`,
        });
      } catch (err) {
        setPackFeedback({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Local pack import failed.',
        });
      } finally {
        setBusyPackAction(false);
      }
    },
    [hydrateFromCache, refreshStorage, unlocks],
  );

  const handleDeletePack = useCallback(
    async (packId: string) => {
      setBusyPackAction(true);
      setPackFeedback(null);
      try {
        const remaining = await deleteInstalledPack(packId);
        setInstalledPacks(remaining);
        const loaded = await hydrateFromCache(remaining);
        await refreshStorage();
        if (selectedFeature && !loaded[selectedFeature.layerId]) {
          setSelectedFeature(null);
        }
        setPackFeedback({
          kind: 'success',
          message: `Deleted pack "${packId}" from Cache Storage.`,
        });
      } catch (err) {
        setPackFeedback({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Failed to delete pack.',
        });
      } finally {
        setBusyPackAction(false);
      }
    },
    [hydrateFromCache, refreshStorage, selectedFeature],
  );

  const handleRequestPersistentStorage = useCallback(async () => {
    const granted = await requestPersistentStorage();
    await refreshStorage();
    setPackFeedback({
      kind: granted ? 'success' : 'error',
      message: granted
        ? 'Persistent storage granted. Installed packs are protected from eviction.'
        : 'Persistent storage was not granted by the browser. Packs remain in best-effort storage.',
    });
  }, [refreshStorage]);

  const handleVerifyAllPacks = useCallback(async () => {
    setBusyPackAction(true);
    setPackFeedback(null);
    try {
      const records = loadInstalledPackRecords();
      setInstalledPacks(records);
      const loaded = await hydrateFromCache(records);
      await refreshStorage();
      const coreIds = [
        'county_lines',
        'train_tracks',
        'freight_routes',
        'airports',
        'harbors',
        'shipping_docks',
      ];
      const readyCount = coreIds.filter(
        (id) =>
          (loaded[id]?.fc.features.length ??
            apiLayerData[id]?.fc.features.length ??
            uploadedLayerData[id]?.fc.features.length ??
            0) > 0,
      ).length;
      setPackFeedback({
        kind: readyCount === coreIds.length ? 'success' : 'error',
        message:
          readyCount === coreIds.length
            ? `Verified all ${coreIds.length} core offline layers in Cache Storage (${records.length} pack${records.length === 1 ? '' : 's'}).`
            : `${readyCount}/${coreIds.length} core layers cached locally. Reinstall any missing pack below.`,
      });
    } catch (err) {
      setPackFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Offline pack verification failed.',
      });
    } finally {
      setBusyPackAction(false);
    }
  }, [apiLayerData, hydrateFromCache, refreshStorage, uploadedLayerData]);

  const handleUpdateTestResult = useCallback(
    (id: string, status: TestResultStatus, note: string) => {
      setTestResults((prev) => {
        const next = {
          ...prev,
          [id]: {status, note, updatedAt: new Date().toISOString()},
        };
        try {
          localStorage.setItem(STORAGE_KEY_TESTS, JSON.stringify(next));
        } catch {
          // Ignore storage quota issues
        }
        return next;
      });
    },
    [],
  );

  const handleResetTestResults = useCallback(() => {
    setTestResults({});
    try {
      localStorage.removeItem(STORAGE_KEY_TESTS);
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  // Subscribe to Firebase Google Auth state and hydrate owner-scoped cloud data when online
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser || !nextUser.emailVerified) {
        setSyncState('local');
        return;
      }
      if (!navigator.onLine) {
        setSyncState('local');
        return;
      }

      setSyncState('syncing');
      void (async () => {
        try {
          await ensureUserAccount(nextUser);
          const cloud = await loadCloudFieldData(nextUser.uid);

          // Merge cloud notes/routes ahead of local-only items without duplicating IDs
          setFieldNotes((localNotes) => {
            const byId = new Map<string, FieldNote>();
            for (const n of localNotes) byId.set(n.id, n);
            for (const n of cloud.notes) byId.set(n.id, n);
            return Array.from(byId.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt),
            );
          });

          setSavedRoutes((localRoutes) => {
            const byId = new Map<string, SavedRouteOverlay>();
            for (const r of localRoutes) byId.set(r.id, r);
            for (const r of cloud.routes) byId.set(r.id, r);
            return Array.from(byId.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt),
            );
          });

          if (cloud.evStats) {
            setEvClicker((localEv) => ({
              sessionCount: Math.max(localEv.sessionCount, cloud.evStats!.sessionCount),
              totalCount: Math.max(localEv.totalCount, cloud.evStats!.totalCount),
              byDay: {...localEv.byDay, ...cloud.evStats!.byDay},
              lastTapAt: cloud.evStats!.lastTapAt ?? localEv.lastTapAt,
            }));
          }

          if (cloud.bookmarks.length > 0) {
            setBookmarks((localBms) => {
              const byId = new Map<string, BookmarkItem>();
              for (const b of localBms) byId.set(b.id, b);
              for (const b of cloud.bookmarks) byId.set(b.id, b);
              return Array.from(byId.values()).sort((a, b) =>
                b.createdAt.localeCompare(a.createdAt),
              );
            });
          }

          if (cloud.settings) {
            skipNextSettingsSyncRef.current = true;
            setRotationLocked(cloud.settings.rotationLocked);
            setPreferredUnit(cloud.settings.unit);
            setCrosshairEnabled(cloud.settings.crosshairEnabled);
            setPreferences((prev) => ({
              ...prev,
              ...(cloud.settings!.theme ? {theme: cloud.settings!.theme} : {}),
              ...(cloud.settings!.visionMode ? {visionMode: cloud.settings!.visionMode} : {}),
              ...(cloud.settings!.colorblindMode
                ? {colorblindMode: cloud.settings!.colorblindMode}
                : {}),
              ...(typeof cloud.settings!.highContrastStrokes === 'boolean'
                ? {highContrastStrokes: cloud.settings!.highContrastStrokes}
                : {}),
            }));
          }

          setSyncState('synced');
        } catch {
          setSyncState('error');
        }
      })();
    });

    return () => unsubscribe();
  }, []);

  // Debounce EV counter cloud writes so rapid clicks never spam Firestore
  useEffect(() => {
    if (!user || !user.emailVerified || !isOnline) return;
    if (evSyncTimerRef.current !== null) {
      window.clearTimeout(evSyncTimerRef.current);
    }
    evSyncTimerRef.current = window.setTimeout(() => {
      void saveCloudEvStats(user.uid, evClicker).catch(() => {
        setSyncState('error');
      });
    }, 1200);
    return () => {
      if (evSyncTimerRef.current !== null) {
        window.clearTimeout(evSyncTimerRef.current);
      }
    };
  }, [evClicker, user, isOnline]);

  // Debounce map & display settings sync to Firestore when signed in
  useEffect(() => {
    if (!user || !user.emailVerified || !isOnline) return;
    if (skipNextSettingsSyncRef.current) {
      skipNextSettingsSyncRef.current = false;
      return;
    }
    if (settingsSyncTimerRef.current !== null) {
      window.clearTimeout(settingsSyncTimerRef.current);
    }
    settingsSyncTimerRef.current = window.setTimeout(() => {
      void saveCloudSettings(user.uid, {
        rotationLocked,
        unit: preferredUnit,
        crosshairEnabled,
        theme: preferences.theme,
        visionMode: preferences.visionMode,
        colorblindMode: preferences.colorblindMode,
        highContrastStrokes: preferences.highContrastStrokes,
      }).catch(() => {
        setSyncState('error');
      });
    }, 900);
    return () => {
      if (settingsSyncTimerRef.current !== null) {
        window.clearTimeout(settingsSyncTimerRef.current);
      }
    };
  }, [
    rotationLocked,
    preferredUnit,
    crosshairEnabled,
    preferences.theme,
    preferences.visionMode,
    preferences.colorblindMode,
    preferences.highContrastStrokes,
    user,
    isOnline,
  ]);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setFieldFeedback({kind: 'success', message: 'Signed in with Google.'});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setFieldFeedback({kind: 'error', message: msg});
      }
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    setSyncState('local');
    setFieldFeedback({kind: 'success', message: 'Signed out. Local data remains on this device.'});
  }, []);

  // Persist field tools state
  useEffect(() => {
    saveFieldNotes(fieldNotes);
  }, [fieldNotes]);

  useEffect(() => {
    saveSavedRoutes(savedRoutes);
  }, [savedRoutes]);

  useEffect(() => {
    saveEvClicker(evClicker);
  }, [evClicker]);

  useEffect(() => {
    saveExpansionSlots(expansionSlots);
  }, [expansionSlots]);

  const handleAddExpansionSlot = useCallback(
    (partial: Omit<ExpansionSlot, 'id' | 'createdAt'>) => {
      const created = createExpansionSlot(partial);
      setExpansionSlots((prev) => [created, ...prev]);
    },
    [],
  );

  const handleUpdateExpansionSlot = useCallback((id: string, patch: Partial<ExpansionSlot>) => {
    setExpansionSlots((prev) => prev.map((s) => (s.id === id ? {...s, ...patch} : s)));
  }, []);

  const handleDeleteExpansionSlot = useCallback((id: string) => {
    setExpansionSlots((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleSetMode = useCallback((nextMode: MapInteractionMode) => {
    setMapMode(nextMode);
    setFieldFeedback(null);
    if (nextMode !== 'inspect') {
      setSelectedFeature(null);
      setMobileSheetTab(null);
    }
  }, []);

  const handleMapDropNote = useCallback((lng: number, lat: number) => {
    setPendingNoteCoords({lng, lat});
    setMapMode('inspect');
    setDesktopTab('notes');
    setMobileSheetTab('notes');
  }, []);

  const handleAddDraftPoint = useCallback((lng: number, lat: number, label?: string) => {
    setDraftWaypoints((prev) => {
      if (prev.length >= MAX_ROUTE_WAYPOINTS) {
        setFieldFeedback({
          kind: 'error',
          message: `Maximum ${MAX_ROUTE_WAYPOINTS} waypoints per route reached.`,
        });
        return prev;
      }
      setFieldFeedback(null);
      return [...prev, label ? {lng, lat, label} : {lng, lat}];
    });
  }, []);

  const handleMapAddRoutePoint = useCallback(
    (lng: number, lat: number) => {
      handleAddDraftPoint(lng, lat);
    },
    [handleAddDraftPoint],
  );

  const handleRemoveDraftPoint = useCallback((index: number) => {
    setDraftWaypoints((prev) => prev.filter((_, idx) => idx !== index));
  }, []);

  const handleMoveDraftPoint = useCallback((index: number, direction: -1 | 1) => {
    setDraftWaypoints((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  }, []);

  const handleReverseDraft = useCallback(() => {
    setDraftWaypoints((prev) => [...prev].reverse());
  }, []);

  const handleAddNote = useCallback(
    (note: Omit<FieldNote, 'id' | 'createdAt'>) => {
      const created: FieldNote = {
        ...note,
        id: createId('note'),
        createdAt: new Date().toISOString(),
      };
      setFieldNotes((prev) => [created, ...prev]);
      setFieldFeedback({kind: 'success', message: `Saved note "${created.title}".`});
      if (user && user.emailVerified && navigator.onLine) {
        void createCloudNote(user.uid, created)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [user],
  );

  const handleDeleteNote = useCallback(
    (id: string) => {
      setFieldNotes((prev) => prev.filter((n) => n.id !== id));
      setFieldFeedback({kind: 'success', message: 'Deleted pinned note.'});
      if (user && user.emailVerified && navigator.onLine) {
        void deleteCloudNote(user.uid, id)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [user],
  );

  const handleSaveDraftRoute = useCallback(
    (name: string, notesText: string) => {
      if (draftWaypoints.length < 2) return;
      const created: SavedRouteOverlay = {
        id: createId('route'),
        name,
        notes: notesText,
        waypoints: draftWaypoints,
        visible: true,
        createdAt: new Date().toISOString(),
      };
      setSavedRoutes((prev) => [created, ...prev]);
      setDraftWaypoints([]);
      setFieldFeedback({kind: 'success', message: `Saved route "${created.name}".`});
      if (user && user.emailVerified && navigator.onLine) {
        void createCloudRoute(user.uid, created)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [draftWaypoints, user],
  );

  const handleToggleRouteVisible = useCallback(
    (id: string) => {
      let nextVisible = true;
      setSavedRoutes((prev) =>
        prev.map((r) => {
          if (r.id !== id) return r;
          nextVisible = !r.visible;
          return {...r, visible: nextVisible};
        }),
      );
      if (user && user.emailVerified && navigator.onLine) {
        void updateCloudRouteVisible(user.uid, id, nextVisible)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [user],
  );

  const handleDeleteRoute = useCallback(
    (id: string) => {
      setSavedRoutes((prev) => prev.filter((r) => r.id !== id));
      setFieldFeedback({kind: 'success', message: 'Deleted route overlay.'});
      if (user && user.emailVerified && navigator.onLine) {
        void deleteCloudRoute(user.uid, id)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [user],
  );

  const handleFocusCoords = useCallback((lng: number, lat: number) => {
    setFocusTarget((prev) => ({lng, lat, seq: (prev?.seq ?? 0) + 1}));
    setMobileSheetTab(null);
  }, []);

  const handleEvIncrement = useCallback(() => {
    const day = todayKey();
    setEvClicker((prev) => ({
      sessionCount: prev.sessionCount + 1,
      totalCount: prev.totalCount + 1,
      byDay: {...prev.byDay, [day]: (prev.byDay[day] ?? 0) + 1},
      lastTapAt: new Date().toISOString(),
    }));
  }, []);

  const handleEvDecrement = useCallback(() => {
    const day = todayKey();
    setEvClicker((prev) => {
      if (prev.sessionCount <= 0) return prev;
      return {
        sessionCount: prev.sessionCount - 1,
        totalCount: Math.max(0, prev.totalCount - 1),
        byDay: {...prev.byDay, [day]: Math.max(0, (prev.byDay[day] ?? 0) - 1)},
        lastTapAt: prev.lastTapAt,
      };
    });
  }, []);

  const handleEvResetSession = useCallback(() => {
    setEvClicker((prev) => ({...prev, sessionCount: 0}));
  }, []);

  const handleExportFieldData = useCallback(() => {
    const payload = {
      schema: 'pip-pipe-field-data/1',
      exportedAt: new Date().toISOString(),
      notes: fieldNotes,
      routes: savedRoutes,
      evClicker,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pip-pipe-notes-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFieldFeedback({kind: 'success', message: 'Exported notes, routes, and EV counts.'});
  }, [fieldNotes, savedRoutes, evClicker]);

  const handleImportFieldData = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (parsed.schema !== 'pip-pipe-field-data/1') {
        throw new Error('Unsupported backup file format.');
      }
      if (Array.isArray(parsed.notes)) setFieldNotes(parsed.notes as FieldNote[]);
      if (Array.isArray(parsed.routes)) setSavedRoutes(parsed.routes as SavedRouteOverlay[]);
      if (parsed.evClicker && typeof parsed.evClicker === 'object') {
        setEvClicker(parsed.evClicker as EvClickerState);
      }
      setFieldFeedback({kind: 'success', message: 'Imported saved notes, routes, and EV counts.'});
    } catch (err) {
      setFieldFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Could not import JSON backup.',
      });
    }
  }, []);

  useEffect(() => {
    bookmarksRef.current = bookmarks;
    saveBookmarks(bookmarks);
  }, [bookmarks]);

  useEffect(() => {
    saveRotationLocked(rotationLocked);
  }, [rotationLocked]);

  useEffect(() => {
    savePreferredUnit(preferredUnit);
  }, [preferredUnit]);

  useEffect(() => {
    saveCrosshairEnabled(crosshairEnabled);
  }, [crosshairEnabled]);

  const featureToBookmarkCandidate = useCallback(
    (feature: InspectedFeature): Omit<BookmarkItem, 'id' | 'createdAt'> | null => {
      const p = feature.properties;
      if (feature.layerId === 'county_lines') {
        const geoid = String(p.GEOID ?? '');
        const center = getCountyCenterCoords(p, layerData.county_lines?.fc);
        if (!center) return null;
        const links = getCountyBriefLinks(p);
        const baseName = String(p.BASENAME ?? p.NAME ?? 'County');
        return {
          label: links.stateAbbr ? `${baseName} County, ${links.stateAbbr}` : `${baseName} County`,
          kind: 'county',
          geoid: geoid || undefined,
          lat: center.lat,
          lng: center.lng,
          subtitle: geoid ? `County FIPS ${geoid}` : 'County brief',
        };
      }
      const kindMap: Record<string, BookmarkKind> = {
        airports: 'airport',
        harbors: 'harbor',
        shipping_docks: 'dock',
      };
      if (!feature.lngLat) return null;
      const lng = feature.lngLat[0];
      const lat = feature.lngLat[1];
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
      const label = String(
        p.NAME ?? p.PORT_NAME ?? p.NAV_UNIT_NAME ?? p.title ?? p.name ?? p.SIGN1 ?? feature.layerLabel,
      ).trim();
      return {
        label: label || feature.layerLabel,
        kind: kindMap[feature.layerId] ?? 'other',
        lat,
        lng,
        zoom: 11,
        subtitle: feature.layerLabel,
      };
    },
    [layerData],
  );

  const selectedBookmarkCandidate = selectedFeature
    ? featureToBookmarkCandidate(selectedFeature)
    : null;
  const isSelectedBookmarked = Boolean(
    selectedBookmarkCandidate && findMatchingBookmark(bookmarks, selectedBookmarkCandidate),
  );

  const handleToggleFeatureBookmark = useCallback(
    (feature: InspectedFeature) => {
      const candidate = featureToBookmarkCandidate(feature);
      if (!candidate) return;
      const existing = findMatchingBookmark(bookmarksRef.current, candidate);
      if (existing) {
        setBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
        if (user && user.emailVerified && navigator.onLine) {
          void deleteCloudBookmark(user.uid, existing.id)
            .then(() => setSyncState('synced'))
            .catch(() => setSyncState('error'));
        }
      } else {
        const created = createBookmark(candidate);
        setBookmarks((prev) => [created, ...prev]);
        if (user && user.emailVerified && navigator.onLine) {
          void saveCloudBookmark(user.uid, created)
            .then(() => setSyncState('synced'))
            .catch(() => setSyncState('error'));
        }
      }
    },
    [featureToBookmarkCandidate, user],
  );

  const handleAddBookmark = useCallback(
    (partial: Omit<BookmarkItem, 'id' | 'createdAt'>) => {
      if (findMatchingBookmark(bookmarksRef.current, partial)) return;
      const created = createBookmark(partial);
      setBookmarks((prev) => [created, ...prev]);
      if (user && user.emailVerified && navigator.onLine) {
        void saveCloudBookmark(user.uid, created)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [user],
  );

  const handleUpdateBookmark = useCallback(
    (id: string, patch: {label?: string; tag?: string}) => {
      const cleanPatch: {label?: string; tag?: string} = {};
      if (typeof patch.label === 'string') {
        const trimmed = patch.label.trim().slice(0, 120);
        if (trimmed) cleanPatch.label = trimmed;
      }
      if (typeof patch.tag === 'string') {
        cleanPatch.tag = patch.tag.trim().slice(0, 40);
      }
      if (Object.keys(cleanPatch).length === 0) return;

      const current = bookmarksRef.current.find((b) => b.id === id);
      const updated = current ? {...current, ...cleanPatch} : null;

      setBookmarks((prev) =>
        prev.map((b) => (b.id === id ? {...b, ...cleanPatch} : b)),
      );
      if (user && user.emailVerified && navigator.onLine) {
        void updateCloudBookmark(user.uid, id, cleanPatch)
          .then(() => setSyncState('synced'))
          .catch(() => {
            if (updated) {
              void saveCloudBookmark(user.uid, updated)
                .then(() => setSyncState('synced'))
                .catch(() => setSyncState('error'));
            } else {
              setSyncState('error');
            }
          });
      }
    },
    [user],
  );

  const handleRemoveBookmark = useCallback(
    (id: string) => {
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
      if (user && user.emailVerified && navigator.onLine) {
        void deleteCloudBookmark(user.uid, id)
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [user],
  );

  const handleClearBookmarks = useCallback(() => {
    const ids = bookmarksRef.current.map((b) => b.id);
    setBookmarks([]);
    if (user && user.emailVerified && navigator.onLine && ids.length > 0) {
      void Promise.all(ids.map((id) => deleteCloudBookmark(user.uid, id)))
        .then(() => setSyncState('synced'))
        .catch(() => setSyncState('error'));
    }
  }, [user]);

  const handleImportBookmarks = useCallback(
    (items: BookmarkItem[]) => {
      const added: BookmarkItem[] = [];
      const existingList = [...bookmarksRef.current];
      for (const item of items) {
        if (!findMatchingBookmark(existingList, item)) {
          existingList.push(item);
          added.push(item);
        }
      }
      if (added.length === 0) return;
      setBookmarks((prev) => {
        const next = [...prev];
        for (const item of added) {
          if (!findMatchingBookmark(next, item)) {
            next.push(item);
          }
        }
        return next;
      });
      if (user && user.emailVerified && navigator.onLine) {
        void Promise.all(added.slice(0, 100).map((bm) => saveCloudBookmark(user.uid, bm)))
          .then(() => setSyncState('synced'))
          .catch(() => setSyncState('error'));
      }
    },
    [user],
  );

  const handleJumpToBookmark = useCallback(
    (bm: BookmarkItem) => {
      if (bm.kind === 'county' && bm.geoid && layerData.county_lines?.fc) {
        const match = layerData.county_lines.fc.features.find(
          (f) => String(f.properties?.GEOID ?? '') === bm.geoid,
        );
        if (match) {
          const entry = layerData.county_lines;
          setSelectedFeature({
            layerId: 'county_lines',
            layerLabel: 'County lines',
            attribution: entry.pack.attribution ?? 'U.S. Census Bureau, TIGER/Line (via TIGERweb)',
            packName: entry.pack.name ?? 'us-counties',
            geometryType: match.geometry?.type ?? 'Polygon',
            properties: (match.properties ?? {}) as Record<string, unknown>,
            lngLat: [bm.lng, bm.lat],
          });
          setExternalCountyAction((prev) => ({
            type: 'recenter',
            geoid: bm.geoid as string,
            seq: (prev?.seq ?? 0) + 1,
          }));
          return;
        }
      }
      setFocusTarget((prev) => ({
        lng: bm.lng,
        lat: bm.lat,
        seq: (prev?.seq ?? 0) + 1,
      }));
      if (bm.kind === 'radius') {
        setExternalCountyAction((prev) => ({
          type: 'radius',
          lng: bm.lng,
          lat: bm.lat,
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
    },
    [layerData],
  );

  const handleDownloadSetupBackup = useCallback(() => {
    const json = buildSetupBackupJson({
      preferences,
      rotationLocked,
      unit: preferredUnit,
      crosshairEnabled,
      bookmarks,
      notes: fieldNotes,
      routes: savedRoutes,
      evClicker,
      expansionSlots,
    });
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pip-pipe-setup-backup-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFieldFeedback({kind: 'success', message: 'Downloaded full setup & bookmarks backup.'});
  }, [preferences, rotationLocked, preferredUnit, crosshairEnabled, bookmarks, fieldNotes, savedRoutes, evClicker, expansionSlots]);

  const handleImportSetupBackup = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      const payload = parseSetupBackupJson(text);
      if (payload.preferences && typeof payload.preferences === 'object') {
        setPreferences(payload.preferences);
        savePreferences(payload.preferences);
      }
      if (typeof payload.rotationLocked === 'boolean') {
        setRotationLocked(payload.rotationLocked);
      }
      if (payload.unit === 'mi' || payload.unit === 'km') {
        setPreferredUnit(payload.unit);
      }
      if (typeof payload.crosshairEnabled === 'boolean') {
        setCrosshairEnabled(payload.crosshairEnabled);
      }
      if (Array.isArray(payload.bookmarks)) {
        setBookmarks(payload.bookmarks);
      }
      if (Array.isArray(payload.notes)) {
        setFieldNotes(payload.notes as FieldNote[]);
      }
      if (Array.isArray(payload.routes)) {
        setSavedRoutes(payload.routes as SavedRouteOverlay[]);
      }
      if (payload.evClicker && typeof payload.evClicker === 'object') {
        setEvClicker(payload.evClicker as EvClickerState);
      }
      if (Array.isArray(payload.expansionSlots)) {
        setExpansionSlots(payload.expansionSlots as ExpansionSlot[]);
      }
      setFieldFeedback({kind: 'success', message: 'Restored setup, preferences, and bookmarks.'});
    } catch (err) {
      setFieldFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Could not restore setup backup.',
      });
    }
  }, []);

  const handleCancelMode = useCallback(() => {
    setMapMode('inspect');
  }, []);

  const handleWizardSelectRegion = useCallback((region: StartRegionId) => {
    const type = region === 'us' ? 'fit_us' : region === 'tx' ? 'fit_tx' : 'fit_dfw';
    setExternalCountyAction((prev) => ({
      type,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleWizardSelectPlace = useCallback((place: StartPlaceSelection) => {
    setExternalCountyAction((prev) => ({
      type: 'fly_to',
      lng: place.lng,
      lat: place.lat,
      zoom: place.zoom,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const renderPanelContent = (tab: TabId) => {
    switch (tab) {
      case 'layers':
        return (
          <LayersPanel
            visibility={visibility}
            layerData={combinedLayerData}
            unlocks={unlocks}
            apiMetas={apiMetas}
            uploadedMetas={uploadedMetas}
            busy={busyPackAction}
            onToggleLayer={handleToggleLayer}
            onToggleUploadedLayer={handleToggleUploadedLayer}
            onZoomToLayer={handleZoomToBbox}
            onDeleteUploadedLayer={handleDeleteUploadedLayer}
            onUploadMapFile={handleUploadMapFile}
            onUnlockLayer={handleUnlockLayer}
            onRelockLayer={handleRelockLayer}
            onUnlockAll={handleUnlockAll}
            onRelockAll={handleRelockAll}
            onShowAll={handleShowAll}
            onHideAll={handleHideAll}
            onResetDefaults={handleResetDefaults}
            onOpenApiForLayer={handleOpenApiForLayer}
            onOpenUploadForLayer={handleOpenUploadForLayer}
            onOpenUploads={() => {
              setPreselectedUploadLayerId('__new__');
              setDesktopTab('packs');
              setMobileSheetTab('packs');
            }}
            onOpenSources={() => {
              setDesktopTab('sources');
              setMobileSheetTab('sources');
            }}
            expansionSlots={expansionSlots}
            onAddExpansionSlot={handleAddExpansionSlot}
            onUpdateExpansionSlot={handleUpdateExpansionSlot}
            onDeleteExpansionSlot={handleDeleteExpansionSlot}
          />
        );
      case 'notes':
        return (
          <FieldPanel
            mode={mapMode}
            onSetMode={handleSetMode}
            notes={fieldNotes}
            pendingNoteCoords={pendingNoteCoords}
            onClearPendingNoteCoords={() => setPendingNoteCoords(null)}
            onAddNote={handleAddNote}
            onDeleteNote={handleDeleteNote}
            onFocusCoords={handleFocusCoords}
            savedRoutes={savedRoutes}
            draftWaypoints={draftWaypoints}
            onAddDraftPoint={handleAddDraftPoint}
            onRemoveDraftPoint={handleRemoveDraftPoint}
            onMoveDraftPoint={handleMoveDraftPoint}
            onReverseDraft={handleReverseDraft}
            onUndoDraftPoint={() => setDraftWaypoints((prev) => prev.slice(0, -1))}
            onClearDraft={() => setDraftWaypoints([])}
            onSaveDraftRoute={handleSaveDraftRoute}
            onToggleRouteVisible={handleToggleRouteVisible}
            onDeleteRoute={handleDeleteRoute}
            evClicker={evClicker}
            onEvIncrement={handleEvIncrement}
            onEvDecrement={handleEvDecrement}
            onEvResetSession={handleEvResetSession}
            onExportFieldData={handleExportFieldData}
            onImportFieldData={(file) => void handleImportFieldData(file)}
            fieldFeedback={fieldFeedback}
          />
        );
      case 'legend':
        return (
          <LegendPanel
            layerData={combinedLayerData}
            visibility={visibility}
            preferences={preferences}
          />
        );
      case 'sources':
        return (
          <SourcesPanel
            layerData={combinedLayerData}
            apiMetas={apiMetas}
            isOnline={isOnline}
          />
        );
      case 'packs': {
        const layerFeatureCounts: Record<string, number> = {
          county_lines: combinedLayerData.county_lines?.fc.features.length ?? 0,
          train_tracks: combinedLayerData.train_tracks?.fc.features.length ?? 0,
          freight_routes: combinedLayerData.freight_routes?.fc.features.length ?? 0,
          airports: combinedLayerData.airports?.fc.features.length ?? 0,
          harbors: combinedLayerData.harbors?.fc.features.length ?? 0,
          shipping_docks: combinedLayerData.shipping_docks?.fc.features.length ?? 0,
        };
        return (
          <PacksPanel
            installedPacks={installedPacks}
            storageStatus={storageStatus}
            busyPackAction={busyPackAction}
            packFeedback={packFeedback}
            layerFeatureCounts={layerFeatureCounts}
            onVerifyAllPacks={() => void handleVerifyAllPacks()}
            unlocks={unlocks}
            apiMetas={apiMetas}
            uploadedMetas={uploadedMetas}
            preselectedApiLayerId={preselectedApiLayerId}
            onClearPreselectedApiLayer={() => setPreselectedApiLayerId(null)}
            preselectedUploadLayerId={preselectedUploadLayerId}
            onClearPreselectedUploadLayer={() => setPreselectedUploadLayerId(null)}
            onUnlockLayer={handleUnlockLayer}
            onConnectApiLayer={handleConnectApiLayer}
            onDeleteApiLayer={handleDeleteApiLayer}
            onUploadMapFile={handleUploadMapFile}
            onZoomToLayer={handleZoomToBbox}
            onDeleteUploadedLayer={handleDeleteUploadedLayer}
            onInstallFromUrl={handleInstallFromUrl}
            onImportLocalFiles={handleImportLocalFiles}
            onDeletePack={handleDeletePack}
            onRequestPersistentStorage={handleRequestPersistentStorage}
          />
        );
      }
      case 'tests':
        return (
          <TestGuidePanel
            results={testResults}
            onUpdateResult={handleUpdateTestResult}
            onResetResults={handleResetTestResults}
          />
        );
    }
  };

  const hasInstalledData = Object.keys(combinedLayerData).length > 0;

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#f4f3ef] text-[#1a2026]">
      {/* Compact single-row top bar (48px) — zero clutter, single wordmark */}
      <header className="z-20 flex h-12 shrink-0 items-center justify-between gap-4 border-b border-[#d4d1c9] bg-white px-4">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="text-base font-bold tracking-tight text-[#1a2026] whitespace-nowrap shrink-0">
            pip pipe maps
          </h1>
          {!isOnline && (
            <span
              role="status"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6f2916] whitespace-nowrap shrink-0"
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Offline
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings, API docs, guides, and feedback"
            title="Settings, API, Guides & Feedback"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#c8c5bc] bg-white text-[#1a2026] transition-colors hover:bg-[#f4f3ef]"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
          <AccountMenu
            user={user}
            authReady={authReady}
            syncState={syncState}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
          />
        </div>
      </header>

      {/* Main workspace: full-bleed map on mobile + docked inspector rail on desktop */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <main className="relative min-w-0 flex-1">
          <MapCanvas
            layerData={combinedLayerData}
            visibility={visibility}
            unlocks={unlocks}
            uploadedMetas={uploadedMetas}
            preferences={preferences}
            selectedFeature={selectedFeature}
            onSelectFeature={setSelectedFeature}
            hasInstalledData={hasInstalledData}
            mode={mapMode}
            onSetMode={handleSetMode}
            onCancelMode={handleCancelMode}
            fieldNotes={fieldNotes}
            savedRoutes={savedRoutes}
            draftWaypoints={draftWaypoints}
            onMapDropNote={handleMapDropNote}
            onMapAddRoutePoint={handleMapAddRoutePoint}
            focusTarget={focusTarget}
            fitBboxTarget={fitBboxTarget}
            externalCountyAction={externalCountyAction}
            evClicker={evClicker}
            expansionSlots={expansionSlots}
            rotationLocked={rotationLocked}
            onToggleRotationLocked={setRotationLocked}
            preferredUnit={preferredUnit}
            onChangeUnit={setPreferredUnit}
            crosshairEnabled={crosshairEnabled}
            onToggleCrosshair={setCrosshairEnabled}
            bookmarks={bookmarks}
            onAddBookmark={handleAddBookmark}
            onUpdateBookmark={handleUpdateBookmark}
            onRemoveBookmark={handleRemoveBookmark}
            onClearBookmarks={handleClearBookmarks}
            onImportBookmarks={handleImportBookmarks}
            onJumpToBookmark={handleJumpToBookmark}
            onDownloadSetupBackup={handleDownloadSetupBackup}
            onImportSetupBackup={(file) => void handleImportSetupBackup(file)}
            onOpenSetupWizard={() => setWizardOpen(true)}
          />

          {selectedFeature && (
            <FeatureInspector
              feature={selectedFeature}
              onClose={() => setSelectedFeature(null)}
              onDeleteFieldNote={handleDeleteNote}
              onRecenterCounty={(geoid) =>
                setExternalCountyAction((prev) => ({
                  type: 'recenter',
                  geoid,
                  seq: (prev?.seq ?? 0) + 1,
                }))
              }
              onPinCoords={handleMapDropNote}
              onRadiusCoords={(lng, lat) =>
                setExternalCountyAction((prev) => ({
                  type: 'radius',
                  lng,
                  lat,
                  seq: (prev?.seq ?? 0) + 1,
                }))
              }
              isBookmarked={isSelectedBookmarked}
              onToggleBookmark={handleToggleFeatureBookmark}
            />
          )}
        </main>

        {/* Desktop docked side rail (visible lg+) */}
        <aside
          aria-label="Map controls panel"
          className="hidden h-full w-[380px] shrink-0 flex-col border-l border-[#d4d1c9] bg-[#fbfaf7] lg:flex"
        >
          <nav
            aria-label="Control sections"
            className="grid shrink-0 grid-cols-6 border-b border-[#d4d1c9] bg-white"
          >
            {TAB_ITEMS.map((tab) => {
              const Icon = tab.icon;
              const active = desktopTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDesktopTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 border-b-2 text-[10.5px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#1f4e5f] text-[#1f4e5f]'
                      : 'border-transparent text-[#525c66] hover:bg-[#f4f3ef] hover:text-[#1a2026]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <h2 className="mb-3 text-sm font-semibold text-[#1a2026]">
              {TAB_TITLES[desktopTab]}
            </h2>
            {renderPanelContent(desktopTab)}
          </div>
        </aside>
      </div>

      {/* Mobile bottom sheet overlay (< lg) */}
      {mobileSheetTab && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end lg:hidden">
          <div
            className="flex-1 bg-[#18222b]/40 backdrop-blur-[1px]"
            aria-hidden="true"
            onClick={() => setMobileSheetTab(null)}
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-label={TAB_TITLES[mobileSheetTab]}
            className="flex max-h-[74dvh] flex-col rounded-t-2xl border-t border-[#d4d1c9] bg-[#fbfaf7] shadow-2xl"
          >
            <div className="flex shrink-0 flex-col items-center pt-2">
              <div className="h-1 w-10 rounded-full bg-[#c8c5bc]" aria-hidden="true" />
            </div>
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e4e1d9] px-4 py-2">
              <h2 className="text-base font-semibold text-[#1a2026]">
                {TAB_TITLES[mobileSheetTab]}
              </h2>
              <button
                type="button"
                onClick={() => setMobileSheetTab(null)}
                aria-label={`Close ${TAB_TITLES[mobileSheetTab]}`}
                className="-mr-2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#525c66] hover:bg-[#eceae3] hover:text-[#1a2026]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              {renderPanelContent(mobileSheetTab)}
            </div>
          </section>
        </div>
      )}

      {/* Mobile bottom thumb-zone tab dock (58px, keeps header + dock <= 15% of mobile viewport) */}
      <nav
        aria-label="Primary map controls"
        className="z-30 grid h-[58px] shrink-0 grid-cols-6 border-t border-[#d4d1c9] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {TAB_ITEMS.map((tab) => {
          const Icon = tab.icon;
          const active = mobileSheetTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSelectedFeature(null);
                setMobileSheetTab((cur) => (cur === tab.id ? null : tab.id));
              }}
              aria-expanded={active}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active ? 'text-[#1f4e5f]' : 'text-[#525c66] hover:text-[#1a2026]'
              }`}
            >
              <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        preferences={preferences}
        onChangePreferences={setPreferences}
        onJumpToPacksApi={() => {
          setDesktopTab('packs');
          setMobileSheetTab('packs');
        }}
        onOpenSetupWizard={() => {
          setSettingsOpen(false);
          setWizardOpen(true);
        }}
        onDownloadSetupBackup={handleDownloadSetupBackup}
        user={user}
        isOnline={isOnline}
      />

      <SetupWizard
        open={wizardOpen}
        onClose={(markDone) => {
          if (markDone) setOnboardingCompleted(true);
          setWizardOpen(false);
        }}
        preferences={preferences}
        onChangePreferences={setPreferences}
        rotationLocked={rotationLocked}
        onChangeRotationLocked={setRotationLocked}
        unit={preferredUnit}
        onChangeUnit={setPreferredUnit}
        installedPackCount={installedPacks.length}
        bookmarkCount={bookmarks.length}
        onSelectRegion={handleWizardSelectRegion}
        onSelectPlace={handleWizardSelectPlace}
        onDownloadSetupBackup={handleDownloadSetupBackup}
        onOpenOfflineDownloads={() => {
          setOnboardingCompleted(true);
          setWizardOpen(false);
          setExternalCountyAction((prev) => ({
            type: 'open_downloads',
            seq: (prev?.seq ?? 0) + 1,
          }));
        }}
      />
    </div>
  );
}
