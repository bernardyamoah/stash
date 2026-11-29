// Small desktop pieces: icon buttons with tooltips, menus, dialogs, the toggle.
import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useColors } from '../theme';

// Tooltips (3.7): the first waits 500ms and grows in over 125ms; while one is showing, or just
// after, its neighbours open at once with no animation.
let tipWarmUntil = 0;

export function IconButton({ label, onClick, children, up, pressed }: {
  label: string; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; children: ReactNode; up?: boolean; pressed?: boolean;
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
      {tip ? <span role="tooltip" className={up ? 'tip up' : 'tip'} data-instant={tip === 'instant'}>{label}</span> : null}
    </button>
  );
}

export type MenuEntry =
  | { label: string; icon?: LucideIcon; onSelect: () => void; danger?: boolean }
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
          </button>
        ),
      )}
    </div>
  );
}

export function Dialog({ title, children, onClose, actions }: { title: string; children?: ReactNode; onClose: () => void; actions: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [onClose]);
  return (
    <div className="scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} className="dialog">
        <div className="title">{title}</div>
        {children}
        <div className="dialog-actions">{actions}</div>
      </div>
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} className="toggle" onClick={() => onChange(!on)} />;
}
