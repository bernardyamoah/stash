// The intro: what Stash is. Hook, share sheet, cards, phone + Mac, no account, outro.
import { Globe } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { ArticleCard, CodeCard, IMG, ImageCard, LinkCard, NoteCard, PostCard, QuoteCard, SRC, VideoCard } from '../src/cards'
import { MacGrid, Share, Sidebar } from '../src/demos/Hero'
import { Stage, type Act } from '../src/kit'
import { R0, Receipt, SystemShare, type R } from './receipt'
import { PairStill } from '../src/demos/Stills'
import { Android, Apple, Chrome, Stagger, Windows } from '../src/marks'
import { B, lin, out, rise, type Video } from './player'

/** Words rising one after another from t0. */
export function Words({ text, t, t0, gap = 0.07, className, style }: { text: string; t: number; t0: number; gap?: number; className?: string; style?: CSSProperties }) {
  const lines = text.split('\n')
  let k = 0
  return (
    <div className={`vh ${className ?? ''}`} style={style}>
      {lines.map((line, li) => (
        <div key={li}>{line.split(' ').map((w, i) => <span key={i} className="vword" style={rise(t, t0 + gap * k++, 22)}>{w}{i < line.split(' ').length - 1 ? ' ' : ''}</span>)}</div>
      ))}
    </div>
  )
}

/** A stage at its design size in a box; data-ss-fill lets it grow to the box. */
export const Box = ({ x, y, w, h, children, style }: { x: number; y: number; w: number; h: number; children: ReactNode; style?: CSSProperties }) => (
  <div className="vbox" data-ss-fill style={{ left: x, top: y, width: w, height: h, ...style }}><div className="slot-box">{children}</div></div>
)

export const Caption = ({ title, sub, t, x = 64, y = 200, w = 340 }: { title: string; sub?: string; t: number; x?: number; y?: number; w?: number }) => (
  <div className="vabs" style={{ left: x, top: y, width: w }}>
    <Words text={title} t={t} t0={0.15} className="vh2" />
    {sub ? <p className="vsub" style={rise(t, 0.5, 10)}>{sub}</p> : null}
  </div>
)

const KIND_COLS: ReactNode[][] = [
  [<ImageCard img={IMG.bangor} ratio="1 / 1" src={SRC.instagram()} />, <QuoteCard text="Good defaults beat good settings." src={SRC.chrome()} />],
  [<VideoCard img={IMG.desk} ratio="4 / 5" title="3 spacing rules every interface needs" src={SRC.tiktok()} length="0:48" />, <NoteCard text="Peach to lilac for the paywall hero" time="5h" />],
  [<PostCard name="Mara Okafor" handle="@maraokafor" text="Stop designing empty states last." img={IMG.food} src={SRC.x()} />, <CodeCard lang="CSS" code={'.card:active {\n  scale: 0.97;\n}'} src={SRC.github()} />],
  [<ArticleCard img={IMG.tv} title="The Case for Quieter Interfaces" src={SRC.ux()} />, <ImageCard img={IMG.poster} ratio="4 / 5" src={SRC.pinterest()} />],
  [<LinkCard title="Hick's law and the cost of choice" src={SRC.medium()} />, <ImageCard img={IMG.dashboard} src={SRC.mobbin()} />],
]
const ORDER = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1]]

export const Cards = ({ t, t0 = 0.5 }: { t: number; t0?: number }) => (
  <div className="vcards">
    {KIND_COLS.map((col, c) => (
      <div key={c} className="vcards-col">
        {col.map((card, r) => <div key={r} style={rise(t, t0 + ORDER.findIndex(([x, y]) => x === c && y === r) * B * 0.5, 40)}>{card}</div>)}
      </div>
    ))}
  </div>
)

export const Outro = ({ t, line }: { t: number; line: string }) => {
  const m = out(lin(0.1, 0.6, t))
  return (
    <div className="voutro">
      <span style={{ opacity: m, transform: `scale(${0.85 + 0.15 * m})` }}><Stagger size={64} /></span>
      <div className="vh vh1" style={{ ...rise(t, 0.3, 14), marginTop: 22 }}>Stash</div>
      <p className="vsub" style={{ ...rise(t, 0.55, 10), marginTop: 8, fontSize: 22 }}>{line}</p>
      <div className="voutro-links" style={rise(t, 0.8, 8)}>
        <span><Android size={16} />Android</span><span><Apple size={16} />Mac</span><span><Windows size={14} />Windows</span>
        <span><Chrome size={15} />Chrome</span><span><Globe size={15} strokeWidth={1.75} />Web</span>
      </div>
      <p className="voutro-url" style={rise(t, 1.0, 8)}>stash.bernardyamoah.com</p>
    </div>
  )
}

// The site's hero (Mac app + phone quick-save) on a tighter clock: no countdown, the card lands sooner.
type H = R & { landed: boolean }
const heroScript = async (a: Act<H>) => {
  await a.wait(400)
  a.put({ up: true })
  await a.wait(250)
  a.put({ saved: true })
  await a.wait(1200)
  await a.click('done')
  a.put({ up: false })
  await a.wait(420)
  a.put({ landed: true })
  await a.wait(10000)
}
export const MacHero = () => (
  <Stage<H> width={1312} height={640} initial={{ ...R0, landed: false }} script={heroScript} play="once" cursor={{ at: { x: 1180, y: 600 }, style: 'touch' }} className="demo demo-hero">
    {(s) => <div className="scene">
      <div className="mac"><span className="lights"><i /><i /><i /></span><Sidebar /><MacGrid landed={s.landed} /></div>
      <div className="sat"><Share step={s.up ? 1 : 0} /><div className="vscrim" data-on={s.up || undefined} /><Receipt s={s} /></div>
    </div>}
  </Stage>
)

// Sharing a TikTok: Android's share sheet, Stash, then the receipt; Board opens the boards, Motion takes its check.
type Sh = R & { sys: boolean }
const shareScript = async (a: Act<Sh>) => {
  await a.wait(300)
  await a.click('share-stash')
  a.put({ sys: false, up: true })
  await a.wait(200)
  a.put({ saved: true })
  await a.wait(600)
  await a.click('part-board')
  a.put({ open: true })
  await a.wait(400)
  await a.click('row-motion')
  a.put({ picked: true })
  await a.wait(10000)
}
export const PhoneShare = () => (
  <Stage<Sh> width={386} height={528} initial={{ ...R0, sys: true }} script={shareScript} play="once" cursor={{ at: { x: 330, y: 470 }, style: 'touch' }} className="demo">
    {(s) => <div className="vphone">
      <div className="tiktok" data-dim><img src="/img/notebook.webp" alt="" /></div>
      <SystemShare up={s.sys} />
      <div className="vscrim" data-on={s.up || undefined} />
      <Receipt s={s} />
    </div>}
  </Stage>
)

export const intro: Video = {
  scenes: [
    { beats: 4, render: (t) => <div className="vcenter"><Words text={'A pinboard for\neverything you save.'} t={t} t0={0.05} gap={0.05} className="vh1" style={{ textAlign: 'center', fontSize: 72 }} /></div> },
    { beats: 9, render: (t) => <>
      <Caption t={t} title={'Share from\nany app.'} sub="It saves before the sheet opens." y={190} />
      <Box x={470} y={12} w={386} h={528}><PhoneShare /></Box>
    </> },
    { beats: 7, render: (t) => <>
      <div className="vabs" style={{ left: 0, right: 0, top: 48, textAlign: 'center' }}><Words text="Every save becomes a card." t={t} t0={0.1} className="vh2" /></div>
      <Cards t={t} t0={0.45} />
    </> },
    { beats: 11, render: (t) => <>
      <div className="vabs" style={{ left: 64, top: 40 }}><Words text="On your phone, Mac and the web." t={t} t0={0.1} className="vh2" /></div>
      <Box x={40} y={111} w={880} h={429}><MacHero /></Box>
    </> },
    { beats: 6, render: (t) => <>
      <Caption t={t} title={'No account.\nPair with a code.'} sub="Your saves sync through a Worker you run." x={500} y={196} w={400} />
      <div className="vabs" style={{ left: 80, top: 70, width: 360, ...rise(t, 0.1, 24) }}><PairStill /></div>
    </> },
    { beats: 6, render: (t) => <Outro t={t} line="Free, open source, no account." /> },
  ],
}
