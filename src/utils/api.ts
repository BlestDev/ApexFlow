const rawApiBase = (import.meta.env.VITE_API_URL as string | undefined)?.trim() ?? '';
const rawWsBase = (import.meta.env.VITE_WS_URL as string | undefined)?.trim() ?? '';

export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!rawApiBase) return normalizedPath;
  return `${rawApiBase.replace(/\/+$/, '')}${normalizedPath}`;
}

export function getWsUrl(): string {
  if (rawWsBase) {
    return rawWsBase.replace(/\/+$/, '');
  }
  if (rawApiBase) {
    try {
      const parsed = new URL(rawApiBase);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}/ws`;
    } catch {
      // Fallback below
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function buildAuthHeaders(token: string | null, extra?: Record<string, string>): HeadersInit {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}
