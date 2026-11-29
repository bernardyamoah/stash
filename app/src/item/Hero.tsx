// A06 hero: the item at full size in the sunken band under the floating nav.
// Playable items (a shared video or audio file, or a YouTube, TikTok, Vimeo or Instagram link)
// show the stored poster with a play button; a tap swaps in the player. Nothing autoplays on open.
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Image } from 'expo-image';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Pause, Play } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { WebView } from 'react-native-webview';
import type { Item } from '../db';
import { describeSource } from '../sources';
import { font, radius, type as ty, useColors, type Colors } from '../theme';
import { SourceMark, Spinner } from '../ui/Card';
import { Press } from '../ui/Press';
import { clock } from './clock';
import { type Embed, embedFor, embedHtml, needsResolve } from './embed';
import { Swap } from './parts';

const OVERLAY = '#0D0D12A6'; // stash.pen media-overlay, under the play and duration chips
const BASE = 'https://stash.app'; // the embed page's origin, sent as the referrer YouTube wants
const fade = { duration: 150, effect: 'cross-dissolve' as const };
type Box = { width: number; height: number };

export function Hero({ item, top }: { item: Item; top: number }) {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const boxW = width - 32;
  const maxH = Math.min(433, Math.round(height * 0.5));
  // Natural aspect ratio fitted inside the box; a phone screenshot lands at the pen's 200 x 433.
  const fit = (r: number): Box => { const w = Math.min(boxW, maxH / r); return { width: w, height: w * r }; };
  const natural = (fallback: number) => (item.w && item.h ? Math.min(3, Math.max(0.3, item.h / item.w)) : fallback);
  const band = (children: ReactNode, bg = c.sunken) => <View style={[styles.band, { paddingTop: top, backgroundColor: bg }]}>{children}</View>;

  const embed = embedFor(item.url);
  if (item.file && item.type === 'audio') return band(<AudioPlayer item={item} side={Math.min(boxW, maxH, 280)} c={c} />);
  if (item.file || embed || (item.type === 'video' && item.url)) {
    const r = embed?.ratio ?? (item.file ? natural(16 / 9) : needsResolve(item.url) ? 16 / 9 : natural(9 / 16));
    return band(<Playable item={item} embed={embed} box={fit(r)} c={c} />);
  }

  const text = item.text?.trim() ?? '';
  const long = text.length > 280;
  switch (item.type) {
    case 'quote':
    case 'note':
      return band(
        <Text selectable style={[styles.words, {
          color: c.textPrimary,
          fontFamily: item.type === 'quote' ? font.w400i : font.w400,
          fontSize: long ? 18 : 24, lineHeight: long ? 26 : 32, letterSpacing: long ? -0.3 : -0.8,
        }]}>
          {item.type === 'quote' && !/^["“]/.test(text) ? `“${text}”` : text}
        </Text>,
        item.type === 'note' ? c.accentSoft : c.sunken,
      );
    case 'code':
      return band(<Text selectable style={[ty.code, styles.code, { color: c.textPrimary }]}>{text}</Text>);
    case 'colour':
      return band(
        <View style={{ alignItems: 'center', gap: 12, paddingTop: 12 }}>
          <View style={[styles.swatch, { backgroundColor: text, borderColor: c.mediaOutline }]} />
          <Text selectable style={[ty.code, { color: c.textPrimary }]}>{text}</Text>
        </View>,
      );
    case 'post':
      return band(
        <View style={[styles.post, { width: boxW }]}>
          <View style={styles.author}>
            <View style={[styles.avatar, { backgroundColor: c.border }]}>
              <Text style={[ty.cardTitle, { color: c.textSecondary }]}>{Array.from(item.author?.trim() || '?')[0].toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: font.w450, fontSize: 15, lineHeight: 20, color: c.textPrimary }}>{item.author}</Text>
              {item.handle ? <Text numberOfLines={1} style={{ fontFamily: font.w400, fontSize: 13, lineHeight: 17, color: c.textSecondary }}>{item.handle}</Text> : null}
            </View>
          </View>
          {text ? <Text selectable style={{ fontFamily: font.w400, fontSize: 17, lineHeight: 25, letterSpacing: -0.17, color: c.textPrimary }}>{text}</Text> : null}
          {item.media ? <Media uri={item.media} box={{ width: boxW, height: Math.min(maxH, boxW * natural(0.72)) }} r={10} c={c} /> : null}
        </View>,
      );
    case 'image':
    case 'design':
      if (item.media) return band(<Media uri={item.media} box={fit(natural(item.type === 'design' ? 2.17 : 1))} r={item.type === 'design' ? 20 : radius.card} c={c} />);
      break;
    case 'article':
      if (item.media) return band(<Media uri={item.media} box={fit(9 / 16)} c={c} />);
      break;
    default:
      if (item.media) return band(<Media uri={item.media} box={fit(natural(0.52))} c={c} />);
  }
  // No picture: the site's logo or favicon on a tile, so the band still says where it came from.
  return band(
    <View style={[styles.tile, { backgroundColor: c.surface }]}>
      <SourceMark s={describeSource(item.source, item.type)} icon={item.icon} c={c} size={32} />
    </View>,
  );
}

function Media({ uri, box, r = radius.card, c, children }: { uri: string | null; box: Box; r?: number; c: Colors; children?: ReactNode }) {
  return (
    <View style={[box, { borderRadius: r, overflow: 'hidden', backgroundColor: c.border }]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" transition={fade} /> : null}
      {children}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, borderWidth: 1, borderColor: c.mediaOutline }]} />
    </View>
  );
}

function Playable({ item, embed, box, c }: { item: Item; embed: Embed | null; box: Box; c: Colors }) {
  const [player, setPlayer] = useState<Embed | 'file' | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    if (item.file) return setPlayer('file');
    let e = embed;
    if (!e && needsResolve(item.url)) {
      // vm.tiktok.com links only name the video after their redirect.
      setBusy(true);
      e = await fetch(item.url!).then((res) => embedFor(res.url)).catch(() => null);
      setBusy(false);
    }
    if (e) setPlayer(e);
    else if (item.url) Linking.openURL(item.url);
  };

  return (
    <Media uri={item.media} box={box} c={c}>
      {player === 'file' ? (
        <FileVideo uri={item.file!} />
      ) : player ? (
        <WebView
          source={{ html: embedHtml(player.src), baseUrl: BASE }}
          // Transparent, so the poster stays until the player paints its first frame.
          style={[StyleSheet.absoluteFill, { backgroundColor: 'transparent' }]}
          originWhitelist={['*']}
          allowsFullscreenVideo
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          onOpenWindow={(e) => openWeb(e.nativeEvent.targetUrl)}
          onShouldStartLoadWithRequest={(r) => {
            // Links inside the player ("Watch on YouTube") open in the app or browser, not in the hero.
            if (!r.isTopFrame || r.url.startsWith(BASE) || /^(about|data):/.test(r.url)) return true;
            openWeb(r.url);
            return false;
          }}
        />
      ) : (
        <Press onPress={start} accessibilityLabel="Play" outerStyle={StyleSheet.absoluteFill} style={styles.center}>
          <View style={styles.bigPlay}>
            {busy ? <Spinner color="#FFFFFF" size={22} /> : <Play size={22} color="#FFFFFF" fill="#FFFFFF" strokeWidth={1.75} />}
          </View>
        </Press>
      )}
      {!player && item.duration ? (
        <View pointerEvents="none" style={styles.duration}>
          <Text style={styles.durationLabel}>{clock(item.duration)}</Text>
        </View>
      ) : null}
    </Media>
  );
}

// Only web links leave the player; an intent:// or custom scheme from embedded content is dropped.
const openWeb = (url: string) => { if (/^https?:\/\//i.test(url)) Linking.openURL(url); };

function FileVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => p.play());
  // textureView so the 14px corners clip the video on Android (a SurfaceView ignores them).
  return <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls contentFit="contain" surfaceType="textureView" />;
}

function AudioPlayer({ item, side, c }: { item: Item; side: number; c: Colors }) {
  const player = useAudioPlayer(item.file!, { updateInterval: 250 });
  const st = useAudioPlayerStatus(player);
  const [trackW, setTrackW] = useState(1);
  const total = st.duration || (item.duration ?? 0) / 1000;
  const at = total ? Math.min(st.currentTime, total) : st.currentTime;

  const toggle = () => {
    if (st.playing) return player.pause();
    if (total && at >= total - 0.25) player.seekTo(0);
    player.play();
  };
  const icon = (I: typeof Play) => <I size={20} color={c.onInk} fill={c.onInk} strokeWidth={1.75} />;
  const time = [ty.label, { color: c.textSecondary, fontVariant: ['tabular-nums' as const] }];

  return (
    <View style={{ width: side, gap: 20 }}>
      {item.media ? <Media uri={item.media} box={{ width: side, height: side }} c={c} /> : null}
      <View style={styles.controls}>
        <Press onPress={toggle} accessibilityLabel={st.playing ? 'Pause' : 'Play'} hitSlop={4} style={[styles.round, { backgroundColor: c.ink }]}>
          <Swap on={st.playing} off={icon(Play)} onNode={icon(Pause)} />
        </Press>
        <View style={{ flex: 1, gap: 6 }}>
          <Pressable
            accessibilityLabel="Seek"
            hitSlop={{ top: 18, bottom: 18 }}
            onLayout={(e) => setTrackW(e.nativeEvent.layout.width || 1)}
            onPress={(e) => { if (total) player.seekTo((e.nativeEvent.locationX / trackW) * total); }}
            style={[styles.track, { backgroundColor: c.border }]}
          >
            {/* Time passing, so linear (motion-spec 1); bridges the 250ms status updates. */}
            <Animated.View pointerEvents="none" style={[styles.fill, {
              backgroundColor: c.textPrimary,
              transform: [{ scaleX: total ? at / total : 0 }],
              transitionProperty: 'transform', transitionDuration: 250, transitionTimingFunction: 'linear',
            }]} />
          </Pressable>
          <View style={styles.times}>
            <Text style={time}>{clock(at * 1000)}</Text>
            <Text style={time}>{total ? clock(total * 1000) : '–:––'}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { width: '100%', alignItems: 'center', paddingBottom: 28 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  words: { alignSelf: 'stretch', paddingHorizontal: 28, paddingTop: 28, paddingBottom: 8 },
  code: { alignSelf: 'stretch', paddingHorizontal: 20, paddingTop: 20, fontSize: 13, lineHeight: 20 },
  swatch: { width: 120, height: 120, borderRadius: radius.card, borderWidth: 1 },
  post: { gap: 12, paddingTop: 12 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tile: { width: 72, height: 72, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  bigPlay: { width: 56, height: 56, borderRadius: 28, backgroundColor: OVERLAY, alignItems: 'center', justifyContent: 'center' },
  duration: { position: 'absolute', right: 8, bottom: 8, backgroundColor: OVERLAY, borderRadius: 6, paddingVertical: 3, paddingHorizontal: 6 },
  durationLabel: { ...ty.chip, color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, transformOrigin: 'left' },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
});
