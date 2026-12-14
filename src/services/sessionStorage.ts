const PLAYER_SESSION_KEY = 'vertice_player_session';
const PLAYER_TAB_KEY = 'vertice_player_tab_active';
const TV_SESSION_KEY = 'vertice_tv_session';
const SESSION_MAX_AGE_MS = 10 * 60 * 1000;

export interface SavedPlayerSession {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  nickname: string;
  savedAt: number;
}

export interface SavedTvSession {
  roomCode: string;
  tvToken: string;
  savedAt: number;
}

export function savePlayerSession(session: Omit<SavedPlayerSession, 'savedAt'>): void {
  if (typeof window === 'undefined') {
    return;
  }
  const payload: SavedPlayerSession = {
    ...session,
    savedAt: Date.now(),
  };
  try {
    window.localStorage.setItem(PLAYER_SESSION_KEY, JSON.stringify(payload));
    window.sessionStorage.setItem(PLAYER_TAB_KEY, '1');
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
}

export function getSavedPlayerSession(): SavedPlayerSession | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(PLAYER_SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as SavedPlayerSession;
    if (!parsed.roomCode || !parsed.playerId || !parsed.sessionToken) {
      return null;
    }
    if (Date.now() - (parsed.savedAt ?? 0) > SESSION_MAX_AGE_MS) {
      window.localStorage.removeItem(PLAYER_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hasActivePlayerTabMarker(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.sessionStorage.getItem(PLAYER_TAB_KEY) === '1';
  } catch {
    return false;
  }
}

export function clearPlayerSession(clearLocalStorage = true): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.removeItem(PLAYER_TAB_KEY);
    if (clearLocalStorage) {
      window.localStorage.removeItem(PLAYER_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function saveTvSession(session: Omit<SavedTvSession, 'savedAt'>): void {
  if (typeof window === 'undefined') {
    return;
  }
  const payload: SavedTvSession = {
    ...session,
    savedAt: Date.now(),
  };
  try {
    window.sessionStorage.setItem(TV_SESSION_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function getSavedTvSession(): SavedTvSession | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(TV_SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as SavedTvSession;
    if (!parsed.roomCode || !parsed.tvToken) {
      return null;
    }
    if (Date.now() - (parsed.savedAt ?? 0) > SESSION_MAX_AGE_MS) {
      window.sessionStorage.removeItem(TV_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearTvSession(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.removeItem(TV_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}
