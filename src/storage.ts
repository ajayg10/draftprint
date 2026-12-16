import type { DraftEvent, SessionMeta } from './types';

const STORAGE_KEY = 'draftprint.session.v1';

export interface StoredSession {
  meta: SessionMeta;
  events: DraftEvent[];
  finalText: string;
  lastSavedIso: string;
}

export function loadSavedSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.meta ||
      !Array.isArray(parsed.events) ||
      typeof parsed.finalText !== 'string'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedSession(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}
