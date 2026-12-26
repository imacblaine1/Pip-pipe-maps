import {getCountyCenterCoords, STATE_ABBR_BY_FIPS} from './countyLinks';
import type {GeoJSONFeatureCollection} from './types';

export interface CountySearchResult {
  geoid: string;
  name: string;
  stateAbbr: string;
  lat: number;
  lng: number;
  properties: Record<string, unknown>;
}

/**
 * Offline search over bundled U.S. county boundaries (3,144 features).
 * Supports "Travis", "Harris County", "Cook, IL", or 5-digit FIPS "48113".
 */
export function searchCountiesOffline(
  fc: GeoJSONFeatureCollection | undefined,
  query: string,
  limit = 6,
): CountySearchResult[] {
  if (!fc || fc.features.length === 0) return [];
  const raw = query.trim().toLowerCase();
  if (raw.length < 2) return [];

  // Optional ", ST" state filter
  let namePart = raw;
  let stateFilter: string | null = null;
  const commaMatch = raw.match(/^([^,]+),\s*([a-z]{2})$/i);
  if (commaMatch) {
    namePart = commaMatch[1].trim();
    stateFilter = commaMatch[2].toUpperCase();
  }
  namePart = namePart.replace(/\s+county$/i, '').trim();
  if (!namePart) return [];

  const isFips = /^\d{5}$/.test(namePart);
  const scored: Array<{score: number; item: CountySearchResult}> = [];

  for (const f of fc.features) {
    const p = (f.properties ?? {}) as Record<string, unknown>;
    const geoid = String(p.GEOID ?? '').padStart(5, '0');
    const stateFips = String(p.STATE ?? geoid.slice(0, 2)).padStart(2, '0');
    const stateAbbr = STATE_ABBR_BY_FIPS[stateFips] ?? '';
    if (stateFilter && stateAbbr !== stateFilter) continue;

    const baseName = String(p.BASENAME ?? p.NAME ?? '').trim();
    if (!baseName) continue;
    const baseLower = baseName.toLowerCase();

    let score = 0;
    if (isFips) {
      if (geoid === namePart) score = 120;
      else continue;
    } else if (baseLower === namePart) {
      score = stateFips === '48' ? 105 : 100;
    } else if (baseLower.startsWith(namePart)) {
      score = stateFips === '48' ? 88 : 80;
    } else if (baseLower.includes(namePart)) {
      score = stateFips === '48' ? 62 : 55;
    } else {
      continue;
    }

    const center = getCountyCenterCoords(p, fc);
    if (!center) continue;
    scored.push({
      score,
      item: {
        geoid,
        name: baseName,
        stateAbbr,
        lat: center.lat,
        lng: center.lng,
        properties: p,
      },
    });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.item.name.localeCompare(b.item.name) ||
      a.item.stateAbbr.localeCompare(b.item.stateAbbr),
  );
  return scored.slice(0, limit).map((s) => s.item);
}
