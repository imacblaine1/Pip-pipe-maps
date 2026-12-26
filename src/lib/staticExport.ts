import type {FieldNote, SavedRouteOverlay} from './fieldTools';
import {buildNotesGeoJson, buildRoutesGeoJson} from './fieldTools';
import {isLayerClearedInRegistry, LAYER_BY_ID} from './layerRegistry';
import type {UploadedLayerMeta} from './mapUploads';
import type {GeoJSONFeatureCollection, InstalledPackRecord} from './types';

export interface ViewportBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

function coordInBounds(lng: number, lat: number, b: ViewportBounds): boolean {
  return lng >= b.west && lng <= b.east && lat >= b.south && lat <= b.north;
}

function computeGeometryBbox(geometry: unknown): [number, number, number, number] | null {
  if (!geometry || typeof geometry !== 'object') return null;
  const g = geometry as {type?: string; coordinates?: unknown};
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visit = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (node.length >= 2 && typeof node[0] === 'number' && typeof node[1] === 'number') {
      const lng = node[0];
      const lat = node[1];
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      return;
    }
    for (const child of node) {
      visit(child);
    }
  };

  visit(g.coordinates);
  if (!Number.isFinite(minLng)) return null;
  return [minLng, minLat, maxLng, maxLat];
}

function bboxIntersects(bbox: [number, number, number, number], view: ViewportBounds): boolean {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  return maxLng >= view.west && minLng <= view.east && maxLat >= view.south && minLat <= view.north;
}

export interface LocalAreaExportStats {
  featureCount: number;
  layerNames: string[];
  bytes: number;
}

/**
 * Build an offline GeoJSON FeatureCollection containing only currently visible
 * cleared registry layers, visible custom layers, pinned field notes, and
 * visible saved routes intersecting the current viewport bounds.
 * Blocked, terms-pending, and unavailable layers are never exported.
 */
export function buildViewportGeoJsonExport(params: {
  bounds: ViewportBounds;
  zoom: number;
  layerData: Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}>;
  visibility: Record<string, boolean>;
  uploadedMetas: UploadedLayerMeta[];
  fieldNotes: FieldNote[];
  savedRoutes: SavedRouteOverlay[];
}): {featureCollection: GeoJSONFeatureCollection; stats: LocalAreaExportStats} {
  const {bounds, zoom, layerData, visibility, uploadedMetas, fieldNotes, savedRoutes} = params;
  const outFeatures: GeoJSONFeatureCollection['features'] = [];
  const layerNames: string[] = [];

  // 1. Cleared registry layers that are visible
  for (const [layerId, entry] of Object.entries(layerData)) {
    const def = LAYER_BY_ID.get(layerId);
    if (!def) continue;
    if (!isLayerClearedInRegistry(layerId) || !visibility[layerId]) continue;

    let added = 0;
    for (const feat of entry.fc.features) {
      const fbox = computeGeometryBbox(feat.geometry);
      if (!fbox || !bboxIntersects(fbox, bounds)) continue;
      outFeatures.push({
        ...feat,
        properties: {
          ...(feat.properties ?? {}),
          _pipLayerId: layerId,
          _pipLayerLabel: def.label,
        },
      });
      added += 1;
    }
    if (added > 0) layerNames.push(`${def.label} (${added})`);
  }

  // 2. Visible custom uploaded layers
  for (const meta of uploadedMetas) {
    if (!meta.isCustom || !meta.visible) continue;
    const entry = layerData[meta.layerId];
    if (!entry) continue;

    let added = 0;
    for (const feat of entry.fc.features) {
      const fbox = computeGeometryBbox(feat.geometry);
      if (!fbox || !bboxIntersects(fbox, bounds)) continue;
      outFeatures.push({
        ...feat,
        properties: {
          ...(feat.properties ?? {}),
          _pipLayerId: meta.layerId,
          _pipLayerLabel: meta.label,
        },
      });
      added += 1;
    }
    if (added > 0) layerNames.push(`${meta.label} (${added})`);
  }

  // 3. Field notes inside current viewport
  const notesInView = fieldNotes.filter((n) => coordInBounds(n.lng, n.lat, bounds));
  if (notesInView.length > 0) {
    const notesFc = buildNotesGeoJson(notesInView);
    for (const feat of notesFc.features) {
      outFeatures.push({
        ...feat,
        properties: {
          ...(feat.properties ?? {}),
          _pipLayerId: 'field_notes',
          _pipLayerLabel: 'Pinned notes',
        },
      });
    }
    layerNames.push(`Pinned notes (${notesInView.length})`);
  }

  // 4. Visible saved route overlays intersecting viewport
  const {lines, points} = buildRoutesGeoJson(savedRoutes, []);
  let routeAdded = 0;
  for (const feat of lines.features) {
    const fbox = computeGeometryBbox(feat.geometry);
    if (!fbox || !bboxIntersects(fbox, bounds)) continue;
    outFeatures.push({
      ...feat,
      properties: {
        ...(feat.properties ?? {}),
        _pipLayerId: 'route_overlay',
        _pipLayerLabel: 'Saved route overlays',
      },
    });
    routeAdded += 1;
  }
  for (const feat of points.features) {
    const fbox = computeGeometryBbox(feat.geometry);
    if (!fbox || !bboxIntersects(fbox, bounds)) continue;
    outFeatures.push({
      ...feat,
      properties: {
        ...(feat.properties ?? {}),
        _pipLayerId: 'route_waypoint',
        _pipLayerLabel: 'Saved route waypoints',
      },
    });
  }
  if (routeAdded > 0) layerNames.push(`Saved routes (${routeAdded})`);

  const featureCollection = {
    type: 'FeatureCollection' as const,
    metadata: {
      app: 'pip pipe maps',
      exportedAt: new Date().toISOString(),
      zoom: Number(zoom.toFixed(2)),
      bounds: [
        Number(bounds.west.toFixed(4)),
        Number(bounds.south.toFixed(4)),
        Number(bounds.east.toFixed(4)),
        Number(bounds.north.toFixed(4)),
      ],
      attribution: 'U.S. Census TIGER/Line; USDOT/BTS/FRA Rail; FHWA NHFN; local notes & custom layers',
      note: 'Offline static local-area extract — no external basemap tiles or blocked layers included.',
    },
    features: outFeatures,
  } as GeoJSONFeatureCollection;

  const serialized = JSON.stringify(featureCollection);
  return {
    featureCollection,
    stats: {
      featureCount: outFeatures.length,
      layerNames,
      bytes: serialized.length,
    },
  };
}

/**
 * Trigger a browser download of text/JSON content without opening a new tab.
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatSnapshotFilename(
  ext: 'png' | 'geojson' | 'geojson.gz' | 'json',
  center: {lat: number; lng: number},
  zoom: number,
  areaTag?: string,
): string {
  const latStr = center.lat.toFixed(2);
  const lngStr = center.lng.toFixed(2);
  const zStr = Math.round(zoom);
  const tag = areaTag && areaTag !== 'current' ? `_${areaTag}` : `_${latStr}_${lngStr}_z${zStr}`;
  return `pip-pipe-map${tag}.${ext}`;
}

export type ExportAreaPresetId = 'current' | 'ntx' | 'tx' | 'conus';

export const EXPORT_AREA_PRESETS: Array<{
  id: ExportAreaPresetId;
  label: string;
  bounds?: [[number, number], [number, number]];
}> = [
  {id: 'current', label: 'Current view'},
  {id: 'ntx', label: 'NTX', bounds: [[-97.58, 32.51], [-96.26, 33.44]]},
  {id: 'tx', label: 'TX', bounds: [[-106.7, 25.8], [-93.45, 36.55]]},
  {id: 'conus', label: 'U.S.', bounds: [[-125.0, 24.3], [-66.8, 49.5]]},
];

export async function gzipStringToBlob(text: string): Promise<Blob | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const encoder = new TextEncoder();
    const input = encoder.encode(text);
    const stream = new Blob([input]).stream().pipeThrough(new CompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    return new Blob([buffer], {type: 'application/gzip'});
  } catch {
    return null;
  }
}

export function buildOfflineBundleJson(params: {
  areaLabel: string;
  featureCollection: GeoJSONFeatureCollection;
  fieldNotes: FieldNote[];
  savedRoutes: SavedRouteOverlay[];
  evClicker?: unknown;
  expansionSlots?: unknown;
}): string {
  return JSON.stringify(
    {
      schema: 'pip-pipe-offline-bundle/1',
      app: 'pip pipe maps',
      exportedAt: new Date().toISOString(),
      area: params.areaLabel,
      note: 'Offline bundle containing cleared/custom map clip plus local notes, routes, EV stats, and expansion slots. No external basemap tiles or blocked layers.',
      mapData: params.featureCollection,
      notes: params.fieldNotes,
      routes: params.savedRoutes,
      evClicker: params.evClicker ?? null,
      expansionSlots: params.expansionSlots ?? [],
    },
    null,
    2,
  );
}
