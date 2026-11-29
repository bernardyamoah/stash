// Shapes shared by the background worker, the popup, the options page and the toast.
// Item and Board follow stash/worker/API.md (the phone's Item plus `updated` and `deleted`).

export type ItemType =
  | 'image' | 'video' | 'audio' | 'article' | 'link' | 'design' | 'post' | 'quote' | 'note' | 'code' | 'colour';

export const TYPE_LABEL: Record<ItemType, string> = {
  image: 'Image', video: 'Video', audio: 'Audio', article: 'Article', link: 'Link', design: 'Design screen',
  post: 'Post', quote: 'Quote', note: 'Note', code: 'Code', colour: 'Colour',
};

export type Item = {
  id: string;
  type: ItemType;
  url: string | null;
  title: string | null;
  source: string | null;
  media: string | null; // a /v1/media/<id> path or an external URL
  tags: string[];
  note: string | null;
  created: number;
  updated?: number;
  deleted?: number | null;
  [field: string]: unknown; // the rest of the phone's Item, sent back untouched
};

export type Board = {
  id: string;
  name: string;
  description: string | null;
  created: number;
  updated: number;
  deleted: number | null;
  items: string[];
};

/** POST /v1/save */
export type SaveBody = { url?: string; text?: string; title?: string; pageUrl?: string; source?: string; imageUrl?: string };

export type MenuKind = 'image' | 'selection' | 'link' | 'page';

export type Settings = {
  baseUrl: string;
  toolbar: 'popup' | 'toast'; // what the toolbar click does
  menus: Record<MenuKind, boolean>;
  neverSave: string[]; // bare hosts, e.g. "figma.com"
};

export type Device = { key: string; id: string; name: string; baseUrl: string; since: number };

export type Blocked = 'browser' | 'store' | 'file' | 'never';

export type SaveState = 'saving' | 'saved' | 'duplicate' | 'offline' | 'blocked' | 'unpaired' | 'failed' | 'removed';

/** One save, from the click to its last state. Lives in chrome.storage.session as `save:<id>`. */
export type SaveRecord = {
  id: string; // also the offline queue entry's id
  tabId: number;
  at: number;
  toast: boolean; // confirmed in the page, not the popup
  hint: SaveHint;
  state: SaveState;
  body: SaveBody;
  host: string;
  thumb?: string; // what the page showed: og:image, or the image itself
  item?: Item;
  blocked?: Blocked;
  error?: string;
  boards: string[]; // boards picked in the popup, applied once the item exists
  extras?: Edit; // edits made before the item exists
  undo?: boolean; // Undo pressed while still saving
  fallback?: boolean; // the toast couldn't show, the popup took over
};

export type SaveHint = 'image' | 'selection' | 'link' | 'page';
export type Edit = { note?: string | null; tags?: string[] };

/** What the toast needs to draw a save. */
export type ToastView = {
  saveId: string;
  state: SaveState;
  thumb?: string;
  type?: ItemType;
  tag?: string;
  host: string;
  hint: SaveHint;
  error?: string;
};

export type Msg =
  | { type: 'save-tab'; tabId?: number }
  | { type: 'undo'; saveId: string }
  | { type: 'edit'; saveId: string; patch: Edit }
  | { type: 'board'; saveId: string; boardId: string; on: boolean }
  | { type: 'new-board'; saveId: string; name: string }
  | { type: 'boards' }
  | { type: 'open-boards'; saveId: string }
  | { type: 'options' }
  | { type: 'pair'; code: string; baseUrl?: string }
  | { type: 'unpair' }
  | { type: 'allow-site'; host: string; tabId: number }
  | { type: 'flush' };

/** The Connected screen (E04 B): how big the library is and its four newest pictures. */
export type Glance = { saves: number; boards: number; recent: string[] };
export type PairResult = { ok: true; glance?: Glance } | { ok: false; status: number; message: string };
export type BoardsResult = { boards: Board[]; covers: Record<string, string> };
