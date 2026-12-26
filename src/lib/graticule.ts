import type {GeoJSONFeatureCollection} from './types';

/**
 * Statewide Texas bounding box for zooming out across Texas or clipping statewide API queries.
 */
export const TEXAS_BOUNDS: [[number, number], [number, number]] = [
  [-106.7, 25.8],
  [-93.5, 36.5],
];

/**
 * Contiguous United States bounding box for viewing nationwide county boundaries.
 */
export const CONUS_BOUNDS: [[number, number], [number, number]] = [
  [-125.0, 24.4],
  [-66.9, 49.4],
];

/**
 * Generates a lightweight, purely local latitude/longitude graticule covering
 * the contiguous U.S. (5° spacing), Texas (1° spacing), and North Texas
 * (0.25° spacing) so coordinates stay crisp with zero external tiles.
 */
export function buildLocalGraticule(): GeoJSONFeatureCollection {
  const features: GeoJSONFeatureCollection['features'] = [];

  // Contiguous U.S. 5-degree grid
  for (let lng = -125; lng <= -65; lng += 5) {
    features.push({
      type: 'Feature',
      properties: {axis: 'lng', scope: 'us', value: `${Math.abs(lng)}°W`},
      geometry: {
        type: 'LineString',
        coordinates: [
          [lng, 24],
          [lng, 50],
        ],
      },
    });
  }
  for (let lat = 25; lat <= 50; lat += 5) {
    features.push({
      type: 'Feature',
      properties: {axis: 'lat', scope: 'us', value: `${lat}°N`},
      geometry: {
        type: 'LineString',
        coordinates: [
          [-125, lat],
          [-65, lat],
        ],
      },
    });
  }

  // Statewide Texas 1-degree drafting grid
  for (let lng = -107; lng <= -93; lng += 1) {
    features.push({
      type: 'Feature',
      properties: {axis: 'lng', scope: 'tx', value: `${Math.abs(lng)}°W`},
      geometry: {
        type: 'LineString',
        coordinates: [
          [lng, 25],
          [lng, 37],
        ],
      },
    });
  }
  for (let lat = 25; lat <= 37; lat += 1) {
    features.push({
      type: 'Feature',
      properties: {axis: 'lat', scope: 'tx', value: `${lat}°N`},
      geometry: {
        type: 'LineString',
        coordinates: [
          [-107, lat],
          [-93, lat],
        ],
      },
    });
  }

  // Fine 0.25-degree grid over Collin / Dallas / Tarrant
  for (let lng = -98.0; lng <= -95.75 + 0.001; lng += 0.25) {
    if (Number.isInteger(lng)) continue;
    features.push({
      type: 'Feature',
      properties: {axis: 'lng', scope: 'dfw', value: `${Math.abs(lng).toFixed(2)}°W`},
      geometry: {
        type: 'LineString',
        coordinates: [
          [lng, 32.0],
          [lng, 34.0],
        ],
      },
    });
  }
  for (let lat = 32.0; lat <= 34.0 + 0.001; lat += 0.25) {
    if (Number.isInteger(lat)) continue;
    features.push({
      type: 'Feature',
      properties: {axis: 'lat', scope: 'dfw', value: `${lat.toFixed(2)}°N`},
      geometry: {
        type: 'LineString',
        coordinates: [
          [-98.0, lat],
          [-95.75, lat],
        ],
      },
    });
  }

  return {type: 'FeatureCollection', features};
}

/**
 * Builds label anchor points at each county's Census internal point (INTPTLAT / INTPTLON)
 * so county labels render purely offline using standard canvas text — no external glyph PBF CDN!
 */
export function extractCountyCentroids(
  countiesFc: GeoJSONFeatureCollection | undefined,
): Array<{name: string; geoid: string; lng: number; lat: number}> {
  if (!countiesFc) return [];
  const results: Array<{name: string; geoid: string; lng: number; lat: number}> = [];
  for (const f of countiesFc.features) {
    const p = f.properties ?? {};
    const lat = Number(p.INTPTLAT ?? p.CENTLAT);
    const lng = Number(p.INTPTLON ?? p.CENTLON);
    const name = String(p.BASENAME ?? p.NAME ?? '').trim();
    const geoid = String(p.GEOID ?? '');
    if (name && Number.isFinite(lat) && Number.isFinite(lng)) {
      results.push({name, geoid, lng, lat});
    }
  }
  return results;
}
