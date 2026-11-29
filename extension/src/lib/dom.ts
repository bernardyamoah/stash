// Tiny DOM helpers: no framework in the popup, the options page or the content script.
import { createElement } from 'lucide';

export type IconNode = Parameters<typeof createElement>[0];
type Attr = string | number | boolean | null | undefined | ((e: Event) => void);
type Kid = Node | string | null | undefined | false;

/** h('button', { class: 'btn', onclick }, 'Undo'). `on…` keys become listeners. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, Attr> = {},
  ...kids: Kid[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') (el as HTMLInputElement).value = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids) if (kid != null && kid !== false) el.append(kid);
  return el;
}

/** A Lucide icon: 20px and a 1.75 stroke unless a size is given (DESIGN.md). */
export function icon(node: IconNode, size = 20): SVGElement {
  const svg = createElement(node);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  return svg;
}

/** The Stagger mark: two 4x7 cards on a 16-unit cobalt tile (brief 2, Logo). */
export function logo(size: number): SVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  for (const [x, y, w, hh, r, fill] of [[0, 0, 16, 16, 3.75, '#2B3FFF'], [3, 3, 4, 7, 1.25, '#FFFFFF'], [9, 6, 4, 7, 1.25, '#FFFFFF']] as const) {
    const rect = document.createElementNS(ns, 'rect');
    Object.entries({ x, y, width: w, height: hh, rx: r, fill }).forEach(([k, v]) => rect.setAttribute(k, String(v)));
    svg.append(rect);
  }
  return svg;
}

/**
 * Crossfades a box to new content: both stacked in one grid cell, blur 2px to 0 over 180ms
 * ease-out (motion-spec 2.1 label swap, 3.8 "Removed"). The first fill doesn't animate.
 */
export function swap(box: HTMLElement, next: Node): void {
  const old = [...box.children] as HTMLElement[];
  const item = h('div', { class: 'swap-item' }, next);
  if (old.length) item.classList.add('out');
  box.append(item);
  if (!old.length) return;
  void item.offsetWidth; // commit the start state so the transition runs
  item.classList.remove('out');
  for (const o of old) {
    o.classList.add('out');
    o.setAttribute('aria-hidden', 'true');
    o.inert = true;
    setTimeout(() => o.remove(), 200);
  }
}

/**
 * Contextual icon swap (motion-spec 1): the new icon goes from scale 0.9, opacity 0 and blur
 * 4px to rest while the old one does the reverse. Both stacked, so nothing shifts.
 */
export function swapIcon(box: HTMLElement, next: Element | null): void {
  for (const o of [...box.children] as HTMLElement[]) {
    o.classList.add('gone');
    setTimeout(() => o.remove(), 320);
  }
  if (!next) return;
  const wrap = h('span', { class: 'icon-item gone' }, next);
  box.append(wrap);
  void wrap.offsetWidth;
  wrap.classList.remove('gone');
}

export const send = <T = unknown>(msg: import('./types.ts').Msg): Promise<T> => chrome.runtime.sendMessage(msg);
