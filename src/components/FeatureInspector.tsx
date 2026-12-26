import {Bookmark, Building2, Check, CircleDot, Copy, Crosshair, ExternalLink, MapPin, X, Zap} from 'lucide-react';
import {useEffect, useState} from 'react';
import {copyTextToClipboard} from '../lib/clipboard';
import {formatCoordDD, formatCoordDMS} from '../lib/coords';
import {getCountyBriefLinks, getCountyCenterCoords} from '../lib/countyLinks';
import {sqMetersToSqMiles} from '../lib/packEngine';
import type {InspectedFeature} from '../lib/types';

interface FeatureInspectorProps {
  feature: InspectedFeature;
  onClose: () => void;
  onDeleteFieldNote?: (noteId: string) => void;
  onRecenterCounty?: (geoid: string) => void;
  onPinCoords?: (lng: number, lat: number) => void;
  onRadiusCoords?: (lng: number, lat: number) => void;
  isBookmarked?: boolean;
  onToggleBookmark?: (feature: InspectedFeature) => void;
}

const MTFCC_LABELS: Record<string, string> = {
  G4020: 'County or equivalent feature',
  R1011: 'Railroad feature (main, spur, or yard)',
};

export function FeatureInspector({
  feature,
  onClose,
  onDeleteFieldNote,
  onRecenterCounty,
  onPinCoords,
  onRadiusCoords,
  isBookmarked = false,
  onToggleBookmark,
}: FeatureInspectorProps) {
  const [copiedCoords, setCopiedCoords] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const p = feature.properties;
  const rows: Array<{label: string; value: string; mono?: boolean}> = [];
  const isCounty = feature.layerId === 'county_lines';
  const countyLinks = isCounty ? getCountyBriefLinks(p) : null;
  const countyCenter = isCounty ? getCountyCenterCoords(p) : null;
  const countyGeoid = isCounty ? String(p.GEOID ?? '') : '';

  if (feature.layerId === 'county_lines') {
    if (countyLinks?.stateName) {
      rows.push({
        label: 'State',
        value: countyLinks.stateAbbr
          ? `${countyLinks.stateName} (${countyLinks.stateAbbr})`
          : countyLinks.stateName,
      });
    }
    if (p.GEOID) rows.push({label: 'GEOID (FIPS)', value: String(p.GEOID), mono: true});
    const landSqMi = sqMetersToSqMiles(p.AREALAND);
    if (landSqMi) rows.push({label: 'Land area', value: `${landSqMi} sq mi`, mono: true});
    const waterSqMi = sqMetersToSqMiles(p.AREAWATER);
    if (waterSqMi) rows.push({label: 'Water area', value: `${waterSqMi} sq mi`, mono: true});
    if (countyCenter) {
      rows.push({
        label: 'Lat / Lng (DD)',
        value: formatCoordDD(countyCenter.lat, countyCenter.lng, 5),
        mono: true,
      });
      rows.push({
        label: 'DMS',
        value: formatCoordDMS(countyCenter.lat, countyCenter.lng),
        mono: true,
      });
    }
    if (p.MTFCC) {
      const code = String(p.MTFCC);
      rows.push({
        label: 'Census MTFCC',
        value: MTFCC_LABELS[code] ? `${code} · ${MTFCC_LABELS[code]}` : code,
        mono: true,
      });
    }
  } else if (feature.layerId === 'train_tracks') {
    const name = p.NAME && String(p.NAME).trim() ? String(p.NAME) : 'Unnamed rail segment';
    rows.push({label: 'Line name', value: name});
    if (p.OWNER) rows.push({label: 'Operator / owner', value: String(p.OWNER)});
    if (p.STATE) rows.push({label: 'State', value: String(p.STATE)});
    if (p.COUNTIES) rows.push({label: 'County', value: String(p.COUNTIES)});
    if (p.MILES !== undefined && p.MILES !== null) {
      rows.push({label: 'Segment length', value: `${String(p.MILES)} mi`, mono: true});
    }
    if (p.TRACKS !== undefined && p.TRACKS !== null) {
      rows.push({label: 'Tracks', value: String(p.TRACKS), mono: true});
    }
    if (p.STRACNET) rows.push({label: 'STRACNET', value: String(p.STRACNET), mono: true});
    if (p.PASSNGR) rows.push({label: 'Passenger code', value: String(p.PASSNGR), mono: true});
    if (p.OID !== undefined && p.OID !== null) {
      rows.push({label: 'Rail ID', value: String(p.OID), mono: true});
    }
    if (p.MTFCC) {
      const code = String(p.MTFCC);
      rows.push({
        label: 'Census MTFCC',
        value: MTFCC_LABELS[code] ? `${code} · ${MTFCC_LABELS[code]}` : code,
        mono: true,
      });
    }
    rows.push({label: 'Geometry', value: feature.geometryType});
  } else if (feature.layerId === 'freight_routes') {
    const sign = typeof p.SIGN1 === 'string' && p.SIGN1.trim() ? p.SIGN1.trim() : '';
    const lname = typeof p.LNAME === 'string' && p.LNAME.trim() ? p.LNAME.trim() : '';
    const label = sign || lname || 'Freight corridor';
    rows.push({label: 'Route', value: label});
    if (p.ST_NAME) rows.push({label: 'State', value: String(p.ST_NAME)});
    if (p.COUNTIES) rows.push({label: 'County', value: String(p.COUNTIES)});
    if (p.NHFN_CODE) rows.push({label: 'NHFN code', value: String(p.NHFN_CODE), mono: true});
    if (p.LENGTH !== null && p.LENGTH !== undefined) {
      rows.push({label: 'Segment length', value: `${String(p.LENGTH)} mi`, mono: true});
    }
    if (p.VERSION) rows.push({label: 'Dataset version', value: String(p.VERSION), mono: true});
    if (p.OBJECTID !== undefined && p.OBJECTID !== null) {
      rows.push({label: 'FHWA OBJECTID', value: String(p.OBJECTID), mono: true});
    }
  } else if (feature.layerId === 'airports') {
    if (p.ID) rows.push({label: 'FAA ID', value: String(p.ID), mono: true});
    if (p.ICAO) rows.push({label: 'ICAO', value: String(p.ICAO), mono: true});
    if (p.TYPE) rows.push({label: 'Facility type', value: String(p.TYPE)});
    if (p.USE) rows.push({label: 'Access / use', value: String(p.USE)});
    if (p.OWN) rows.push({label: 'Ownership', value: String(p.OWN)});
    if (p.CITY || p.ST) {
      rows.push({label: 'Location', value: [p.CITY, p.ST].filter(Boolean).join(', ')});
    }
    if (p.CNTY) rows.push({label: 'County', value: String(p.CNTY)});
    if (p.ELEV_FT !== undefined && p.ELEV_FT !== null) {
      rows.push({label: 'Elevation', value: `${Number(p.ELEV_FT).toLocaleString()} ft`, mono: true});
    }
    if (p.TWR) rows.push({label: 'Control tower', value: String(p.TWR), mono: true});
    if (p.FUEL) rows.push({label: 'Fuel types', value: String(p.FUEL), mono: true});
    rows.push({
      label: 'Transient hangar storage',
      value: p.HANGAR === 'Yes' ? 'Yes (reported to FAA)' : 'Not listed',
    });
    if (p.TIEDOWN === 'Yes') rows.push({label: 'Transient tie-downs', value: 'Yes'});
  } else if (feature.layerId === 'harbors') {
    if (p.RANK !== undefined && p.RANK !== null) {
      rows.push({label: 'U.S. tonnage rank', value: `#${String(p.RANK)}`, mono: true});
    }
    if (p.PORT) rows.push({label: 'USACE port code', value: String(p.PORT), mono: true});
    if (p.TYPE) rows.push({label: 'Port type', value: String(p.TYPE)});
    const fmtTons = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? `${n.toLocaleString()} short tons` : null;
    };
    const total = fmtTons(p.TOTAL);
    const dom = fmtTons(p.DOM);
    const foreign = fmtTons(p.FOR);
    const imp = fmtTons(p.IMP);
    const exp = fmtTons(p.EXP);
    if (total) rows.push({label: 'Total tonnage', value: total, mono: true});
    if (dom) rows.push({label: 'Domestic', value: dom, mono: true});
    if (foreign) rows.push({label: 'Foreign', value: foreign, mono: true});
    if (imp) rows.push({label: 'Imports', value: imp, mono: true});
    if (exp) rows.push({label: 'Exports', value: exp, mono: true});
  } else if (feature.layerId === 'shipping_docks') {
    if (p.TYPE) rows.push({label: 'Facility type', value: String(p.TYPE)});
    if (p.CITY || p.ST) {
      rows.push({label: 'Location', value: [p.CITY, p.ST].filter(Boolean).join(', ')});
    }
    if (p.WTWY) rows.push({label: 'Waterway', value: String(p.WTWY)});
    if (p.PORT) rows.push({label: 'Port', value: String(p.PORT)});
    if (p.PURP) rows.push({label: 'Purpose', value: String(p.PURP)});
    if (p.DEPTH) rows.push({label: 'Max depth', value: String(p.DEPTH), mono: true});
    if (p.BERTH) rows.push({label: 'Berthing total', value: String(p.BERTH), mono: true});
    if (p.OP) rows.push({label: 'Operator', value: String(p.OP)});
    if (p.OWN) rows.push({label: 'Owner', value: String(p.OWN)});
    if (p.RAIL) rows.push({label: 'Rail link', value: String(p.RAIL)});
    if (p.HWY) rows.push({label: 'Highway link', value: String(p.HWY)});
    if (p.STATUS) rows.push({label: 'Record status', value: String(p.STATUS)});
  } else if (feature.layerId === 'field_notes') {
    if (p.categoryLabel) rows.push({label: 'Category', value: String(p.categoryLabel)});
    if (p.zoningCode) rows.push({label: 'Zoned as', value: String(p.zoningCode), mono: true});
    if (p.clearanceHeight) rows.push({label: 'Clearance', value: String(p.clearanceHeight), mono: true});
    if (p.signCode) rows.push({label: 'Exit / sign', value: String(p.signCode)});
    if (p.body) rows.push({label: 'Note', value: String(p.body)});
    if (p.lat !== undefined && p.lng !== undefined) {
      rows.push({
        label: 'Coordinates',
        value: `${Number(p.lat).toFixed(4)}, ${Number(p.lng).toFixed(4)}`,
        mono: true,
      });
    }
  } else if (feature.layerId === 'route_overlay') {
    if (p.miles) rows.push({label: 'Straight-line total', value: `${String(p.miles)} mi`, mono: true});
    if (p.waypointCount) rows.push({label: 'Waypoints', value: String(p.waypointCount), mono: true});
    if (p.notes) rows.push({label: 'Trip notes', value: String(p.notes)});
  } else {
    for (const [k, v] of Object.entries(p)) {
      if (v !== null && v !== undefined && String(v).trim() !== '') {
        rows.push({label: k, value: String(v), mono: true});
      }
    }
  }

  const heading =
    feature.layerId === 'county_lines'
      ? `${String(p.NAME ?? 'County')}${countyLinks?.stateAbbr ? `, ${countyLinks.stateAbbr}` : ''}`
      : feature.layerId === 'freight_routes'
        ? (typeof p.SIGN1 === 'string' && p.SIGN1.trim()) ||
          (typeof p.LNAME === 'string' && p.LNAME.trim()) ||
          'FHWA freight corridor'
        : feature.layerId === 'airports'
          ? `${p.ID ? `${String(p.ID)} · ` : ''}${String(p.NAME ?? 'Aviation facility')}`
          : feature.layerId === 'harbors'
            ? String(p.NAME ?? 'Principal port')
            : feature.layerId === 'shipping_docks'
              ? String(p.NAME ?? 'Shipping dock / terminal')
              : feature.layerId === 'field_notes'
                ? String(p.title ?? 'Pinned note')
                : feature.layerId === 'route_overlay'
                  ? String(p.name ?? 'Route overlay')
                  : p.NAME && String(p.NAME).trim()
                    ? String(p.NAME)
                    : 'Rail corridor segment';

  const handleCopyCountyCoords = async () => {
    if (!countyCenter) return;
    const ok = await copyTextToClipboard(formatCoordDD(countyCenter.lat, countyCenter.lng, 5));
    if (ok) {
      setCopiedCoords(true);
      window.setTimeout(() => setCopiedCoords(false), 1600);
    }
  };

  return (
    <aside
      role="region"
      aria-label={isCounty ? 'County brief' : 'Selected feature inspector'}
      className="fixed inset-x-3 bottom-[72px] z-30 max-h-[58dvh] overflow-y-auto rounded-2xl border border-[#1f4e5f]/35 bg-white p-4 shadow-lg lg:inset-x-auto lg:bottom-5 lg:left-5 lg:max-h-[calc(100dvh-7rem)] lg:w-[348px]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#525c66]">
            {isCounty ? 'County brief' : `${feature.layerLabel} · ${feature.packName}`}
          </p>
          <h2 className="mt-0.5 truncate text-base font-semibold text-[#1a2026]">
            {heading}
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {onToggleBookmark && (
            <button
              type="button"
              onClick={() => onToggleBookmark(feature)}
              aria-pressed={isBookmarked}
              title={isBookmarked ? 'Remove from long-term bookmarks' : 'Bookmark this place'}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                isBookmarked
                  ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                  : 'border-[#c8c5bc] bg-white text-[#1f4e5f] hover:bg-[#eef4f6]'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 shrink-0 ${isBookmarked ? 'fill-current' : ''}`} aria-hidden="true" />
              <span>{isBookmarked ? 'Saved' : 'Save'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Deselect and close inspector"
            title="Deselect"
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2 text-[11px] font-semibold text-[#525c66] transition-colors hover:bg-[#f4f3ef] hover:text-[#1a2026]"
          >
            <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Deselect</span>
          </button>
        </div>
      </div>

      {/* County brief quick actions: recenter, copy coords, pin note, radius */}
      {isCounty && countyCenter && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {onRecenterCounty && countyGeoid && (
            <button
              type="button"
              onClick={() => onRecenterCounty(countyGeoid)}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#1f4e5f]/30 bg-[#eef4f6] px-2.5 text-[11px] font-semibold text-[#173c4a] hover:bg-[#e1ecef]"
            >
              <Crosshair className="h-3 w-3 shrink-0" aria-hidden="true" />
              Center
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyCountyCoords()}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
          >
            {copiedCoords ? (
              <Check className="h-3 w-3 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3 shrink-0 text-[#525c66]" aria-hidden="true" />
            )}
            {copiedCoords ? 'Copied' : 'Copy lat/lng'}
          </button>
          {onPinCoords && (
            <button
              type="button"
              onClick={() => onPinCoords(countyCenter.lng, countyCenter.lat)}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
            >
              <MapPin className="h-3 w-3 shrink-0 text-[#525c66]" aria-hidden="true" />
              Pin note
            </button>
          )}
          {onRadiusCoords && (
            <button
              type="button"
              onClick={() => onRadiusCoords(countyCenter.lng, countyCenter.lat)}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-[11px] font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
            >
              <CircleDot className="h-3 w-3 shrink-0 text-[#525c66]" aria-hidden="true" />
              Radius
            </button>
          )}
        </div>
      )}

      <dl className="mt-3 divide-y divide-[#eceae3] border-t border-[#eceae3]">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-3 py-1.5 text-xs">
            <dt className="shrink-0 text-[#525c66]">{row.label}</dt>
            <dd
              className={`min-w-0 text-right text-[#1a2026] break-words ${
                row.mono ? 'font-mono tabular-nums' : 'font-medium'
              }`}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>

      {/* Local government & utilities/providers links inside county brief */}
      {isCounty && countyLinks && (
        <div className="mt-3 space-y-1.5 border-t border-[#eceae3] pt-2.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#525c66]">
            Local systems &amp; providers
          </p>
          <div className="grid grid-cols-1 gap-1.5">
            <a
              href={countyLinks.gov.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center justify-between gap-2 rounded-xl border border-[#1f4e5f]/30 bg-[#eef4f6] px-3 text-xs font-semibold text-[#173c4a] transition-colors hover:bg-[#e1ecef]"
            >
              <span className="inline-flex min-w-0 items-center gap-2 truncate">
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{countyLinks.gov.label}</span>
              </span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
            </a>
            <a
              href={countyLinks.utilities.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center justify-between gap-2 rounded-xl border border-[#c8c5bc] bg-[#faf9f6] px-3 text-xs font-semibold text-[#1a2026] transition-colors hover:bg-[#f0eee8]"
            >
              <span className="inline-flex min-w-0 items-center gap-2 truncate">
                <Zap className="h-3.5 w-3.5 shrink-0 text-[#8f6218]" aria-hidden="true" />
                <span className="truncate">{countyLinks.utilities.label}</span>
              </span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#525c66]" aria-hidden="true" />
            </a>
          </div>
          {!countyLinks.gov.direct && (
            <p className="text-[10px] leading-snug text-[#525c66]">
              Direct county site not in offline list yet — link opens official USA.gov directory.
            </p>
          )}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-[#eceae3] pt-2">
        <p className="text-[11px] leading-snug text-[#525c66]">Source: {feature.attribution}</p>
        {feature.layerId === 'field_notes' && onDeleteFieldNote && typeof p.id === 'string' && (
          <button
            type="button"
            onClick={() => {
              onDeleteFieldNote(p.id as string);
              onClose();
            }}
            className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-[#6f2916] hover:bg-[#fdf3f0]"
          >
            Delete
          </button>
        )}
      </div>
    </aside>
  );
}
