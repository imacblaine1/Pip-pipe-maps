import {formatBytes} from './packEngine';
import type {GeoJSONFeatureCollection, GeometryKind, InstalledPackRecord} from './types';

export const UPLOADS_CACHE_NAME = 'ntx-uploads-v1';
export const STORAGE_KEY_UPLOADED_LAYERS = 'ntx-map:uploaded-layers:v1';

// Slightly larger caps than core packs so statewide Texas downloads plug in smoothly
export const MAX_UPLOAD_RAW_BYTES = 12 * 1024 * 1024; // 12 MB uncompressed
export const MAX_UPLOAD_GZ_BYTES = 4 * 1024 * 1024; // 4 MB compressed .gz
export const MAX_UPLOAD_FEATURES = 25_000;

export const UPLOAD_COLOR_SWATCHES = [
  '#0f766e', // teal
  '#1d4ed8', // blue
  '#b45309', // amber
  '#7c3aed', // violet
  '#be123c', // crimson
  '#374151', // slate
];

export interface UploadedLayerMeta {
  layerId: string;
  label: string;
  fileName: string;
  format: 'geojson' | 'kml' | 'gpx' | 'geojson.gz';
  isCustom: boolean;
  geometry: GeometryKind;
  color: string;
  featureCount: number;
  bytes: number;
  bbox: [number, number, number, number];
  uploadedAt: string;
  visible: boolean;
}

function uploadCacheKey(layerId: string): string {
  return `https://local-upload.invalid/${encodeURIComponent(layerId)}.geojson`;
}

function sanitizeCustomId(label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const stamp = Date.now().toString(36).slice(-4);
  return `upload_${slug || 'map'}_${stamp}`;
}

export function loadUploadedLayerMetas(): UploadedLayerMeta[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_UPLOADED_LAYERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UploadedLayerMeta[]) : [];
  } catch {
    return [];
  }
}

export function saveUploadedLayerMetas(metas: UploadedLayerMeta[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_UPLOADED_LAYERS, JSON.stringify(metas));
  } catch {
    // Ignore storage quota issues
  }
}

async function decompressGzip(buffer: ArrayBuffer, limitBytes: number): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support gzip decompression. Upload uncompressed .geojson instead.');
  }
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const {value, done} = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > limitBytes) {
      await reader.cancel();
      throw new Error(`Decompressed file exceeds ${formatBytes(limitBytes)} upload cap.`);
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function parseKmlCoordList(raw: string): number[][] {
  return raw
    .trim()
    .split(/\s+/)
    .map((tuple) => tuple.split(',').map(Number))
    .filter((nums) => nums.length >= 2 && Number.isFinite(nums[0]) && Number.isFinite(nums[1]))
    .map((nums) => [nums[0], nums[1]]);
}

function parseKmlToGeoJson(xmlText: string): GeoJSONFeatureCollection {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('KML file could not be parsed as valid XML.');
  }

  const features: GeoJSONFeatureCollection['features'] = [];
  const placemarks = Array.from(doc.getElementsByTagName('Placemark'));

  const readText = (el: Element, tag: string): string =>
    el.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';

  for (const pm of placemarks) {
    const name = readText(pm, 'name');
    const description = readText(pm, 'description');
    const props: Record<string, unknown> = {};
    if (name) props.name = name;
    if (description) props.description = description;

    // ExtendedData / SimpleData attributes
    for (const sd of Array.from(pm.getElementsByTagName('SimpleData'))) {
      const k = sd.getAttribute('name');
      const v = sd.textContent?.trim();
      if (k && v) props[k] = v;
    }
    for (const d of Array.from(pm.getElementsByTagName('Data'))) {
      const k = d.getAttribute('name');
      const v = d.getElementsByTagName('value')[0]?.textContent?.trim();
      if (k && v) props[k] = v;
    }

    const points = Array.from(pm.getElementsByTagName('Point'));
    for (const pt of points) {
      const coords = parseKmlCoordList(readText(pt, 'coordinates'));
      if (coords.length > 0) {
        features.push({
          type: 'Feature',
          properties: {...props},
          geometry: {type: 'Point', coordinates: coords[0]},
        });
      }
    }

    const lines = Array.from(pm.getElementsByTagName('LineString'));
    for (const ln of lines) {
      const coords = parseKmlCoordList(readText(ln, 'coordinates'));
      if (coords.length >= 2) {
        features.push({
          type: 'Feature',
          properties: {...props},
          geometry: {type: 'LineString', coordinates: coords},
        });
      }
    }

    const polygons = Array.from(pm.getElementsByTagName('Polygon'));
    for (const poly of polygons) {
      const outer = poly.getElementsByTagName('outerBoundaryIs')[0];
      const ringEl = outer?.getElementsByTagName('coordinates')[0] ?? poly.getElementsByTagName('coordinates')[0];
      if (!ringEl?.textContent) continue;
      const ring = parseKmlCoordList(ringEl.textContent);
      if (ring.length >= 3) {
        const first = ring[0];
        const last = ring[ring.length - 1];
        if (first[0] !== last[0] || first[1] !== last[1]) {
          ring.push([first[0], first[1]]);
        }
        features.push({
          type: 'Feature',
          properties: {...props},
          geometry: {type: 'Polygon', coordinates: [ring]},
        });
      }
    }
  }

  if (features.length === 0) {
    throw new Error('KML file contained no Point, LineString, or Polygon placemarks.');
  }
  return {type: 'FeatureCollection', features};
}

function parseGpxToGeoJson(xmlText: string): GeoJSONFeatureCollection {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('GPX file could not be parsed as valid XML.');
  }

  const features: GeoJSONFeatureCollection['features'] = [];
  const readText = (el: Element, tag: string): string =>
    el.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';

  for (const wpt of Array.from(doc.getElementsByTagName('wpt'))) {
    const lat = Number(wpt.getAttribute('lat'));
    const lon = Number(wpt.getAttribute('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const name = readText(wpt, 'name');
    const desc = readText(wpt, 'desc');
    features.push({
      type: 'Feature',
      properties: {...(name ? {name} : {}), ...(desc ? {description: desc} : {})},
      geometry: {type: 'Point', coordinates: [lon, lat]},
    });
  }

  for (const rte of Array.from(doc.getElementsByTagName('rte'))) {
    const coords = Array.from(rte.getElementsByTagName('rtept'))
      .map((pt) => [Number(pt.getAttribute('lon')), Number(pt.getAttribute('lat'))])
      .filter(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat));
    if (coords.length >= 2) {
      const name = readText(rte, 'name');
      features.push({
        type: 'Feature',
        properties: name ? {name} : {},
        geometry: {type: 'LineString', coordinates: coords},
      });
    }
  }

  for (const trk of Array.from(doc.getElementsByTagName('trk'))) {
    const name = readText(trk, 'name');
    for (const seg of Array.from(trk.getElementsByTagName('trkseg'))) {
      const coords = Array.from(seg.getElementsByTagName('trkpt'))
        .map((pt) => [Number(pt.getAttribute('lon')), Number(pt.getAttribute('lat'))])
        .filter(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat));
      if (coords.length >= 2) {
        features.push({
          type: 'Feature',
          properties: name ? {name} : {},
          geometry: {type: 'LineString', coordinates: coords},
        });
      }
    }
  }

  if (features.length === 0) {
    throw new Error('GPX file contained no waypoints, routes, or track segments.');
  }
  return {type: 'FeatureCollection', features};
}

function collectCoords(coords: unknown, visit: (lng: number, lat: number) => void): void {
  if (!Array.isArray(coords) || coords.length === 0) return;
  if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
    visit(coords[0], coords[1]);
    return;
  }
  for (const item of coords) {
    collectCoords(item, visit);
  }
}

export function computeFeatureCollectionBbox(
  fc: GeoJSONFeatureCollection,
): [number, number, number, number] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  for (const f of fc.features) {
    if (!f?.geometry) continue;
    collectCoords(f.geometry.coordinates, (lng, lat) => {
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) return;
      if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return;
      if (lng < minLng) minLng = lng;
      if (lat < minLat) minLat = lat;
      if (lng > maxLng) maxLng = lng;
      if (lat > maxLat) maxLat = lat;
    });
  }

  if (!Number.isFinite(minLng)) {
    return [-97.58, 32.51, -96.26, 33.44];
  }
  return [minLng, minLat, maxLng, maxLat];
}

export function detectGeometryKind(fc: GeoJSONFeatureCollection): GeometryKind {
  let polygons = 0;
  let lines = 0;
  let points = 0;
  for (const f of fc.features.slice(0, 500)) {
    const t = f?.geometry?.type ?? '';
    if (t.includes('Polygon')) polygons++;
    else if (t.includes('LineString')) lines++;
    else if (t.includes('Point')) points++;
  }
  if (polygons >= lines && polygons >= points && polygons > 0) return 'polygon';
  if (lines >= points && lines > 0) return 'line';
  return 'point';
}

export function buildSyntheticUploadPack(meta: UploadedLayerMeta): InstalledPackRecord {
  return {
    packId: `upload-${meta.layerId}`,
    name: `Uploaded (${meta.fileName})`,
    version: 'local',
    region: 'Custom / Texas',
    attribution: `Uploaded locally (${meta.fileName})`,
    packHash: 'local-upload',
    installedAt: meta.uploadedAt,
    origin: 'local-import',
    totalBytes: meta.bytes,
    acceptedLayers: [meta.layerId],
    rejectedLayers: [],
    layerOutcomes: [],
    bbox: meta.bbox,
    cacheName: UPLOADS_CACHE_NAME,
  };
}

export async function parseAndCacheUploadedMap(params: {
  file: File;
  targetLayerId: string; // '__new__' or an existing registry layer ID
  customLabel: string;
  color: string;
}): Promise<{meta: UploadedLayerMeta; fc: GeoJSONFeatureCollection}> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    throw new Error('Offline map uploads require HTTPS or localhost (Cache Storage).');
  }

  const {file, targetLayerId, customLabel, color} = params;
  const lowerName = file.name.toLowerCase();
  const isGz = lowerName.endsWith('.gz');
  const isKml = lowerName.endsWith('.kml');
  const isGpx = lowerName.endsWith('.gpx');
  const isGeoJson = lowerName.endsWith('.geojson') || lowerName.endsWith('.json');

  if (!isGz && !isKml && !isGpx && !isGeoJson) {
    throw new Error('Unsupported format. Upload .geojson, .json, .geojson.gz, .kml, or .gpx.');
  }

  const maxBytes = isGz ? MAX_UPLOAD_GZ_BYTES : MAX_UPLOAD_RAW_BYTES;
  if (file.size > maxBytes) {
    throw new Error(
      `File is ${formatBytes(file.size)}, exceeding the ${formatBytes(maxBytes)} mobile cap.`,
    );
  }

  const buffer = await file.arrayBuffer();
  let text: string;
  let format: UploadedLayerMeta['format'] = 'geojson';

  if (isGz) {
    text = await decompressGzip(buffer, MAX_UPLOAD_RAW_BYTES);
    format = 'geojson.gz';
  } else {
    text = new TextDecoder().decode(buffer);
    if (isKml) format = 'kml';
    else if (isGpx) format = 'gpx';
    else format = 'geojson';
  }

  let fc: GeoJSONFeatureCollection;
  if (isKml) {
    fc = parseKmlToGeoJson(text);
  } else if (isGpx) {
    fc = parseGpxToGeoJson(text);
  } else {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('File is not valid JSON/GeoJSON.');
    }
    const obj = parsed as Record<string, unknown>;
    if (obj.type === 'Feature' && obj.geometry) {
      fc = {
        type: 'FeatureCollection',
        features: [parsed as GeoJSONFeatureCollection['features'][number]],
      };
    } else if (obj.type === 'FeatureCollection' && Array.isArray(obj.features)) {
      fc = parsed as GeoJSONFeatureCollection;
    } else {
      throw new Error('GeoJSON must be a FeatureCollection or single Feature.');
    }
  }

  if (fc.features.length === 0) {
    throw new Error('Uploaded map contained 0 features.');
  }
  if (fc.features.length > MAX_UPLOAD_FEATURES) {
    throw new Error(
      `Uploaded map has ${fc.features.length.toLocaleString()} features, exceeding the ${MAX_UPLOAD_FEATURES.toLocaleString()}-feature mobile limit. Filter or clip the file first.`,
    );
  }

  const isCustom = targetLayerId === '__new__';
  const fallbackName = file.name.replace(/\.(geojson|json|kml|gpx)(\.gz)?$/i, '').replace(/[_-]+/g, ' ').trim();
  const label = (customLabel.trim() || fallbackName || 'Uploaded map').slice(0, 64);
  const layerId = isCustom ? sanitizeCustomId(label) : targetLayerId;
  const serialized = JSON.stringify(fc);
  const bytes = new TextEncoder().encode(serialized).byteLength;

  const cache = await caches.open(UPLOADS_CACHE_NAME);
  await cache.put(
    uploadCacheKey(layerId),
    new Response(serialized, {headers: {'Content-Type': 'application/geo+json'}}),
  );

  const meta: UploadedLayerMeta = {
    layerId,
    label,
    fileName: file.name,
    format,
    isCustom,
    geometry: detectGeometryKind(fc),
    color,
    featureCount: fc.features.length,
    bytes,
    bbox: computeFeatureCollectionBbox(fc),
    uploadedAt: new Date().toISOString(),
    visible: true,
  };

  const existing = loadUploadedLayerMetas().filter((m) => m.layerId !== layerId);
  saveUploadedLayerMetas([meta, ...existing]);

  return {meta, fc};
}

export async function loadAllCachedUploadedLayers(): Promise<{
  metas: UploadedLayerMeta[];
  dataByLayer: Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}>;
}> {
  const metas = loadUploadedLayerMetas();
  const dataByLayer: Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}> = {};
  if (typeof window === 'undefined' || !('caches' in window) || metas.length === 0) {
    return {metas, dataByLayer};
  }

  try {
    const cache = await caches.open(UPLOADS_CACHE_NAME);
    for (const meta of metas) {
      const match = await cache.match(uploadCacheKey(meta.layerId));
      if (!match) continue;
      const fc = (await match.json()) as GeoJSONFeatureCollection;
      dataByLayer[meta.layerId] = {fc, pack: buildSyntheticUploadPack(meta)};
    }
  } catch {
    // Skip unreadable cache cleanly
  }
  return {metas, dataByLayer};
}

export async function deleteCachedUploadedLayer(layerId: string): Promise<UploadedLayerMeta[]> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await caches.open(UPLOADS_CACHE_NAME);
      await cache.delete(uploadCacheKey(layerId));
    } catch {
      // Ignore
    }
  }
  const remaining = loadUploadedLayerMetas().filter((m) => m.layerId !== layerId);
  saveUploadedLayerMetas(remaining);
  return remaining;
}
