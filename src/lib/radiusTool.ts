import {haversineMiles, type FieldNote} from './fieldTools';
import type {GeoJSONFeatureCollection} from './types';

export const RADIUS_PRESETS_MI = [5, 10, 25, 50, 100, 250] as const;
export const KM_PER_MILE = 1.609344;

export interface RadiusCircleState {
  centerLng: number;
  centerLat: number;
  radiusMiles: number;
  unit: 'mi' | 'km';
  showConcentric: boolean;
}

/**
 * Compute a destination point on a sphere given origin, bearing (degrees),
 * and distance in miles. Purely offline — zero external API calls.
 */
function destinationPoint(
  lng: number,
  lat: number,
  bearingDeg: number,
  distanceMiles: number,
): [number, number] {
  const R = 3958.7613;
  const angDist = distanceMiles / R;
  const bearing = (bearingDeg * Math.PI) / 180;
  const lat1 = (lat * Math.PI) / 180;
  const lng1 = (lng * Math.PI) / 180;

  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);
  const sinAng = Math.sin(angDist);
  const cosAng = Math.cos(angDist);

  const sinLat2 = sinLat1 * cosAng + cosLat1 * sinAng * Math.cos(bearing);
  const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));
  const y = Math.sin(bearing) * sinAng * cosLat1;
  const x = cosAng - sinLat1 * Math.sin(lat2);
  const lng2 = lng1 + Math.atan2(y, x);

  return [(lng2 * 180) / Math.PI, (lat2 * 180) / Math.PI];
}

function buildRingPolygon(
  lng: number,
  lat: number,
  radiusMiles: number,
  steps = 72,
): number[][] {
  const coords: number[][] = [];
  for (let i = 0; i <= steps; i++) {
    const bearing = (i * 360) / steps;
    coords.push(destinationPoint(lng, lat, bearing, radiusMiles));
  }
  return coords;
}

/**
 * Build GeoJSON FeatureCollections for the active offline radius tool overlay.
 */
export function buildRadiusOverlayGeoJson(radius: RadiusCircleState | null): {
  polygons: GeoJSONFeatureCollection;
  center: GeoJSONFeatureCollection;
} {
  if (!radius || radius.radiusMiles <= 0) {
    return {
      polygons: {type: 'FeatureCollection', features: []},
      center: {type: 'FeatureCollection', features: []},
    };
  }

  const rings = radius.showConcentric
    ? [radius.radiusMiles * 0.5, radius.radiusMiles, radius.radiusMiles * 1.5]
    : [radius.radiusMiles];

  const polygons: GeoJSONFeatureCollection = {
    type: 'FeatureCollection',
    features: rings.map((r, idx) => ({
      type: 'Feature',
      properties: {
        radiusMiles: Number(r.toFixed(2)),
        isPrimary: radius.showConcentric ? idx === 1 : true,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [buildRingPolygon(radius.centerLng, radius.centerLat, r)],
      },
    })),
  };

  const center: GeoJSONFeatureCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {
          radiusMiles: radius.radiusMiles,
        },
        geometry: {
          type: 'Point',
          coordinates: [radius.centerLng, radius.centerLat],
        },
      },
    ],
  };

  return {polygons, center};
}

export function countNotesInsideRadius(
  notes: FieldNote[],
  radius: RadiusCircleState | null,
): number {
  if (!radius) return 0;
  let count = 0;
  for (const n of notes) {
    const d = haversineMiles(
      {lng: radius.centerLng, lat: radius.centerLat},
      {lng: n.lng, lat: n.lat},
    );
    if (d <= radius.radiusMiles) count += 1;
  }
  return count;
}

export function formatRadiusValue(miles: number, unit: 'mi' | 'km'): string {
  if (unit === 'km') {
    return `${(miles * KM_PER_MILE).toFixed(1)} km`;
  }
  return `${miles.toFixed(miles < 10 ? 1 : 0)} mi`;
}
