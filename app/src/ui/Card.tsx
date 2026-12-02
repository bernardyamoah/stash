// Every card variant from stash.pen (System > Cards). A card is its content block
// plus a plain caption: no box around the whole card (The No-Box Rule).
import { Image } from 'expo-image';
import { Link2, LoaderCircle, Play, RotateCcw } from 'lucide-react-native';
import { memo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { Item } from '../db';
import { clock } from '../item/clock';
import { type Source, describeSource, logoColor, timeAgo } from '../sources';
import { ease, radius, type as ty, useColors, type Colors } from '../theme';
import { Press } from './Press';

type PressHandlers = { onPress?: () => void; onLongPress?: () => void };

const CAPTION = { paddingTop: 8, paddingHorizontal: 2, paddingBottom: 4 };
const fade = { duration: 150, effect: 'cross-dissolve' as const };

// Natural aspect ratio, clamped so a long scroll screenshot can't fill the screen.
const ratio = (item: Item, fallback: number, min = 0.4, max = 2.4) =>
  item.w && item.h ? Math.min(max, Math.max(min, item.h / item.w)) : fallback;

// Without a poster, a landscape block is enough to carry the play glyph.
const videoRatio = (item: Item) => ratio(item, item.media ? 16 / 9 : 9 / 16);

type CardProps = { item: Item; width: number; onRetry: (item: Item) => void; onPress?: (item: Item) => void; onLongPress?: (item: Item) => void };

// Every write re-reads the library into fresh objects, so compare the row's fields, not the object.
const same = (a: CardProps, b: CardProps) =>
  a.width === b.width && a.onRetry === b.onRetry && a.onPress === b.onPress && a.onLongPress === b.onLongPress &&
  (Object.keys(a.item) as (keyof Item)[]).every((k) => (k === 'tags' ? a.item.tags.join() === b.item.tags.join() : a.item[k] === b.item[k]));

export const Card = memo(function Card(props: CardProps) {
  // The real card crossfades in over 200ms when the preview arrives (motion-spec 2.7).
  // Per item, since the grid recycles a card for another row.
  const first = useRef({ id: props.item.id, processing: props.item.status === 'processing' });
  if (first.current.id !== props.item.id) first.current = { id: props.item.id, processing: props.item.status === 'processing' };
  if (props.item.status === 'processing') return <CardBody {...props} />;
  if (!first.current.processing) return <CardBody {...props} />;
  return (
    <Animated.View entering={FadeIn.duration(200).easing(ease.out).reduceMotion(ReduceMotion.Never)}>
      <CardBody {...props} />
    </Animated.View>
  );
}, same);

function CardBody({ item, width, onRetry, onPress, onLongPress }: CardProps) {
  const c = useColors();
  const press = { onPress: onPress && (() => onPress(item)), onLongPress: onLongPress && (() => onLongPress(item)) };
  if (item.status === 'processing') return <Processing item={item} c={c} />;
  if (item.status === 'failed') return <Failed item={item} c={c} onRetry={onRetry} />;

  const meta = <Meta item={item} c={c} />;
  const inner = <Meta item={item} c={c} bare />; // inside a Caption, which pads already
  // A picture card whose preview never arrived reads as a Link card, not an empty frame.
  // Video keeps its play glyph either way, so it still reads as playable.
  const variant = !item.media && ['image', 'design'].includes(item.type) ? 'link' : item.type;
  switch (variant) {
    case 'image':
      return <Block press={press} caption={meta}><Media uri={item.media} thumb={item.thumb} c={c} style={{ aspectRatio: 1 / ratio(item, 1) }} /></Block>;

    case 'video':
      return (
        <Block press={press} caption={<Caption title={item.title ?? item.seen ?? null} meta={inner} c={c} />}>
          <View>
            <Media uri={item.media} thumb={item.thumb} c={c} style={{ aspectRatio: 1 / videoRatio(item) }} />
            <View style={styles.play}><Play size={12} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.75} /></View>
            {item.duration ? <View style={styles.duration}><Text style={styles.durationLabel}>{clock(item.duration)}</Text></View> : null}
          </View>
        </Block>
      );

    case 'audio':
      // No pen design yet: derived from the Post and Quote blocks (sunken, 10px inner media).
      return (
        <Block press={press} caption={meta}>
          <View style={[styles.block, { backgroundColor: c.sunken, padding: 12, gap: 10 }]}>
            {item.media ? <Media uri={item.media} thumb={item.thumb} c={c} r={10} style={{ aspectRatio: 1 }} /> : null}
            <View style={styles.author}>
              <View style={[styles.avatar, { width: 32, height: 32, borderRadius: 16, backgroundColor: c.ink }]}>
                <Play size={13} color={c.onInk} fill={c.onInk} strokeWidth={1.75} />
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={[ty.cardTitle, { color: c.textPrimary }]}>{item.title ?? 'Audio'}</Text>
                {item.author ? <Text numberOfLines={1} style={[ty.label, { color: c.textSecondary }]}>{item.author}</Text> : null}
              </View>
              {item.duration ? <Text style={[ty.label, { color: c.textSecondary, fontVariant: ['tabular-nums'] }]}>{clock(item.duration)}</Text> : null}
            </View>
          </View>
        </Block>
      );

    case 'design':
      return (
        <Block press={press} caption={<Caption title={item.title ?? item.seen ?? null} meta={inner} c={c} />}>
          <View style={[styles.block, { backgroundColor: c.sunken, paddingVertical: 16, alignItems: 'center' }]}>
            <Media uri={item.media} thumb={item.thumb} c={c} r={16} style={{ width: width * 0.79, aspectRatio: 1 / ratio(item, 2.17, 1, 2.4) }} />
          </View>
        </Block>
      );

    case 'article':
      return (
        <Block press={press} caption={<Caption title={item.title ?? item.text} meta={<Meta item={item} c={c} bare time={item.readMin ? `${item.readMin} min read` : undefined} />} c={c} article />}>
          {/* The cover's own shape, from 16:9 to X Articles' 5:2: their covers carry the title, which a crop cuts. */}
          {item.media ? <Media uri={item.media} thumb={item.thumb} c={c} style={{ aspectRatio: 1 / ratio(item, 9 / 16, 0.4, 9 / 16) }} /> : null}
        </Block>
      );

    case 'link':
      return (
        <Block press={press} caption={<Caption title={item.title ?? item.url} meta={inner} c={c} />}>
          {item.media
            ? <Media uri={item.media} thumb={item.thumb} c={c} style={{ aspectRatio: 1 / ratio(item, 0.52, 0.3, 1.2) }} />
            : <View style={[styles.block, { height: 96, backgroundColor: c.sunken, alignItems: 'center', justifyContent: 'center' }]}><Favicon uri={item.icon} size={36} c={c} /></View>}
        </Block>
      );

    case 'post':
      return (
        <Block press={press} caption={meta}>
          <View style={[styles.block, { backgroundColor: c.sunken, paddingTop: 12, paddingHorizontal: 12, paddingBottom: 10, gap: 10 }]}>
            <View style={styles.author}>
              <Avatar item={item} size={26} c={c} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontFamily: ty.cardTitle.fontFamily, fontSize: 13, lineHeight: 17, color: c.textPrimary }}>{item.author}</Text>
                {item.handle ? <Text numberOfLines={1} style={[ty.label, { color: c.textSecondary }]}>{item.handle}</Text> : null}
              </View>
            </View>
            {item.text ? <Text numberOfLines={6} style={{ fontFamily: ty.body.fontFamily, fontSize: 14, lineHeight: 20, color: c.textPrimary }}>{item.text}</Text> : null}
            {item.media ? <Media uri={item.media} thumb={item.thumb} c={c} r={10} style={{ aspectRatio: 1 / ratio(item, 0.72, 0.4, 1.4) }} /> : null}
          </View>
        </Block>
      );

    case 'code':
      return (
        <Block press={press} caption={meta}>
          <View style={[styles.block, { backgroundColor: c.sunken, paddingTop: 12, paddingHorizontal: 12, paddingBottom: 14, gap: 8 }]}>
            <Text style={[ty.chip, { color: c.textSecondary }]}>{codeLanguage(item.text ?? '')}</Text>
            <Text numberOfLines={10} style={[ty.code, { color: c.textPrimary }]}>{item.text}</Text>
          </View>
        </Block>
      );

    case 'note':
      // stash.pen draws the Note card's meta line above its block.
      return (
        <View>
          {meta}
          <Press {...press} style={[styles.block, { backgroundColor: c.accentSoft, padding: 14 }]}>
            <Clamped text={item.text ?? ''} c={c} bg={c.accentSoft} />
          </Press>
        </View>
      );

    default: // quote, colour (the palette card comes later)
      return (
        <Block press={press} caption={meta}>
          <View style={[styles.block, { backgroundColor: c.sunken, padding: 14 }]}>
            <Clamped text={quoted(item.text ?? '')} c={c} bg={c.sunken} italic />
          </View>
        </Block>
      );
  }
}

/** Content block (the only part that scales on press) + caption under it. */
function Block({ children, caption, press }: { children: ReactNode; caption: ReactNode; press?: PressHandlers }) {
  return (
    <View>
      <Press {...press}>{children}</Press>
      {caption}
    </View>
  );
}

// With a ThumbHash the blurred preview paints at once and the picture fades in over it (300ms, opacity only).
const blurUp = { duration: 300, effect: 'cross-dissolve' as const };

export function Media({ uri, thumb, c, style, r = radius.card }: { uri: string | null; thumb?: string | null; c: Colors; style?: StyleProp<ViewStyle>; r?: number }) {
  return (
    <View style={[{ borderRadius: r, overflow: 'hidden', backgroundColor: c.sunken }, style]}>
      {uri ? (
        <Image
          source={{ uri }} recyclingKey={uri} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top"
          placeholder={thumb ? { thumbhash: thumb } : undefined} placeholderContentFit="cover" transition={thumb ? blurUp : fade}
        />
      ) : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, borderWidth: 1, borderColor: c.mediaOutline }]} />
    </View>
  );
}

/** The author's picture, else their initial. Only X posts keep it in icon; other sites' icon is a favicon. */
export function Avatar({ item, size, c }: { item: Item; size: number; c: Colors }) {
  const [broken, setBroken] = useState<string | null>(null); // as in Favicon: a changed avatar 404s
  const uri = /^(x|twitter)\.com$/.test(item.source ?? '') ? item.icon : null;
  const shape = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={[styles.avatar, shape, { backgroundColor: c.border, overflow: 'hidden' }]}>
      {uri && broken !== uri ? (
        <>
          <Image source={{ uri }} recyclingKey={uri} style={StyleSheet.absoluteFill} transition={fade} onError={() => setBroken(uri)} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, shape, { borderWidth: 1, borderColor: c.mediaOutline }]} />
        </>
      ) : (
        <Text style={[size > 30 ? ty.cardTitle : ty.labelStrong, { color: c.textSecondary }]}>{Array.from(item.author?.trim() || '?')[0].toUpperCase()}</Text>
      )}
    </View>
  );
}

function Favicon({ uri, size, c }: { uri: string | null; size: number; c: Colors }) {
  const [broken, setBroken] = useState<string | null>(null); // the uri that failed, so a recycled card tries its own
  if (!uri || broken === uri) return <Link2 size={size * 0.6} color={c.textSecondary} strokeWidth={1.75} />;
  return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size * 0.2 }} onError={() => setBroken(uri)} />;
}

function Caption({ title, meta, c, article }: { title: string | null; meta: ReactNode; c: Colors; article?: boolean }) {
  return (
    <View style={{ ...CAPTION, gap: 4 }}>
      {title ? (
        <Text numberOfLines={article ? 3 : 2} style={article ? { fontFamily: ty.title.fontFamily, fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: c.textPrimary } : [ty.cardTitle, { color: c.textPrimary }]}>
          {title}
        </Text>
      ) : null}
      {meta}
    </View>
  );
}

/** New, and the library has yet to sort or scan it (sync/index.ts looks again every few seconds until it has). */
export const isSorting = (item: Item) => (item.sorted === 0 || item.scan === 'pending') && Date.now() - item.created < 10 * 60_000;

function Meta({ item, c, time, bare }: { item: Item; c: Colors; time?: string; bare?: boolean }) {
  const s = describeSource(item.source, item.type);
  // On a shared board the line names who added it; a save that arrived since the board was opened gets the dot.
  const by = item as Item & { byName?: string; fresh?: boolean };
  if (by.byName) {
    return (
      <View style={[styles.meta, bare ? null : CAPTION]}>
        {by.fresh ? <View style={[styles.dot, { backgroundColor: c.accent }]} /> : null}
        <Text numberOfLines={1} style={[ty.labelStrong, { color: c.textPrimary, flexShrink: 1 }]}>{by.byName}</Text>
        <Text style={[ty.label, { color: c.textTertiary }]}>·</Text>
        <Text style={[ty.label, { color: c.textSecondary, flexShrink: 0 }]}>{time ?? timeAgo(item.created)}</Text>
      </View>
    );
  }
  return (
    <View style={[styles.meta, bare ? null : CAPTION]}>
      <SourceMark s={s} icon={item.icon} c={c} />
      <Text numberOfLines={1} style={[ty.labelStrong, { color: c.textSecondary, flexShrink: 1 }]}>{s.label}</Text>
      <Text style={[ty.label, { color: c.textTertiary }]}>·</Text>
      <Text style={[ty.label, { color: c.textSecondary, flexShrink: 0 }]}>{time ?? timeAgo(item.created)}</Text>
      {isSorting(item) ? (
        <>
          <Text style={[ty.label, { color: c.textTertiary }]}>·</Text>
          <Text numberOfLines={1} style={[ty.label, { color: c.accent, flexShrink: 0 }]}>Sorting…</Text>
        </>
      ) : null}
    </View>
  );
}

/** The app's logo at 12px, else the site's favicon, else the 6px dot. */
export function SourceMark({ s, icon, c, size = 12 }: { s: Source; icon?: string | null; c: Colors; size?: number }) {
  const [broken, setBroken] = useState<string | null>(null); // the icon that failed, as in Favicon
  if (s.logo) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
        <Path d={s.logo.path} fill={logoColor(s.logo.hex, c)} />
      </Svg>
    );
  }
  if (icon && broken !== icon) {
    return <Image source={{ uri: icon }} style={{ width: size, height: size, borderRadius: 3, flexShrink: 0 }} onError={() => setBroken(icon)} />;
  }
  return <View style={[styles.dot, { backgroundColor: s.dot(c) }]} />;
}

/** Up to 8 lines, then an eased fade (brief: worst-case text limits). */
function Clamped({ text, c, bg, italic }: { text: string; c: Colors; bg: string; italic?: boolean }) {
  const [over, setOver] = useState(false);
  return (
    <View style={{ maxHeight: 8 * 22, overflow: 'hidden' }}>
      <Text
        onTextLayout={(e) => setOver(e.nativeEvent.lines.length > 8)}
        style={[ty.body, { color: c.textPrimary }, italic && { fontFamily: 'SchibstedGrotesk-400Italic' }]}
      >
        {text}
      </Text>
      {over ? (
        <Svg pointerEvents="none" style={styles.fade} width="100%" height={44}>
          <Defs>
            <LinearGradient id="f" x1="0" y1="0" x2="0" y2="1">
              {[0, 0.2, 0.4, 0.6, 0.8, 1].map((o) => <Stop key={o} offset={o} stopColor={bg} stopOpacity={o * o * (3 - 2 * o)} />)}
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#f)" />
        </Svg>
      ) : null}
    </View>
  );
}

function Processing({ item, c }: { item: Item; c: Colors }) {
  const reduced = useReducedMotion(); // reduced motion: the shimmer becomes a static block
  return (
    <View>
      <View style={[styles.block, { height: 120, backgroundColor: c.sunken, overflow: 'hidden' }]}>
        {reduced ? null : <Animated.View style={[StyleSheet.absoluteFill, shimmer]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="s" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0.25" stopColor={c.sunken} />
                <Stop offset="0.5" stopColor={c.border} />
                <Stop offset="0.75" stopColor={c.sunken} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#s)" />
          </Svg>
        </Animated.View>}
      </View>
      <View style={{ ...CAPTION, gap: 4 }}>
        <View style={[styles.skel, { backgroundColor: c.sunken }]} />
        <View style={[styles.skel, { width: '52%', backgroundColor: c.sunken }]} />
        <Text numberOfLines={2} style={[ty.label, { color: c.textSecondary }]}>{item.url?.replace(/^https?:\/\/(www\.)?/, '')}</Text>
        <View style={styles.status}>
          <Spinner color={c.textSecondary} />
          <Text style={[ty.label, { color: c.textSecondary }]}>Fetching preview…</Text>
        </View>
      </View>
    </View>
  );
}

export function Spinner({ color, size = 14 }: { color: string; size?: number }) {
  return (
    <Animated.View style={spin}>
      <LoaderCircle size={size} color={color} strokeWidth={1.75} />
    </Animated.View>
  );
}

function Failed({ item, c, onRetry }: { item: Item; c: Colors; onRetry: (item: Item) => void }) {
  return (
    <View style={[styles.block, { backgroundColor: c.sunken, padding: 12, gap: 12 }]}>
      <View style={styles.author}>
        <View style={[styles.favicon, { backgroundColor: c.sunken }]}><Favicon uri={item.icon} size={15} c={c} /></View>
        <Text numberOfLines={2} style={[ty.label, { color: c.textSecondary, flex: 1 }]}>{item.url?.replace(/^https?:\/\/(www\.)?/, '')}</Text>
      </View>
      <Text style={{ fontFamily: ty.cardTitle.fontFamily, fontSize: 13, lineHeight: 18, color: c.textPrimary }}>Couldn't load preview</Text>
      {/* A 40dp button with a 48dp hit area (MOBILE-PASS G5). */}
      <Press onPress={() => onRetry(item)} hitSlop={{ top: 4, bottom: 4 }} accessibilityRole="button" outerStyle={{ alignSelf: 'flex-start' }} style={[styles.status, styles.retry, { backgroundColor: c.surface }]}>
        <RotateCcw size={14} color={c.accentInk} strokeWidth={1.75} />
        <Text style={{ fontFamily: ty.cardTitle.fontFamily, fontSize: 13, lineHeight: 16, color: c.accentInk }}>Retry</Text>
      </Press>
    </View>
  );
}

const quoted = (s: string) => (/^["“]/.test(s.trim()) ? s.trim() : `“${s.trim()}”`);

export function codeLanguage(s: string) {
  if (/<\/?[a-z][\w-]*[\s>]/i.test(s)) return 'HTML';
  if (/^\s*[.#@:a-z][^{]*\{[^}]*:[^}]*;/im.test(s) && !/\b(const|let|function|=>)\b/.test(s)) return 'CSS';
  if (/\b(def|import \w+$|self\b|elif)\b/m.test(s)) return 'Python';
  if (/:\s*(string|number|boolean)\b|interface \w+|type \w+ =/.test(s)) return 'TypeScript';
  if (/\b(const|let|function|=>|import|export)\b/.test(s)) return 'JavaScript';
  if (/\b(select|from|where)\b/i.test(s)) return 'SQL';
  return 'Code';
}

const styles = StyleSheet.create({
  block: { borderRadius: radius.card },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, marginHorizontal: 3, flexShrink: 0 },
  play: {
    position: 'absolute', left: 8, bottom: 8, width: 28, height: 28, borderRadius: 14,
    backgroundColor: '#0D0D12A6', alignItems: 'center', justifyContent: 'center',
  },
  // stash.pen Card / Video "Duration": 11px chip on media-overlay, bottom right.
  duration: { position: 'absolute', right: 8, bottom: 8, paddingVertical: 3, paddingHorizontal: 6, borderRadius: 6, backgroundColor: '#0D0D12A6' },
  durationLabel: { ...ty.chip, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  author: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  favicon: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  retry: { height: 40, paddingHorizontal: 12, borderRadius: radius.button },
  skel: { height: 10, borderRadius: 4 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});

// Highlight sweeps left to right, 1200ms linear, looping (motion-spec 2.7).
const shimmer = {
  width: '200%',
  animationName: { from: { transform: [{ translateX: '-75%' }] }, to: { transform: [{ translateX: '25%' }] } },
  animationDuration: 1200,
  animationIterationCount: 'infinite',
  animationTimingFunction: 'linear',
} as const;

// Constant 800ms per turn, linear (motion-spec 2.1).
const spin = {
  animationName: { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } },
  animationDuration: 800,
  animationIterationCount: 'infinite',
  animationTimingFunction: 'linear',
} as const;
