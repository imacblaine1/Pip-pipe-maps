import {NTX_COUNTY_BOUNDS} from './layerRegistry';
import {
  formatBytes,
  MAX_FEATURES_PER_LAYER,
  MAX_RAW_FILE_BYTES,
} from './packEngine';
import type {GeoJSONFeatureCollection, InstalledPackRecord} from './types';

export const API_CACHE_NAME = 'ntx-api-v1';
export const STORAGE_KEY_API_LAYERS = 'ntx-map:api-layers:v1';

export interface ApiLayerMeta {
  layerId: string;
  sourceUrl: string;
  queryUrl: string;
  fetchedAt: string;
  featureCount: number;
  bytes: number;
  attribution: string;
}

export interface ApiPreset {
  label: string;
  layerId: string;
  url: string;
  note: string;
}

/**
 * Real public HTTPS GIS endpoints that support ArcGIS REST f=geojson queries.
 * Users can also paste any custom TxDOT, DART, Dallas GIS, or USGS FeatureServer/MapServer URL.
 */
export const PUBLIC_API_PRESETS: ApiPreset[] = [
  {
    label: 'U.S. Census TIGERweb Major/Secondary Roads',
    layerId: 'major_roads',
    url: 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/2',
    note: 'Public domain U.S. Census primary & secondary roads clipped to Collin/Dallas/Tarrant.',
  },
  {
    label: 'FEMA National Flood Hazard Layer (Zones)',
    layerId: 'floodplains',
    url: 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28',
    note: 'Public federal flood hazard polygons (zoomed bbox recommended; subject to size cap).',
  },
  {
    label: 'FHWA National Highway Freight Network',
    layerId: 'freight_routes',
    url: 'https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_National_Highway_Freight_Network/FeatureServer/0',
    note: 'Live refresh from USDOT / BTS NTAD public-domain freight layer.',
  },
];

function apiCacheKey(layerId: string): string {
  return `https://local-api.invalid/${encodeURIComponent(layerId)}.geojson`;
}

/**
 * Builds a bbox-clipped ArcGIS REST GeoJSON query URL when given a FeatureServer/MapServer
 * layer URL, or returns a direct GeoJSON URL unchanged if it already looks like one.
 */
export function normalizeApiQueryUrl(
  rawInput: string,
  maxFeatures = 2000,
  scope: 'dfw' | 'texas' = 'texas',
): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Enter a valid HTTPS ArcGIS FeatureServer/MapServer or GeoJSON URL.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('URL is not valid. Include https:// at the beginning.');
  }
  if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
    throw new Error('Only HTTPS endpoints (or localhost) are allowed by the API connector.');
  }

  // Reject external raster tile endpoints explicitly
  const host = parsed.hostname.toLowerCase();
  if (
    host.includes('tile.openstreetmap.org') ||
    host.includes('mt0.google.com') ||
    host.includes('mt1.google.com') ||
    host.includes('maps.googleapis.com')
  ) {
    throw new Error(
      'External raster tile endpoints cannot be cached offline here. Use a vector GeoJSON or ArcGIS FeatureServer/MapServer layer URL.',
    );
  }

  // If already a /query URL or direct .geojson file, keep it cleanly
  const lowerPath = parsed.pathname.toLowerCase();
  if (lowerPath.endsWith('.geojson') || lowerPath.endsWith('.json')) {
    return parsed.toString();
  }
  if (lowerPath.endsWith('/query')) {
    if (!parsed.searchParams.has('f')) parsed.searchParams.set('f', 'geojson');
    return parsed.toString();
  }

  // Strip trailing slash from ArcGIS layer URL (e.g. .../FeatureServer/0)
  const isArcGisLayer = /\/(featureserver|mapserver)\/\d+\/?$/i.test(parsed.pathname);
  if (isArcGisLayer) {
    const base = parsed.origin + parsed.pathname.replace(/\/$/, '');
    const bounds =
      scope === 'texas'
        ? ([[-106.7, 25.8], [-93.5, 36.5]] as [[number, number], [number, number]])
        : NTX_COUNTY_BOUNDS;
    const [[minLng, minLat], [maxLng, maxLat]] = bounds;
    const params = new URLSearchParams({
      where: '1=1',
      geometry: `${minLng},${minLat},${maxLng},${maxLat}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      geometryPrecision: scope === 'texas' ? '4' : '5',
      resultRecordCount: String(Math.min(maxFeatures, MAX_FEATURES_PER_LAYER)),
      f: 'geojson',
    });
    return `${base}/query?${params.toString()}`;
  }

  return parsed.toString();
}

export function loadApiLayerMetas(): Record<string, ApiLayerMeta> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_API_LAYERS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ApiLayerMeta>) : {};
  } catch {
    return {};
  }
}

export function saveApiLayerMetas(metas: Record<string, ApiLayerMeta>): void {
  try {
    localStorage.setItem(STORAGE_KEY_API_LAYERS, JSON.stringify(metas));
  } catch {
    // Ignore storage quota issues
  }
}

export async function fetchAndCacheApiLayer(
  layerId: string,
  rawUrl: string,
  scope: 'dfw' | 'texas' = 'texas',
): Promise<{meta: ApiLayerMeta; fc: GeoJSONFeatureCollection}> {
  if (!('caches' in window)) {
    throw new Error('Cache Storage requires HTTPS or localhost.');
  }

  const queryUrl = normalizeApiQueryUrl(rawUrl, scope === 'texas' ? 4000 : 2000, scope);
  let text = '';
  let fetchedVia: 'proxy' | 'direct' = 'proxy';

  // Prefer same-origin SSRF-hardened Express proxy to avoid browser CORS blocks on GIS servers
  let proxyError: string | null = null;
  try {
    const proxyRes = await fetch('/api/v1/proxy', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        url: rawUrl.trim(),
        maxFeatures: scope === 'texas' ? 4000 : 2000,
        scope,
      }),
      cache: 'no-store',
    });
    if (proxyRes.ok) {
      text = await proxyRes.text();
    } else {
      const errBody = (await proxyRes.json().catch(() => null)) as {error?: string} | null;
      proxyError = errBody?.error ?? `Proxy returned HTTP ${proxyRes.status}.`;
      // Validation/size/upstream-GIS errors should surface directly without skipping validation
      if (proxyRes.status === 400 || proxyRes.status === 413 || proxyRes.status === 502) {
        throw new Error(proxyError);
      }
    }
  } catch (err) {
    if (proxyError && err instanceof Error && err.message === proxyError) {
      throw err;
    }
    proxyError = err instanceof Error ? err.message : String(err);
  }

  // Fallback to direct browser fetch (useful when running as a static build without server.ts)
  if (!text) {
    fetchedVia = 'direct';
    let res: Response;
    try {
      res = await fetch(queryUrl, {method: 'GET', cache: 'no-store'});
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Could not reach endpoint via proxy or browser. ${proxyError ? `Proxy: ${proxyError}. ` : ''}Browser: ${detail}`,
      );
    }

    if (!res.ok) {
      throw new Error(
        `Endpoint returned HTTP ${res.status}. Verify the ArcGIS layer URL ends in /0 (or layer number).`,
      );
    }
    text = await res.text();
  }

  const bytes = new TextEncoder().encode(text).byteLength;
  if (bytes > MAX_RAW_FILE_BYTES) {
    throw new Error(
      `Refused response (${formatBytes(bytes)}): exceeds ${formatBytes(MAX_RAW_FILE_BYTES)} single-layer limit.`,
    );
  }
  void fetchedVia;

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Response is not valid JSON/GeoJSON.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.error && typeof obj.error === 'object') {
    const e = obj.error as {message?: string};
    throw new Error(`GIS service error: ${e.message ?? 'Unknown ArcGIS query error'}`);
  }
  if (obj.type !== 'FeatureCollection' || !Array.isArray(obj.features)) {
    throw new Error('Response is not a GeoJSON FeatureCollection.');
  }
  if (obj.features.length === 0) {
    throw new Error('Endpoint returned 0 features inside Collin, Dallas, and Tarrant counties.');
  }
  if (obj.features.length > MAX_FEATURES_PER_LAYER) {
    throw new Error(
      `Refused response (${obj.features.length.toLocaleString()} features): exceeds ${MAX_FEATURES_PER_LAYER.toLocaleString()} feature cap.`,
    );
  }

  const fc = parsed as GeoJSONFeatureCollection;
  const cache = await caches.open(API_CACHE_NAME);
  await cache.put(
    apiCacheKey(layerId),
    new Response(text, {headers: {'Content-Type': 'application/geo+json'}}),
  );

  const meta: ApiLayerMeta = {
    layerId,
    sourceUrl: rawUrl.trim(),
    queryUrl,
    fetchedAt: new Date().toISOString(),
    featureCount: fc.features.length,
    bytes,
    attribution: `Live API connector (${new URL(queryUrl).hostname})`,
  };

  const existing = loadApiLayerMetas();
  existing[layerId] = meta;
  saveApiLayerMetas(existing);

  return {meta, fc};
}

export async function loadAllCachedApiLayers(): Promise<{
  entries: Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord; meta: ApiLayerMeta}>;
}> {
  const entries: Record<
    string,
    {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord; meta: ApiLayerMeta}
  > = {};
  if (typeof window === 'undefined' || !('caches' in window)) return {entries};

  const metas = loadApiLayerMetas();
  const keys = Object.keys(metas);
  if (keys.length === 0) return {entries};

  try {
    const cache = await caches.open(API_CACHE_NAME);
    for (const layerId of keys) {
      const meta = metas[layerId];
      const match = await cache.match(apiCacheKey(layerId));
      if (!match) continue;
      const fc = (await match.json()) as GeoJSONFeatureCollection;
      const syntheticPack: InstalledPackRecord = {
        packId: `api-${layerId}`,
        name: 'API Connector',
        version: 'live',
        region: 'Texas (statewide)',
        attribution: meta.attribution,
        packHash: 'api-live',
        installedAt: meta.fetchedAt,
        origin: 'local-import',
        totalBytes: meta.bytes,
        acceptedLayers: [layerId],
        rejectedLayers: [],
        layerOutcomes: [],
        bbox: [-97.58, 32.51, -96.26, 33.44],
        cacheName: API_CACHE_NAME,
      };
      entries[layerId] = {fc, pack: syntheticPack, meta};
    }
  } catch {
    // Skip unreadable API cache cleanly
  }
  return {entries};
}

export async function deleteCachedApiLayer(layerId: string): Promise<Record<string, ApiLayerMeta>> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await caches.open(API_CACHE_NAME);
      await cache.delete(apiCacheKey(layerId));
    } catch {
      // Ignore
    }
  }
  const metas = loadApiLayerMetas();
  delete metas[layerId];
  saveApiLayerMetas(metas);
  return metas;
}
