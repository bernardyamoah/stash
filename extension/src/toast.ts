// E03 in-page confirmation. Injected on demand (activeTab) into the page that was saved, drawn
// in a closed shadow root so the page's CSS can't reach it. Plain DOM, no framework.
// Timing: motion-spec 3.8 (enter translateY -8px + opacity 400ms ease, exit 320ms, 4s, paused on
// hover and while the tab is hidden; Undo crossfades to "Removed" and leaves 1.2s later).
import f400 from '../fonts/SchibstedGrotesk-400.woff2';
import f450 from '../fonts/SchibstedGrotesk-450.woff2';
import { h, icon } from './lib/dom.ts';
import { swap } from './lib/dom.ts';
import { HINT_ICON, TYPE_ICON } from './lib/icons.ts';
import { type Msg, TYPE_LABEL, type ToastView } from './lib/types.ts';
import css from './stash.css';

declare global {
  interface Window {
    __stashToast?: boolean;
  }
}

let host: HTMLElement | undefined;
let toast: HTMLElement;
let thumb: HTMLElement;
let body: HTMLElement;
let current: ToastView | undefined;
let shownKey = '';
let thumbSrc: string | undefined;

let timer = 0;
let remaining = 0;
let startedAt = 0;
let hovered = false;
let focused = false;
let waitSaving = 0;
let goneTimer = 0;
let exitTimer = 0;

if (!window.__stashToast) {
  window.__stashToast = true;
  // From bytes, not a URL, so a strict page CSP (font-src) can't block it. The family name is
  // the extension's own, so a page that uses Schibsted Grotesk itself is never touched.
  for (const [data, weight] of [[f400, '400'], [f450, '450']] as const) {
    document.fonts.add(new FontFace('Stash Grotesk', Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), { weight }));
  }
  chrome.runtime.onMessage.addListener((msg: { type?: string; view?: ToastView }) => {
    if (msg?.type === 'stash-toast' && msg.view) show(msg.view);
  });
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));
}

function show(v: ToastView): void {
  const fresh = v.saveId !== current?.saveId;
  current = v;
  clearTimeout(waitSaving);
  // A save that lands within 300ms skips the "Saving…" state (motion-spec 2.1).
  if (v.state === 'saving' && !isShown()) {
    waitSaving = window.setTimeout(() => current?.saveId === v.saveId && current.state === 'saving' && render(v, fresh), 300);
    return;
  }
  render(v, fresh);
}

const isShown = () => !!host?.isConnected && toast.classList.contains('in');

function mount(): void {
  if (host?.isConnected) return;
  host = document.createElement('stash-toast');
  host.style.cssText =
    'all:initial!important;display:block!important;position:fixed!important;top:0!important;right:0!important;z-index:2147483647!important';
  const root = host.attachShadow({ mode: 'closed' });
  thumb = h('div', { class: 'toast-thumb' });
  body = h('div', { class: 'swap toast-body' });
  toast = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }, thumb, body);
  toast.addEventListener('mouseenter', () => ((hovered = true), pause()));
  toast.addEventListener('mouseleave', () => ((hovered = false), resume()));
  toast.addEventListener('focusin', () => ((focused = true), pause()));
  toast.addEventListener('focusout', () => ((focused = false), resume()));
  // @font-face does nothing inside a shadow root (and its URLs would resolve against the page).
  root.append(h('style', {}, css.replace(/@font-face\s*\{[^}]*\}/g, '')), toast);
  document.documentElement.append(host);
  shownKey = '';
  thumbSrc = undefined;
}

function render(v: ToastView, fresh: boolean): void {
  mount();
  clearTimeout(exitTimer);
  clearTimeout(goneTimer);
  if (fresh) {
    thumbSrc = undefined;
    thumb.classList.remove('has-img');
    thumb.replaceChildren();
  }
  setThumb(v);
  const key = `${v.saveId}|${v.state}|${v.type}|${v.tag}|${v.error}`;
  if (key !== shownKey) {
    shownKey = key;
    swap(body, content(v));
  }
  if (!toast.classList.contains('in')) {
    void toast.offsetWidth; // commit the start state so the entrance transitions
    toast.classList.add('in');
  }
  stop();
  if (v.state === 'removed') goneTimer = window.setTimeout(hide, 1200);
  else if (v.state !== 'saving') arm(4000);
}

function setThumb(v: ToastView): void {
  const fallback = () => icon((v.type && TYPE_ICON[v.type]) || HINT_ICON[v.hint], 18);
  if (v.thumb && v.thumb !== thumbSrc) {
    thumbSrc = v.thumb;
    const img = h('img', { alt: '', decoding: 'async' });
    img.onload = () => {
      thumb.replaceChildren(img);
      thumb.classList.add('has-img');
    };
    img.onerror = () => {
      if (!thumb.classList.contains('has-img')) thumb.replaceChildren(fallback());
    };
    img.src = v.thumb;
  }
  if (!thumb.classList.contains('has-img')) thumb.replaceChildren(fallback());
}

function content(v: ToastView): HTMLElement {
  const meta = [v.type && TYPE_LABEL[v.type], v.tag && `#${v.tag}`].filter(Boolean).join(' · ');
  const text: Record<ToastView['state'], [string, string, HTMLElement[]]> = {
    saving: ['Saving…', v.host, []],
    saved: ['Saved to Stash', meta, [action('Add to board', 'open-boards', true), action('Undo', 'undo')]],
    duplicate: ['Already in Stash', meta, [action('Add to board', 'open-boards', true)]],
    offline: ['Saved offline', "Syncs when you're back online", [action('Undo', 'undo')]],
    unpaired: ["Stash isn't connected", 'Pair it with your library', [action('Connect', 'options', true)]],
    blocked: ['Stash is off on this site', v.host, [action('Settings', 'options')]],
    failed: ["Couldn't save this", v.error ?? '', []],
    removed: ['Removed', '', []],
  };
  const [title, sub, actions] = text[v.state];
  return h(
    'div',
    { class: 'toast-row' },
    h('div', { class: 'toast-text' }, h('span', { class: 'toast-title' }, title), sub ? h('span', { class: 'toast-sub' }, sub) : null),
    ...actions,
  );
}

function action(label: string, type: 'undo' | 'open-boards' | 'options', main = false): HTMLButtonElement {
  return h(
    'button',
    {
      type: 'button',
      class: main ? 'toast-act toast-act-main' : 'toast-act',
      onclick: () => {
        const saveId = current?.saveId;
        if (!saveId) return;
        if (type === 'undo') stop(); // "Removed" comes back from the background and sets its own exit
        else hide();
        const msg: Msg = type === 'options' ? { type } : { type, saveId };
        chrome.runtime.sendMessage(msg).catch(() => undefined); // the extension was reloaded under the page
      },
    },
    label,
  );
}

// ---- auto-dismiss: 4s of the toast actually being seen

const held = () => hovered || focused || document.hidden;

function arm(ms: number): void {
  stop();
  remaining = ms;
  resume();
}

function pause(): void {
  if (!timer) return;
  clearTimeout(timer);
  timer = 0;
  remaining -= Date.now() - startedAt;
}

function resume(): void {
  if (timer || remaining <= 0 || held()) return;
  startedAt = Date.now();
  timer = window.setTimeout(() => {
    timer = 0;
    remaining = 0;
    hide();
  }, remaining);
}

function stop(): void {
  clearTimeout(timer);
  timer = 0;
  remaining = 0;
}

function hide(): void {
  if (!host) return;
  stop();
  clearTimeout(goneTimer);
  toast.classList.remove('in'); // leaves the way it came, 320ms
  const leaving = host;
  exitTimer = window.setTimeout(() => {
    leaving.remove();
    if (host === leaving) {
      host = undefined;
      current = undefined;
      hovered = focused = false;
    }
  }, 320);
}
