// Every card variant from stash.pen (System > Cards). A card is its content block
// plus a plain caption: no box around the whole card (The No-Box Rule).
import { Image } from 'expo-image';
import { Link2, LoaderCircle, Play, RotateCcw } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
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

/** Height guess for masonry column balancing; the real layout uses natural heights. */
export function estimateHeight(item: Item, w: number): number {
  const lines = (s: string | null, max: number, perLine: number) => Math.min(max, Math.ceil((s?.length ?? 0) / perLine) || 1);
  const cpl = Math.max(12, Math.floor(w / 7.6));
  const caption = (t: string | null, max = 2, lh = 19) => 27 + (t ? lines(t, max, cpl) * lh + 4 : 0);
  switch (item.status === 'ready' ? item.type : item.status) {
    case 'processing': return 195;
    case 'failed': return 114;
    case 'image': return w * ratio(item, 1);
    case 'video': return w * videoRatio(item) + caption(item.title);
    case 'audio': return 24 + (item.media ? w - 24 + 10 : 0) + Math.max(32, lines(item.title, 2, cpl) * 19 + (item.author ? 16 : 0)) + 27;
    case 'design': return 32 + w * 0.79 * ratio(item, 2.17, 1, 2.4) + caption(item.title);
    case 'article': return (item.media ? w * 9 / 16 : 0) + caption(item.title, 3, 21);
    case 'link': return (item.media ? w * ratio(item, 0.52, 0.3, 1.2) : 96) + caption(item.title);
    case 'post': return 24 + 43 + lines(item.text, 6, cpl) * 20 + (item.media ? 10 + (w - 24) * ratio(item, 0.72, 0.4, 1.4) : 0) + 27;
    case 'code': return 52 + lines(item.text, 10, cpl + 4) * 18 + 27;
    default: return 28 + lines(item.text, 8, cpl - 2) * 22 + 27;
  }
}

type CardProps = { item: Item; width: number; onRetry: (item: Item) => void; onPress?: (item: Item) => void; onLongPress?: (item: Item) => void };

export function Card(props: CardProps) {
  // The real card crossfades in over 200ms when the preview arrives (motion-spec 2.7).
  const wasProcessing = useRef(props.item.status === 'processing');
  if (props.item.status === 'processing') return <CardBody {...props} />;
  if (!wasProcessing.current) return <CardBody {...props} />;
  return (
    <Animated.View entering={FadeIn.duration(200).easing(ease.out).reduceMotion(ReduceMotion.Never)}>
      <CardBody {...props} />
    </Animated.View>
  );
}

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
      return <Block press={press} caption={meta}><Media uri={item.media} c={c} style={{ aspectRatio: 1 / ratio(item, 1) }} /></Block>;

    case 'video':
      return (
        <Block press={press} caption={<Caption title={item.title} meta={inner} c={c} />}>
          <View>
            <Media uri={item.media} c={c} style={{ aspectRatio: 1 / videoRatio(item) }} />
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
            {item.media ? <Media uri={item.media} c={c} r={10} style={{ aspectRatio: 1 }} /> : null}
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
        <Block press={press} caption={<Caption title={item.title} meta={inner} c={c} />}>
          <View style={[styles.block, { backgroundColor: c.sunken, paddingVertical: 16, alignItems: 'center' }]}>
            <Media uri={item.media} c={c} r={16} style={{ width: width * 0.79, aspectRatio: 1 / ratio(item, 2.17, 1, 2.4) }} />
          </View>
        </Block>
      );

    case 'article':
      return (
        <Block press={press} caption={<Caption title={item.title} meta={<Meta item={item} c={c} bare time={item.readMin ? `${item.readMin} min read` : undefined} />} c={c} article />}>
          {item.media ? <Media uri={item.media} c={c} style={{ aspectRatio: 16 / 9 }} /> : null}
        </Block>
      );

    case 'link':
      return (
        <Block press={press} caption={<Caption title={item.title ?? item.url} meta={inner} c={c} />}>
          {item.media
            ? <Media uri={item.media} c={c} style={{ aspectRatio: 1 / ratio(item, 0.52, 0.3, 1.2) }} />
            : <View style={[styles.block, { height: 96, backgroundColor: c.sunken, alignItems: 'center', justifyContent: 'center' }]}><Favicon uri={item.icon} size={36} c={c} /></View>}
        </Block>
      );

    case 'post':
      return (
        <Block press={press} caption={meta}>
          <View style={[styles.block, { backgroundColor: c.sunken, paddingTop: 12, paddingHorizontal: 12, paddingBottom: 10, gap: 10 }]}>
            <View style={styles.author}>
              <View style={[styles.avatar, { backgroundColor: c.border }]}>
                <Text style={[ty.labelStrong, { color: c.textSecondary }]}>{Array.from(item.author?.trim() || '?')[0].toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontFamily: ty.cardTitle.fontFamily, fontSize: 13, lineHeight: 17, color: c.textPrimary }}>{item.author}</Text>
                {item.handle ? <Text numberOfLines={1} style={[ty.label, { color: c.textSecondary }]}>{item.handle}</Text> : null}
              </View>
            </View>
            {item.text ? <Text numberOfLines={6} style={{ fontFamily: ty.body.fontFamily, fontSize: 14, lineHeight: 20, color: c.textPrimary }}>{item.text}</Text> : null}
            {item.media ? <Media uri={item.media} c={c} r={10} style={{ aspectRatio: 1 / ratio(item, 0.72, 0.4, 1.4) }} /> : null}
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

function Media({ uri, c, style, r = radius.card }: { uri: string | null; c: Colors; style?: StyleProp<ViewStyle>; r?: number }) {
  return (
    <View style={[{ borderRadius: r, overflow: 'hidden', backgroundColor: c.sunken }, style]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={fade} /> : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, borderWidth: 1, borderColor: c.mediaOutline }]} />
    </View>
  );
}

function Favicon({ uri, size, c }: { uri: string | null; size: number; c: Colors }) {
  const [broken, setBroken] = useState(!uri);
  if (broken) return <Link2 size={size * 0.6} color={c.textSecondary} strokeWidth={1.75} />;
  return <Image source={{ uri: uri! }} style={{ width: size, height: size, borderRadius: size * 0.2 }} onError={() => setBroken(true)} />;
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

function Meta({ item, c, time, bare }: { item: Item; c: Colors; time?: string; bare?: boolean }) {
  const s = describeSource(item.source, item.type);
  return (
    <View style={[styles.meta, bare ? null : CAPTION]}>
      <SourceMark s={s} icon={item.icon} c={c} />
      <Text numberOfLines={1} style={[ty.labelStrong, { color: c.textSecondary, flexShrink: 1 }]}>{s.label}</Text>
      <Text style={[ty.label, { color: c.textTertiary }]}>·</Text>
      <Text style={[ty.label, { color: c.textSecondary, flexShrink: 0 }]}>{time ?? timeAgo(item.created)}</Text>
    </View>
  );
}

/** The app's logo at 12px, else the site's favicon, else the 6px dot. */
export function SourceMark({ s, icon, c, size = 12 }: { s: Source; icon?: string | null; c: Colors; size?: number }) {
  const [broken, setBroken] = useState(false);
  if (s.logo) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
        <Path d={s.logo.path} fill={logoColor(s.logo.hex, c)} />
      </Svg>
    );
  }
  if (icon && !broken) {
    return <Image source={{ uri: icon }} style={{ width: size, height: size, borderRadius: 3, flexShrink: 0 }} onError={() => setBroken(true)} />;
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
      <Press onPress={() => onRetry(item)} hitSlop={16} outerStyle={{ alignSelf: 'flex-start' }} style={styles.status}>
        <RotateCcw size={14} color={c.accentInk} strokeWidth={1.75} />
        <Text style={{ fontFamily: ty.cardTitle.fontFamily, fontSize: 13, lineHeight: 16, color: c.accentInk }}>Retry</Text>
      </Press>
    </View>
  );
}

const quoted = (s: string) => (/^["“]/.test(s.trim()) ? s.trim() : `“${s.trim()}”`);

function codeLanguage(s: string) {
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
