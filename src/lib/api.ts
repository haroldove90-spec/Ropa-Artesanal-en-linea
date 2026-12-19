import { auth } from './firebase';
import { handleFallbackApi } from './localFallbackStore';
import type { StaffRole } from '../shared/catalogConstants';

export const SAMPLE_PURGED_STORAGE_KEY = 'ropa_artesanal_sample_purged';
export const STAFF_SESSION_KEY = 'ropa_artesanal_staff_session';

export interface StaffSession {
  type: 'firebase' | 'employee';
  id: string;
  name: string;
  email?: string;
  username?: string;
  role: StaffRole;
  token?: string;
}

export function isSamplePurgedLocally(): boolean {
  try {
    return localStorage.getItem(SAMPLE_PURGED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markSamplePurgedLocally(): void {
  try {
    localStorage.setItem(SAMPLE_PURGED_STORAGE_KEY, 'true');
  } catch {
    // ignore storage errors
  }
}

export function loadStoredSession(): StaffSession | null {
  try {
    const raw = localStorage.getItem(STAFF_SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StaffSession;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StaffSession | null): void {
  try {
    if (!session) localStorage.removeItem(STAFF_SESSION_KEY);
    else localStorage.setItem(STAFF_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {},
  session?: StaffSession | null,
): Promise<T> {
  const headers = new Headers(options.headers);

  if (isSamplePurgedLocally()) {
    headers.set('X-Sample-Purged', 'true');
  }

  const activeSession = session ?? loadStoredSession();
  if (activeSession) {
    headers.set('X-Active-Role', activeSession.role);
    if (activeSession.type === 'employee' && activeSession.token) {
      headers.set('Authorization', `Bearer ${activeSession.token}`);
    } else if (activeSession.type === 'firebase') {
      await auth.authStateReady();
      if (auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        headers.set('Authorization', `Bearer ${idToken}`);
      }
    }
  }

  if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    const res = await fetch(url, { ...options, headers });
    const contentType = res.headers.get('content-type') || '';

    // If deployed to a static host (404 / HTML fallback instead of JSON API) or offline, use local persistent fallback store
    if (res.status === 404 || (!contentType.includes('application/json') && res.ok)) {
      // Genuine API 404 on folio lookup has JSON `{ error: ... }` — don't swallow valid JSON 404 from Express
      if (contentType.includes('application/json')) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || `Error HTTP ${res.status}`);
      }
      return await handleFallbackApi<T>(url, options);
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Error HTTP ${res.status}`);
    }
    return data as T;
  } catch (err) {
    // Network error / offline PWA -> use resilient local store
    if (err instanceof TypeError) {
      return await handleFallbackApi<T>(url, options);
    }
    throw err;
  }
}
