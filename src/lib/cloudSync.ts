import type {User} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type {BookmarkItem, BookmarkKind} from './bookmarks';
import {
  todayKey,
  type EvClickerState,
  type FieldNote,
  type NoteCategory,
  type RouteWaypoint,
  type SavedRouteOverlay,
} from './fieldTools';
import {
  FEEDBACK_ID_PATTERN,
  FEEDBACK_MAX_EMAIL_LEN,
  FEEDBACK_MAX_MESSAGE_LEN,
  FEEDBACK_MAX_SUBJECT_LEN,
  FEEDBACK_RECIPIENT_EMAIL,
  type FeedbackCategory,
  type FeedbackEntry,
  type FeedbackStatus,
} from './feedback';
import {db, handleFirestoreError, OperationType} from './firebase';
import type {AppPreferences} from './preferences';

const VALID_BOOKMARK_KINDS = new Set<BookmarkKind>([
  'county',
  'point',
  'airport',
  'harbor',
  'dock',
  'radius',
  'other',
]);

export interface CloudSyncedSettings {
  rotationLocked: boolean;
  unit: 'mi' | 'km';
  crosshairEnabled: boolean;
  theme?: AppPreferences['theme'];
  visionMode?: AppPreferences['visionMode'];
  colorblindMode?: AppPreferences['colorblindMode'];
  highContrastStrokes?: boolean;
}

const VALID_CATEGORIES = new Set<NoteCategory>([
  'general',
  'overpass_height',
  'exit_sign',
  'intersection',
  'ev_sighting',
  'hazard',
]);

function clampStr(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

function tsToIso(value: unknown): string {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function ensureUserAccount(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Map user', 120);
  const photoURL = clampStr(user.photoURL ?? '', 500);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(ref, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName,
        updatedAt: serverTimestamp(),
      };
      if (photoURL) updatePayload.photoURL = photoURL;
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudFieldData(uid: string): Promise<{
  notes: FieldNote[];
  routes: SavedRouteOverlay[];
  evStats: EvClickerState | null;
  bookmarks: BookmarkItem[];
  settings: CloudSyncedSettings | null;
}> {
  const notesPath = `users/${uid}/notes`;
  const routesPath = `users/${uid}/routes`;
  const evPath = `users/${uid}/stats/ev`;
  const bookmarksPath = `users/${uid}/bookmarks`;
  const settingsPath = `users/${uid}/stats/settings`;

  let notes: FieldNote[] = [];
  let routes: SavedRouteOverlay[] = [];
  let evStats: EvClickerState | null = null;
  let bookmarks: BookmarkItem[] = [];
  let settings: CloudSyncedSettings | null = null;

  try {
    const notesQuery = query(
      collection(db, notesPath),
      where('ownerId', '==', uid),
      limit(100),
    );
    const notesSnap = await getDocs(notesQuery);
    notes = notesSnap.docs.map((d) => {
      const data = d.data();
      const cat = VALID_CATEGORIES.has(data.category as NoteCategory)
        ? (data.category as NoteCategory)
        : 'general';
      return {
        id: String(data.id ?? d.id),
        category: cat,
        title: String(data.title ?? 'Pinned note'),
        body: String(data.body ?? ''),
        clearanceHeight: data.clearanceHeight ? String(data.clearanceHeight) : undefined,
        signCode: data.signCode ? String(data.signCode) : undefined,
        lng: Number(data.lng ?? 0),
        lat: Number(data.lat ?? 0),
        createdAt: tsToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, notesPath);
  }

  try {
    const routesQuery = query(
      collection(db, routesPath),
      where('ownerId', '==', uid),
      limit(50),
    );
    const routesSnap = await getDocs(routesQuery);
    routes = routesSnap.docs.map((d) => {
      const data = d.data();
      const rawWps = Array.isArray(data.waypoints) ? data.waypoints : [];
      const waypoints: RouteWaypoint[] = rawWps
        .filter(
          (w): w is {lng: number; lat: number; label?: string} =>
            Boolean(w) &&
            typeof w === 'object' &&
            typeof (w as {lng?: unknown}).lng === 'number' &&
            typeof (w as {lat?: unknown}).lat === 'number',
        )
        .map((w) => ({
          lng: w.lng,
          lat: w.lat,
          ...(w.label ? {label: String(w.label).slice(0, 80)} : {}),
        }));
      return {
        id: String(data.id ?? d.id),
        name: String(data.name ?? 'Saved route'),
        notes: String(data.notes ?? ''),
        waypoints,
        visible: Boolean(data.visible),
        createdAt: tsToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, routesPath);
  }

  try {
    const evSnap = await getDoc(doc(db, evPath));
    if (evSnap.exists()) {
      const data = evSnap.data();
      const dayKey = String(data.lastDayKey ?? todayKey());
      evStats = {
        sessionCount: Math.max(0, Number(data.sessionCount ?? 0)),
        totalCount: Math.max(0, Number(data.totalCount ?? 0)),
        byDay: {[dayKey]: Math.max(0, Number(data.lastDayCount ?? 0))},
        lastTapAt: tsToIso(data.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, evPath);
  }

  try {
    const bmQuery = query(
      collection(db, bookmarksPath),
      where('ownerId', '==', uid),
      limit(150),
    );
    const bmSnap = await getDocs(bmQuery);
    bookmarks = bmSnap.docs.map((d) => {
      const data = d.data();
      const kind = VALID_BOOKMARK_KINDS.has(data.kind as BookmarkKind)
        ? (data.kind as BookmarkKind)
        : 'point';
      return {
        id: String(data.id ?? d.id),
        label: String(data.label ?? 'Bookmark'),
        kind,
        lat: Number(data.lat ?? 0),
        lng: Number(data.lng ?? 0),
        ...(data.geoid ? {geoid: String(data.geoid)} : {}),
        ...(typeof data.zoom === 'number' ? {zoom: data.zoom} : {}),
        ...(typeof data.radiusMiles === 'number' ? {radiusMiles: data.radiusMiles} : {}),
        ...(data.subtitle ? {subtitle: String(data.subtitle)} : {}),
        ...(data.tag ? {tag: String(data.tag)} : {}),
        createdAt: tsToIso(data.createdAt),
      };
    });
  } catch {
    // Non-fatal if rules aren't deployed yet or offline
  }

  try {
    const settingsSnap = await getDoc(doc(db, settingsPath));
    if (settingsSnap.exists()) {
      const data = settingsSnap.data();
      settings = {
        rotationLocked: Boolean(data.rotationLocked),
        unit: data.unit === 'km' ? 'km' : 'mi',
        crosshairEnabled: data.crosshairEnabled !== false,
        ...(data.theme ? {theme: data.theme as AppPreferences['theme']} : {}),
        ...(data.visionMode ? {visionMode: data.visionMode as AppPreferences['visionMode']} : {}),
        ...(data.colorblindMode ? {colorblindMode: data.colorblindMode as AppPreferences['colorblindMode']} : {}),
        ...(typeof data.highContrastStrokes === 'boolean'
          ? {highContrastStrokes: data.highContrastStrokes}
          : {}),
      };
    }
  } catch {
    // Non-fatal
  }

  return {notes, routes, evStats, bookmarks, settings};
}

export async function createCloudNote(uid: string, note: FieldNote): Promise<void> {
  const path = `users/${uid}/notes/${note.id}`;
  const payload: Record<string, unknown> = {
    id: note.id,
    ownerId: uid,
    category: VALID_CATEGORIES.has(note.category) ? note.category : 'general',
    title: clampStr(note.title, 120) || 'Pinned note',
    body: clampStr(note.body, 1000),
    lng: note.lng,
    lat: note.lat,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (note.clearanceHeight) payload.clearanceHeight = clampStr(note.clearanceHeight, 40);
  if (note.signCode) payload.signCode = clampStr(note.signCode, 80);

  try {
    await setDoc(doc(db, 'users', uid, 'notes', note.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudNote(uid: string, noteId: string): Promise<void> {
  const path = `users/${uid}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCloudRoute(uid: string, route: SavedRouteOverlay): Promise<void> {
  if (route.waypoints.length < 2) return;
  const path = `users/${uid}/routes/${route.id}`;
  const cleanWaypoints = route.waypoints.slice(0, 200).map((wp) => {
    const out: {lng: number; lat: number; label?: string} = {lng: wp.lng, lat: wp.lat};
    if (wp.label) out.label = clampStr(wp.label, 80);
    return out;
  });

  const payload = {
    id: route.id,
    ownerId: uid,
    name: clampStr(route.name, 120) || 'Saved route',
    notes: clampStr(route.notes, 500),
    waypoints: cleanWaypoints,
    visible: Boolean(route.visible),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'routes', route.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudRouteVisible(
  uid: string,
  routeId: string,
  visible: boolean,
): Promise<void> {
  const path = `users/${uid}/routes/${routeId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'routes', routeId), {
      visible: Boolean(visible),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudRoute(uid: string, routeId: string): Promise<void> {
  const path = `users/${uid}/routes/${routeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'routes', routeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudEvStats(uid: string, ev: EvClickerState): Promise<void> {
  const path = `users/${uid}/stats/ev`;
  const dayKey = todayKey();
  const payload = {
    ownerId: uid,
    sessionCount: Math.max(0, Math.min(1_000_000, Math.floor(ev.sessionCount))),
    totalCount: Math.max(0, Math.min(10_000_000, Math.floor(ev.totalCount))),
    lastDayKey: dayKey,
    lastDayCount: Math.max(0, Math.min(1_000_000, Math.floor(ev.byDay[dayKey] ?? 0))),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'stats', 'ev'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCloudBookmark(uid: string, bm: BookmarkItem): Promise<void> {
  const path = `users/${uid}/bookmarks/${bm.id}`;
  const payload: Record<string, unknown> = {
    id: bm.id,
    ownerId: uid,
    label: clampStr(bm.label, 120) || 'Bookmark',
    kind: VALID_BOOKMARK_KINDS.has(bm.kind) ? bm.kind : 'point',
    lat: bm.lat,
    lng: bm.lng,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (bm.geoid) payload.geoid = clampStr(bm.geoid, 16);
  if (typeof bm.zoom === 'number' && bm.zoom >= 1 && bm.zoom <= 22) payload.zoom = bm.zoom;
  if (typeof bm.radiusMiles === 'number' && bm.radiusMiles > 0 && bm.radiusMiles <= 1000) {
    payload.radiusMiles = bm.radiusMiles;
  }
  if (bm.subtitle) payload.subtitle = clampStr(bm.subtitle, 160);
  if (bm.tag) payload.tag = clampStr(bm.tag, 40);

  try {
    await setDoc(doc(db, 'users', uid, 'bookmarks', bm.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudBookmark(
  uid: string,
  bmId: string,
  patch: {label?: string; tag?: string; subtitle?: string},
): Promise<void> {
  const path = `users/${uid}/bookmarks/${bmId}`;
  const payload: Record<string, unknown> = {updatedAt: serverTimestamp()};
  if (typeof patch.label === 'string') payload.label = clampStr(patch.label, 120) || 'Bookmark';
  if (typeof patch.tag === 'string') payload.tag = clampStr(patch.tag, 40);
  if (typeof patch.subtitle === 'string') payload.subtitle = clampStr(patch.subtitle, 160);
  try {
    await updateDoc(doc(db, 'users', uid, 'bookmarks', bmId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudBookmark(uid: string, bmId: string): Promise<void> {
  const path = `users/${uid}/bookmarks/${bmId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'bookmarks', bmId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCloudSettings(
  uid: string,
  settings: CloudSyncedSettings,
): Promise<void> {
  const path = `users/${uid}/stats/settings`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    rotationLocked: Boolean(settings.rotationLocked),
    unit: settings.unit === 'km' ? 'km' : 'mi',
    crosshairEnabled: Boolean(settings.crosshairEnabled),
    updatedAt: serverTimestamp(),
  };
  if (settings.theme) payload.theme = settings.theme;
  if (settings.visionMode) payload.visionMode = settings.visionMode;
  if (settings.colorblindMode) payload.colorblindMode = clampStr(settings.colorblindMode, 32);
  if (typeof settings.highContrastStrokes === 'boolean') {
    payload.highContrastStrokes = settings.highContrastStrokes;
  }
  try {
    await setDoc(doc(db, 'users', uid, 'stats', 'settings'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const VALID_FEEDBACK_CATEGORIES = new Set<FeedbackCategory>([
  'bug',
  'suggestion',
  'data_issue',
  'question',
  'other',
]);

const VALID_FEEDBACK_STATUSES = new Set<FeedbackStatus>(['new', 'reviewed', 'resolved']);

export async function submitCloudFeedback(
  uid: string,
  input: {
    id: string;
    category: FeedbackCategory;
    subject: string;
    message: string;
    contactEmail?: string;
  },
): Promise<FeedbackEntry> {
  const safeId = FEEDBACK_ID_PATTERN.test(input.id) ? input.id : `fb_${Date.now()}`;
  const path = `feedback/${safeId}`;
  const subject = clampStr(input.subject, FEEDBACK_MAX_SUBJECT_LEN);
  const message = clampStr(input.message, FEEDBACK_MAX_MESSAGE_LEN);
  const contactEmail = clampStr(input.contactEmail, FEEDBACK_MAX_EMAIL_LEN);
  const category = VALID_FEEDBACK_CATEGORIES.has(input.category) ? input.category : 'other';

  const payload: Record<string, unknown> = {
    id: safeId,
    ownerId: uid,
    category,
    subject,
    message,
    recipientEmail: FEEDBACK_RECIPIENT_EMAIL,
    status: 'new',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (contactEmail) payload.contactEmail = contactEmail;

  try {
    await setDoc(doc(db, 'feedback', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const nowIso = new Date().toISOString();
  return {
    id: safeId,
    ownerId: uid,
    category,
    subject,
    message,
    ...(contactEmail ? {contactEmail} : {}),
    recipientEmail: FEEDBACK_RECIPIENT_EMAIL,
    status: 'new',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function listCloudFeedback(
  uid: string,
  isAdmin: boolean,
): Promise<FeedbackEntry[]> {
  const path = 'feedback';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('ownerId', '==', uid), limit(25));
    const snap = await getDocs(q);
    const items: FeedbackEntry[] = snap.docs.map((d) => {
      const data = d.data();
      const cat = VALID_FEEDBACK_CATEGORIES.has(data.category as FeedbackCategory)
        ? (data.category as FeedbackCategory)
        : 'other';
      const status = VALID_FEEDBACK_STATUSES.has(data.status as FeedbackStatus)
        ? (data.status as FeedbackStatus)
        : 'new';
      return {
        id: String(data.id ?? d.id),
        ownerId: String(data.ownerId ?? ''),
        category: cat,
        subject: String(data.subject ?? ''),
        message: String(data.message ?? ''),
        ...(data.contactEmail ? {contactEmail: String(data.contactEmail)} : {}),
        recipientEmail: String(data.recipientEmail ?? FEEDBACK_RECIPIENT_EMAIL),
        status,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
    return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateCloudFeedbackStatus(
  feedbackId: string,
  status: FeedbackStatus,
): Promise<void> {
  const path = `feedback/${feedbackId}`;
  const safeStatus = VALID_FEEDBACK_STATUSES.has(status) ? status : 'reviewed';
  try {
    await updateDoc(doc(db, 'feedback', feedbackId), {
      status: safeStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudFeedback(feedbackId: string): Promise<void> {
  const path = `feedback/${feedbackId}`;
  try {
    await deleteDoc(doc(db, 'feedback', feedbackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

