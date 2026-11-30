// The quick-save sheet as the app draws it today (app/src/ShareSheet.tsx, A01 "B · Receipt"): the
// thumbnail lands on a fanned stack, Saved with the source line, Done; Board, Tag and Note open the
// sorting part (type chip and tags, recent boards with a check circle, the note field).
import { Check, Clapperboard, Hash, LayoutGrid, PenLine, Plus, X } from 'lucide-react'
import { BrandMark } from '../src/kit'
import { Stagger, TikTok } from '../src/marks'

export type R = { up: boolean; saved: boolean; open: boolean; picked: boolean }
export const R0: R = { up: false, saved: false, open: false, picked: false }

const BOARDS: [string, string, number][] = [['Motion', '/img/motion.webp', 24], ['Typography', '/img/poster.webp', 41], ['Onboarding', '/img/payments.webp', 18]]

export function Receipt({ s, thumb = '/img/notebook.webp' }: { s: R; thumb?: string }) {
  return (
    <div className="rsheet" data-up={s.up || undefined} data-open={s.open || undefined}>
      <div className="rhandle"><i /></div>
      <div className="rhead">
        <div className="rstack" data-on={s.saved || undefined}><i className="far" /><i className="near" /><span className="rthumb"><img src={thumb} alt="" /></span></div>
        <div className="rstatus">
          <div className="rlabel">{s.saved ? 'Saved' : ''}</div>
          <div className="rfrom"><TikTok size={12} />TikTok · @studio.mono · Video</div>
        </div>
        <span className="rdone" data-target="done">Done</span>
      </div>
      {s.open ? (
        <div className="rbody">
          <div className="rchips">
            <span className="rtype"><Clapperboard size={14} strokeWidth={1.75} />Video</span>
            <span className="rtag">#ui-tips<X size={14} strokeWidth={1.75} /></span>
            <span className="rtag">#spacing<X size={14} strokeWidth={1.75} /></span>
            <span className="rtag radd"><Plus size={14} strokeWidth={1.75} />Tag</span>
          </div>
          <div><div className="rboards-head"><b>Boards</b><span>New</span></div>
          {BOARDS.map(([name, img, n], i) => (
            <div key={name} className="rrow" data-target={i === 0 ? 'row-motion' : undefined}>
              <span className="rcover"><img src={img} alt="" /></span>
              <div><b>{name}</b><span>{i === 0 && s.picked ? n + 1 : n}</span></div>
              <span className="rcircle" data-on={(i === 0 && s.picked) || undefined}><i><Check size={14} strokeWidth={2} /></i></span>
            </div>
          ))}</div>
          <div className="rnote"><PenLine size={16} strokeWidth={1.75} />Add a note</div>
        </div>
      ) : (
        <div className="rparts">
          <span data-target="part-board"><LayoutGrid size={18} strokeWidth={1.75} />Board</span>
          <span><Hash size={18} strokeWidth={1.75} />Tag</span>
          <span><PenLine size={18} strokeWidth={1.75} />Note</span>
        </div>
      )}
    </div>
  )
}

/** Android's own share sheet over the TikTok, with Stash in the app row. */
export function SystemShare({ up }: { up: boolean }) {
  return (
    <div className="system-share" data-up={up || undefined}>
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
  )
}
