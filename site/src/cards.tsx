// Stash's cards as the app draws them (copy/DESIGN.md Cards): the content block is the card, outlined
// at 10% when it is an image, captioned with a plain title and a meta line (dot · source · time).
import { Play } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { Medium } from './marks'

export type Src = { name: string; dot: string; time: string }

export const SRC = {
  instagram: (time = '2d'): Src => ({ name: 'Instagram', dot: '#E1306C', time }),
  tiktok: (time = '1d'): Src => ({ name: 'TikTok', dot: 'var(--text-primary)', time }),
  x: (time = '4h'): Src => ({ name: 'X', dot: 'var(--text-primary)', time }),
  chrome: (time = 'Copied 2m'): Src => ({ name: 'Chrome', dot: 'var(--text-secondary)', time }),
  mobbin: (time = '3d'): Src => ({ name: 'Mobbin', dot: '#5B5BF0', time }),
  medium: (time = '1w'): Src => ({ name: 'Medium', dot: 'var(--text-primary)', time }),
  ux: (time = '5 min read'): Src => ({ name: 'uxdesign.cc', dot: '#16A34A', time }),
  github: (time = 'Copied 1h'): Src => ({ name: 'github.com', dot: 'var(--text-primary)', time }),
  pinterest: (time = '3d'): Src => ({ name: 'Pinterest', dot: '#E60023', time }),
}

export function Meta({ src }: { src: Src }) {
  return (
    <div className="meta">
      <i style={{ background: src.dot }} />
      <span className="meta-src">{src.name}</span>
      <span aria-hidden>·</span>
      <span className="meta-time">{src.time}</span>
    </div>
  )
}

type Img = { src: string; w: number; h: number; pos?: string }
const Media = ({ img, ratio, children }: { img: Img; ratio?: string; children?: ReactNode }) => (
  <div className="media" style={{ aspectRatio: ratio ?? `${img.w} / ${img.h}` } as CSSProperties}>
    <img src={img.src} width={img.w} height={img.h} alt="" loading="lazy" decoding="async" style={{ objectPosition: img.pos }} />
    {children}
  </div>
)

export const ImageCard = ({ img, ratio, src, title }: { img: Img; ratio?: string; src: Src; title?: string }) => (
  <div className="card">
    <Media img={img} ratio={ratio} />
    {title ? <div className="card-title">{title}</div> : null}
    <Meta src={src} />
  </div>
)

export const VideoCard = ({ img, ratio, title, src, length }: { img: Img; ratio?: string; title: string; src: Src; length: string }) => (
  <div className="card">
    <Media img={img} ratio={ratio}>
      <span className="play"><Play size={12} fill="currentColor" strokeWidth={0} /></span>
      <span className="length">{length}</span>
    </Media>
    <div className="card-title">{title}</div>
    <Meta src={src} />
  </div>
)

/** A phone screenshot on a sunken block (the app's "Design screen" card). */
export const ScreenCard = ({ img, title, sub, src }: { img: Img; title: string; sub?: string; src: Src }) => (
  <div className="card">
    <div className="screen-block"><img src={img.src} width={img.w} height={img.h} alt="" loading="lazy" decoding="async" /></div>
    <div className="card-title">{title}</div>
    {sub ? <div className="card-sub">{sub}</div> : null}
    <Meta src={src} />
  </div>
)

export const PostCard = ({ name, handle, text, img, src }: { name: string; handle: string; text: string; img?: Img; src: Src }) => (
  <div className="card">
    <div className="block post">
      <div className="post-head">
        <img className="avatar" src="/img/avatar.webp" width={26} height={26} alt="" loading="lazy" />
        <div><div className="post-name">{name}</div><div className="post-handle">{handle}</div></div>
      </div>
      <p>{text}</p>
      {img ? <div className="post-media"><img src={img.src} width={img.w} height={img.h} alt="" loading="lazy" decoding="async" /></div> : null}
    </div>
    <Meta src={src} />
  </div>
)

export const ArticleCard = ({ img, title, src }: { img: Img; title: string; src: Src }) => (
  <div className="card">
    <Media img={img} ratio="284 / 100" />
    <div className="card-title article">{title}</div>
    <Meta src={src} />
  </div>
)

export const LinkCard = ({ title, src }: { title: string; src: Src }) => (
  <div className="card">
    <div className="block link"><span className="favicon"><Medium size={22} /></span></div>
    <div className="card-title">{title}</div>
    <Meta src={src} />
  </div>
)

export const QuoteCard = ({ text, src }: { text: string; src: Src }) => (
  <div className="card">
    <div className="block quote">“{text}”</div>
    <Meta src={src} />
  </div>
)

export const CodeCard = ({ lang, code, src }: { lang: string; code: string; src: Src }) => (
  <div className="card">
    <div className="block code"><span className="lang">{lang}</span><pre>{code}</pre></div>
    <Meta src={src} />
  </div>
)

export const NoteCard = ({ text, time }: { text: string; time: string }) => (
  <div className="card">
    <Meta src={{ name: 'Note', dot: 'var(--accent)', time }} />
    <div className="block note">{text}</div>
  </div>
)

export const IMG = {
  desk: { src: '/img/desk.webp', w: 402, h: 720 },
  notebook: { src: '/img/notebook.webp', w: 402, h: 720 },
  paywall: { src: '/img/paywall.webp', w: 333, h: 720 },
  food: { src: '/img/food.webp', w: 720, h: 393 },
  poster: { src: '/img/poster.webp', w: 402, h: 720 },
  motion: { src: '/img/motion.webp', w: 720, h: 393 },
  finance: { src: '/img/finance.webp', w: 337, h: 720 },
  payments: { src: '/img/payments.webp', w: 333, h: 720 },
  stickers: { src: '/img/stickers.webp', w: 720, h: 720 },
  building: { src: '/img/building.webp', w: 576, h: 720 },
  bangor: { src: '/img/bangor.webp', w: 573, h: 573 },
  tv: { src: '/img/tv.webp', w: 1200, h: 500 },
  dashboard: { src: '/img/dashboard.webp', w: 720, h: 393 },
} satisfies Record<string, Img>
