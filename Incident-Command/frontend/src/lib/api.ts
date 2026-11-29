import type { Paginated } from './types';

export type { Paginated } from './types';

export const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';

const KEYS = {
  access: 'ic_access_token',
  refresh: 'ic_refresh_token',
  slug: 'ic_org_slug',
  user: 'ic_user',
  organization: 'ic_organization',
  density: 'ic_density',
  motion: 'ic_motion'
};

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function resolveUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${suffix}`;
}

export function getAccessToken(): string | null {
  return localStorage.getItem(KEYS.access);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(KEYS.refresh);
}

export function getOrgSlug(): string | null {
  return localStorage.getItem(KEYS.slug);
}

export function getPreference(key: 'density' | 'motion'): string {
  return localStorage.getItem(key === 'density' ? KEYS.density : KEYS.motion) || (key === 'density' ? 'comfy' : 'full');
}

export function setPreference(key: 'density' | 'motion', value: string): void {
  localStorage.setItem(key === 'density' ? KEYS.density : KEYS.motion, value);
  window.dispatchEvent(new CustomEvent('preferences:changed'));
}

export function setSession(input: {
  access?: string | null;
  refresh?: string | null;
  slug?: string | null;
  user?: unknown;
  organization?: unknown;
}): void {
  if (input.access !== undefined) {
    if (input.access) localStorage.setItem(KEYS.access, input.access);
    else localStorage.removeItem(KEYS.access);
  }
  if (input.refresh !== undefined) {
    if (input.refresh) localStorage.setItem(KEYS.refresh, input.refresh);
    else localStorage.removeItem(KEYS.refresh);
  }
  if (input.slug !== undefined) {
    if (input.slug) localStorage.setItem(KEYS.slug, input.slug);
    else localStorage.removeItem(KEYS.slug);
  }
  if (input.user !== undefined) {
    if (input.user) localStorage.setItem(KEYS.user, JSON.stringify(input.user));
    else localStorage.removeItem(KEYS.user);
  }
  if (input.organization !== undefined) {
    if (input.organization) localStorage.setItem(KEYS.organization, JSON.stringify(input.organization));
    else localStorage.removeItem(KEYS.organization);
  }
  window.dispatchEvent(new CustomEvent('auth:changed'));
}

export function clearSession(): void {
  [KEYS.access, KEYS.refresh, KEYS.slug, KEYS.user, KEYS.organization].forEach((key) => localStorage.removeItem(key));
  window.dispatchEvent(new CustomEvent('auth:changed'));
}

export function readStoredUser(): unknown {
  const raw = localStorage.getItem(KEYS.user);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function readStoredOrganization(): unknown {
  const raw = localStorage.getItem(KEYS.organization);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function buildHeaders(init: RequestInit): Headers {
  const headers = new Headers(init.headers);
  const token = getAccessToken();
  const slug = getOrgSlug();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (slug) headers.set('X-Organization-Slug', slug);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return headers;
}

let refreshPromise: Promise<boolean> | null = null;

function refreshAccess(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  const refresh = getRefreshToken();
  if (!refresh) return Promise.resolve(false);
  refreshPromise = (async () => {
    try {
      const headers = new Headers();
      const slug = getOrgSlug();
      if (slug) headers.set('X-Organization-Slug', slug);
      headers.set('Content-Type', 'application/json');
      const response = await fetch(resolveUrl('/api/auth/token/refresh/'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ refresh })
      });
      if (!response.ok) throw new Error('Refresh failed');
      const data = (await response.json()) as { access?: string; refresh?: string };
      if (!data.access) throw new Error('Missing access token');
      setSession({ access: data.access, refresh: data.refresh || refresh, slug });
      return true;
    } catch {
      clearSession();
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

function unwrap<T>(payload: unknown): T {
  if (payload && typeof payload === 'object' && Array.isArray((payload as { results?: unknown }).results)) {
    const page = payload as Paginated<T>;
    if (typeof page.count === 'number') return page as unknown as T;
  }
  return payload as T;
}

function errorMessage(payload: unknown, status: number): string {
  if (payload && typeof payload === 'object') {
    const value = payload as Record<string, unknown>;
    const detail = value.detail ?? value.message ?? value.error;
    if (typeof detail === 'string') return detail;
    const parts = Object.entries(value).map(([key, entry]) => {
      if (Array.isArray(entry)) return `${key}: ${entry.join(', ')}`;
      if (typeof entry === 'string') return `${key}: ${entry}`;
      return null;
    }).filter(Boolean);
    if (parts.length) return parts.join(' | ');
  }
  return `Request failed (${status})`;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const response = await fetch(resolveUrl(path), { ...init, headers: buildHeaders(init) });
  if (response.status === 401 && retry && getRefreshToken()) {
    const refreshed = await refreshAccess();
    if (refreshed) return apiRequest<T>(path, init, false);
  }
  if (!response.ok) {
    const text = await response.text();
    let payload: unknown = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = text;
    }
    throw new ApiError(errorMessage(payload, response.status), response.status);
  }
  const text = await response.text();
  if (!text) return undefined as T;
  try {
    return unwrap<T>(JSON.parse(text));
  } catch {
    return text as T;
  }
}

export function jsonInit(method: string, body?: unknown): RequestInit {
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    return { method, body };
  }
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  };
}

export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path);
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, jsonInit('POST', body ?? {}));
}

export function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, jsonInit('PATCH', body ?? {}));
}

export function apiDelete<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: 'DELETE' });
}

export async function apiDownload(path: string, fallbackName = 'download', retry = true): Promise<void> {
  const response = await fetch(resolveUrl(path), { headers: buildHeaders({}) });
  if (response.status === 401 && retry && getRefreshToken()) {
    const refreshed = await refreshAccess();
    if (refreshed) return apiDownload(path, fallbackName, false);
  }
  if (!response.ok) {
    const text = await response.text();
    let payload: unknown = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = text;
    }
    throw new ApiError(errorMessage(payload, response.status), response.status);
  }
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] || fallbackName;
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function apiHealth(): Promise<boolean> {
  try {
    const response = await fetch(resolveUrl('/healthz'), { headers: buildHeaders({}) });
    return response.ok;
  } catch {
    return false;
  }
}

export function externalApiUrl(path: string): string {
  return resolveUrl(path);
}

export async function collectAll<T>(path: string, maxPages = 20): Promise<T[]> {
  const output: T[] = [];
  let next: string | null = path;
  let pages = 0;
  while (next && pages < maxPages) {
    const page: Paginated<T> | T[] = await apiRequest<Paginated<T> | T[]>(next);
    if (Array.isArray(page)) {
      output.push(...page);
      break;
    }
    output.push(...(page.results || []));
    next = page.next || null;
    pages += 1;
  }
  return output;
}
