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
import { Press } from '../ui/Press';
import { snack } from '../ui/Snackbar';
import { MenuList, Popover } from './Popover';
import { PrimaryButton } from './parts';
import { type Block, enough, readable } from './readable';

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
      .then((html) => setBlocks(readable(html.slice(0, 3_000_000))))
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
  const icon = (I: typeof Link, color = c.textPrimary) => <I size={20} color={color} strokeWidth={1.75} />;

  return (
    <View style={[styles.screen, { backgroundColor: c.surface, paddingTop: insets.top }]}>
      <View style={styles.nav}>
        <Press onPress={() => router.back()} accessibilityLabel="Back" hitSlop={4} style={styles.round}>{icon(ArrowLeft)}</Press>
        <View style={styles.site}>
          <SourceMark s={s} icon={item.icon} c={c} />
          <Text numberOfLines={1} style={{ fontFamily: font.w450, fontSize: 13, lineHeight: 16, color: c.textSecondary, flexShrink: 1 }}>{s.label}</Text>
        </View>
        <View style={styles.tools}>
          <Press onPress={() => setPanel(true)} accessibilityLabel="Text size" hitSlop={4} style={[styles.round, { backgroundColor: c.sunken }]}>
            <Text style={{ fontFamily: font.w450, fontSize: 15, lineHeight: 19, color: c.textPrimary }}>Aa</Text>
          </Press>
          {url ? <Press onPress={() => setMenu(true)} accessibilityLabel="More" hitSlop={4} style={styles.round}>{icon(EllipsisVertical)}</Press> : null}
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
            blocks.map((b, i) =>
              b.kind === 'h2' ? <Text key={i} selectable style={[head(size + 4), styles.headGap]}>{b.text}</Text>
              : b.kind === 'h3' ? <Text key={i} selectable style={[head(size + 1), styles.headGap]}>{b.text}</Text>
              : b.kind === 'li' ? (
                <View key={i} style={styles.li}>
                  <Text style={[body, { color: c.textSecondary }]}>•</Text>
                  <Text selectable style={[body, { flex: 1 }]}>{b.text}</Text>
                </View>
              )
              : b.kind === 'quote' ? <Text key={i} selectable style={[body, styles.quote, { fontFamily: font.w400i, color: c.textSecondary }]}>{b.text}</Text>
              : <Text key={i} selectable style={body}>{b.text}</Text>,
            )
          ) : (
            <View style={{ gap: 16 }}>
              {item.text ? <Text selectable style={body}>{item.text}</Text> : null}
              <PrimaryButton label="Open original" onPress={open} icon={<ArrowUpRight size={16} color={c.onInk} strokeWidth={1.75} />} />
            </View>
          )}
        </View>
      </ScrollView>

      {/* Text size panel (pen "Text size popover"). No Serif option: Literata isn't bundled. */}
      <Popover visible={panel} onClose={() => setPanel(false)} top={insets.top + 52} width={220} padding={16} radius={16} bordered>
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
      <Popover visible={menu} onClose={() => setMenu(false)} top={insets.top + 52} right={8} width={216}>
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

const styles = StyleSheet.create({
  screen: { flex: 1 },
  nav: { height: 52, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  site: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  tools: { flexDirection: 'row', gap: 2 },
  column: { width: '100%', alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12, gap: 16 },
  cover: { aspectRatio: 16 / 9, borderRadius: radius.input, overflow: 'hidden' },
  outline: { borderRadius: radius.input, borderWidth: 1 },
  loading: { paddingTop: 24, alignItems: 'center' },
  headGap: { marginTop: 8 },
  li: { flexDirection: 'row', gap: 10 },
  quote: { paddingLeft: 16 },
  slider: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 24, flexDirection: 'row', alignItems: 'center' },
  stepCell: { height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  knob: { width: 20, height: 20, borderRadius: 10 },
});
