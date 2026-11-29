// Type icons, matching the phone's quick-save sheet (app/src/ShareSheet.tsx TYPE_ICON).
import {
  AudioLines, Clapperboard, Code, Globe, Image, Link, MessageSquareText, Newspaper, Palette, Quote, Smartphone, StickyNote,
} from 'lucide';
import type { IconNode } from './dom.ts';
import type { ItemType, SaveHint } from './types.ts';

export const TYPE_ICON: Record<ItemType, IconNode> = {
  image: Image, video: Clapperboard, audio: AudioLines, article: Newspaper, link: Link, design: Smartphone,
  post: MessageSquareText, quote: Quote, note: StickyNote, code: Code, colour: Palette,
};

/** Before the library has typed the save. */
export const HINT_ICON: Record<SaveHint, IconNode> = { image: Image, selection: Quote, link: Link, page: Globe };

/** "#Motion Design!" -> "motion-design", the phone's tag rule (app/src/capture/text.ts). */
export function slug(s: string): string {
  return s.toLowerCase().replace(/^#+/, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+/, '').slice(0, 24).replace(/-+$/, '');
}
