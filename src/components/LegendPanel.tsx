import {DEFAULT_PREFERENCES, getMapPalette, type AppPreferences} from '../lib/preferences';
import type {GeoJSONFeatureCollection, InstalledPackRecord} from '../lib/types';

interface LegendPanelProps {
  layerData: Record<string, {fc: GeoJSONFeatureCollection; pack: InstalledPackRecord}>;
  visibility: Record<string, boolean>;
  preferences?: AppPreferences;
}

export function LegendPanel({
  layerData,
  visibility,
  preferences = DEFAULT_PREFERENCES,
}: LegendPanelProps) {
  const palette = getMapPalette(preferences);
  const countyActive = Boolean(layerData.county_lines && visibility.county_lines);
  const railActive = Boolean(layerData.train_tracks && visibility.train_tracks);

  return (
    <div className="space-y-5">
      <section aria-labelledby="legend-drawn-heading">
        <h3 id="legend-drawn-heading" className="mb-2 text-xs font-semibold text-[#39444f]">
          Drawn map symbols
        </h3>
        <ul className="divide-y divide-[#eceae3] border-y border-[#eceae3]">
          <li className="flex items-start gap-3 py-3">
            <span
              aria-hidden="true"
              className="mt-0.5 block h-5 w-7 shrink-0 rounded-[3px] border-2"
              style={{borderColor: palette.countyStroke, backgroundColor: palette.countyFill}}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#1a2026]">County boundaries</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#525c66]">
                All 3,144 U.S. counties and equivalents (50 states + DC), including all 254 Texas
                counties. Major metros show at mid zoom; local counties appear as you zoom in.{' '}
                {countyActive ? 'Currently visible.' : 'Hidden or pack not installed.'}
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 py-3">
            <span aria-hidden="true" className="mt-1 flex h-4 w-7 shrink-0 items-center">
              <span
                className="relative block h-[3px] w-7 rounded-full"
                style={{backgroundColor: palette.railLine}}
              >
                <span
                  className="absolute inset-x-0 -top-[2px] h-[7px] border-x-[2px] border-dashed opacity-70"
                  style={{borderColor: palette.railTies}}
                />
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#1a2026]">Train tracks</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#525c66]">
                USDOT / BTS / FRA North American Rail Network mainline corridors across 49 states
                (incl. AK) and DC (14,848 segments). Optional Texas pack adds dense local spurs &
                yards. Cross-tie marks appear at zoom 10.5 and closer.{' '}
                {railActive ? 'Currently visible.' : 'Hidden or pack not installed.'}
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 py-3">
            <span aria-hidden="true" className="mt-1 flex h-4 w-7 shrink-0 items-center">
              <span
                className="block w-7 border-t-[3px]"
                style={{borderColor: palette.freightLine}}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#1a2026]">Freight routes (FHWA NHFN)</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#525c66]">
                U.S. DOT / FHWA National Highway Freight Network across all 50 states, DC, and
                Puerto Rico (12,989 corridors).{' '}
                {layerData.freight_routes && visibility.freight_routes
                  ? 'Currently visible.'
                  : 'Hidden or pack not installed.'}
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 py-3">
            <span aria-hidden="true" className="mt-1 flex h-5 w-7 shrink-0 items-center justify-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border-[1.5px] border-[#0b7a75]">
                <span className="h-2 w-2 rounded-full bg-[#0b7a75]" />
              </span>
              <span className="h-2 w-2 rounded-full border border-white bg-[#9c5221] shadow-[0_0_0_1px_#9c5221]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#1a2026]">Airports &amp; private airfields</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#525c66]">
                13,339 operational U.S. FAA / BTS NTAD facilities (public-use teal, private-use
                rust-orange). Outer teal ring at zoom 6.5+ marks fields reporting transient hangar
                storage (2,288 airports).{' '}
                {layerData.airports && visibility.airports
                  ? 'Currently visible.'
                  : 'Hidden or pack not installed.'}
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 py-3">
            <span
              aria-hidden="true"
              className="mt-0.5 block h-5 w-7 shrink-0 rounded-[3px] border-2 border-[#1e4fa3] bg-[#dbeafe]/70"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#1a2026]">Principal ports &amp; harbors</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#525c66]">
                150 major U.S. coastal, Great Lakes, and inland principal port harbor boundaries
                from USACE Navigation Data Center with cargo tonnage rankings.{' '}
                {layerData.harbors && visibility.harbors
                  ? 'Currently visible.'
                  : 'Hidden or pack not installed.'}
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 py-3">
            <span aria-hidden="true" className="mt-1 flex h-5 w-7 shrink-0 items-center justify-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-white bg-[#1d4ed8] shadow-[0_0_0_1px_#1d4ed8]" />
              <span className="h-2.5 w-2.5 rounded-full border border-white bg-[#0e7490] shadow-[0_0_0_1px_#0e7490]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#1a2026]">Shipping docks &amp; terminals</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#525c66]">
                9,962 U.S. USACE Navigation Facilities — docks &amp; cargo terminals in marine blue,
                anchorages, fleeting areas &amp; marinas in cyan-slate.{' '}
                {layerData.shipping_docks && visibility.shipping_docks
                  ? 'Currently visible.'
                  : 'Hidden or pack not installed.'}
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 py-3">
            <span aria-hidden="true" className="mt-1 flex h-4 w-7 shrink-0 items-center">
              <span
                className="block w-7 border-t-[3px] border-dashed"
                style={{borderColor: palette.routeSaved}}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#1a2026]">Manual route overlay</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#525c66]">
                User-sketched waypoint lines saved locally. Straight-line mileage only — not
                turn-by-turn navigation.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 py-3">
            <span aria-hidden="true" className="mt-1 flex h-4 w-7 shrink-0 items-center justify-center">
              <span
                className="block h-3 w-3 rounded-full border-2 border-white shadow-[0_0_0_1px_#1a2026]"
                style={{backgroundColor: palette.notePin}}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#1a2026]">Pinned field notes</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#525c66]">
                Personal pins for overpass heights, exit signs, intersections, hazards, and EV
                sightings saved on this device.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3 py-3">
            <span
              aria-hidden="true"
              className="mt-0.5 block h-5 w-7 shrink-0 rounded-[3px] border border-[#dcd9cf] bg-[#f4f3ef]"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #dcd9cf 1px, transparent 1px), linear-gradient(to bottom, #dcd9cf 1px, transparent 1px)',
                backgroundSize: '9px 9px',
              }}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#1a2026]">Coordinate graticule</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#525c66]">
                5° U.S. grid, 1° Texas grid, and 0.25° detail over North Texas, generated locally
                on device. No external basemap tiles are loaded or cached.
              </p>
            </div>
          </li>
        </ul>
      </section>

      <section aria-labelledby="legend-excluded-heading">
        <h3 id="legend-excluded-heading" className="mb-2 text-xs font-semibold text-[#39444f]">
          Not drawn in this version
        </h3>
        <div className="space-y-2 text-xs leading-relaxed text-[#525c66]">
          <p>
            <strong className="font-semibold text-[#1a2026]">Blocked (TxDOT):</strong> Bridges,
            highway construction, and overpasses/heights are restricted and never rendered.
          </p>
          <p>
            <strong className="font-semibold text-[#1a2026]">Terms pending / waiting permission:</strong>{' '}
            Trains & bus maps (DART — waiting on DART permission), zoning areas & classifications
            (City of Dallas GIS — district codes like R, MF, CR/CS, IR/IM, MU, CA, PD await terms),
            floodplains, low clearance heights, major roads, and external web maps (online-only,
            never cached).
          </p>
          <p>
            <strong className="font-semibold text-[#1a2026]">Unavailable:</strong> Power grid /
            electrical lines, sewer lines, tunnels, street signs/exits/intersections,
            distribution &amp; 18-wheeler routes, and individual private hangar lease footprints
            have no single cleared federal public source yet.
          </p>
        </div>
      </section>

      <section aria-labelledby="legend-attrib-heading" className="border-t border-[#e4e1d9] pt-3">
        <h3 id="legend-attrib-heading" className="text-xs font-semibold text-[#39444f]">
          Attribution & scope
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-[#525c66]">
          County boundaries: U.S. Census Bureau, TIGER/Line. Mainline railroads &amp; freight routes:
          USDOT / BTS / FRA &amp; FHWA (NTAD). Airports: FAA / USDOT BTS NTAD. Ports &amp; shipping
          docks: U.S. Army Corps of Engineers (USACE) Navigation Data Center. All public domain.
          This viewer is not a navigation app and provides no turn-by-turn directions or live GPS
          tracking.
        </p>
      </section>
    </div>
  );
}
