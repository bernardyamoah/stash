// "Save from where you are": the share sheet, the extension and drop-to-save play once in view
// (COPY.md Animated panels 3 to 5); text selection, the Quick Settings tile and the menu bar stay still.
import { ArrowLeft, ArrowRight, ArrowUpRight, CircleCheck, PenLine, Plus, RotateCw } from 'lucide-react'
import { BrandMark, Collapse, Stage, type Act } from '../kit'
import { IMG, ImageCard, SRC } from '../cards'
import { Stagger } from '../marks'
import { ArticleChip, BoardTile, BOARDS, Chip, R0, Receipt, SavedRow, type R } from '../sheet'

// ── Share sheet (8 s) ──────────────────────────────────────────────────────

type Sh = R & { system: boolean; out: boolean }
const SH: Sh = { ...R0, system: true, out: false }
const shareScript = async (a: Act<Sh>) => {
  await a.wait(600)
  await a.click('share-stash') // Stash in the system share sheet
  a.put({ system: false, up: true })
  await a.wait(250)
  a.put({ saved: true }) // saved before the sheet settles: the thumbnail lands on its stack
  await a.wait(900)
  await a.click('part-board') // Board opens the sorting part
  a.put({ open: true })
  await a.wait(600)
  await a.click('row-motion')
  a.put({ picked: true })
  await a.wait(3600) // hold the result
  a.put({ out: true }) // the only cut: fade out, back to the start, fade in
  await a.wait(320)
  await a.snap({ ...SH, out: true })
  a.put({ out: false })
  await a.wait(360)
}

export function ShareDemo() {
  return (
    <Stage<Sh> width={386} height={432} initial={SH} poster={{ ...SH, system: false, up: true, saved: true, open: true, picked: true }} script={shareScript} play="loop"
      cursor={{ at: { x: 330, y: 400 }, style: 'touch', still: true }} className="demo demo-share">
      {(s) => (
        <div className="scene" data-out={s.out || undefined}><div className="share-phone">
          <div className="phone-screen">
            <div className="tiktok" data-dim><img src="/img/notebook.webp" alt="" /></div>
            <div className="system-share" data-up={s.system || undefined}>
              <span className="qsheet-handle" />
              <div className="system-share-title">Share</div>
              <div className="system-share-link"><img src="/img/notebook.webp" alt="" /><div><b>Spacing rules I keep coming back to</b><span>tiktok.com</span></div></div>
              <div className="system-share-apps">
                <span data-target="share-stash"><i className="app-icon stash"><Stagger size={30} /></i>Stash</span>
                <span><i className="app-icon"><BrandMark brand="gmail" size={26} tile={false} /></i>Gmail</span>
                <span><i className="app-icon"><BrandMark brand="slack" size={26} tile={false} /></i>Slack</span>
                <span><i className="app-icon"><BrandMark brand="google-drive" size={26} tile={false} /></i>Drive</span>
              </div>
            </div>
            <div className="rscrim" data-on={s.up || undefined} />
            <Receipt s={s} />
          </div>
        </div></div>
      )}
    </Stage>
  )
}

// ── Chrome extension (10 s) ────────────────────────────────────────────────

type Ex = { popup: boolean; picked: boolean; toast: boolean; out: boolean }
const EX: Ex = { popup: false, picked: false, toast: false, out: false }
const extScript = async (a: Act<Ex>) => {
  await a.wait(500)
  await a.click('ext-button')
  a.put({ popup: true }) // opens on Saved
  await a.wait(900)
  await a.click('board-onboarding')
  a.put({ picked: true })
  await a.wait(1600)
  await a.move('article', { duration: 700 })
  await a.click()
  a.put({ popup: false, picked: false }) // a click on the page closes it
  await a.wait(900)
  await a.key('alt')
  await a.key('alt+shift')
  await a.key('alt+shift+s') // saves with no popup: only the toast
  a.put({ toast: true })
  await a.wait(2600)
  a.put({ toast: false })
  await a.wait(500)
  await a.click('ext-button')
  a.put({ popup: true })
  await a.wait(700)
  await a.move('board-onboarding')
  await a.click()
  a.put({ picked: true })
  await a.wait(2400) // hold the result
  a.put({ out: true }) // the only cut: fade out, back to the start, fade in
  await a.wait(320)
  await a.snap({ ...EX, out: true })
  a.put({ out: false })
  await a.wait(360)
}

export function ExtensionDemo() {
  return (
    <Stage<Ex> width={620} height={392} initial={EX} poster={{ ...EX, popup: true, picked: true }}
      script={extScript} play="loop" keys="bottom-left" cursor={{ at: { x: 420, y: 330 }, still: true }} className="demo demo-ext">
      {(s) => (
        <div className="scene" data-out={s.out || undefined}><div className="browser">
          <div className="browser-bar">
            <span className="lights"><i /><i /><i /></span>
            <ArrowLeft size={16} strokeWidth={1.75} /><ArrowRight size={16} strokeWidth={1.75} /><RotateCw size={15} strokeWidth={1.75} />
            <span className="browser-url">uxdesign.cc/the-case-for-quieter-interfaces</span>
            <span className="ext-button" data-target="ext-button" data-cursor="pointer" data-open={s.popup || undefined}><Stagger size={18} /></span>
          </div>
          <div className="page" data-target="article">
            <div className="page-meta">12 November 2026 · 5 min read</div>
            <div className="page-title">The Case for Quieter Interfaces</div>
            <p>Most screens shout. The ones that last are the ones that wait for us: fewer colours, fewer badges, more room for the thing we came for.</p>
            <img src="/img/tv.webp" alt="" width={1200} height={500} />
          </div>
          <div className="ext-popup" data-open={s.popup || undefined}>
            <SavedRow saved={s.popup} thumb="/img/tv.webp" title="The Case for Quieter Interfaces" />
            <div className="tchips"><ArticleChip /><Chip remove>#interfaces</Chip><Chip remove>#calm</Chip><span className="tchip round"><Plus size={14} strokeWidth={1.75} /></span></div>
            <div className="label">Add to board</div>
            <div className="btiles">
              <BoardTile name="New" />
              {BOARDS.slice(0, 4).map((b) => <BoardTile key={b.name} {...b} picked={s.picked && b.name === 'Onboarding'} target={`board-${b.name.toLowerCase()}`} />)}
            </div>
            <div className="note-field"><PenLine size={16} strokeWidth={1.75} />Add a note</div>
            <div className="ext-foot"><span>Undo</span><span className="accent">Open in Stash <ArrowUpRight size={14} strokeWidth={1.75} /></span></div>
          </div>
          <div className="page-toast" data-on={s.toast || undefined}>
            <CircleCheck size={16} strokeWidth={1.75} />Saved to Stash<span className="accent">Add to board</span>
          </div>
        </div></div>
      )}
    </Stage>
  )
}

// ── Screenshots and files (6 s) ────────────────────────────────────────────

type Dr = { at: { x: number; y: number } | null; over: boolean; landed: boolean; out: boolean }
const DR: Dr = { at: null, over: false, landed: false, out: false }
const dropScript = async (a: Act<Dr>) => {
  await a.wait(400)
  a.place({ x: -60, y: 210 })
  a.put({ at: { x: -60, y: 210 } })
  await a.drag({ x: 390, y: 210 }, (at) => a.put({ at, over: at.x > 40 }), { duration: 1500 })
  a.put({ at: null, over: false, landed: true }) // released: it lands as an Image card
  await a.wait(2600) // hold the result
  a.put({ out: true }) // the only cut: fade out, back to the start, fade in
  await a.wait(320)
  await a.snap({ ...DR, out: true })
  a.put({ out: false })
  await a.wait(360)
}

const ghostCols: [string, string][][] = [[['finance', '9 / 16']], [['desk', '9 / 14']], [['dashboard', '16 / 10'], ['food', '16 / 9']]]

export function DropDemo() {
  return (
    <Stage<Dr> width={784} height={318} initial={DR} poster={{ ...DR, at: { x: 390, y: 210 }, over: true }}
      script={dropScript} play="loop" cursor={{ at: { x: 390, y: 210 }, still: true }} className="demo demo-drop">
      {(s) => (
        <div className="scene" data-out={s.out || undefined}>
          <div className="drop-app">
            <div className="mason">
              <div className="col">
                <Collapse open={s.landed} reveal="drop"><ImageCard img={IMG.building} ratio="4 / 5" src={{ name: 'Screenshot', dot: 'var(--text-secondary)', time: 'now' }} /></Collapse>
                <ImageCard img={IMG.finance} ratio="9 / 16" src={SRC.mobbin()} />
              </div>
              {ghostCols.map((col, i) => (
                <div key={i} className="col">{col.map(([n, r]) => <ImageCard key={n} img={IMG[n as keyof typeof IMG]} ratio={r} src={SRC.instagram()} />)}</div>
              ))}
            </div>
          </div>
          <div className="drop-overlay" data-on={s.over || undefined}>
            <div className="drop-copy"><div className="drop-title">Drop to save</div><div className="drop-sub">2 images and 1 link</div></div>
          </div>
          {s.at ? (
            <div className="drag-stack" style={{ transform: `translate(${s.at.x}px, ${s.at.y}px)` }}>
              <img src="/img/building.webp" alt="" className="back" />
              <img src="/img/building.webp" alt="" className="front" />
              <span className="drag-count">3</span>
            </div>
          ) : null}
        </div>
      )}
    </Stage>
  )
}
