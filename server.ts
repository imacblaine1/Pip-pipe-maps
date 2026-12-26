import express, {type Request, type Response} from 'express';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';
import {fileURLToPath} from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

const MAX_PROXY_BYTES = 8 * 1024 * 1024; // 8 MB single-layer cap
const MAX_FEATURES_CAP = 15_000;
const PROXY_TIMEOUT_MS = 15_000;

const NTX_COUNTY_BOUNDS: [[number, number], [number, number]] = [
  [-97.58, 32.51],
  [-96.26, 33.44],
];

const TEXAS_BOUNDS: [[number, number], [number, number]] = [
  [-106.7, 25.8],
  [-93.5, 36.5],
];

const BLOCKED_TILE_HOSTS = [
  'tile.openstreetmap.org',
  'a.tile.openstreetmap.org',
  'b.tile.openstreetmap.org',
  'c.tile.openstreetmap.org',
  'mt0.google.com',
  'mt1.google.com',
  'mt2.google.com',
  'mt3.google.com',
  'maps.googleapis.com',
  'maps.gstatic.com',
];

const MAX_PROXY_REDIRECTS = 3;

function toAsciiHeader(value: string): string {
  return value.replace(/[^\x20-\x7E]/g, '-').trim();
}

function resolvePublicBaseUrl(req: Request): string {
  const envUrl = (process.env.APP_URL ?? '').trim().replace(/\/+$/, '');
  if (envUrl && envUrl.startsWith('http') && !envUrl.includes('MY_APP_URL')) {
    return envUrl;
  }
  const forwardedHost = String(req.headers['x-forwarded-host'] ?? '')
    .split(',')[0]
    .trim();
  const rawHost = forwardedHost || String(req.get('host') ?? '').trim();
  const isLocal =
    !rawHost ||
    rawHost.startsWith('localhost') ||
    rawHost.startsWith('127.0.0.1') ||
    rawHost.startsWith('0.0.0.0');
  if (isLocal) {
    return `http://localhost:${PORT}`;
  }
  const protoHeader = String(req.headers['x-forwarded-proto'] ?? '')
    .split(',')[0]
    .trim();
  const proto = protoHeader || req.protocol || 'https';
  return `${proto}://${rawHost}`;
}

interface BundledLayerSpec {
  id: string;
  label: string;
  file: string;
  source: string;
  attribution: string;
}

const BUNDLED_LAYERS: Record<string, BundledLayerSpec> = {
  county_lines: {
    id: 'county_lines',
    label: 'County lines (United States)',
    file: path.join(__dirname, 'public', 'data', 'packs', 'us-counties', 'counties.geojson'),
    source: 'U.S. Census Bureau, TIGER/Line (via TIGERweb State_County/MapServer/1)',
    attribution: 'U.S. Census Bureau, TIGER/Line - United States (3,144 counties, 50 states + DC) - Public domain',
  },
  train_tracks: {
    id: 'train_tracks',
    label: 'Train tracks (United States mainline)',
    file: path.join(__dirname, 'public', 'data', 'packs', 'us-rails', 'rails.geojson'),
    source: 'USDOT / BTS / FRA NTAD - North American Rail Network Lines',
    attribution: 'USDOT / BTS / FRA NTAD - North American Rail Network Lines (14,848 segments, 49 states + DC) - Public domain',
  },
  freight_routes: {
    id: 'freight_routes',
    label: 'Freight routes (United States FHWA NHFN)',
    file: path.join(__dirname, 'public', 'data', 'packs', 'us-freight', 'freight.geojson'),
    source: 'FHWA / USDOT / BTS NTAD - NHFN (all 50 states + DC + PR)',
    attribution: 'FHWA / USDOT / BTS NTAD - NHFN 2023.02.08 (12,989 corridors, 50 states + DC + PR) - Public domain',
  },
  airports: {
    id: 'airports',
    label: 'Airports & private airfields (United States FAA/BTS)',
    file: path.join(__dirname, 'public', 'data', 'packs', 'us-airports', 'airports.geojson'),
    source: 'FAA / USDOT / BTS NTAD - Aviation Facilities',
    attribution: 'FAA / USDOT / BTS NTAD - Aviation Facilities (13,339 operational public & private airports, 17 U.S.C. 101) - Public domain',
  },
  harbors: {
    id: 'harbors',
    label: 'Principal ports & harbors (United States USACE)',
    file: path.join(__dirname, 'public', 'data', 'packs', 'us-harbors', 'harbors.geojson'),
    source: 'U.S. Army Corps of Engineers (USACE) Navigation Data Center - Principal Ports',
    attribution: 'U.S. Army Corps of Engineers (USACE) Navigation Data Center - Principal Ports (150 major harbor polygons, 17 U.S.C. 105) - Public domain',
  },
  shipping_docks: {
    id: 'shipping_docks',
    label: 'Shipping docks & terminals (United States USACE)',
    file: path.join(__dirname, 'public', 'data', 'packs', 'us-docks', 'docks.geojson'),
    source: 'U.S. Army Corps of Engineers (USACE) Navigation Data Center - Docks',
    attribution: 'U.S. Army Corps of Engineers (USACE) Navigation Data Center - Navigation Facilities / Docks (9,962 facilities, 17 U.S.C. 105) - Public domain',
  },
};

const API_PRESETS = [
  {
    id: 'census_roads',
    label: 'U.S. Census TIGERweb Major/Secondary Roads',
    layerId: 'major_roads',
    url: 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/2',
    note: 'Public-domain primary & secondary roads clipped to Collin/Dallas/Tarrant.',
  },
  {
    id: 'fema_nfhl',
    label: 'FEMA National Flood Hazard Layer (Zones)',
    layerId: 'floodplains',
    url: 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28',
    note: 'Public federal flood hazard polygons (subject to size cap).',
  },
  {
    id: 'fhwa_nhfn',
    label: 'FHWA National Highway Freight Network',
    layerId: 'freight_routes',
    url: 'https://services.arcgis.com/xOi1kZaI0eWDREZv/arcgis/rest/services/NTAD_National_Highway_Freight_Network/FeatureServer/0',
    note: 'USDOT / BTS NTAD public-domain freight corridor layer.',
  },
];

// Layer registry metadata exported by /api/v1/layers — mirrors src/lib/layerRegistry.ts
// Only cleared layers (county_lines, train_tracks, freight_routes, airports, harbors, shipping_docks) are served or drawn.
const AGENT_LAYER_CATALOG = [
  {id: 'county_lines', label: 'County lines', group: 'Base & Corridors', geometry: 'polygon', status: 'available', clearance: 'cleared', bundled: true, sourceNote: 'U.S. Census Bureau, TIGER/Line - 3,144 U.S. counties (50 states + DC)'},
  {id: 'train_tracks', label: 'Train tracks', group: 'Base & Corridors', geometry: 'line', status: 'available', clearance: 'cleared', bundled: true, sourceNote: 'USDOT / BTS / FRA NTAD - North American Rail Network Lines (14,848 segments, 49 states + DC)'},
  {id: 'freight_routes', label: 'Freight routes (FHWA NHFN)', group: 'Base & Corridors', geometry: 'line', status: 'available', clearance: 'cleared', bundled: true, sourceNote: 'FHWA / USDOT / BTS NTAD - NHFN 2023.02.08 (12,989 corridors, 50 states + DC + PR)'},
  {id: 'airports', label: 'Airports & private airfields (FAA/BTS)', group: 'Base & Corridors', geometry: 'point', status: 'available', clearance: 'cleared', bundled: true, sourceNote: 'FAA / USDOT / BTS NTAD - Aviation Facilities (13,339 public & private aerodromes)'},
  {id: 'harbors', label: 'Principal ports & harbors (USACE)', group: 'Base & Corridors', geometry: 'polygon', status: 'available', clearance: 'cleared', bundled: true, sourceNote: 'USACE Navigation Data Center - Principal Ports (150 major harbor polygons with tonnage)'},
  {id: 'shipping_docks', label: 'Shipping docks & terminals (USACE)', group: 'Base & Corridors', geometry: 'point', status: 'available', clearance: 'cleared', bundled: true, sourceNote: 'USACE Navigation Data Center - Navigation Facilities / Docks (9,962 docks & marine terminals)'},
  {id: 'bridges', label: 'Bridges', group: 'Restricted (TxDOT)', geometry: 'point', status: 'restricted', clearance: 'blocked', bundled: false, sourceNote: 'TxDOT - blocked pending clearance; do not draw'},
  {id: 'highway_construction', label: 'Construction along highways', group: 'Restricted (TxDOT)', geometry: 'line', status: 'restricted', clearance: 'blocked', bundled: false, sourceNote: 'TxDOT - blocked pending clearance; do not draw'},
  {id: 'overpasses', label: 'Overpasses & heights', group: 'Restricted (TxDOT)', geometry: 'point', status: 'restricted', clearance: 'blocked', bundled: false, sourceNote: 'TxDOT - blocked pending clearance; do not draw'},
  {id: 'external_web_map', label: 'External web map overlay', group: 'Terms Pending', geometry: 'polygon', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'Online-only; never cached offline (no external raster tile caching)'},
  {id: 'zoning', label: 'Zoning areas & classifications (Dallas)', group: 'Terms Pending', geometry: 'polygon', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'City of Dallas OpenData / GIS (base zoning districts R, MF, CR/CS, IR/IM, MU, CA, PD & overlays) - terms to capture first'},
  {id: 'floodplains', label: 'Floodplains', group: 'Terms Pending', geometry: 'polygon', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'FEMA NFHL / NCTCOG - terms to capture first'},
  {id: 'dart_rail', label: 'Trains / local rail transit (DART & regional)', group: 'Terms Pending', geometry: 'line', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'Waiting on DART permission - customizable for local transit agencies via expansion slots'},
  {id: 'dart_bus', label: 'Bus maps / local transit (DART & regional)', group: 'Terms Pending', geometry: 'line', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'Waiting on DART permission - customizable for local transit agencies via expansion slots'},
  {id: 'low_clearance', label: 'Low clearance heights', group: 'Terms Pending', geometry: 'point', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'TxDMV tables - terms to capture first'},
  {id: 'major_roads', label: 'Major roads', group: 'Terms Pending', geometry: 'line', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'Census TIGERweb primary/secondary roads - terms to capture first'},
  {id: 'power_grid', label: 'Power grid / electrical lines', group: 'No Source Yet', geometry: 'line', status: 'unavailable', clearance: 'unavailable', bundled: false, sourceNote: 'Unavailable - no cleared public source'},
  {id: 'sewer', label: 'Sewer lines', group: 'No Source Yet', geometry: 'line', status: 'unavailable', clearance: 'unavailable', bundled: false, sourceNote: 'Unavailable - no cleared public source'},
  {id: 'tunnels', label: 'Tunnels', group: 'No Source Yet', geometry: 'line', status: 'unavailable', clearance: 'unavailable', bundled: false, sourceNote: 'Unavailable - no cleared public source'},
  {id: 'street_signs', label: 'Street signs, exits & intersections', group: 'No Source Yet', geometry: 'point', status: 'unavailable', clearance: 'unavailable', bundled: false, sourceNote: 'Unavailable - no cleared public source'},
  {id: 'distribution_routes', label: 'Distribution & 18-wheeler routes', group: 'No Source Yet', geometry: 'line', status: 'unavailable', clearance: 'unavailable', bundled: false, sourceNote: 'Unavailable - no cleared public source'},
  {id: 'private_hangars', label: 'Private hangars & lease footprints', group: 'No Source Yet', geometry: 'polygon', status: 'unavailable', clearance: 'unavailable', bundled: false, sourceNote: 'Unavailable - no single federal public source; see Airports layer for transient hangar flag'},
  {id: 'transit_rail_slot_2', label: 'Local rail / light rail (Expansion slot)', group: 'Expansion Slots', geometry: 'line', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'Planned expansion slot - request agency permission before enabling'},
  {id: 'transit_bus_slot_2', label: 'Local bus / shuttle routes (Expansion slot)', group: 'Expansion Slots', geometry: 'line', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'Planned expansion slot - request agency permission before enabling'},
  {id: 'zoning_slot_2', label: 'Additional city / county zoning (Expansion slot)', group: 'Expansion Slots', geometry: 'polygon', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'Planned expansion slot - capture municipal GIS terms before enabling'},
  {id: 'floodplain_slot_2', label: 'Additional local floodplains (Expansion slot)', group: 'Expansion Slots', geometry: 'polygon', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'Planned expansion slot - capture FEMA/county/watershed terms first'},
  {id: 'utilities_slot_2', label: 'Local utilities / power / sewer (Expansion slot)', group: 'Expansion Slots', geometry: 'line', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'Planned expansion slot - written utility permission required'},
  {id: 'routes_signs_slot_2', label: 'Local signs, construction & truck routes (Slot)', group: 'Expansion Slots', geometry: 'line', status: 'unconfirmed', clearance: 'terms-to-capture', bundled: false, sourceNote: 'Planned expansion slot - capture city/county DOT terms first'},
];

function isPrivateIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true; // multicast / non-routable
    return false;
  }
  if (version === 6) {
    const norm = ip.toLowerCase();
    if (norm === '::' || norm === '::1') return true;
    if (norm.startsWith('fc') || norm.startsWith('fd')) return true; // unique local
    if (norm.startsWith('fe8') || norm.startsWith('fe9') || norm.startsWith('fea') || norm.startsWith('feb')) {
      return true; // link-local
    }
    if (norm.startsWith('ff')) return true; // multicast
    if (norm.startsWith('::ffff:')) {
      return isPrivateIp(norm.slice(7));
    }
    return false;
  }
  return true;
}

async function validatePublicHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL. Include https:// at the beginning.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS URLs are accepted by the server proxy.');
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Local or internal hostnames are blocked.');
  }

  if (BLOCKED_TILE_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) {
    throw new Error(
      'External raster tile hosts cannot be proxied or cached. Use a vector GeoJSON or ArcGIS FeatureServer/MapServer layer URL.',
    );
  }

  // Literal IP check
  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Private or non-routable IP addresses are blocked.');
    }
    return parsed;
  }

  // DNS resolution SSRF check
  let addresses: Array<{address: string}>;
  try {
    addresses = await dns.lookup(host, {all: true});
  } catch {
    throw new Error(`Could not resolve hostname "${host}".`);
  }
  if (!addresses.length || addresses.some((a) => isPrivateIp(a.address))) {
    throw new Error('Endpoint resolves to a blocked private or internal address.');
  }

  return parsed;
}

function buildNormalizedQueryUrl(
  parsed: URL,
  maxFeatures = 2000,
  scope: 'dfw' | 'texas' = 'texas',
): string {
  const safeMax = Math.max(1, Math.min(Number(maxFeatures) || 2000, MAX_FEATURES_CAP));
  const lowerPath = parsed.pathname.toLowerCase();
  if (lowerPath.endsWith('.geojson') || lowerPath.endsWith('.json')) {
    return parsed.toString();
  }
  if (lowerPath.endsWith('/query')) {
    const cloned = new URL(parsed.toString());
    if (!cloned.searchParams.has('f')) cloned.searchParams.set('f', 'geojson');
    return cloned.toString();
  }
  if (/\/(featureserver|mapserver)\/\d+\/?$/i.test(parsed.pathname)) {
    const base = parsed.origin + parsed.pathname.replace(/\/$/, '');
    const bounds = scope === 'texas' ? TEXAS_BOUNDS : NTX_COUNTY_BOUNDS;
    const [[minLng, minLat], [maxLng, maxLat]] = bounds;
    const params = new URLSearchParams({
      where: '1=1',
      geometry: `${minLng},${minLat},${maxLng},${maxLat}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      geometryPrecision: scope === 'texas' ? '4' : '5',
      resultRecordCount: String(safeMax),
      f: 'geojson',
    });
    return `${base}/query?${params.toString()}`;
  }
  return parsed.toString();
}

async function handleProxyFetch(
  rawUrl: string,
  maxFeatures: number,
  scope: 'dfw' | 'texas',
  res: Response,
) {
  let validatedUrl: URL;
  try {
    validatedUrl = await validatePublicHttpsUrl(rawUrl);
  } catch (err) {
    res.status(400).json({error: err instanceof Error ? err.message : 'Invalid URL.'});
    return;
  }

  const queryUrl = buildNormalizedQueryUrl(validatedUrl, maxFeatures, scope);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);

  try {
    let currentUrl = queryUrl;
    let upstream: globalThis.Response | null = null;
    for (let hop = 0; hop <= MAX_PROXY_REDIRECTS; hop += 1) {
      const resp = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'application/geo+json, application/json;q=0.9, */*;q=0.5',
          'User-Agent': 'pip-pipe-maps/0.5.0 (U.S. public-domain GeoJSON connector)',
        },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc || hop === MAX_PROXY_REDIRECTS) {
          res.status(502).json({
            error: 'Upstream GIS endpoint redirected too many times or omitted Location header.',
            queryUrl,
          });
          return;
        }
        const resolved = new URL(loc, currentUrl).toString();
        try {
          const validatedNext = await validatePublicHttpsUrl(resolved);
          currentUrl = validatedNext.toString();
        } catch (err) {
          res.status(400).json({
            error: err instanceof Error ? `Blocked redirect target: ${err.message}` : 'Blocked redirect target.',
            queryUrl,
          });
          return;
        }
        continue;
      }
      upstream = resp;
      break;
    }

    if (!upstream || !upstream.ok) {
      res.status(502).json({
        error: `Upstream GIS endpoint returned HTTP ${upstream?.status ?? 'error'}. Verify the layer URL ends in /0 (or valid layer ID).`,
        queryUrl,
      });
      return;
    }

    const contentLengthHeader = upstream.headers.get('content-length');
    if (contentLengthHeader && Number(contentLengthHeader) > MAX_PROXY_BYTES) {
      res.status(413).json({
        error: `Response exceeds ${Math.round(MAX_PROXY_BYTES / (1024 * 1024))} MB single-layer cap.`,
        queryUrl,
      });
      return;
    }

    const text = await upstream.text();
    const bytes = Buffer.byteLength(text, 'utf8');
    if (bytes > MAX_PROXY_BYTES) {
      res.status(413).json({
        error: `Response (${(bytes / (1024 * 1024)).toFixed(1)} MB) exceeds 8 MB single-layer cap.`,
        queryUrl,
      });
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      res.status(502).json({
        error: 'Upstream response is not valid JSON/GeoJSON.',
        queryUrl,
      });
      return;
    }

    if (parsed.error && typeof parsed.error === 'object') {
      const e = parsed.error as {message?: string};
      res.status(502).json({
        error: `GIS service error: ${e.message ?? 'Unknown ArcGIS error'}`,
        queryUrl,
      });
      return;
    }

    if (parsed.type !== 'FeatureCollection' || !Array.isArray(parsed.features)) {
      res.status(502).json({
        error: 'Upstream response is not a GeoJSON FeatureCollection.',
        queryUrl,
      });
      return;
    }

    if (parsed.features.length > MAX_FEATURES_CAP) {
      res.status(413).json({
        error: `Upstream returned ${parsed.features.length.toLocaleString()} features, exceeding the ${MAX_FEATURES_CAP.toLocaleString()}-feature cap.`,
        queryUrl,
      });
      return;
    }

    res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
    res.setHeader('X-Pip-Pipe-Query-Url', toAsciiHeader(queryUrl));
    res.setHeader('X-Pip-Pipe-Feature-Count', String(parsed.features.length));
    res.send(text);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    res.status(502).json({
      error: isAbort
        ? 'Upstream GIS request timed out after 15 seconds.'
        : `Server proxy could not reach endpoint: ${err instanceof Error ? err.message : String(err)}`,
      queryUrl,
    });
  } finally {
    clearTimeout(timer);
  }
}

function buildOpenApiSpec(baseUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'pip pipe maps API',
      version: '0.5.0',
      description:
        'Read-only nationwide U.S. infrastructure layer metadata (counties, mainline railroads, and FHWA freight corridors), public-domain GeoJSON feeds, and an SSRF-hardened ArcGIS/GeoJSON proxy for external GIS tools and scripts.',
    },
    servers: [{url: baseUrl}],
    paths: {
      '/api/v1/health': {
        get: {
          operationId: 'getHealth',
          summary: 'API status and available endpoints',
          responses: {'200': {description: 'Service health payload'}},
        },
      },
      '/api/v1/bounds': {
        get: {
          operationId: 'getCountyBounds',
          summary: 'Bounding box and FIPS codes for Collin, Dallas, and Tarrant counties',
          responses: {'200': {description: 'WGS84 bbox and county FIPS list'}},
        },
      },
      '/api/v1/layers': {
        get: {
          operationId: 'listLayers',
          summary: 'List all registered infrastructure layers and their GeoJSON availability',
          responses: {'200': {description: 'Array of layer definitions'}},
        },
      },
      '/api/v1/layers/{layerId}/geojson': {
        get: {
          operationId: 'getLayerGeoJson',
          summary: 'Fetch bundled public-domain GeoJSON for county_lines, train_tracks, freight_routes, airports, harbors, or shipping_docks',
          parameters: [
            {
              name: 'layerId',
              in: 'path',
              required: true,
              schema: {type: 'string', enum: ['county_lines', 'train_tracks', 'freight_routes', 'airports', 'harbors', 'shipping_docks']},
            },
          ],
          responses: {
            '200': {description: 'GeoJSON FeatureCollection'},
            '404': {description: 'Layer is not bundled locally'},
          },
        },
      },
      '/api/v1/presets': {
        get: {
          operationId: 'listPresets',
          summary: 'List public HTTPS ArcGIS REST preset URLs',
          responses: {'200': {description: 'Preset endpoints'}},
        },
      },
      '/api/v1/proxy': {
        post: {
          operationId: 'proxyArcGisOrGeoJson',
          summary: 'Fetch and bbox-clip a public HTTPS ArcGIS FeatureServer/MapServer or GeoJSON URL',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['url'],
                  properties: {
                    url: {type: 'string', format: 'uri', description: 'Public HTTPS ArcGIS layer or GeoJSON URL'},
                    maxFeatures: {type: 'integer', minimum: 1, maximum: 15000, default: 2000},
                    scope: {type: 'string', enum: ['texas', 'dfw'], default: 'texas'},
                  },
                },
              },
            },
          },
          responses: {
            '200': {description: 'GeoJSON FeatureCollection'},
            '400': {description: 'Blocked or invalid URL'},
            '502': {description: 'Upstream GIS error'},
          },
        },
      },
    },
  };
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '64kb'}));

  // Baseline security headers (omit X-Frame-Options so iframe embedding works)
  app.use((_req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // CORS for read-only & public-domain /api/v1/* endpoints (no cookies/credentials)
  app.use('/api/v1', (req: Request, res: Response, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/v1/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      app: 'pip pipe maps',
      version: '0.5.0',
      region: 'United States (all 6 cleared layers nationwide)',
      endpoints: [
        '/api/v1/openapi.json',
        '/api/v1/bounds',
        '/api/v1/layers',
        '/api/v1/layers/{layerId}/geojson',
        '/api/v1/presets',
        '/api/v1/proxy',
      ],
    });
  });

  app.get('/api/v1/bounds', (_req: Request, res: Response) => {
    res.json({
      region: 'Texas (all 254 counties)',
      bbox: TEXAS_BOUNDS,
      flatBbox: [
        TEXAS_BOUNDS[0][0],
        TEXAS_BOUNDS[0][1],
        TEXAS_BOUNDS[1][0],
        TEXAS_BOUNDS[1][1],
      ],
      northTexas: {
        counties: [
          {name: 'Collin', fips: '48085'},
          {name: 'Dallas', fips: '48113'},
          {name: 'Tarrant', fips: '48439'},
        ],
        bbox: NTX_COUNTY_BOUNDS,
      },
      crs: 'EPSG:4326',
    });
  });

  app.get('/api/v1/layers', (req: Request, res: Response) => {
    const baseUrl = resolvePublicBaseUrl(req);
    res.json({
      region: 'United States (all 6 cleared layers nationwide)',
      bbox: [[-179.15, 17.97], [-65.63, 71.39]],
      layers: AGENT_LAYER_CATALOG.map((layer) => ({
        ...layer,
        geojsonUrl: layer.bundled ? `${baseUrl}/api/v1/layers/${layer.id}/geojson` : null,
      })),
    });
  });

  app.get('/api/v1/layers/:layerId/geojson', (req: Request, res: Response) => {
    const layerId = String(req.params.layerId || '');
    const spec = BUNDLED_LAYERS[layerId];
    if (!spec || !fs.existsSync(spec.file)) {
      res.status(404).json({
        error: `Layer "${layerId}" does not have a bundled cleared GeoJSON file. Blocked, terms-pending, and unavailable layers remain excluded.`,
        available: Object.keys(BUNDLED_LAYERS),
      });
      return;
    }
    res.setHeader('Content-Type', 'application/geo+json; charset=utf-8');
    res.setHeader('X-Pip-Pipe-Attribution', toAsciiHeader(spec.attribution));
    res.sendFile(spec.file);
  });

  app.get('/api/v1/presets', (_req: Request, res: Response) => {
    res.json({presets: API_PRESETS});
  });

  app.get('/api/v1/openapi.json', (req: Request, res: Response) => {
    const baseUrl = resolvePublicBaseUrl(req);
    res.json(buildOpenApiSpec(baseUrl));
  });

  app.post('/api/v1/proxy', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const maxFeatures = Number(req.body?.maxFeatures ?? 2000);
    const scope = req.body?.scope === 'dfw' ? 'dfw' : 'texas';
    if (!rawUrl) {
      res.status(400).json({error: 'Request body must include { "url": "https://..." }.'});
      return;
    }
    await handleProxyFetch(rawUrl, maxFeatures, scope, res);
  });

  // Also support simple GET proxy for tools / quick browser checks
  app.get('/api/proxy/geojson', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const maxFeatures = Number(req.query.maxFeatures ?? 2000);
    const scope = req.query.scope === 'dfw' ? 'dfw' : 'texas';
    if (!rawUrl) {
      res.status(400).json({error: 'Missing ?url= query parameter.'});
      return;
    }
    await handleProxyFetch(rawUrl, maxFeatures, scope, res);
  });

  // Serve .gz data pack files as raw binary (NO Content-Encoding: gzip) so browsers
  // receive the exact compressed bytes for SHA-256 verification and DecompressionStream.
  app.get('/data/packs/:packId/:fileName', (req: Request, res: Response, next) => {
    const packId = String(req.params.packId || '');
    const fileName = String(req.params.fileName || '');
    if (!fileName.endsWith('.gz')) {
      next();
      return;
    }
    if (!/^[a-z0-9._-]+$/i.test(packId) || !/^[a-z0-9._-]+\.gz$/i.test(fileName)) {
      res.status(400).json({error: 'Invalid pack file path.'});
      return;
    }
    const baseDir = isProd
      ? path.resolve(__dirname, 'dist', 'data', 'packs')
      : path.resolve(__dirname, 'public', 'data', 'packs');
    const target = path.resolve(baseDir, packId, fileName);
    if (!target.startsWith(baseDir + path.sep) || !fs.existsSync(target)) {
      next();
      return;
    }
    res.removeHeader('Content-Encoding');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(target);
  });

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({error: 'API route not found.'});
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false, ws: false},
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-client-ws',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('/vite/dist/client/client.mjs')) {
              return code
                .replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* WebSocket HMR disabled in middleware preview */',
                )
                .replace(
                  'else throw new SendBeforeConnectError("send was called before connect");',
                  'else return;',
                );
            }
          },
        },
      ],
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`pip pipe maps server listening on http://0.0.0.0:${PORT}`);
  });
}

void createServer();
