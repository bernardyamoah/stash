// The Tauri bridge (the shell sets withGlobalTauri). In a plain browser every call is a no-op.
type Unlisten = () => void;
type TauriGlobal = {
  core: { invoke<T>(cmd: string, args?: unknown, options?: { headers: Record<string, string> }): Promise<T> };
  event: {
    listen<T>(event: string, fn: (e: { payload: T }) => void): Promise<Unlisten>;
    emitTo(target: string, event: string, payload?: unknown): Promise<void>;
  };
  app: { getVersion(): Promise<string> };
  http: { fetch: typeof fetch };
  opener: { openUrl(url: string): Promise<void> };
  window?: { getCurrentWindow(): {
    setTheme(theme: 'light' | 'dark' | null): Promise<void>;
    isFullscreen(): Promise<boolean>;
    onResized(fn: () => void): Promise<Unlisten>;
  } };
};

export const tauri = (globalThis as { __TAURI__?: TauriGlobal }).__TAURI__;
const WINDOWS = typeof navigator !== 'undefined' && /Windows/.test(navigator.userAgent);

/** Which Stash web view this is: main, tray (the menu-bar popover), frame-N or snap (frames.rs). */
export const windowLabel = (globalThis as { __TAURI_INTERNALS__?: { metadata?: { currentWindow?: { label?: string } } } })
  .__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? 'main';

export const invoke = <T = void>(cmd: string, args?: unknown, headers?: Record<string, string>): Promise<T> =>
  tauri ? tauri.core.invoke<T>(cmd, args, headers && { headers }) : Promise.resolve(undefined as T);

export function listen<T>(event: string, fn: (payload: T) => void): Unlisten {
  if (!tauri) return () => {};
  let off: Unlisten | undefined;
  let gone = false;
  tauri.event.listen<T>(event, (e) => fn(e.payload)).then((u) => (gone ? u() : (off = u)));
  return () => { gone = true; off?.(); };
}

export const emitTo = (target: string, event: string, payload?: unknown) => { tauri?.event.emitTo(target, event, payload); };

/** The window's light or dark appearance (null follows macOS), which the sidebar vibrancy draws in. */
/** Calls `fn` with whether the main window is full screen, now and after each resize (macOS hides the traffic
 *  lights there, so the top bar's toggle moves to the edge). */
export function onFullscreen(fn: (full: boolean) => void): Unlisten {
  const w = tauri?.window?.getCurrentWindow();
  if (!w) return () => {};
  const check = () => { w.isFullscreen().then(fn, () => {}); };
  check();
  let off: Unlisten | undefined;
  let gone = false;
  w.onResized(check).then((u) => { if (gone) u(); else off = u; }, () => {});
  return () => { gone = true; off?.(); };
}

export const setWindowTheme = (choice: 'light' | 'dark' | 'auto') => { tauri?.window?.getCurrentWindow().setTheme(choice === 'auto' ? null : choice).catch(() => {}); };

/** Web links only, in the default browser. */
export function openUrl(url: string | null | undefined) {
  if (!url || !/^https?:\/\//i.test(url)) return;
  if (tauri) tauri.opener.openUrl(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

// unfurl.ts, the reader and sync fetch other sites, which a page can't (CORS). In Tauri those
// requests go through the HTTP plugin, so the shared code runs unchanged.
if (tauri?.http) {
  const pageFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    // *.localhost stays with the page: on Windows Tauri's own IPC is fetch('http://ipc.localhost/…'), and sending it
    // to the HTTP plugin (itself an IPC call) recursed until WebView2 ran out of memory. stash-media files too.
    const remote = /^https?:/i.test(url) && new URL(url, location.href).origin !== location.origin && !/\.localhost$/.test(new URL(url, location.href).hostname);
    return remote ? tauri.http.fetch(input, init) : pageFetch(input, init);
  };
}

/** The shell's page is isolated with COEP require-corp (WebKit has no credentialless), so remote
 *  images come through its stash-media proxy (desktop/src-tauri/src/lib.rs). */
export const img = (uri: string | null) => {
  if (!tauri || !uri) return uri;
  const u = /^https?:\/\//i.test(uri) ? `stash-media://localhost/r?u=${encodeURIComponent(uri)}` : uri;
  // WebView2 serves custom schemes as http://<scheme>.localhost; stored paths keep the macOS form.
  return WINDOWS ? u.replace(/^stash-media:\/\/localhost\//, 'http://stash-media.localhost/') : u;
};
