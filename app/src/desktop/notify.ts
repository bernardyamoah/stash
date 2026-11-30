// System notifications for shared boards (DESIGN.md Notifications), from what a sync round found:
// the Mac through tauri-plugin-notification, a browser through the Notification API. Only while
// Stash isn't the window in front; in front, the bell's dot and the counts already say it.
import type { Activity } from '../sync/shared';
import { tauri } from './tauri';

type TauriNotification = {
  isPermissionGranted(): Promise<boolean>;
  requestPermission(): Promise<string>;
  sendNotification(o: { title: string; body?: string }): void;
};
const plugin = () => (tauri as unknown as { notification?: TauriNotification } | undefined)?.notification;

export const title = (a: Activity) =>
  a.kind === 'invite' ? `${a.who} invited you to ${a.boardName}`
    : a.kind === 'joined' ? `${a.who} joined ${a.boardName}`
      : `${a.who} added ${a.count === 1 ? 'a save' : `${a.count} saves`}`;
const body = (a: Activity) => (a.kind === 'saved' ? a.boardName ?? undefined : undefined);

/** Asks once. A browser only asks from a click, so the web calls this from the bell. */
export async function askToNotify() {
  const p = plugin();
  if (p) { if (!(await p.isPermissionGranted())) await p.requestPermission(); return; }
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') await Notification.requestPermission();
}

export async function notifyActivity(list: Activity[]) {
  if (!list.length || (typeof document !== 'undefined' && document.hasFocus())) return;
  const p = plugin();
  if (p) {
    if (!(await p.isPermissionGranted())) return;
    for (const a of list) p.sendNotification({ title: title(a), body: body(a) });
    return;
  }
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  for (const a of list) {
    const n = new Notification(title(a), { body: body(a), tag: `${a.kind}:${a.board}:${a.who}` });
    n.onclick = () => { window.focus(); n.close(); };
  }
}
