// Shared boards and Activity on Mac and web (stash.pen D30–D38, DESIGN.md Shared boards and Notifications).
// App.tsx owns navigation; this file has the head controls, the dialogs and the Activity place.
import { Button } from '@ui-sdk/react/button';
import { Check, Hourglass, Link2Off, QrCode, UserMinus, UserPlus, Users, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import type { Item } from '../db';
import { plural } from '../organise/data';
import { QR } from '../settings/PairKit';
import { timeAgo } from '../sources';
import { SyncError } from '../sync/engine';
import {
  type Activity, type SharedBoard, type SharedItem, activity, declineInvite, deleteShared, invitePerson, inviteLink, join, leave,
  markActivityRead, myName, newInviteLink, people, preview, removeMember, shareBoard, sharedBoard, sharedItems, sharedMedia, turnOffLink, type Preview,
} from '../sync/shared';
import { useColors } from '../theme';
import { useLive } from './data';
import { IlloBoard } from '../ui/Illo';
import { type Pic, activityBlocks } from '../shared/activityBlocks';
import { toast } from './toast';
import { Close, Confirm, Dialog, IconButton, Menu } from './ui';

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const tints = ['var(--border)', 'var(--sunken)', 'color-mix(in srgb, var(--text-tertiary) 25%, transparent)', 'color-mix(in srgb, var(--text-tertiary) 40%, transparent)'];
const tint = (name: string) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return tints[h % tints.length]; };

export function Face({ name, size = 28, ring }: { name: string; size?: number; ring?: string }) {
  return (
    <span className="sb-face" aria-hidden style={{ width: size, height: size, background: tint(name), fontSize: Math.round(size * 0.42), boxShadow: ring ? `0 0 0 2px ${ring}` : undefined }}>
      {Array.from(name.trim() || '?')[0].toUpperCase()}
    </span>
  );
}

export const Faces = ({ names, size = 24, ring = 'var(--bg)' }: { names: string[]; size?: number; ring?: string }) => (
  <span className="sb-faces">{names.slice(0, 4).map((n, i) => <Face key={`${n}${i}`} name={n} size={size} ring={ring} />)}</span>
);

/** The board's saves as cards: who added each, the dot on new ones, pictures loaded with the member key. */
export function useSharedItems(id: string | null): Item[] {
  const items = useLive(() => (id ? sharedItems(id) : []), [id]);
  return useMemo(() => items.map((i): SharedItem => ({ ...i, media: sharedMedia(i.media), file: sharedMedia(i.file) })), [items]);
}

/** D30's head controls: the faces and count (People), then the ink Invite button. */
export function SharedControls({ board, onPeople, onInvite }: { board: SharedBoard; onPeople: () => void; onInvite: () => void }) {
  return (
    <>
      <button className="sb-people press" onClick={onPeople} aria-label={`People, ${board.members.length}`}>
        <Faces names={board.members.map((m) => m.name)} />
        <span className="tnum">{board.members.length}</span>
      </button>
      <Button data-variant="solid" className="sb-invite-btn" onClick={onInvite}><UserPlus size={16} color="currentColor" strokeWidth={1.75} />Invite</Button>
    </>
  );
}

/** D31/D38: the link, when it expires, QR, people from our other boards; Copy link is the primary. */
export function InviteDialog({ board, onClose }: { board: SharedBoard; onClose: () => void }) {
  const c = useColors();
  const [qr, setQr] = useState(false);
  const [known, setKnown] = useState<{ id: string; name: string }[]>([]);
  const [sent, setSent] = useState<string[]>([]);
  useEffect(() => {
    if (!board.invite || board.invite.expiresAt < Date.now()) newInviteLink(board.id).catch(() => {});
    people().then((p) => setKnown(p.filter((x) => !board.members.some((m) => m.name === x.name)))).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const link = board.invite ? inviteLink(board.base, board.invite.code) : null;
  const copy = () => { if (link) void navigator.clipboard.writeText(link).then(() => toast('Link copied')); };
  return (
    <Dialog title={`Invite to ${board.name}`} onClose={onClose} actions={<>
      <Close>Done</Close>
      <Button data-variant="solid" disabled={!link} onClick={copy}>Copy link</Button>
    </>}>
      <div className="field sb-link">{link?.replace(/^https?:\/\//, '') ?? ' '}</div>
      <div className="sb-list">
        {board.invite ? <div className="sb-row"><Hourglass size={16} color={c.textSecondary} strokeWidth={1.75} /><span className="sb-grow">Expires</span><span className="sb-muted">{day(board.invite.expiresAt)}</span></div> : null}
        <button className="sb-row press" onClick={() => setQr((q) => !q)}><QrCode size={16} color={c.textSecondary} strokeWidth={1.75} /><span className="sb-grow">QR code</span></button>
        {qr && link ? <div className="sb-qr"><QR text={link} size={180} /></div> : null}
      </div>
      {known.length ? (
        <div className="sb-list">
          <span className="side-label">From your other boards</span>
          {known.map((p) => {
            const done = sent.includes(p.id);
            return (
              <div key={p.id} className="sb-row">
                <Face name={p.name} />
                <span className="sb-grow">{p.name}</span>
                {done ? <span className="sb-muted sb-inline"><Check size={14} color={c.textSecondary} strokeWidth={1.75} />Invited</span> : (
                  <Button onClick={() => invitePerson(board.id, p.id).then(() => setSent((s) => [...s, p.id])).catch(() => toast("Couldn't invite"))}>Invite</Button>
                )}
              </div>
            );
          })}
        </div>
      ) : null}
    </Dialog>
  );
}

/** D32/D34: people, the link, and the way out. The owner removes people from a row menu. */
export function PeopleDialog({ board, onClose, onGone }: { board: SharedBoard; onClose: () => void; onGone: () => void }) {
  const c = useColors();
  const [menu, setMenu] = useState<{ id: string; name: string; at: { x: number; y: number } } | null>(null);
  const [confirm, setConfirm] = useState<'leave' | 'delete' | null>(null);
  const items = sharedItems(board.id);
  const savesOf = (m: string) => items.filter((i) => i.by === m).length;
  const mine = savesOf(board.me);
  const fail = () => toast("Couldn't reach the board");
  return (
    <>
      <Dialog title="People" onClose={onClose} actions={<>
        {board.owner
          ? <button className="sb-danger press sb-left" onClick={() => setConfirm('delete')}>Delete board for everyone</button>
          : <button className="sb-danger press sb-left" onClick={() => setConfirm('leave')}>Leave board</button>}
        <Close>Done</Close>
      </>}>
        <div className="sb-list">
          {board.members.map((m) => (
            <div key={m.id} className="sb-row sb-person">
              <Face name={m.name} />
              <span className="sb-grow">{m.id === board.me ? 'You' : m.name}</span>
              <span className="sb-muted">{m.owner ? 'Owner' : `Joined ${day(m.joined)}`}</span>
              {board.owner && m.id !== board.me ? (
                <IconButton label={`${m.name}, more`} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ id: m.id, name: m.name, at: { x: r.right, y: r.bottom + 6 } }); }}>
                  <span style={{ fontSize: 18, lineHeight: '18px', color: c.textSecondary }}>···</span>
                </IconButton>
              ) : null}
            </div>
          ))}
        </div>
        <hr className="sb-rule" />
        <div className="sb-list">
          <button className="sb-row press" onClick={() => setOpenInvite(board, onClose)}><Users size={16} color={c.textSecondary} strokeWidth={1.75} /><span className="sb-grow">Invite link</span>{board.invite ? <span className="sb-muted">Expires {day(board.invite.expiresAt)}</span> : null}</button>
          {board.owner && board.invite ? <button className="sb-row press" onClick={() => void turnOffLink(board.id).catch(fail)}><Link2Off size={16} color={c.textSecondary} strokeWidth={1.75} /><span className="sb-grow">Turn off link</span></button> : null}
        </div>
      </Dialog>
      {menu ? (
        <Menu at={{ ...menu.at, alignRight: true }} onClose={() => setMenu(null)} items={[
          { label: `Remove ${menu.name}`, icon: UserMinus, danger: true, onSelect: () => { setMenu(null); void removeMember(board.id, menu.id, false).catch(fail); } },
          { label: `Remove with their ${plural(savesOf(menu.id), 'save')}`, icon: X, danger: true, onSelect: () => { setMenu(null); void removeMember(board.id, menu.id, true).catch(fail); } },
        ]} />
      ) : null}
      {confirm === 'leave' ? (
        <Confirm title={`Leave ${board.name}?`} body={mine ? `Your ${plural(mine, 'save')} ${mine === 1 ? 'stays' : 'stay'} on the board.` : ''} action="Leave"
          onClose={() => setConfirm(null)} onConfirm={() => leave(board.id).then(onGone)} />
      ) : null}
      {confirm === 'delete' ? (
        <Confirm title={`Delete ${board.name} for everyone?`} body={`${plural(board.count, 'save')} and ${plural(board.members.length - 1, 'person', 'people')} lose it.`} action="Delete"
          onClose={() => setConfirm(null)} onConfirm={() => deleteShared(board.id).then(onGone)} />
      ) : null}
    </>
  );
}

// People's "Invite link" row hands over to the Invite dialog (App.tsx listens).
let inviteHandoff: ((b: SharedBoard) => void) | null = null;
export const onInviteHandoff = (f: (b: SharedBoard) => void) => { inviteHandoff = f; return () => { inviteHandoff = null; }; };
const setOpenInvite = (b: SharedBoard, close: () => void) => { close(); inviteHandoff?.(b); };

/** Sharing one of our boards asks the name the others will see, once. */
export function ShareDialog({ boardId, boardName, onClose, onShared }: { boardId: string; boardName: string; onClose: () => void; onShared: (id: string) => void }) {
  const [name, setName] = useState(myName);
  const [busy, setBusy] = useState(false);
  const go = () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    shareBoard(boardId, name).then(onShared).catch(() => { setBusy(false); toast("Couldn't share the board"); });
  };
  return (
    <Dialog title={`Share ${boardName}`} onClose={onClose} actions={<>
      <Close>Cancel</Close>
      <Button data-variant="solid" disabled={!name.trim() || busy} onClick={go}>Share board</Button>
    </>}>
      <label className="label">Your name</label>
      <input autoFocus className="field" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(); }} />
    </Dialog>
  );
}

/** D33: opened from an invite link or an Activity invite. */
export function JoinDialog({ base, code, onClose, onJoined }: { base: string; code: string; onClose: () => void; onJoined: (id: string) => void }) {
  const [p, setP] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(myName);
  const [busy, setBusy] = useState(false);
  useLive(() => 0); // re-render as cover pictures land
  useEffect(() => { preview(base, code).then(setP).catch((e) => setError(e instanceof SyncError ? e.message : "Can't reach the board")); }, [base, code]);
  const go = () => {
    if (!p || !name.trim() || busy) return;
    setBusy(true);
    join(base, code, name).then(onJoined).catch((e) => { setBusy(false); setError(e instanceof SyncError ? e.message : "Can't reach the board"); });
  };
  return (
    <Dialog title={p?.board.name ?? 'Join'} showTitle={false} className="sb-join" onClose={onClose} actions={<>
      <Close>Not now</Close>
      <Button data-variant="solid" disabled={!p || !name.trim() || busy} onClick={go}>Join</Button>
    </>}>
      {/* A board with no pictures yet shows the board illustration, not three blank cards. */}
      {p && !p.covers.length ? <div className="sb-illo" aria-hidden><IlloBoard /></div> : (
        <div className="sb-fan" aria-hidden>
          {[0, 1, 2].map((i) => { const u = sharedMedia(p?.covers[i] ?? null, { base, code }); return <span key={i} className={`sb-fan-${i}`}>{u ? <img src={u} alt="" /> : null}</span>; })}
        </div>
      )}
      <h2 className="display sb-center">{p?.board.name ?? ' '}</h2>
      {p ? <div className="sb-who"><Faces names={p.people} ring="var(--surface-raised)" /><span className="sb-muted">{p.people.length > 3 ? `${p.people.slice(0, 2).join(', ')} and ${p.people.length - 2} more` : p.people.join(', ').replace(/, ([^,]*)$/, ' and $1')}</span></div> : null}
      {error ? <p className="sb-danger sb-center">{error}</p> : null}
      <label className="label">Your name</label>
      <input autoFocus className="field" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(); }} />
    </Dialog>
  );
}

export const activityLine = (a: Activity) =>
  a.kind === 'invite' ? `${a.who} invited you to ${a.boardName}`
    : a.kind === 'joined' ? `${a.who} joined ${a.boardName}`
      : `${a.who} added ${a.count === 1 ? 'a save' : plural(a.count, 'save')} to ${a.boardName}`;

/** D36: invites first, then Today and Earlier. Leaving the place reads everything but invites. */
// Activity, A · By board (stash.pen "Mac · A on chrome E+", picked 1 Dec 2026): invites lead, then each board with
// news from the last day (who did what, and a mosaic of what they added), then Earlier as quiet rows. Empty: the
// board illustration and a quiet way to share a board.
function Mosaic({ pics }: { pics: Pic[] }) {
  const cell = (p: Pic, i: number) => {
    const u = sharedMedia(p.uri);
    return <span key={`${p.uri}${i}`} className="pic">{u ? <img src={u} alt="" /> : null}<span className="who"><Face name={p.who} size={22} ring="#FFFFFF" /></span></span>;
  };
  if (pics.length < 3) return <div className="sb-mosaic" style={{ height: pics.length === 1 ? 260 : 220 }}>{pics.map(cell)}</div>;
  const side = pics.slice(1, 5);
  const cols = side.length > 2 ? [side.slice(0, 2), side.slice(2)] : [side];
  return (
    <div className="sb-mosaic" style={{ height: 260 }}>
      {cell(pics[0], 0)}
      {cols.map((col, k) => <span key={k} className="sb-col2">{col.map((p, i) => cell(p, k * 2 + i + 1))}</span>)}
    </div>
  );
}

export function ActivityView({ openBoard, openJoin, onShare }: { openBoard: (id: string) => void; openJoin: (base: string, code: string) => void; onShare?: () => void }) {
  const c = useColors();
  const list = useLive(activity);
  useEffect(() => () => markActivityRead(), []);
  const { invites, blocks, earlier } = useMemo(() => activityBlocks(list), [list]);
  if (!list.length) {
    return (
      <div className="sb-activity sb-activity-empty">
        <div className="sb-illo" aria-hidden><IlloBoard /></div>
        <span className="strong sb-empty-line">Nothing from friends yet</span>
        {onShare ? <Button onClick={onShare}><UserPlus size={15} color={c.textPrimary} strokeWidth={1.75} />Share a board</Button> : null}
      </div>
    );
  }
  return (
    <div className="sb-activity">
      {invites.map((a) => (
        <div key={a.id} className="sb-invite">
          <Face name={a.who ?? '?'} size={44} />
          <span className="sb-grow sb-col"><span className="strong">{activityLine(a)}</span><span className="label">{timeAgo(a.at)}</span></span>
          <Button onClick={() => void declineInvite(a.id)}>Not now</Button>
          {a.invite?.code ? <Button data-variant="solid" onClick={() => openJoin(a.invite!.base, a.invite!.code!)}>Join</Button> : null}
        </div>
      ))}
      {blocks.map((b) => {
        const cover = sharedMedia(sharedBoard(b.board)?.covers[0] ?? b.pics[0]?.uri ?? null);
        return (
          <button key={b.board} className="sb-block press" onClick={() => openBoard(b.board)}>
            <span className="sb-block-head">
              <span className="cover">{cover ? <img src={cover} alt="" /> : null}</span>
              <span className="strong">{b.name}</span>
              <span className="sb-muted sb-grow ellipsis">{b.who}</span>
              <span className="sb-muted">Open board</span>
            </span>
            {b.pics.length ? <Mosaic pics={b.pics} /> : null}
          </button>
        );
      })}
      {earlier.length ? <span className="side-label">Earlier</span> : null}
      {earlier.map((a) => (
        <button key={a.id} className="sb-event press" onClick={() => a.board && openBoard(a.board)}>
          <Face name={a.who ?? '?'} size={26} />
          <span className="sb-muted sb-grow">{activityLine(a)}</span>
          <span className="label">{timeAgo(a.at)}</span>
        </button>
      ))}
    </div>
  );
}

