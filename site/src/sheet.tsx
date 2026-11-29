// The quick-save sheet (copy/DESIGN.md "Quick-save sheet", stash.pen A01) and the board tiles it and
// the extension popup share. Drawn from the app's own parts: the countdown bar, Saved with its tick,
// type and tag chips, the board row, the note field and Done.
import { Check, CircleCheck, Clapperboard, Newspaper, PenLine, Plus, X as Remove } from 'lucide-react'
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

/** step: 0 hidden, 1 risen, 2 saved, 3 board picked, 4 counting down. */
export function QuickSaveSheet({ step, picked = 'Motion', className }: { step: number; picked?: string; className?: string }) {
  return (
    <div className={`qsheet${className ? ` ${className}` : ''}`} data-up={step >= 1 || undefined}>
      <span className="qsheet-handle" />
      <span className="qsheet-bar"><i data-run={step >= 4 || undefined} /></span>
      <SavedRow saved={step >= 2} thumb="/img/notebook.webp" title="" source={<><TikTok size={12} /> TikTok · @studio.mono</>} />
      <div className="tchips">
        <Chip icon={<Clapperboard size={14} strokeWidth={1.75} />}>Video</Chip>
        <Chip remove>#ui-tips</Chip>
        <Chip remove>#spacing</Chip>
        <Chip icon={<Plus size={14} strokeWidth={1.75} />}>Tag</Chip>
      </div>
      <div className="qsheet-boards-head"><span>Boards</span><span className="strong">New</span></div>
      <div className="btiles">
        {BOARDS.map((b) => <BoardTile key={b.name} {...b} picked={step >= 3 && b.name === picked} target={`board-${b.name.toLowerCase()}`} />)}
      </div>
      <div className="note-field"><PenLine size={16} strokeWidth={1.75} />Add a note</div>
      <div className="qsheet-done">Done</div>
    </div>
  )
}

export const ArticleChip = () => <Chip icon={<Newspaper size={14} strokeWidth={1.75} />}>Article</Chip>
