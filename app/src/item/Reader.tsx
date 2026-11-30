// A10 Article reader: the page's own text in one calm column (18px default, 65ch at most),
// with a text size panel. If the page gives up almost no text, it offers "Open original".
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { ArrowLeft, ArrowUpRight, EllipsisVertical, Link, Share2 } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getItem } from '../db';
import { describeSource } from '../sources';
import { font, radius, type as ty, useColors } from '../theme';
import { SourceMark, Spinner } from '../ui/Card';
import { IconButton } from '../ui/m3/IconButton';
import { Press } from '../ui/Press';
import { snack } from '../ui/Snackbar';
import { MenuList, Popover } from './Popover';
import { PrimaryButton } from './parts';
import { type Block, type Run, enough, readable } from './readable';

const SIZES = [15, 16, 18, 20, 22];
const KEY = 'reader.size';
const UA = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

export function Reader() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useMemo(() => getItem(id), [id]);
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [blocks, setBlocks] = useState<Block[] | null>(null); // null while loading
  const [size, setSize] = useState(() => Number(Storage.getItemSync(KEY)) || 18);
  const [panel, setPanel] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    if (!item?.url) return setBlocks([]);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    fetch(item.url, { signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: 'text/html' } })
      .then((res) => (res.ok ? res.text() : ''))
      .then((html) => setBlocks(readable(html.slice(0, 3_000_000), item.url ?? undefined)))
      .catch(() => setBlocks([]))
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [item?.url]);

  if (!item) return <View style={{ flex: 1, backgroundColor: c.surface }} />;
  const s = describeSource(item.source, item.type);
  const pick = (n: number) => { setSize(n); Storage.setItemSync(KEY, String(n)); };
  const step = (d: number) => pick(SIZES[Math.min(SIZES.length - 1, Math.max(0, SIZES.indexOf(size) + d))] ?? 18);
  const url = item.url ?? '';
  const open = () => { if (url) Linking.openURL(url); };
  const copy = async () => {
    await Clipboard.setStringAsync(url);
    if (Platform.OS === 'android' && Platform.Version < 33) snack({ text: 'Link copied' }); // 13+ shows its own
  };

  const lh = Math.round(size * 1.667);
  const body = { fontFamily: font.w400, fontSize: size, lineHeight: lh, letterSpacing: (-0.4 * size) / 18, color: c.textPrimary };
  const head = (n: number) => ({ fontFamily: font.w550, fontSize: n, lineHeight: Math.round(n * 1.3), letterSpacing: -0.02 * n, color: c.textPrimary });
  const meta = [item.readMin ? `${item.readMin} min read` : null, item.author].filter(Boolean).join(' · ');

  return (
    <View style={[styles.screen, { backgroundColor: c.surface, paddingTop: insets.top }]}>
      <View style={styles.nav}>
        <IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />
        <View style={styles.site}>
          <SourceMark s={s} icon={item.icon} c={c} />
          <Text numberOfLines={1} style={{ fontFamily: font.w450, fontSize: 13, lineHeight: 16, color: c.textSecondary, flexShrink: 1 }}>{s.label}</Text>
        </View>
        <View style={styles.tools}>
          <IconButton label="Text size" onPress={() => setPanel(true)}>
            <Text style={{ fontFamily: font.w450, fontSize: 17, lineHeight: 22, color: c.textPrimary }}>Aa</Text>
          </IconButton>
          {url ? <IconButton icon={EllipsisVertical} label="More" onPress={() => setMenu(true)} /> : null}
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={[styles.column, { maxWidth: size * 33 + 40 }]}>
          {meta ? <Text style={{ fontFamily: font.w400, fontSize: 13, lineHeight: 16, color: c.textSecondary }}>{meta}</Text> : null}
          {item.title ? <Text selectable style={[ty.display, { color: c.textPrimary }]}>{item.title}</Text> : null}
          {item.media ? (
            <View style={[styles.cover, { backgroundColor: c.sunken }]}>
              <Image source={{ uri: item.media }} style={StyleSheet.absoluteFill} contentFit="cover" />
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.outline, { borderColor: c.mediaOutline }]} />
            </View>
          ) : null}

          {blocks === null ? (
            <View style={styles.loading}><Spinner color={c.textSecondary} size={20} /></View>
          ) : enough(blocks) ? (
            blocks.map((b, i) => {
              const text = (runs: Run[], style: object) => (
                <Text key={i} selectable style={style}>
                  {runs.map((r, k) => (
                    <Text
                      key={k}
                      onPress={r.href ? () => Linking.openURL(r.href!) : undefined}
                      style={[
                        r.b ? { fontFamily: font.w600 } : r.i ? { fontFamily: font.w400i } : null,
                        r.code ? { fontFamily: font.mono, fontSize: Math.round(size * 0.85) } : null,
                        r.href ? { color: c.accentInk, textDecorationLine: 'underline' } : null,
                      ]}
                    >{r.text}</Text>
                  ))}
                </Text>
              );
              switch (b.kind) {
                case 'h2': return text(b.runs, [head(size + 4), styles.headGap]);
                case 'h3': return text(b.runs, [head(size + 1), styles.headGap]);
                case 'li':
                  return (
                    <View key={i} style={styles.li}>
                      <Text style={[body, styles.mark, { color: c.textSecondary }]}>{b.n ? `${b.n}.` : '•'}</Text>
                      {text(b.runs, [body, { flex: 1 }])}
                    </View>
                  );
                case 'quote':
                  return <View key={i} style={[styles.quote, { borderColor: c.textTertiary }]}>{text(b.runs, [body, { color: c.textSecondary }])}</View>;
                case 'img': return <Figure key={i} src={b.src} caption={b.caption} />;
                case 'pre':
                  return (
                    <ScrollView key={i} horizontal showsHorizontalScrollIndicator={false} style={[styles.pre, { backgroundColor: c.sunken }]} contentContainerStyle={styles.preInner}>
                      <Text selectable style={{ fontFamily: font.mono, fontSize: 14, lineHeight: 21, color: c.textPrimary }}>{b.text}</Text>
                    </ScrollView>
                  );
                case 'hr': return <View key={i} style={styles.hr}><View style={[styles.rule, { backgroundColor: c.border }]} /></View>;
                default: return text(b.runs, body);
              }
            })
          ) : (
            <View style={{ gap: 16 }}>
              {item.text ? <Text selectable style={body}>{item.text}</Text> : null}
              <PrimaryButton label="Open original" onPress={open} icon={<ArrowUpRight size={16} color={c.onInk} strokeWidth={1.75} />} />
            </View>
          )}
        </View>
      </ScrollView>

      {/* Text size panel (pen "Text size popover"). No Serif option: Literata isn't bundled. */}
      <Popover visible={panel} onClose={() => setPanel(false)} top={insets.top + 56} width={220} padding={16} radius={16} bordered>
        <View style={styles.slider}>
          <Press onPress={() => step(-1)} accessibilityLabel="Smaller text" hitSlop={12}>
            <Text style={{ fontFamily: font.w450, fontSize: 13, lineHeight: 16, color: c.textSecondary }}>A</Text>
          </Press>
          <View
            style={styles.track}
            accessibilityRole="adjustable"
            accessibilityValue={{ text: `${size} point` }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
          >
            {SIZES.map((n) => (
              <Press key={n} onPress={() => pick(n)} accessibilityLabel={`${n} point`} outerStyle={{ flex: 1 }} style={styles.stepCell}>
                <View style={n === size ? [styles.knob, { backgroundColor: c.ink }] : [styles.dot, { backgroundColor: c.border }]} />
              </Press>
            ))}
          </View>
          <Press onPress={() => step(1)} accessibilityLabel="Larger text" hitSlop={12}>
            <Text style={{ fontFamily: font.w450, fontSize: 20, lineHeight: 25, letterSpacing: -0.4, color: c.textPrimary }}>A</Text>
          </Press>
        </View>
      </Popover>
      <Popover visible={menu} onClose={() => setMenu(false)} top={insets.top + 8} right={8} width={216}>
        <MenuList
          onClose={() => setMenu(false)}
          items={[
            { label: 'Open original', icon: ArrowUpRight, onPress: open },
            { label: 'Copy link', icon: Link, onPress: copy },
            { label: 'Share', icon: Share2, onPress: () => { Share.share({ message: url }); } },
          ]}
        />
      </Popover>
    </View>
  );
}

/** An article image at its own shape (16:9 until it loads), outlined like the cover, with its caption. */
function Figure({ src, caption }: { src: string; caption?: string }) {
  const c = useColors();
  const [ratio, setRatio] = useState(16 / 9);
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <View style={{ gap: 8 }}>
      <View style={[styles.figure, { aspectRatio: ratio, backgroundColor: c.sunken }]}>
        <Image
          source={{ uri: src }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          onLoad={(e) => e.source.width && e.source.height && setRatio(Math.min(3, Math.max(0.6, e.source.width / e.source.height)))}
          onError={() => setGone(true)}
        />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.outline, { borderColor: c.mediaOutline }]} />
      </View>
      {caption ? <Text selectable style={{ fontFamily: font.w400, fontSize: 13, lineHeight: 18, color: c.textSecondary }}>{caption}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // The pass's small top bar row: 64dp, 48dp icon buttons (MOBILE-PASS G4, G5).
  nav: { height: 64, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  site: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  tools: { flexDirection: 'row' },
  column: { width: '100%', alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12, gap: 16 },
  cover: { aspectRatio: 16 / 9, borderRadius: radius.input, overflow: 'hidden' },
  outline: { borderRadius: radius.input, borderWidth: 1 },
  loading: { paddingTop: 24, alignItems: 'center' },
  headGap: { marginTop: 8 },
  li: { flexDirection: 'row', gap: 10 },
  mark: { minWidth: 22, fontVariant: ['tabular-nums'] },
  quote: { paddingLeft: 16, borderLeftWidth: 2 },
  figure: { borderRadius: radius.input, overflow: 'hidden' },
  pre: { borderRadius: 10, flexGrow: 0 },
  preInner: { paddingVertical: 12, paddingHorizontal: 14 },
  hr: { paddingVertical: 8, alignItems: 'center' },
  rule: { width: 48, height: StyleSheet.hairlineWidth * 2 },
  slider: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 24, flexDirection: 'row', alignItems: 'center' },
  stepCell: { height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  knob: { width: 20, height: 20, borderRadius: 10 },
});
