// Problem panel (COPY.md Animated panels 2): the scattered apps lift one at a time and fly across the
// arrow; each lands in the inset board as its card. "All" stays selected. Poster: board full, chips gone.
import { ArrowDown, ArrowRight, Folder, Image as ImageIcon, StickyNote } from 'lucide-react'
import type { ReactNode } from 'react'
import { Collapse, Fly, Stage, type Act } from '../kit'
import { IMG, ImageCard, LinkCard, PostCard, QuoteCard, SRC, VideoCard } from '../cards'
import { Chrome, Instagram, Pinterest, TikTok, X } from '../marks'

type S = { n: number; done: number; armed: boolean; out: boolean }
const START: S = { n: 0, done: 0, armed: false, out: false }
const ICON = 16
// In flight order; each names the board column it lands in.
const CHIPS: { label: string; icon: ReactNode; col: 0 | 1 | 2 }[] = [
  { label: 'Pinterest boards', icon: <Pinterest size={ICON} />, col: 0 },
  { label: 'TikTok favourites', icon: <TikTok size={ICON} />, col: 1 },
  { label: 'Chrome tabs', icon: <Chrome size={ICON} />, col: 2 },
  { label: 'Notes', icon: <StickyNote size={ICON} color="#E8A400" strokeWidth={1.75} />, col: 0 },
  { label: 'X bookmarks', icon: <X size={ICON} />, col: 2 },
  { label: 'Instagram saved', icon: <Instagram size={ICON} />, col: 1 },
  { label: 'Photos', icon: <ImageIcon size={ICON} color="#2B7FFF" strokeWidth={1.75} />, col: 0 },
  { label: 'Screenshots', icon: <Folder size={ICON} color="#8C8A92" strokeWidth={1.75} />, col: 1 },
]
// Rows of the scatter, as the design staggers them (wide only).
const SCATTER = [[3, 0], [4, 6], [1, 5], [2, 7]]

const CARDS: ReactNode[] = [
  <ImageCard img={IMG.notebook} ratio="4 / 5" src={SRC.pinterest()} />,
  <VideoCard img={IMG.food} ratio="3 / 4" title="Paywall teardown in 40 seconds" src={SRC.tiktok('3d')} length="0:48" />,
  <LinkCard title="Hick's law and the cost of choice" src={SRC.medium()} />,
  <QuoteCard text="Good defaults beat good settings. Most people never open the preferences screen." src={SRC.chrome()} />,
  <PostCard name="Mara Okafor" handle="@maraokafor" text="Stop designing empty states last." src={SRC.x()} />,
  <ImageCard img={IMG.stickers} ratio="1 / 1" src={SRC.instagram()} />,
  <ImageCard img={IMG.building} ratio="4 / 5" src={SRC.instagram('5d')} />,
  <ImageCard img={IMG.dashboard} ratio="16 / 10" src={{ name: 'Screenshot', dot: 'var(--text-secondary)', time: '1h' }} />,
]

const script = async (a: Act<S>) => {
  a.put({ armed: true }) // flyers mount once the stage has settled on its layout
  await a.wait(500)
  for (let i = 0; i < CHIPS.length; i++) {
    a.put({ n: i + 1 }) // it lifts off and flies
    await a.wait(720)
    a.put({ done: i + 1 }) // and lands as its card
    await a.wait(260)
  }
  await a.wait(2600) // hold the result
  a.put({ out: true }) // the only cut: fade out, back to the start, fade in
  await a.wait(320)
  await a.snap({ ...START, out: true })
  a.put({ out: false })
  await a.wait(360)
}

const Pill = ({ i, hidden, fly }: { i: number; hidden?: boolean; fly?: boolean }) => (
  <span className="app-chip" data-target={fly ? undefined : `chip-${i}`} data-gone={hidden || undefined}>{CHIPS[i].icon}{CHIPS[i].label}</span>
)

export default function ProblemDemo() {
  return (
    <Stage<S> width={1200} height={430} compact={{ below: 760, width: 326, height: 700 }} initial={START} poster={{ ...START, done: 8 }} script={script} play="loop" className="demo demo-problem">
      {(s, rect, layout) => (
        <div className="scene" data-out={s.out || undefined}>
          <div className="scatter">
            {layout === 'compact'
              ? CHIPS.map((_, i) => <Pill key={i} i={i} hidden={i < s.n} />)
              : SCATTER.map((row, r) => (
                  <div key={r} className="scatter-row" style={{ paddingLeft: [0, 56, 19, 82][r] }}>
                    {row.map((i) => <Pill key={i} i={i} hidden={i < s.n} />)}
                  </div>
                ))}
          </div>
          <span className="problem-arrow">{layout === 'compact' ? <ArrowDown size={22} strokeWidth={1.75} /> : <ArrowRight size={28} strokeWidth={1.5} />}</span>
          <div className="board">
            <div className="fchips">{['All', 'Images', 'Videos', 'Posts', 'Quotes'].map((c, i) => <span key={c} className="fchip" data-on={i === 0 || undefined}>{c}</span>)}</div>
            <div className="mason">
              {(layout === 'compact' ? [[0, 2], [1]] : [[0], [1], [2]]).map((cols, c) => (
                <div key={c} className="col">
                  {CHIPS.map((chip, i) => (layout === 'compact' ? cols.includes(chip.col) : chip.col === c) && (
                    <Collapse key={i} open={i < s.done} reveal="drop">
                      <div data-target={`slot-${i}`}>{CARDS[i]}</div>
                    </Collapse>
                  ))}
                </div>
              ))}
            </div>
          </div>
          {CHIPS.map((_, i) => {
            if (!s.armed || i < s.done || i > s.n) return null
            const from = rect(`chip-${i}`)
            const slot = rect(`slot-${i}`)
            return (
              <Fly key={i} go={i < s.n} from={from} to={{ x: slot.x + 8, y: slot.y + 8, width: from.width, height: from.height }} duration={720}>
                <Pill i={i} fly />
              </Fly>
            )
          })}
        </div>
      )}
    </Stage>
  )
}
