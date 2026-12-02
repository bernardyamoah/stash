// Whether the library has scanned a save (described the picture and indexed it for search by meaning), and a
// way to scan it now. The answer comes from the Worker (POST /v1/scan); what it saw is written to the local row.
import { setSeen } from '../db';
import { call } from './index';
import { SyncError } from './engine';

export type ScanState = 'done' | 'pending' | 'failed' | 'unsynced' | 'off';
export type Scan = { state: ScanState; rested: boolean };
type Reply = { items: { id: string; state: Exclude<ScanState, 'off'>; seen: string | null; seenText: string | null }[]; rested: boolean };

/** now: scan it first. Never throws: a Worker with scanning off, or an old one, answers state 'off'. */
export async function scan(id: string, now = false): Promise<Scan> {
  try {
    const { items, rested } = await call<Reply>('/v1/scan', { method: 'POST', body: { ids: [id], now } });
    const r = items[0];
    if (!r) return { state: 'off', rested };
    if (r.seen || r.seenText) setSeen(id, r.seen, r.seenText);
    return { state: r.state, rested };
  } catch (e) {
    if (e instanceof SyncError && (e.status === 503 || e.status === 404 || e.status === 400)) return { state: 'off', rested: false };
    throw e;
  }
}
