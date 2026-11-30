// Hero: the Mac app (chrome E, stash.pen W01 hero) at real size, cut at the fold, with the phone's
// quick-save sheet (Receipt) over its right edge. Story (COPY.md Animated panels 1): the sheet rises over
// a dimmed TikTok and saves on its own, Done sends it away, and the TikTok lands at the top of All items
// while the cards below make room. Compact: the same beats inside the phone, ending on the phone's own
// grid with the new card on top (W02).
import { Bell, ChevronDown, Cloud, Gift, LayoutGrid, List, ListChecks, PanelLeft, Plus, Search, Settings, Trash2 } from 'lucide-react'
import { Collapse, Phone, Stage, type Act } from '../kit'
import { IMG, PostCard, SRC, ScreenCard, VideoCard } from '../cards'
import { R0, Receipt, type R } from '../sheet'

type S = R & { landed: boolean; home: boolean; out: boolean }
const START: S = { ...R0, landed: false, home: false, out: false }
const POSTER: S = { ...START, up: true, saved: true }

const script = async (a: Act<S>) => {
  await a.wait(700)
  a.put({ up: true }) // shared from TikTok: the sheet rises over the dimmed video
  await a.wait(300)
  a.put({ saved: true }) // saved before the sheet settles: the thumbnail lands on its stack
  await a.wait(1600)
  await a.click('done')
  a.put({ up: false }) // the sheet drops away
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

const BOARDS: [string, string[], boolean?][] = [
  ['Onboarding', ['payments', 'finance', 'paywall', 'poster']], ['Paywalls', ['paywall', 'finance', 'payments', 'desk']],
  ['Typography', ['poster', 'tv', 'bangor', 'notebook']], ['Studio refs', ['motion', 'notebook', 'building', 'stickers'], true],
  ['Motion', ['motion', 'desk', 'food', 'dashboard']], ['Brand refs', ['bangor', 'stickers', 'poster', 'food']],
]

const Mosaic = ({ imgs }: { imgs: string[] }) => <span className="mosaic">{imgs.map((n, i) => <img key={i} src={`/img/${n}.webp`} alt="" />)}</span>

/** Chrome E's one bar across the window: toggle, title and count, search in the middle, then the actions. */
export function TopBar({ count }: { count: number }) {
  return (
    <div className="mac-bar">
      <span className="lights"><i /><i /><i /></span>
      <span className="mac-toggle"><PanelLeft size={18} strokeWidth={1.75} /></span>
      <span className="mac-place"><b>All items</b><span>{count}</span></span>
      <span className="mac-search"><Search size={15} strokeWidth={1.75} />Search<span className="kbd">⌘K</span></span>
      <span className="mac-actions">
        <span className="mac-sort">Newest<ChevronDown size={14} strokeWidth={1.75} /></span>
        <span className="seg"><span data-on><LayoutGrid size={15} strokeWidth={1.75} /></span><span><List size={15} strokeWidth={1.75} /></span></span>
        <span className="mac-sort"><ListChecks size={15} strokeWidth={1.75} />Select</span>
        <Bell size={16} strokeWidth={1.75} />
        <span className="mac-btn ink"><Plus size={15} strokeWidth={2} />Add</span>
      </span>
    </div>
  )
}

export function Sidebar() {
  return (
    <div className="mac-side">
      <div className="mac-tiles">
        <span className="mac-tile" data-on><Mosaic imgs={['payments', 'motion', 'poster', 'desk']} /></span>
        <span className="mac-tile"><span className="clip-icon"><i /><i /><i /></span><span className="clip-dot" /></span>
        <span className="mac-tile"><Trash2 size={17} strokeWidth={1.75} /></span>
      </div>
      <div className="mac-boards-head">Boards<Plus size={16} strokeWidth={1.75} /></div>
      <div className="mac-rows">
        {BOARDS.map(([name, imgs, shared]) => (
          <div key={name} className="mac-row"><Mosaic imgs={imgs} /><span>{name}</span>{shared ? <span className="mac-faces"><i>A</i><i>K</i></span> : null}</div>
        ))}
      </div>
      <div className="mac-foot"><Cloud size={16} strokeWidth={1.75} /><Gift size={16} strokeWidth={1.75} /><Settings size={16} strokeWidth={1.75} /></div>
    </div>
  )
}

const NewCard = () => <VideoCard img={IMG.notebook} ratio="4 / 5" title="Spacing rules I keep coming back to" src={SRC.tiktok('now')} length="0:32" />

export function MacGrid({ landed }: { landed: boolean }) {
  return (
    <div className="mac-main">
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
export function Share({ up }: { up: boolean }) {
  return (
    <div className="tiktok" data-dim={up || undefined}>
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
            <div className="layer" data-off={s.home || undefined}><Share up={s.up} /></div>
            <div className="layer" data-off={!s.home || undefined}><PhoneHome landed={s.landed} /></div>
            <div className="rscrim" data-on={s.up || undefined} />
            <Receipt s={s} />
          </div>
        </Phone>
      ) : (
        <>
          <div className="mac">
            <TopBar count={s.landed ? 35 : 34} />
            <Sidebar />
            <MacGrid landed={s.landed} />
          </div>
          <div className="sat">
            <Share up={s.up} />
            <div className="rscrim" data-on={s.up || undefined} />
            <Receipt s={s} />
          </div>
        </>
      )}</div>}
    </Stage>
  )
}
