// A04 clipboard suggestion on Home: offers what's copied (link, image, text, colour) when the app
// opens or comes back, unless it's already saved or was dismissed. Enters with opacity and an 8dp
// drop over 220ms ease-out; Save and dismiss fade it out over 150ms (motion-spec 2.7).
import { Image } from 'expo-image';
import { Link, Quote, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, Dimensions, PixelRatio, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, FadeOut, LinearTransition, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { hostOf } from '../classify';
import { usePref } from '../settings/prefs';
import { describeSource, logoColor } from '../sources';
import { Press } from '../ui/Press';
import { snack } from '../ui/Snackbar';
import { ease, radius, spring, type as ty, useColors } from '../theme';
import { type Clip, clipKnown, markHandled, readClip, saveClip, savedAs, sharing } from './clipboard';
import { TOO_BIG } from '../save';
import { looksSecret } from './text';

/** For the grid's wrapper on Home, so it closes the gap on spring-layout when the row leaves. */
export const closeGap = LinearTransition.springify().duration(spring.layout.duration).dampingRatio(1);

export function ClipboardRow() {
  const c = useColors();
  const reduced = useReducedMotion();
  const [clip, setClip] = useState<Clip | null>(null);
  const offer = usePref('offerClipboard'); // Settings > "Ask to save what I copy"

  useEffect(() => {
    if (!offer) return setClip(null);
    let alive = true;
    const check = () => {
      if (sharing.on) return; // Android 12+ would toast "Stash pasted from your clipboard" over the share sheet
      readClip()
        .then((k) => alive && setClip(k && !clipKnown(k) && !(k.text && looksSecret(k.text)) ? k : null))
        .catch(() => {});
    };
    check();
    const app = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => { alive = false; app.remove(); };
  }, [offer]);

  if (!clip) return null;

  const dismiss = () => { markHandled(clip.hash); setClip(null); };
  const save = () => {
    setClip(null);
    saveClip(clip)
      .then((r) => snack({ text: r.kind === 'tooBig' ? TOO_BIG : r.kind === 'duplicate' ? 'Already saved' : savedAs(r.item) }))
      .catch(() => snack({ text: "Couldn't save that" }));
  };

  const enter = reduced
    ? FadeIn.duration(220).easing(ease.out).reduceMotion(ReduceMotion.Never)
    : FadeInUp.withInitialValues({ translateY: -8 }).duration(220).easing(ease.out).reduceMotion(ReduceMotion.Never);
  return (
    <Animated.View key={clip.hash} entering={enter} exiting={FadeOut.duration(150).easing(ease.out).reduceMotion(ReduceMotion.Never)} style={styles.wrap}>
      <View style={[styles.row, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Thumb clip={clip} />
        <View style={styles.text}>
          <Text style={[ty.label, { color: c.textSecondary }]}>{KICKER[clip.kind]}</Text>
          <Body clip={clip} />
        </View>
        <Press onPress={save} hitSlop={{ top: 7, bottom: 7 }} style={[styles.save, { backgroundColor: c.ink }]}>
          <Text style={[ty.cardTitle, { color: c.onInk }]}>Save</Text>
        </Press>
        <Press onPress={dismiss} hitSlop={{ top: 7, bottom: 7, left: 4, right: 12 }} accessibilityLabel="Dismiss" style={styles.dismiss}>
          <X size={16} color={c.textSecondary} strokeWidth={1.75} />
        </Press>
      </View>
    </Animated.View>
  );
}

const KICKER = { link: 'Copied link', image: 'Copied image', text: 'Copied text', colour: 'Copied colour' };

function Thumb({ clip }: { clip: Clip }) {
  const c = useColors();
  if (clip.image) {
    return (
      <View style={[styles.thumb, { backgroundColor: c.sunken }]}>
        <Image source={{ uri: clip.image.data }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.edge, { borderColor: c.mediaOutline }]} />
      </View>
    );
  }
  if (clip.kind === 'colour') return <View style={[styles.thumb, { backgroundColor: clip.text! }]} />;
  if (clip.kind === 'text') return <View style={[styles.thumb, { backgroundColor: c.accentSoft }]}><Quote size={18} color={c.accentInk} strokeWidth={1.75} /></View>;
  // A link takes its site's brand colour, as a tint behind the icon (stash.pen A04).
  const logo = describeSource(hostOf(clip.text!), 'link').logo;
  return (
    <View style={[styles.thumb, { backgroundColor: logo ? logo.hex + '22' : c.sunken }]}>
      <Link size={18} color={logo ? logoColor(logo.hex, c) : c.textSecondary} strokeWidth={1.75} />
    </View>
  );
}

function Body({ clip }: { clip: Clip }) {
  const c = useColors();
  const style = [ty.cardTitle, { color: c.textPrimary }];
  if (clip.image) {
    const { w, h } = clip.image;
    const s = Dimensions.get('screen');
    const px = [Math.round(s.width * PixelRatio.get()), Math.round(s.height * PixelRatio.get())];
    const shot = (w === px[0] && h === px[1]) || (w === px[1] && h === px[0]);
    return <Text numberOfLines={1} style={style}>{`${shot ? 'Screenshot' : 'Image'} · ${w} × ${h}`}</Text>;
  }
  if (clip.kind === 'text') {
    // The closing quote stays visible after the ellipsis.
    return (
      <View style={{ flexDirection: 'row' }}>
        <Text numberOfLines={1} style={[style, { flexShrink: 1 }]}>{`“${clip.text!.replace(/\s+/g, ' ')}`}</Text>
        <Text style={style}>”</Text>
      </View>
    );
  }
  return <Text numberOfLines={1} style={style}>{clip.kind === 'link' ? clip.text!.replace(/^https?:\/\/(www\.)?/i, '') : clip.text}</Text>;
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 4, paddingHorizontal: 12, paddingBottom: 8 },
  row: { minHeight: 60, borderRadius: radius.card, borderWidth: 1, paddingVertical: 10, paddingLeft: 10, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 40, height: 40, borderRadius: radius.button, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  edge: { borderRadius: radius.button, borderWidth: 1 },
  text: { flex: 1, gap: 2 },
  save: { height: 34, paddingHorizontal: 14, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  dismiss: { width: 30, height: 34, alignItems: 'center', justifyContent: 'center' },
});
