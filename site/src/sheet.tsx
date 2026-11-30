// The quick-save sheet (Receipt) and the parts the extension popup draws: board tiles, chips, Saved row.
import { Check, CircleCheck, Clapperboard, Hash, LayoutGrid, Newspaper, PenLine, Plus, X as Remove, X } from 'lucide-react'
import { TikTok } from './marks'

export const BOARDS = [
  { name: 'Onboarding', img: '/img/payments.webp' },
  { name: 'Motion', img: '/img/motion.webp' },
  { name: 'Typography', img: '/img/poster.webp' },
  { name: 'Brand refs', img: '/img/bangor.webp' },
  { name: 'Paywalls', img: '/img/paywall.webp' },
]

export function BoardTile({ name, img, picked, target }: { name: string; img?: string; picked?: boolean; target?: string }) {
  return (
    <div className="btile" data-picked={picked || undefined} data-target={target}>
      <span className="btile-thumb">
        {img ? <img src={img} alt="" width={64} height={64} /> : <Plus size={20} strokeWidth={1.75} />}
        <span className="btile-check"><Check size={11} strokeWidth={3} /></span>
      </span>
      <span className="btile-name">{name}</span>
    </div>
  )
}

export function Chip({ icon, children, remove }: { icon?: React.ReactNode; children: React.ReactNode; remove?: boolean }) {
  return <span className="tchip">{icon}{children}{remove ? <Remove size={12} strokeWidth={2} /> : null}</span>
}

export function SavedRow({ saved, thumb, title, source }: { saved: boolean; thumb: string; title: React.ReactNode; source?: React.ReactNode }) {
  return (
    <div className="saved-row">
      <img className="saved-thumb" src={thumb} alt="" width={44} height={52} />
      <div className="saved-text">
        <div className="saved-title">
          Saved
          <span className="saved-tick" data-on={saved || undefined}><CircleCheck size={17} strokeWidth={1.75} /></span>
        </div>
        <div className="saved-src">{source ?? title}</div>
      </div>
    </div>
  )
}

/** The quick-save sheet as the app draws it today (app/src/ShareSheet.tsx, A01 "B · Receipt"; stash.pen
 *  W01 hero and Share sheet panel): the thumbnail lands on a fanned stack, Saved with the source line, Done;
 *  Board, Tag and Note open the sorting part (type chip and tags, recent boards with a check, the note). */
export type R = { up: boolean; saved: boolean; open: boolean; picked: boolean }
export const R0: R = { up: false, saved: false, open: false, picked: false }

const RECENT: [string, string, number][] = [['Motion', '/img/motion.webp', 24], ['Typography', '/img/poster.webp', 41], ['Onboarding', '/img/payments.webp', 18]]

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
          {RECENT.map(([name, img, n], i) => (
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

export const ArticleChip = () => <Chip icon={<Newspaper size={14} strokeWidth={1.75} />}>Article</Chip>
