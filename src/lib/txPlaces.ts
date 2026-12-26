export interface TxPlace {
  city: string;
  county: string;
  lat: number;
  lng: number;
  zoom: number;
  zips: string[];
  metro?: string;
}

/**
 * Curated offline Texas cities, regional hubs, and representative ZIP codes.
 * 100% local static reference (zero external geocoding API calls).
 */
export const TX_PLACES: TxPlace[] = [
  // DFW / North Texas
  {city: 'Dallas', county: 'Dallas', lat: 32.7767, lng: -96.797, zoom: 11, metro: 'DFW', zips: ['75201', '75202', '75204', '75205', '75206', '75207', '75208', '75214', '75219', '75220', '75225', '75228', '75230', '75231', '75240', '75243', '75248', '75252']},
  {city: 'Fort Worth', county: 'Tarrant', lat: 32.7555, lng: -97.3308, zoom: 11, metro: 'DFW', zips: ['76102', '76103', '76104', '76107', '76109', '76110', '76112', '76116', '76120', '76132', '76133', '76137', '76177', '76179']},
  {city: 'Arlington', county: 'Tarrant', lat: 32.7357, lng: -97.1081, zoom: 11.5, metro: 'DFW', zips: ['76001', '76002', '76006', '76010', '76011', '76012', '76013', '76014', '76015', '76016', '76017', '76018']},
  {city: 'Plano', county: 'Collin', lat: 33.0198, lng: -96.6989, zoom: 11.5, metro: 'DFW', zips: ['75023', '75024', '75025', '75074', '75075', '75093', '75094']},
  {city: 'Irving', county: 'Dallas', lat: 32.814, lng: -96.9489, zoom: 11.5, metro: 'DFW', zips: ['75038', '75039', '75060', '75061', '75062', '75063']},
  {city: 'Garland', county: 'Dallas', lat: 32.9126, lng: -96.6389, zoom: 11.5, metro: 'DFW', zips: ['75040', '75041', '75042', '75043', '75044']},
  {city: 'Frisco', county: 'Collin', lat: 33.1507, lng: -96.8236, zoom: 11.5, metro: 'DFW', zips: ['75033', '75034', '75035', '75036']},
  {city: 'McKinney', county: 'Collin', lat: 33.1972, lng: -96.6398, zoom: 11.5, metro: 'DFW', zips: ['75069', '75070', '75071', '75072']},
  {city: 'Denton', county: 'Denton', lat: 33.2148, lng: -97.1331, zoom: 11.5, metro: 'DFW', zips: ['76201', '76205', '76207', '76208', '76209', '76210']},
  {city: 'Richardson', county: 'Dallas', lat: 32.9483, lng: -96.7299, zoom: 12, metro: 'DFW', zips: ['75080', '75081', '75082']},
  {city: 'Carrollton', county: 'Dallas', lat: 32.9537, lng: -96.8903, zoom: 12, metro: 'DFW', zips: ['75006', '75007', '75010']},
  {city: 'Lewisville', county: 'Denton', lat: 33.0462, lng: -96.9942, zoom: 12, metro: 'DFW', zips: ['75029', '75056', '75057', '75067', '75077']},
  {city: 'Allen', county: 'Collin', lat: 33.1032, lng: -96.6706, zoom: 12, metro: 'DFW', zips: ['75002', '75013']},
  {city: 'Mesquite', county: 'Dallas', lat: 32.7668, lng: -96.5992, zoom: 12, metro: 'DFW', zips: ['75149', '75150', '75181']},
  {city: 'Grand Prairie', county: 'Dallas', lat: 32.746, lng: -96.9978, zoom: 11.5, metro: 'DFW', zips: ['75050', '75051', '75052', '75054']},
  {city: 'Grapevine', county: 'Tarrant', lat: 32.9343, lng: -97.0781, zoom: 12, metro: 'DFW', zips: ['76051', '76092']},
  {city: 'Weatherford', county: 'Parker', lat: 32.7593, lng: -97.7973, zoom: 11.5, metro: 'DFW', zips: ['76086', '76087', '76088']},
  {city: 'Waxahachie', county: 'Ellis', lat: 32.3865, lng: -96.8483, zoom: 11.5, metro: 'DFW', zips: ['75165', '75167']},
  {city: 'Rockwall', county: 'Rockwall', lat: 32.9312, lng: -96.4597, zoom: 12, metro: 'DFW', zips: ['75032', '75087']},
  {city: 'Sherman', county: 'Grayson', lat: 33.6357, lng: -96.6089, zoom: 11.5, zips: ['75090', '75092']},
  {city: 'Cleburne', county: 'Johnson', lat: 32.3476, lng: -97.3867, zoom: 11.5, metro: 'DFW', zips: ['76031', '76033']},

  // Houston / Gulf Coast
  {city: 'Houston', county: 'Harris', lat: 29.7604, lng: -95.3698, zoom: 10.5, metro: 'Houston', zips: ['77002', '77003', '77004', '77005', '77006', '77007', '77008', '77009', '77019', '77024', '77027', '77030', '77040', '77042', '77054', '77056', '77057', '77077', '77079', '77084', '77098']},
  {city: 'Pasadena', county: 'Harris', lat: 29.6911, lng: -95.2091, zoom: 11.5, metro: 'Houston', zips: ['77502', '77503', '77504', '77505', '77506']},
  {city: 'Sugar Land', county: 'Fort Bend', lat: 29.6197, lng: -95.6349, zoom: 11.5, metro: 'Houston', zips: ['77478', '77479', '77498']},
  {city: 'The Woodlands', county: 'Montgomery', lat: 30.1658, lng: -95.4613, zoom: 11.5, metro: 'Houston', zips: ['77380', '77381', '77382', '77384', '77385']},
  {city: 'Conroe', county: 'Montgomery', lat: 30.3119, lng: -95.4561, zoom: 11.5, metro: 'Houston', zips: ['77301', '77302', '77303', '77304']},
  {city: 'Katy', county: 'Harris', lat: 29.7858, lng: -95.8245, zoom: 11.5, metro: 'Houston', zips: ['77449', '77450', '77493', '77494']},
  {city: 'Pearland', county: 'Brazoria', lat: 29.5636, lng: -95.286, zoom: 11.5, metro: 'Houston', zips: ['77581', '77584', '77588']},
  {city: 'Baytown', county: 'Harris', lat: 29.7355, lng: -94.9774, zoom: 11.5, metro: 'Houston', zips: ['77520', '77521', '77523']},
  {city: 'Galveston', county: 'Galveston', lat: 29.3013, lng: -94.7977, zoom: 11.5, metro: 'Gulf Coast', zips: ['77550', '77551', '77554']},
  {city: 'Texas City', county: 'Galveston', lat: 29.3838, lng: -94.9027, zoom: 11.5, metro: 'Gulf Coast', zips: ['77590', '77591']},
  {city: 'Freeport', county: 'Brazoria', lat: 28.9541, lng: -95.3597, zoom: 11.5, metro: 'Gulf Coast', zips: ['77541']},
  {city: 'Beaumont', county: 'Jefferson', lat: 30.0802, lng: -94.1266, zoom: 11.5, metro: 'Gulf Coast', zips: ['77701', '77702', '77703', '77705', '77706', '77707']},
  {city: 'Port Arthur', county: 'Jefferson', lat: 29.885, lng: -93.94, zoom: 11.5, metro: 'Gulf Coast', zips: ['77640', '77642']},
  {city: 'Corpus Christi', county: 'Nueces', lat: 27.8006, lng: -97.3964, zoom: 11, metro: 'Gulf Coast', zips: ['78401', '78404', '78405', '78408', '78411', '78412', '78413', '78414', '78415', '78418']},
  {city: 'Victoria', county: 'Victoria', lat: 28.8053, lng: -97.0036, zoom: 11.5, zips: ['77901', '77904', '77905']},

  // Austin / Central Texas
  {city: 'Austin', county: 'Travis', lat: 30.2672, lng: -97.7431, zoom: 11, metro: 'Central TX', zips: ['78701', '78702', '78703', '78704', '78705', '78721', '78723', '78727', '78728', '78731', '78741', '78745', '78748', '78749', '78750', '78751', '78752', '78753', '78757', '78758', '78759']},
  {city: 'Round Rock', county: 'Williamson', lat: 30.5083, lng: -97.6789, zoom: 11.5, metro: 'Central TX', zips: ['78664', '78665', '78681']},
  {city: 'Cedar Park', county: 'Williamson', lat: 30.5052, lng: -97.8203, zoom: 12, metro: 'Central TX', zips: ['78613']},
  {city: 'Georgetown', county: 'Williamson', lat: 30.6333, lng: -97.6772, zoom: 11.5, metro: 'Central TX', zips: ['78626', '78628', '78633']},
  {city: 'San Marcos', county: 'Hays', lat: 29.8833, lng: -97.9414, zoom: 11.5, metro: 'Central TX', zips: ['78666']},
  {city: 'Kyle', county: 'Hays', lat: 29.9891, lng: -97.8772, zoom: 12, metro: 'Central TX', zips: ['78640']},
  {city: 'Waco', county: 'McLennan', lat: 31.5493, lng: -97.1467, zoom: 11.5, zips: ['76701', '76704', '76705', '76706', '76708', '76710', '76712']},
  {city: 'Temple', county: 'Bell', lat: 31.0982, lng: -97.3428, zoom: 11.5, zips: ['76501', '76502', '76504']},
  {city: 'Killeen', county: 'Bell', lat: 31.1171, lng: -97.7278, zoom: 11.5, zips: ['76541', '76542', '76543', '76549']},
  {city: 'Bryan', county: 'Brazos', lat: 30.6744, lng: -96.37, zoom: 11.5, zips: ['77801', '77802', '77803', '77807', '77808']},
  {city: 'College Station', county: 'Brazos', lat: 30.628, lng: -96.3344, zoom: 11.5, zips: ['77840', '77845']},

  // San Antonio / South Central
  {city: 'San Antonio', county: 'Bexar', lat: 29.4241, lng: -98.4936, zoom: 10.5, metro: 'San Antonio', zips: ['78201', '78204', '78205', '78207', '78209', '78210', '78212', '78213', '78216', '78217', '78223', '78228', '78229', '78230', '78232', '78240', '78245', '78247', '78249', '78250', '78251', '78258', '78259']},
  {city: 'New Braunfels', county: 'Comal', lat: 29.703, lng: -98.1245, zoom: 11.5, metro: 'San Antonio', zips: ['78130', '78132']},
  {city: 'Seguin', county: 'Guadalupe', lat: 29.5688, lng: -97.9647, zoom: 11.5, metro: 'San Antonio', zips: ['78155']},
  {city: 'Schertz', county: 'Guadalupe', lat: 29.5522, lng: -98.2697, zoom: 12, metro: 'San Antonio', zips: ['78154']},

  // Rio Grande Valley & Border
  {city: 'Laredo', county: 'Webb', lat: 27.5306, lng: -99.4803, zoom: 11, zips: ['78040', '78041', '78043', '78045', '78046']},
  {city: 'McAllen', county: 'Hidalgo', lat: 26.2034, lng: -98.23, zoom: 11.5, zips: ['78501', '78503', '78504']},
  {city: 'Edinburg', county: 'Hidalgo', lat: 26.3017, lng: -98.1633, zoom: 11.5, zips: ['78539', '78541', '78542']},
  {city: 'Brownsville', county: 'Cameron', lat: 25.9017, lng: -97.4975, zoom: 11.5, zips: ['78520', '78521', '78526']},
  {city: 'Harlingen', county: 'Cameron', lat: 26.1906, lng: -97.6961, zoom: 11.5, zips: ['78550', '78552']},
  {city: 'Del Rio', county: 'Val Verde', lat: 29.3627, lng: -100.8968, zoom: 11.5, zips: ['78840']},
  {city: 'Eagle Pass', county: 'Maverick', lat: 28.7091, lng: -100.4995, zoom: 11.5, zips: ['78852']},

  // East Texas
  {city: 'Tyler', county: 'Smith', lat: 32.3513, lng: -95.3011, zoom: 11.5, zips: ['75701', '75702', '75703', '75704', '75707', '75709']},
  {city: 'Longview', county: 'Gregg', lat: 32.5007, lng: -94.7405, zoom: 11.5, zips: ['75601', '75602', '75604', '75605']},
  {city: 'Texarkana', county: 'Bowie', lat: 33.4251, lng: -94.0477, zoom: 11.5, zips: ['75501', '75503']},
  {city: 'Lufkin', county: 'Angelina', lat: 31.3382, lng: -94.7291, zoom: 11.5, zips: ['75901', '75904']},
  {city: 'Nacogdoches', county: 'Nacogdoches', lat: 31.6035, lng: -94.6555, zoom: 11.5, zips: ['75961', '75964', '75965']},
  {city: 'Marshall', county: 'Harrison', lat: 32.5449, lng: -94.3674, zoom: 11.5, zips: ['75670', '75672']},

  // West Texas & Panhandle
  {city: 'El Paso', county: 'El Paso', lat: 31.7619, lng: -106.485, zoom: 11, zips: ['79901', '79902', '79903', '79904', '79905', '79907', '79912', '79915', '79922', '79924', '79925', '79928', '79930', '79932', '79934', '79935', '79936', '79938']},
  {city: 'Lubbock', county: 'Lubbock', lat: 33.5779, lng: -101.8552, zoom: 11, zips: ['79401', '79403', '79404', '79407', '79410', '79412', '79413', '79414', '79415', '79416', '79423', '79424']},
  {city: 'Amarillo', county: 'Potter', lat: 35.222, lng: -101.8313, zoom: 11, zips: ['79101', '79102', '79103', '79106', '79107', '79109', '79110', '79118', '79119', '79121', '79124']},
  {city: 'Midland', county: 'Midland', lat: 31.9973, lng: -102.0779, zoom: 11.5, zips: ['79701', '79703', '79705', '79706', '79707']},
  {city: 'Odessa', county: 'Ector', lat: 31.8457, lng: -102.3676, zoom: 11.5, zips: ['79761', '79762', '79763', '79764', '79765', '79766']},
  {city: 'Abilene', county: 'Taylor', lat: 32.4487, lng: -99.7331, zoom: 11.5, zips: ['79601', '79602', '79603', '79605', '79606']},
  {city: 'San Angelo', county: 'Tom Green', lat: 31.4638, lng: -100.437, zoom: 11.5, zips: ['76901', '76903', '76904', '76905']},
  {city: 'Wichita Falls', county: 'Wichita', lat: 33.9137, lng: -98.4934, zoom: 11.5, zips: ['76301', '76302', '76308', '76309', '76310']},
  {city: 'Alpine', county: 'Brewster', lat: 30.3585, lng: -103.661, zoom: 11.5, zips: ['79830']},
  {city: 'Fort Stockton', county: 'Pecos', lat: 30.894, lng: -102.8793, zoom: 11.5, zips: ['79735']},
];

export const QUICK_TX_CITY_NAMES = [
  'Dallas',
  'Fort Worth',
  'Houston',
  'Austin',
  'San Antonio',
  'El Paso',
  'Corpus Christi',
  'Lubbock',
  'Midland',
];

export interface TxPlaceMatch {
  place: TxPlace;
  matchedZip?: string;
}

export type TxSearchMode = 'all' | 'zip' | 'city';

/**
 * Search offline Texas cities & ZIP codes by city name, county name, metro, or 3–5 digit ZIP prefix.
 */
export function searchTxPlaces(
  query: string,
  limit = 8,
  mode: TxSearchMode = 'all',
): TxPlaceMatch[] {
  const q = query.trim().toLowerCase().replace(/,?\s*tx$/i, '').replace(/,?\s*texas$/i, '').trim();
  if (!q) return [];

  const isDigits = /^\d+$/.test(q);
  if (mode === 'zip' && !isDigits) return [];
  if (mode === 'city' && isDigits) return [];
  const scored: Array<{score: number; match: TxPlaceMatch}> = [];

  for (const place of TX_PLACES) {
    if (mode === 'zip' || (mode === 'all' && isDigits)) {
      const exactZip = place.zips.find((z) => z === q);
      if (exactZip) {
        scored.push({score: 100, match: {place, matchedZip: exactZip}});
        continue;
      }
      const prefixZip = place.zips.find((z) => z.startsWith(q));
      if (prefixZip) {
        scored.push({score: 70 + q.length, match: {place, matchedZip: prefixZip}});
      }
      continue;
    }

    const cityLower = place.city.toLowerCase();
    const countyLower = place.county.toLowerCase();
    const metroLower = place.metro?.toLowerCase() ?? '';
    if (cityLower === q) {
      scored.push({score: 100, match: {place}});
    } else if (cityLower.startsWith(q)) {
      scored.push({score: 85, match: {place}});
    } else if (cityLower.includes(q)) {
      scored.push({score: 65, match: {place}});
    } else if (countyLower.startsWith(q)) {
      scored.push({score: 55, match: {place}});
    } else if (metroLower && metroLower.includes(q)) {
      scored.push({score: 40, match: {place}});
    }
  }

  scored.sort((a, b) => b.score - a.score || a.match.place.city.localeCompare(b.match.place.city));
  return scored.slice(0, limit).map((s) => s.match);
}
