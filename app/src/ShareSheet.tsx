// A01 Quick save: slides up over the app that shared, saves on its own, and
// leaves after 3s unless touched; the countdown runs under the handle. Every timing is from motion-spec 2.1.
import { Image } from 'expo-image';
import {
  AudioLines, Clapperboard, Code, CircleAlert, CircleCheck, CloudOff, CopyCheck, Image as ImageIcon, Link, MessageSquareText,
  Newspaper, Palette, PenLine, Quote, Smartphone, StickyNote, X,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { GestureDetector, GestureHandlerRootView, GestureStateManager, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing, FadeIn, ReduceMotion, cancelAnimation, interpolate, useAnimatedKeyboard,
  useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import StashShare, { type SharePayload } from '../modules/stash-share';
import { AddTag } from './capture/AddTag';
import { BoardRow } from './capture/BoardRow';
import { readClip, saveClip, savedAs, sharing } from './capture/clipboard';
import { ShareSnack, type Toast } from './capture/ShareSnack';
import { looksSecret } from './capture/text';
import { TYPE_LABEL, classify, hostOf, type ItemType } from './classify';
import { type Item, getItem, updateItem } from './db';
import { useLive } from './item/parts';
import { ACTION, type SaveResult, TOO_BIG, saveShare } from './save';
import { describeSource, sourceFromReferrer } from './sources';
import { SourceMark, Spinner } from './ui/Card';
import { Press } from './ui/Press';
import { ease, radius, spring, t, type as ty, useColors } from './theme';

type Phase = 'idle' | 'saving' | 'saved' | 'offline' | 'duplicate' | 'tooBig';

const TYPE_ICON: Record<ItemType, typeof Quote> = {
  image: ImageIcon, video: Clapperboard, audio: AudioLines, article: Newspaper, link: Link, design: Smartphone,
  post: MessageSquareText, quote: Quote, note: StickyNote, code: Code, colour: Palette,
};

const close = () => StashShare.close();
const haptic = (k: 'threshold-on' | 'threshold-off') => StashShare.haptic(k);

export function ShareRoot() {
  useEffect(() => () => { sharing.on = false; }, []); // set as the activity starts (index.ts)
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Capture />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

type Job = { share: Promise<SharePayload | null>; saved: Promise<SaveResult | 'secret' | null> };

/** Saves whatever opened the activity: a share, selected text (A03) or the clipboard (A05 tile). */
async function saveCapture(p: SharePayload | null): Promise<SaveResult | 'secret' | null> {
  if (p?.action === ACTION.clipboard) {
    const clip = await readClip().catch(() => null);
    // The tile's activity is exported, so any app can start it: never keep a copied password or code.
    if (clip?.text && looksSecret(clip.text)) return 'secret';
    return clip ? saveClip(clip) : null;
  }
  if (!p || (!p.text?.trim() && !p.media)) return null; // nothing to keep
  return saveShare(p);
}

/** Shares get the quick-save sheet; selected text and the tile save quietly and confirm with a snackbar (A03b). */
function Capture() {
  const [job] = useState<Job>(() => {
    const share = StashShare.readShare();
    return { share, saved: share.then(saveCapture) };
  });
  const [sheet, setSheet] = useState<{ item?: Item } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const stay = useRef(false); // something else ends the activity: the sheet, or opening the app
  const openSheet = (item?: Item) => { stay.current = true; setSheet({ item }); };

  useEffect(() => {
    let decided = false;
    const decide = (quiet: boolean) => {
      if (decided) return;
      decided = true;
      if (!quiet) return openSheet();
      job.saved
        .then((r) => setToast(
          !r ? { text: 'Nothing copied', ms: 2000 }
          : r === 'secret' ? { text: 'Looks like a password, not saved', ms: 2000 }
          : r.kind === 'tooBig' ? { text: TOO_BIG, ms: 2500 }
          : r.kind === 'duplicate' ? { text: 'Already saved', action: { label: 'View', onPress: () => { stay.current = true; StashShare.openApp(); } } }
          : { text: savedAs(r.item), ok: true, action: { label: 'Add to board', onPress: () => openSheet(r.item) } },
        ))
        .catch(() => setToast({ text: "Couldn't save that", ms: 2000 }));
    };
    // shortcut: a slow read is taken to be a shared file (the copy is the slow part); if selected text
    // ever opens the sheet, have readShare report the action before it copies media.
    const late = setTimeout(() => decide(false), 150);
    job.share.then((p) => decide(p?.action === ACTION.processText || p?.action === ACTION.clipboard)).catch(() => decide(false));
    return () => clearTimeout(late);
  }, []);

  return (
    <>
      {sheet ? <ShareSheet job={job} initial={sheet.item} /> : null}
      {toast ? <ShareSnack {...toast} onGone={() => { setToast(null); if (!stay.current) close(); }} /> : null}
    </>
  );
}

function ShareSheet({ job, initial }: { job: Job; initial?: Item }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { height: winH } = useWindowDimensions();

  const [phase, setPhase] = useState<Phase>(initial ? 'saved' : 'idle');
  const [itemId, setItemId] = useState(initial?.id ?? '');
  // The live row: the preview fetch fills in type, tags and thumbnail after the sheet lands.
  const item = useLive(() => (itemId ? getItem(itemId) : null), [itemId]);
  const [from, setFrom] = useState('');
  const [postLink, setPostLink] = useState(false); // an X or Threads link: the thumb is the author (A01d)
  const [note, setNote] = useState('');
  const [focused, setFocused] = useState(false);
  const hadSpinner = useRef(false);
  const landed = useRef(!!initial);
  const touched = useRef(!!initial); // opened from the snackbar on purpose: it waits for Done
  const closing = useRef(false);
  const noteRef = useRef({ id: initial?.id ?? '', text: '' });

  const sheetH = useSharedValue(winH);
  const y = useSharedValue(winH); // translateY of the sheet
  const fadeIn = useSharedValue(0); // reduced motion: the sheet fades instead
  const swap = useSharedValue(initial ? 1 : 0); // 0 spinner, 1 result icon
  const countdown = useSharedValue(1);
  const bar = useSharedValue(0);
  const armed = useSharedValue(false);
  const startY = useSharedValue(0);
  const zones = useSharedValue<number[]>([]); // no-drag bands, [top, bottom] pairs in sheet coords
  const kb = useAnimatedKeyboard({ isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true });

  // We branch on reduced motion ourselves, so Reanimated must never skip these timings: with
  // "Remove animations" on it jumps to the end and fires the callback (the sheet would close at once).
  const own = { reduceMotion: ReduceMotion.Never, easing: ease.out };
  const exiting = useSharedValue(false);
  const caught = useSharedValue(false);

  const saveNote = useCallback(() => {
    const { id, text } = noteRef.current;
    if (id && text.trim()) updateItem(id, { note: text.trim() });
  }, []);

  const exit = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    saveNote();
    const done = (finished?: boolean) => { 'worklet'; if (finished) scheduleOnRN(close); };
    exiting.set(true);
    if (reduced) fadeIn.set(withTiming(0, { ...own, duration: 200 }, done));
    else y.set(withTiming(sheetH.get(), { ...own, duration: t.sheetOut, easing: ease.drawer }, done));
  }, [reduced]);

  // Any touch on the sheet cancels auto-dismiss for good; the bar fades out.
  const touch = useCallback(() => {
    closing.current = false; // a sheet caught on its way out stays
    if (touched.current) return;
    touched.current = true;
    cancelAnimation(countdown);
    bar.set(withTiming(0, { ...own, duration: t.micro }));
  }, []);

  const runCountdown = useCallback(() => {
    if (touched.current || !landed.current) return; // starts only once Saved lands
    const left = countdown.get();
    countdown.set(withTiming(0, { ...own, duration: 3000 * left, easing: Easing.linear }, (f) => { 'worklet'; if (f) scheduleOnRN(exit); }));
  }, [exit]);

  // Save as soon as the share arrives. Under 300ms, skip the spinner and land on the tick.
  useEffect(() => {
    if (initial) return; // already saved and confirmed by the snackbar
    let alive = true;
    const slow = setTimeout(() => {
      if (!alive) return;
      hadSpinner.current = true;
      setPhase((p) => (p === 'idle' ? 'saving' : p));
    }, 300);
    job.share
      .then((payload) => {
        const url = payload?.text?.match(/https?:\/\/\S+/)?.[0];
        const src = url ? hostOf(url) : sourceFromReferrer(payload?.referrer);
        if (!alive) return;
        if (src) setFrom(describeSource(src, '').label);
        if (url) setPostLink(classify({ url }) === 'post');
      })
      .catch(() => {});
    job.saved
      .then((result) => {
        clearTimeout(slow);
        if (!alive) return;
        if (!result || result === 'secret') return exit();
        if (result.kind !== 'tooBig') {
          noteRef.current.id = result.item.id;
          setItemId(result.item.id);
        }
        setPhase(result.kind);
        swap.set(reduced ? withTiming(1, { ...own, duration: t.micro }) : withSpring(1, spring.snap));
        if (result.kind === 'saved' || result.kind === 'offline') StashShare.haptic('confirm'); // lands with the tick; a duplicate isn't a success
        landed.current = true;
        if (!touched.current) bar.set(1);
        runCountdown();
      })
      .catch(() => exit());
    return () => { alive = false; clearTimeout(slow); };
  }, []);

  // Back = Done. The bar pauses while the app is in the background.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => (exit(), true));
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') runCountdown();
      else cancelAnimation(countdown);
    });
    return () => { back.remove(); app.remove(); };
  }, [exit, runCountdown]);

  const onSheetLayout = (h: number) => {
    if (sheetH.get() === h) return;
    const first = sheetH.get() === winH;
    sheetH.set(h);
    if (!first) return;
    if (reduced) { y.set(0); fadeIn.set(withTiming(1, { ...own, duration: 200 })); }
    else { y.set(h); y.set(withTiming(0, { duration: t.sheetIn, easing: ease.drawer })); fadeIn.set(1); }
  };

  const dismissByDrag = useCallback(() => { closing.current = true; saveNote(); }, []);

  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    failOffsetX: [-16, 16],
    // A finger on a sheet that is leaving catches it, even before it moves (motion-spec 2.1).
    onBegin: () => {
      'worklet';
      if (!exiting.get()) return;
      exiting.set(false);
      caught.set(true);
      cancelAnimation(y);
      cancelAnimation(fadeIn);
      fadeIn.set(1);
      scheduleOnRN(touch);
    },
    onFinalize: () => {
      'worklet';
      // Still "caught" means the finger never dragged (onActivate clears it): settle back up.
      if (caught.get()) y.set(reduced ? withTiming(0, { ...own, duration: 150 }) : withSpring(0, spring.snap));
      caught.set(false);
    },
    onTouchesDown: (e) => {
      'worklet';
      const ty0 = e.allTouches[0]?.y ?? 0;
      const z = zones.get();
      for (let i = 0; i < z.length; i += 2) if (ty0 >= z[i] && ty0 <= z[i + 1]) GestureStateManager.fail(e.handlerTag);
    },
    onActivate: () => {
      'worklet';
      caught.set(false);
      cancelAnimation(y);
      startY.set(y.get());
      scheduleOnRN(touch);
    },
    onUpdate: (e) => {
      'worklet';
      const raw = startY.get() + e.translationY;
      const next = raw < 0 ? raw * 0.2 : raw; // rubber-band past the top
      y.set(next);
      const past = next > sheetH.get() * 0.4;
      if (past !== armed.get()) { armed.set(past); scheduleOnRN(haptic, past ? 'threshold-on' : 'threshold-off'); }
    },
    onDeactivate: (e) => {
      'worklet';
      const h = sheetH.get();
      const v = e.velocityY;
      armed.set(false);
      if (y.get() > h * 0.4 || v > 400) {
        scheduleOnRN(dismissByDrag);
        const done = (f?: boolean) => { 'worklet'; if (f) scheduleOnRN(close); };
        exiting.set(true);
        // Clamped: an overshoot below the screen would keep the invisible activity eating taps.
        y.set(reduced ? withTiming(h, { ...own, duration: 150 }, done) : withSpring(h, { ...spring.release, velocity: v, overshootClamping: true }, done));
      } else {
        y.set(reduced ? withTiming(0, { ...own, duration: 150 }) : withSpring(0, { ...spring.snap, velocity: v }));
      }
    },
  });

  const sheetStyle = useAnimatedStyle(() => ({
    opacity: fadeIn.get(),
    transform: [{ translateY: y.get() - Math.max(0, kb.height.get() - insets.bottom) }],
  }));
  // Scrim follows the sheet: never animated on its own.
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(y.get(), [0, sheetH.get()], [1, 0], 'clamp') * (reduced ? fadeIn.get() : 1),
  }));
  const spinnerStyle = useAnimatedStyle(() => ({
    opacity: 1 - swap.get(),
    transform: [{ scale: reduced ? 1 : 1 - 0.1 * swap.get() }],
    filter: reduced ? [] : [{ blur: 4 * swap.get() }],
  }));
  const resultStyle = useAnimatedStyle(() => ({
    opacity: swap.get(),
    transform: [{ scale: reduced ? 1 : 0.9 + 0.1 * swap.get() }],
    filter: reduced ? [] : [{ blur: 4 * (1 - swap.get()) }],
  }));
  const countdownStyle = useAnimatedStyle(() => ({ opacity: bar.get() }));
  const remainingStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: countdown.get() }] }));

  const done = phase !== 'idle' && phase !== 'saving';
  const label = { idle: '', saving: 'Saving…', saved: 'Saved', offline: 'Saved offline', duplicate: 'Already saved', tooBig: 'Too big to save' }[phase];
  // Saved: the source's real logo, then "TikTok · @handle".
  const source = phase === 'saved' && item?.source ? describeSource(item.source, item.type) : null;
  const sub =
    phase === 'saving' ? (from ? `From ${from} · reading the page` : 'Reading the page')
    : phase === 'offline' ? "Syncs when you're back online"
    : phase === 'tooBig' ? 'Up to 100 MB'
    : phase === 'duplicate' && item ? `In Stash since ${sinceLabel(item.created)}`
    : phase === 'saved' ? [source?.label, item?.handle].filter(Boolean).join(' · ')
    : '';
  const ResultIcon = phase === 'offline' ? CloudOff : phase === 'duplicate' ? CopyCheck : phase === 'tooBig' ? CircleAlert : CircleCheck;
  const resultColor = phase === 'offline' ? c.textSecondary : phase === 'duplicate' ? c.accentInk : phase === 'tooBig' ? c.danger : c.success;
  const TypeIcon = item ? TYPE_ICON[item.type] : Quote;

  const setTags = (tags: string[]) => item && updateItem(item.id, { tags });
  const removeTag = (tag: string) => item && setTags(item.tags.filter((x) => x !== tag));
  const addTag = (tag: string) => item && !item.tags.includes(tag) && setTags([...item.tags, tag]);
  const post = item ? item.type === 'post' : postLink;

  const zone = (index: number) => (e: { nativeEvent: { layout: { y: number; height: number } } }) => {
    const z = [...zones.get()];
    z[index * 2] = e.nativeEvent.layout.y - 6;
    z[index * 2 + 1] = e.nativeEvent.layout.y + e.nativeEvent.layout.height + 6;
    zones.set(z);
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, scrimStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={exit} accessibilityLabel="Close" />
      </Animated.View>

      <GestureDetector gesture={pan}>
        <Animated.View
          onLayout={(e) => onSheetLayout(e.nativeEvent.layout.height)}
          onTouchStart={touch}
          style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: insets.bottom + 4 }, sheetStyle]}
        >
          <View style={styles.handleRow}><View style={[styles.handle, { backgroundColor: c.border }]} /></View>
          {/* Under the handle, not by Done, so it can't read as Done's progress (MOBILE-PASS quick-save). */}
          <Animated.View style={[styles.countdown, { backgroundColor: c.sunken }, countdownStyle]}>
            <Animated.View style={[styles.remaining, { backgroundColor: c.textSecondary }, remainingStyle]} />
          </Animated.View>

          <View style={[styles.header, post && { minHeight: 44 }]}>
            <View style={[styles.thumb, post ? [styles.avatar, { backgroundColor: c.border }] : { backgroundColor: c.sunken }]}>
              {post ? (
                item?.author?.trim() ? <Text style={[ty.title, { color: c.textSecondary }]}>{Array.from(item.author.trim())[0].toUpperCase()}</Text>
                : item ? <TypeIcon size={18} color={c.textSecondary} strokeWidth={1.75} /> : null
              ) : item?.media ? (
                <Image source={{ uri: item.media }} style={StyleSheet.absoluteFill} contentFit="cover" transition={{ duration: t.micro, effect: 'cross-dissolve' }} />
              ) : item ? (
                <TypeIcon size={18} color={c.textSecondary} strokeWidth={1.75} />
              ) : null}
              {post ? null : <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.thumbEdge, { borderColor: c.mediaOutline }]} />}
            </View>
            <View style={styles.status}>
              <View style={styles.statusRow}>
                <SwapText text={label} reduced={reduced} style={[styles.statusLabel, { color: c.textPrimary }]} />
                <View style={styles.icon}>
                  {hadSpinner.current ? <Animated.View style={[StyleSheet.absoluteFill, styles.center, spinnerStyle]}><Spinner color={c.textSecondary} size={18} /></Animated.View> : null}
                  {done ? <Animated.View style={[StyleSheet.absoluteFill, styles.center, resultStyle]}><ResultIcon size={18} color={resultColor} strokeWidth={1.75} /></Animated.View> : null}
                </View>
              </View>
              <View style={styles.fromRow}>
                {source && item ? <SourceMark s={source} icon={item.icon} c={c} /> : null}
                <Text numberOfLines={1} style={[styles.from, { color: c.textSecondary }]}>{sub}</Text>
              </View>
            </View>
            {phase === 'duplicate' ? (
              <Press onPress={() => StashShare.openApp()} style={[styles.view, { backgroundColor: c.sunken }]}>
                <Text style={[ty.cardTitle, { color: c.textPrimary }]}>View</Text>
              </Press>
            ) : null}
          </View>

          {phase === 'tooBig' ? null : (<>
          <View onLayout={zone(0)} style={styles.chips}>
            {done && item ? (
              <Animated.View key="chips" entering={FadeIn.duration(t.micro).reduceMotion(ReduceMotion.Never)} style={styles.chips}>
                <View style={[styles.typeChip, { backgroundColor: c.sunken }]}>
                  <TypeIcon size={14} color={c.textPrimary} strokeWidth={1.75} />
                  <Text style={[styles.chipLabel, { color: c.textPrimary }]}>{TYPE_LABEL[item.type]}</Text>
                </View>
                {item.tags.map((tag) => (
                  <Press key={tag} onPress={() => removeTag(tag)} hitSlop={{ top: 9, bottom: 9 }} accessibilityLabel={`Remove #${tag}`} style={[styles.tagChip, { borderColor: c.border }]}>
                    <Text style={[styles.chipLabel, { color: c.textPrimary }]}>#{tag}</Text>
                    <X size={14} color={c.textSecondary} strokeWidth={1.75} />
                  </Press>
                ))}
                <AddTag onAdd={addTag} />
              </Animated.View>
            ) : (
              [70, 68, 75].map((w) => <View key={w} style={[styles.skel, { width: w, backgroundColor: c.sunken }]} />)
            )}
          </View>

          <View onLayout={zone(2)}>
            <BoardRow itemId={item?.id ?? null} />
          </View>

          <View onLayout={zone(1)} style={[styles.note, { backgroundColor: c.sunken, borderColor: focused ? c.accent : 'transparent' }]}>
            <PenLine size={16} color={c.textSecondary} strokeWidth={1.75} />
            <TextInput
              value={note}
              onChangeText={(v) => { setNote(v); noteRef.current.text = v; }}
              onFocus={() => setFocused(true)}
              onBlur={() => { setFocused(false); saveNote(); }}
              placeholder="Add a note"
              placeholderTextColor={c.textSecondary}
              cursorColor={c.accent}
              selectionColor={c.accent}
              style={[ty.body, styles.input, { color: c.textPrimary }]}
            />
          </View>
          </>)}

          <View style={{ paddingTop: 4 }}>
            <Press onPress={exit} style={[styles.done, { backgroundColor: c.ink }]}>
              <Text style={[styles.doneLabel, { color: c.onInk }]}>Done</Text>
            </Press>
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

/** "Saving…" to "Saved": a crossfade with blur 2px to 0 over 180ms ease-out, both labels stacked. */
function SwapText({ text, reduced, style }: { text: string; reduced: boolean; style: object }) {
  const [pair, setPair] = useState({ prev: '', cur: text });
  const p = useSharedValue(1);
  useEffect(() => {
    if (text === pair.cur) return;
    setPair({ prev: pair.cur, cur: text });
    p.set(0);
    p.set(withTiming(1, { duration: 180, easing: ease.out, reduceMotion: ReduceMotion.Never }));
  }, [text]);
  const inStyle = useAnimatedStyle(() => ({ opacity: p.get(), filter: reduced ? [] : [{ blur: 2 * (1 - p.get()) }] }));
  const outStyle = useAnimatedStyle(() => ({ opacity: 1 - p.get(), filter: reduced ? [] : [{ blur: 2 * p.get() }] }));
  return (
    <View>
      {pair.prev ? <Animated.Text style={[style, styles.stacked, outStyle]} numberOfLines={1}>{pair.prev}</Animated.Text> : null}
      <Animated.Text style={[style, inStyle]} numberOfLines={1}>{pair.cur}</Animated.Text>
    </View>
  );
}

const sinceLabel = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()]}`;
};

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    // Material 3 sheet metrics, to sit with the native in-app sheets: 28dp corners, 32x4 handle.
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingTop: 0, paddingHorizontal: 16, gap: 16,
  },
  handleRow: { height: 48, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 32, height: 4, borderRadius: 2 },
  countdown: { height: 3, borderRadius: 2, overflow: 'hidden' },
  remaining: { flex: 1, transformOrigin: 'left' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  thumb: { width: 42, height: 56, borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  thumbEdge: { borderRadius: 8, borderWidth: 1 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  status: { flex: 1, gap: 3 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 21 },
  statusLabel: { fontFamily: ty.title.fontFamily, fontSize: 17, lineHeight: 21, letterSpacing: -0.17 },
  icon: { width: 18, height: 18 },
  stacked: { position: 'absolute', left: 0, top: 0 },
  center: { alignItems: 'center', justifyContent: 'center' },
  fromRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  from: { fontFamily: ty.body.fontFamily, fontSize: 13, lineHeight: 16, flexShrink: 1 },
  view: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', minHeight: 30 },
  typeChip: { minHeight: 30, paddingLeft: 10, paddingRight: 12, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 6 },
  tagChip: { minHeight: 30, paddingLeft: 12, paddingRight: 10, borderRadius: radius.pill, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  chipLabel: { fontFamily: ty.cardTitle.fontFamily, fontSize: 13, lineHeight: 16 },
  skel: { height: 30, borderRadius: radius.pill },
  note: { minHeight: 56, borderRadius: radius.input, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5 },
  input: { flex: 1, minHeight: 52, padding: 0 },
  done: { minHeight: 52, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center' },
  doneLabel: { fontFamily: ty.cardTitle.fontFamily, fontSize: 15, lineHeight: 19 },
});
