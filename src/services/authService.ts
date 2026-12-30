import type { AuthUser } from '../types/auth';

export const GOOGLE_CLIENT_ID =
  typeof import.meta.env.VITE_GOOGLE_CLIENT_ID === 'string'
    ? import.meta.env.VITE_GOOGLE_CLIENT_ID.trim()
    : '';

const MOCK_AUTH_USER_KEY = 'resq_mock_auth_user';
const AUTH_CHANGE_EVENT = 'resq-mock-auth-changed';

type AuthListener = (user: AuthUser | null) => void;
const listeners = new Set<AuthListener>();

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return null;
}

function readStoredAuthUser(): AuthUser | null {
  const storage = safeGetStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(MOCK_AUTH_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!parsed || typeof parsed.uid !== 'string') return null;
    return {
      uid: parsed.uid,
      email: typeof parsed.email === 'string' ? parsed.email : null,
      displayName:
        typeof parsed.displayName === 'string' ? parsed.displayName : null,
      emailVerified: Boolean(parsed.emailVerified),
    };
  } catch {
    return null;
  }
}

function writeStoredAuthUser(user: AuthUser | null): void {
  const storage = safeGetStorage();
  if (storage) {
    try {
      if (user) {
        storage.setItem(MOCK_AUTH_USER_KEY, JSON.stringify(user));
      } else {
        storage.removeItem(MOCK_AUTH_USER_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }
  listeners.forEach((cb) => cb(user));
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(AUTH_CHANGE_EVENT));
    } catch {
      // Ignore event errors
    }
  }
}

function deriveUidFromEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) | 0;
  }
  return `local_${Math.abs(hash).toString(36)}`;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function getCurrentAuthUser(): AuthUser | null {
  return readStoredAuthUser();
}

export function subscribeAuthState(listener: AuthListener): () => void {
  listeners.add(listener);
  listener(readStoredAuthUser());

  const handleStorage = (e: StorageEvent) => {
    if (!e.key || e.key === MOCK_AUTH_USER_KEY) {
      listener(readStoredAuthUser());
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }

  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };
}

export async function signInWithEmailMock(
  email: string,
  _password: string
): Promise<AuthUser> {
  const trimmed = email.trim().toLowerCase();
  const namePart = trimmed.split('@')[0] || 'RESQ User';
  const user: AuthUser = {
    uid: deriveUidFromEmail(trimmed),
    email: trimmed,
    displayName: namePart,
    emailVerified: true,
  };
  writeStoredAuthUser(user);
  return user;
}

export async function signUpWithEmailMock(
  fullName: string,
  email: string,
  _password: string
): Promise<AuthUser> {
  const trimmed = email.trim().toLowerCase();
  const user: AuthUser = {
    uid: deriveUidFromEmail(trimmed),
    email: trimmed,
    displayName: fullName.trim() || trimmed.split('@')[0] || 'RESQ User',
    emailVerified: true,
  };
  writeStoredAuthUser(user);
  return user;
}

export async function signInWithGoogleMock(): Promise<AuthUser> {
  const user: AuthUser = {
    uid: 'local_google_demo_user',
    email: 'demo.responder@resq.local',
    displayName: 'RESQ Demo User',
    emailVerified: true,
  };
  writeStoredAuthUser(user);
  return user;
}

export async function signInWithGoogleCredentialMock(
  credential: string
): Promise<AuthUser> {
  const payload = decodeJwtPayload(credential);
  const email =
    typeof payload?.email === 'string'
      ? payload.email
      : 'demo.responder@resq.local';
  const displayName =
    typeof payload?.name === 'string' ? payload.name : 'RESQ Demo User';
  const user: AuthUser = {
    uid: deriveUidFromEmail(email),
    email,
    displayName,
    emailVerified: true,
  };
  writeStoredAuthUser(user);
  return user;
}

export async function sendPasswordResetMock(_email: string): Promise<void> {
  // Frontend-only stub: backend will send real reset emails
}

export async function resendVerificationMock(_user: AuthUser): Promise<void> {
  // Frontend-only stub: backend will send verification emails
}

export async function verifyMockEmail(user: AuthUser): Promise<AuthUser> {
  const updated: AuthUser = { ...user, emailVerified: true };
  writeStoredAuthUser(updated);
  return updated;
}

export async function signOutUser(): Promise<void> {
  writeStoredAuthUser(null);
}
