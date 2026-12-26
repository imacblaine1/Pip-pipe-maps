import {createId} from './fieldTools';

export const STORAGE_KEY_EXPANSION_SLOTS = 'pip-pipe:expansion-slots:v1';

export type SlotCategory =
  | 'transit_rail'
  | 'transit_bus'
  | 'zoning'
  | 'floodplains'
  | 'bridges_overpasses'
  | 'construction'
  | 'power_grid'
  | 'sewer_tunnels'
  | 'street_signs'
  | 'truck_routes'
  | 'major_roads'
  | 'other';

export type PermissionStatus =
  | 'not_started'
  | 'waiting_permission'
  | 'terms_review'
  | 'approved_ready';

export interface ExpansionSlot {
  id: string;
  name: string;
  category: SlotCategory;
  agency: string;
  region: string;
  portalUrl: string;
  contactEmail: string;
  status: PermissionStatus;
  requestedAt: string;
  requiredAttribution: string;
  notes: string;
  createdAt: string;
}

export const SLOT_CATEGORY_META: Record<
  SlotCategory,
  {label: string; shortLabel: string; dataTypeHint: string; color: string}
> = {
  transit_rail: {
    label: 'Local trains / rail transit',
    shortLabel: 'Rail',
    dataTypeHint: 'GTFS (shapes.txt, routes.txt, stops.txt) or GeoJSON rail lines',
    color: '#b54224',
  },
  transit_bus: {
    label: 'Local buses / shuttle transit',
    shortLabel: 'Bus',
    dataTypeHint: 'GTFS (shapes.txt, routes.txt) or GeoJSON bus route lines',
    color: '#1f4e5f',
  },
  zoning: {
    label: 'Zoning districts & codes',
    shortLabel: 'Zoning',
    dataTypeHint: 'Shapefile / GeoJSON polygons with base district codes (R, MF, C, I, MU, PD)',
    color: '#5c4b8a',
  },
  floodplains: {
    label: 'Floodplains & flood hazards',
    shortLabel: 'Flood',
    dataTypeHint: 'FEMA NFHL / county flood hazard polygons (FLD_ZONE attribute)',
    color: '#24668a',
  },
  bridges_overpasses: {
    label: 'Bridges & overpass clearances',
    shortLabel: 'Bridges',
    dataTypeHint: 'Bridge inventory & vertical clearance point/line GeoJSON or CSV',
    color: '#7d3030',
  },
  construction: {
    label: 'Highway / road construction',
    shortLabel: 'Work',
    dataTypeHint: 'Active work-zone segments or closure polygons (GeoJSON / KML)',
    color: '#a85a12',
  },
  power_grid: {
    label: 'Power grid / electrical lines',
    shortLabel: 'Power',
    dataTypeHint: 'Non-restricted cleared utility or facility line GeoJSON',
    color: '#996c15',
  },
  sewer_tunnels: {
    label: 'Sewer lines & tunnels',
    shortLabel: 'Sewer',
    dataTypeHint: 'Authorized municipal utility alignments (GeoJSON / KML / GPX)',
    color: '#4f5d66',
  },
  street_signs: {
    label: 'Street signs, exits & intersections',
    shortLabel: 'Signs',
    dataTypeHint: 'Point inventory of signs, signals, or exits with label attributes',
    color: '#2b5f4e',
  },
  truck_routes: {
    label: 'Distribution & 18-wheeler routes',
    shortLabel: 'Trucks',
    dataTypeHint: 'Designated truck corridors, weight/hazmat limits (LineString GeoJSON)',
    color: '#8f6218',
  },
  major_roads: {
    label: 'Major / arterial roads',
    shortLabel: 'Roads',
    dataTypeHint: 'Primary/secondary road centerlines with route numbers and names',
    color: '#39444f',
  },
  other: {
    label: 'Other local layer',
    shortLabel: 'Custom',
    dataTypeHint: 'Cleared GeoJSON, KML, GPX, or gzipped GeoJSON file',
    color: '#525c66',
  },
};

export const PERMISSION_STATUS_META: Record<
  PermissionStatus,
  {label: string; badgeClass: string}
> = {
  not_started: {
    label: 'Not started',
    badgeClass: 'border-[#c8c5bc] bg-[#f4f3ef] text-[#525c66]',
  },
  waiting_permission: {
    label: 'Waiting on permission',
    badgeClass: 'border-[#a85a12]/35 bg-[#fdf6ee] text-[#85460d]',
  },
  terms_review: {
    label: 'Terms review',
    badgeClass: 'border-[#5c4b8a]/35 bg-[#f4f2fa] text-[#453869]',
  },
  approved_ready: {
    label: 'Permission received',
    badgeClass: 'border-[#1f4e5f]/35 bg-[#eef4f6] text-[#173c4a]',
  },
};

export const AGENCY_PRESETS: Array<{
  label: string;
  name: string;
  category: SlotCategory;
  agency: string;
  region: string;
  portalUrl: string;
}> = [
  {
    label: 'Trinity Metro (Rail/Bus)',
    name: 'Trinity Metro — Rail & Bus',
    category: 'transit_rail',
    agency: 'Trinity Metro',
    region: 'Fort Worth / Tarrant County, TX',
    portalUrl: 'https://ridetrinitymetro.org/',
  },
  {
    label: 'DCTA (A-train / Bus)',
    name: 'DCTA — A-train & Local Bus',
    category: 'transit_rail',
    agency: 'Denton County Transportation Authority',
    region: 'Denton County, TX',
    portalUrl: 'https://www.dcta.net/',
  },
  {
    label: 'METRO Houston',
    name: 'METRO — Light Rail & Bus',
    category: 'transit_bus',
    agency: 'Metropolitan Transit Authority of Harris County',
    region: 'Houston, TX',
    portalUrl: 'https://www.ridemetro.org/',
  },
  {
    label: 'CapMetro Austin',
    name: 'CapMetro — Rail & Bus',
    category: 'transit_bus',
    agency: 'Capital Metropolitan Transportation Authority',
    region: 'Austin, TX',
    portalUrl: 'https://www.capmetro.org/',
  },
  {
    label: 'VIA San Antonio',
    name: 'VIA — Bus & Rapid Transit',
    category: 'transit_bus',
    agency: 'VIA Metropolitan Transit',
    region: 'San Antonio, TX',
    portalUrl: 'https://www.viainfo.net/',
  },
  {
    label: 'Fort Worth Zoning',
    name: 'City of Fort Worth Zoning',
    category: 'zoning',
    agency: 'City of Fort Worth GIS',
    region: 'Fort Worth, TX',
    portalUrl: 'https://data.fortworthtexas.gov/',
  },
  {
    label: 'Plano Zoning',
    name: 'City of Plano Zoning',
    category: 'zoning',
    agency: 'City of Plano GIS / Planning',
    region: 'Plano, TX',
    portalUrl: 'https://www.planocompplan.org/QuickLinks.aspx?CID=240',
  },
  {
    label: 'Municipal Truck Routes',
    name: 'City Designated Truck Routes',
    category: 'truck_routes',
    agency: 'City Public Works / DOT',
    region: 'Your city / county',
    portalUrl: '',
  },
];

export const DEFAULT_EXPANSION_SLOTS: ExpansionSlot[] = [
  {
    id: 'slot-dart-rail',
    name: 'DART Rail (Local Trains)',
    category: 'transit_rail',
    agency: 'Dallas Area Rapid Transit (DART)',
    region: 'Dallas area, TX',
    portalUrl: 'https://www.dart.org/guide/transit-and-use/dart-schedules-and-maps',
    contactEmail: '',
    status: 'waiting_permission',
    requestedAt: '',
    requiredAttribution: '',
    notes: 'Currently waiting on written permission from DART before using or drawing GTFS rail routes.',
    createdAt: '2026-12-25T00:00:00.000Z',
  },
  {
    id: 'slot-dart-bus',
    name: 'DART Bus Routes',
    category: 'transit_bus',
    agency: 'Dallas Area Rapid Transit (DART)',
    region: 'Dallas area, TX',
    portalUrl: 'https://www.dart.org/guide/transit-and-use/dart-schedules-and-maps',
    contactEmail: '',
    status: 'waiting_permission',
    requestedAt: '',
    requiredAttribution: '',
    notes: 'Currently waiting on written permission from DART before using or drawing GTFS bus routes.',
    createdAt: '2026-12-25T00:00:00.000Z',
  },
  {
    id: 'slot-dallas-zoning',
    name: 'City of Dallas Zoning',
    category: 'zoning',
    agency: 'City of Dallas GIS / OpenData',
    region: 'Dallas, TX',
    portalUrl: 'https://www.dallasopendata.com/',
    contactEmail: '',
    status: 'terms_review',
    requestedAt: '',
    requiredAttribution: '',
    notes: 'Capture base zoning district terms (R, MF, CR/CS, IR/IM, MU, CA, PD) before connecting.',
    createdAt: '2026-12-25T00:00:00.000Z',
  },
  {
    id: 'slot-local-rail-2',
    name: 'Local Rail Slot #2 (Customizable)',
    category: 'transit_rail',
    agency: 'Set local transit agency',
    region: 'Your city / region',
    portalUrl: '',
    contactEmail: '',
    status: 'not_started',
    requestedAt: '',
    requiredAttribution: '',
    notes: 'Use for Trinity Metro, DCTA, CapMetro, METRORail, or any other regional rail operator.',
    createdAt: '2026-12-25T00:00:00.000Z',
  },
  {
    id: 'slot-local-bus-2',
    name: 'Local Bus Slot #2 (Customizable)',
    category: 'transit_bus',
    agency: 'Set local transit agency',
    region: 'Your city / region',
    portalUrl: '',
    contactEmail: '',
    status: 'not_started',
    requestedAt: '',
    requiredAttribution: '',
    notes: 'Use for any county bus, university shuttle, or city transit GTFS feed.',
    createdAt: '2026-12-25T00:00:00.000Z',
  },
];

export function loadExpansionSlots(): ExpansionSlot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EXPANSION_SLOTS);
    if (!raw) return DEFAULT_EXPANSION_SLOTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_EXPANSION_SLOTS;
    return parsed as ExpansionSlot[];
  } catch {
    return DEFAULT_EXPANSION_SLOTS;
  }
}

export function saveExpansionSlots(slots: ExpansionSlot[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_EXPANSION_SLOTS, JSON.stringify(slots));
  } catch {
    // Ignore storage quota issues
  }
}

export function createExpansionSlot(
  partial: Omit<ExpansionSlot, 'id' | 'createdAt'>,
): ExpansionSlot {
  return {
    ...partial,
    id: createId('slot'),
    createdAt: new Date().toISOString(),
  };
}

/**
 * Generates a plain-text permission request email tailored to any local agency or dataset.
 */
export function buildPermissionEmail(params: {
  agency: string;
  datasetName: string;
  region?: string;
  dataTypeHint?: string;
}): {subject: string; body: string} {
  const agency = params.agency.trim() || '[Agency / City Name]';
  const dataset = params.datasetName.trim() || '[Dataset Name]';
  const region = params.region?.trim() || '[City / County / Region]';
  const formatHint =
    params.dataTypeHint || 'GeoJSON, Shapefile, KML, or GTFS (shapes.txt / routes.txt)';

  const subject = `Permission Request: Offline Map Use of ${dataset} (${region})`;
  const body = [
    `Hello ${agency} Data / GIS Team,`,
    '',
    `I am building an offline-first infrastructure reference map viewer ("pip pipe maps") for personal/field reference in ${region}, and I would like to request written permission and confirm license terms for using your ${dataset} dataset.`,
    '',
    `Specifically, could you please confirm:`,
    `1. Am I permitted to download and store a copy of ${dataset} (${formatHint}) in local browser storage for offline viewing?`,
    `2. Is non-commercial or shared redistribution allowed, and are there any restrictions or disclaimers I must display?`,
    `3. What exact attribution text and effective date / version notice should I include?`,
    `4. Where is the official download link or API endpoint, and how often is the dataset updated?`,
    '',
    `If there is a formal developer agreement or open-data license link I should review and keep on file, please send it over. Nothing from this dataset will be drawn or cached until I have your confirmation and documented terms.`,
    '',
    `Thank you for your time,`,
    `[Your Name]`,
    `[Your Email / Phone]`,
  ].join('\n');

  return {subject, body};
}
