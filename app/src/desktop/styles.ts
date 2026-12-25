// The desktop layout's own styles (copy/DESIGN.md, Desktop; motion-spec.md section 3). Colours are
// theme.ts tokens, written to :root as CSS variables by App.tsx; no second token set lives here.
import type { Colors } from '../theme';

const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

/** theme.ts colours as --kebab-case variables, plus web.css's --ui-* tokens from the same palette (ui.tsx
 *  imports web.css for the toast), plus the dark-only rules when the palette is dark (its bg is near black). */
export const tokens = (c: Colors) => {
  const isDark = parseInt(c.bg.slice(1, 3), 16) < 0x80;
  return `:root{${Object.entries(c).map(([k, v]) => `--${kebab(k)}:${v}`).join(';')};color-scheme:${isDark ? 'dark' : 'light'};` +
    `--ui-background:${c.surface};--ui-foreground:${c.textPrimary};--ui-muted:${c.sunken};--ui-muted-foreground:${c.textSecondary};--ui-border:${c.border};` +
    // Control edges need 3:1 on the surface: tertiary alone is 2.8:1 in light.
    `--ui-input:color-mix(in srgb,${c.textTertiary} 60%,${c.textSecondary});--ui-primary:${c.ink};--ui-primary-foreground:${c.onInk};--ui-destructive:${c.danger};` +
    `--ui-ring:color-mix(in srgb,${c.accent} 70%,${c.surface});--ui-ring-border:${c.accent};--ui-overlay:rgb(0 0 0/${isDark ? 0.5 : 0.2});--ui-radius:10px;` +
    // web.css's own shadow, for the app's theme: its light-dark() follows the system's.
    `--ui-shadow:0 1px 2px rgb(0 0 0/${isDark ? 0.4 : 0.06}),0 8px 24px -8px rgb(0 0 0/${isDark ? 0.6 : 0.16});` +
    `--ui-font-sans:'Schibsted Grotesk',system-ui,sans-serif;--ui-font-mono:'JetBrainsMono-400',ui-monospace,monospace}` +
    (isDark ? dark : '');
};

// Dark mode (copy/DESIGN.md: Navigation > Desktop sidebar, and "Dark mode controls"; stash.pen
// "Flow · Dark mode fix"). On the Mac the sidebar material draws a warm, wallpaper-tinted grey in
// dark, far above the #0D0D12 panel, so the ground is painted ink (web too): darkest under the
// panel, as light mode's ground sits under its sheet. These rules come before `css` on the page,
// so each carries :root to win.
const dark = String.raw`
:root .app,:root .app[data-shell=true]{background:#08080B}
:root .seg button[aria-checked=true],:root .seg .on span,:root [data-slot=segmented-control-indicator]{background:color-mix(in srgb,var(--text-tertiary) 40%,var(--surface))}
:root .toggle:not([aria-checked=true]),:root [data-slot=switch]:not([data-checked]){background:color-mix(in srgb,var(--text-tertiary) 80%,var(--surface))}
:root .srow .btn-quiet,:root .srow .btn-danger,:root .keys kbd{background:var(--border)}
@media (hover:hover) and (pointer:fine){:root .srow .btn-quiet:hover,:root .srow .btn-danger:hover{background:color-mix(in srgb,var(--text-tertiary) 40%,var(--surface))}}
:root .pick{background:color-mix(in srgb,var(--surface) 85%,transparent);box-shadow:inset 0 0 0 1.5px rgb(255 255 255/.2)}
:root .scrim{background:rgba(0,0,0,.5)}
:root .panel-veil{background:rgb(0 0 0/.2)}
:root .dock-zone{background:color-mix(in srgb,var(--accent) 10%,transparent)}
:root .cmd-preview .board-chip,:root .cmd-keys kbd{background:var(--border)}
:root .filed-row+.filed-row{border-top-color:color-mix(in srgb,var(--text-tertiary) 30%,var(--sunken))}
:root .filed .tag,:root .filed .board-chip,:root .filed .field{background:var(--border)}
:root .cmd-row[data-highlighted],:root .qchip{background:var(--border)}
:root .dialog{box-shadow:0 0 0 1px var(--border),var(--modal)}
:root .lc-view[data-slot=segmented-control]{background:rgb(255 255 255/.07)}
`;

export const css = String.raw`
@layer ui-sdk;
/* --lag: WebKit in Tauri puts a transition's first frame on screen about two frames (32ms) after its
   clock starts, so a slide showed up a third of the way along. Delaying the edge panels' slides by that
   much lets them show from the start at the same moment. The sidebar's close still drops its first two
   frames (the panel's off-screen right edge is drawn only once it moves; a longer delay didn't help).
   shortcut: measured on WebKit, macOS 27; re-measure (screen recording, frame by frame) if WebKit changes. */
:root{--lag:32ms;--ease-out:cubic-bezier(0.23,1,0.32,1);--ease-in-out:cubic-bezier(0.77,0,0.175,1);--ease-drawer:cubic-bezier(0.32,0.72,0,1);
  --float:0 12px 32px rgba(13,13,18,.16);--modal:0 20px 48px rgba(13,13,18,.2);--w400:'SchibstedGrotesk-400';--w450:'SchibstedGrotesk-450';--w550:'SchibstedGrotesk-550';--w600:'SchibstedGrotesk-600'}
html,body,#root{height:100%}
body{margin:0;background:var(--bg);color:var(--text-primary);font:14px/20px var(--w400),system-ui,sans-serif;letter-spacing:-.01em;-webkit-font-smoothing:antialiased;text-wrap:pretty;overflow:hidden;cursor:default}
*{box-sizing:border-box}
/* web.css draws only the toast (ui.tsx); everything else is Stash's own look, unlayered so it wins. */
:where(button:not([data-slot^=toast])){font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:default;text-align:inherit}
:where(a){color:inherit;text-decoration:none}
input,textarea{font:inherit;color:inherit;letter-spacing:inherit}
::selection{background:var(--accent-soft);color:var(--accent-ink)}
:focus-visible{outline:2px solid var(--accent-ink);outline-offset:2px}
.mono{font-family:'JetBrainsMono-400',ui-monospace,monospace}
.label{font:12px/16px var(--w400);letter-spacing:0;color:var(--text-secondary)}
.strong{font-family:var(--w450)}
.title{font:18px/24px var(--w550);letter-spacing:-.01em}
.display{font:22px/28px var(--w550);letter-spacing:-.02em}
.ellipsis{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.tnum{font-variant-numeric:tabular-nums}

/* Press feedback (motion-spec 2.3, same on desktop 3.1): 0.97 in 120ms, back in 160ms. */
.press{transition:transform 160ms var(--ease-out),background-color 150ms ease,color 150ms ease}
.press:active{transform:scale(.97);transition-duration:120ms}

.app{display:flex;height:100vh;position:relative;background:var(--sunken);overflow:hidden}
/* Light paints over the macOS sidebar material too, with the same ground as the web: the material picks up the
   wallpaper and came out blotchy and warm (30 Nov 2026). Dark paints ink over it (the dark block above). */
body:has(.app[data-shell=true]){background:transparent}

/* Chrome E (picked 30 Nov 2026; stash.pen "Chrome variants · Mac and web", E3): a 48 top bar across the window, a
   240 sidebar under it on the window ground, and the content as a card inset 8 from the window's edges. Hiding the
   sidebar slides the card to x 8 on the drawer curve: in 280ms, out 220ms (motion-spec 3.7). */
.tiles{display:flex;gap:6px;padding:6px 8px 8px;flex:none}
.tiles .ibtn{width:76px;height:40px;border-radius:9px;background:var(--surface);box-shadow:inset 0 0 0 .5px var(--border)}
.tiles .ibtn[data-pressed]{background:var(--border);box-shadow:none}
.tiles .rail-dot{top:7px;right:9px}
/* All items: the four newest pictures, live, in a 2 x 2 of rounded cells. */
.tiles .mosaic{display:grid;grid-template-columns:9px 9px;grid-auto-rows:9px;gap:2px}
.tiles .mosaic span{background:var(--sunken);border-radius:3px;overflow:hidden;position:relative}
.tiles .mosaic span::after{content:'';position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px var(--media-outline);pointer-events:none}
.tiles .mosaic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.rail-dot{position:absolute;top:3px;right:3px;width:7px;height:7px}
/* The top bar: the lead holds the toggle (x 206 open; past the lights, or at the edge in full screen and on the
   web, when hidden), then title, search in the middle, and the controls at the end. */
.band{position:absolute;left:0;right:0;top:0;height:44px;display:flex;align-items:center;z-index:3}
/* E+ (after Synara): the toggle and the arrows sit just past the traffic lights (x 80) whether the sidebar is open
   or hidden; at the edge (x 12) in full screen and on the web. Only the title moves. */
.band-lead{position:relative;flex:none;width:256px;height:44px;transition:width 220ms var(--ease-drawer) var(--lag)}
.lead-cluster{position:absolute;top:8px;left:12px;display:flex;gap:3px}
.app[data-shell=true][data-full=false] .lead-cluster{left:80px}
.app[data-side=open] .band-lead{transition-duration:280ms}
.app[data-side=closed] .band-lead{width:114px}
.app[data-shell=true][data-full=false][data-side=closed] .band-lead{width:182px}
.band{--lead:256px}
.app[data-side=closed] .band{--lead:114px}
.app[data-shell=true][data-full=false][data-side=closed] .band{--lead:182px}
.bar{flex:1;min-width:0;height:44px;display:flex;align-items:center;gap:12px;padding:0 12px 0 16px}
.bar-title{flex:1;display:flex;align-items:center;gap:8px;min-width:0;max-width:calc(50vw - 156px - var(--lead))}
.bar-name{font:13px/18px var(--w600);letter-spacing:-.005em}
.bar-search{position:absolute;left:50%;top:8px;width:280px;translate:-50% 0;height:28px;min-width:0;border-radius:7px;background:var(--surface);box-shadow:inset 0 0 0 .5px var(--border);display:flex;align-items:center;gap:8px;padding:0 10px;color:var(--text-tertiary);font:13px/18px var(--w400)}
.bar-search .grow{flex:1;min-width:0}
.bar-end{display:flex;align-items:center;justify-content:flex-end;gap:4px;flex:none;margin-left:auto}
.bar-end .btn{height:28px;padding:0 9px;border-radius:7px}
.bar-end .lcs{gap:4px}
.bar .qchip{height:22px;font-size:12px}
/* View: a pill track with a white thumb that slides (after Synara's SegmentedPicker). */
.lc-view[data-slot=segmented-control]{height:28px;border-radius:14px;padding:2px;background:rgb(0 0 0/.05)}
.lc-view [data-slot=segmented-control-item]{width:32px;height:24px;border-radius:12px}
.lc-view [data-slot=segmented-control-indicator]{border-radius:12px;box-shadow:0 1px 2px rgb(0 0 0/.12);transition:left 300ms var(--ease-drawer),width 300ms var(--ease-drawer)}
/* Too narrow to centre it clear of the controls: the field joins the row and shrinks. */
@media (max-width:1100px){
  .bar-search{position:static;translate:none;width:auto;flex:0 1 240px}
  .bar-title{max-width:none}
}
.bar-rule{width:1px;height:20px;background:var(--border);flex:none}
.bar-add{height:28px;padding:0 10px}
.side-clip{position:absolute;left:0;top:44px;bottom:0;width:256px;overflow:hidden}
.side{position:absolute;inset:0;display:flex;flex-direction:column;padding:0 0 8px;min-height:0;  transition:transform 220ms var(--ease-drawer) var(--lag),opacity 220ms var(--ease-drawer) var(--lag),visibility 0s calc(220ms + var(--lag))}
.app[data-side=closed] .side{transform:translateX(-256px);opacity:.4;visibility:hidden}
.app[data-side=open] .side{transition-duration:280ms,280ms,0s;transition-delay:var(--lag),var(--lag),0s}
.side-head{height:28px;display:flex;align-items:center;justify-content:space-between;padding:0 2px 0 6px;margin-top:6px}
.side-head .ibtn{width:22px;height:22px;border-radius:5px}
.fold{display:inline-flex;align-items:center;gap:4px;height:24px;font:12px/16px var(--w450);color:var(--text-tertiary)}
@media (hover:hover) and (pointer:fine){.fold:hover{color:var(--text-secondary)}}
/* Recent: the two boards opened last, as covers. */
.recent{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:0 4px 4px}
.rtile{display:flex;flex-direction:column;gap:6px;min-width:0;font:13px/16px var(--w450);color:var(--text-primary)}
.rcover{height:76px;border-radius:10px;background:var(--sunken);overflow:hidden;position:relative}
.rcover::after{content:'';position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px var(--media-outline);pointer-events:none}
.rtile[aria-current=page] .rcover::after{box-shadow:inset 0 0 0 2px var(--text-primary)}
.rcover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.side-foot{display:flex;align-items:center;gap:0;padding:8px 8px 0;flex:none}
.side-foot .ibtn[data-pressed]{background:var(--border)}
.side-label{padding:16px 8px 8px;font:14px/19px var(--w400);color:var(--text-secondary)}
.row .thumb.add{background:none;border:1px dashed var(--text-tertiary)}
.row .thumb.add::after{display:none}
.wordmark{display:flex;align-items:center;gap:10px;font:18px/22px var(--w600);letter-spacing:-.4px;color:var(--text-primary)}
.row .thumb{background:var(--sunken);overflow:hidden;position:relative;flex:none}
.row .thumb::after{content:'';position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px var(--media-outline);pointer-events:none}
.row .thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.rows{flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:2px;padding:0 8px 4px}
.row{height:28px;flex:none;display:flex;align-items:center;gap:8px;padding:0 6px;border-radius:6px;font:13px/18px var(--w400);color:var(--text-secondary);transition:color 120ms ease,background-color 120ms ease,box-shadow 120ms ease;width:100%}
.row[aria-current=page]{background:var(--border);color:var(--text-primary);font-family:var(--w450);transition:none}
.row[data-over=true]{background:var(--accent-soft);box-shadow:inset 0 0 0 1.5px var(--accent);color:var(--accent-ink)}
.row .thumb{width:15px;height:15px;border-radius:4px}
.thumb img.fresh{animation:fade 200ms var(--ease-out) 240ms both}
.dot{width:6px;height:6px;border-radius:3px;flex:none}
.ibtn{width:28px;height:28px;border-radius:7px;display:grid;place-items:center;flex:none;position:relative}
@media (hover:hover) and (pointer:fine){
  .row:hover{color:var(--text-primary)}
  .ibtn:hover{background:var(--sunken)}
  .chip:hover{background:var(--sunken)}
  .menu-row:hover,.menu-row[data-active=true]{background:var(--sunken)}
  .btn-primary:hover{background:#3A3540}
  .quiet:hover{color:var(--text-primary)}
  .lrow:hover{background:var(--sunken)}
}
.tip{position:absolute;top:calc(100% + 6px);left:50%;translate:-50% 0;white-space:nowrap;background:var(--ink);color:var(--on-ink);font:12px/16px var(--w450);padding:5px 8px;border-radius:6px;pointer-events:none;transform-origin:top center;z-index:30;
  animation:tip 125ms var(--ease-out)}
.tip[data-instant=true]{animation:none}
.tip.up{top:auto;bottom:calc(100% + 6px);transform-origin:bottom center}
.tip-kbd{margin-left:8px;color:var(--on-ink-muted)}

/* Main column and top bar */
/* clip, not hidden: hidden still lets focus scroll the card sideways when the panel opens on a narrow window. */
.main{flex:1;min-width:0;display:flex;flex-direction:column;background:var(--bg);position:relative;overflow:clip;margin:44px 3px 3px 256px;border:.5px solid var(--border);border-radius:13px;
  transition:transform 220ms var(--ease-drawer) var(--lag)}
/* Hidden: the card at the 8pt inset, under the bar as when open, so the slide is sideways only. */
.app[data-laid=closed] .main{margin-left:3px}
.app[data-side=open] .main{transition-duration:280ms}
.app[data-laid=closed][data-side=open] .main{transform:translateX(253px)}
/* Opening: the card slides right at its wide size, but its content already has the narrow width
   (App.tsx sets data-fit a frame before the slide), so nothing re-flows when it lands. */
.app[data-laid=closed][data-fit=narrow] .main{padding-right:253px}
.app[data-moving=true] .side,.app[data-moving=true] .main{will-change:transform}
/* The frame before an open: the sidebar paints while still off screen, not in the slide's first frame. */
.app[data-moving=true] .side{visibility:visible;transition-delay:var(--lag),var(--lag),0s}
/* Phone-width browser: the card keeps the whole width and the open sidebar floats over it. */
@media (max-width:760px){
  .app .main,.app[data-laid=closed][data-side=open] .main,.app[data-laid=closed][data-fit=narrow] .main{margin:44px 3px 3px 3px;transform:none;padding-right:0}
  .app[data-side=open] .side-clip{z-index:40;overflow:visible}
  .app[data-side=open] .side{background:var(--bg);box-shadow:var(--float);border-radius:0 14px 14px 0}
  .bar-search{flex:0 0 32px;padding:0 9px}
  .bar-search .grow,.bar-search .kbd{display:none}
}
/* Over Settings and Get the apps: the page head's top space (toolbar B has no top bar). */
.topgap{height:20px;flex:none}
.search{flex:1;min-width:180px;max-width:480px;height:32px;border-radius:9px;background:var(--sunken);display:flex;align-items:center;gap:8px;padding:0 10px;position:relative}
.search input{flex:1;min-width:0;width:100%;border:0;background:none;outline:none;font:13px/18px var(--w400);caret-color:var(--accent)}
.search input::placeholder{color:var(--text-tertiary)}
.search:focus-within{box-shadow:inset 0 0 0 1.5px var(--accent)}
.kbd{font:12px/16px var(--w450);color:var(--text-tertiary);flex:none}
.spacer{flex:1}
.seg{position:relative;display:flex;height:28px;border-radius:8px;background:var(--sunken);padding:3px}
.seg button{width:28px;height:22px;display:grid;place-items:center;border-radius:5px;position:relative;z-index:1}
.seg button[aria-checked=true]{background:var(--surface)}
.seg .on{position:absolute;inset:3px;display:flex;pointer-events:none;transition:clip-path 200ms var(--ease-out);z-index:2}
.seg .on span{width:28px;height:22px;display:grid;place-items:center;background:var(--surface);border-radius:5px;box-shadow:0 1px 2px rgba(13,13,18,.08)}
.btn{height:32px;padding:0 12px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;gap:6px;font:13px/18px var(--w450);flex:none;white-space:nowrap}
.btn-primary{background:var(--ink);color:var(--on-ink)}
.btn-quiet,.quiet{color:var(--text-secondary)}
.btn-danger{color:var(--danger)}
.btn-sunken{background:var(--sunken);color:var(--text-primary)}
.btn-line{height:28px;padding:0 10px;border-radius:7px;border:1px solid var(--border);font-size:13px;line-height:16px}
.btn[disabled]{opacity:.4;pointer-events:none}
.chip{height:28px;padding:0 12px;border-radius:999px;border:1px solid var(--border);display:inline-flex;align-items:center;gap:6px;font:13px/16px var(--w450);transition:background-color 150ms ease,color 150ms ease,border-color 150ms ease}
.chip[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:var(--on-ink)}

/* Content area */
.scroll{flex:1;overflow-y:auto;overflow-x:hidden;padding-bottom:48px}
.head{padding:28px 32px 20px;display:flex;flex-direction:column;gap:6px}
.head .title-line{display:flex;align-items:baseline;gap:10px;min-width:0}
.head .title-line .label{flex:none}
.head .row-line{display:flex;align-items:flex-end;justify-content:space-between;gap:16px}
.row-end{display:flex;align-items:center;gap:8px;flex:none}
.lcs{display:flex;align-items:center;gap:8px;flex:none}
/* Masonry (Grid.tsx): one flat list, each card placed in its column by left/top. */
.cols{position:relative}
.cols>.dcard{position:absolute;left:0;top:0}
.empty{display:flex;flex-direction:column;align-items:center;gap:12px;padding:72px 32px;text-align:center}
.illo{display:flex}
.illo[data-first=true]{animation:rise 300ms var(--ease-out) both}
.empty-line{max-width:332px}

/* D19 first run: the four ways in, under the line */
.empty-text{display:flex;flex-direction:column;gap:6px;margin-top:16px}
.empty-text .hint{font-size:14px;line-height:19px;color:var(--text-secondary)}
.ways{width:440px;max-width:100%;margin-top:16px;border:1px solid var(--border);border-radius:14px;background:var(--surface);text-align:left}
.way{height:48px;display:flex;align-items:center;gap:12px;padding:0 12px 0 16px;border-bottom:1px solid var(--border)}
.way:last-child{border-bottom:0}
.way .grow{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.way .strong{font-size:14px;line-height:18px}

/* Cards: Card.tsx inside. Hover fades a pre-rendered shadow under the content block only (3.1). */
.dcard{position:relative;border-radius:14px;transition:opacity 200ms ease}
img{-webkit-user-drag:none}
.dcard[data-dragging=true]{opacity:.35}
.dcard[data-ready=true]>div>div[tabindex]{border-radius:14px;position:relative}
.dcard[data-ready=true]>div>div[tabindex]::after{content:'';position:absolute;inset:0;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.08);opacity:0;transition:opacity 150ms ease;pointer-events:none;z-index:-1}
@media (hover:hover) and (pointer:fine){.dcard[data-ready=true]:hover>div>div[tabindex]::after{opacity:1}}
.dcard>div>div[tabindex]{outline:2px solid transparent;outline-offset:0;transition:outline-color 120ms var(--ease-out)}
.dcard[data-selected=true]>div>div[tabindex],.dcard[data-open=true]>div>div[tabindex]{outline-color:var(--accent)}
.dcard[data-focus]>div>div[tabindex]{outline-color:var(--accent);outline-offset:3px}
.pick{position:absolute;top:8px;right:8px;width:22px;height:22px;border-radius:11px;background:rgb(255 255 255/.85);box-shadow:inset 0 0 0 1.5px rgb(13 13 18/.25);opacity:0;pointer-events:none;transition:opacity 150ms var(--ease-out)}
/* The blur only while the circle shows: a hidden backdrop-filter on every card still costs WebKit a
   layer per card, re-filtered whenever the grid moves. */
.app[data-selecting=true] .pick,.pick:focus-visible{opacity:1;pointer-events:auto;backdrop-filter:blur(8px)}
@media (hover:hover) and (pointer:fine){.dcard:hover .pick{opacity:1;pointer-events:auto;backdrop-filter:blur(8px)}}
.check{position:absolute;top:8px;right:8px;width:22px;height:22px;border-radius:11px;background:var(--accent);display:grid;place-items:center;pointer-events:none;animation:swap 300ms var(--ease-out)}
.dcard.enter{animation:enter 200ms var(--ease-out) both}
.lift{transform:scale(1.03);border-radius:14px;position:relative}
.lift::after{content:'';position:absolute;inset:0;border-radius:14px;box-shadow:var(--float);pointer-events:none}

/* List view */
.list{padding:0 24px;display:flex;flex-direction:column}
.lrow{display:grid;grid-template-columns:48px minmax(0,1fr) 160px 110px 80px;align-items:center;gap:16px;height:60px;padding:0 8px;border-radius:10px}
.lthumb{width:48px;height:40px;border-radius:8px;background:var(--sunken);overflow:hidden;position:relative;display:grid;place-items:center}
.lthumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.lrow[data-selected=true]{background:var(--accent-soft)}
.lrow[data-focus]{outline:2px solid var(--accent);outline-offset:-2px}

/* Search filter column (D06) */
.filters{width:200px;flex:none;padding:4px 0 32px 32px;display:flex;flex-direction:column;gap:20px;overflow-y:auto}
.fgroup{display:flex;flex-direction:column;gap:2px}
.fgroup>.label{padding:0 8px 6px;font-family:var(--w450)}
.fopt{height:30px;display:flex;align-items:center;gap:8px;padding:0 8px;border-radius:6px;font:14px/19px var(--w400);color:var(--text-secondary)}
.fopt[aria-checked=true]{color:var(--text-primary);font-family:var(--w450)}
@media (hover:hover) and (pointer:fine){.fopt:hover{color:var(--text-primary)}}

/* Detail panel (D02): 420px over the grid. In 280ms, out 220ms on the drawer curve, Esc instant (3.2). */
.scrim-click{position:absolute;inset:0;z-index:20}
.panel{position:absolute;top:0;right:0;bottom:0;width:440px;background:var(--bg);border-left:.5px solid var(--border);z-index:21;display:flex;flex-direction:column;
  transform:translateX(100%);visibility:hidden;transition:transform 220ms var(--ease-drawer) var(--lag),visibility 0s calc(220ms + var(--lag));box-shadow:-12px 0 32px rgb(13 13 18/.16)}
.panel[data-open=true]{transform:none;visibility:visible;transition:transform 280ms var(--ease-drawer) var(--lag),visibility 0s}
.panel[data-instant=true]{transition:none}
.panel-veil{position:absolute;inset:0;z-index:20;background:rgb(13 13 18/.08);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);opacity:0;visibility:hidden;
  transition:opacity 220ms var(--ease-out),visibility 0s 220ms}
.panel-veil[data-open=true]{opacity:1;visibility:visible;transition:opacity 280ms var(--ease-out),visibility 0s}
.panel-veil[data-instant=true]{transition:none}
@media (prefers-reduced-motion:reduce){.panel-veil,.panel-veil[data-open=true]{transition-duration:0s}}
.panel:focus{outline:none}
/* Drag to dock (stash.pen "Flow · Drag to dock" F11, F12; docs/drag-to-dock.md): where a carried frame
   would dock, inset 8px in the panel's column. The snap preview's look: accent wash, 1.5px ring. */
.dock-zone{position:absolute;top:8px;right:8px;bottom:8px;width:424px;border-radius:12px;background:color-mix(in srgb,var(--accent) 8%,transparent);
  box-shadow:inset 0 0 0 1.5px var(--accent);z-index:22;pointer-events:none;opacity:0;transition:opacity 120ms ease}
.dock-zone[data-state=near]{opacity:.4}
.dock-zone[data-state=armed]{opacity:1}
.panel-bar{height:44px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 8px}
.panel-body{flex:1;overflow-y:auto;padding:8px 20px 32px;display:flex;flex-direction:column;gap:16px}
/* E+ sheet (after Synara's right dock): flat tabs, a title row of actions, facts on a 96pt label column. */
.ptabs{display:flex;gap:2px}
.ptab{height:28px;padding:0 10px;border-radius:7px;font:13px/16px var(--w450);color:var(--text-secondary)}
.ptab[aria-selected=true]{background:var(--sunken);color:var(--text-primary)}
.ptitle{font:18px/24px var(--w600);letter-spacing:-.2px}
.pactions{display:flex;gap:6px;align-items:center}
.pactions .btn{height:30px;padding:0 12px;border-radius:8px}
.pactions .pmore{width:30px;padding:0}
.facts-list{display:flex;flex-direction:column}
.fact{min-height:36px;display:flex;align-items:center;gap:12px;width:100%;padding:4px 0;font:13px/18px var(--w400);color:var(--text-primary);text-align:left}
.fact>.k{width:96px;flex:none;display:flex;align-items:center;gap:7px;color:var(--text-secondary)}
.fact>.v{flex:1;min-width:0;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.fact>.end{width:24px;height:24px;border-radius:6px;display:grid;place-items:center;flex:none}
.fact .none{color:var(--text-tertiary)}
.fact .board-chip{height:26px;border-radius:7px;border-width:.5px;padding:0 8px 0 3px;font-size:13px}
.fact .board-chip .thumb{width:20px;height:20px}
.fact .tag{height:24px;border:0;background:var(--sunken);font-size:12px;padding:0 6px 0 9px}
.psection{border-top:.5px solid var(--border);padding-top:12px;display:flex;flex-direction:column;gap:8px}
.psection-head{display:inline-flex;align-items:center;gap:4px;font:14px/20px var(--w600);align-self:flex-start}
/* Only when another card replaces the content in an open panel; on open it rides in with the panel. */
.panel-body.swap{animation:fade 150ms ease}
.panel-body.swap.from-below{animation:step-in 240ms var(--ease-out) both;--from:14px}
.panel-body.swap.from-above{animation:step-in 240ms var(--ease-out) both;--from:-14px}
@keyframes step-in{from{opacity:0;transform:translateY(var(--from));filter:blur(4px)}}
@media (prefers-reduced-motion:reduce){.panel-body.swap.from-below,.panel-body.swap.from-above{animation:fade 150ms ease}}
.hero{border-radius:10px;overflow:hidden;background:var(--sunken);position:relative;display:grid;place-items:center}
.hero img,.hero video,.hero iframe{width:100%;height:100%;display:block;object-fit:contain;border:0}
.hero::after{content:'';position:absolute;inset:0;border-radius:10px;box-shadow:inset 0 0 0 1px var(--media-outline);pointer-events:none}
.play{position:absolute;inset:0;display:grid;place-items:center}
.play span{width:56px;height:56px;border-radius:28px;background:#0D0D12A6;display:grid;place-items:center}
.words{padding:24px;font:20px/28px var(--w400);letter-spacing:-.3px;white-space:pre-wrap;user-select:text;width:100%}
.section{display:flex;flex-direction:column;gap:10px}
.section>.label{font-family:var(--w450);letter-spacing:.02em}
.wrap{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.tag{height:26px;border-radius:999px;border:1px solid var(--border);padding:0 10px 0 12px;display:inline-flex;align-items:center;gap:4px;font:13px/16px var(--w450);max-width:100%}
.pill{height:24px;border-radius:999px;background:var(--sunken);padding:0 10px 0 8px;display:inline-flex;align-items:center;gap:6px;font:12px/15px var(--w450);letter-spacing:.02em;min-width:0}
.board-chip{height:32px;border-radius:8px;border:1px solid var(--border);padding:0 10px 0 4px;display:inline-flex;align-items:center;gap:8px;font:13px/18px var(--w450);max-width:100%}
.board-chip .thumb{width:24px;height:24px;border-radius:5px;background:var(--sunken);overflow:hidden;flex:none}
.board-chip .thumb img{width:100%;height:100%;object-fit:cover}
.square{width:26px;height:26px;border-radius:999px;border:1px solid var(--border);display:grid;place-items:center;flex:none}
.field{width:100%;min-height:36px;border-radius:9px;background:var(--sunken);border:0;outline:none;padding:8px 12px;font:14px/20px var(--w400);caret-color:var(--accent);resize:none}
.field:focus{box-shadow:inset 0 0 0 1.5px var(--accent)}
.field::placeholder{color:var(--text-tertiary)}
.note{background:none;padding:0;min-height:22px}
.note:focus{box-shadow:none}
.actions{display:flex;gap:8px;flex-wrap:wrap}
/* The info block, "Note first" (30 Nov 2026): the note as body, then where it's filed in one tonal block. */
.panel .note{font:14px/21px var(--w400)}
.note-wrap{display:flex;align-items:flex-start;gap:10px}
.note-wrap .note{flex:1}
.note-wrap .note::placeholder{color:var(--text-tertiary)}
.note-keep{flex:none;height:26px;padding:0 10px;border-radius:13px;background:var(--sunken);font:13px/16px var(--w550)}
.facts{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;font:13px/18px var(--w400);color:var(--text-secondary)}
.facts .src{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;color:inherit}
.filed{border-radius:14px;background:var(--sunken);padding:6px 14px;display:flex;flex-direction:column;font:13px/18px var(--w400)}
.filed-row{min-height:44px;display:flex;align-items:center;gap:12px;width:100%}
.filed-row+.filed-row{border-top:1px solid var(--border)}
.filed-row>.k{width:48px;flex:none;color:var(--text-secondary)}
.filed-row>.v{flex:1;min-width:0;display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:7px 0;font-family:var(--w450)}
.filed-row>.end{width:32px;height:32px;margin-right:-8px;border-radius:8px;display:grid;place-items:center;flex:none}
.filed .none{font-family:var(--w400);color:var(--text-secondary)}
.filed .tag,.filed .board-chip,.filed .field{border:0;background:var(--surface)}
.filed .board-chip{height:28px}
.filed .board-chip .thumb{width:20px;height:20px}

/* Lightbox for images (3.2): centred, 0.95 to 1 in 220ms, out 180ms */
.lightbox{position:fixed;inset:0;z-index:60;background:rgba(13,13,18,.86);display:grid;place-items:center;animation:fade 220ms var(--ease-out)}
.lightbox img{max-width:92vw;max-height:90vh;border-radius:14px;animation:pop 220ms var(--ease-out)}

/* Reader (D08): a centred 680px column */
.reader{position:absolute;inset:0;z-index:25;background:var(--surface);display:flex;flex-direction:column;animation:fade 200ms var(--ease-out)}
.reader-bar{height:48px;flex:none;display:flex;align-items:center;gap:12px;padding:0 20px}
.reader-col{width:100%;max-width:680px;margin:0 auto;padding:24px 32px 96px;display:flex;flex-direction:column;gap:18px;user-select:text}
.reader-col h1{font:40px/46px var(--w600);letter-spacing:-.04em;margin:0}
.reader-col p,.reader-col li{margin:0;max-width:65ch}
.reader-col h2,.reader-col h3{margin:12px 0 0;font-family:var(--w550);letter-spacing:-.02em}
.reader-col blockquote{margin:0;padding-left:18px;border-left:2px solid var(--border);font-family:'SchibstedGrotesk-400Italic';color:var(--text-secondary)}

/* Popovers and menus grow from their trigger: 0.96 to 1 plus opacity, 180ms (3.5) */
.pop{position:fixed;z-index:50;background:var(--surface-raised);border-radius:14px;box-shadow:var(--float);border:1px solid var(--border);animation:pop 180ms var(--ease-out)}
.menu{padding:5px;min-width:200px;max-height:70vh;overflow-y:auto}
.menu-row{height:28px;width:100%;display:flex;align-items:center;gap:8px;padding:0 8px;border-radius:6px;font:13px/18px var(--w400);color:var(--text-primary)}
.menu-row.danger{color:var(--danger)}
.menu-kbd{margin-left:-2px;font:12px/16px var(--w450);color:var(--text-tertiary);flex:none}
.menu-sep{height:1px;background:var(--border);margin:6px 4px}
.menu-label{padding:6px 10px 4px;font:12px/16px var(--w450);color:var(--text-secondary)}

/* Dialogs: blur-fade in over 400ms (children follow 50ms apart after 100ms) and out over 250ms on
   an ease-out (ui.tsx Dialog); the black 20% backdrop fades with them. */
/* Every dialog dims and blurs what's behind it. */
.scrim{position:fixed;inset:0;z-index:55;background:rgba(0,0,0,.2);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);display:grid;place-items:center;--ease-dialog:cubic-bezier(0,0,.2,1);transition:opacity 400ms var(--ease-dialog)}
.dialog{width:420px;max-width:calc(100vw - 32px);background:var(--surface);border-radius:24px;box-shadow:var(--modal);padding:24px;display:flex;flex-direction:column;gap:16px;
  transition:opacity 400ms var(--ease-dialog),transform 400ms var(--ease-dialog),filter 400ms var(--ease-dialog)}
.dialog>*{transition:opacity 400ms var(--ease-dialog),transform 400ms var(--ease-dialog)}
.dialog>:nth-child(1){transition-delay:100ms}
.dialog>:nth-child(2){transition-delay:150ms}
.dialog>:nth-child(3){transition-delay:200ms}
.dialog>:nth-child(n+4){transition-delay:250ms}
.scrim[data-state=enter]{opacity:0}
.scrim[data-state=enter] .dialog{opacity:0;transform:translateY(20px) scale(.95);filter:blur(10px)}
.scrim[data-state=enter] .dialog>*{opacity:0;transform:translateY(6px)}
.dialog-actions{display:flex;justify-content:flex-end;gap:8px;padding-top:4px}

/* What's new (WhatsNew.tsx): the Mac's one-at-a-time dialog and the web's page. A step swaps picture and text
   with a short fade and 4px rise; reduced motion keeps the fade only. */
.wn-dialog{width:520px}
.group .wn-row{align-items:flex-start}
.wn-video{display:block;margin-top:10px;max-width:520px;aspect-ratio:16/10;border-radius:10px;overflow:hidden;background:var(--sunken)}
.wn-picture{height:260px;border-radius:12px;background:var(--sunken);display:grid;place-items:center;overflow:hidden;animation:wn-in 200ms var(--ease-out) both}
.wn-text{display:flex;flex-direction:column;gap:4px;animation:wn-in 200ms var(--ease-out) both}
.wn-text .title{color:var(--text-primary)}
.wn-text .title+span{font:14px/20px var(--w400);color:var(--text-secondary)}
.wn-dots{display:flex;gap:6px;align-items:center;margin-right:auto}
.wn-dots i{width:6px;height:6px;border-radius:3px;background:var(--border);transition:background-color 150ms ease}
.wn-dots i[data-on=true]{background:var(--text-primary)}
.wn-head{display:flex;align-items:center;gap:8px}
.wn-chip{height:20px;padding:0 8px;border-radius:999px;background:var(--sunken);font:11px/20px var(--w450);letter-spacing:.02em;color:var(--text-secondary)}
.wn-row{align-items:flex-start;padding-top:12px;padding-bottom:12px}
@keyframes wn-in{from{opacity:0;transform:translateY(4px)}}
@media (prefers-reduced-motion:reduce){@keyframes wn-in{from{opacity:0}}}

/* Drop to save (D05) */
.dropzone{position:fixed;inset:0;z-index:70;background:color-mix(in srgb,var(--bg) 86%,transparent);display:grid;place-items:center;padding:24px;pointer-events:none;
  opacity:0;transition:opacity 120ms var(--ease-out)}
.dropzone[data-on=true]{opacity:1;transition-duration:150ms}
.dropzone>div{width:100%;height:100%;border:2px dashed var(--accent);border-radius:24px;display:grid;place-items:center;transform:scale(.98);transition:transform 150ms var(--ease-out)}
.dropzone[data-on=true]>div{transform:none}

/* Multi-select bar (D18) */
.selbar{position:absolute;left:50%;width:max-content;bottom:24px;translate:-50% 0;z-index:22;background:var(--ink);color:var(--on-ink);border-radius:14px;box-shadow:var(--float);display:flex;align-items:center;gap:4px;padding:6px 6px 6px 16px;animation:rise 200ms var(--ease-out)}
.selbar .btn{height:32px;padding:0 12px;color:var(--on-ink)}
.selbar .btn:hover,.selbar .ibtn:hover{background:rgba(255,255,255,.08)}
/* On the ink bar the light hover fill hid the icon; hover lifts the muted icon to full on-ink instead. */
.selbar .btn:hover svg *,.selbar .ibtn:hover svg *{stroke:var(--on-ink)}

/* Settings (D09, D15) */
.settings{max-width:640px;margin:0 auto;padding:8px 32px 48px;display:flex;flex-direction:column;gap:28px}
.group{border:1px solid var(--border);border-radius:14px;background:var(--surface);overflow:hidden}
.srow{min-height:48px;display:flex;align-items:center;gap:12px;padding:8px 14px;border-bottom:1px solid var(--border)}
.srow:last-child{border-bottom:0}
.srow .grow{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
/* Row actions are filled, so their edge (not their label) meets the row's right padding like toggles and keys do. */
.srow .btn-quiet,.srow .btn-danger{height:32px;padding:0 12px;background:var(--sunken);transition:transform 160ms var(--ease-out),background-color 150ms ease}
.srow .btn-quiet{color:var(--text-primary)}
@media (hover:hover) and (pointer:fine){.srow .btn-quiet:hover,.srow .btn-danger:hover{background:var(--border)}}
.keys{display:inline-flex;gap:4px;flex:none}
.keys kbd{min-width:24px;height:24px;padding:0 7px;border:0;border-radius:6px;background:var(--sunken);display:grid;place-items:center;font:12px/16px var(--w450);color:var(--text-secondary)}
.linkrow{width:100%;transition:background-color 150ms ease}
@media (hover:hover) and (pointer:fine){.linkrow:hover{background:var(--sunken)}}
.backlink{align-self:flex-start;display:inline-flex;align-items:center;gap:4px;height:28px;font:14px/18px var(--w450);color:var(--text-secondary);transition:color 150ms ease}
@media (hover:hover) and (pointer:fine){.backlink:hover{color:var(--text-primary)}}
.about-hero{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 0 4px}
.uptodate{margin-top:8px;height:28px;padding:0 12px;border-radius:14px;background:var(--sunken);display:inline-flex;align-items:center;gap:6px;font:13px/16px var(--w450)}
.ubar{display:block;height:3px;margin-top:10px;border-radius:2px;background:var(--border);overflow:hidden}
.ubar>i{display:block;height:100%;background:var(--accent);transform-origin:left;transition:transform 200ms linear}
.toggle{width:36px;height:20px;border-radius:10px;background:var(--border);position:relative;flex:none;transition:background-color 150ms ease}
.toggle::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:8px;background:#fff;box-shadow:0 1px 2px rgba(13,13,18,.2);transition:transform 160ms var(--ease-out)}
.toggle[aria-checked=true]{background:var(--accent)}
.toggle[aria-checked=true]::after{transform:translateX(16px)}
.codes{display:flex;gap:6px;align-items:center}
.codes span{width:36px;height:44px;border-radius:10px;background:var(--sunken);display:grid;place-items:center;font:20px/24px 'JetBrainsMono-400',monospace}
.qr{width:168px;height:168px;border-radius:14px;background:#fff;padding:10px;flex:none}
.qr svg{width:100%;height:100%;display:block}


/* Get the apps page (W04, web only) */
.apps .app-row{min-height:72px}
.app-mark{width:28px;display:grid;place-items:center;flex:none}
.app-btns{display:flex;gap:8px;align-items:center;flex:none}
.app-btns .btn{height:32px;text-decoration:none}
.apps-links{display:flex;gap:24px;font-size:14px;color:var(--text-secondary)}
a.btn{text-decoration:none;color:var(--text-primary)}
a.btn.btn-primary{color:var(--on-ink)}
.apps-links a{display:inline-flex;align-items:center;gap:8px;color:inherit;text-decoration:none}
.dialog-title{display:flex;align-items:center;gap:12px}
.install-steps{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:14px;font-size:15px;line-height:21px}
.install-steps li{display:flex;gap:14px;align-items:flex-start}
.install-steps .num{width:28px;height:28px;border-radius:14px;flex:none;display:grid;place-items:center;background:var(--sunken);font:13px/16px var(--w450);margin-top:-3px}
.apk-meta{display:inline-flex;align-items:center;gap:6px}

/* Pairing v2 (Devices.tsx): D20 popover, D20b/D22 dialogs, D21 to D24 */
.devpop{width:268px;padding:6px}
.dev-row{height:36px;width:100%;display:flex;align-items:center;gap:10px;padding:0 8px;border-radius:8px;font:13px/18px var(--w400);color:var(--text-primary);text-align:left}
.dev-row .grow{flex:1;min-width:0}
.dev-row .dev-value{max-width:120px}
.dev-row.add{font-family:var(--w450)}
.dev-row.install{background:var(--sunken)}
.dev-row.installing{height:auto;padding:9px 8px;flex-direction:column;align-items:stretch;gap:0}
.dev-line{display:flex;align-items:center;gap:10px}
.installing .ubar{margin:8px 0 0 26px}
@media (hover:hover) and (pointer:fine){button.dev-row:hover{background:var(--sunken)}}
.spin-slow{display:grid;animation:spin 1.6s linear infinite}
.dialog.center{align-items:center;text-align:center}
.dialog.center .dialog-actions{align-self:stretch}
.dialog .wide{flex:1}
.add-device{width:420px}
.add-device .dialog-actions{align-items:center}
.add-device .how{padding:0 8px;gap:8px}
.dialog-actions .spacer{flex:1}
/* The command dialog (Command.tsx): high on the screen; a field, type filters, then a list beside a preview. */
.dialog.cmd{position:fixed;inset:14vh 0 auto;margin:0 auto;width:820px;padding:0;gap:0;border-radius:16px;overflow:hidden;color:var(--text-primary);
  transition:opacity 220ms var(--ease-out),transform 220ms var(--ease-out)}
.dialog.cmd[data-starting-style]{opacity:0;transform:translateY(var(--rise,8px)) scale(.96)}
.dialog.cmd[data-from]{--rise:0px}
/* No blur on the box on the way out: WebKit stalls blurring a layer this big. */
.dialog.cmd[data-ending-style]{opacity:0;transform:translateY(8px) scale(.96);transition-duration:300ms;transition-timing-function:cubic-bezier(.25,.46,.45,.94)}
/* The backdrop animates its blur and dim, never its opacity: WebKit drops a backdrop blur the moment its element's opacity changes. */
.scrim.cmd-scrim{transition:background-color 220ms var(--ease-out),-webkit-backdrop-filter 220ms var(--ease-out),backdrop-filter 220ms var(--ease-out)}
.scrim.cmd-scrim:is([data-starting-style],[data-ending-style]){background-color:transparent;-webkit-backdrop-filter:blur(0);backdrop-filter:blur(0)}
.scrim.cmd-scrim[data-ending-style]{transition-duration:300ms;transition-timing-function:cubic-bezier(.25,.46,.45,.94)}
@media (prefers-reduced-motion:reduce){
  .dialog.cmd,.dialog.cmd[data-ending-style],.scrim.cmd-scrim,.scrim.cmd-scrim[data-ending-style]{transition-duration:150ms;transition-timing-function:ease}
  .dialog.cmd:is([data-starting-style],[data-ending-style]){transform:none}
}
.cmd>[data-slot=command]{display:contents}
.cmd-title{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.cmd-types{flex:none}
.cmd-types [data-slot=segmented-control-item]{height:24px;padding:0 9px;font:12px/16px var(--w450)}
/* The body keeps one height while typing, so the dialog never jumps as groups come and go. */
.cmd-body{display:flex;height:min(400px,56vh)}
.cmd-stage{flex:1;min-width:0;display:flex;padding:8px 8px 8px 0}
.cmd-preview,.cmd-none{flex:1;min-width:0;border-radius:12px;background:var(--sunken);padding:16px;display:flex;flex-direction:column;gap:14px;overflow:hidden}
.cmd-none{align-items:center;justify-content:center;gap:10px;font:13px/18px var(--w400);color:var(--text-secondary)}
.cmd-shot{height:236px;flex:none;border-radius:10px;overflow:hidden;background:var(--surface);position:relative;display:grid;place-items:center}
.cmd-shot img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.cmd-shot span{align-self:start;padding:16px;font:15px/22px var(--w400);white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:9;-webkit-box-orient:vertical;overflow:hidden}
.cmd-shot::after{content:'';position:absolute;inset:0;border-radius:10px;box-shadow:inset 0 0 0 1px var(--media-outline);pointer-events:none}
.cmd-meta{display:flex;flex-direction:column;gap:3px;min-width:0}
.cmd-why{font:13px/18px var(--w400);color:var(--text-secondary);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:2px}
.cmd-preview .board-chip{height:26px;border:0;background:var(--surface)}
.cmd-preview .board-chip .thumb{width:18px;height:18px}
@media (max-width:860px){.cmd-stage{display:none}.cmd .cmd-list{width:auto;flex:1}.cmd-types{display:none}}
.cmd-field{display:flex;align-items:center;gap:12px;height:56px;padding:0 14px 0 18px;border-bottom:1px solid var(--border);flex:none}
.cmd-field input{flex:1;min-width:0;background:none;border:0;outline:none;font:17px/22px var(--w400);color:var(--text-primary);caret-color:var(--accent)}
.cmd-list{width:356px;flex:none;overflow-y:auto;padding:8px;display:flex;flex-direction:column;scroll-padding:8px}
.cmd-group{display:flex;flex-direction:column;gap:2px}
.cmd-group-label{height:28px;flex:none;display:flex;align-items:flex-end;padding:0 10px 5px;font:11.5px/14px var(--w450);color:var(--text-tertiary)}
.cmd-row{height:36px;flex:none;display:flex;align-items:center;gap:10px;padding:0 10px;border-radius:9px;width:100%;font:13.5px/18px var(--w400);color:var(--text-primary);text-align:left}
.cmd-row[data-sub]{height:48px}
.cmd-row[data-highlighted]{background:var(--sunken)}
.cmd-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.cmd-text .label{font-size:12px}
.search .grow{flex:1;min-width:0}
.cmd-row .lthumb{width:32px;height:32px;border-radius:6px;flex:none}
.cmd-row .lthumb::after{content:'';position:absolute;inset:0;border-radius:6px;box-shadow:inset 0 0 0 .5px var(--media-outline)}
.cmd-icon{width:20px;height:20px;display:grid;place-items:center;flex:none}
.cmd-row[data-sub] .cmd-icon{width:32px}
.cmd-keys{display:flex;align-items:center;gap:18px;height:40px;padding:0 16px;border-top:1px solid var(--border);flex:none;font:12px/16px var(--w400);color:var(--text-tertiary)}
.cmd-keys>span{display:inline-flex;align-items:center;gap:6px}
.cmd-keys .grow{flex:1}
.cmd-keys kbd{min-width:20px;height:20px;padding:0 6px;border-radius:5px;background:var(--sunken);box-shadow:inset 0 0 0 .5px var(--border);display:grid;place-items:center;font:11px/14px var(--w450);color:var(--text-secondary)}
.qchip{display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 4px 0 10px;border-radius:14px;background:var(--sunken);font:14px/19px var(--w450);color:var(--text-primary);flex:none}
.qchip button{width:20px;height:20px;border-radius:10px;display:grid;place-items:center}
.pair-body{display:flex;flex-direction:column;align-items:center;gap:14px}
.qr.big{position:relative;width:200px;height:200px;padding:12px;border:1px solid var(--border)}
.qr[data-swap]{animation:swap 300ms var(--ease-out)}
.qr-mark{position:absolute;left:50%;top:50%;translate:-50% -50%;padding:3px;border-radius:8px;background:#fff;display:grid}
.pair-code{font-size:32px;line-height:40px;letter-spacing:.06em;color:var(--text-primary);white-space:pre}
.pair-rule{font-size:14px;line-height:20px}
.countdown{display:flex;flex-direction:column;align-items:center;gap:8px}
.countdown .label{display:inline-flex;align-items:center;gap:6px}
.track{width:120px;height:3px;border-radius:2px;background:var(--sunken);overflow:hidden}
.track i{display:block;height:100%;background:var(--text-tertiary);transform-origin:left;transition:transform 1s linear}
.pair-error{display:flex;flex-direction:column;align-items:center;gap:12px;padding:24px 0;font-size:15px}
.tick{width:64px;height:64px;border-radius:32px;background:var(--accent);display:grid;place-items:center;animation:swap 300ms var(--ease-out) both}
.dev-chip{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px;border-radius:9px;border:1px solid var(--border);font:14px/19px var(--w450)}
.how-dialog{width:476px}
.rule{margin:0;font-size:17px;line-height:24px;max-width:400px}
.pdemo{position:relative;width:410px;height:330px;flex:none;overflow:hidden}
.pdemo-mac{position:absolute;left:10px;top:20px;width:362px}
.pdemo-screen{position:relative;height:222px;border-radius:10px 10px 0 0;background:var(--sunken);border:5px solid var(--border);overflow:hidden}
.pdemo-side{position:absolute;left:10px;top:12px;display:flex;flex-direction:column;gap:7px}
.pdemo-side i{display:block;width:40px;height:4px;border-radius:2px;background:var(--border)}
.pdemo-side i:first-child{width:30px;background:var(--text-primary)}
.pdemo-dialog{position:absolute;left:104px;top:50px;width:120px;padding:12px 10px;border-radius:10px;background:var(--surface);box-shadow:var(--float);display:flex;flex-direction:column;align-items:center;gap:10px}
.pdemo-dialog .bar{width:52px;height:5px;border-radius:3px;background:var(--border)}
.pdemo-dialog .boxes{display:flex;gap:2px}
.pdemo-dialog .boxes b{width:12px;height:16px;border-radius:3px;background:var(--sunken);display:grid;place-items:center;font:8px/1 'JetBrainsMono-400',monospace;font-weight:400}
.pdemo-dialog .boxes b:nth-child(4){margin-right:4px}
.pdemo-dialog .btn{display:block;width:88px;height:12px;border-radius:3px;background:var(--ink);padding:0}
.pdemo-base{display:block;height:10px;margin:0 -20px;border-radius:0 0 8px 8px;background:var(--border)}
.pdemo-phone{position:absolute;right:6px;top:100px;width:128px;height:260px;border-radius:22px;border:4px solid var(--text-primary);background:var(--surface);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font-size:10px;color:var(--text-primary)}
.pdemo-qr{width:64px;height:64px;padding:6px;border-radius:8px;border:1px solid var(--border);background:#fff}
.pdemo-qr svg{width:100%;height:100%;display:block}
.onboard{position:fixed;inset:0;z-index:52;background:var(--bg);display:flex;flex-direction:column;align-items:center;overflow-y:auto;animation:fade 200ms var(--ease-out)}
/* Close and Back sit in the title band, level with the traffic lights (centre 23pt), past them in the app. */
.onboard-top{align-self:stretch;height:46px;flex:none;display:flex;align-items:center;padding:2px 16px 0}
/* Mac shell: the traffic lights sit at (21,34), so Back/Close starts past them, centred on their row. */
.app[data-shell=true] .onboard .onboard-top,.app[data-shell=true]~.onboard .onboard-top{padding-left:84px}
.onboard .back{height:28px;padding:0 10px;gap:6px;font-size:13px}
.onboard-col{width:420px;max-width:calc(100vw - 32px);margin:auto 0;padding:24px 0 48px;display:flex;flex-direction:column;align-items:center;gap:16px;text-align:center}
.onboard-col>*{animation:rise 300ms var(--ease-out) both}
.onboard-col>:nth-child(2){animation-delay:40ms}
.onboard-col>:nth-child(3){animation-delay:75ms}
.onboard-col>:nth-child(n+4){animation-delay:105ms}
.onboard-col.narrow{gap:14px}
.onboard-q{font:28px/34px var(--w550);letter-spacing:-.035em;max-width:360px;text-wrap:balance}
.onboard .hint{color:var(--text-secondary);font-size:15px;margin-top:-6px}
.onboard .section{align-self:stretch;display:flex;flex-direction:column;gap:8px;text-align:left}
.choices{align-self:stretch;display:flex;flex-direction:column;gap:10px;margin-top:12px}
.choice{height:48px;display:flex;align-items:center;gap:14px;padding:0 18px;border-radius:14px;background:var(--sunken);font:15px/20px var(--w450);text-align:left}
.choice .grow{flex:1}
.onboard .small{height:28px;font-size:13px;gap:6px}
.onboard .wide{align-self:stretch;height:36px}
.code-input{position:relative;align-self:stretch;display:flex;flex-direction:column;gap:12px;margin:12px 0 6px}
.crow{display:flex;gap:20px}
.cgroup{flex:1;display:flex;gap:8px}
.key-tile{width:56px;height:56px;border-radius:18px;background:var(--sunken);display:grid;place-items:center}
.rec-card{align-self:stretch;display:flex;flex-direction:column;align-items:center;gap:8px;padding:24px 20px 14px;border-radius:16px;background:var(--sunken)}
.cbox{flex:1;height:56px;border-radius:12px;background:var(--sunken);border:1.5px solid transparent;display:grid;place-items:center;font:24px/1 'JetBrainsMono-400',monospace;color:var(--text-primary)}
.cbox[data-on]{border-color:var(--accent)}
.code-input[data-error] .cbox{border-color:var(--danger)}
.code-input input{position:absolute;inset:0;opacity:0;width:100%;caret-color:transparent;font-size:16px}
.fail{align-self:stretch;display:flex;align-items:center;gap:10px;font-size:15px;text-align:left}
.count{display:inline-flex;align-items:center;gap:6px}
.arriving{align-self:center;display:flex;gap:16px;margin-top:40px;width:min(960px,calc(100vw - 48px));justify-content:center;-webkit-mask-image:linear-gradient(#000 40%,transparent);mask-image:linear-gradient(#000 40%,transparent)}
.arriving span{width:220px;height:260px;border-radius:14px;overflow:hidden;background:var(--sunken);animation:rise 300ms var(--ease-out) both;flex:none}
.arriving img{width:100%;height:100%;object-fit:cover;display:block}

@keyframes fade{from{opacity:0}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes pop{from{opacity:0;transform:scale(.96)}}
@keyframes pop-c{from{opacity:0;transform:scale(.95)}}
@keyframes tip{from{opacity:0;transform:scale(.97)}}
@keyframes enter{from{opacity:0;transform:scale(.95)}}
@keyframes rise{from{opacity:0;transform:translateY(8px)}}
@keyframes swap{from{opacity:0;transform:scale(.9);filter:blur(4px)}}

/* Reduced motion (spec 4): keep the fades, drop the movement. */
@media (prefers-reduced-motion:reduce){
  .panel{transform:none;opacity:0;pointer-events:none;transition:opacity 200ms ease,visibility 0s 200ms}
  .panel[data-open=true]{opacity:1;pointer-events:auto}
  .pop,.lightbox img,.selbar,.dcard.enter,.check,.tip,.illo[data-first=true],.tick,.qr[data-swap],.onboard-col>*,.arriving span{animation:fade 200ms ease}
  .spin-slow{animation:none}
  .scrim,.dialog,.dialog>*{transition:opacity 150ms ease;transition-delay:0s}
  .scrim[data-state=enter] .dialog,.scrim[data-state=enter] .dialog>*{transform:none;filter:none}
  .side,.app[data-side=open] .side{transform:none;transition:opacity 150ms ease,visibility 0s 150ms}
  .app[data-side=open] .side{transition-delay:0s}
  .main{transition:none}
  .press:active{transform:none}
  .dropzone>div{transform:none}
  .lift{transform:none}
}
:root{--ease-dialog:cubic-bezier(0,0,.2,1)}
/* ── ui-sdk parts in Stash's look. ui-sdk does the behaviour; web.css (layered, so these win) draws only the toast. ── */
/* Dialogs and confirms: content sits above its backdrop; a blur fade in over 400ms, out over 300ms on an ease-out.
   The backdrop animates its dim and blur, never its opacity: WebKit drops a backdrop blur when opacity changes. */
:is([data-slot=dialog-content],[data-slot=alert-dialog-content]).dialog{z-index:56;height:fit-content;transition:opacity 400ms var(--ease-dialog),transform 400ms var(--ease-dialog),filter 400ms var(--ease-dialog)}
:is([data-slot=dialog-content],[data-slot=alert-dialog-content]).dialog:not(.cmd)[data-starting-style]{opacity:0;transform:translateY(20px) scale(.95);filter:blur(10px)}
:is([data-slot=dialog-content],[data-slot=alert-dialog-content]).dialog:not(.cmd)[data-ending-style]{opacity:0;transform:translateY(8px) scale(.96);filter:blur(6px);transition-duration:300ms;transition-timing-function:cubic-bezier(.25,.46,.45,.94)}
:is([data-slot=dialog-backdrop],[data-slot=alert-dialog-backdrop]).scrim:not(.cmd-scrim){transition:background-color 400ms var(--ease-dialog),-webkit-backdrop-filter 400ms var(--ease-dialog),backdrop-filter 400ms var(--ease-dialog)}
:is([data-slot=dialog-backdrop],[data-slot=alert-dialog-backdrop]).scrim:not(.cmd-scrim):is([data-starting-style],[data-ending-style]){background-color:transparent;-webkit-backdrop-filter:blur(0);backdrop-filter:blur(0)}
:is([data-slot=dialog-backdrop],[data-slot=alert-dialog-backdrop]).scrim[data-ending-style]{transition-duration:300ms;transition-timing-function:cubic-bezier(.25,.46,.45,.94)}
:is([data-slot=dialog-title],[data-slot=alert-dialog-title]){margin:0;font:18px/24px var(--w550);letter-spacing:-.01em;color:var(--text-primary)}
[data-slot=alert-dialog-description]{margin:0;color:var(--text-secondary)}
/* Buttons: a plain one is quiet, solid is ink, destructive is red on sunken (the old .btn family). */
:is([data-slot=button],[data-slot=dialog-close],[data-slot=alert-dialog-close]):not(.ibtn){height:32px;padding:0 12px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;gap:6px;font:13px/18px var(--w450);flex:none;white-space:nowrap;color:var(--text-secondary);transition:background-color 150ms ease,scale 150ms var(--ease-out)}
:is([data-slot=button],[data-slot=dialog-close],[data-slot=alert-dialog-close]):not(.ibtn):active{scale:.97}
:is([data-slot=button],[data-slot=alert-dialog-close])[data-variant=solid]{background:var(--ink);color:var(--on-ink)}
:is([data-slot=button],[data-slot=alert-dialog-close])[data-variant=destructive]{background:var(--sunken);color:var(--danger)}
:is([data-slot=button],[data-slot=dialog-close],[data-slot=alert-dialog-close])[data-disabled]{opacity:.4;pointer-events:none}
@media (hover:hover) and (pointer:fine){:is([data-slot=button],[data-slot=dialog-close],[data-slot=alert-dialog-close]):not(.ibtn,[data-variant]):hover{background:var(--sunken)}}
/* Head controls 2: sort is a word with a chevron. */
.lcs{display:flex;align-items:center;gap:8px;flex:none}
[data-slot=button].hchip{width:auto;min-width:0;aspect-ratio:auto;height:28px;padding:0 10px;gap:6px;border-radius:8px;background:var(--sunken);color:var(--text-primary);font:13px/16px var(--w450);transition:background-color 150ms ease,scale 150ms var(--ease-out)}
[data-slot=button].hchip[data-open]{background:var(--border)}
[data-slot=button].hchip[data-variant=solid]{background:var(--ink);color:var(--on-ink)}
@media (hover:hover) and (pointer:fine){[data-slot=button].hchip:not([data-variant]):hover{background:var(--border)}}
/* Icon buttons keep .ibtn; ui-sdk's Toggle marks the pressed place. */
.subhead{padding:20px 24px 12px;display:flex;flex-direction:column;gap:4px}
.closest{padding:0 32px}
.closest h3{margin:0;padding:4px 0 12px;font-size:14px;line-height:20px}
.closest-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;padding-bottom:24px}
.closest-row button{display:flex;flex-direction:column;gap:10px;text-align:left;padding:0;background:none;border:0;cursor:pointer;min-width:0}
.closest-row .pic{display:block;aspect-ratio:1.45;border-radius:14px;overflow:hidden;background:var(--sunken);box-shadow:inset 0 0 0 1px var(--border)}
.closest-row img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.closest-row .words{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;max-height:60px;margin:14px;font:14px/20px var(--w400);color:var(--text-primary);overflow:hidden}
.closest-row .skel{display:flex;flex-direction:column;gap:10px;animation:skel 1.2s ease-in-out infinite alternate}
.closest-row .skel .pic{box-shadow:none}
.closest-row .skel .bar{height:10px;border-radius:5px;background:var(--sunken)}
@keyframes skel{from{opacity:1}to{opacity:.55}}
@media (prefers-reduced-motion:reduce){.closest-row .skel{animation:none}}
.closest-row .why{color:var(--text-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* Tooltips: the ink label, 125ms grow, instant within a group. */
[data-slot=tooltip-content]{z-index:70;padding:5px 8px;border-radius:6px;background:var(--ink);color:var(--on-ink);font:12px/16px var(--w450);white-space:nowrap;pointer-events:none;transform-origin:var(--transform-origin);transition:opacity 125ms var(--ease-out),scale 125ms var(--ease-out)}
[data-slot=tooltip-content][data-starting-style]{opacity:0;scale:.97}
:is([data-slot=tooltip-content][data-instant],[data-slot=tooltip-content][data-ending-style]){transition:none}
[data-slot=tooltip-shortcut]{margin-left:8px;color:var(--on-ink-muted);font:inherit}
[data-slot=tooltip-shortcut] kbd{all:unset}
/* Menus: the old pop and rows; grow from the trigger in 150ms, close at once. */
[data-slot=menu-content]{z-index:50;padding:5px;min-width:200px;max-height:70vh;overflow-y:auto;background:var(--surface-raised);border-radius:14px;box-shadow:var(--float);border:1px solid var(--border);outline:none;transform-origin:var(--transform-origin);transition:opacity 150ms var(--ease-out),scale 150ms var(--ease-out)}
[data-slot=menu-content][data-starting-style]{opacity:0;scale:.96}
[data-slot=menu-content][data-ending-style]{transition:none}
[data-slot=menu-item]{height:28px;width:100%;box-sizing:border-box;display:flex;align-items:center;gap:8px;padding:0 8px;border-radius:6px;font:13px/18px var(--w400);color:var(--text-primary);outline:none;cursor:default}
[data-slot=menu-item][data-highlighted]{background:var(--sunken)}
[data-slot=menu-item]:is([data-destructive],[data-variant=destructive]){color:var(--danger)}
[data-slot=menu-item][data-disabled]{opacity:.4}
[data-slot=menu-item-icon]{display:inline-flex;color:var(--text-secondary)}
[data-slot=menu-item]:is([data-destructive],[data-variant=destructive]) [data-slot=menu-item-icon]{color:var(--danger)}
[data-slot=menu-shortcut]{margin-left:auto;font:12px/16px var(--w450);color:var(--text-tertiary);flex:none}
[data-slot=menu-group-label]{padding:6px 10px 4px;font:12px/16px var(--w450);color:var(--text-secondary)}
[data-slot=menu-separator]{height:1px;background:var(--border);margin:6px 4px;border:0}
/* The switch: the old toggle. */
[data-slot=switch]{width:36px;height:20px;padding:0;border:0;border-radius:10px;background:var(--border);position:relative;flex:none;display:inline-block;transition:background-color 150ms ease}
[data-slot=switch][data-checked]{background:var(--accent)}
[data-slot=switch-thumb]{position:absolute;top:2px;left:2px;width:16px;height:16px;margin:0;border-radius:8px;background:#fff;box-shadow:0 1px 2px rgba(13,13,18,.2);transition:transform 160ms var(--ease-out)}
[data-slot=switch-thumb][data-checked]{background:#fff;transform:translateX(16px)}
/* Segmented controls: the old .seg (sunken track, a raised square for the one that's on). */
[data-slot=segmented-control]{position:relative;display:inline-flex;height:28px;box-sizing:border-box;border:0;border-radius:8px;background:var(--sunken);padding:3px;gap:0}
[data-slot=segmented-control-item]{position:relative;z-index:1;min-width:28px;height:22px;padding:0 8px;border:0;border-radius:5px;display:inline-grid;place-items:center;background:none;font:13px/16px var(--w450);color:var(--text-secondary);outline-offset:1px}
[data-slot=segmented-control-item][data-checked]{color:var(--text-primary)}
.lc-view [data-slot=segmented-control-item]{width:28px;padding:0}
[data-slot=segmented-control-indicator]{position:absolute;z-index:0;border:0;outline:0;border-radius:5px;background:var(--surface);box-shadow:0 1px 2px rgba(13,13,18,.08);transition:left 200ms var(--ease-out),width 200ms var(--ease-out)}
/* Toasts (web.css's card) rise in and fade out. */
[data-slot=toast]{transition:opacity 200ms var(--ease-out),translate 200ms var(--ease-out)}
[data-slot=toast]:is([data-starting-style],[data-ending-style]){opacity:0;translate:0 8px}
@media (prefers-reduced-motion:reduce){
  [data-slot]:is([data-starting-style],[data-ending-style]){transform:none;translate:none;scale:none;filter:none}
}
/* Shared boards and Activity (Shared.tsx; DESIGN.md Shared boards, Notifications). Faces are initials on ink tints. */
.sb-face{display:inline-flex;align-items:center;justify-content:center;border-radius:50%;flex:none;font-family:var(--w450);color:var(--text-primary)}
.sb-faces{display:inline-flex}
.sb-faces>.sb-face+.sb-face{margin-left:-8px}
.sb-people{height:32px;display:inline-flex;align-items:center;gap:8px;padding:0 10px 0 6px;border-radius:8px;font:13px/16px var(--w400);color:var(--text-secondary)}
@media (hover:hover) and (pointer:fine){.sb-people:hover{background:var(--sunken)}}
.sb-invite-btn{gap:6px}
.sb-list{display:flex;flex-direction:column}
.sb-row{min-height:40px;display:flex;align-items:center;gap:12px;font:14px/18px var(--w400);color:var(--text-primary);text-align:left;width:100%}
.sb-person{min-height:44px;padding:0 8px;border-radius:8px}
.sb-grow{flex:1;min-width:0}
.sb-col{display:flex;flex-direction:column;gap:2px}
.sb-muted{color:var(--text-secondary)}
.sb-inline{display:inline-flex;align-items:center;gap:6px}
.sb-center{text-align:center}
.sb-danger{color:var(--danger);font:13px/16px var(--w400)}
.sb-left{margin-right:auto}
.sb-rule{border:0;border-top:1px solid var(--border);margin:0}
.sb-link{display:flex;align-items:center;min-height:40px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.sb-qr{display:flex;justify-content:center;padding:8px 0}
.sb-join{align-items:stretch}
.sb-fan{position:relative;width:180px;height:140px;margin:8px auto 4px}
.sb-fan>span{position:absolute;width:84px;height:112px;border-radius:12px;overflow:hidden;background:var(--sunken);box-shadow:inset 0 0 0 1px var(--media-outline)}
.sb-fan>span img{width:100%;height:100%;object-fit:cover;display:block}
.sb-fan-0{left:0;top:18px;rotate:-6deg}.sb-fan-1{left:46px;top:0}.sb-fan-2{left:92px;top:18px;rotate:6deg}
.sb-illo{display:flex;justify-content:center;margin:8px 0 4px}
.sb-who{display:flex;align-items:center;justify-content:center;gap:8px;font:13px/16px var(--w400)}
.sb-activity{max-width:720px;width:100%;margin:0 auto;padding:24px 32px 32px;display:flex;flex-direction:column;gap:8px}
.sb-activity-empty{min-height:100%;align-items:center;justify-content:center;gap:16px;padding-bottom:80px}
.sb-empty-line{font:16px/22px var(--w550)}
.sb-activity-empty .btn,.sb-activity-empty button{background:var(--sunken)}
.sb-block{display:flex;flex-direction:column;gap:10px;padding:18px 0 6px;text-align:left;color:var(--text-primary);font:14px/18px var(--w400)}
.sb-block-head{display:flex;align-items:center;gap:10px;min-width:0}
.sb-block-head .strong{font:15px/20px var(--w550)}
.sb-block-head .cover{width:32px;height:32px;border-radius:8px;overflow:hidden;background:var(--sunken);flex:none}
.sb-block-head .cover img{width:100%;height:100%;object-fit:cover;display:block}
.sb-mosaic{display:flex;gap:4px;border-radius:12px;overflow:hidden}
.sb-mosaic .pic{position:relative;flex:1;min-width:0;overflow:hidden;background:var(--sunken)}
.sb-mosaic .pic::after{content:'';position:absolute;inset:0;box-shadow:inset 0 0 0 1px var(--media-outline);pointer-events:none}
.sb-mosaic .sb-col2{width:170px;flex:none;display:flex;flex-direction:column;gap:4px}
.sb-mosaic img{width:100%;height:100%;object-fit:cover;display:block}
.sb-mosaic .who{position:absolute;left:10px;bottom:10px}
@media (hover:hover) and (pointer:fine){.sb-block:hover .sb-mosaic img{opacity:.94}}
.sb-activity .head{padding-left:0;padding-right:0}
.sb-activity .side-label{padding:20px 0 8px;font:12px/16px var(--w450)}
.sb-invite{display:flex;align-items:center;gap:12px;padding:12px;border-radius:12px;background:var(--sunken);font:14px/18px var(--w400)}
.sb-event{display:flex;align-items:center;gap:10px;padding:6px 8px;border-radius:8px;text-align:left;font:14px/18px var(--w400);color:var(--text-primary)}
@media (hover:hover) and (pointer:fine){.sb-event:hover{background:var(--sunken)}}
.sb-line{display:flex;gap:8px;align-items:baseline}
.sb-thumbs{display:flex;gap:6px;padding-top:8px}
.sb-thumbs>span{width:72px;height:72px;border-radius:10px;overflow:hidden;background:var(--sunken);box-shadow:inset 0 0 0 1px var(--media-outline)}
.sb-thumbs img{width:100%;height:100%;object-fit:cover;display:block}

`;
