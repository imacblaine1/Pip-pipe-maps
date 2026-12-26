import type {GeoJSONFeatureCollection} from './types';

export const STORAGE_KEY_NOTES = 'ntx-map:field-notes:v1';
export const STORAGE_KEY_ROUTES = 'ntx-map:route-overlays:v1';
export const STORAGE_KEY_EV = 'ntx-map:ev-clicker:v1';

export type NoteCategory =
  | 'general'
  | 'zoning'
  | 'overpass_height'
  | 'bridge'
  | 'construction'
  | 'floodplain'
  | 'power_line'
  | 'sewer_tunnel'
  | 'exit_sign'
  | 'intersection'
  | 'ev_sighting'
  | 'hazard';

export const NOTE_CATEGORY_META: Record<
  NoteCategory,
  {label: string; shortLabel: string; color: string}
> = {
  general: {label: 'General note', shortLabel: 'Note', color: '#1f4e5f'},
  zoning: {label: 'Zoning area / district', shortLabel: 'Zone', color: '#5c4b8a'},
  overpass_height: {label: 'Overpass height', shortLabel: 'Height', color: '#b54224'},
  bridge: {label: 'Bridge observation', shortLabel: 'Bridge', color: '#7d3030'},
  construction: {label: 'Highway construction', shortLabel: 'Work', color: '#a85a12'},
  floodplain: {label: 'Floodplain / high water', shortLabel: 'Flood', color: '#24668a'},
  power_line: {label: 'Power grid / electrical line', shortLabel: 'Power', color: '#996c15'},
  sewer_tunnel: {label: 'Sewer line / tunnel', shortLabel: 'Util', color: '#4f5d66'},
  exit_sign: {label: 'Exit / street sign', shortLabel: 'Sign', color: '#2b5f4e'},
  intersection: {label: 'Intersection', shortLabel: 'Intx', color: '#4d5b6a'},
  ev_sighting: {label: 'EV sighting', shortLabel: 'EV', color: '#2d6a4f'},
  hazard: {label: 'Clearance / hazard', shortLabel: 'Hazard', color: '#8c2d19'},
};

export interface FieldNote {
  id: string;
  category: NoteCategory;
  title: string;
  body: string;
  /** Optional clearance text, e.g. "13' 6\"" */
  clearanceHeight?: string;
  /** Optional exit or sign identifier, e.g. "Exit 428A" */
  signCode?: string;
  /** Optional zoning district code, e.g. "R-7.5", "MF-2", "CR", "IR", "PD-193" */
  zoningCode?: string;
  lng: number;
  lat: number;
  createdAt: string;
}

export interface RouteWaypoint {
  lng: number;
  lat: number;
  label?: string;
}

export interface SavedRouteOverlay {
  id: string;
  name: string;
  notes: string;
  waypoints: RouteWaypoint[];
  visible: boolean;
  createdAt: string;
}

export interface EvClickerState {
  sessionCount: number;
  totalCount: number;
  byDay: Record<string, number>;
  lastTapAt: string | null;
}

export type MapInteractionMode = 'inspect' | 'add_note' | 'draw_route';

export function todayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Great-circle straight-line distance in miles (NOT driving route distance).
 */
export function haversineMiles(
  a: {lng: number; lat: number},
  b: {lng: number; lat: number},
): number {
  const R = 3958.7613;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const MAX_ROUTE_WAYPOINTS = 50;

export interface RouteHubPoint {
  id: string;
  name: string;
  state: string;
  region: 'TX' | 'US';
  lng: number;
  lat: number;
}

/**
 * 35 real Texas & U.S. hub/junction quick-add points for offline straight-line
 * waypoint planning (supports up to 50 waypoints per route, plus custom map taps).
 */
export const ROUTE_HUB_POINTS: RouteHubPoint[] = [
  // Texas hubs & major junctions (20)
  {id: 'tx-dallas', name: 'Dallas (I-35E / I-30)', state: 'TX', region: 'TX', lng: -96.797, lat: 32.7767},
  {id: 'tx-ftworth', name: 'Fort Worth (I-35W / I-20)', state: 'TX', region: 'TX', lng: -97.3308, lat: 32.7555},
  {id: 'tx-plano', name: 'Plano (US-75 / PGBT)', state: 'TX', region: 'TX', lng: -96.6989, lat: 33.0198},
  {id: 'tx-denton', name: 'Denton (I-35E / I-35W split)', state: 'TX', region: 'TX', lng: -97.1331, lat: 33.2148},
  {id: 'tx-waco', name: 'Waco (I-35 / US-84)', state: 'TX', region: 'TX', lng: -97.1467, lat: 31.5493},
  {id: 'tx-austin', name: 'Austin (I-35 / US-290)', state: 'TX', region: 'TX', lng: -97.7431, lat: 30.2672},
  {id: 'tx-sanantonio', name: 'San Antonio (I-35 / I-10 / I-37)', state: 'TX', region: 'TX', lng: -98.4936, lat: 29.4241},
  {id: 'tx-houston', name: 'Houston (I-10 / I-45 / I-69)', state: 'TX', region: 'TX', lng: -95.3698, lat: 29.7604},
  {id: 'tx-beaumont', name: 'Beaumont (I-10 / Port)', state: 'TX', region: 'TX', lng: -94.1266, lat: 30.0802},
  {id: 'tx-tyler', name: 'Tyler (I-20 / US-69)', state: 'TX', region: 'TX', lng: -95.3011, lat: 32.3513},
  {id: 'tx-texarkana', name: 'Texarkana (I-30 / US-59)', state: 'TX', region: 'TX', lng: -94.0477, lat: 33.4251},
  {id: 'tx-wichitafalls', name: 'Wichita Falls (I-44 / US-287)', state: 'TX', region: 'TX', lng: -98.4934, lat: 33.9137},
  {id: 'tx-abilene', name: 'Abilene (I-20 / US-83)', state: 'TX', region: 'TX', lng: -99.7331, lat: 32.4487},
  {id: 'tx-midland', name: 'Midland / Odessa (I-20)', state: 'TX', region: 'TX', lng: -102.0779, lat: 31.9973},
  {id: 'tx-lubbock', name: 'Lubbock (I-27 / US-84)', state: 'TX', region: 'TX', lng: -101.8552, lat: 33.5779},
  {id: 'tx-amarillo', name: 'Amarillo (I-40 / I-27)', state: 'TX', region: 'TX', lng: -101.8313, lat: 35.222},
  {id: 'tx-elpaso', name: 'El Paso (I-10 / Border Port)', state: 'TX', region: 'TX', lng: -106.485, lat: 31.7619},
  {id: 'tx-laredo', name: 'Laredo (I-35 / Port)', state: 'TX', region: 'TX', lng: -99.5075, lat: 27.5036},
  {id: 'tx-corpus', name: 'Corpus Christi (I-37 / Port)', state: 'TX', region: 'TX', lng: -97.3964, lat: 27.8006},
  {id: 'tx-mcallen', name: 'McAllen / RGV (I-2 / I-69C)', state: 'TX', region: 'TX', lng: -98.23, lat: 26.2034},
  // U.S. interstate & rail hubs (15)
  {id: 'us-okc', name: 'Oklahoma City (I-35 / I-40)', state: 'OK', region: 'US', lng: -97.5164, lat: 35.4676},
  {id: 'us-tulsa', name: 'Tulsa (I-44 / US-75)', state: 'OK', region: 'US', lng: -95.9928, lat: 36.154},
  {id: 'us-shreveport', name: 'Shreveport (I-20 / I-49)', state: 'LA', region: 'US', lng: -93.7502, lat: 32.5252},
  {id: 'us-littlerock', name: 'Little Rock (I-30 / I-40)', state: 'AR', region: 'US', lng: -92.2896, lat: 34.7465},
  {id: 'us-neworleans', name: 'New Orleans (I-10 / Port)', state: 'LA', region: 'US', lng: -90.0715, lat: 29.9511},
  {id: 'us-memphis', name: 'Memphis (I-40 / I-55 / Rail Hub)', state: 'TN', region: 'US', lng: -90.049, lat: 35.1495},
  {id: 'us-kc', name: 'Kansas City (I-35 / I-70)', state: 'MO', region: 'US', lng: -94.5786, lat: 39.0997},
  {id: 'us-albuquerque', name: 'Albuquerque (I-40 / I-25)', state: 'NM', region: 'US', lng: -106.6504, lat: 35.0844},
  {id: 'us-denver', name: 'Denver (I-25 / I-70)', state: 'CO', region: 'US', lng: -104.9903, lat: 39.7392},
  {id: 'us-chicago', name: 'Chicago (I-90 / Rail Hub)', state: 'IL', region: 'US', lng: -87.6298, lat: 41.8781},
  {id: 'us-atlanta', name: 'Atlanta (I-75 / I-85 / I-20)', state: 'GA', region: 'US', lng: -84.388, lat: 33.749},
  {id: 'us-phoenix', name: 'Phoenix (I-10 / I-17)', state: 'AZ', region: 'US', lng: -112.074, lat: 33.4484},
  {id: 'us-la', name: 'Los Angeles (I-10 / Port)', state: 'CA', region: 'US', lng: -118.2437, lat: 34.0522},
  {id: 'us-miami', name: 'Miami (I-95 / Port)', state: 'FL', region: 'US', lng: -80.1918, lat: 25.7617},
  {id: 'us-seattle', name: 'Seattle (I-5 / I-90 / Port)', state: 'WA', region: 'US', lng: -122.3321, lat: 47.6062},
];

export function routeTotalStraightLineMiles(waypoints: RouteWaypoint[]): number {
  let total = 0;
  for (let i = 1; i < waypoints.length; i++) {
    total += haversineMiles(waypoints[i - 1], waypoints[i]);
  }
  return total;
}

export function routeLegMiles(waypoints: RouteWaypoint[]): number[] {
  const legs: number[] = [0];
  for (let i = 1; i < waypoints.length; i++) {
    legs.push(haversineMiles(waypoints[i - 1], waypoints[i]));
  }
  return legs;
}

export function exportRouteToGeoJson(
  name: string,
  waypoints: RouteWaypoint[],
  notes: string,
): string {
  const totalMiles = routeTotalStraightLineMiles(waypoints);
  const legs = routeLegMiles(waypoints);
  const features = [
    ...(waypoints.length >= 2
      ? [
          {
            type: 'Feature',
            properties: {
              name,
              notes,
              waypointCount: waypoints.length,
              straightLineMiles: Number(totalMiles.toFixed(2)),
              planner: 'pip pipe maps offline waypoint overlay',
            },
            geometry: {
              type: 'LineString',
              coordinates: waypoints.map((w) => [w.lng, w.lat]),
            },
          },
        ]
      : []),
    ...waypoints.map((w, idx) => ({
      type: 'Feature',
      properties: {
        routeName: name,
        order: idx + 1,
        label: w.label ?? `Waypoint ${idx + 1}`,
        legMilesFromPrev: Number((legs[idx] ?? 0).toFixed(2)),
      },
      geometry: {
        type: 'Point',
        coordinates: [w.lng, w.lat],
      },
    })),
  ];

  return JSON.stringify(
    {
      type: 'FeatureCollection',
      metadata: {
        app: 'pip pipe maps',
        exportedAt: new Date().toISOString(),
        note: 'Offline straight-line waypoint route — verify real road clearances and routing separately.',
      },
      features,
    },
    null,
    2,
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportRouteToGpx(
  name: string,
  waypoints: RouteWaypoint[],
  notes: string,
): string {
  const safeName = escapeXml(name || 'pip pipe route');
  const safeNotes = escapeXml(notes || 'Offline straight-line waypoint overlay');
  const pts = waypoints
    .map((w, idx) => {
      const label = escapeXml(w.label ?? `WP ${idx + 1}`);
      return `      <rtept lat="${w.lat.toFixed(6)}" lon="${w.lng.toFixed(6)}"><name>${label}</name></rtept>`;
    })
    .join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="pip pipe maps" xmlns="http://www.topografix.com/GPX/1/1">',
    `  <metadata><name>${safeName}</name><desc>${safeNotes}</desc><time>${new Date().toISOString()}</time></metadata>`,
    '  <rte>',
    `    <name>${safeName}</name>`,
    `    <desc>${safeNotes}</desc>`,
    pts,
    '  </rte>',
    '</gpx>',
  ].join('\n');
}

export function loadFieldNotes(): FieldNote[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_NOTES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FieldNote[]) : [];
  } catch {
    return [];
  }
}

export function saveFieldNotes(notes: FieldNote[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_NOTES, JSON.stringify(notes));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadSavedRoutes(): SavedRouteOverlay[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ROUTES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedRouteOverlay[]) : [];
  } catch {
    return [];
  }
}

export function saveSavedRoutes(routes: SavedRouteOverlay[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_ROUTES, JSON.stringify(routes));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadEvClicker(): EvClickerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EV);
    if (!raw) {
      return {sessionCount: 0, totalCount: 0, byDay: {}, lastTapAt: null};
    }
    const parsed = JSON.parse(raw) as Partial<EvClickerState>;
    return {
      sessionCount: typeof parsed.sessionCount === 'number' ? parsed.sessionCount : 0,
      totalCount: typeof parsed.totalCount === 'number' ? parsed.totalCount : 0,
      byDay: parsed.byDay && typeof parsed.byDay === 'object' ? parsed.byDay : {},
      lastTapAt: typeof parsed.lastTapAt === 'string' ? parsed.lastTapAt : null,
    };
  } catch {
    return {sessionCount: 0, totalCount: 0, byDay: {}, lastTapAt: null};
  }
}

export function saveEvClicker(state: EvClickerState): void {
  try {
    localStorage.setItem(STORAGE_KEY_EV, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function buildNotesGeoJson(notes: FieldNote[]): GeoJSONFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: notes.map((n) => ({
      type: 'Feature',
      properties: {
        id: n.id,
        category: n.category,
        categoryLabel: NOTE_CATEGORY_META[n.category].label,
        title: n.title,
        body: n.body,
        clearanceHeight: n.clearanceHeight ?? '',
        signCode: n.signCode ?? '',
        zoningCode: n.zoningCode ?? '',
        color: NOTE_CATEGORY_META[n.category].color,
        createdAt: n.createdAt,
        lat: n.lat,
        lng: n.lng,
      },
      geometry: {
        type: 'Point',
        coordinates: [n.lng, n.lat],
      },
    })),
  };
}

export function buildRoutesGeoJson(
  savedRoutes: SavedRouteOverlay[],
  draftWaypoints: RouteWaypoint[],
): {lines: GeoJSONFeatureCollection; points: GeoJSONFeatureCollection} {
  const lineFeatures: GeoJSONFeatureCollection['features'] = [];
  const pointFeatures: GeoJSONFeatureCollection['features'] = [];

  for (const route of savedRoutes) {
    if (!route.visible || route.waypoints.length === 0) continue;
    if (route.waypoints.length >= 2) {
      lineFeatures.push({
        type: 'Feature',
        properties: {
          id: route.id,
          name: route.name,
          notes: route.notes,
          isDraft: false,
          miles: routeTotalStraightLineMiles(route.waypoints).toFixed(2),
          waypointCount: route.waypoints.length,
        },
        geometry: {
          type: 'LineString',
          coordinates: route.waypoints.map((w) => [w.lng, w.lat]),
        },
      });
    }
    route.waypoints.forEach((w, idx) => {
      pointFeatures.push({
        type: 'Feature',
        properties: {
          routeId: route.id,
          name: route.name,
          index: idx + 1,
          isDraft: false,
          isEndpoint: idx === 0 || idx === route.waypoints.length - 1,
        },
        geometry: {
          type: 'Point',
          coordinates: [w.lng, w.lat],
        },
      });
    });
  }

  if (draftWaypoints.length >= 2) {
    lineFeatures.push({
      type: 'Feature',
      properties: {
        id: '__draft__',
        name: 'Draft route',
        isDraft: true,
        miles: routeTotalStraightLineMiles(draftWaypoints).toFixed(2),
        waypointCount: draftWaypoints.length,
      },
      geometry: {
        type: 'LineString',
        coordinates: draftWaypoints.map((w) => [w.lng, w.lat]),
      },
    });
  }
  draftWaypoints.forEach((w, idx) => {
    pointFeatures.push({
      type: 'Feature',
      properties: {
        routeId: '__draft__',
        name: 'Draft route',
        index: idx + 1,
        isDraft: true,
        isEndpoint: idx === 0 || idx === draftWaypoints.length - 1,
      },
      geometry: {
        type: 'Point',
        coordinates: [w.lng, w.lat],
      },
    });
  });

  return {
    lines: {type: 'FeatureCollection', features: lineFeatures},
    points: {type: 'FeatureCollection', features: pointFeatures},
  };
}
