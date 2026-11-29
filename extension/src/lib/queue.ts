// Offline queue: requests the library couldn't take yet, kept in chrome.storage.local and
// sent in order once the Worker answers again. Pure, so test/queue.test.ts runs it in Node.
import type { Board, Item, SaveBody } from './types.ts';

export type SaveOp = { kind: 'save'; body: SaveBody; note?: string | null; tags?: string[]; boards?: string[] };
export type Op = SaveOp | { kind: 'items'; items: Item[] } | { kind: 'boards'; boards: Board[] };
export type Pending = { id: string; at: number; op: Op };
export type Outcome = 'done' | 'retry' | 'drop';

/** Adds to the end. The same id twice keeps one entry, in the newer place. */
export const enqueue = (q: readonly Pending[], p: Pending): Pending[] => [...q.filter((x) => x.id !== p.id), p];

export const without = (q: readonly Pending[], id: string): Pending[] => q.filter((p) => p.id !== id);

/** Changes one queued save: a note, tags or boards picked while it waits. */
export const amendSave = (q: readonly Pending[], id: string, fn: (op: SaveOp) => SaveOp): Pending[] =>
  q.map((p) => (p.id === id && p.op.kind === 'save' ? { ...p, op: fn(p.op) } : p));

/** HTTP status, or 0 for no answer at all -> what happens to the request. */
export function outcomeOf(status: number): Outcome {
  if (status >= 200 && status < 300) return 'done';
  // Offline, timed out, rate limited, a Worker error, or a revoked key (kept for after re-pairing).
  if (status === 0 || status === 401 || status === 408 || status === 429 || status >= 500) return 'retry';
  return 'drop'; // the library refused it for good (400, 404, 409, 410): retrying can't help
}

/** Sends in order and stops at the first 'retry', so later edits never land before their save. */
export async function drain(
  q: readonly Pending[],
  send: (p: Pending) => Promise<Outcome>,
): Promise<{ left: Pending[]; sent: Pending[]; dropped: Pending[] }> {
  const sent: Pending[] = [];
  const dropped: Pending[] = [];
  let i = 0;
  for (; i < q.length; i++) {
    let out: Outcome;
    try {
      out = await send(q[i]);
    } catch {
      out = 'retry';
    }
    if (out === 'retry') break;
    (out === 'done' ? sent : dropped).push(q[i]);
  }
  return { left: q.slice(i), sent, dropped };
}
