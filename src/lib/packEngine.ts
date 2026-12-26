import {isLayerClearedBoth} from './layerRegistry';
import type {
  GeoJSONFeatureCollection,
  InstalledPackRecord,
  PackManifestFile,
  PackManifestV2,
  PackStorageStatus,
  VerificationLayerOutcome,
} from './types';

export const PACK_SCHEMA = 'ntx-pack-manifest/2';
export const CACHE_PREFIX = 'ntx-pack-v1-';
export const STORAGE_KEY_PACKS = 'ntx-map:installed-packs:v1';
export const STORAGE_KEY_CORE_DISMISSED = 'ntx-map:core-dismissed:v1';
export const STORAGE_KEY_FREIGHT_DISMISSED = 'ntx-map:freight-dismissed:v1';
export const STORAGE_KEY_TEXAS_CORE_DISMISSED = 'ntx-map:texas-core-dismissed:v1';
export const STORAGE_KEY_TEXAS_FREIGHT_DISMISSED = 'ntx-map:texas-freight-dismissed:v1';
export const STORAGE_KEY_US_COUNTIES_DISMISSED = 'ntx-map:us-counties-dismissed:v1';
export const STORAGE_KEY_US_FREIGHT_DISMISSED = 'ntx-map:us-freight-dismissed:v1';
export const STORAGE_KEY_US_RAILS_DISMISSED = 'ntx-map:us-rails-dismissed:v1';
export const STORAGE_KEY_US_AIRPORTS_DISMISSED = 'ntx-map:us-airports-dismissed:v1';
export const STORAGE_KEY_US_HARBORS_DISMISSED = 'ntx-map:us-harbors-dismissed:v1';
export const STORAGE_KEY_US_DOCKS_DISMISSED = 'ntx-map:us-docks-dismissed:v1';
export const STORAGE_KEY_VISIBILITY = 'ntx-map:layer-visibility:v1';

// Size & feature limits enforced to prevent phone jank until vector tiling exists.
export const MAX_RAW_FILE_BYTES = 8 * 1024 * 1024; // 8 MB per uncompressed file
export const MAX_GZ_FILE_BYTES = 4 * 1024 * 1024; // 4 MB per compressed .gz file
export const MAX_PACK_TOTAL_BYTES = 16 * 1024 * 1024; // 16 MB per pack
export const MAX_FEATURES_PER_LAYER = 15_000;

export const ALLOWED_EXTENSIONS = ['.geojson', '.json', '.geojson.gz', '.json.gz', '.gz'];

export const BUNDLED_US_COUNTIES_MANIFEST_URL = '/data/packs/us-counties/manifest.json';
export const BUNDLED_US_COUNTIES_GZ_MANIFEST_URL = '/data/packs/us-counties/manifest-gz.json';
export const BUNDLED_US_RAILS_MANIFEST_URL = '/data/packs/us-rails/manifest.json';
export const BUNDLED_US_RAILS_GZ_MANIFEST_URL = '/data/packs/us-rails/manifest-gz.json';
export const BUNDLED_US_FREIGHT_MANIFEST_URL = '/data/packs/us-freight/manifest.json';
export const BUNDLED_US_FREIGHT_GZ_MANIFEST_URL = '/data/packs/us-freight/manifest-gz.json';
export const BUNDLED_US_AIRPORTS_MANIFEST_URL = '/data/packs/us-airports/manifest.json';
export const BUNDLED_US_AIRPORTS_GZ_MANIFEST_URL = '/data/packs/us-airports/manifest-gz.json';
export const BUNDLED_US_HARBORS_MANIFEST_URL = '/data/packs/us-harbors/manifest.json';
export const BUNDLED_US_HARBORS_GZ_MANIFEST_URL = '/data/packs/us-harbors/manifest-gz.json';
export const BUNDLED_US_DOCKS_MANIFEST_URL = '/data/packs/us-docks/manifest.json';
export const BUNDLED_US_DOCKS_GZ_MANIFEST_URL = '/data/packs/us-docks/manifest-gz.json';
export const BUNDLED_TEXAS_CORE_MANIFEST_URL = '/data/packs/texas-core/manifest.json';
export const BUNDLED_TEXAS_FREIGHT_MANIFEST_URL = '/data/packs/texas-freight/manifest.json';
export const BUNDLED_CORE_MANIFEST_URL = '/data/packs/core-ntx/manifest.json';
export const BUNDLED_CORE_GZ_MANIFEST_URL = '/data/packs/core-ntx/manifest-gz.json';
export const BUNDLED_FREIGHT_MANIFEST_URL = '/data/packs/ntx-freight/manifest.json';

export function hasAllowedExtension(path: string): boolean {
  const lower = path.toLowerCase().trim();
  if (lower.includes('..') || lower.startsWith('/')) return false;
  return ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function isGzipPath(path: string): boolean {
  return path.toLowerCase().trim().endsWith('.gz');
}

export function isSecureOfflineCapable(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    Boolean(window.isSecureContext) &&
    'caches' in window &&
    'crypto' in window &&
    Boolean(window.crypto?.subtle) &&
    'serviceWorker' in navigator
  );
}

export async function getPackStorageStatus(): Promise<PackStorageStatus> {
  const secureContext = typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false;
  const hasCacheStorage = typeof window !== 'undefined' && 'caches' in window;
  const hasCryptoSubtle =
    typeof window !== 'undefined' && 'crypto' in window && Boolean(window.crypto?.subtle);
  const hasServiceWorker = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const hasDecompressionStream = typeof DecompressionStream !== 'undefined';

  const storageSupported =
    typeof navigator !== 'undefined' &&
    'storage' in navigator &&
    typeof navigator.storage.estimate === 'function';

  let persisted: boolean | null = null;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  if (storageSupported) {
    try {
      if (typeof navigator.storage.persisted === 'function') {
        persisted = await navigator.storage.persisted();
      }
      const estimate = await navigator.storage.estimate();
      usageBytes = typeof estimate.usage === 'number' ? estimate.usage : null;
      quotaBytes = typeof estimate.quota === 'number' ? estimate.quota : null;
    } catch {
      // Ignore quota API denial in restricted contexts
    }
  }

  return {
    secureContext,
    hasCacheStorage,
    hasCryptoSubtle,
    hasServiceWorker,
    hasDecompressionStream,
    storageSupported,
    persisted,
    usageBytes,
    quotaBytes,
  };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !('storage' in navigator) ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (!window.crypto?.subtle) {
    throw new Error('Web Crypto (crypto.subtle) is unavailable. HTTPS or localhost is required.');
  }
  const digest = await window.crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function computeCanonicalPackHash(manifest: {
  schema: string;
  packId: string;
  version: string;
  files: PackManifestFile[];
}): Promise<string> {
  const sorted = manifest.files
    .slice()
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((f) => [f.layerId, f.path, f.bytes, f.sha256.toLowerCase()].join('|'));
  const canonical = [manifest.schema, manifest.packId, manifest.version, ...sorted].join('\n');
  const encoded = new TextEncoder().encode(canonical);
  return sha256Hex(encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength));
}

export function validateManifestShape(raw: unknown): PackManifestV2 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Manifest is not a valid JSON object.');
  }
  const m = raw as Record<string, unknown>;
  if (m.schema !== PACK_SCHEMA) {
    throw new Error(`Unsupported manifest schema "${String(m.schema)}". Expected "${PACK_SCHEMA}".`);
  }
  if (typeof m.packId !== 'string' || !/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(m.packId)) {
    throw new Error('Manifest packId is missing or invalid.');
  }
  if (typeof m.name !== 'string' || m.name.trim().length === 0) {
    throw new Error('Manifest name is required.');
  }
  if (typeof m.version !== 'string' || m.version.trim().length === 0) {
    throw new Error('Manifest version is required.');
  }
  if (typeof m.attribution !== 'string' || m.attribution.trim().length === 0) {
    throw new Error('Manifest attribution is required.');
  }
  if (typeof m.packHash !== 'string' || !/^[a-f0-9]{64}$/i.test(m.packHash)) {
    throw new Error('Manifest packHash must be a 64-character SHA-256 hex digest.');
  }
  if (!Array.isArray(m.layers) || m.layers.length === 0) {
    throw new Error('Manifest must declare at least one layer.');
  }
  if (!Array.isArray(m.files) || m.files.length === 0) {
    throw new Error('Manifest must list at least one data file.');
  }
  if (
    !Array.isArray(m.bbox) ||
    m.bbox.length !== 4 ||
    m.bbox.some((n) => typeof n !== 'number' || !Number.isFinite(n))
  ) {
    throw new Error('Manifest bbox must be a 4-number [minLng, minLat, maxLng, maxLat] array.');
  }

  let declaredTotal = 0;
  for (const file of m.files) {
    if (!file || typeof file !== 'object') {
      throw new Error('Invalid file entry in manifest.');
    }
    const f = file as Record<string, unknown>;
    if (typeof f.path !== 'string' || !hasAllowedExtension(f.path)) {
      throw new Error(
        `Refused file "${String(f.path)}": only GeoJSON/JSON and .gz formats are allowed.`,
      );
    }
    if (typeof f.bytes !== 'number' || f.bytes <= 0 || !Number.isInteger(f.bytes)) {
      throw new Error(`Invalid byte length for "${f.path}".`);
    }
    if (typeof f.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(f.sha256)) {
      throw new Error(`Invalid SHA-256 digest for "${f.path}".`);
    }
    const maxForFile = isGzipPath(f.path) ? MAX_GZ_FILE_BYTES : MAX_RAW_FILE_BYTES;
    if (f.bytes > maxForFile) {
      throw new Error(
        `Refused "${f.path}" (${formatBytes(f.bytes)}): exceeds single-layer limit (${formatBytes(maxForFile)}).`,
      );
    }
    declaredTotal += f.bytes;
  }

  if (declaredTotal > MAX_PACK_TOTAL_BYTES) {
    throw new Error(
      `Refused pack (${formatBytes(declaredTotal)}): exceeds total pack limit (${formatBytes(MAX_PACK_TOTAL_BYTES)}).`,
    );
  }

  return m as unknown as PackManifestV2;
}

async function decompressGzipWithLimit(buffer: ArrayBuffer, limitBytes: number): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support DecompressionStream("gzip").');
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
      throw new Error(
        `Refused decompressed layer: exceeds ${formatBytes(limitBytes)} size limit (prevents mobile jank).`,
      );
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

function validateGeoJson(text: string, layerId: string): GeoJSONFeatureCollection {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Layer "${layerId}" is not valid JSON.`);
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`Layer "${layerId}" payload is not a JSON object.`);
  }
  const fc = parsed as Record<string, unknown>;
  if (fc.type !== 'FeatureCollection' || !Array.isArray(fc.features)) {
    throw new Error(`Layer "${layerId}" must be a GeoJSON FeatureCollection.`);
  }
  if (fc.features.length > MAX_FEATURES_PER_LAYER) {
    throw new Error(
      `Refused "${layerId}" (${fc.features.length.toLocaleString()} features): exceeds ${MAX_FEATURES_PER_LAYER.toLocaleString()}-feature limit until tiling exists.`,
    );
  }
  return parsed as GeoJSONFeatureCollection;
}

export function loadInstalledPackRecords(): InstalledPackRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PACKS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InstalledPackRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveInstalledPackRecords(records: InstalledPackRecord[]): void {
  localStorage.setItem(STORAGE_KEY_PACKS, JSON.stringify(records));
}

export function isCorePackDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_CORE_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setCorePackDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(STORAGE_KEY_CORE_DISMISSED, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY_CORE_DISMISSED);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function isFreightPackDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_FREIGHT_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setFreightPackDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(STORAGE_KEY_FREIGHT_DISMISSED, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY_FREIGHT_DISMISSED);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function isTexasCoreDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_TEXAS_CORE_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setTexasCoreDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(STORAGE_KEY_TEXAS_CORE_DISMISSED, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY_TEXAS_CORE_DISMISSED);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function isTexasFreightDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_TEXAS_FREIGHT_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setTexasFreightDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(STORAGE_KEY_TEXAS_FREIGHT_DISMISSED, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY_TEXAS_FREIGHT_DISMISSED);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function isUsCountiesDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_US_COUNTIES_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setUsCountiesDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(STORAGE_KEY_US_COUNTIES_DISMISSED, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY_US_COUNTIES_DISMISSED);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function isUsFreightDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_US_FREIGHT_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setUsFreightDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(STORAGE_KEY_US_FREIGHT_DISMISSED, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY_US_FREIGHT_DISMISSED);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function isUsRailsDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_US_RAILS_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setUsRailsDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(STORAGE_KEY_US_RAILS_DISMISSED, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY_US_RAILS_DISMISSED);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function isUsAirportsDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_US_AIRPORTS_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setUsAirportsDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(STORAGE_KEY_US_AIRPORTS_DISMISSED, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY_US_AIRPORTS_DISMISSED);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function isUsHarborsDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_US_HARBORS_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setUsHarborsDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(STORAGE_KEY_US_HARBORS_DISMISSED, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY_US_HARBORS_DISMISSED);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function isUsDocksDismissed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_US_DOCKS_DISMISSED) === '1';
  } catch {
    return false;
  }
}

export function setUsDocksDismissed(dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(STORAGE_KEY_US_DOCKS_DISMISSED, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY_US_DOCKS_DISMISSED);
    }
  } catch {
    // Ignore storage quota issues
  }
}

function cacheKeyForLayer(packId: string, layerId: string): string {
  return `https://local-pack.invalid/${encodeURIComponent(packId)}/${encodeURIComponent(layerId)}.geojson`;
}

/**
 * Verifies a pack manifest and file buffers, enforces hard clearance gating & size caps,
 * writes accepted layer GeoJSON payloads to Cache Storage, and records metadata in localStorage.
 */
export async function verifyAndInstallPack(
  manifestRaw: unknown,
  fetchFileBuffer: (file: PackManifestFile) => Promise<ArrayBuffer>,
  origin: InstalledPackRecord['origin'],
  unlockedIds?: Set<string>,
): Promise<{
  record: InstalledPackRecord;
  layerData: Record<string, GeoJSONFeatureCollection>;
}> {
  if (!isSecureOfflineCapable()) {
    throw new Error(
      'HTTPS or localhost is required for offline verification (Service Worker, Cache Storage, and crypto.subtle).',
    );
  }

  const manifest = validateManifestShape(manifestRaw);
  const expectedPackHash = await computeCanonicalPackHash(manifest);
  if (expectedPackHash.toLowerCase() !== manifest.packHash.toLowerCase()) {
    throw new Error(
      `packHash mismatch. Expected ${manifest.packHash.slice(0, 12)}…, computed ${expectedPackHash.slice(0, 12)}…. Pack rejected.`,
    );
  }

  const layerOutcomes: VerificationLayerOutcome[] = [];
  const acceptedLayers: string[] = [];
  const rejectedLayers: VerificationLayerOutcome[] = [];
  const layerData: Record<string, GeoJSONFeatureCollection> = {};
  let totalBytes = 0;

  const manifestLayerMap = new Map(manifest.layers.map((l) => [l.id, l]));

  for (const file of manifest.files) {
    // 1. Check hard clearance gating first
    const manifestLayer = manifestLayerMap.get(file.layerId);
    const gate = isLayerClearedBoth(file.layerId, manifestLayer?.clearance);
    void unlockedIds;
    if (!gate.allowed) {
      const outcome: VerificationLayerOutcome = {
        layerId: file.layerId,
        file: file.path,
        accepted: false,
        reason: gate.reason,
        bytesVerified: 0,
        sha256Prefix: file.sha256.slice(0, 12),
        featureCount: 0,
        format: file.format,
      };
      layerOutcomes.push(outcome);
      rejectedLayers.push(outcome);
      continue;
    }

    // 2. Fetch raw file buffer and verify exact byte size
    const buffer = await fetchFileBuffer(file);
    if (buffer.byteLength !== file.bytes) {
      throw new Error(
        `File size mismatch for "${file.path}": expected ${file.bytes} bytes, got ${buffer.byteLength} bytes.`,
      );
    }

    // 3. Verify exact SHA-256 digest of raw file bytes
    const actualHash = await sha256Hex(buffer);
    if (actualHash.toLowerCase() !== file.sha256.toLowerCase()) {
      throw new Error(
        `SHA-256 mismatch for "${file.path}": expected ${file.sha256.slice(0, 12)}…, got ${actualHash.slice(0, 12)}….`,
      );
    }

    // 4. Decompress if .gz, enforcing raw size limit while streaming
    const text = isGzipPath(file.path)
      ? await decompressGzipWithLimit(buffer, MAX_RAW_FILE_BYTES)
      : new TextDecoder().decode(buffer);

    if (!isGzipPath(file.path) && buffer.byteLength > MAX_RAW_FILE_BYTES) {
      throw new Error(
        `Refused "${file.path}": exceeds ${formatBytes(MAX_RAW_FILE_BYTES)} layer size limit.`,
      );
    }

    // 5. Validate GeoJSON schema and feature cap
    const fc = validateGeoJson(text, file.layerId);
    totalBytes += buffer.byteLength;

    layerData[file.layerId] = fc;
    acceptedLayers.push(file.layerId);
    layerOutcomes.push({
      layerId: file.layerId,
      file: file.path,
      accepted: true,
      reason: 'Verified size, SHA-256, packHash, format, and dual clearance gate.',
      bytesVerified: buffer.byteLength,
      sha256Prefix: actualHash.slice(0, 12),
      featureCount: fc.features.length,
      format: isGzipPath(file.path) ? 'geojson.gz' : 'geojson',
    });
  }

  // Persist verified GeoJSON payloads in Cache Storage
  const cacheName = `${CACHE_PREFIX}${manifest.packId}`;
  const cache = await caches.open(cacheName);
  // Clear stale entries if reinstalling
  const oldKeys = await cache.keys();
  await Promise.all(oldKeys.map((req) => cache.delete(req)));

  for (const [layerId, fc] of Object.entries(layerData)) {
    const response = new Response(JSON.stringify(fc), {
      headers: {
        'Content-Type': 'application/geo+json',
        'X-Pack-Id': manifest.packId,
        'X-Pack-Hash': manifest.packHash,
      },
    });
    await cache.put(cacheKeyForLayer(manifest.packId, layerId), response);
  }

  const record: InstalledPackRecord = {
    packId: manifest.packId,
    name: manifest.name,
    description: manifest.description,
    version: manifest.version,
    region: manifest.region,
    attribution: manifest.attribution,
    packHash: manifest.packHash,
    installedAt: new Date().toISOString(),
    origin,
    totalBytes,
    acceptedLayers,
    rejectedLayers,
    layerOutcomes,
    bbox: manifest.bbox,
    cacheName,
  };

  const existing = loadInstalledPackRecords().filter((p) => p.packId !== record.packId);
  saveInstalledPackRecords([record, ...existing]);
  if (manifest.packId === 'core-ntx') {
    setCorePackDismissed(false);
  }
  if (manifest.packId === 'ntx-freight') {
    setFreightPackDismissed(false);
  }
  if (manifest.packId === 'texas-core') {
    setTexasCoreDismissed(false);
  }
  if (manifest.packId === 'texas-freight') {
    setTexasFreightDismissed(false);
  }
  if (manifest.packId === 'us-counties' || manifest.packId === 'us-counties-gz') {
    setUsCountiesDismissed(false);
  }
  if (manifest.packId === 'us-freight' || manifest.packId === 'us-freight-gz') {
    setUsFreightDismissed(false);
  }
  if (manifest.packId === 'us-rails' || manifest.packId === 'us-rails-gz') {
    setUsRailsDismissed(false);
  }
  if (manifest.packId === 'us-airports' || manifest.packId === 'us-airports-gz') {
    setUsAirportsDismissed(false);
  }
  if (manifest.packId === 'us-harbors' || manifest.packId === 'us-harbors-gz') {
    setUsHarborsDismissed(false);
  }
  if (manifest.packId === 'us-docks' || manifest.packId === 'us-docks-gz') {
    setUsDocksDismissed(false);
  }

  return {record, layerData};
}

export async function installPackFromUrl(
  manifestUrl: string,
  origin: InstalledPackRecord['origin'],
  unlockedIds?: Set<string>,
): Promise<{
  record: InstalledPackRecord;
  layerData: Record<string, GeoJSONFeatureCollection>;
}> {
  const res = await fetch(manifestUrl, {cache: 'no-store'});
  if (!res.ok) {
    throw new Error(`Failed to fetch manifest (${res.status}).`);
  }
  const manifest = await res.json();
  const baseUrl = manifestUrl.slice(0, manifestUrl.lastIndexOf('/') + 1);

  return verifyAndInstallPack(
    manifest,
    async (file) => {
      const fileRes = await fetch(baseUrl + file.path, {cache: 'no-store'});
      if (!fileRes.ok) {
        throw new Error(`Failed to fetch pack file "${file.path}" (${fileRes.status}).`);
      }
      return fileRes.arrayBuffer();
    },
    origin,
    unlockedIds,
  );
}

export async function installPackFromLocalFiles(
  fileList: FileList,
  unlockedIds?: Set<string>,
): Promise<{
  record: InstalledPackRecord;
  layerData: Record<string, GeoJSONFeatureCollection>;
}> {
  const files = Array.from(fileList);
  const manifestFile = files.find((f) => f.name.toLowerCase().endsWith('manifest.json') || f.name.toLowerCase().endsWith('.json'));
  if (!manifestFile) {
    throw new Error('Select a manifest.json file along with its GeoJSON or .gz data files.');
  }

  // Prefer manifest*.json explicitly if multiple JSON files exist
  const explicitManifest =
    files.find((f) => /^manifest.*\.json$/i.test(f.name)) ?? manifestFile;
  const manifestText = await explicitManifest.text();
  let manifestJson: unknown;
  try {
    manifestJson = JSON.parse(manifestText);
  } catch {
    throw new Error(`"${explicitManifest.name}" is not valid JSON.`);
  }

  const byName = new Map(files.map((f) => [f.name.toLowerCase(), f]));

  return verifyAndInstallPack(
    manifestJson,
    async (entry) => {
      const baseName = entry.path.split('/').pop()?.toLowerCase() ?? entry.path.toLowerCase();
      const matched = byName.get(baseName);
      if (!matched) {
        throw new Error(`Missing pack file "${entry.path}". Select it together with the manifest.`);
      }
      return matched.arrayBuffer();
    },
    'local-import',
    unlockedIds,
  );
}

export async function loadAllCachedPackData(
  records: InstalledPackRecord[],
  unlockedIds?: Set<string>,
): Promise<{
  dataByLayer: Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}>;
}> {
  const dataByLayer: Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}> = {};
  if (typeof window === 'undefined' || !('caches' in window)) {
    return {dataByLayer};
  }

  // Load oldest first so newest installed pack wins per layer if duplicated
  const ordered = records.slice().reverse();
  for (const pack of ordered) {
    try {
      const cache = await caches.open(pack.cacheName);
      for (const layerId of pack.acceptedLayers) {
        // Hard clearance gate enforced at render/hydration time — always enforced
        const gate = isLayerClearedBoth(layerId, 'cleared');
        if (!gate.allowed) continue;
        const match = await cache.match(cacheKeyForLayer(pack.packId, layerId));
        if (!match) continue;
        const fc = (await match.json()) as GeoJSONFeatureCollection;
        dataByLayer[layerId] = {fc, pack};
      }
    } catch {
      // Skip unreadable cache bucket cleanly
    }
  }

  return {dataByLayer};
}

export async function deleteInstalledPack(packId: string): Promise<InstalledPackRecord[]> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    await caches.delete(`${CACHE_PREFIX}${packId}`);
  }
  const remaining = loadInstalledPackRecords().filter((p) => p.packId !== packId);
  saveInstalledPackRecords(remaining);
  if (packId === 'core-ntx') {
    setCorePackDismissed(true);
  }
  if (packId === 'ntx-freight') {
    setFreightPackDismissed(true);
  }
  if (packId === 'texas-core') {
    setTexasCoreDismissed(true);
  }
  if (packId === 'texas-freight') {
    setTexasFreightDismissed(true);
  }
  if (packId === 'us-counties' || packId === 'us-counties-gz') {
    setUsCountiesDismissed(true);
  }
  if (packId === 'us-freight' || packId === 'us-freight-gz') {
    setUsFreightDismissed(true);
  }
  if (packId === 'us-rails' || packId === 'us-rails-gz') {
    setUsRailsDismissed(true);
  }
  if (packId === 'us-airports' || packId === 'us-airports-gz') {
    setUsAirportsDismissed(true);
  }
  if (packId === 'us-harbors' || packId === 'us-harbors-gz') {
    setUsHarborsDismissed(true);
  }
  if (packId === 'us-docks' || packId === 'us-docks-gz') {
    setUsDocksDismissed(true);
  }
  return remaining;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function sqMetersToSqMiles(sqm: unknown): string | null {
  const n = typeof sqm === 'number' ? sqm : Number(sqm);
  if (!Number.isFinite(n) || n <= 0) return null;
  return (n / 2_589_988.110336).toFixed(1);
}
