// F10, the floating frames teaching demo (stash.pen, Desktop, "Floating frames"; FRAMES.md "Teaching
// demo"): one 16:9 stage, a 12s loop, shown once on the first float and again from Settings. Stash
// bleeds off the left, a design app fills the rest. Beat 4 is the poster: the base styles below are
// that frame, so reduced motion (and a stalled animation) still tell the whole story.
// Beat 1 is F03's drag out of the window: past Stash's edge the lifted card becomes its frame.
import { Dialog } from './ui';

const W = 592;
const H = 333;
// The frame's rest spot is the artboard (poster); its other spots are offsets from there.
const ART = { x: 290, y: 48, w: 140, h: 240 };

const demoCss = String.raw`
.dialog.demo{width:640px;gap:14px}
.dm{position:relative;width:${W}px;height:${H}px;border-radius:14px;overflow:hidden;background:var(--sunken);box-shadow:inset 0 0 0 1px var(--border);font:10px/13px var(--w450);color:var(--text-primary);user-select:none}
.dm *{box-sizing:border-box}
.dm-abs{position:absolute}
.dm-bar{position:absolute;height:5px;border-radius:3px;background:var(--border)}
.dm-top{left:0;right:0;top:0;height:26px;background:var(--surface);border-bottom:1px solid var(--border)}
.dm-insp{right:0;top:26px;bottom:0;width:90px;background:var(--surface);border-left:1px solid var(--border)}
.dm-art{left:${ART.x}px;top:${ART.y}px;width:${ART.w}px;height:${ART.h}px;background:var(--surface);border-radius:4px;box-shadow:0 0 0 1px var(--border)}
.dm-art-label{left:${ART.x}px;top:${ART.y - 14}px;color:var(--text-secondary);font-family:var(--w400)}
.dm-win{left:-16px;top:18px;width:252px;height:340px;background:var(--surface);border-radius:12px;box-shadow:0 0 0 1px var(--border),var(--float);overflow:hidden}
.dm-tile{position:absolute;border-radius:8px;background:var(--sunken);overflow:hidden}
.dm-pay{position:absolute;left:0;top:0;width:${ART.w}px;height:${ART.h}px;transform-origin:0 0}
.dm-pay>.hd{position:absolute;left:0;right:0;top:0;height:84px;background:var(--accent-soft)}
.dm-pay .opt{position:absolute;left:10px;right:10px;height:26px;border-radius:6px;box-shadow:inset 0 0 0 1px var(--border);background:var(--surface)}
.dm-pay .opt.on{box-shadow:inset 0 0 0 1.5px var(--accent)}
.dm-pay .btn{position:absolute;left:10px;right:10px;top:200px;height:20px;border-radius:10px;background:var(--ink)}
.dm-slot{animation:dm-slot 12s infinite both}
.dm-lift{left:44px;top:32px;width:100px;height:171px;opacity:0;animation:dm-lift-go 12s infinite both,dm-lift-on 12s infinite both}
.dm-lift-in{position:absolute;inset:0;border-radius:8px;overflow:hidden;box-shadow:0 0 0 1px var(--border),var(--float);animation:dm-lift-up 12s infinite both}
.dm-frame{left:${ART.x}px;top:${ART.y}px;width:${ART.w}px;height:${ART.h}px;transform-origin:0 0;animation:dm-frame 12s infinite both,dm-frame-on 12s infinite both}
.dm-badge{left:39px;top:33px;width:11px;height:11px;border-radius:6px;background:var(--ink);box-shadow:0 0 0 1px #fff;opacity:0;animation:dm-badge 12s infinite both}
.dm-badge::after{content:'';position:absolute;left:3px;top:3.5px;width:5px;height:4px;border-radius:1px;box-shadow:inset 0 0 0 1px var(--on-ink)}
.dm-frame-in{position:absolute;inset:0;border-radius:8px;overflow:hidden;box-shadow:0 0 0 1px var(--media-outline),0 8px 20px rgba(13,13,18,.16)}
.dm-ref{position:absolute;inset:0;opacity:.5;animation:dm-ref 12s infinite both}
.dm-glass{position:absolute;background:#0D0D12A6;border-radius:5px}
.dm-tools{position:absolute;inset:0;opacity:0;animation:dm-tools 12s infinite both}
.dm-x{left:4px;top:4px;width:18px;height:18px;animation:dm-gone 12s infinite both}
.dm-tbar{right:4px;top:4px;height:18px;width:112px;animation:dm-tbar 12s infinite both}
.dm-ico{position:absolute;top:6px;width:6px;height:6px;border-radius:2px;background:#fff}
.dm-contrast{left:6px;animation:dm-contrast 12s infinite both}
.dm-slider{position:absolute;left:18px;top:8px;width:40px;height:2px;border-radius:1px;background:#FFFFFF4D;animation:dm-slider 12s infinite both}
.dm-fill{position:absolute;inset:0;border-radius:1px;background:#fff;transform-origin:0 0;animation:dm-fill 12s infinite both}
.dm-thumb{position:absolute;left:-3px;top:-3px;width:8px;height:8px;border-radius:4px;background:#fff;animation:dm-thumb 12s infinite both}
.dm-lock{right:5px;bottom:5px;width:13px;height:13px;opacity:.85;animation:dm-lock 12s infinite both}
.dm-lock::after{content:'';position:absolute;left:4px;top:5px;width:5px;height:4px;border-radius:1px;background:#fff}
.dm-sel{left:${ART.x + 10 - 2}px;top:${ART.y + 200 - 2}px;width:${ART.w - 16}px;height:24px;box-shadow:0 0 0 1px var(--accent);animation:dm-sel 12s infinite both}
.dm-sel i{position:absolute;width:5px;height:5px;background:var(--surface);box-shadow:0 0 0 1px var(--accent)}
.dm-cursor{left:0;top:0;width:14px;height:18px;transform:translate(360px,262px);animation:dm-cursor 12s infinite both;filter:drop-shadow(0 1px 1px rgba(0,0,0,.25))}
.dm-beats{display:flex;gap:16px;justify-content:center;font:13px/18px var(--w450)}
.dm-beats span{opacity:.4}
.dm-beats span:nth-child(1){animation:dm-b1 12s infinite both}
.dm-beats span:nth-child(2){animation:dm-b2 12s infinite both}
.dm-beats span:nth-child(3){animation:dm-b3 12s infinite both}
.dm-beats span:nth-child(4){opacity:1;animation:dm-b4 12s infinite both}
@media (prefers-reduced-motion:reduce){.dm *,.dm-beats span{animation:none!important}}

/* 1% = 120ms. Beat 1 (0-28%): the card lifts (spring-lift) and is dragged past Stash's edge, its
   slot at 35%. Where the pointer leaves the window (15.8%) it becomes the frame, the float badge on
   the pointer; let go, it settles beside the artboard (spring-release). The pointer holds the frame
   30,20 in from its corner; card, frame and pointer share one curve, so they stay together. */
@keyframes dm-slot{0%,9%{opacity:1}9.6%,24.6%{opacity:.35}25.8%,100%{opacity:1}}
@keyframes dm-lift-go{0%,9%{transform:none;animation-timing-function:cubic-bezier(.4,0,.6,1)}24%,100%{transform:translate(377px,-62px)}}
@keyframes dm-lift-on{0%,8.99%{opacity:0}9%,15.79%{opacity:1}15.8%,100%{opacity:0}}
@keyframes dm-lift-up{0%,9%{transform:none;animation-timing-function:cubic-bezier(.34,1.56,.64,1)}11%,100%{transform:scale(1.03) rotate(2deg)}}
@keyframes dm-badge{0%,15.79%{opacity:0}15.8%,24.4%{opacity:1}24.6%,100%{opacity:0}}
@keyframes dm-frame{
  0%,9%{transform:translate(-242px,82px);animation-timing-function:cubic-bezier(.4,0,.6,1)}
  24%{transform:translate(135px,20px);animation-timing-function:cubic-bezier(.34,1.3,.64,1)}
  27%,29%{transform:translate(150px,12px);animation-timing-function:cubic-bezier(.45,0,.25,1)}
  38%,94%{transform:none;animation-timing-function:cubic-bezier(.23,1,.32,1)}
  95.5%,100%{transform:scale(.96)}}
@keyframes dm-frame-on{0%,15.79%{opacity:0}15.8%,94%{opacity:1;animation-timing-function:cubic-bezier(.23,1,.32,1)}95.5%,100%{opacity:0}}
/* Beat 3 (40-62%): tools, the slider opens out of its icon, 100% down to 50%. */
@keyframes dm-tools{0%,40%{opacity:0}41.2%,62.6%{opacity:1}63.6%,100%{opacity:0}}
@keyframes dm-gone{0%,44.6%{opacity:1}44.7%,100%{opacity:0}}
@keyframes dm-tbar{0%,44.6%{clip-path:inset(0 0 0 40px round 5px)}46.1%,100%{clip-path:inset(0 0 0 0 round 5px)}}
@keyframes dm-contrast{0%,44.6%{transform:translateX(40px)}46.1%,100%{transform:none}}
@keyframes dm-slider{0%,44.6%{clip-path:inset(0 0 0 100%)}46.1%,100%{clip-path:inset(-4px)}}
@keyframes dm-fill{0%,46.5%{transform:scaleX(1)}58%,100%{transform:scaleX(.44)}}
@keyframes dm-thumb{0%,46.5%{transform:translateX(40px)}58%,100%{transform:translateX(17.6px)}}
@keyframes dm-ref{0%,46.5%{opacity:1}58%,100%{opacity:.5}}
/* Beat 4 (62-100%): click-through on, a click on the artboard lands on its button. */
@keyframes dm-lock{0%,63.5%{opacity:0}65%,94%{opacity:.85}95.5%,100%{opacity:0}}
@keyframes dm-sel{0%,77%{opacity:0}77.8%,94.5%{opacity:1}96%,100%{opacity:0}}
@keyframes dm-cursor{
  0%{transform:translate(250px,300px);animation-timing-function:ease-in-out}
  7%{transform:translate(78px,150px)}
  9%{transform:translate(78px,150px) scale(.9);animation-timing-function:cubic-bezier(.4,0,.6,1)}
  24%{transform:translate(455px,88px) scale(.9)}
  24.6%{transform:translate(455px,88px);animation-timing-function:ease-in-out}
  27%{transform:translate(510px,180px)}
  28%{transform:translate(510px,180px) scale(.9)}
  29%{transform:translate(510px,180px) scale(.9);animation-timing-function:cubic-bezier(.45,0,.25,1)}
  38%{transform:translate(360px,168px) scale(.9)}
  38.6%{transform:translate(360px,168px);animation-timing-function:ease-in-out}
  42%{transform:translate(363px,61px)}
  44%{transform:translate(363px,61px) scale(.9)}
  44.6%{transform:translate(363px,61px);animation-timing-function:ease-in-out}
  46%{transform:translate(372px,61px)}
  46.5%{transform:translate(372px,61px) scale(.9)}
  58%{transform:translate(350px,61px) scale(.9)}
  58.6%{transform:translate(350px,61px);animation-timing-function:ease-in-out}
  60%{transform:translate(381px,61px)}
  62%{transform:translate(381px,61px) scale(.9)}
  62.6%,66%{transform:translate(381px,61px);animation-timing-function:ease-in-out}
  76%{transform:translate(360px,262px)}
  77%{transform:translate(360px,262px) scale(.9)}
  77.6%,95.5%{transform:translate(360px,262px);animation-timing-function:ease-in-out}
  100%{transform:translate(250px,300px)}}
@keyframes dm-b1{0%,27%{opacity:1}28.2%,98.8%{opacity:.4}100%{opacity:1}}
@keyframes dm-b2{0%,27%{opacity:.4}28.2%,39%{opacity:1}40.2%,100%{opacity:.4}}
@keyframes dm-b3{0%,39%{opacity:.4}40.2%,61%{opacity:1}62.2%,100%{opacity:.4}}
@keyframes dm-b4{0%,61%{opacity:.4}62.2%,98.8%{opacity:1}100%{opacity:.4}}
`;

/** The reference card: a paywall, the same layout as the artboard it's traced over. */
function Paywall({ scale = 1 }: { scale?: number }) {
  return (
    <div className="dm-pay" style={{ transform: scale === 1 ? undefined : `scale(${scale})`, background: 'var(--surface)' }}>
      <div className="hd">
        <span className="dm-abs" style={{ left: 63, top: 16, width: 14, height: 14, borderRadius: 7, background: 'var(--accent)' }} />
        <span className="dm-bar" style={{ left: 35, top: 40, width: 70, height: 7, background: 'var(--text-primary)' }} />
        <span className="dm-bar" style={{ left: 25, top: 54, width: 90, height: 4, background: 'var(--accent-on-ink)' }} />
      </div>
      {[96, 128, 160].map((y) => (
        <span key={y} className={y === 128 ? 'opt on' : 'opt'} style={{ top: y }}>
          <span className="dm-bar" style={{ left: 10, top: 10, width: 46, height: 5, background: 'var(--text-secondary)' }} />
          {y === 128 ? <span className="dm-abs" style={{ right: 8, top: 9, width: 8, height: 8, borderRadius: 4, background: 'var(--accent)' }} /> : null}
        </span>
      ))}
      <span className="btn" />
    </div>
  );
}

function Cursor() {
  return (
    <svg className="dm-abs dm-cursor" viewBox="0 0 14 18" aria-hidden>
      <path d="M1 1v14l3.6-3.4 2.3 5.2 2.4-1-2.3-5.1H12z" fill="#0D0D12" stroke="#FFFFFF" strokeWidth={1.2} strokeLinejoin="round" />
    </svg>
  );
}

export function FramesDemo({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Floating frames" className="demo" onClose={onClose}
      actions={<button className="btn btn-primary press" onClick={onClose}>Got it</button>}>
      <style>{demoCss}</style>
      <div className="dm" role="img" aria-label="A card floated out of Stash, moved over a design, turned down to 50% and clicked through">
        {/* The design app: toolbar, canvas, the artboard being drawn, an inspector. */}
        <div className="dm-abs dm-top">
          {[260, 276, 292, 308].map((x) => <span key={x} className="dm-abs" style={{ left: x, top: 8, width: 10, height: 10, borderRadius: 3, background: 'var(--sunken)' }} />)}
          <span className="dm-bar" style={{ left: 380, top: 11, width: 80 }} />
        </div>
        <div className="dm-abs dm-insp">
          {[48, 64, 96, 112, 128, 160].map((y, i) => <span key={y} className="dm-bar" style={{ left: 12, top: y, width: [56, 40, 62, 48, 30, 54][i] }} />)}
        </div>
        <span className="dm-abs dm-art-label">Paywall</span>
        <div className="dm-abs dm-art">
          <span className="dm-abs" style={{ left: 0, right: 0, top: 0, height: 84, background: 'var(--sunken)', borderRadius: '4px 4px 0 0' }} />
          {[96, 128, 160].map((y) => <span key={y} className="dm-abs" style={{ left: 10, right: 10, top: y, height: 26, borderRadius: 6, boxShadow: 'inset 0 0 0 1px var(--border)' }} />)}
          <span className="dm-abs" style={{ left: 10, right: 10, top: 200, height: 20, borderRadius: 10, background: 'var(--ink)' }} />
        </div>
        <div className="dm-abs dm-sel">
          <i style={{ left: -3, top: -3 }} /><i style={{ right: -3, top: -3 }} /><i style={{ left: -3, bottom: -3 }} /><i style={{ right: -3, bottom: -3 }} />
        </div>

        {/* Stash, off the left edge, on the Paywalls board. */}
        <div className="dm-abs dm-win">
          <span className="dm-abs" style={{ left: 44, top: 14, font: '12px/16px var(--w550)', letterSpacing: '-.01em' }}>Paywalls</span>
          <div className="dm-tile dm-slot" style={{ left: 44, top: 32, width: 100, height: 171, boxShadow: 'inset 0 0 0 1px var(--border)' }}><Paywall scale={100 / ART.w} /></div>
          <span className="dm-bar" style={{ left: 46, top: 210, width: 44 }} />
          <div className="dm-tile" style={{ left: 44, top: 226, width: 100, height: 130 }} />
          <div className="dm-tile" style={{ left: 152, top: 32, width: 100, height: 120 }}>
            <span className="dm-abs" style={{ left: 32, top: 38, width: 36, height: 36, borderRadius: 18, background: 'var(--border)' }} />
          </div>
          <span className="dm-bar" style={{ left: 154, top: 159, width: 52 }} />
          <div className="dm-tile" style={{ left: 152, top: 175, width: 100, height: 170 }} />
          {/* The lifted card, clipped by the window's edge until it becomes the frame. */}
          <div className="dm-abs dm-lift"><div className="dm-lift-in"><Paywall scale={100 / ART.w} /></div></div>
        </div>

        {/* The frame, at its rest spot over the artboard. */}
        <div className="dm-abs dm-frame">
          <div className="dm-frame-in"><div className="dm-ref"><Paywall /></div></div>
          <div className="dm-tools">
            <span className="dm-glass dm-x" />
            <span className="dm-glass dm-tbar">
              <span className="dm-ico dm-contrast" style={{ borderRadius: 3 }} />
              <span className="dm-slider"><span className="dm-fill" /><span className="dm-thumb" /></span>
              {[64, 82, 100].map((x) => <span key={x} className="dm-ico" style={{ left: x }} />)}
            </span>
          </div>
          <span className="dm-glass dm-lock" />
          <span className="dm-abs dm-badge" />
        </div>
        <Cursor />
      </div>
      <div className="dm-beats" aria-hidden>
        <span>Float a card</span><span>Move it over your work</span><span>Turn it down</span><span>Click through</span>
      </div>
    </Dialog>
  );
}
