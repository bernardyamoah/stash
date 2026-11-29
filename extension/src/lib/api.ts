// The sync Worker (stash/worker/API.md). Errors come back as ApiError; status 0 means no answer.

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export type Conn = { baseUrl: string; key: string | null };

export async function api<T>(conn: Conn, method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(conn.baseUrl.replace(/\/+$/, '') + path, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(conn.key && { Authorization: `Bearer ${conn.key}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      // The Worker unfurls and classifies inside /v1/save, so allow it time; well under the
      // service worker's 30s idle limit.
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ApiError(0, 'offline', "Can't reach your library");
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `http_${res.status}`, data?.message ?? res.statusText);
  return data as T;
}

export const statusOf = (e: unknown): number => (e instanceof ApiError ? e.status : 0);

/** A media path from the library needs the device key, so it is fetched and handed over as a blob URL. */
export async function mediaUrl(conn: Conn, media: string | null | undefined): Promise<string | null> {
  if (!media) return null;
  if (/^https?:\/\//.test(media)) return media;
  if (!media.startsWith('/v1/media/')) return null;
  try {
    const res = await fetch(conn.baseUrl.replace(/\/+$/, '') + media, {
      headers: conn.key ? { Authorization: `Bearer ${conn.key}` } : {},
    });
    return res.ok ? URL.createObjectURL(await res.blob()) : null;
  } catch {
    return null;
  }
}
