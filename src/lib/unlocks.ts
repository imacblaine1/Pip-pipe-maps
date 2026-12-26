export const STORAGE_KEY_UNLOCKS = 'ntx-map:user-unlocks:v1';

export interface UserLayerUnlock {
  layerId: string;
  unlockedAt: string;
  note: string;
}

export function loadUserUnlocks(): Record<string, UserLayerUnlock> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_UNLOCKS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, UserLayerUnlock>) : {};
  } catch {
    return {};
  }
}

export function saveUserUnlocks(unlocks: Record<string, UserLayerUnlock>): void {
  try {
    localStorage.setItem(STORAGE_KEY_UNLOCKS, JSON.stringify(unlocks));
  } catch {
    // Ignore storage quota issues
  }
}
