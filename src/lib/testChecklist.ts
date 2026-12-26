import type {TestStepItem} from './types';

export const STORAGE_KEY_TESTS = 'ntx-map:test-results:v1';

export const BROWSER_TEST_STEPS: TestStepItem[] = [
  {
    id: 'render-alignment',
    category: 'Rendering',
    title: 'Three counties & rail alignment',
    instruction:
      'Open the map at default zoom. Confirm Collin, Dallas, and Tarrant county polygons appear with crisp rail corridors inside their borders and zero stray features outside.',
    expected: '3 county polygons and 652 rail segments align cleanly with Census attribution visible.',
  },
  {
    id: 'layer-toggles',
    category: 'Controls',
    title: 'Layer toggles, Show all & Hide all',
    instruction:
      'Uncheck Train tracks, then County lines. Confirm both disappear immediately. Tap Show all and Hide all, then reload the page with Train tracks off.',
    expected: 'Cleared layers toggle cleanly; visibility choices persist after reload; gated layers stay disabled.',
  },
  {
    id: 'inspector',
    category: 'Inspector',
    title: 'Tap feature inspector & Escape key',
    instruction:
      'Tap a county interior and then a rail corridor. Verify the inspector shows Census fields (GEOID, area, MTFCC, counties). Press Escape or close button.',
    expected: 'Inspector displays real attributes with source attribution and closes cleanly.',
  },
  {
    id: 'legend',
    category: 'Legend',
    title: 'Legend matches rendered symbols',
    instruction:
      'Open the Legend tab and compare each swatch against the map canvas.',
    expected: 'County fill/stroke and rail line swatches match the visible map; non-cleared groups are noted as not drawn.',
  },
  {
    id: 'pack-install-delete',
    category: 'Packs',
    title: 'Verify, delete & reinstall packs',
    instruction:
      'Open the Packs tab. Review the SHA-256 and packHash receipt for core-ntx. Delete the pack (map clears), then reinstall either the raw pack or the .gz pack.',
    expected: 'Delete removes cached geometry; reinstall re-verifies SHA-256, packHash, and .gz decompression before drawing.',
  },
  {
    id: 'clearance-gate',
    category: 'Margins',
    title: 'Clearance gating & size limits',
    instruction:
      'Confirm TxDOT blocked layers (bridges, highway construction, overpasses), terms-pending layers (zoning, floodplains, DART, low clearance, major roads), and unavailable utilities cannot be toggled ON.',
    expected: 'Non-cleared layers stay un-drawable even if included in an imported pack manifest.',
  },
  {
    id: 'offline-airplane',
    category: 'Offline',
    title: 'Offline start & airplane mode',
    instruction:
      'Load once over HTTPS/localhost so the service worker activates. Enable airplane mode, force-close the app, and reopen from the home screen or browser.',
    expected: 'App shell, MapLibre bundle, icons, and installed packs load with zero network errors.',
  },
  {
    id: 'persistent-storage',
    category: 'Storage',
    title: 'Mobile persistent storage',
    instruction:
      'Open the Packs tab and check the storage summary. Tap Request persistent storage and confirm saved pack metadata survives closing the browser.',
    expected: 'Local pack state survives session end; storage estimate updates cleanly.',
  },
  {
    id: 'a11y-contrast',
    category: 'Accessibility',
    title: 'Keyboard, screen reader & contrast',
    instruction:
      'Navigate controls with Tab/Shift+Tab or TalkBack. Verify visible focus outlines, >= 44px touch targets on mobile, and readable daylight contrast.',
    expected: 'Every control is reachable, labeled, single-line, and legible outdoors without hue-only meaning.',
  },
];
