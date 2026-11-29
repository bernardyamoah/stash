// The desktop layout's own styles (copy/DESIGN.md, Desktop; motion-spec.md section 3). Colours are
// theme.ts tokens, written to :root as CSS variables by App.tsx; no second token set lives here.
import type { Colors } from '../theme';

const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

/** theme.ts colours as --kebab-case variables, plus the kit toast's names (toast.css). */
export const tokens = (c: Colors) =>
  `:root{${Object.entries(c).map(([k, v]) => `--${kebab(k)}:${v}`).join(';')};` +
  `--toast-bg:${c.ink};--toast-fg:${c.onInk};--toast-action:${c.accentOnInk};--live:${c.success};` +
  `--toast-font:14px/19px 'SchibstedGrotesk-450',system-ui,sans-serif}`;

export const css = String.raw`
:root{--ease-out:cubic-bezier(0.23,1,0.32,1);--ease-in-out:cubic-bezier(0.77,0,0.175,1);--ease-drawer:cubic-bezier(0.32,0.72,0,1);
  --float:0 12px 32px rgba(13,13,18,.16);--modal:0 20px 48px rgba(13,13,18,.2);--w400:'SchibstedGrotesk-400';--w450:'SchibstedGrotesk-450';--w550:'SchibstedGrotesk-550';--w600:'SchibstedGrotesk-600'}
html,body,#root{height:100%}
body{margin:0;background:var(--bg);color:var(--text-primary);font:15px/22px var(--w400),system-ui,sans-serif;letter-spacing:-.01em;-webkit-font-smoothing:antialiased;text-wrap:pretty;overflow:hidden;cursor:default}
*{box-sizing:border-box}
button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:default;text-align:inherit}
input,textarea{font:inherit;color:inherit;letter-spacing:inherit}
::selection{background:var(--accent-soft);color:var(--accent-ink)}
:focus-visible{outline:2px solid var(--accent-ink);outline-offset:2px}
.mono{font-family:'JetBrainsMono-400',ui-monospace,monospace}
.label{font:12px/16px var(--w400);letter-spacing:0;color:var(--text-secondary)}
.strong{font-family:var(--w450)}
.title{font:20px/26px var(--w550);letter-spacing:-.02em}
.display{font:28px/34px var(--w550);letter-spacing:-.035em}
.ellipsis{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.tnum{font-variant-numeric:tabular-nums}

/* Press feedback (motion-spec 2.3, same on desktop 3.1): 0.97 in 120ms, back in 160ms. */
.press{transition:transform 160ms var(--ease-out),background-color 150ms ease,color 150ms ease}
.press:active{transform:scale(.97);transition-duration:120ms}

.app{display:flex;height:100vh;position:relative}
.drag{position:absolute;inset:0 0 auto 0;height:52px}

/* Sidebar: text and content only (DESIGN.md Navigation) */
.side{width:240px;flex:none;display:flex;flex-direction:column;height:100%;padding:56px 12px 12px;position:relative}
.wordmark{font:28px/34px var(--w600);letter-spacing:-.035em;padding:0 8px 18px}
.rows{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:2px;margin:0 -4px;padding:0 4px}
.row{height:32px;display:flex;align-items:center;gap:10px;padding:0 8px;border-radius:6px;font:14px/19px var(--w400);color:var(--text-secondary);transition:color 120ms ease,background-color 120ms ease,box-shadow 120ms ease;width:100%}
.row[aria-current=page]{color:var(--text-primary);font-family:var(--w450);transition:none}
.row[data-over=true]{background:var(--accent-soft);box-shadow:inset 0 0 0 1.5px var(--accent);color:var(--accent-ink)}
.row .thumb{width:22px;height:22px;border-radius:6px;flex:none;background:var(--sunken);overflow:hidden;position:relative}
.row .thumb img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.thumb img.fresh{animation:fade 200ms var(--ease-out) 240ms both}
.gap{height:14px;flex:none}
.dot{width:6px;height:6px;border-radius:3px;flex:none}
.side-foot{display:flex;align-items:center;gap:4px;padding:10px 4px 0 8px}
.sync{flex:1;display:flex;align-items:center;gap:7px;min-width:0}
.ibtn{width:32px;height:32px;border-radius:8px;display:grid;place-items:center;flex:none;position:relative}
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

/* Main column and top bar */
.main{flex:1;min-width:0;display:flex;flex-direction:column;background:var(--bg);position:relative;overflow:hidden}
.topbar{height:64px;flex:none;display:flex;align-items:center;gap:12px;padding:12px 32px 8px;position:relative}
.search{flex:1;max-width:520px;height:40px;border-radius:12px;background:var(--sunken);display:flex;align-items:center;gap:10px;padding:0 12px;position:relative}
.search input{flex:1;border:0;background:none;outline:none;font:15px/22px var(--w400);caret-color:var(--accent)}
.search input::placeholder{color:var(--text-tertiary)}
.search:focus-within{box-shadow:inset 0 0 0 1.5px var(--accent)}
.kbd{font:12px/16px var(--w450);color:var(--text-tertiary);flex:none}
.spacer{flex:1}
.seg{position:relative;display:flex;height:32px;border-radius:9px;background:var(--sunken);padding:3px}
.seg button{width:32px;height:26px;display:grid;place-items:center;border-radius:6px;position:relative;z-index:1}
.seg .on{position:absolute;inset:3px;display:flex;pointer-events:none;transition:clip-path 200ms var(--ease-out);z-index:2}
.seg .on span{width:32px;height:26px;display:grid;place-items:center;background:var(--surface);border-radius:6px;box-shadow:0 1px 2px rgba(13,13,18,.08)}
.btn{height:40px;padding:0 16px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;gap:8px;font:14px/19px var(--w450);flex:none;white-space:nowrap}
.btn-primary{background:var(--ink);color:var(--on-ink)}
.btn-quiet,.quiet{color:var(--text-secondary)}
.btn-danger{color:var(--danger)}
.btn[disabled]{opacity:.4;pointer-events:none}
.chip{height:32px;padding:0 14px;border-radius:999px;border:1px solid var(--border);display:inline-flex;align-items:center;gap:6px;font:13px/16px var(--w450);transition:background-color 150ms ease,color 150ms ease,border-color 150ms ease}
.chip[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:var(--on-ink)}

/* Content area */
.scroll{flex:1;overflow-y:auto;overflow-x:hidden;padding-bottom:48px}
.head{padding:8px 32px 20px;display:flex;flex-direction:column;gap:6px}
.head .row-line{display:flex;align-items:flex-end;justify-content:space-between;gap:16px}
.cols{display:flex;gap:16px;padding:0 32px;align-items:flex-start}
.col{display:flex;flex-direction:column;gap:16px;min-width:0}
.empty{display:flex;flex-direction:column;align-items:center;gap:12px;padding:96px 32px;text-align:center;color:var(--text-secondary)}

/* Cards: Card.tsx inside. Hover fades a pre-rendered shadow under the content block only (3.1). */
.dcard{position:relative;border-radius:14px;transition:opacity 200ms ease}
img{-webkit-user-drag:none}
.dcard[data-dragging=true]{opacity:.35}
.dcard[data-ready=true]>div>div[tabindex]{border-radius:14px;position:relative}
.dcard[data-ready=true]>div>div[tabindex]::after{content:'';position:absolute;inset:0;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.08);opacity:0;transition:opacity 150ms ease;pointer-events:none;z-index:-1}
@media (hover:hover) and (pointer:fine){.dcard[data-ready=true]:hover>div>div[tabindex]::after{opacity:1}}
.dcard>div>div[tabindex]{outline:2px solid transparent;outline-offset:0;transition:outline-color 120ms var(--ease-out)}
.dcard[data-selected=true]>div>div[tabindex],.dcard[data-open=true]>div>div[tabindex]{outline-color:var(--accent)}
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

/* Search filter column (D06) */
.filters{width:200px;flex:none;padding:4px 0 32px 32px;display:flex;flex-direction:column;gap:20px;overflow-y:auto}
.fgroup{display:flex;flex-direction:column;gap:2px}
.fgroup>.label{padding:0 8px 6px;font-family:var(--w450)}
.fopt{height:30px;display:flex;align-items:center;gap:8px;padding:0 8px;border-radius:6px;font:14px/19px var(--w400);color:var(--text-secondary)}
.fopt[aria-checked=true]{color:var(--text-primary);font-family:var(--w450)}
@media (hover:hover) and (pointer:fine){.fopt:hover{color:var(--text-primary)}}

/* Detail panel (D02): 420px over the grid. In 280ms, out 220ms, Esc instant (3.2). */
.scrim-click{position:absolute;inset:0;z-index:20}
.panel{position:absolute;top:0;right:0;bottom:0;width:420px;background:var(--surface);border-left:1px solid var(--border);z-index:21;display:flex;flex-direction:column;
  transform:translateX(100%);visibility:hidden;transition:transform 220ms var(--ease-out),visibility 0s 220ms;box-shadow:var(--float)}
.panel[data-open=true]{transform:none;visibility:visible;transition:transform 280ms var(--ease-out),visibility 0s}
.panel[data-instant=true]{transition:none}
.panel-bar{height:56px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 12px 0 20px}
.panel-body{flex:1;overflow-y:auto;padding:0 24px 32px;display:flex;flex-direction:column;gap:24px;animation:fade 150ms ease}
.hero{border-radius:14px;overflow:hidden;background:var(--sunken);position:relative;display:grid;place-items:center}
.hero img,.hero video,.hero iframe{width:100%;height:100%;display:block;object-fit:contain;border:0}
.hero::after{content:'';position:absolute;inset:0;border-radius:14px;box-shadow:inset 0 0 0 1px var(--media-outline);pointer-events:none}
.play{position:absolute;inset:0;display:grid;place-items:center}
.play span{width:56px;height:56px;border-radius:28px;background:#0D0D12A6;display:grid;place-items:center}
.words{padding:24px;font:20px/28px var(--w400);letter-spacing:-.3px;white-space:pre-wrap;user-select:text;width:100%}
.section{display:flex;flex-direction:column;gap:10px}
.section>.label{font-family:var(--w450);letter-spacing:.02em}
.wrap{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.tag{height:30px;border-radius:999px;border:1px solid var(--border);padding:0 10px 0 12px;display:inline-flex;align-items:center;gap:4px;font:13px/16px var(--w450);max-width:100%}
.pill{height:28px;border-radius:999px;background:var(--sunken);padding:0 10px 0 8px;display:inline-flex;align-items:center;gap:6px;font:12px/15px var(--w450);letter-spacing:.02em;min-width:0}
.board-chip{height:36px;border-radius:10px;border:1px solid var(--border);padding:0 12px 0 4px;display:inline-flex;align-items:center;gap:8px;font:14px/19px var(--w450);max-width:100%}
.board-chip .thumb{width:28px;height:28px;border-radius:7px;background:var(--sunken);overflow:hidden;flex:none}
.board-chip .thumb img{width:100%;height:100%;object-fit:cover}
.square{width:30px;height:30px;border-radius:999px;border:1px solid var(--border);display:grid;place-items:center;flex:none}
.field{width:100%;min-height:44px;border-radius:12px;background:var(--sunken);border:0;outline:none;padding:11px 14px;font:15px/22px var(--w400);caret-color:var(--accent);resize:none}
.field:focus{box-shadow:inset 0 0 0 1.5px var(--accent)}
.field::placeholder{color:var(--text-tertiary)}
.note{background:none;padding:0;min-height:22px}
.note:focus{box-shadow:none}
.actions{display:flex;gap:8px;flex-wrap:wrap}

/* Lightbox for images (3.2): centred, 0.95 to 1 in 220ms, out 180ms */
.lightbox{position:fixed;inset:0;z-index:60;background:rgba(13,13,18,.86);display:grid;place-items:center;animation:fade 220ms var(--ease-out)}
.lightbox img{max-width:92vw;max-height:90vh;border-radius:14px;animation:pop 220ms var(--ease-out)}

/* Reader (D08): a centred 680px column */
.reader{position:absolute;inset:0;z-index:25;background:var(--surface);display:flex;flex-direction:column;animation:fade 200ms var(--ease-out)}
.reader-bar{height:56px;flex:none;display:flex;align-items:center;gap:12px;padding:0 20px}
.reader-col{width:100%;max-width:680px;margin:0 auto;padding:24px 32px 96px;display:flex;flex-direction:column;gap:18px;user-select:text}
.reader-col h1{font:40px/46px var(--w600);letter-spacing:-.04em;margin:0}
.reader-col p,.reader-col li{margin:0;max-width:65ch}
.reader-col h2,.reader-col h3{margin:12px 0 0;font-family:var(--w550);letter-spacing:-.02em}
.reader-col blockquote{margin:0;padding-left:18px;border-left:2px solid var(--border);font-family:'SchibstedGrotesk-400Italic';color:var(--text-secondary)}

/* Popovers and menus grow from their trigger: 0.96 to 1 plus opacity, 180ms (3.5) */
.pop{position:fixed;z-index:50;background:var(--surface-raised);border-radius:14px;box-shadow:var(--float);border:1px solid var(--border);animation:pop 180ms var(--ease-out)}
.menu{padding:6px;min-width:216px;max-height:70vh;overflow-y:auto}
.menu-row{height:32px;width:100%;display:flex;align-items:center;gap:10px;padding:0 10px;border-radius:6px;font:14px/19px var(--w400);color:var(--text-primary)}
.menu-row.danger{color:var(--danger)}
.menu-sep{height:1px;background:var(--border);margin:6px 4px}
.menu-label{padding:6px 10px 4px;font:12px/16px var(--w450);color:var(--text-secondary)}

/* Dialogs: centred, 0.95 to 1 with the scrim on the same 200ms */
.scrim{position:fixed;inset:0;z-index:55;background:var(--scrim);display:grid;place-items:center;animation:fade 200ms var(--ease-out)}
.dialog{width:420px;max-width:calc(100vw - 32px);background:var(--surface);border-radius:24px;box-shadow:var(--modal);padding:24px;display:flex;flex-direction:column;gap:16px;animation:pop-c 200ms var(--ease-out)}
.dialog-actions{display:flex;justify-content:flex-end;gap:8px;padding-top:4px}

/* Drop to save (D05) */
.dropzone{position:fixed;inset:0;z-index:70;background:color-mix(in srgb,var(--bg) 86%,transparent);display:grid;place-items:center;padding:24px;pointer-events:none;
  opacity:0;transition:opacity 120ms var(--ease-out)}
.dropzone[data-on=true]{opacity:1;transition-duration:150ms}
.dropzone>div{width:100%;height:100%;border:2px dashed var(--accent);border-radius:24px;display:grid;place-items:center;transform:scale(.98);transition:transform 150ms var(--ease-out)}
.dropzone[data-on=true]>div{transform:none}

/* Multi-select bar (D18) */
.selbar{position:absolute;left:50%;bottom:24px;translate:-50% 0;z-index:22;background:var(--ink);color:var(--on-ink);border-radius:14px;box-shadow:var(--float);display:flex;align-items:center;gap:4px;padding:6px 6px 6px 16px;animation:rise 200ms var(--ease-out)}
.selbar .btn{height:36px;padding:0 12px;color:var(--on-ink)}
.selbar .btn:hover{background:rgba(255,255,255,.08)}

/* Settings (D09, D15) */
.settings{max-width:640px;padding:8px 32px 48px;display:flex;flex-direction:column;gap:28px}
.group{border:1px solid var(--border);border-radius:14px;background:var(--surface);overflow:hidden}
.srow{min-height:56px;display:flex;align-items:center;gap:12px;padding:12px 16px;border-bottom:1px solid var(--border)}
.srow:last-child{border-bottom:0}
.srow .grow{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.toggle{width:40px;height:24px;border-radius:12px;background:var(--border);position:relative;flex:none;transition:background-color 150ms ease}
.toggle::after{content:'';position:absolute;top:2px;left:2px;width:20px;height:20px;border-radius:10px;background:#fff;box-shadow:0 1px 2px rgba(13,13,18,.2);transition:transform 160ms var(--ease-out)}
.toggle[aria-checked=true]{background:var(--accent)}
.toggle[aria-checked=true]::after{transform:translateX(16px)}
.codes{display:flex;gap:6px;align-items:center}
.codes span{width:36px;height:44px;border-radius:10px;background:var(--sunken);display:grid;place-items:center;font:20px/24px 'JetBrainsMono-400',monospace}
.qr{width:168px;height:168px;border-radius:14px;background:#fff;padding:10px;flex:none}
.qr svg{width:100%;height:100%;display:block}

@keyframes fade{from{opacity:0}}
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
  .pop,.dialog,.lightbox img,.selbar,.dcard.enter,.check,.tip{animation:fade 200ms ease}
  .press:active{transform:none}
  .dropzone>div{transform:none}
  .lift{transform:none}
}
`;
