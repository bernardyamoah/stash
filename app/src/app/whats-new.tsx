// B · One at a time (stash.pen "What's new variants · phone", picked 30 Nov 2026): full screen, one note per page
// with its picture. Swipe or Next; Done on the last. Opened from the Home card and About › What's new.
import { Image } from 'expo-image';
import { VideoView, useVideoPlayer } from 'expo-video';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, type as ty, useColors } from '../theme';
import { Press } from '../ui/Press';
import { useUpdate } from '../update/store';
import type { Note } from '../whatsnew/notes';
import { releaseFor } from '../whatsnew/seen';

export default function WhatsNewScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { installed } = useUpdate();
  const release = releaseFor(installed);
  const list = useRef<FlatList<Note>>(null);
  const [i, setI] = useState(0);
  if (!release) return null;
  const last = i === release.notes.length - 1;
  const dark = c.bg === '#0D0D12';
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const next = () => (last ? close() : list.current?.scrollToIndex({ index: i + 1 }));

  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <StatusBar style="auto" />
      <View style={styles.top}>
        <Text style={[ty.supporting, { color: c.textSecondary }]}>Stash {release.version}</Text>
        {last ? null : (
          <Press onPress={close} hitSlop={12}><Text style={[ty.cardTitle, { color: c.textPrimary }]}>Skip</Text></Press>
        )}
      </View>
      <FlatList
        ref={list}
        style={{ flex: 1 }}
        data={release.notes}
        keyExtractor={(n) => n.title}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        renderItem={({ item: n }) => {
          const Icon = n.icon;
          return (
            <View style={[styles.page, { width }]}>
              <View style={[styles.picture, { backgroundColor: c.sunken }]}>
                {n.video ? <NoteVideo source={n.video} />
                  : n.picture
                  ? <Image source={dark ? n.picture.dark : n.picture.light} style={styles.fill} contentFit="contain" />
                  : <Icon size={48} color={c.textSecondary} strokeWidth={1.5} />}
              </View>
              <Text style={[ty.display, { color: c.textPrimary }]}>{n.title}</Text>
              <Text style={[ty.body, { color: c.textSecondary }]}>{n.line}</Text>
            </View>
          );
        }}
      />
      <View style={[styles.foot, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.dots} accessibilityLabel={`${i + 1} of ${release.notes.length}`}>
          {release.notes.map((n, k) => <View key={n.title} style={[styles.dot, { backgroundColor: k === i ? c.textPrimary : c.border }]} />)}
        </View>
        <Press onPress={next} style={[styles.button, { backgroundColor: c.ink }]}>
          <Text style={[ty.button, { color: c.onInk }]}>{last ? 'Done' : 'Next'}</Text>
        </Press>
      </View>
    </View>
  );
}

/** A note's video: muted, looping, no controls, filling the picture box. */
function NoteVideo({ source }: { source: number }) {
  const player = useVideoPlayer(source, (p) => { p.muted = true; p.loop = true; p.play(); });
  return <VideoView player={player} style={styles.fill} contentFit="contain" nativeControls={false} surfaceType="textureView" />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { height: 56, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  page: { paddingHorizontal: 24, paddingTop: 8, gap: 8 },
  picture: { flex: 1, maxHeight: 400, borderRadius: 20, marginBottom: 20, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
  foot: { paddingHorizontal: 24, paddingTop: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  button: { height: 52, paddingHorizontal: 20, borderRadius: radius.input, alignItems: 'center', justifyContent: 'center' },
});
