// Hero: the Mac app (sidebar C) at real size, cut at the fold, with the phone's quick-save sheet over
// its right edge. Story (COPY.md Animated panels 1): the sheet rises over a dimmed TikTok, Saved
// ticks in, Motion gets its check, the bar counts down and the sheet drops away; the TikTok lands at
// the top of the Mac grid and the cards below make room. Compact: the same beats inside the phone,
// ending on the phone's own grid with the new card on top (W02).
import { ChevronDown, LayoutGrid, List, PanelLeft, Plus, Search } from 'lucide-react'
import { Collapse, Phone, Stage, type Act } from '../kit'
import { IMG, PostCard, SRC, ScreenCard, VideoCard } from '../cards'
import { Stagger } from '../marks'
import { QuickSaveSheet } from '../sheet'

type S = { step: number; landed: boolean; home: boolean; out: boolean }
const START: S = { step: 0, landed: false, home: false, out: false }
const POSTER: S = { step: 3, landed: false, home: false, out: false }

const script = async (a: Act<S>) => {
  await a.wait(700)
  a.put({ step: 1 }) // shared from TikTok: the sheet rises over the dimmed video
  await a.wait(700)
  a.put({ step: 2 }) // Saved ticks in
  await a.wait(900)
  await a.click('board-motion')
  a.put({ step: 3 }) // Motion takes its check
  await a.wait(500)
  a.put({ step: 4 }) // the 3-second bar runs out
  await a.wait(3100)
  a.put({ step: 5 }) // the sheet drops away
  await a.wait(500)
  if (a.layout === 'compact') a.put({ home: true })
  await a.wait(a.layout === 'compact' ? 450 : 0)
  a.put({ landed: true }) // the TikTok lands first in the grid; the cards below make room
  await a.wait(3200) // hold the result
  a.put({ out: true }) // the only cut: fade out, back to the start, fade in
  await a.wait(320)
  await a.snap({ ...START, out: true })
  a.put({ out: false })
  await a.wait(360)
}

const BOARDS: [string, string][] = [
  ['Onboarding', '/img/payments.webp'], ['Paywalls', '/img/paywall.webp'], ['Typography', '/img/poster.webp'],
  ['Settings screens and preferences', '/img/finance.webp'], ['Brand refs', '/img/bangor.webp'], ['Motion', '/img/motion.webp'],
  ['Empty states', '/img/stickers.webp'], ['Dark mode', '/img/desk.webp'], ['Landing pages', '/img/dashboard.webp'],
  ['Charts', '/img/food.webp'], ['Icons', '/img/tv.webp'],
]
const CHIPS = ['All', 'Images', 'Videos', 'Posts', 'Articles', 'Links', 'Text', 'Code']

const NewCard = () => <VideoCard img={IMG.notebook} ratio="4 / 5" title="Spacing rules I keep coming back to" src={SRC.tiktok('now')} length="0:32" />

export function Sidebar() {
  return (
    <div className="mac-side">
      <div className="mac-side-toggle"><PanelLeft size={18} strokeWidth={1.75} /></div>
      <div className="mac-brand"><span className="wordmark"><Stagger size={22} />Stash</span><Plus size={18} strokeWidth={1.75} /></div>
      <div className="mac-tiles">
        <div className="mac-tile">
          <span className="mosaic">{['payments', 'finance', 'poster', 'motion'].map((n) => <img key={n} src={`/img/${n}.webp`} alt="" />)}</span>
          All items
        </div>
        <div className="mac-tile"><span className="clip-icon"><i /><i /><i /></span><span className="clip-dot" />Clipboard</div>
      </div>
      <div className="mac-rows">
        {BOARDS.map(([name, img]) => (
          <div key={name} className="mac-row" data-on={name === 'Paywalls' || undefined}><img src={img} alt="" /><span>{name}</span></div>
        ))}
      </div>
    </div>
  )
}

export function MacGrid({ landed }: { landed: boolean }) {
  return (
    <div className="mac-main">
      <div className="mac-top">
        <div className="mac-search"><Search size={16} strokeWidth={1.75} />Search your stash<span className="kbd">⌘K</span></div>
        <span className="spacer" />
        <div className="seg"><span data-on><LayoutGrid size={16} strokeWidth={1.75} /></span><span><List size={16} strokeWidth={1.75} /></span></div>
        <div className="mac-btn">Newest<ChevronDown size={14} strokeWidth={1.75} /></div>
        <div className="mac-btn ink"><Plus size={16} strokeWidth={2} />Add</div>
      </div>
      <div className="mac-head"><span className="mac-title">Paywalls</span><span className="mac-count">{landed ? 37 : 36} items</span></div>
      <div className="fchips">{CHIPS.map((c, i) => <span key={c} className="fchip" data-on={i === 0 || undefined}>{c}</span>)}</div>
      <div className="mason">
        <div className="col">
          <Collapse open={landed} reveal="drop"><div className="landing"><NewCard /></div></Collapse>
          <ScreenCard img={IMG.finance} title="Penny" sub="Onboarding" src={SRC.mobbin()} />
        </div>
        <div className="col"><VideoCard img={IMG.desk} title="3 spacing rules every interface needs" src={SRC.tiktok()} length="0:48" /></div>
        <div className="col"><PostCard name="Mara Okafor" handle="@maraokafor" text="Stop designing empty states last. They are the first screen every new user sees." img={IMG.food} src={SRC.x()} /></div>
        <div className="col"><ScreenCard img={IMG.paywall} title="Zenith" sub="Paywall" src={SRC.mobbin('5d')} /></div>
      </div>
    </div>
  )
}

/** The phone screen: the TikTok being shared, dimmed under the sheet. */
export function Share({ step }: { step: number }) {
  return (
    <div className="tiktok" data-dim={(step >= 1 && step < 5) || undefined}>
      <img src="/img/notebook.webp" alt="" />
      <div className="tiktok-caption"><b>@studio.mono</b><span>Spacing rules I keep coming back to</span></div>
    </div>
  )
}

function PhoneHome({ landed }: { landed: boolean }) {
  return (
    <div className="phone-home">
      <div className="phone-title">Stash</div>
      <div className="fchips">{['All', 'Images', 'Videos', 'Posts', 'Articles'].map((c, i) => <span key={c} className="fchip" data-on={i === 0 || undefined}>{c}</span>)}</div>
      <div className="mason two">
        <div className="col">
          <Collapse open={landed} reveal="drop"><div className="landing"><NewCard /></div></Collapse>
          <ScreenCard img={IMG.poster} title="Swiss poster" src={SRC.instagram()} />
        </div>
        <div className="col"><ScreenCard img={IMG.finance} title="Penny" src={SRC.mobbin()} /></div>
      </div>
    </div>
  )
}

export default function HeroDemo() {
  return (
    <Stage<S> width={1312} height={640} compact={{ below: 720, width: 358, height: 600 }} initial={START} poster={POSTER} script={script} play="loop"
      cursor={{ at: { wide: { x: 1180, y: 600 }, compact: { x: 300, y: 560 } }, style: 'touch' }} className="demo demo-hero">
      {(s, _rect, layout) => <div className="scene" data-out={s.out || undefined}>{layout === 'compact' ? (
        <Phone width={326} frame="android" className="hero-phone">
          <div className="phone-screen">
            <div className="layer" data-off={s.home || undefined}><Share step={s.step} /></div>
            <div className="layer" data-off={!s.home || undefined}><PhoneHome landed={s.landed} /></div>
            <QuickSaveSheet step={s.step >= 5 ? 0 : s.step} />
          </div>
        </Phone>
      ) : (
        <>
          <div className="mac">
            <span className="lights"><i /><i /><i /></span>
            <Sidebar />
            <MacGrid landed={s.landed} />
          </div>
          <div className="sat">
            <Share step={s.step} />
            <QuickSaveSheet step={s.step >= 5 ? 0 : s.step} />
          </div>
        </>
      )}</div>}
    </Stage>
  )
}
