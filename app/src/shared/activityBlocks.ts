// Activity A · By board (stash.pen "Activity variants · phone", picked 1 Dec 2026): what's new or from the last day
// is grouped by board, with who did what and the pictures they added; the rest are one-line rows under Earlier.
// Shared by the phone (app/activity.tsx) and Mac and web (desktop/Shared.tsx ActivityView).
import type { Activity } from '../sync/shared';

export type Pic = { uri: string; who: string };
export type BoardBlock = { board: string; name: string; who: string; pics: Pic[]; at: number; ids: string[] };

const DAY = 86_400_000;

/** "Ama added 3 · Esi joined": each person once, in the order they last did something. */
function whoLine(events: Activity[]): string {
  const people = new Map<string, { added: number; joined: boolean }>();
  for (const a of events) {
    const p = people.get(a.who ?? 'Someone') ?? { added: 0, joined: false };
    if (a.kind === 'saved') p.added += a.count;
    else p.joined = true;
    people.set(a.who ?? 'Someone', p);
  }
  return [...people].map(([who, p]) => (p.added ? `${who} added ${p.added}` : `${who} joined`)).join(' · ');
}

export function activityBlocks(list: Activity[], now = Date.now()) {
  const invites = list.filter((a) => a.kind === 'invite');
  const recent = list.filter((a) => a.kind !== 'invite' && a.board && (!a.read || now - a.at < DAY));
  const earlier = list.filter((a) => a.kind !== 'invite' && !recent.includes(a));
  const blocks: BoardBlock[] = [];
  for (const a of recent) {
    let b = blocks.find((x) => x.board === a.board);
    if (!b) blocks.push((b = { board: a.board!, name: a.boardName ?? 'Board', who: '', pics: [], at: a.at, ids: [] }));
    b.ids.push(a.id);
    b.pics.push(...a.thumbs.map((uri) => ({ uri, who: a.who ?? '?' })));
  }
  for (const b of blocks) b.who = whoLine(recent.filter((a) => a.board === b.board));
  return { invites, blocks, earlier };
}
