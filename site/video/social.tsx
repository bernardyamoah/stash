// Vertical hooks for TikTok, Reels, Facebook and X: one idea each, the hook line up top (clear of the apps'
// own overlays at the bottom and right), the product in the middle, the end card last.
import type { ReactNode } from 'react'
import { ArticleCard, CodeCard, IMG, ImageCard, NoteCard, PostCard, QuoteCard, SRC, VideoCard } from '../src/cards'
import { B, lin, out, rise, type Scene, type Video } from './player'
import { Outro, PhoneShare, Words } from './intro'

type Crop = { x: number; y: number; w: number }
/** A region of a filmed take (cap/<name>/, 1920 × 1080 frames), shown in a box; `crops` pan between regions over time. */
function TakeCrop({ name, from, until = 99, t, box, crops }: { name: string; from: number; until?: number; t: number; box: { x: number; y: number; w: number; h: number }; crops: [number, Crop][] }) {
  const i = Math.floor(Math.min(from + t, until) * 30) // holds the take's last frame past `until`
  let c = crops[0][1]
  for (let k = 1; k < crops.length; k++) {
    const [at, to] = crops[k], [, prev] = crops[k - 1]
    const p = out(lin(at, at + 0.7, t))
    if (t >= at) c = { x: prev.x + (to.x - prev.x) * p, y: prev.y + (to.y - prev.y) * p, w: prev.w + (to.w - prev.w) * p }
  }
  const k = box.w / c.w
  return (
    <div className="vcrop" style={{ left: box.x, top: box.y, width: box.w, height: box.h, ...rise(t, 0, 24) }}>
      <img src={`/video/cap/${name}/${String(i).padStart(4, '0')}.jpg`} alt="" style={{ width: 1920, transform: `scale(${k}) translate(${-c.x}px, ${-c.y}px)` }} />
    </div>
  )
}

const Hook = ({ t, lines }: { t: number; lines: [number, string][] }) => {
  const k = lines.reduce((a, [at], i) => (t >= at ? i : a), 0)
  return <div className="vhook" key={k}><Words text={lines[k][1]} t={t} t0={lines[k][0] + 0.05} gap={0.06} /></div>
}

const end: Scene = { beats: 6, render: (t) => <Outro t={t} line="Free on Android, Mac and the web." /> }
const v = (scenes: Scene[]): Video => ({ vertical: true, scenes })

// 1 · Save without leaving the app
export const sSave = v([
  { beats: 15, render: (t) => <>
    <Hook t={t} lines={[[0, 'Save a TikTok\nwithout leaving\nTikTok.']]} />
    <div className="vbox" data-ss-fill style={{ left: 40, top: 300, width: 460, height: 629 }}><div className="slot-box"><PhoneShare /></div></div>
  </> },
  end,
])

// 2 · Everything becomes a card
const COLS: ReactNode[][] = [
  [<VideoCard img={IMG.desk} ratio="4 / 5" title="3 spacing rules every interface needs" src={SRC.tiktok()} length="0:48" />, <QuoteCard text="Good defaults beat good settings." src={SRC.chrome()} />, <ImageCard img={IMG.poster} ratio="4 / 5" src={SRC.pinterest()} />],
  [<PostCard name="Mara Okafor" handle="@maraokafor" text="Stop designing empty states last." img={IMG.food} src={SRC.x()} />, <NoteCard text="Peach to lilac for the paywall hero" time="5h" />, <ArticleCard img={IMG.tv} title="The Case for Quieter Interfaces" src={SRC.ux()} />, <CodeCard lang="CSS" code={'.card:active {\n  scale: 0.97;\n}'} src={SRC.github()} />],
]
export const sCards = v([
  { beats: 15, render: (t) => <>
    <Hook t={t} lines={[[0, 'Everything you\nsave becomes\na card.']]} />
    <div className="vcards2">{COLS.map((col, c) => <div key={c} className="vcards-col">{col.map((card, r) => <div key={r} style={rise(t, 0.6 + (r * 2 + c) * B * 0.6, 50)}>{card}</div>)}</div>)}</div>
  </> },
  end,
])

// 3 · Find it again (the Mac take's ⌘K search, from 5 s in)
export const sFind = v([
  { beats: 8, render: (t) => <>
    <Hook t={t} lines={[[0, '400 screenshots.\nFind the one\nyou need.']]} />
    <TakeCrop name="macapp" from={5.2} until={7.4} t={t} box={{ x: 24, y: 330, w: 492, h: 420 }} crops={[[0, { x: 345, y: 150, w: 570 }]]} />
  </> },
  end,
])

// 4 · A board with friends (the join take: the dialog, then the board with names)
export const sTogether = v([
  { beats: 15, render: (t) => <>
    <Hook t={t} lines={[[0, 'A moodboard\nwith friends.\nNo sign-up.'], [3.6, 'Every card says\nwho added it.']]} />
    <TakeCrop name="join" from={0.6} t={t} box={{ x: 24, y: 330, w: 492, h: 560 }} crops={[[0, { x: 640, y: 180, w: 640 }], [3.3, { x: 470, y: 110, w: 900 }]]} />
  </> },
  end,
])

// 5 · Know when they add (the activity take, from the bell)
export const sPing = v([
  { beats: 10, render: (t) => <>
    <Hook t={t} lines={[[0, 'Know the moment\na friend adds\nto your board.']]} />
    <TakeCrop name="activity" from={2.6} until={6.3} t={t} box={{ x: 24, y: 330, w: 492, h: 520 }} crops={[[0, { x: 0, y: 220, w: 520 }], [1.3, { x: 720, y: 140, w: 820 }]]} />
  </> },
  end,
])
