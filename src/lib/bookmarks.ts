import type {AppPreferences} from './preferences';

export const STORAGE_KEY_BOOKMARKS = 'pip-pipe:bookmarks:v1';
export const STORAGE_KEY_ONBOARDING_DONE = 'pip-pipe:onboarding-done:v1';
export const STORAGE_KEY_ROTATION_LOCK = 'pip-pipe:rotation-lock:v1';
export const STORAGE_KEY_RADIUS_UNIT = 'pip-pipe:radius-unit:v1';
export const STORAGE_KEY_CROSSHAIR = 'pip-pipe:crosshair:v1';

export type BookmarkKind =
  | 'county'
  | 'point'
  | 'airport'
  | 'harbor'
  | 'dock'
  | 'radius'
  | 'other';

export interface BookmarkItem {
  id: string;
  label: string;
  kind: BookmarkKind;
  lat: number;
  lng: number;
  geoid?: string;
  zoom?: number;
  radiusMiles?: number;
  subtitle?: string;
  tag?: string;
  createdAt: string;
}

export function loadBookmarks(): BookmarkItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BOOKMARKS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is BookmarkItem =>
        Boolean(b) &&
        typeof b.id === 'string' &&
        typeof b.label === 'string' &&
        typeof b.lat === 'number' &&
        typeof b.lng === 'number' &&
        Number.isFinite(b.lat) &&
        Number.isFinite(b.lng),
    );
  } catch {
    return [];
  }
}

export function saveBookmarks(items: BookmarkItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_BOOKMARKS, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues
  }
}

export function createBookmark(
  partial: Omit<BookmarkItem, 'id' | 'createdAt'>,
): BookmarkItem {
  return {
    ...partial,
    id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
}

export function findMatchingBookmark(
  bookmarks: BookmarkItem[],
  candidate: {kind: BookmarkKind; geoid?: string; lat: number; lng: number},
): BookmarkItem | undefined {
  if (candidate.geoid) {
    const byGeoid = bookmarks.find((b) => b.kind === 'county' && b.geoid === candidate.geoid);
    if (byGeoid) return byGeoid;
  }
  return bookmarks.find(
    (b) =>
      b.kind === candidate.kind &&
      Math.abs(b.lat - candidate.lat) < 0.0005 &&
      Math.abs(b.lng - candidate.lng) < 0.0005,
  );
}

export function hasCompletedOnboarding(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_ONBOARDING_DONE) === '1';
  } catch {
    return false;
  }
}

export function setOnboardingCompleted(done: boolean): void {
  try {
    if (done) {
      localStorage.setItem(STORAGE_KEY_ONBOARDING_DONE, '1');
    } else {
      localStorage.removeItem(STORAGE_KEY_ONBOARDING_DONE);
    }
  } catch {
    // Ignore
  }
}

export function loadRotationLocked(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ROTATION_LOCK);
    if (raw === null) return true; // Steady North-locked default prevents touchy rotation
    return raw === '1';
  } catch {
    return true;
  }
}

export function saveRotationLocked(locked: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY_ROTATION_LOCK, locked ? '1' : '0');
  } catch {
    // Ignore
  }
}

export function loadPreferredUnit(): 'mi' | 'km' {
  try {
    return localStorage.getItem(STORAGE_KEY_RADIUS_UNIT) === 'km' ? 'km' : 'mi';
  } catch {
    return 'mi';
  }
}

export function savePreferredUnit(unit: 'mi' | 'km'): void {
  try {
    localStorage.setItem(STORAGE_KEY_RADIUS_UNIT, unit);
  } catch {
    // Ignore
  }
}

export function loadCrosshairEnabled(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CROSSHAIR);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function saveCrosshairEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY_CROSSHAIR, enabled ? '1' : '0');
  } catch {
    // Ignore
  }
}

export interface SetupBackupPayload {
  schema: 'pip-pipe-setup-backup/1';
  exportedAt: string;
  preferences: AppPreferences;
  rotationLocked: boolean;
  unit: 'mi' | 'km';
  crosshairEnabled?: boolean;
  bookmarks: BookmarkItem[];
  notes: unknown[];
  routes: unknown[];
  evClicker: unknown;
  expansionSlots: unknown[];
}

export function buildSetupBackupJson(input: Omit<SetupBackupPayload, 'schema' | 'exportedAt'>): string {
  const payload: SetupBackupPayload = {
    schema: 'pip-pipe-setup-backup/1',
    exportedAt: new Date().toISOString(),
    ...input,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseSetupBackupJson(rawText: string): SetupBackupPayload {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  if (parsed.schema !== 'pip-pipe-setup-backup/1') {
    throw new Error('Unsupported setup backup file. Expected pip-pipe-setup-backup/1.');
  }
  return parsed as unknown as SetupBackupPayload;
}

export function exportBookmarksJson(bookmarks: BookmarkItem[]): string {
  return JSON.stringify(
    {
      schema: 'pip-pipe-bookmarks/1',
      exportedAt: new Date().toISOString(),
      bookmarks,
    },
    null,
    2,
  );
}

export function parseImportedBookmarksJson(rawText: string): BookmarkItem[] {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const list = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.bookmarks)
      ? parsed.bookmarks
      : null;
  if (!list) {
    throw new Error('Invalid bookmarks JSON file.');
  }
  return list.filter(
    (b): b is BookmarkItem =>
      Boolean(b) &&
      typeof (b as BookmarkItem).label === 'string' &&
      typeof (b as BookmarkItem).lat === 'number' &&
      typeof (b as BookmarkItem).lng === 'number' &&
      Number.isFinite((b as BookmarkItem).lat) &&
      Number.isFinite((b as BookmarkItem).lng),
  ).map((b) => {
    const safeId =
      typeof b.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(b.id)
        ? b.id
        : `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    return {
      ...b,
      id: safeId,
      kind: b.kind ?? 'point',
      createdAt: b.createdAt ?? new Date().toISOString(),
    };
  });
}
