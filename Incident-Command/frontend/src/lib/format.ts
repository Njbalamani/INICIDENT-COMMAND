export function display(value: unknown, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;
  if (Array.isArray(value)) {
    const values = value.map((item) => display(item, '')).filter(Boolean);
    return values.length ? values.join(', ') : fallback;
  }
  if (typeof value === 'object') {
    const object = value as Record<string, unknown>;
    for (const key of ['name', 'title', 'username', 'label', 'slug', 'email']) {
      if (object[key]) return display(object[key], fallback);
    }
    return fallback;
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

export function formatNumber(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return display(value);
  return numeric.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function formatDate(value: unknown, withTime = false): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return display(value);
  return date.toLocaleString(undefined, withTime
    ? { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { month: 'short', day: 'numeric', year: 'numeric' });
}

export function localToIso(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function toneFor(value: unknown): 'purple' | 'blue' | 'green' | 'amber' | 'red' | 'neutral' {
  const text = display(value, '').toLowerCase();
  if (/critical|severe|failed|overdue|escalat|down/.test(text)) return 'red';
  if (/high|warning|progress|investigat|acknowledged|active|open/.test(text)) return 'amber';
  if (/resolved|closed|complete|done|success|operational|healthy|low/.test(text)) return 'green';
  if (/plan|medium|scheduled|review/.test(text)) return 'blue';
  if (/admin|manager|owner|lead/.test(text)) return 'purple';
  return 'neutral';
}

export function isActiveStatus(status: unknown): boolean {
  const text = display(status, '').toLowerCase();
  return !/resolved|closed|cancelled|canceled|completed|archived/.test(text);
}

export function initials(value: unknown): string {
  const text = display(value, '?');
  return text.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('');
}

export function asItems(value: unknown): { text: string; done: boolean }[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    if (typeof entry === 'string') return { text: entry, done: false };
    if (entry && typeof entry === 'object') {
      const item = entry as Record<string, unknown>;
      return { text: display(item.text ?? item.title ?? item.description, 'Item'), done: Boolean(item.done ?? item.completed ?? item.is_done) };
    }
    return { text: display(entry, 'Item'), done: false };
  });
}

export function roleOf(user: unknown): string {
  if (!user || typeof user !== 'object') return 'Member';
  const value = user as Record<string, unknown>;
  if (typeof value.role === 'string' && value.role) return value.role;
  if (Array.isArray(value.groups) && value.groups.length) return display(value.groups[0]);
  return 'Member';
}

export function progressOf(value: unknown): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.min(100, Math.round(numeric)));
}

export function rowsOf<T>(value: { results?: T[] } | T[] | null | undefined): T[] {
  if (Array.isArray(value)) return value;
  return value?.results || [];
}

export function pageParams(page: number, extras: Record<string, string | number | undefined> = {}): string {
  const params = new URLSearchParams({ page: String(page), page_size: '20' });
  Object.entries(extras).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') params.set(key, String(value));
  });
  return `?${params.toString()}`;
}
