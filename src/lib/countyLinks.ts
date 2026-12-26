import type {GeoJSONFeatureCollection} from './types';

export const STATE_ABBR_BY_FIPS: Record<string, string> = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA',
  '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC', '12': 'FL',
  '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN',
  '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME',
  '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS',
  '29': 'MO', '30': 'MT', '31': 'NE', '32': 'NV', '33': 'NH',
  '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND',
  '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI',
  '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT',
  '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI',
  '56': 'WY', '60': 'AS', '66': 'GU', '69': 'MP', '72': 'PR',
  '78': 'VI',
};

export const STATE_NAME_BY_FIPS: Record<string, string> = {
  '01': 'Alabama', '02': 'Alaska', '04': 'Arizona', '05': 'Arkansas', '06': 'California',
  '08': 'Colorado', '09': 'Connecticut', '10': 'Delaware', '11': 'District of Columbia', '12': 'Florida',
  '13': 'Georgia', '15': 'Hawaii', '16': 'Idaho', '17': 'Illinois', '18': 'Indiana',
  '19': 'Iowa', '20': 'Kansas', '21': 'Kentucky', '22': 'Louisiana', '23': 'Maine',
  '24': 'Maryland', '25': 'Massachusetts', '26': 'Michigan', '27': 'Minnesota', '28': 'Mississippi',
  '29': 'Missouri', '30': 'Montana', '31': 'Nebraska', '32': 'Nevada', '33': 'New Hampshire',
  '34': 'New Jersey', '35': 'New Mexico', '36': 'New York', '37': 'North Carolina', '38': 'North Dakota',
  '39': 'Ohio', '40': 'Oklahoma', '41': 'Oregon', '42': 'Pennsylvania', '44': 'Rhode Island',
  '45': 'South Carolina', '46': 'South Dakota', '47': 'Tennessee', '48': 'Texas', '49': 'Utah',
  '50': 'Vermont', '51': 'Virginia', '53': 'Washington', '54': 'West Virginia', '55': 'Wisconsin',
  '56': 'Wyoming', '60': 'American Samoa', '66': 'Guam', '69': 'Northern Mariana Islands', '72': 'Puerto Rico',
  '78': 'U.S. Virgin Islands',
};

/**
 * Verified official county government URLs for major Texas & U.S. counties.
 * For any county not listed here, we link to USA.gov's official local government directory
 * rather than guessing an unverified domain.
 */
const DIRECT_COUNTY_GOV_URLS: Record<string, {label: string; url: string}> = {
  // North Texas & major Texas counties
  '48085': {label: 'Collin County (.gov)', url: 'https://www.collincountytx.gov/'},
  '48113': {label: 'Dallas County (.org)', url: 'https://www.dallascounty.org/'},
  '48439': {label: 'Tarrant County (.gov)', url: 'https://www.tarrantcountytx.gov/'},
  '48121': {label: 'Denton County (.gov)', url: 'https://www.dentoncounty.gov/'},
  '48201': {label: 'Harris County (.gov)', url: 'https://www.harriscountytx.gov/'},
  '48029': {label: 'Bexar County (.org)', url: 'https://www.bexar.org/'},
  '48453': {label: 'Travis County (.gov)', url: 'https://www.traviscountytx.gov/'},
  '48141': {label: 'El Paso County (.com)', url: 'https://www.epcounty.com/'},
  '48157': {label: 'Fort Bend County (.gov)', url: 'https://www.fortbendcountytx.gov/'},
  '48215': {label: 'Hidalgo County (.us)', url: 'https://www.hidalgocounty.us/'},
  '48491': {label: 'Williamson County (.org)', url: 'https://www.wilco.org/'},
  '48339': {label: 'Montgomery County (.org)', url: 'https://www.mctx.org/'},
  '48303': {label: 'Lubbock County (.gov)', url: 'https://www.lubbockcounty.gov/'},
  '48355': {label: 'Nueces County (.com)', url: 'https://www.nuecesco.com/'},
  '48061': {label: 'Cameron County (.gov)', url: 'https://www.cameroncounty.gov/'},
  '48027': {label: 'Bell County (.com)', url: 'https://www.bellcountytx.com/'},
  '48041': {label: 'Brazos County (.gov)', url: 'https://www.brazoscountytx.gov/'},
  '48309': {label: 'McLennan County (.gov)', url: 'https://www.mclennan.gov/'},
  '48375': {label: 'Potter County (.us)', url: 'https://www.co.potter.tx.us/'},
  '48423': {label: 'Smith County (.com)', url: 'https://www.smith-county.com/'},
  '48245': {label: 'Jefferson County (.us)', url: 'https://co.jefferson.tx.us/'},
  '48479': {label: 'Webb County (.gov)', url: 'https://www.webbcountytx.gov/'},
  '48329': {label: 'Midland County (.us)', url: 'https://www.co.midland.tx.us/'},
  '48135': {label: 'Ector County (.us)', url: 'https://www.co.ector.tx.us/'},
  '48167': {label: 'Galveston County (.gov)', url: 'https://www.galvestoncountytx.gov/'},
  '48039': {label: 'Brazoria County (.gov)', url: 'https://www.brazoriacountytx.gov/'},
  '48209': {label: 'Hays County (.gov)', url: 'https://www.hayscountytx.gov/'},
  '48187': {label: 'Guadalupe County (.us)', url: 'https://www.co.guadalupe.tx.us/'},
  '48091': {label: 'Comal County (.us)', url: 'https://www.co.comal.tx.us/'},
  '48139': {label: 'Ellis County (.us)', url: 'https://www.co.ellis.tx.us/'},
  '48397': {label: 'Rockwall County (.com)', url: 'https://www.rockwallcountytexas.com/'},
  '48257': {label: 'Kaufman County (.net)', url: 'https://www.kaufmancounty.net/'},
  '48251': {label: 'Johnson County (.org)', url: 'https://www.johnsoncountytx.org/'},
  '48367': {label: 'Parker County (.com)', url: 'https://www.parkercountytx.com/'},
  '48497': {label: 'Wise County (.us)', url: 'https://www.co.wise.tx.us/'},
  // Additional verified Texas regional hubs
  '48181': {label: 'Grayson County (.us)', url: 'https://www.co.grayson.tx.us/'},
  '48231': {label: 'Hunt County (.net)', url: 'https://www.huntcounty.net/'},
  '48183': {label: 'Gregg County (.us)', url: 'https://www.co.gregg.tx.us/'},
  '48037': {label: 'Bowie County (.us)', url: 'https://www.co.bowie.tx.us/'},
  '48005': {label: 'Angelina County (.net)', url: 'https://www.angelinacounty.net/'},
  '48347': {label: 'Nacogdoches County (.us)', url: 'https://www.co.nacogdoches.tx.us/'},
  '48441': {label: 'Taylor County (.org)', url: 'https://www.taylorcountytexas.org/'},
  '48451': {label: 'Tom Green County (.us)', url: 'https://www.co.tom-green.tx.us/'},
  '48485': {label: 'Wichita County (.us)', url: 'https://www.co.wichita.tx.us/'},
  '48381': {label: 'Randall County (.gov)', url: 'https://www.randallcounty.gov/'},
  '48469': {label: 'Victoria County (.org)', url: 'https://www.vctx.org/'},
  '48021': {label: 'Bastrop County (.us)', url: 'https://www.co.bastrop.tx.us/'},
  '48055': {label: 'Caldwell County (.us)', url: 'https://www.co.caldwell.tx.us/'},
  '48221': {label: 'Hood County (.us)', url: 'https://www.co.hood.tx.us/'},
  '48099': {label: 'Coryell County (.org)', url: 'https://www.coryellcounty.org/'},
  '48213': {label: 'Henderson County (.com)', url: 'https://www.henderson-county.com/'},
  '48203': {label: 'Harrison County (.org)', url: 'https://www.harrisoncountytexas.org/'},
  '48291': {label: 'Liberty County (.us)', url: 'https://www.co.liberty.tx.us/'},
  '48071': {label: 'Chambers County (.us)', url: 'https://www.co.chambers.tx.us/'},
  '48199': {label: 'Hardin County (.us)', url: 'https://www.co.hardin.tx.us/'},
  '48361': {label: 'Orange County (.us)', url: 'https://www.co.orange.tx.us/'},
  '48265': {label: 'Kerr County (.gov)', url: 'https://www.kerrcountytx.gov/'},
  '48409': {label: 'San Patricio County (.us)', url: 'https://www.co.san-patricio.tx.us/'},
  '48465': {label: 'Val Verde County (.gov)', url: 'https://www.valverdecounty.texas.gov/'},
  '48323': {label: 'Maverick County (.us)', url: 'https://www.co.maverick.tx.us/'},
  '48043': {label: 'Brewster County (.gov)', url: 'https://www.brewstercounty.gov/'},
  '48371': {label: 'Pecos County (.us)', url: 'https://www.co.pecos.tx.us/'},
  // Major U.S. counties
  '06037': {label: 'Los Angeles County (.gov)', url: 'https://lacounty.gov/'},
  '17031': {label: 'Cook County (.gov)', url: 'https://www.cookcountyil.gov/'},
  '04013': {label: 'Maricopa County (.gov)', url: 'https://www.maricopa.gov/'},
  '06073': {label: 'San Diego County (.gov)', url: 'https://www.sandiegocounty.gov/'},
  '06059': {label: 'Orange County (.com)', url: 'https://www.ocgov.com/'},
  '12086': {label: 'Miami-Dade County (.gov)', url: 'https://www.miamidade.gov/'},
  '53033': {label: 'King County (.gov)', url: 'https://kingcounty.gov/'},
  '32003': {label: 'Clark County (.gov)', url: 'https://www.clarkcountynv.gov/'},
  '13121': {label: 'Fulton County (.gov)', url: 'https://www.fultoncountyga.gov/'},
  '26163': {label: 'Wayne County (.com)', url: 'https://www.waynecounty.com/'},
  '27053': {label: 'Hennepin County (.us)', url: 'https://www.hennepin.us/'},
  '42003': {label: 'Allegheny County (.us)', url: 'https://www.alleghenycounty.us/'},
  '39049': {label: 'Franklin County (.gov)', url: 'https://www.franklincountyohio.gov/'},
  '39035': {label: 'Cuyahoga County (.gov)', url: 'https://cuyahogacounty.gov/'},
  '08031': {label: 'Denver Gov (.org)', url: 'https://www.denvergov.org/'},
  '11001': {label: 'District of Columbia (.gov)', url: 'https://dc.gov/'},
};

export interface CountyBriefLinks {
  stateFips: string;
  stateAbbr: string | null;
  stateName: string | null;
  gov: {label: string; url: string; direct: boolean};
  utilities: {label: string; url: string};
}

export function getCountyBriefLinks(properties: Record<string, unknown>): CountyBriefLinks {
  const geoid = String(properties.GEOID ?? '').padStart(5, '0');
  const stateFips = String(properties.STATE ?? geoid.slice(0, 2)).padStart(2, '0');
  const stateAbbr = STATE_ABBR_BY_FIPS[stateFips] ?? null;
  const stateName = STATE_NAME_BY_FIPS[stateFips] ?? null;

  const directGov = DIRECT_COUNTY_GOV_URLS[geoid];
  const gov = directGov
    ? {...directGov, direct: true}
    : {
        label: 'Local gov directory (USA.gov)',
        url: 'https://www.usa.gov/local-governments',
        direct: false,
      };

  const utilities =
    stateFips === '48'
      ? {
          label: 'Utilities & providers (TX PUCT · Power to Choose)',
          url: 'https://www.powertochoose.org/',
        }
      : {
          label: stateAbbr
            ? `Utilities & energy (${stateAbbr} · EIA.gov)`
            : 'Utilities & energy (EIA.gov)',
          url: stateAbbr
            ? `https://www.eia.gov/state/?sid=${encodeURIComponent(stateAbbr)}`
            : 'https://www.eia.gov/state/',
        };

  return {stateFips, stateAbbr, stateName, gov, utilities};
}

export function getCountyCenterCoords(
  properties: Record<string, unknown>,
  fc?: GeoJSONFeatureCollection,
): {lat: number; lng: number} | null {
  const rawLat = Number(properties.INTPTLAT);
  const rawLng = Number(properties.INTPTLON);
  if (Number.isFinite(rawLat) && Number.isFinite(rawLng) && Math.abs(rawLat) <= 90 && Math.abs(rawLng) <= 180) {
    return {lat: rawLat, lng: rawLng};
  }
  const geoid = String(properties.GEOID ?? '');
  if (geoid && fc) {
    const bbox = getCountyBbox(fc, geoid);
    if (bbox) {
      return {
        lng: (bbox[0] + bbox[2]) / 2,
        lat: (bbox[1] + bbox[3]) / 2,
      };
    }
  }
  return null;
}

export function getCountyBbox(
  fc: GeoJSONFeatureCollection | undefined,
  geoid: string,
): [number, number, number, number] | null {
  if (!fc || !geoid) return null;
  const feature = fc.features.find((f) => String(f.properties?.GEOID ?? '') === geoid);
  if (!feature || !feature.geometry || !('coordinates' in feature.geometry)) return null;

  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visit = (node: unknown) => {
    if (!Array.isArray(node) || node.length === 0) return;
    if (typeof node[0] === 'number' && typeof node[1] === 'number') {
      const lng = node[0];
      const lat = node[1];
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
      return;
    }
    for (const child of node) {
      visit(child);
    }
  };

  visit(feature.geometry.coordinates);

  if (!Number.isFinite(minLng) || !Number.isFinite(minLat) || !Number.isFinite(maxLng) || !Number.isFinite(maxLat)) {
    return null;
  }
  return [minLng, minLat, maxLng, maxLat];
}
