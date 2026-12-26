import {buildPermissionEmail} from './expansionSlots';
import type {LayerDefinition} from './types';

export interface LayerPermissionWalkthrough {
  whoToContact: string;
  checklist: string[];
  emailSubject?: string;
  emailBody?: string;
}

export interface LayerHowToGuide {
  heading: string;
  summary: string;
  steps: string[];
  interimTip: string;
  permissionWalkthrough?: LayerPermissionWalkthrough;
}

const SPECIFIC_GUIDES: Record<string, LayerHowToGuide> = {
  bridges: {
    heading: 'How to clear & add Bridges (TxDOT)',
    summary: 'Blocked by hard clearance gate until TxDOT data redistribution terms are confirmed.',
    steps: [
      'Open TxDOT Open Data / Bridges geoservice links below and review the current license, redistribution, and offline-caching terms.',
      'Obtain or record written confirmation that offline local caching and display are permitted.',
      'Once cleared, export the authorized subset as GeoJSON (under 15,000 features / 8 MB) and update the layer clearance entry before drawing.',
      'For personal bridge lists you own today, import them via + Custom layer (GeoJSON, KML, GPX, or Paste GeoJSON).',
    ],
    interimTip: 'Interim option: drop a "Bridge observation" pin in the Notes tab to save structure notes offline.',
    permissionWalkthrough: {
      whoToContact: 'TxDOT Transportation Planning & Programming / Open Data GIS Team',
      checklist: [
        'Confirm offline local caching rights for the Bridges dataset.',
        'Record required TxDOT attribution wording and disclaimer text.',
        'Note whether redistribution or sharing is permitted.',
        'Verify dataset version/effective date before connecting.',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: 'TxDOT Open Data / GIS',
          datasetName: 'TxDOT Bridges Geoservice',
          region: 'Texas',
          dataTypeHint: 'GeoJSON / ArcGIS FeatureServer points',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  highway_construction: {
    heading: 'How to clear & add Highway Construction (TxDOT)',
    summary: 'Blocked by hard clearance gate until TxDOT redistribution terms are confirmed.',
    steps: [
      'Review TxDOT Data & Maps and Reference Marker terms for offline storage and republication rights.',
      'Confirm written permission for the dataset version and geographic area you want to cache.',
      'Keep active work-zone segments within the offline pack limits (GeoJSON / gzipped GeoJSON) and update clearance before enabling.',
      'If you maintain your own work-zone corridor file, add it under + Custom layer without overriding this registry slot.',
    ],
    interimTip: 'Interim option: log active closures or lane shifts using the "Highway construction" note category.',
    permissionWalkthrough: {
      whoToContact: 'TxDOT Data & Maps / DriveTexas Support Team',
      checklist: [
        'Confirm offline caching permission for work-zone segments.',
        'Capture any freshness/safety disclaimer required for construction data.',
        'Record official attribution text and update cadence.',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: 'TxDOT Data & Maps',
          datasetName: 'Highway Construction & Reference Markers',
          region: 'Texas',
          dataTypeHint: 'GeoJSON / KML line segments',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  overpasses: {
    heading: 'How to clear & add Overpasses & Heights (TxDOT)',
    summary: 'Blocked by hard clearance gate pending TxDOT clearance review.',
    steps: [
      'Review both TxDOT Open Data and TxDMV Low Clearance publishing terms for offline caching rules.',
      'Verify accuracy disclaimers and redistribution permission before connecting any vertical-clearance feed.',
      'Convert approved records to GeoJSON point features with clearance height fields once cleared.',
      'Keep personal vertical-clearance measurements separate in Notes or as a private + Custom layer.',
    ],
    interimTip: 'Interim option: use the "Overpass height" note category to record posted heights (e.g. 13\' 6").',
    permissionWalkthrough: {
      whoToContact: 'TxDOT Bridge Division / TxDMV Motor Carrier Division',
      checklist: [
        'Confirm offline caching and display terms for vertical-clearance records.',
        'Include mandatory warning: posted physical signs always take precedence over tables.',
        'Document exact effective date and source URL.',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: 'TxDOT / TxDMV',
          datasetName: 'Overpasses & Vertical Clearance Heights',
          region: 'Texas',
          dataTypeHint: 'GeoJSON points or CSV with lat/lng & height',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  external_web_map: {
    heading: 'How external web map overlays work',
    summary: 'Third-party web map tiles and overlays are strictly online-only and never cached offline.',
    steps: [
      'Do not collect, prefetch, or store external web map tiles in Cache Storage or static downloads.',
      'When online, open external web maps separately in your browser or use an approved licensed integration.',
      'Keep offline reference maps powered solely by cleared public-domain layers (counties, rail, freight) and your custom files.',
    ],
    interimTip: 'Offline downloads from this app never include external web map tiles or third-party basemaps.',
    permissionWalkthrough: {
      whoToContact: 'Third-party map provider Terms of Service (online license required)',
      checklist: [
        'Never cache or export third-party map tiles for offline viewing.',
        'Do not proxy or redistribute external tile images.',
        'Only use an official licensed API key if online basemaps are added later.',
      ],
    },
  },
  zoning: {
    heading: 'How to clear & add Zoning Areas (City of Dallas / Local)',
    summary: 'Terms pending for City of Dallas GIS base zoning, overlays, and SUP polygons.',
    steps: [
      'Open Dallas OpenData (Zoning Grid) below and save a copy of the GIS data terms & attribution text.',
      'Verify that offline caching and polygon display are allowed, and note the district code field (e.g., R, MF, CR/CS, IR/IM, MU, CA, PD).',
      'Export the cleared polygons to simplified GeoJSON (under 15,000 features / 8 MB) with the zoning code attribute preserved.',
      'For additional cities (Fort Worth, Plano, Arlington, Austin, Houston), add them under Local Expansion Slots.',
    ],
    interimTip: 'Interim option: pick "Zoning area / district" in the Notes tab and fill in "Zoned as" (e.g. R-7.5, IR, PD-193).',
    permissionWalkthrough: {
      whoToContact: 'City of Dallas GIS / Planning & Urban Design OpenData Team',
      checklist: [
        'Save the open-data license URL and date reviewed.',
        'Confirm offline polygon storage and zoning-code display are allowed.',
        'Identify base district field name (e.g., ZONE_DIST) + overlay/SUP fields.',
        'Note non-official disclaimer ("Verify official zoning with the city").',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: 'City of Dallas GIS / OpenData',
          datasetName: 'Base Zoning Districts, Overlays & SUPs',
          region: 'Dallas, TX',
          dataTypeHint: 'GeoJSON / Shapefile polygons with zoning district codes',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  floodplains: {
    heading: 'How to clear & add Floodplains (FEMA / Local)',
    summary: 'Terms pending before FEMA NFHL or regional floodplain polygons can be cached.',
    steps: [
      'Open FEMA NFHL (Layer 28) or your regional floodplain portal and capture the published public-use/attribution terms.',
      'Confirm the effective date, flood zone field (e.g., FLD_ZONE), and that offline storage for your area is allowed.',
      'Clip the dataset to your target counties so the exported GeoJSON stays within the 15,000-feature / 8 MB limit.',
      'Add extra county or watershed areas anytime using Local Expansion Slots.',
    ],
    interimTip: 'Interim option: pin high-water crossings using the "Floodplain / high water" note category.',
    permissionWalkthrough: {
      whoToContact: 'FEMA Flood Map Service Center / County Flood Control / NCTCOG GIS',
      checklist: [
        'Record the FEMA NFHL panel effective date & public-domain attribution.',
        'Include disclaimer: official FIRM panels govern flood determinations.',
        'Verify file size stays under 8 MB / 15,000 polygons after county clip.',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: 'County Flood Control / Regional GIS',
          datasetName: 'National Flood Hazard Layer / Regional Floodplains',
          region: 'Your county / region',
          dataTypeHint: 'GeoJSON polygons with FLD_ZONE attributes',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  dart_rail: {
    heading: 'How to get permission & add Local Rail Transit (DART & Regional)',
    summary: 'Currently waiting on DART permission. Also customizable to any local rail agency (Trinity Metro, DCTA, CapMetro, METRORail) via Local Expansion Slots.',
    steps: [
      'Identify the transit agency GIS/developer contact and send the permission request template below (ask specifically about offline GTFS storage & display).',
      'Save the written approval email, date, and required attribution string before enabling or distributing data.',
      'Download the approved GTFS zip and convert shapes.txt + routes.txt into LineString GeoJSON (optional station stops as Points).',
      'For additional local rail agencies beyond DART, create a new slot in Local Expansion Slots right above the layer groups.',
    ],
    interimTip: 'Interim option: nationwide public-domain mainline freight/passenger rail tracks are already live offline.',
    permissionWalkthrough: {
      whoToContact: 'DART Developer / Data Relations (or your local transit agency GIS team)',
      checklist: [
        'Get written permission covering offline browser caching & map display.',
        'Save required transit agency logo/attribution wording & disclaimer.',
        'Confirm GTFS license (schedule updates, non-commercial vs. shared use).',
        'Convert shapes.txt + routes.txt to simplified GeoJSON (< 15k features).',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: 'Dallas Area Rapid Transit (DART) / Local Transit Agency',
          datasetName: 'Rail Transit GTFS & Route Maps',
          region: 'Dallas / North Texas (or your local area)',
          dataTypeHint: 'GTFS (shapes.txt, routes.txt, stops.txt) or GeoJSON',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  dart_bus: {
    heading: 'How to get permission & add Local Bus Transit (DART & Regional)',
    summary: 'Currently waiting on DART permission. Also customizable to any local bus/shuttle agency (Trinity Metro, METRO Houston, CapMetro, VIA, city transit) via Local Expansion Slots.',
    steps: [
      'Contact the agency’s GIS, open-data, or communications office using the permission template below.',
      'Record the required attribution wording, effective schedule date, and offline-caching permission in your Expansion Slot card.',
      'Convert approved GTFS shapes.txt + routes.txt into simplified LineString GeoJSON filtered to the routes you need.',
      'Want multiple bus agencies? Add unlimited slots under Local Expansion Slots.',
    ],
    interimTip: 'Interim option: sketch key bus corridors as a manual route overlay in the Notes → Routes tab.',
    permissionWalkthrough: {
      whoToContact: 'DART Developer / Data Relations (or your local bus agency GIS team)',
      checklist: [
        'Confirm written permission for offline storage & route-map display.',
        'Verify route-level attributes you want to keep (route number, name, color).',
        'Keep the schedule effective date and official transit disclaimer attached.',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: 'Dallas Area Rapid Transit (DART) / Local Transit Agency',
          datasetName: 'Bus Transit GTFS & Route Maps',
          region: 'Dallas / North Texas (or your local area)',
          dataTypeHint: 'GTFS (shapes.txt, routes.txt, stops.txt) or GeoJSON',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  low_clearance: {
    heading: 'How to clear & add Low Clearance Heights (TxDMV)',
    summary: 'Terms pending for TxDMV low-clearance reference tables.',
    steps: [
      'Visit TxDMV Low Clearance below and document the terms of use, disclaimer, and update schedule.',
      'Confirm whether offline caching and redistribution are allowed for the spreadsheet/table export.',
      'Geocode or match authorized entries to verified lat/lng coordinates and export as GeoJSON points with posted height properties.',
      'Verify every critical height in the field—reference tables never replace posted physical signs.',
    ],
    interimTip: 'Interim option: log verified heights using the "Overpass height" or "Clearance / hazard" note category.',
    permissionWalkthrough: {
      whoToContact: 'TxDMV Motor Carrier Division / Open Data Contact',
      checklist: [
        'Confirm offline table storage and geocoded map display terms.',
        'Keep safety disclaimer visible ("Verify posted field clearance signs").',
        'Document update frequency for height changes.',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: 'TxDMV Motor Carrier Division',
          datasetName: 'Low Clearance Height Tables',
          region: 'Texas',
          dataTypeHint: 'CSV / Excel or GeoJSON points',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  major_roads: {
    heading: 'How to clear & add Major Roads (TIGERweb)',
    summary: 'Terms/attribution review pending before bundling primary and secondary roads.',
    steps: [
      'Open Census TIGERweb Transportation/MapServer/2 and confirm the public-domain attribution notice and query limits.',
      'Decide on your coverage region and road class filter (primary/interstate vs. secondary) so file size stays well under 8 MB.',
      'Export the cleared GeoJSON with road name and route-number properties (e.g., FULLNAME, RTTYP).',
      'Alternatively, upload your own clipped road GeoJSON right now as a separate + Custom layer.',
    ],
    interimTip: 'Interim option: FHWA National Highway Freight Network (major interstate/freight highways) is already live nationwide.',
    permissionWalkthrough: {
      whoToContact: 'U.S. Census Bureau TIGER/Line (public domain) or Local City/County DOT',
      checklist: [
        'Confirm exact attribution wording ("Source: U.S. Census Bureau, TIGER/Line").',
        'Verify any local county/city road file has written permission before uploading.',
        'Clip to stay under 15,000 road segments / 8 MB.',
      ],
    },
  },
  power_grid: {
    heading: 'How to source & add Power Grid / Electrical Lines',
    summary: 'No cleared public source yet. Restricted utility infrastructure stays excluded.',
    steps: [
      'Only use non-restricted, explicitly cleared public datasets (or your own site/facility drawings you have permission to view).',
      'Confirm that the file does not contain restricted critical-infrastructure data or terms prohibiting offline storage.',
      'Export approved corridors as GeoJSON, KML, or GPX (under 15,000 features / 8 MB).',
      'Load it privately on this device using + Custom layer above (file upload or Paste GeoJSON).',
    ],
    interimTip: 'Interim option: pin transformer/line observations offline with the "Power grid / electrical line" note category.',
    permissionWalkthrough: {
      whoToContact: 'Local Municipal Utility, Electric Co-op, or Facility GIS Owner',
      checklist: [
        'Confirm dataset is non-restricted and cleared for your use case.',
        'Obtain explicit written approval before storing any utility alignments offline.',
        'Do not redistribute critical utility infrastructure files.',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: '[Utility / Municipal Electric Dept.]',
          datasetName: 'Public / Non-Restricted Electrical Corridor Map',
          region: 'Your local area',
          dataTypeHint: 'GeoJSON / KML line features',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  sewer: {
    heading: 'How to source & add Sewer Lines',
    summary: 'No cleared public source yet. Review municipal/portal terms before importing any utility file.',
    steps: [
      'Check municipal open-data portals or the BGE portal link below and read the license terms before downloading.',
      'Confirm written permission if the dataset belongs to a utility district, city, or private engineering firm.',
      'Convert authorized utility alignments to GeoJSON, KML, or GPX with line size/material attributes if needed.',
      'Import your cleared copy privately via + Custom layer (kept strictly in local Cache Storage).',
    ],
    interimTip: 'Interim option: use the "Sewer line / tunnel" note category to record manhole or line sightings.',
    permissionWalkthrough: {
      whoToContact: 'City Public Works / Municipal Utility District (MUD) GIS Team',
      checklist: [
        'Verify public-access vs. restricted utility status in writing.',
        'Confirm permission to store a clipped copy locally for offline field viewing.',
        'Preserve pipe size/owner disclaimer ("Call 811 before digging").',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: '[City Public Works / Utility District]',
          datasetName: 'Authorized Sewer Line Map',
          region: 'Your local area',
          dataTypeHint: 'GeoJSON / KML line features',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  tunnels: {
    heading: 'How to source & add Tunnels',
    summary: 'No cleared public source yet.',
    steps: [
      'Locate an explicitly public-domain or authorized municipal/DOT tunnel inventory for your area.',
      'Confirm offline-caching rights and export geometries as GeoJSON LineStrings or Points.',
      'Import the file via + Custom layer so it stays saved locally on this device.',
    ],
    interimTip: 'Interim option: record tunnel portals or clearances using the "Sewer line / tunnel" note category.',
    permissionWalkthrough: {
      whoToContact: 'City Public Works / County Engineering / Transit Authority',
      checklist: [
        'Verify dataset is authorized for offline local viewing.',
        'Record required attribution and any restricted-access rules.',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: '[City / County Engineering]',
          datasetName: 'Tunnel & Underpass Inventory',
          region: 'Your local area',
          dataTypeHint: 'GeoJSON points or lines',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  street_signs: {
    heading: 'How to source & add Street Signs, Exits & Intersections',
    summary: 'No cleared public source yet.',
    steps: [
      'Review city traffic-sign portals or the MangoMap link below for license terms and export permissions.',
      'Verify any asset dataset allows offline storage before exporting to GeoJSON, KML, or GPX.',
      'Keep sign inventories clipped to your working area (under 15,000 points / 8 MB) and load via + Custom layer.',
    ],
    interimTip: 'Interim option: drop "Exit / street sign" or "Intersection" pins in the Notes tab with the sign code.',
    permissionWalkthrough: {
      whoToContact: 'City Transportation / Traffic Operations GIS Team',
      checklist: [
        'Confirm license permits offline storage of sign/intersection asset points.',
        'Record export fields (sign code, direction, MUTCD code, intersection name).',
        'Clip to neighborhood or corridor to stay under 15,000 points.',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: '[City Traffic Operations]',
          datasetName: 'Street Signs, Exits & Intersection Inventory',
          region: 'Your local area',
          dataTypeHint: 'GeoJSON / CSV point features',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  distribution_routes: {
    heading: 'How to source & add Distribution & 18-Wheeler Routes',
    summary: 'No verified city/carrier truck-route source connected yet.',
    steps: [
      'Request approved designated truck-route files from the relevant city, county, or carrier operations team.',
      'Verify the file includes posted restrictions (weight, hazmat, local curfew) and permits offline use.',
      'Export to GeoJSON, KML, or GPX and import it via + Custom layer for local viewing.',
    ],
    interimTip: 'Interim option: FHWA NHFN freight routes are already live nationwide, and Notes → Routes supports 50 waypoints offline.',
    permissionWalkthrough: {
      whoToContact: 'City Public Works / Regional MPO / Carrier Logistics Team',
      checklist: [
        'Confirm designated truck-route ordinance date and weight/hazmat restrictions.',
        'Obtain permission for offline caching and display.',
        'Verify real-world bridge clearances separately before driving.',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: '[City Public Works / MPO]',
          datasetName: 'Designated Truck & Distribution Routes',
          region: 'Your local area',
          dataTypeHint: 'GeoJSON / KML line features',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
  private_hangars: {
    heading: 'How to source & add Private Hangars & Lease Footprints',
    summary: 'No single federal public-domain map exists for individual private hangars. However, 8,257 private-use airfields and 2,288 airports flagging transient hangar storage are already live in the cleared Airports layer.',
    steps: [
      'Turn on "Airports & private airfields (FAA/BTS)" and tap any airport to check Use (Public/Private) and Transient Hangar Storage (Yes).',
      'For individual hangar building footprints or T-hangar lease rows, contact the local airport authority or county appraisal district GIS office.',
      'Confirm written permission for offline local storage and export authorized footprints as GeoJSON, KML, or GPX (under 15,000 features / 8 MB).',
      'Load your cleared hangar file privately via the "+ Custom" tab in Layers.',
    ],
    interimTip: 'Interim option: tap the cleared Airports layer to see public vs. private fields and transient hangar availability, or pin specific hangars offline in Notes.',
    permissionWalkthrough: {
      whoToContact: 'Local Airport Authority / FBO Operations / County Appraisal District GIS',
      checklist: [
        'Confirm whether hangar lease/footprint maps are public records or restricted.',
        'Ask for written approval before caching local footprints offline.',
        'Keep privacy rules in mind — do not redistribute private lessee records.',
      ],
      ...(() => {
        const mail = buildPermissionEmail({
          agency: '[Airport Authority / County Appraisal District]',
          datasetName: 'Hangar Building Footprints & General Aviation Layout',
          region: 'Your local airport / county',
          dataTypeHint: 'GeoJSON / KML polygons or points',
        });
        return {emailSubject: mail.subject, emailBody: mail.body};
      })(),
    },
  },
};

export function getLayerHowToGuide(layer: LayerDefinition): LayerHowToGuide | null {
  if (SPECIFIC_GUIDES[layer.id]) {
    return SPECIFIC_GUIDES[layer.id];
  }
  if (layer.clearance === 'cleared') {
    return null;
  }
  const mail = buildPermissionEmail({
    agency: layer.publisher || '[Local Agency / City GIS]',
    datasetName: layer.label,
    region: '[Your City / County]',
  });
  return {
    heading: `How to assign & clear ${layer.label}`,
    summary: layer.reason,
    steps: [
      'Open Local Expansion Slots in the Layers tab and record the agency name, portal URL, and permission status.',
      'Send the permission request template below to confirm offline caching, display, and attribution terms.',
      'Once approved, convert the authorized file to GeoJSON, KML, or GPX (under 15,000 features / 8 MB) and verify licensing.',
      'To test your own authorized local copy immediately, load it privately via + Custom layer.',
    ],
    interimTip: 'Interim option: use Notes pins or the 35-hub offline Routes planner until written permission is confirmed.',
    permissionWalkthrough: {
      whoToContact: `${layer.publisher || 'Local Agency / City GIS Open Data Team'}`,
      checklist: [
        'Obtain written permission covering offline local caching and map display.',
        'Save required attribution wording, version date, and any disclaimers.',
        'Verify dataset stays within 15,000 features / 8 MB.',
      ],
      emailSubject: mail.subject,
      emailBody: mail.body,
    },
  };
}
