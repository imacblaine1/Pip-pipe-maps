export type NationalLinkCategory =
  | 'Government & Local'
  | 'Maps & Boundaries'
  | 'Rail & Freight'
  | 'Aviation'
  | 'Ports & Maritime'
  | 'Energy & Utilities'
  | 'Weather & Hazards';

export interface NationalLinkEntry {
  id: string;
  category: NationalLinkCategory;
  name: string;
  agency: string;
  url: string;
  summary: string;
}

export const NATIONAL_LINK_CATEGORIES: NationalLinkCategory[] = [
  'Government & Local',
  'Maps & Boundaries',
  'Rail & Freight',
  'Aviation',
  'Ports & Maritime',
  'Energy & Utilities',
  'Weather & Hazards',
];

/**
 * Curated index of official U.S. national public-domain portals and directories.
 */
export const NATIONAL_LINKS_INDEX: NationalLinkEntry[] = [
  // Government & Local
  {
    id: 'usa-gov-local',
    category: 'Government & Local',
    name: 'Local Governments Directory',
    agency: 'USA.gov',
    url: 'https://www.usa.gov/local-governments',
    summary: 'Find official county, city, and municipal government portals across all 50 states.',
  },
  {
    id: 'usa-gov-states',
    category: 'Government & Local',
    name: 'State & Territory Governments',
    agency: 'USA.gov',
    url: 'https://www.usa.gov/state-governments',
    summary: 'Official state agency directories, governors, and state portals nationwide.',
  },
  {
    id: 'data-gov',
    category: 'Government & Local',
    name: 'Data.gov Open Data Catalog',
    agency: 'U.S. General Services Administration',
    url: 'https://data.gov/',
    summary: 'Central U.S. federal catalog for public datasets, shapefiles, and GeoJSON feeds.',
  },
  {
    id: 'naco-counties',
    category: 'Government & Local',
    name: 'County Explorer',
    agency: 'National Association of Counties',
    url: 'https://www.naco.org/',
    summary: 'National county reference directory and regional government resources.',
  },

  // Maps & Boundaries
  {
    id: 'census-tiger',
    category: 'Maps & Boundaries',
    name: 'TIGER/Line Shapefiles',
    agency: 'U.S. Census Bureau',
    url: 'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html',
    summary: 'Official public-domain U.S. county, state, tract, road, and boundary geometry.',
  },
  {
    id: 'usgs-national-map',
    category: 'Maps & Boundaries',
    name: 'The National Map',
    agency: 'U.S. Geological Survey (USGS)',
    url: 'https://www.usgs.gov/programs/national-geospatial-program/national-map',
    summary: 'Topographic maps, elevation, hydrography, and national geospatial downloads.',
  },
  {
    id: 'usgs-gnis',
    category: 'Maps & Boundaries',
    name: 'Geographic Names (GNIS)',
    agency: 'USGS',
    url: 'https://www.usgs.gov/tools/geographic-names-information-system-gnis',
    summary: 'Official domestic geographic feature names, cities, summits, and waterways.',
  },

  // Rail & Freight
  {
    id: 'bts-ntad',
    category: 'Rail & Freight',
    name: 'National Transportation Atlas (NTAD)',
    agency: 'USDOT / BTS',
    url: 'https://data-usdot.opendata.arcgis.com/',
    summary: 'Public-domain nationwide rail, freight, highway, pipeline, and transit datasets.',
  },
  {
    id: 'fra-safety',
    category: 'Rail & Freight',
    name: 'Rail Safety & Crossing Data',
    agency: 'Federal Railroad Administration (FRA)',
    url: 'https://railroads.dot.gov/',
    summary: 'National rail network guidance, grade crossing safety, and rail corridor updates.',
  },
  {
    id: 'fhwa-freight',
    category: 'Rail & Freight',
    name: 'National Highway Freight Network',
    agency: 'FHWA',
    url: 'https://ops.fhwa.dot.gov/freight/',
    summary: 'Primary highway freight corridors, intermodal connectors, and freight analysis.',
  },

  // Aviation
  {
    id: 'faa-airports',
    category: 'Aviation',
    name: 'Airport Data & Information Portal (ADIP)',
    agency: 'FAA',
    url: 'https://adip.faa.gov/',
    summary: 'Official airport diagrams, runway info, public & private airfield data.',
  },
  {
    id: 'faa-nasr',
    category: 'Aviation',
    name: '28-Day NASR Subscription',
    agency: 'FAA',
    url: 'https://www.faa.gov/air_traffic/flight_info/aeronav/aero_data/NASR_Subscription/',
    summary: 'National airspace system resources including airports, navaids, and waypoints.',
  },

  // Ports & Maritime
  {
    id: 'usace-ndc',
    category: 'Ports & Maritime',
    name: 'Navigation Data Center (Ports & Docks)',
    agency: 'U.S. Army Corps of Engineers',
    url: 'https://www.iwr.usace.army.mil/About/Technical-Centers/NDC-Navigation-and-Civil-Works-Decision-Support/',
    summary: 'Official Principal Ports, shipping docks, locks, and inland waterway datasets.',
  },
  {
    id: 'noaa-charts',
    category: 'Ports & Maritime',
    name: 'Electronic Navigational Charts',
    agency: 'NOAA Office of Coast Survey',
    url: 'https://charts.noaa.gov/',
    summary: 'Official U.S. coastal and harbor navigational charts (ENC / RNC).',
  },
  {
    id: 'marad-ports',
    category: 'Ports & Maritime',
    name: 'Maritime Administration (Ports)',
    agency: 'USDOT / MARAD',
    url: 'https://www.maritime.dot.gov/ports',
    summary: 'U.S. port infrastructure profiles, grant programs, and marine highway corridors.',
  },

  // Energy & Utilities
  {
    id: 'eia-states',
    category: 'Energy & Utilities',
    name: 'State Energy Profiles',
    agency: 'U.S. Energy Information Administration (EIA)',
    url: 'https://www.eia.gov/state/',
    summary: 'Power, grid, pipeline, utility, and fuel profiles for every U.S. state.',
  },
  {
    id: 'eia-atlas',
    category: 'Energy & Utilities',
    name: 'U.S. Energy Atlas',
    agency: 'EIA',
    url: 'https://atlas.eia.gov/',
    summary: 'National reference maps for substations, pipelines, plants, and energy hubs.',
  },
  {
    id: 'tx-power-to-choose',
    category: 'Energy & Utilities',
    name: 'Power to Choose (Texas PUCT)',
    agency: 'Public Utility Commission of Texas',
    url: 'https://www.powertochoose.org/',
    summary: 'Official Texas retail electric provider lookup and utility service area guide.',
  },
  {
    id: 'doe-afdc',
    category: 'Energy & Utilities',
    name: 'Alternative Fuels & EV Stations',
    agency: 'U.S. Department of Energy (AFDC)',
    url: 'https://afdc.energy.gov/stations',
    summary: 'Official national EV charging, hydrogen, LNG/CNG, and corridor station locator.',
  },
  {
    id: 'fcc-broadband',
    category: 'Energy & Utilities',
    name: 'National Broadband Map',
    agency: 'FCC',
    url: 'https://broadbandmap.fcc.gov/',
    summary: 'Official internet/telecom utility provider availability by address and county.',
  },

  // Weather & Hazards
  {
    id: 'nws-weather',
    category: 'Weather & Hazards',
    name: 'National Weather Service',
    agency: 'NOAA / NWS',
    url: 'https://www.weather.gov/',
    summary: 'Official forecasts, watches, warnings, and regional radar across the U.S.',
  },
  {
    id: 'fema-flood',
    category: 'Weather & Hazards',
    name: 'Flood Map Service Center',
    agency: 'FEMA',
    url: 'https://msc.fema.gov/portal/home',
    summary: 'Official national flood hazard layers (NFHL) and FIRMette maps by county/address.',
  },
  {
    id: 'usgs-quakes',
    category: 'Weather & Hazards',
    name: 'Earthquake Hazards Program',
    agency: 'USGS',
    url: 'https://earthquake.usgs.gov/',
    summary: 'Real-time U.S. seismic monitoring, fault maps, and historical earthquake archives.',
  },
];
