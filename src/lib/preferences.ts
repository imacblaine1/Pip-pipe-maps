export type ThemeMode = 'light' | 'dark' | 'low_hue';
export type VisionMode = 'dull' | 'balanced' | 'bright';
export type ColorblindMode =
  | 'standard'
  | 'deuteranopia'
  | 'protanopia'
  | 'tritanopia'
  | 'achromatopsia'
  | 'custom';

export interface CustomPaletteColors {
  county: string;
  rail: string;
  freight: string;
  routeSaved: string;
  routeDraft: string;
  notePin: string;
}

export const DEFAULT_CUSTOM_PALETTE: CustomPaletteColors = {
  county: '#1f4e5f',
  rail: '#b54224',
  freight: '#8f6218',
  routeSaved: '#1f4e5f',
  routeDraft: '#b54224',
  notePin: '#2d6a4f',
};

export interface AppPreferences {
  theme: ThemeMode;
  visionMode: VisionMode;
  colorblindMode: ColorblindMode;
  customPalette: CustomPaletteColors;
  highContrastStrokes: boolean;
}

export const STORAGE_KEY_PREFERENCES = 'ntx-map:preferences:v1';

export const DEFAULT_PREFERENCES: AppPreferences = {
  theme: 'light',
  visionMode: 'balanced',
  colorblindMode: 'standard',
  customPalette: {...DEFAULT_CUSTOM_PALETTE},
  highContrastStrokes: false,
};

export interface MapPalette {
  canvasBg: string;
  graticule: string;
  countyFill: string;
  countyStroke: string;
  countyCasing: string;
  countyLabel: string;
  railLine: string;
  railTies: string;
  freightLine: string;
  routeSaved: string;
  routeDraft: string;
  notePin: string;
  selectedHighlight: string;
}

const COLORBLIND_HUES: Record<Exclude<ColorblindMode, 'custom'>, CustomPaletteColors> = {
  standard: {
    county: '#1f4e5f',
    rail: '#b54224',
    freight: '#8f6218',
    routeSaved: '#1f4e5f',
    routeDraft: '#b54224',
    notePin: '#b54224',
  },
  // Okabe-Ito-inspired distinct blue / orange / magenta (no red-green confusion)
  deuteranopia: {
    county: '#0072b2',
    rail: '#e69f00',
    freight: '#cc79a7',
    routeSaved: '#0072b2',
    routeDraft: '#d55e00',
    notePin: '#56b4e9',
  },
  protanopia: {
    county: '#0072b2',
    rail: '#f0b429',
    freight: '#8e44ad',
    routeSaved: '#009e73',
    routeDraft: '#d55e00',
    notePin: '#56b4e9',
  },
  // High-contrast blue-yellow-safe palette (avoids blue/yellow reliance)
  tritanopia: {
    county: '#009e73',
    rail: '#d62728',
    freight: '#7a1f5c',
    routeSaved: '#008080',
    routeDraft: '#e377c2',
    notePin: '#d62728',
  },
  // Luminance-differentiated monochrome (relies on brightness & dash pattern, not hue)
  achromatopsia: {
    county: '#262b30',
    rail: '#596169',
    freight: '#868e96',
    routeSaved: '#111417',
    routeDraft: '#495057',
    notePin: '#000000',
  },
};

function sanitizeHex(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

export function getMapPalette(prefs: AppPreferences): MapPalette {
  const dark = prefs.theme === 'dark';

  // Custom palette always wins when selected, even in muted themes
  if (prefs.theme === 'low_hue' && prefs.colorblindMode !== 'custom') {
    return {
      canvasBg: '#e9e9e6',
      graticule: '#d4d4d0',
      countyFill: '#dfe1df',
      countyStroke: '#4a4f54',
      countyCasing: '#f4f4f2',
      countyLabel: '#3b4045',
      railLine: '#635d59',
      railTies: '#423f3c',
      freightLine: '#726c60',
      routeSaved: '#4a4f54',
      routeDraft: '#6b635e',
      notePin: '#54585c',
      selectedHighlight: '#24272b',
    };
  }

  const hues =
    prefs.colorblindMode === 'custom'
      ? prefs.customPalette
      : COLORBLIND_HUES[prefs.colorblindMode];

  const isBright = prefs.visionMode === 'bright';
  const isDull = prefs.visionMode === 'dull';

  const canvasBg = dark
    ? isBright
      ? '#0d141c'
      : isDull
        ? '#181e24'
        : '#11171d'
    : isBright
      ? '#fbfaf6'
      : isDull
        ? '#e9e8e3'
        : '#f4f3ef';

  const countyFill = dark
    ? isBright
      ? '#162433'
      : isDull
        ? '#1f262c'
        : '#1a2631'
    : isBright
      ? '#e2edf2'
      : isDull
        ? '#e2e2de'
        : '#e7ecef';

  const shouldLighten = dark && prefs.colorblindMode !== 'custom';

  return {
    canvasBg,
    graticule: dark ? (isDull ? '#2b343d' : '#26323e') : isDull ? '#d4d3ce' : '#dcd9cf',
    countyFill,
    countyStroke: shouldLighten ? lightenForDark(hues.county) : hues.county,
    countyCasing: dark ? '#0b0f14' : '#ffffff',
    countyLabel: dark ? '#d5e4ed' : hues.county,
    railLine: shouldLighten ? lightenForDark(hues.rail) : hues.rail,
    railTies: dark ? '#f4e8dc' : prefs.colorblindMode === 'achromatopsia' ? '#111417' : '#6f2916',
    freightLine: shouldLighten ? lightenForDark(hues.freight) : hues.freight,
    routeSaved: shouldLighten ? lightenForDark(hues.routeSaved) : hues.routeSaved,
    routeDraft: shouldLighten ? lightenForDark(hues.routeDraft) : hues.routeDraft,
    notePin: shouldLighten ? lightenForDark(hues.notePin) : hues.notePin,
    selectedHighlight: dark ? '#f7fafc' : '#18222b',
  };
}

function lightenForDark(hex: string): string {
  const map: Record<string, string> = {
    '#1f4e5f': '#6ec1db',
    '#b54224': '#ff8666',
    '#8f6218': '#f2be63',
    '#0072b2': '#66b8f2',
    '#e69f00': '#ffc64d',
    '#cc79a7': '#f0a6d0',
    '#d55e00': '#ff944d',
    '#56b4e9': '#8fd3ff',
    '#f0b429': '#ffd266',
    '#8e44ad': '#cc99e6',
    '#009e73': '#5cd6b3',
    '#d62728': '#ff6f70',
    '#7a1f5c': '#e688c2',
    '#008080': '#66d1d1',
    '#e377c2': '#f5a9dc',
    '#262b30': '#d0d7de',
    '#596169': '#a8b2bd',
    '#868e96': '#7c8691',
    '#111417': '#f0f4f8',
    '#495057': '#b8c2cc',
    '#000000': '#ffffff',
  };
  return map[hex.toLowerCase()] ?? hex;
}

export function loadPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PREFERENCES);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    const rawCustom = (parsed.customPalette ?? {}) as Partial<CustomPaletteColors>;
    return {
      theme:
        parsed.theme === 'dark' || parsed.theme === 'low_hue' ? parsed.theme : 'light',
      visionMode:
        parsed.visionMode === 'dull' || parsed.visionMode === 'bright'
          ? parsed.visionMode
          : 'balanced',
      colorblindMode:
        parsed.colorblindMode === 'deuteranopia' ||
        parsed.colorblindMode === 'protanopia' ||
        parsed.colorblindMode === 'tritanopia' ||
        parsed.colorblindMode === 'achromatopsia' ||
        parsed.colorblindMode === 'custom'
          ? parsed.colorblindMode
          : 'standard',
      customPalette: {
        county: sanitizeHex(rawCustom.county, DEFAULT_CUSTOM_PALETTE.county),
        rail: sanitizeHex(rawCustom.rail, DEFAULT_CUSTOM_PALETTE.rail),
        freight: sanitizeHex(rawCustom.freight, DEFAULT_CUSTOM_PALETTE.freight),
        routeSaved: sanitizeHex(rawCustom.routeSaved, DEFAULT_CUSTOM_PALETTE.routeSaved),
        routeDraft: sanitizeHex(rawCustom.routeDraft, DEFAULT_CUSTOM_PALETTE.routeDraft),
        notePin: sanitizeHex(rawCustom.notePin, DEFAULT_CUSTOM_PALETTE.notePin),
      },
      highContrastStrokes: Boolean(parsed.highContrastStrokes),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY_PREFERENCES, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues
  }
}

export function applyPreferencesToDocument(prefs: AppPreferences): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = prefs.theme;
  document.documentElement.dataset.vision = prefs.visionMode;
  document.documentElement.dataset.colorblind = prefs.colorblindMode;
  document.documentElement.dataset.contrast = prefs.highContrastStrokes ? 'high' : 'normal';
}

export const VISION_OPTIONS: Array<{
  id: VisionMode;
  label: string;
  description: string;
}> = [
  {
    id: 'dull',
    label: 'Dull',
    description: 'Soft, low-glare saturation for eye comfort & dim rooms.',
  },
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'Clean drafting-paper clarity for everyday viewing.',
  },
  {
    id: 'bright',
    label: 'Bright',
    description: 'Vivid contrast & brightness tuned for outdoor sunlight.',
  },
];

export const COLORBLIND_OPTIONS: Array<{
  id: ColorblindMode;
  label: string;
  description: string;
  swatches: [string, string, string];
}> = [
  {
    id: 'standard',
    label: 'Standard',
    description: 'Drafting slate, rust-red rail, and amber freight corridors.',
    swatches: ['#1f4e5f', '#b54224', '#8f6218'],
  },
  {
    id: 'deuteranopia',
    label: 'Deuteranopia (red-green)',
    description: 'Okabe-Ito blue, amber, and magenta with dashed freight.',
    swatches: ['#0072b2', '#e69f00', '#cc79a7'],
  },
  {
    id: 'protanopia',
    label: 'Protanopia (red-weak)',
    description: 'Blue, gold, and violet tuned for low red sensitivity.',
    swatches: ['#0072b2', '#f0b429', '#8e44ad'],
  },
  {
    id: 'tritanopia',
    label: 'Tritanopia (blue-yellow)',
    description: 'Teal, crimson, and plum avoiding blue-yellow contrast.',
    swatches: ['#009e73', '#d62728', '#7a1f5c'],
  },
  {
    id: 'achromatopsia',
    label: 'Monochrome (high contrast)',
    description: 'Distinct light-to-dark gray tones plus dash patterns.',
    swatches: ['#262b30', '#596169', '#868e96'],
  },
  {
    id: 'custom',
    label: 'Custom palette',
    description: 'Pick your own exact colors for every map layer.',
    swatches: ['#1f4e5f', '#b54224', '#2d6a4f'],
  },
];

export interface DisplayProfile {
  id: string;
  name: string;
  preferences: AppPreferences;
  createdAt: number;
  builtIn?: boolean;
}

export const STORAGE_KEY_DISPLAY_PROFILES = 'ntx-map:display-profiles:v1';

export const BUILT_IN_DISPLAY_PROFILES: DisplayProfile[] = [
  {
    id: 'builtin-daylight',
    name: 'Daylight Field',
    builtIn: true,
    createdAt: 0,
    preferences: {
      theme: 'light',
      visionMode: 'bright',
      colorblindMode: 'standard',
      customPalette: {...DEFAULT_CUSTOM_PALETTE},
      highContrastStrokes: true,
    },
  },
  {
    id: 'builtin-night',
    name: 'Night Driving',
    builtIn: true,
    createdAt: 0,
    preferences: {
      theme: 'dark',
      visionMode: 'dull',
      colorblindMode: 'standard',
      customPalette: {...DEFAULT_CUSTOM_PALETTE},
      highContrastStrokes: false,
    },
  },
  {
    id: 'builtin-calm',
    name: 'Calm Low-Hue',
    builtIn: true,
    createdAt: 0,
    preferences: {
      theme: 'low_hue',
      visionMode: 'dull',
      colorblindMode: 'standard',
      customPalette: {...DEFAULT_CUSTOM_PALETTE},
      highContrastStrokes: false,
    },
  },
  {
    id: 'builtin-mono',
    name: 'Mono High-Contrast',
    builtIn: true,
    createdAt: 0,
    preferences: {
      theme: 'light',
      visionMode: 'bright',
      colorblindMode: 'achromatopsia',
      customPalette: {...DEFAULT_CUSTOM_PALETTE},
      highContrastStrokes: true,
    },
  },
];

export function sanitizePreferences(raw: unknown): AppPreferences {
  if (!raw || typeof raw !== 'object') return DEFAULT_PREFERENCES;
  const parsed = raw as Partial<AppPreferences>;
  const rawCustom = (parsed.customPalette ?? {}) as Partial<CustomPaletteColors>;
  return {
    theme:
      parsed.theme === 'dark' || parsed.theme === 'low_hue' ? parsed.theme : 'light',
    visionMode:
      parsed.visionMode === 'dull' || parsed.visionMode === 'bright'
        ? parsed.visionMode
        : 'balanced',
    colorblindMode:
      parsed.colorblindMode === 'deuteranopia' ||
      parsed.colorblindMode === 'protanopia' ||
      parsed.colorblindMode === 'tritanopia' ||
      parsed.colorblindMode === 'achromatopsia' ||
      parsed.colorblindMode === 'custom'
        ? parsed.colorblindMode
        : 'standard',
    customPalette: {
      county: sanitizeHex(rawCustom.county, DEFAULT_CUSTOM_PALETTE.county),
      rail: sanitizeHex(rawCustom.rail, DEFAULT_CUSTOM_PALETTE.rail),
      freight: sanitizeHex(rawCustom.freight, DEFAULT_CUSTOM_PALETTE.freight),
      routeSaved: sanitizeHex(rawCustom.routeSaved, DEFAULT_CUSTOM_PALETTE.routeSaved),
      routeDraft: sanitizeHex(rawCustom.routeDraft, DEFAULT_CUSTOM_PALETTE.routeDraft),
      notePin: sanitizeHex(rawCustom.notePin, DEFAULT_CUSTOM_PALETTE.notePin),
    },
    highContrastStrokes: Boolean(parsed.highContrastStrokes),
  };
}

export function loadDisplayProfiles(): DisplayProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DISPLAY_PROFILES);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => ({
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id.trim().slice(0, 64)
            : `profile-${Date.now()}-${idx}`,
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim().slice(0, 48)
            : `Profile ${idx + 1}`,
        preferences: sanitizePreferences(item.preferences),
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      }))
      .slice(0, 30);
  } catch {
    return [];
  }
}

export function saveDisplayProfiles(profiles: DisplayProfile[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_DISPLAY_PROFILES, JSON.stringify(profiles.slice(0, 30)));
  } catch {
    // Ignore storage quota issues
  }
}

export function exportDisplayProfilesJson(
  profiles: DisplayProfile[],
  activePreferences: AppPreferences,
): string {
  return JSON.stringify(
    {
      format: 'pip-pipe-display-profiles',
      version: 1,
      exportedAt: new Date().toISOString(),
      activePreferences,
      profiles: profiles.map((p) => ({
        id: p.id,
        name: p.name,
        preferences: p.preferences,
        createdAt: p.createdAt,
      })),
    },
    null,
    2,
  );
}

export function parseImportedDisplayProfilesJson(text: string): {
  profiles: DisplayProfile[];
  activePreferences?: AppPreferences;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('File is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Expected a JSON object.');
  }
  const obj = parsed as Record<string, unknown>;
  const imported: DisplayProfile[] = [];

  if (Array.isArray(obj.profiles)) {
    for (let i = 0; i < obj.profiles.length && i < 30; i += 1) {
      const entry = obj.profiles[i];
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      imported.push({
        id: `imp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        name:
          typeof e.name === 'string' && e.name.trim()
            ? e.name.trim().slice(0, 48)
            : `Imported ${i + 1}`,
        preferences: sanitizePreferences(e.preferences),
        createdAt: Date.now(),
      });
    }
  } else if (obj.theme || obj.colorblindMode || obj.visionMode) {
    imported.push({
      id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name:
        typeof obj.name === 'string' && obj.name.trim()
          ? obj.name.trim().slice(0, 48)
          : 'Imported profile',
      preferences: sanitizePreferences(obj),
      createdAt: Date.now(),
    });
  } else {
    throw new Error('No display profiles found in JSON.');
  }

  const activePreferences = obj.activePreferences
    ? sanitizePreferences(obj.activePreferences)
    : undefined;
  return {profiles: imported, activePreferences};
}
