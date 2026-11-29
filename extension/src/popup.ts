// E01 popup (saved) and E04 states. Opening the popup from the toolbar saves the current page at
// once; it carries the quick-save sheet's parts: preview, Saved, type and tags, board picker,
// note. Footer: Undo and "Open in Stash". No Done: Chrome closes the popup on click-away.
// Chrome draws the popup window with no motion of its own; inside, only the label crossfade and
// the contextual icon swap move (motion-spec 3.8).
import {
  ArrowUpRight, Ban, Check, CircleAlert, CircleCheck, CloudOff, CopyCheck, EyeOff, LoaderCircle, PenLine, Plus,
  RotateCw, Settings, Undo2, X,
} from 'lucide';
import { type Conn, mediaUrl } from './lib/api.ts';
import { h, icon, type IconNode, logo, send, swap, swapIcon } from './lib/dom.ts';
import { HINT_ICON, slug, TYPE_ICON } from './lib/icons.ts';
import { pairForm } from './lib/pair.ts';
import { getDevice } from './lib/store.ts';
import { type Board, type BoardsResult, type Glance, type SaveRecord, type SaveState, TYPE_LABEL } from './lib/types.ts';

const app = document.getElementById('app') as HTMLElement;
const params = new URLSearchParams(location.search);
// Opened as a small window (toast mode, or Chrome refused openPopup): close on click-away too.
const inWindow = params.has('win');
if (inWindow) window.addEventListener('blur', () => window.close());

let unwatch = () => {};

const getConn = async (): Promise<Conn | null> => {
  const d = await getDevice();
  return d && { baseUrl: d.baseUrl, key: d.key };
};

async function activeTabId(): Promise<number | undefined> {
  return (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
}

const saveActiveTab = async () => send<string>({ type: 'save-tab', tabId: await activeTabId() });

/** The footer's last control (E01): the options page, which the popup had no way into. */
const settingsBtn = () =>
  h('button', { type: 'button', class: 'icon-btn foot-gear', 'aria-label': 'Settings', title: 'Settings', onclick: () => void chrome.runtime.openOptionsPage() }, icon(Settings, 16));

const openInStash = (id?: string) =>
  // shortcut: the desktop app (M4) will own stash://; until then this opens nothing useful.
  chrome.tabs.create({ url: id ? `stash://item/${encodeURIComponent(id)}` : 'stash://' });

async function main(): Promise<void> {
  let saveId = params.get('save');
  let focus = params.get('focus') === 'boards';
  if (!saveId) {
    // Opened by the background for an existing save ("Add to board" in the toast).
    const { open } = (await chrome.storage.session.get('open')) as { open?: { saveId: string; focus?: string; at: number } };
    if (open) {
      void chrome.storage.session.remove('open');
      if (Date.now() - open.at < 5000) {
        saveId = open.saveId;
        focus = open.focus === 'boards';
      }
    }
  }
  watch(saveId ?? (await saveActiveTab()), focus);
}

/** Follows one save record as the background moves it along. */
function watch(id: string, focusBoards = false): void {
  unwatch();
  const key = `save:${id}`;
  let mode = '';
  let update: (rec: SaveRecord) => void = () => {};
  let heard = false;
  const onRec = (rec: SaveRecord) => {
    const m = rec.state === 'unpaired' ? 'pair' : rec.state === 'blocked' ? 'blocked' : 'save';
    if (m !== mode) {
      mode = m;
      update = m === 'pair' ? pairView() : m === 'blocked' ? blockedView(rec) : saveView(rec, focusBoards);
    }
    update(rec);
  };
  const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
    const c = changes[key];
    if (!c?.newValue) return;
    heard = true;
    onRec(c.newValue as SaveRecord);
  };
  chrome.storage.session.onChanged.addListener(listener);
  unwatch = () => chrome.storage.session.onChanged.removeListener(listener);
  void chrome.storage.session.get(key).then((r) => !heard && r[key] && onRec(r[key] as SaveRecord));
}

// ---- E01 saved, and saving / already saved / saved offline / couldn't save

const LABEL: Record<SaveState, string> = {
  saving: 'Saving…', saved: 'Saved', duplicate: 'Already saved', offline: 'Saved offline',
  failed: "Couldn't save", removed: 'Removed', blocked: '', unpaired: '',
};

const STATE_ICON: Partial<Record<SaveState, [IconNode, string]>> = {
  saving: [LoaderCircle, 'spin muted'],
  saved: [CircleCheck, 'ok'],
  duplicate: [CopyCheck, 'dup'], // "Already saved" isn't a success
  offline: [CloudOff, 'muted'],
  failed: [CircleAlert, 'muted'],
  removed: [Undo2, 'muted'],
};

function subText(rec: SaveRecord): string {
  switch (rec.state) {
    case 'saving':
      return rec.host ? `From ${rec.host} · reading the page` : 'Reading the page';
    case 'saved':
      return `From ${rec.item?.source || rec.host}`;
    case 'duplicate':
      return rec.item ? `In Stash since ${shortDate(rec.item.created)}` : '';
    case 'offline':
      return "Syncs when you're back online";
    case 'failed':
      return rec.error ?? '';
    default:
      return '';
  }
}

const shortDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

function saveView(first: SaveRecord, focusBoards: boolean): (rec: SaveRecord) => void {
  const saveId = first.id;
  const thumbIcon = h('span', { class: 'thumb-icon' });
  const thumb = h('div', { class: 'thumb' }, thumbIcon);
  const label = h('div', { class: 'swap status-label' });
  const stateIcon = h('span', { class: 'state-icon' });
  const sub = h('p', { class: 'sub' });
  const chips = h('div', { class: 'chips' });
  const picker = boardPicker(saveId, focusBoards);
  const note = noteField(saveId);
  const undoBtn = h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => void send({ type: 'undo', saveId }) }, icon(Undo2, 18), 'Undo');
  const retryBtn = h('button', { type: 'button', class: 'btn btn-quiet', onclick: async () => watch(await saveActiveTab()) }, icon(RotateCw, 18), 'Try again');
  const openBtn = h(
    'button',
    { type: 'button', class: 'btn btn-quiet btn-strong', onclick: () => openInStash(latest.item?.id) },
    'Open in Stash',
    icon(ArrowUpRight, 18),
  );
  app.replaceChildren(
    h('header', { class: 'head' }, thumb, h('div', { class: 'status' }, h('div', { class: 'status-row' }, label, stateIcon), sub)),
    chips,
    picker.el,
    note.el,
    h('footer', { class: 'foot' }, h('div', { class: 'foot-start' }, undoBtn, retryBtn), h('div', { class: 'foot-end' }, openBtn, settingsBtn())),
  );

  let latest = first;
  let shownLabel = '';
  let shownIcon = '';
  let shownChips = '';
  let shownType = '';
  let shownImg = '';
  let wait = 0;
  let closing = 0;

  const setLabel = (text: string) => {
    if (text === shownLabel) return;
    shownLabel = text;
    if (text) swap(label, document.createTextNode(text));
  };

  const setIcon = (state: SaveState | '') => {
    if (state === shownIcon) return;
    shownIcon = state;
    const spec = state ? STATE_ICON[state] : undefined;
    const el = spec ? icon(spec[0], 18) : null;
    el?.setAttribute('class', spec![1]);
    swapIcon(stateIcon, el);
  };

  const setThumb = async (rec: SaveRecord) => {
    const type = rec.item?.type ?? rec.hint;
    if (type !== shownType) {
      shownType = type;
      thumbIcon.replaceChildren(icon(rec.item ? TYPE_ICON[rec.item.type] : HINT_ICON[rec.hint], 18));
    }
    const want = rec.item?.media || rec.thumb || '';
    if (!want || want === shownImg) return;
    shownImg = want;
    const src = rec.item?.media ? await mediaUrl((await getConn()) ?? { baseUrl: '', key: null }, rec.item.media) : rec.thumb;
    if (!src || shownImg !== want) return;
    const img = h('img', { alt: '' });
    // Fades in on opacity only once decoded, so nothing shifts (motion-spec 2.1).
    img.onload = () => {
      img.classList.add('on');
      thumb.classList.add('has-img');
      setTimeout(() => thumb.querySelectorAll('img').forEach((o) => o !== img && o.remove()), 200);
    };
    img.onerror = () => img.remove();
    img.src = src;
    thumb.append(img);
  };

  return function update(rec: SaveRecord): void {
    latest = rec;
    clearTimeout(wait);
    const s = rec.state;
    // A save that lands within 300ms goes straight to Saved, without a spinner (motion-spec 2.1).
    const early = s === 'saving' && Date.now() - rec.at < 300;
    if (early) wait = window.setTimeout(() => update(latest), 300 - (Date.now() - rec.at));
    setLabel(early ? '' : LABEL[s]);
    setIcon(early ? '' : s);
    sub.textContent = early ? '' : subText(rec);
    void setThumb(rec);

    const item = rec.item;
    if ((s === 'saved' || s === 'duplicate') && item) {
      const k = `${item.type}|${(item.tags ?? []).join(',')}`;
      if (k !== shownChips) {
        shownChips = k;
        drawChips(chips, rec);
      }
    } else if (s === 'saving') {
      if (shownChips !== 'skeleton') {
        shownChips = 'skeleton';
        chips.replaceChildren(...[70, 68, 75].map((w) => h('span', { class: 'skel', style: `width:${w}px` })));
      }
    } else {
      shownChips = '';
      chips.replaceChildren();
    }

    const editable = s === 'saving' || s === 'saved' || s === 'duplicate' || s === 'offline';
    picker.el.hidden = !editable;
    note.el.hidden = !editable;
    if (item) {
      picker.setItem(item.id, rec.boards);
      note.prefill(item.note);
    }
    undoBtn.hidden = !(s === 'saving' || s === 'saved' || s === 'offline');
    retryBtn.hidden = !(s === 'failed' && rec.hint === 'page' && !inWindow);
    openBtn.hidden = !(s === 'saved' || s === 'duplicate');
    if (s === 'removed' && !closing) closing = window.setTimeout(() => window.close(), 1200);
  };
}

// ---- type and tags

let tagFieldOpen = false;

function drawChips(box: HTMLElement, rec: SaveRecord): void {
  const item = rec.item!;
  const tags = item.tags ?? [];
  const setTags = (next: string[]) => void send({ type: 'edit', saveId: rec.id, patch: { tags: next } });
  box.replaceChildren(
    h('span', { class: 'chip chip-type' }, icon(TYPE_ICON[item.type] ?? TYPE_ICON.link, 14), TYPE_LABEL[item.type] ?? 'Link'),
    ...tags.map((t) =>
      h('button', { type: 'button', class: 'chip chip-tag', 'aria-label': `Remove #${t}`, onclick: () => setTags(tags.filter((x) => x !== t)) }, `#${t}`, icon(X, 14)),
    ),
    addTag((t) => !tags.includes(t) && setTags([...tags, t])),
  );
}

/** The "+" chip: opens a field in place; Enter adds and keeps it open, leaving adds what's typed. */
function addTag(onAdd: (tag: string) => void): HTMLElement {
  if (!tagFieldOpen) {
    const btn = h('button', { type: 'button', class: 'chip chip-add', 'aria-label': 'Add tag', onclick: () => {
      tagFieldOpen = true;
      btn.replaceWith(addTag(onAdd));
    } }, icon(Plus, 14));
    return btn;
  }
  const input = h('input', { 'aria-label': 'New tag', placeholder: 'tag', maxlength: 32, spellcheck: 'false', autocapitalize: 'off' });
  const field = h('label', { class: 'chip chip-field' }, '#', input);
  const commit = () => {
    const tag = slug(input.value);
    input.value = '';
    if (tag) onAdd(tag);
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    }
  });
  input.addEventListener('blur', () => {
    if (!field.isConnected) return; // redrawn with the new tag; the new field takes focus
    commit();
    tagFieldOpen = false;
    field.replaceWith(addTag(onAdd));
  });
  queueMicrotask(() => input.focus());
  return field;
}

// ---- board picker: "New", then boards by recent use, each by its cover

function boardPicker(saveId: string, focus: boolean) {
  let boards: Board[] = [];
  let covers: Record<string, string> = {};
  let itemId: string | null = null;
  const picked = new Set<string>();
  const tiles = new Map<string, HTMLButtonElement>();
  const row = h('div', { class: 'board-row' });
  const el = h('section', { class: 'boards', 'aria-label': 'Add to board' }, h('p', { class: 'section-label' }, 'Add to board'), row);
  row.replaceChildren(...[0, 1, 2, 3].map(() => h('span', { class: 'tile-col' }, h('span', { class: 'tile' }))));

  const sync = () => tiles.forEach((t, id) => t.setAttribute('aria-checked', String(picked.has(id))));

  const tile = (b: Board) => {
    const box = h('span', { class: 'tile' });
    const btn = h(
      'button',
      {
        type: 'button',
        class: 'tile-col',
        role: 'checkbox',
        'aria-checked': String(picked.has(b.id)),
        'aria-label': b.name,
        onclick: () => {
          const on = !picked.has(b.id);
          if (on) picked.add(b.id);
          else picked.delete(b.id);
          sync(); // the ring fades over t-micro and the check swaps in; nothing else moves
          void send({ type: 'board', saveId, boardId: b.id, on });
        },
      },
      h('span', { class: 'tile-wrap' }, box, h('span', { class: 'ring' }), h('span', { class: 'badge' }, icon(Check, 12))),
      h('span', { class: 'tile-name' }, b.name),
    );
    const cover = covers[b.id];
    if (cover) {
      void getConn().then(async (c) => {
        const src = c && (await mediaUrl(c, cover));
        if (!src) return;
        const img = h('img', { alt: '' });
        img.onload = () => box.classList.add('has-img');
        img.src = src;
        box.append(img);
      });
    }
    tiles.set(b.id, btn);
    return btn;
  };

  const draw = () => {
    tiles.clear();
    row.replaceChildren(
      h('button', { type: 'button', class: 'tile-col', 'aria-label': 'New board', onclick: naming }, h('span', { class: 'tile tile-new' }, icon(Plus, 20)), h('span', { class: 'tile-name' }, 'New')),
      ...boards.map(tile),
    );
  };

  // "New" turns the row into a name field in place, the same height so the popup doesn't jump.
  function naming(): void {
    const input = h('input', { placeholder: 'Board name', 'aria-label': 'Board name', maxlength: 60 });
    let done = false;
    const finish = async (create: boolean) => {
      if (done) return;
      done = true;
      const name = input.value.trim();
      if (create && name) {
        const b = await send<Board | null>({ type: 'new-board', saveId, name });
        if (b) {
          boards.unshift(b);
          picked.add(b.id);
        }
      }
      draw();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void finish(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        void finish(false);
      }
    });
    input.addEventListener('blur', () => void finish(false));
    row.replaceChildren(h('label', { class: 'field board-field' }, icon(Plus, 16), input));
    input.focus();
  }

  const pickItemBoards = () => {
    if (itemId) for (const b of boards) if (b.items.includes(itemId)) picked.add(b.id);
  };

  void send<BoardsResult>({ type: 'boards' }).then((r) => {
    boards = r.boards;
    covers = r.covers;
    pickItemBoards();
    draw();
    if (focus) (row.children[1] as HTMLElement | undefined)?.focus();
  });

  return {
    el,
    /** Once the item exists: a duplicate shows the boards it's already in. */
    setItem(id: string, recBoards: string[]) {
      if (itemId === id) return;
      itemId = id;
      pickItemBoards();
      for (const b of recBoards) picked.add(b);
      sync();
    },
  };
}

// ---- note

function noteField(saveId: string) {
  const input = h('input', { type: 'text', placeholder: 'Add a note', 'aria-label': 'Note', maxlength: 2000 });
  let sent = '';
  let timer = 0;
  let prefilled = false;
  // Sent through the background, so a note typed just before the popup closes still lands.
  const push = () => {
    clearTimeout(timer);
    const v = input.value.trim();
    if (v === sent) return;
    sent = v;
    void send({ type: 'edit', saveId, patch: { note: v } });
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = window.setTimeout(push, 600);
  });
  input.addEventListener('blur', push);
  input.addEventListener('keydown', (e) => e.key === 'Enter' && input.blur());
  document.addEventListener('visibilitychange', () => document.hidden && push());
  window.addEventListener('pagehide', push);
  return {
    el: h('label', { class: 'note' }, icon(PenLine, 16), input),
    prefill(v: string | null) {
      if (prefilled) return;
      prefilled = true;
      if (v && !input.value) input.value = sent = v;
    },
  };
}

// ---- can't save this page

function blockedView(rec: SaveRecord): () => void {
  const reason = {
    browser: "Chrome doesn't let extensions save its own pages.",
    store: "The Web Store doesn't let extensions in.",
    file: "Files on this computer can't reach your library.",
    never: `You turned Stash off for ${rec.host}.`,
  }[rec.blocked ?? 'browser'];
  const allow =
    rec.blocked === 'never'
      ? h('button', { type: 'button', class: 'btn btn-quiet btn-strong', onclick: async () => watch(await send<string>({ type: 'allow-site', host: rec.host, tabId: rec.tabId })) }, 'Allow this site')
      : h('span');
  app.replaceChildren(
    h(
      'header',
      { class: 'head' },
      h('div', { class: 'thumb thumb-square' }, icon(rec.blocked === 'never' ? EyeOff : Ban, 20)),
      h('div', { class: 'status' }, h('p', { class: 'status-label' }, "Can't save this page"), h('p', { class: 'sub sub-wrap' }, reason)),
    ),
    h('footer', { class: 'foot' }, allow, h('div', { class: 'foot-end' }, h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => openInStash() }, 'Open in Stash', icon(ArrowUpRight, 18)), settingsBtn())),
  );
  return () => {};
}

// ---- not connected: E04 · Pairing v2, type the code from the other device

function pairView(): () => void {
  app.classList.add('pairing');
  app.replaceChildren(
    h('div', { class: 'pair-mark' }, logo(32)),
    h(
      'div',
      { class: 'pair-text' },
      h('p', { class: 'pair-title' }, 'Type the code'),
      h('p', { class: 'pair-hint' }, 'Open Stash on your other device', h('br'), '→ Add a device'),
    ),
    pairForm({ autofocus: true, onPaired: connectedView }),
  );
  return () => {};
}

const count = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

/** Connected (E04 B): the newest saves arrive as proof, then back to saving. */
function connectedView(glance?: Glance): void {
  const tiles = (glance?.recent ?? []).map((media, i) => {
    const tile = h('div', { class: 'glance-tile' });
    // The fourth picture stands for everything else in the library.
    if (i === 3 && glance && glance.saves > 4) tile.append(h('span', { class: 'glance-more' }, `+${(glance.saves - 3).toLocaleString()}`));
    void getConn().then((c) => c && mediaUrl(c, media)).then((src) => {
      if (!src) return;
      const img = h('img', { alt: '', src }) as HTMLImageElement;
      img.onload = () => { img.classList.add('on'); tile.classList.add('has-img'); };
      tile.prepend(img);
    });
    return tile;
  });
  app.replaceChildren(
    ...(tiles.length ? [h('div', { class: 'glance' }, ...tiles)] : []),
    h(
      'div',
      { class: 'pair-text' },
      h('p', { class: 'pair-title pair-title-row' }, icon(CircleCheck, 20), h('span', {}, 'Connected')),
      glance ? h('p', { class: 'pair-hint' }, count(glance.saves, 'save') + (glance.boards ? ` · ${count(glance.boards, 'board')}` : '')) : null,
    ),
    h('button', {
      type: 'button',
      class: 'btn btn-primary btn-block',
      onclick: async () => {
        if (inWindow) return window.close();
        app.classList.remove('pairing');
        watch(await saveActiveTab()); // the click that opened the popup was a save: finish it
      },
    }, inWindow ? 'Done' : 'Save this page'),
  );
}

void main();
