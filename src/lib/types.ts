export type RegistryStatus =
  | 'available'
  | 'cleared-to-plan'
  | 'restricted'
  | 'unconfirmed'
  | 'unavailable';

export type ClearanceState =
  | 'cleared'
  | 'blocked'
  | 'terms-to-capture'
  | 'unavailable';

export type GeometryKind = 'polygon' | 'line' | 'point';

export interface LayerDefinition {
  id: string;
  label: string;
  group:
    | 'Base & Corridors'
    | 'Restricted (TxDOT)'
    | 'Terms Pending'
    | 'No Source Yet'
    | 'Expansion Slots';
  status: RegistryStatus;
  clearance: ClearanceState;
  statusLabel: string;
  reason: string;
  sourceNote: string;
  sourceName: string;
  publisher: string;
  geometry: GeometryKind;
  color: string;
  accentColor?: string;
  dashed?: boolean;
  defaultVisible: boolean;
  candidateUrls?: Array<{label: string; url: string}>;
}

export interface PackManifestLayer {
  id: string;
  clearance: ClearanceState | string;
  file: string;
  source?: string;
  featureCount?: number;
}

export interface PackManifestFile {
  path: string;
  format: string;
  layerId: string;
  bytes: number;
  uncompressedBytes?: number;
  sha256: string;
  featureCount?: number;
  geometryType?: string;
}

export interface PackManifestV2 {
  schema: 'ntx-pack-manifest/2';
  packId: string;
  name: string;
  description?: string;
  version: string;
  createdAt?: string;
  region: string;
  counties: string[];
  bbox: [number, number, number, number];
  attribution: string;
  license?: string;
  layers: PackManifestLayer[];
  files: PackManifestFile[];
  packHash: string;
}

export interface VerificationLayerOutcome {
  layerId: string;
  file: string;
  accepted: boolean;
  reason: string;
  bytesVerified: number;
  sha256Prefix: string;
  featureCount: number;
  format: string;
}

export interface InstalledPackRecord {
  packId: string;
  name: string;
  description?: string;
  version: string;
  region: string;
  attribution: string;
  packHash: string;
  installedAt: string;
  origin: 'bundled' | 'downloaded-gz' | 'local-import';
  totalBytes: number;
  acceptedLayers: string[];
  rejectedLayers: VerificationLayerOutcome[];
  layerOutcomes: VerificationLayerOutcome[];
  bbox: [number, number, number, number];
  cacheName: string;
}

export interface GeoJSONFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    properties: Record<string, unknown> | null;
    geometry: {
      type: string;
      coordinates: unknown;
    } | null;
  }>;
}

export interface InspectedFeature {
  layerId: string;
  layerLabel: string;
  attribution: string;
  packName: string;
  geometryType: string;
  properties: Record<string, unknown>;
  lngLat?: [number, number];
}

export interface PackStorageStatus {
  secureContext: boolean;
  hasCacheStorage: boolean;
  hasCryptoSubtle: boolean;
  hasServiceWorker: boolean;
  hasDecompressionStream: boolean;
  storageSupported: boolean;
  persisted: boolean | null;
  usageBytes: number | null;
  quotaBytes: number | null;
}

export type TestResultStatus = 'untested' | 'pass' | 'fail';

export interface TestStepItem {
  id: string;
  category: string;
  title: string;
  instruction: string;
  expected: string;
}

export interface TestStepState {
  status: TestResultStatus;
  note: string;
  updatedAt?: string;
}
