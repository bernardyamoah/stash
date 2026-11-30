// Small desktop pieces: icon buttons with tooltips, menus, dialogs, the toggle.
import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useColors } from '../theme';

// Tooltips (3.7): the first waits 500ms and grows in over 125ms; while one is showing, or just
// after, its neighbours open at once with no animation.
let tipWarmUntil = 0;

export function IconButton({ label, onClick, children, up, pressed, hint }: {
  label: string; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; children: ReactNode; up?: boolean; pressed?: boolean;
  /** The key that does the same, shown in the tooltip. */
  hint?: string;
}) {
  const [tip, setTip] = useState<null | 'grow' | 'instant'>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const enter = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    if (Date.now() < tipWarmUntil) setTip('instant');
    else timer.current = setTimeout(() => setTip('grow'), 500);
  };
  const leave = () => {
    clearTimeout(timer.current);
    if (tip) tipWarmUntil = Date.now() + 400;
    setTip(null);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button className="ibtn press" aria-label={label} aria-pressed={pressed} onClick={(e) => { leave(); onClick(e); }} onPointerEnter={enter} onPointerLeave={leave}>
      {children}
      {tip ? <span role="tooltip" className={up ? 'tip up' : 'tip'} data-instant={tip === 'instant'}>{label}{hint ? <span className="tip-kbd">{hint}</span> : null}</span> : null}
    </button>
  );
}

export type MenuEntry =
  | { label: string; icon?: LucideIcon; onSelect: () => void; danger?: boolean; hint?: string }
  | { heading: string }
  | 'sep';

/** A menu at a point (right-click) or under a trigger. Grows from the corner nearest the anchor;
 *  Esc, a click outside or a choice closes it at once. */
export function Menu({ at, items, onClose, width }: { at: { x: number; y: number; alignRight?: boolean }; items: MenuEntry[]; onClose: () => void; width?: number }) {
  const c = useColors();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; origin: string } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const { width: w, height: h } = el.getBoundingClientRect();
    let left = at.alignRight ? at.x - w : at.x;
    let top = at.y;
    const flipX = left + w > innerWidth - 8;
    const flipY = top + h > innerHeight - 8;
    if (flipX) left = Math.max(8, at.x - w);
    if (flipY) top = Math.max(8, at.y - h);
    setPos({ left: Math.max(8, left), top, origin: `${flipY ? 'bottom' : 'top'} ${flipX || at.alignRight ? 'right' : 'left'}` });
    el.querySelector<HTMLButtonElement>('.menu-row')?.focus({ preventScroll: true });
  }, [at]);
  useEffect(() => {
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const rows = [...ref.current!.querySelectorAll<HTMLButtonElement>('.menu-row')];
        const i = rows.indexOf(document.activeElement as HTMLButtonElement);
        rows[(i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
      }
    };
    addEventListener('pointerdown', down, true);
    addEventListener('keydown', key, true);
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); };
  }, [onClose]);
  return (
    <div ref={ref} role="menu" className="pop menu" style={{ left: pos?.left ?? at.x, top: pos?.top ?? at.y, transformOrigin: pos?.origin, visibility: pos ? 'visible' : 'hidden', width }}>
      {items.map((it, i) =>
        it === 'sep' ? <div key={i} className="menu-sep" /> :
        'heading' in it ? <div key={i} className="menu-label ellipsis">{it.heading}</div> : (
          <button key={i} role="menuitem" className={it.danger ? 'menu-row danger' : 'menu-row'} onClick={() => { onClose(); it.onSelect(); }}>
            {it.icon ? <it.icon size={16} color={it.danger ? c.danger : c.textSecondary} strokeWidth={1.75} /> : null}
            <span className="ellipsis">{it.label}</span>
            {it.hint ? <span className="menu-kbd" aria-hidden>{it.hint}</span> : null}
          </button>
        ),
      )}
    </div>
  );
}

/** Enters by CSS transition from data-state="enter". Parents unmount it when it closes, so the exit
 *  plays on a copy left in its place, starting from wherever the entrance had got to. Esc closes at
 *  once (keyboard, no motion). */
export function Dialog({ title, children, onClose, actions, showTitle = true, icon, className }: {
  title: string; children?: ReactNode; onClose: () => void; actions: ReactNode; showTitle?: boolean; icon?: ReactNode; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Esc leaves the same way a click or a button does (Bernard, 30 Nov 2026: every dialog animates out).
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [onClose]);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.getBoundingClientRect(); // the enter state is drawn before it changes, so it transitions
    el.dataset.state = 'open';
    return () => exitCopy(el);
  }, []);
  return (
    <div ref={ref} className="scrim" data-state="enter" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} className={className ? `dialog ${className}` : 'dialog'}>
        {showTitle ? <div className="title dialog-title">{icon}{title}</div> : null}
        {children}
        <div className="dialog-actions">{actions}</div>
      </div>
    </div>
  );
}

/** Plays a dialog's exit on a copy, so the real one can unmount at once and whatever comes next isn't held up.
 *  The box fades, sinks and softens; the backdrop's own blur and dim fade with it (WebKit drops a backdrop
 *  blur the moment its element's opacity changes, which read as a cut). A gentle ease-out, never ease-in;
 *  `ms` is the full-motion length. `soft` blurs the box as it goes; a big box (the command dialog) skips that, since
 *  WebKit drops frames blurring a large layer and the exit read as a cut. */
export function exitCopy(el: HTMLElement, ms = 300, soft = true) {
  const box = el.querySelector<HTMLElement>('.dialog');
  if (!box || !el.isConnected) return;
  const from = getComputedStyle(box);
  const scrim = getComputedStyle(el);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const copy = el.cloneNode(true) as HTMLElement;
  copy.removeAttribute('data-state');
  copy.style.pointerEvents = 'none';
  copy.setAttribute('aria-hidden', 'true');
  document.body.append(copy);
  const timing = { duration: reduced ? 150 : ms, easing: reduced ? 'ease' : 'cubic-bezier(0.25, 0.46, 0.45, 0.94)', fill: 'forwards' as const };
  copy.querySelector('.dialog')!.animate(reduced
    ? [{ opacity: from.opacity }, { opacity: 0 }]
    : soft
      ? [{ opacity: from.opacity, transform: from.transform, filter: from.filter }, { opacity: 0, transform: 'translateY(8px) scale(0.96)', filter: 'blur(6px)' }]
      : [{ opacity: from.opacity, transform: from.transform }, { opacity: 0, transform: 'translateY(8px) scale(0.96)' }], timing);
  const blur = scrim.backdropFilter || scrim.getPropertyValue('-webkit-backdrop-filter') || 'none';
  copy.animate([
    { backgroundColor: scrim.backgroundColor, backdropFilter: blur, webkitBackdropFilter: blur } as Keyframe,
    { backgroundColor: 'rgba(0, 0, 0, 0)', backdropFilter: 'blur(0px)', webkitBackdropFilter: 'blur(0px)' } as Keyframe,
  ], timing).onfinish = () => copy.remove();
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} className="toggle" onClick={() => onChange(!on)} />;
}

/** The Stagger mark (DESIGN.md Logo): two white cards on a cobalt square, on a 16-unit grid. */
export const Mark = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
    <rect width={16} height={16} rx={3.75} fill="var(--accent)" />
    <rect x={3} y={3} width={4} height={7} rx={1.25} fill="#FFFFFF" />
    <rect x={9} y={6} width={4} height={7} rx={1.25} fill="#FFFFFF" />
  </svg>
);
