import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Compass,
  Download,
  Eye,
  Lock,
  MapPin,
  Moon,
  Search,
  Sun,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {
  COLORBLIND_OPTIONS,
  VISION_OPTIONS,
  type AppPreferences,
} from '../lib/preferences';
import {QUICK_TX_CITY_NAMES, searchTxPlaces, TX_PLACES, type TxPlace} from '../lib/txPlaces';

export type StartRegionId = 'us' | 'tx' | 'dfw';
export interface StartPlaceSelection {
  label: string;
  lat: number;
  lng: number;
  zoom: number;
  zip?: string;
}

interface SetupWizardProps {
  open: boolean;
  onClose: (markDone: boolean) => void;
  preferences: AppPreferences;
  onChangePreferences: (next: AppPreferences) => void;
  rotationLocked: boolean;
  onChangeRotationLocked: (locked: boolean) => void;
  unit: 'mi' | 'km';
  onChangeUnit: (unit: 'mi' | 'km') => void;
  installedPackCount: number;
  bookmarkCount: number;
  onSelectRegion: (region: StartRegionId) => void;
  onSelectPlace?: (place: StartPlaceSelection) => void;
  onDownloadSetupBackup: () => void;
  onOpenOfflineDownloads: () => void;
}

const QUICK_TX_ZIPS: Array<{zip: string; city: string}> = [
  {zip: '75201', city: 'Dallas'},
  {zip: '76102', city: 'Fort Worth'},
  {zip: '77002', city: 'Houston'},
  {zip: '78701', city: 'Austin'},
  {zip: '78205', city: 'San Antonio'},
  {zip: '79901', city: 'El Paso'},
];

export function SetupWizard({
  open,
  onClose,
  preferences,
  onChangePreferences,
  rotationLocked,
  onChangeRotationLocked,
  unit,
  onChangeUnit,
  installedPackCount,
  bookmarkCount,
  onSelectRegion,
  onSelectPlace,
  onDownloadSetupBackup,
  onOpenOfflineDownloads,
}: SetupWizardProps) {
  const [step, setStep] = useState(0);
  const [region, setRegion] = useState<StartRegionId>('tx');
  const [searchMode, setSearchMode] = useState<'city' | 'zip'>('city');
  const [cityQuery, setCityQuery] = useState('');
  const [selectedPlace, setSelectedPlace] = useState<StartPlaceSelection | null>(null);
  const [backupDownloaded, setBackupDownloaded] = useState(false);

  const cityMatches = useMemo(
    () => searchTxPlaces(cityQuery, 6, searchMode),
    [cityQuery, searchMode],
  );
  const quickCities = useMemo(
    () =>
      QUICK_TX_CITY_NAMES.map((name) => TX_PLACES.find((p) => p.city === name)).filter(
        (p): p is TxPlace => Boolean(p),
      ),
    [],
  );

  if (!open) return null;

  const totalSteps = 4;

  const applyTxPlace = (place: TxPlace, matchedZip?: string) => {
    const selection: StartPlaceSelection = {
      label: matchedZip ? `${place.city}, TX ${matchedZip}` : `${place.city}, TX`,
      lat: place.lat,
      lng: place.lng,
      zoom: place.zoom,
      zip: matchedZip,
    };
    setSelectedPlace(selection);
    setCityQuery(matchedZip ? matchedZip : place.city);
    setRegion('tx');
    onSelectPlace?.(selection);
  };

  const handleFinish = () => {
    if (selectedPlace && onSelectPlace) {
      onSelectPlace(selectedPlace);
    } else {
      onSelectRegion(region);
    }
    onClose(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="First-time setup wizard"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18222b]/50 p-3 backdrop-blur-[2px]"
    >
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#c8c5bc] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#e4e1d9] bg-[#faf9f6] px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#1f4e5f]">
              First-time setup · Step {step + 1} of {totalSteps}
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-[#1a2026]">
              {step === 0
                ? 'Choose your starting map view'
                : step === 1
                  ? 'Set display & vision comfort'
                  : step === 2
                    ? 'Tune map controls & pointers'
                    : 'Save setup & offline downloads'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onClose(true)}
            aria-label="Skip and close setup wizard"
            className="-mr-1 -mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#525c66] hover:bg-[#eceae3] hover:text-[#1a2026]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Step progress bar */}
        <div className="grid grid-cols-4 gap-1 bg-[#f4f3ef] px-5 py-2" aria-hidden="true">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-[#1f4e5f]' : 'bg-[#d4d1c9]'
              }`}
            />
          ))}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          {step === 0 && (
            <>
              <p className="leading-relaxed text-[#525c66]">
                Welcome to <strong className="font-semibold text-[#1a2026]">pip pipe maps</strong>.
                All public-domain layers work offline with zero external map tiles. Search by{' '}
                <strong className="font-semibold text-[#1a2026]">city</strong> or{' '}
                <strong className="font-semibold text-[#1a2026]">ZIP code</strong> to pick your
                starting view:
              </p>

              {/* City vs ZIP code radio selector for offline starting search */}
              <div className="space-y-2.5 rounded-xl border border-[#d4d1c9] bg-[#faf9f6] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1a2026]">
                    <MapPin className="h-3.5 w-3.5 text-[#1f4e5f]" aria-hidden="true" />
                    Search starting location
                  </p>
                  {selectedPlace && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlace(null);
                        setCityQuery('');
                      }}
                      className="text-[10.5px] font-semibold text-[#1f4e5f] underline underline-offset-2"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <fieldset className="grid grid-cols-2 gap-2">
                  <legend className="sr-only">Search by city or ZIP code</legend>
                  {(
                    [
                      {id: 'city', label: 'City'},
                      {id: 'zip', label: 'ZIP code'},
                    ] as const
                  ).map((opt) => {
                    const active = searchMode === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className={`flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#173c4a]'
                            : 'border-[#c8c5bc] bg-white text-[#39444f] hover:bg-[#f4f3ef]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="wizard-search-mode"
                          value={opt.id}
                          checked={active}
                          onChange={() => {
                            setSearchMode(opt.id);
                            setCityQuery('');
                            setSelectedPlace(null);
                          }}
                          className="h-3.5 w-3.5 accent-[#1f4e5f]"
                        />
                        {opt.label}
                      </label>
                    );
                  })}
                </fieldset>

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#737c85]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    inputMode={searchMode === 'zip' ? 'numeric' : 'text'}
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder={
                      searchMode === 'zip'
                        ? 'Enter 3–5 digit ZIP (e.g., 75201, 78701, 77002)'
                        : 'Enter city or county (e.g., Austin, Plano, Dallas)'
                    }
                    aria-label={
                      searchMode === 'zip' ? 'Search by ZIP code' : 'Search by city or county'
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#c8c5bc] bg-white pl-8 pr-3 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:outline-none"
                  />
                </div>

                {cityQuery.trim().length > 0 && (
                  <div className="space-y-1">
                    {cityMatches.length === 0 ? (
                      <p className="px-1 py-1 text-[10.5px] text-[#525c66]">
                        {searchMode === 'zip'
                          ? 'No matching ZIP code in the offline list — try digits like 75201, 770, or 787.'
                          : 'No matching city or county in the offline list — try Dallas, Austin, Houston, or Plano.'}
                      </p>
                    ) : (
                      cityMatches.map(({place, matchedZip}) => {
                        const isPicked =
                          selectedPlace?.lat === place.lat && selectedPlace?.lng === place.lng;
                        return (
                          <button
                            key={`${place.city}-${matchedZip ?? 'city'}`}
                            type="button"
                            onClick={() => applyTxPlace(place, matchedZip)}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                              isPicked
                                ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#173c4a]'
                                : 'border-[#e4e1d9] bg-white text-[#1a2026] hover:bg-[#eef4f6]'
                            }`}
                          >
                            <span className="truncate font-semibold">
                              {place.city}, TX
                              {matchedZip ? ` · ${matchedZip}` : ''}
                            </span>
                            <span className="shrink-0 text-[10px] text-[#525c66]">
                              {place.county} Co.
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                {searchMode === 'city' ? (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {quickCities.map((place) => {
                      const isPicked =
                        selectedPlace?.lat === place.lat && selectedPlace?.lng === place.lng;
                      return (
                        <button
                          key={place.city}
                          type="button"
                          onClick={() => applyTxPlace(place)}
                          className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                            isPicked
                              ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                              : 'border-[#d4d1c9] bg-white text-[#1f4e5f] hover:bg-[#eef4f6]'
                          }`}
                        >
                          {place.city}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {QUICK_TX_ZIPS.map((item) => {
                      const match = TX_PLACES.find((p) => p.city === item.city);
                      if (!match) return null;
                      const isPicked = selectedPlace?.zip === item.zip;
                      return (
                        <button
                          key={item.zip}
                          type="button"
                          onClick={() => applyTxPlace(match, item.zip)}
                          className={`rounded-lg border px-2 py-1 font-mono text-[10.5px] font-semibold transition-colors ${
                            isPicked
                              ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                              : 'border-[#d4d1c9] bg-white text-[#1f4e5f] hover:bg-[#eef4f6]'
                          }`}
                        >
                          {item.zip}
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedPlace && (
                  <p className="text-[10.5px] font-medium text-[#173c4a]">
                    Selected start: <strong>{selectedPlace.label}</strong> (
                    <span className="font-mono tabular-nums">
                      {selectedPlace.lat.toFixed(4)}, {selectedPlace.lng.toFixed(4)}
                    </span>
                    )
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setRegion('us');
                  setSelectedPlace(null);
                  onSelectRegion('us');
                }}
                aria-pressed={region === 'us' && !selectedPlace}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                  region === 'us' && !selectedPlace
                    ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#173c4a]'
                    : 'border-[#d4d1c9] bg-white text-[#1a2026] hover:bg-[#faf9f6]'
                }`}
              >
                <div>
                  <p className="text-xs font-semibold">Or start zoomed out to United States</p>
                  <p className="mt-0.5 text-[10.5px] text-[#525c66]">
                    All 3,144 counties, rail, freight, airports, ports &amp; docks
                  </p>
                </div>
                <span
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    region === 'us' && !selectedPlace
                      ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                      : 'border-[#c8c5bc] bg-white'
                  }`}
                >
                  {region === 'us' && !selectedPlace && <Check className="h-3 w-3" aria-hidden="true" />}
                </span>
              </button>

              <div className="rounded-xl border border-[#e4e1d9] bg-[#faf9f6] px-3.5 py-2.5 text-[11px] text-[#39444f]">
                <strong className="font-semibold text-[#1a2026]">{installedPackCount}</strong>{' '}
                offline pack{installedPackCount === 1 ? '' : 's'} verified locally (counties,
                railroads, freight, airports, ports &amp; docks auto-install on first load).
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#39444f]">Theme</p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {id: 'light', label: 'Light paper', icon: Sun},
                      {id: 'dark', label: 'Dark night', icon: Moon},
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    const active = preferences.theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onChangePreferences({...preferences, theme: t.id})}
                        aria-pressed={active}
                        className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#173c4a]'
                            : 'border-[#d4d1c9] bg-white text-[#1a2026] hover:bg-[#faf9f6]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#39444f]">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Vision intensity
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {VISION_OPTIONS.map((v) => {
                    const active = preferences.visionMode === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => onChangePreferences({...preferences, visionMode: v.id})}
                        aria-pressed={active}
                        className={`min-h-[40px] rounded-xl border px-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#173c4a]'
                            : 'border-[#d4d1c9] bg-white text-[#1a2026] hover:bg-[#faf9f6]'
                        }`}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#39444f]">Color palette / colorblind mode</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLORBLIND_OPTIONS.map((cb) => {
                    const active = preferences.colorblindMode === cb.id;
                    return (
                      <button
                        key={cb.id}
                        type="button"
                        onClick={() => onChangePreferences({...preferences, colorblindMode: cb.id})}
                        aria-pressed={active}
                        className={`min-h-[38px] rounded-xl border px-2.5 text-left text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#173c4a]'
                            : 'border-[#d4d1c9] bg-white text-[#1a2026] hover:bg-[#faf9f6]'
                        }`}
                      >
                        {cb.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-[10.5px] leading-snug text-[#525c66]">
                Changes preview live on the map. You can also customize individual colors or save
                named profiles anytime in Settings.
              </p>
            </>
          )}

          {step === 2 && (
            <>
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#39444f]">
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  Map rotation &amp; feel
                </p>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeRotationLocked(true)}
                    aria-pressed={rotationLocked}
                    className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left ${
                      rotationLocked
                        ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#173c4a]'
                        : 'border-[#d4d1c9] bg-white text-[#1a2026] hover:bg-[#faf9f6]'
                    }`}
                  >
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Steady / North-locked (Recommended)</p>
                      <p className="mt-0.5 text-[11px] text-[#525c66]">
                        Prevents accidental twisting while panning or tapping counties and pins.
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeRotationLocked(false)}
                    aria-pressed={!rotationLocked}
                    className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left ${
                      !rotationLocked
                        ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#173c4a]'
                        : 'border-[#d4d1c9] bg-white text-[#1a2026] hover:bg-[#faf9f6]'
                    }`}
                  >
                    <Unlock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Free rotate</p>
                      <p className="mt-0.5 text-[11px] text-[#525c66]">
                        Right-drag or two-finger twist to rotate the map freely.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#39444f]">Distance units</p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {id: 'mi', label: 'Miles (mi)'},
                      {id: 'km', label: 'Kilometers (km)'},
                    ] as const
                  ).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => onChangeUnit(u.id)}
                      aria-pressed={unit === u.id}
                      className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                        unit === u.id
                          ? 'border-[#1f4e5f] bg-[#eef4f6] text-[#173c4a]'
                          : 'border-[#d4d1c9] bg-white text-[#1a2026] hover:bg-[#faf9f6]'
                      }`}
                    >
                      {u.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#e4e1d9] bg-[#faf9f6] p-3 text-[11px] text-[#39444f]">
                <p className="flex items-start gap-2">
                  <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
                  <span>
                    The fixed <strong className="font-semibold text-[#1a2026]">center crosshair</strong>{' '}
                    reads exact Lat/Lng as you scroll — use{' '}
                    <strong className="font-semibold text-[#1a2026]">Tools</strong> anytime to pick a
                    tap pointer, toggle the crosshair, or switch rotation lock.
                  </span>
                </p>
                <p className="flex items-start gap-2">
                  <Bookmark className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1f4e5f]" aria-hidden="true" />
                  <span>
                    Tap <strong className="font-semibold text-[#1a2026]">Save</strong> on any
                    county, port, dock, airport, or coordinate to bookmark it long-term on this device.
                  </span>
                </p>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="space-y-2 rounded-xl border border-[#e4e1d9] bg-[#faf9f6] p-3.5 text-[11.5px]">
                <p className="font-semibold text-[#1a2026]">Your setup summary</p>
                <ul className="space-y-1 text-[#39444f]">
                  <li>
                    <span className="text-[#525c66]">Starting view:</span>{' '}
                    <strong>
                      {selectedPlace
                        ? selectedPlace.label
                        : region === 'us'
                          ? 'United States'
                          : 'Default view'}
                    </strong>
                  </li>
                  <li>
                    <span className="text-[#525c66]">Display:</span>{' '}
                    <strong className="capitalize">{preferences.theme}</strong> ·{' '}
                    <strong className="capitalize">{preferences.visionMode}</strong> ·{' '}
                    <strong>{preferences.colorblindMode}</strong>
                  </li>
                  <li>
                    <span className="text-[#525c66]">Controls:</span>{' '}
                    <strong>{rotationLocked ? 'Steady / North-locked' : 'Free rotate'}</strong> ·{' '}
                    <strong>{unit.toUpperCase()}</strong>
                  </li>
                  <li>
                    <span className="text-[#525c66]">Saved bookmarks:</span>{' '}
                    <strong>{bookmarkCount}</strong>
                  </li>
                </ul>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#39444f]">
                  Download options for after setup
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onDownloadSetupBackup();
                    setBackupDownloaded(true);
                  }}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#1f4e5f] px-4 text-xs font-semibold text-white hover:bg-[#173c4a]"
                >
                  {backupDownloaded ? (
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  {backupDownloaded
                    ? 'Downloaded setup backup (.json)'
                    : 'Download setup & bookmarks backup (.json)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSelectRegion(region);
                    onClose(true);
                    onOpenOfflineDownloads();
                  }}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[#1f4e5f]/35 bg-[#eef4f6] px-4 text-xs font-semibold text-[#173c4a] hover:bg-[#e1ecef]"
                >
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Open offline map downloads (PNG / GeoJSON / Bundle)
                </button>
              </div>

              <p className="text-[10.5px] leading-snug text-[#525c66]">
                You can re-run this wizard or download a fresh backup anytime from Settings or the
                Downloads button on the map.
              </p>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[#e4e1d9] bg-[#faf9f6] px-5 py-3">
          <button
            type="button"
            onClick={() => (step === 0 ? onClose(true) : setStep((s) => s - 1))}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#c8c5bc] bg-white px-3.5 text-xs font-semibold text-[#1a2026] hover:bg-[#f4f3ef]"
          >
            {step === 0 ? (
              'Skip for now'
            ) : (
              <>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </>
            )}
          </button>

          {step < totalSteps - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1f4e5f] px-4 text-xs font-semibold text-white hover:bg-[#173c4a]"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1f4e5f] px-4 text-xs font-semibold text-white hover:bg-[#173c4a]"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Finish setup
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
