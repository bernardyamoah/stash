// F10, the floating frames teaching demo (FRAMES.md "Teaching demo"; storyboard: "Stash floating demo
// storyboard" on claude.ai, approved 30 Nov 2026). One 16:9 stage, five beats on a 15s loop, shown
// once on the first float and again from Settings.
// The stage is an 800 × 450 crop of the screen at 1:1, shown at 0.74, so the frame is Frame.tsx's
// own numbers (360 × 270, 14px corners, 28px glass tools, 22px badges) and its real icons.
// The base styles are the poster (the end of beat 3: floated, at 50%, locked, clicked through), so
// reduced motion and a stalled animation still tell the story.
import { Contrast, Lock, LockOpen, Maximize2, PictureInPicture2, Pin, X } from 'lucide-react-native';
import { useColors } from '../theme';
import { Dialog } from './ui';

const W = 592;
const SCALE = W / 800;
const LOOP = 15000;
/** A time on the loop, in ms, as a keyframe percentage. */
const at = (ms: number) => `${+((ms / LOOP) * 100).toFixed(3)}%`;
// The pointer leaves Stash (x 272) 45.4% of the way through the 0.9–1.9s drag on ease-in-out: there
// the lifted card becomes the frame. Card, frame and pointer share one curve, so they stay together.
const OUT = 1354;
// The scene is unseen from 14.55s to 14.8s (the loop's seam); everything goes back to its start at R.
const R = 14600;
const END = at(R - 10);
// motion-spec springs as linear(): spring-lift (0.25s, bounce 0.2) over 450ms, spring-snap over 400ms.
const LIFT = 'linear(0,.267,.639,.875,.981,1.012,1.014,1.008,1.004,1.001,1)';
const SNAP = 'linear(0,.205,.499,.716,.848,.921,.961,.981,.991,.995,1)';
/** Runs with the loop; the clock starts 700ms in, once the dialog's own blur fade has ended. */
const run = (name: string, ease = 'ease') => `animation:${name} ${LOOP}ms ${ease} 700ms infinite both`;
const EIO = 'var(--ease-in-out)';
const EO = 'var(--ease-out)';
const GLASS = '#0D0D12A6'; // Frame.tsx's media overlay

const demoCss = String.raw`
@property --dm-n{syntax:'<integer>';inherits:true;initial-value:50}
.dialog.demo{width:640px;gap:14px}
.dm{position:relative;width:${W}px;height:${W * 0.5625}px;border-radius:14px;overflow:hidden;background:var(--sunken);box-shadow:inset 0 0 0 1px var(--border);user-select:none;--dm-float:0 12px 32px rgba(13,13,18,.16)}
.dm[data-dark=true]{--dm-float:0 12px 32px rgba(0,0,0,.45)}
.dm *{box-sizing:border-box}
.dm-s{position:absolute;left:0;top:0;width:800px;height:450px;transform:scale(${SCALE});transform-origin:0 0;font:12px/16px var(--w400);color:var(--text-primary);${run('dm-scene', EO)}}
.dm-abs{position:absolute}
.dm-bar{position:absolute;height:6px;border-radius:3px;background:var(--border)}

/* Desktop 1: a design app, with Stash in front of it off the left edge. Desktop 2: an editor. */
.dm-d1,.dm-d2{position:absolute;inset:0;background:var(--sunken)}
.dm-d1{${run('dm-d1', EIO)}}
.dm-d2{background:var(--surface);transform:translateX(800px);${run('dm-d2', EIO)}}
.dm-top{left:0;right:0;top:0;height:36px;background:var(--surface);border-bottom:1px solid var(--border)}
.dm-insp{right:0;top:36px;bottom:0;width:96px;background:var(--surface);border-left:1px solid var(--border)}
.dm-art{left:312px;top:100px;width:360px;height:270px;border-radius:4px;background:var(--surface);box-shadow:0 0 0 1px var(--border)}
.dm-plan{position:absolute;top:72px;width:104px;height:176px;border-radius:10px;box-shadow:inset 0 0 0 1px var(--border)}
.dm-sel{left:336px;top:312px;width:88px;height:28px;box-shadow:0 0 0 1px var(--accent);${run('dm-sel')}}
.dm-sel i{position:absolute;width:6px;height:6px;background:var(--surface);border:1px solid var(--accent)}
.dm-win{left:-40px;top:28px;width:312px;height:450px;border-radius:12px;overflow:hidden;background:var(--bg);box-shadow:0 0 0 1px var(--border),var(--dm-float)}
.dm-card{position:absolute;left:56px;top:72px;width:240px;height:180px;border-radius:14px;overflow:hidden}
.dm-card::after,.dm-fr-c::after{content:'';position:absolute;inset:0;border-radius:14px;box-shadow:inset 0 0 0 1px #0000001A}
.dm-slot{${run('dm-slot')}}
.dm-lift{opacity:0;overflow:visible;${run('dm-lift-go', EIO)},dm-lift-on ${LOOP}ms 700ms infinite both}
.dm-lift::after{content:none}
.dm-lift-in{position:absolute;inset:0;border-radius:14px;overflow:hidden;box-shadow:var(--dm-float);${run('dm-lift-up')}}

/* The saved image: its own colours in both themes. */
.dm-ref{position:absolute;left:0;top:0;width:360px;height:270px;background:#FFFFFF;transform-origin:0 0}
.dm-ref b{position:absolute;display:block}
.dm-ref .p{top:72px;width:104px;height:176px;border-radius:10px;background:#FFFFFF;box-shadow:inset 0 0 0 1px #E6E6EC}
.dm-ref .p.hot{background:#FF5B2E;box-shadow:none}

/* The frame, as Frame.tsx draws it. */
.dm-fr{left:312px;top:100px;width:360px;height:270px;${run('dm-fr-go', EIO)},dm-fr-on ${LOOP}ms 700ms infinite both}
.dm-fr-sh{position:absolute;inset:0;border-radius:14px;box-shadow:var(--dm-float);opacity:.5;${run('dm-fr-c', EIO)}}
.dm-fr-c{position:absolute;inset:0;border-radius:14px;overflow:hidden;opacity:.5;${run('dm-fr-c', EIO)}}
.dm-glass{background:${GLASS};-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.dm-btn{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;flex:none;position:relative}
.dm-btn>*{grid-area:1/1;display:grid}
.dm-tools{position:absolute;inset:0;opacity:0;${run('dm-tools')}}
.dm-x{position:absolute;left:8px;top:8px;${run('dm-x')}}
.dm-tbar{position:absolute;right:8px;top:8px;height:28px;border-radius:8px;display:flex;align-items:center;${run('dm-tbar', EO)}}
.dm-con{background:#FFFFFF26;${run('dm-con', EO)}}
.dm-slider{display:flex;align-items:center;gap:6px;padding:0 6px 0 4px;flex:none;color:#fff;font:12px/16px var(--w450);${run('dm-slider', EO)}}
.dm-track{position:relative;width:56px;height:16px;flex:none}
.dm-track::before{content:'';position:absolute;left:0;right:0;top:6.5px;height:3px;border-radius:2px;background:#FFFFFF4D}
.dm-fill{position:absolute;left:0;top:6.5px;width:56px;height:3px;border-radius:2px;background:#fff;transform-origin:0 0;transform:scaleX(.444);${run('dm-fill', EIO)}}
.dm-thumb{position:absolute;left:19.6px;top:2px;width:12px;height:12px;border-radius:6px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);${run('dm-thumb', EIO)}}
.dm-val{width:30px;font-variant-numeric:tabular-nums;--dm-n:50;${run('dm-n', EIO)}}
.dm-val::after{counter-reset:n var(--dm-n);content:counter(n) '%'}
.dm-lk{background:#FFFFFF26;${run('dm-lk')}}
.dm-lk-open{opacity:0;${run('dm-lk-open')}}
.dm-lk-shut{${run('dm-lk-shut')}}
.dm-chip{position:absolute;right:8px;bottom:8px;width:22px;height:22px;border-radius:6px;display:grid;place-items:center;opacity:.85;${run('dm-chip')}}
.dm-badge{position:absolute;left:188px;top:145px;width:22px;height:22px;border-radius:11px;background:var(--ink);box-shadow:0 0 0 1.5px #FFFFFF;display:grid;place-items:center;opacity:0;${run('dm-badge')}}

/* Keys pressed, and the pointer. */
.dm-keys{left:0;right:0;top:394px;display:flex;justify-content:center;opacity:0}
.dm-keys>span{display:flex;gap:6px}
.dm-keys i{width:32px;height:32px;border-radius:9px;display:grid;place-items:center;background:var(--ink);color:var(--on-ink);font:normal 500 15px/20px system-ui,sans-serif}
.dm-k4{${run('dm-k4', EO)}}
.dm-k4>span{${run('dm-k4p', EO)}}
.dm-k2{${run('dm-k2', EO)}}
.dm-k2>span{${run('dm-k2p', EO)}}
.dm-cur{left:-1.25px;top:-1.25px;width:17.5px;height:22.5px;transform:translate(380px,326px);${run('dm-cur', EIO)}}
.dm-cur svg{display:block;width:100%;height:100%;filter:drop-shadow(0 1px 1px rgba(0,0,0,.25));${run('dm-press', EO)}}

.dm-beats{display:flex;gap:16px;justify-content:center;font:13px/18px var(--w450);color:var(--text-primary)}
.dm-beats span:nth-child(1){${run('dm-b1')}}
.dm-beats span:nth-child(2){${run('dm-b2')}}
.dm-beats span:nth-child(3){${run('dm-b3')}}
.dm-beats span:nth-child(4){${run('dm-b4')}}
.dm-beats span:nth-child(5){${run('dm-b5')}}
@media (prefers-reduced-motion:reduce){.dm *,.dm-beats span{animation:none!important}}

/* The seam: the one move with no cause on the stage, so nothing rewinds in view. */
@keyframes dm-scene{0%,${at(14400)}{opacity:1}${at(14550)},${at(14800)}{opacity:0}100%{opacity:1}}

/* Beat 1, 0–2.8s: one drag takes the card out of Stash and onto the artboard. */
@keyframes dm-slot{0%,${at(700)}{opacity:1}${at(850)},${at(1900)}{opacity:.35}${at(2050)},100%{opacity:1}}
@keyframes dm-lift-on{0%,${at(699)}{opacity:0}${at(700)},${at(OUT)}{opacity:1}${at(OUT + 1)},100%{opacity:0}}
@keyframes dm-lift-go{0%,${at(900)}{transform:none}${at(1900)},${END}{transform:translate(356px,45px)}${at(R)},100%{transform:none}}
@keyframes dm-lift-up{0%,${at(700)}{transform:none;animation-timing-function:${LIFT}}${at(1150)},${END}{transform:scale(1.03) rotate(2deg)}${at(R)},100%{transform:none}}
@keyframes dm-fr-go{0%,${at(900)}{transform:translate(-356px,-45px)}${at(1900)},${END}{transform:none}${at(R)},100%{transform:translate(-356px,-45px)}}
/* Shown and hidden at once: a new window at the edge, then ⌃⌥⌘F in beat 4 (keys never animate). */
@keyframes dm-fr-on{0%,${at(OUT)}{opacity:0}${at(OUT + 1)},${at(9199)}{opacity:1}${at(9200)},${at(10099)}{opacity:0}${at(10100)},${END}{opacity:1}${at(R)},100%{opacity:0}}
@keyframes dm-badge{0%,${at(OUT)}{opacity:0}${at(OUT + 1)},${at(1899)}{opacity:1}${at(1900)},100%{opacity:0}}

/* Beat 2, 2.8–6.2s: tools on rest, the slider opens out of its icon, 100% down to 50%. */
@keyframes dm-tools{0%,${at(3180)}{opacity:0}${at(3330)},${at(6600)}{opacity:1}${at(6720)},100%{opacity:0}}
@keyframes dm-x{0%,${at(3749)}{opacity:1}${at(3750)},100%{opacity:0}}
@keyframes dm-tbar{0%,${at(3750)}{clip-path:inset(0 0 0 102px round 8px)}${at(3930)},100%{clip-path:inset(0 0 0 0 round 8px)}}
@keyframes dm-con{0%,${at(3749)}{transform:translateX(102px);background-color:transparent}${at(3750)}{transform:translateX(102px);background-color:#FFFFFF26}${at(3930)},100%{transform:none;background-color:#FFFFFF26}}
@keyframes dm-slider{0%,${at(3750)}{clip-path:inset(0 0 0 100%)}${at(3930)},100%{clip-path:inset(-4px)}}
@keyframes dm-fill{0%,${at(4350)}{transform:scaleX(1)}${at(5250)},100%{transform:scaleX(.444)}}
@keyframes dm-thumb{0%,${at(4350)}{transform:translateX(24.4px)}${at(5250)},100%{transform:none}}
@keyframes dm-n{0%,${at(4350)}{--dm-n:100}${at(5250)},100%{--dm-n:50}}
@keyframes dm-fr-c{0%,${at(4350)}{opacity:1}${at(5250)},${END}{opacity:.5}${at(R)},100%{opacity:1}}

/* Beat 3, 6.2–8.9s: locked, a click lands on the artboard's own button. */
@keyframes dm-lk{0%,${at(6599)}{background-color:transparent}${at(6600)},100%{background-color:#FFFFFF26}}
@keyframes dm-lk-open{0%,${at(6599)}{opacity:1}${at(6600)},100%{opacity:0}}
@keyframes dm-lk-shut{0%,${at(6599)}{opacity:0;transform:scale(.9)}${at(6600)}{opacity:1;transform:scale(.9);animation-timing-function:${SNAP}}${at(7000)},100%{opacity:1;transform:none}}
@keyframes dm-chip{0%,${at(6600)}{opacity:0}${at(6750)},${END}{opacity:.85}${at(R)},100%{opacity:0}}
@keyframes dm-sel{0%,${at(7599)}{opacity:0}${at(7600)},${END}{opacity:1}${at(R)},100%{opacity:0}}

/* Beat 4, 8.9–11.3s: ⌃⌥⌘F hides the frame and brings it back. Only the keycaps move. */
@keyframes dm-k4{0%,${at(8900)}{opacity:0;transform:translateY(4px)}${at(9080)},${at(10500)}{opacity:1;transform:none}${at(10650)},100%{opacity:0;transform:none}}
@keyframes dm-k4p{0%,${at(9200)}{transform:none}${at(9320)}{transform:scale(.97)}${at(9480)},${at(10100)}{transform:none}${at(10220)}{transform:scale(.97)}${at(10380)},100%{transform:none}}

/* Beat 5, 11.3–14.4s: ⌃→ changes desktop. The frame does not move. */
@keyframes dm-k2{0%,${at(11300)}{opacity:0;transform:translateY(4px)}${at(11480)},${at(12500)}{opacity:1;transform:none}${at(12650)},100%{opacity:0;transform:none}}
@keyframes dm-k2p{0%,${at(11600)}{transform:none}${at(11720)}{transform:scale(.97)}${at(11880)},100%{transform:none}}
@keyframes dm-d1{0%,${at(11600)}{transform:none}${at(12200)},${END}{transform:translateX(-800px)}${at(R)},100%{transform:none}}
@keyframes dm-d2{0%,${at(11600)}{transform:translateX(800px)}${at(12200)},${END}{transform:none}${at(R)},100%{transform:translateX(800px)}}

/* The pointer: it travels on ease-in-out, and what it drags follows 1:1. */
@keyframes dm-cur{
  0%{transform:translate(300px,420px)}
  ${at(600)},${at(900)}{transform:translate(136px,190px)}
  ${at(1900)},${at(2800)}{transform:translate(492px,235px)}
  ${at(3100)},${at(3500)}{transform:translate(540px,150px)}
  ${at(3750)},${at(4000)}{transform:translate(566px,122px)}
  ${at(4250)},${at(4350)}{transform:translate(532px,122px)}
  ${at(5250)},${at(6200)}{transform:translate(508px,122px)}
  ${at(6500)},${at(6900)}{transform:translate(594px,122px)}
  ${at(7500)},${END}{transform:translate(380px,326px)}
  ${at(R)},100%{transform:translate(300px,420px)}}
@keyframes dm-press{
  0%,${at(700)}{transform:none}${at(820)},${at(1900)}{transform:scale(.92)}
  ${at(2060)},${at(3750)}{transform:none}${at(3870)}{transform:scale(.92)}
  ${at(4030)},${at(4300)}{transform:none}${at(4420)},${at(5300)}{transform:scale(.92)}
  ${at(5460)},${at(6600)}{transform:none}${at(6720)}{transform:scale(.92)}
  ${at(6880)},${at(7600)}{transform:none}${at(7720)}{transform:scale(.92)}
  ${at(7880)},100%{transform:none}}

/* The label of the beat on stage is text-primary, the rest text-secondary. At rest, all five. */
@keyframes dm-b1{0%,${at(2800)}{color:var(--text-primary)}${at(2950)},${at(14850)}{color:var(--text-secondary)}100%{color:var(--text-primary)}}
@keyframes dm-b2{0%,${at(2800)}{color:var(--text-secondary)}${at(2950)},${at(6200)}{color:var(--text-primary)}${at(6350)},100%{color:var(--text-secondary)}}
@keyframes dm-b3{0%,${at(6200)}{color:var(--text-secondary)}${at(6350)},${at(8900)}{color:var(--text-primary)}${at(9050)},100%{color:var(--text-secondary)}}
@keyframes dm-b4{0%,${at(8900)}{color:var(--text-secondary)}${at(9050)},${at(11300)}{color:var(--text-primary)}${at(11450)},100%{color:var(--text-secondary)}}
@keyframes dm-b5{0%,${at(11300)}{color:var(--text-secondary)}${at(11450)},${at(14850)}{color:var(--text-primary)}100%{color:var(--text-secondary)}}
`;

/** The reference card: a pricing page, the same layout as the artboard it's traced over. */
function Ref({ scale = 1 }: { scale?: number }) {
  return (
    <div className="dm-ref" style={scale === 1 ? undefined : { transform: `scale(${scale})` }}>
      <b style={{ left: 120, top: 42, width: 120, height: 10, borderRadius: 5, background: '#1C1C28' }} />
      <b style={{ left: 90, top: 57, width: 180, height: 6, borderRadius: 3, background: '#C9C9D4' }} />
      {[0, 1, 2].map((i) => {
        const hot = i === 1;
        return (
          <b key={i} className={hot ? 'p hot' : 'p'} style={{ left: 16 + i * 112 }}>
            <b style={{ left: 10, top: 14, width: 40, height: 6, borderRadius: 3, background: hot ? '#FFFFFFB3' : '#8A8A99' }} />
            <b style={{ left: 10, top: 30, width: 56, height: 14, borderRadius: 4, background: hot ? '#FFFFFF' : '#1C1C28' }} />
            {[72, 64, 52].map((w, n) => <b key={w} style={{ left: 10, top: 62 + n * 14, width: w, height: 5, borderRadius: 3, background: hot ? '#FFFFFF80' : '#D5D5DE' }} />)}
            <b style={{ left: 10, top: 142, width: 84, height: 24, borderRadius: 12, background: hot ? '#FFFFFF' : '#1C1C28' }} />
          </b>
        );
      })}
    </div>
  );
}

const bars = (rows: number[][], color?: string) =>
  rows.map(([left, top, width]) => <span key={`${left}-${top}`} className="dm-bar" style={{ left, top, width, background: color }} />);

export function FramesDemo({ onClose }: { onClose: () => void }) {
  const c = useColors();
  const dark = parseInt(c.bg.slice(1, 3), 16) < 0x80; // as styles.ts tells a dark palette
  const icon = (I: typeof X, size = 14) => <I size={size} color="#FFFFFF" strokeWidth={2} />;
  return (
    <Dialog title="Floating frames" className="demo" onClose={onClose}
      actions={<button className="btn btn-primary press" onClick={onClose}>Got it</button>}>
      <style>{demoCss}</style>
      <div className="dm" data-dark={dark} role="img"
        aria-label="A card dragged out of Stash floats over a design, is turned down to 50%, locked so clicks pass through it, hidden and shown with Control Option Command F, and stays in place when the desktop changes">
        <div className="dm-s">
          {/* Desktop 2, under desktop 1 until the desktops change. */}
          <div className="dm-d2">
            <span className="dm-abs" style={{ left: 0, top: 0, bottom: 0, width: 168, background: 'var(--sunken)', borderRight: '1px solid var(--border)' }}>
              {bars([[16, 20, 84], [28, 40, 96], [28, 58, 72], [28, 76, 104], [16, 100, 64], [28, 120, 88], [28, 138, 76]])}
            </span>
            <span className="dm-abs" style={{ left: 168, right: 0, top: 0, height: 36, borderBottom: '1px solid var(--border)' }}>
              {bars([[16, 15, 72]], 'var(--text-tertiary)')}{bars([[112, 15, 56]])}
            </span>
            {bars([[192, 58, 120], [192, 158, 96]], 'var(--text-tertiary)')}
            {bars([[208, 78, 220], [208, 98, 180], [224, 118, 260], [224, 138, 140], [208, 178, 200], [224, 198, 240], [224, 218, 160], [208, 238, 96], [192, 278, 180], [208, 298, 280], [224, 318, 130], [224, 338, 210], [208, 358, 90]])}
          </div>

          {/* Desktop 1: the design app, the artboard half built, and Stash on the Pricing board. */}
          <div className="dm-d1">
            <div className="dm-abs dm-top">
              {[320, 342, 364, 386].map((x) => <span key={x} className="dm-abs" style={{ left: x, top: 11, width: 14, height: 14, borderRadius: 4, background: 'var(--sunken)' }} />)}
              {bars([[560, 15, 96]])}
            </div>
            <div className="dm-abs dm-insp">{bars([[14, 22, 60], [14, 40, 44], [14, 76, 66], [14, 94, 52], [14, 112, 34], [14, 148, 58]])}</div>
            <span className="dm-abs" style={{ left: 312, top: 78, color: 'var(--text-secondary)' }}>Pricing</span>
            <div className="dm-abs dm-art">
              {bars([[120, 42, 120]], 'var(--text-tertiary)')}{bars([[90, 57, 180]])}
              <span className="dm-plan" style={{ left: 16 }}>
                {bars([[10, 14, 40]])}
                <span className="dm-abs" style={{ left: 10, top: 30, width: 56, height: 14, borderRadius: 4, background: 'var(--text-tertiary)' }} />
                <span className="dm-abs" style={{ left: 10, top: 142, width: 84, height: 24, borderRadius: 12, background: 'var(--ink)' }} />
              </span>
              <span className="dm-plan" style={{ left: 128 }} />
            </div>
            <div className="dm-abs dm-sel">
              <i style={{ left: -3, top: -3 }} /><i style={{ right: -3, top: -3 }} /><i style={{ left: -3, bottom: -3 }} /><i style={{ right: -3, bottom: -3 }} />
            </div>
            <div className="dm-abs dm-win">
              <span className="dm-abs" style={{ left: 56, top: 18, font: '28px/34px var(--w550)', letterSpacing: '-.035em' }}>Pricing</span>
              <div className="dm-card dm-slot"><Ref scale={240 / 360} /></div>
              {bars([[58, 264, 132]])}{bars([[58, 280, 84]])}
              <span className="dm-abs" style={{ left: 56, top: 306, width: 240, height: 170, borderRadius: 14, background: 'var(--sunken)' }} />
              {/* The lifted card, clipped by the window's edge until it becomes the frame. */}
              <div className="dm-card dm-lift"><div className="dm-lift-in"><Ref scale={240 / 360} /></div></div>
            </div>
          </div>

          {/* The frame, at its rest spot over the artboard. It belongs to no desktop. */}
          <div className="dm-abs dm-fr">
            <div className="dm-fr-sh" />
            <div className="dm-fr-c"><Ref /></div>
            <div className="dm-tools">
              <span className="dm-btn dm-glass dm-x">{icon(X)}</span>
              <span className="dm-glass dm-tbar">
                <span className="dm-btn dm-con">{icon(Contrast)}</span>
                <span className="dm-slider">
                  <span className="dm-track"><span className="dm-fill" /><span className="dm-thumb" /></span>
                  <span className="dm-val" />
                </span>
                <span className="dm-btn dm-lk">
                  <span className="dm-lk-open">{icon(LockOpen)}</span>
                  <span className="dm-lk-shut">{icon(Lock)}</span>
                </span>
                <span className="dm-btn">{icon(Pin)}</span>
                <span className="dm-btn">{icon(Maximize2)}</span>
              </span>
            </div>
            <span className="dm-glass dm-chip">{icon(Lock, 12)}</span>
            <span className="dm-badge"><PictureInPicture2 size={12} color={c.onInk} strokeWidth={2} /></span>
          </div>

          <div className="dm-abs dm-keys dm-k4"><span><i>⌃</i><i>⌥</i><i>⌘</i><i>F</i></span></div>
          <div className="dm-abs dm-keys dm-k2"><span><i>⌃</i><i>→</i></span></div>
          <span className="dm-abs dm-cur">
            <svg viewBox="0 0 14 18" aria-hidden>
              <path d="M1 1v14l3.6-3.4 2.3 5.2 2.4-1-2.3-5.1H12z" fill="#0D0D12" stroke="#FFFFFF" strokeWidth={1.2} strokeLinejoin="round" />
            </svg>
          </span>
        </div>
      </div>
      <div className="dm-beats" aria-hidden>
        <span>Drag it out</span><span>Turn it down</span><span>Click through</span><span>Hide and show</span><span>Every desktop</span>
      </div>
    </Dialog>
  );
}
