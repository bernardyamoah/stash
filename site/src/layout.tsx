// The floating pill nav and the footer, shared by / and /download.
import { Menu as MenuIcon, X as Close } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Stagger } from './marks'
import { RELEASES, REPO } from './release'

const LINKS = [
  { label: 'Features', href: '/#capture' },
  { label: 'Web app', href: '/app/' },
  { label: 'GitHub', href: REPO },
]

export function Nav() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const top = useRef<HTMLSpanElement>(null)
  // The pill takes its frosted background once the page moves under it
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting))
    io.observe(top.current!)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('pointerdown', down)
    addEventListener('keydown', key)
    return () => { removeEventListener('pointerdown', down); removeEventListener('keydown', key) }
  }, [open])
  return (
    <>
    <span className="nav-top" ref={top} aria-hidden />
    <header className="nav-wrap">
      <nav className="nav" ref={ref} aria-label="Main" data-scrolled={scrolled || undefined}>
        <a className="wordmark" href="/" aria-label="Stash home"><Stagger size={24} />Stash</a>
        <div className="nav-links">
          {LINKS.map((l) => <a key={l.label} href={l.href}>{l.label}</a>)}
        </div>
        <a className="btn btn-ink nav-cta" href="/download/">Download</a>
        <button className="nav-menu" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <Close size={20} strokeWidth={1.75} /> : <MenuIcon size={20} strokeWidth={1.75} />}
        </button>
        <div className="nav-sheet" data-open={open || undefined} inert={!open}>
          {LINKS.map((l) => <a key={l.label} href={l.href} onClick={() => setOpen(false)}>{l.label}</a>)}
          <a className="btn btn-ink" href="/download/">Download</a>
        </div>
      </nav>
    </header>
    </>
  )
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-top">
        <a className="wordmark wordmark-lg" href="/" aria-label="Stash home"><Stagger size={32} />Stash</a>
        <div className="footer-links">
          <a href={REPO}>GitHub</a>
          <a href={RELEASES}>Releases</a>
          <a href="/app/">Web app</a>
        </div>
      </div>
      <div className="wrap footer-bottom">
        <span>Made by <a href="https://bernardyamoah.com">Bernard Yamoah</a>.</span>
        <a href={`${REPO}/blob/HEAD/LICENSE`}>MIT licence</a>
      </div>
    </footer>
  )
}
