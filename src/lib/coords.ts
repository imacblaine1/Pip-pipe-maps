export interface ParsedCoord {
  lat: number;
  lng: number;
  swappedFromLngLat?: boolean;
  detectedFormat: 'DD' | 'DDM' | 'DMS';
}

function clampValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Parses common latitude/longitude text formats offline:
 * - Decimal degrees: "32.7767, -96.7970", "32.7767 -96.7970", "32.7767N 96.7970W"
 * - Swapped GeoJSON order: "-96.7970, 32.7767" (auto-detected when |first| > 90)
 * - Degrees decimal minutes (DDM): "32° 46.6' N, 96° 47.8' W"
 * - Degrees minutes seconds (DMS): "32°46'36\"N 96°47'49\"W"
 */
export function parseCoordinateInput(raw: string): ParsedCoord | null {
  const cleaned = raw
    .trim()
    .replace(/[º°]/g, '°')
    .replace(/[′’]/g, "'")
    .replace(/[″“”]/g, '"')
    .replace(/[−–—]/g, '-');

  if (!cleaned) return null;

  // 1. Try DMS: deg° min' sec" H (with or without symbols)
  const dmsRegex =
    /([NSEW])?\s*([-+]?\d{1,3})\s*(?:°|\s|:)\s*(\d{1,2})\s*(?:'|\s|:)\s*(\d{1,2}(?:\.\d+)?)\s*"?\s*([NSEW])?/gi;
  const dmsMatches = [...cleaned.matchAll(dmsRegex)];
  if (dmsMatches.length === 2 && (cleaned.includes("'") || cleaned.includes('"') || cleaned.includes('°'))) {
    const parsePart = (m: RegExpMatchArray): {val: number; hemi: string} | null => {
      const hemi = ((m[1] || m[5] || '') as string).toUpperCase();
      const deg = Number(m[2]);
      const min = Number(m[3]);
      const sec = Number(m[4]);
      if (!Number.isFinite(deg) || !Number.isFinite(min) || !Number.isFinite(sec)) return null;
      if (min < 0 || min >= 60 || sec < 0 || sec >= 60) return null;
      const sign = deg < 0 || hemi === 'S' || hemi === 'W' ? -1 : 1;
      return {val: sign * (Math.abs(deg) + min / 60 + sec / 3600), hemi};
    };
    const p1 = parsePart(dmsMatches[0]);
    const p2 = parsePart(dmsMatches[1]);
    if (p1 && p2) {
      let lat = p1.val;
      let lng = p2.val;
      let swapped = false;
      if ((p1.hemi === 'E' || p1.hemi === 'W') || (p2.hemi === 'N' || p2.hemi === 'S')) {
        lat = p2.val;
        lng = p1.val;
        swapped = true;
      } else if (Math.abs(lat) > 90 && Math.abs(lng) <= 90) {
        [lat, lng] = [lng, lat];
        swapped = true;
      }
      if (clampValidLatLng(lat, lng)) {
        return {lat, lng, swappedFromLngLat: swapped, detectedFormat: 'DMS'};
      }
    }
  }

  // 2. Try DDM: deg° min' H
  const ddmRegex =
    /([NSEW])?\s*([-+]?\d{1,3})\s*(?:°|\s)\s*(\d{1,2}(?:\.\d+)?)\s*'?\s*([NSEW])?/gi;
  if (cleaned.includes('°') && !cleaned.includes('"')) {
    const ddmMatches = [...cleaned.matchAll(ddmRegex)];
    if (ddmMatches.length === 2) {
      const parsePart = (m: RegExpMatchArray): {val: number; hemi: string} | null => {
        const hemi = ((m[1] || m[4] || '') as string).toUpperCase();
        const deg = Number(m[2]);
        const min = Number(m[3]);
        if (!Number.isFinite(deg) || !Number.isFinite(min) || min < 0 || min >= 60) return null;
        const sign = deg < 0 || hemi === 'S' || hemi === 'W' ? -1 : 1;
        return {val: sign * (Math.abs(deg) + min / 60), hemi};
      };
      const p1 = parsePart(ddmMatches[0]);
      const p2 = parsePart(ddmMatches[1]);
      if (p1 && p2) {
        let lat = p1.val;
        let lng = p2.val;
        let swapped = false;
        if (p1.hemi === 'E' || p1.hemi === 'W' || p2.hemi === 'N' || p2.hemi === 'S') {
          lat = p2.val;
          lng = p1.val;
          swapped = true;
        } else if (Math.abs(lat) > 90 && Math.abs(lng) <= 90) {
          [lat, lng] = [lng, lat];
          swapped = true;
        }
        if (clampValidLatLng(lat, lng)) {
          return {lat, lng, swappedFromLngLat: swapped, detectedFormat: 'DDM'};
        }
      }
    }
  }

  // 3. Try Decimal Degrees: optional N/S/E/W before or after numbers
  const ddRegex = /([NSEW])?\s*([-+]?\d{1,3}(?:\.\d+)?)\s*°?\s*([NSEW])?/gi;
  const parts = cleaned
    .split(/[,\s;/]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // If comma-separated pair or space-separated pair with optional hemisphere tokens
  let tokens: Array<{val: number; hemi: string}> = [];
  if (parts.length === 2) {
    for (const part of parts) {
      const m = part.match(/^([NSEW])?([-+]?\d{1,3}(?:\.\d+)?)°?([NSEW])?$/i);
      if (!m) {
        tokens = [];
        break;
      }
      const hemi = ((m[1] || m[3] || '') as string).toUpperCase();
      const num = Number(m[2]);
      if (!Number.isFinite(num)) {
        tokens = [];
        break;
      }
      const sign = num < 0 || hemi === 'S' || hemi === 'W' ? -1 : 1;
      tokens.push({val: sign * Math.abs(num), hemi});
    }
  }

  if (tokens.length !== 2) {
    const matches = [...cleaned.matchAll(ddRegex)].filter((m) => m[0].trim().length > 0);
    if (matches.length === 2) {
      tokens = matches.map((m) => {
        const hemi = ((m[1] || m[3] || '') as string).toUpperCase();
        const num = Number(m[2]);
        const sign = num < 0 || hemi === 'S' || hemi === 'W' ? -1 : 1;
        return {val: sign * Math.abs(num), hemi};
      });
    }
  }

  if (tokens.length === 2) {
    const [t1, t2] = tokens;
    let lat = t1.val;
    let lng = t2.val;
    let swapped = false;
    if (t1.hemi === 'E' || t1.hemi === 'W' || t2.hemi === 'N' || t2.hemi === 'S') {
      lat = t2.val;
      lng = t1.val;
      swapped = true;
    } else if (Math.abs(lat) > 90 && Math.abs(lng) <= 90) {
      [lat, lng] = [lng, lat];
      swapped = true;
    }
    if (clampValidLatLng(lat, lng)) {
      return {lat, lng, swappedFromLngLat: swapped, detectedFormat: 'DD'};
    }
  }

  return null;
}

function toDmsString(deg: number, posHemi: string, negHemi: string): string {
  const hemi = deg >= 0 ? posHemi : negHemi;
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const minFloat = (abs - d) * 60;
  const m = Math.floor(minFloat);
  const s = (minFloat - m) * 60;
  return `${d}°${String(m).padStart(2, '0')}'${s.toFixed(1).padStart(4, '0')}"${hemi}`;
}

export function formatCoordDD(lat: number, lng: number, digits = 5): string {
  return `${lat.toFixed(digits)}, ${lng.toFixed(digits)}`;
}

export function formatCoordDMS(lat: number, lng: number): string {
  return `${toDmsString(lat, 'N', 'S')}, ${toDmsString(lng, 'E', 'W')}`;
}

export function formatCoordGeoJson(lat: number, lng: number, digits = 5): string {
  return `[${lng.toFixed(digits)}, ${lat.toFixed(digits)}]`;
}
