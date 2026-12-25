// Small desktop pieces on ui-sdk, in Stash's own look (styles.ts maps each part): icon buttons with
// tooltips, menus, dialogs, confirms, the switch. web.css is here for the toast's look only.
import '@ui-sdk/core/web.css';
import {
  AlertDialog, AlertDialogBackdrop, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
} from '@ui-sdk/react/alert-dialog';
import { Button } from '@ui-sdk/react/button';
import { Dialog as Root, DialogBackdrop, DialogContent, DialogTitle } from '@ui-sdk/react/dialog';
import { Menu as MenuRoot, MenuContent, MenuGroup, MenuGroupLabel, MenuItem, MenuItemIcon, MenuSeparator, createMenuController } from '@ui-sdk/react/menu';
import { Switch, SwitchThumb } from '@ui-sdk/react/switch';
import { Toggle as Press } from '@ui-sdk/react/toggle';
import { Tooltip, TooltipContent, TooltipShortcut, TooltipTrigger } from '@ui-sdk/react/tooltip';
import type { LucideIcon } from 'lucide-react-native';
import { useLayoutEffect, useState, type ReactNode } from 'react';

export { DialogClose as Close } from '@ui-sdk/react/dialog';

// Tooltips (3.7): the first waits 500ms; while one is showing, or just after, the next opens at once
// (ui-sdk groups them and marks those data-instant).
export function IconButton({ label, onClick, children, side = 'bottom', pressed, hint }: {
  label: string; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; children: ReactNode;
  side?: 'top' | 'right' | 'bottom'; pressed?: boolean;
  /** The key that does the same, like "mod+k", shown in the tooltip. */
  hint?: string;
}) {
  // `pressed` is the place on screen, so a press never flips it; onClick goes there.
  return (
    <Tooltip delay={500} type="label" shortcut={hint}>
      <TooltipTrigger className="ibtn press" aria-label={label} onClick={onClick} render={pressed === undefined ? <Button /> : <Press pressed={pressed} onPressedChange={(_, d) => d.cancel()} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent side={side}>{label}{hint ? <TooltipShortcut /> : null}</TooltipContent>
    </Tooltip>
  );
}

export type MenuEntry =
  // hint: a shortcut like "f" or "mod+k", shown beside the label.
  | { label: string; icon?: LucideIcon; onSelect: () => void; danger?: boolean; disabled?: boolean; hint?: string }
  | { heading: string }
  | 'sep';

/** A menu at a point (right-click) or under a trigger. Esc, a press outside or a choice closes it at once;
 *  a choice can open another menu in its place (Add to board…). */
export function Menu({ at, items, onClose, width }: { at: { x: number; y: number; alignRight?: boolean }; items: MenuEntry[]; onClose: () => void; width?: number }) {
  const row = (it: Exclude<MenuEntry, { heading: string }>, i: number) => it === 'sep' ? <MenuSeparator key={i} /> : (
    <MenuItem key={i} destructive={it.danger} disabled={it.disabled} shortcut={it.hint} onSelect={() => { onClose(); it.onSelect(); }}>
      {it.icon ? <MenuItemIcon><it.icon size={16} color="currentColor" strokeWidth={1.75} /></MenuItemIcon> : null}
      {it.label}
    </MenuItem>
  );
  // A heading names the rows under it, up to the next separator.
  const parts: ReactNode[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it === 'sep' || !('heading' in it)) { parts.push(row(it, i)); continue; }
    let end = i + 1;
    while (end < items.length && items[end] !== 'sep' && !('heading' in (items[end] as object))) end++;
    parts.push(<MenuGroup key={i}><MenuGroupLabel>{it.heading}</MenuGroupLabel>{items.slice(i + 1, end).map((r, k) => row(r as Exclude<MenuEntry, { heading: string }>, i + 1 + k))}</MenuGroup>);
    i = end - 1;
  }
  const [menu] = useState(() => createMenuController());
  // Opens with the first row focused, and again for the rows a choice put in its place.
  useLayoutEffect(() => { menu.open({ anchor: { x: at.x, y: at.y }, focus: 'first' }); }, [menu, at, items]);
  return (
    // A choice is the parent's to close (onSelect), so it can put another menu here instead. modal={false} lets
    // the press that closes it land (a right-click on another card).
    <MenuRoot controller={menu} modal={false} onOpenChange={(open, d) => { if (open) return; if (d.reason === 'item-press') d.cancel(); else onClose(); }}>
      <MenuContent align={at.alignRight ? 'end' : 'start'} sideOffset={0} style={width ? { width } : undefined}>
        {parts}
      </MenuContent>
    </MenuRoot>
  );
}

/** A dialog its parent mounts while it's wanted. Close parts, Esc, a press outside or `open` turning false
 *  animate it out first; `onClose` runs once the exit ends, so the parent unmounts it then. */
export function Dialog({ title, children, onClose, actions, showTitle = true, icon, className, open = true }: {
  title: string; children?: ReactNode; onClose: () => void; actions: ReactNode; showTitle?: boolean; icon?: ReactNode; className?: string; open?: boolean;
}) {
  const [dismissed, setDismissed] = useState(false);
  return (
    <Root open={open && !dismissed} onOpenChange={(o) => { if (!o) setDismissed(true); }} onOpenChangeComplete={(o) => { if (!o) onClose(); }}>
      <DialogBackdrop className="scrim" />
      <DialogContent className={className ? `dialog ${className}` : 'dialog'} aria-label={showTitle ? undefined : title}>
        {showTitle ? <DialogTitle className="dialog-title">{icon}{title}</DialogTitle> : null}
        {children}
        <div className="dialog-actions">{actions}</div>
      </DialogContent>
    </Root>
  );
}

/** Asks before something that can't be undone. `onConfirm` runs on the agreeing answer; a Promise it returns
 *  keeps the dialog open until it settles, and a rejection keeps it open. */
export function Confirm({ title, body, action, danger = true, onConfirm, onClose }: {
  title: string; body: ReactNode; action: string; danger?: boolean; onConfirm: () => unknown; onClose: () => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <AlertDialog open={open} onOpenChange={setOpen} onOpenChangeComplete={(o) => { if (!o) onClose(); }}>
      <AlertDialogBackdrop className="scrim" />
      <AlertDialogContent className="dialog">
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{body}</AlertDialogDescription>
        <div className="dialog-actions">
          <AlertDialogClose>Cancel</AlertDialogClose>
          <AlertDialogClose value="confirm" data-variant={danger ? 'destructive' : 'solid'} action={onConfirm}>{action}</AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return <Switch checked={on} onCheckedChange={onChange} aria-label={label}><SwitchThumb /></Switch>;
}

/** The Stagger mark (DESIGN.md Logo): two white cards on a cobalt square, on a 16-unit grid. */
export const Mark = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden>
    <rect width={16} height={16} rx={3.75} fill="var(--accent)" />
    <rect x={3} y={3} width={4} height={7} rx={1.25} fill="#FFFFFF" />
    <rect x={9} y={6} width={4} height={7} rx={1.25} fill="#FFFFFF" />
  </svg>
);
