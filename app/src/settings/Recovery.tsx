// A1 in stash.pen "Recovery variants · phone": the library's recovery code, shown once. It comes after
// "No, start fresh" (then You're set) and after Devices › Recovery code › New code (then back).
// Typed under "Use a recovery code", it lets a device in when every device has lost its key.
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Copy, KeyRound } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font, type as ty, useColors } from '../theme';
import { snack } from '../ui/Snackbar';
import { Primary, Quiet } from './PairKit';

// Hands a new code to /pair/recovery without putting it in the route (web shows routes in the address bar).
let pending: string | null = null;
export const showRecovery = (code: string) => { pending = code; router.push('/pair/recovery'); };
export const takeRecovery = () => { const c = pending; pending = null; return c; };

export function RecoveryCode({ code, onDone }: { code: string; onDone: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [a, b] = [code.replace(/-/g, '').slice(0, 8), code.replace(/-/g, '').slice(8)].map((s) => `${s.slice(0, 4)} ${s.slice(4)}`);
  const copy = async () => { await Clipboard.setStringAsync(code); snack({ text: 'Copied' }); };
  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom + 8 }]}>
      <StatusBar style="auto" />
      <View style={styles.body}>
        <View style={[styles.tile, { backgroundColor: c.sunken }]}><KeyRound size={28} color={c.textPrimary} strokeWidth={1.75} /></View>
        <Text style={[ty.display, { color: c.textPrimary }]}>Recovery code</Text>
        <View style={[styles.card, { backgroundColor: c.sunken }]} accessible accessibilityLabel={`Recovery code ${code.replace(/-/g, '').split('').join(' ')}`}>
          <Text selectable style={[styles.line, { color: c.textPrimary }]}>{a}</Text>
          <Text selectable style={[styles.line, { color: c.textPrimary }]}>{b}</Text>
          <Quiet icon={Copy} label="Copy" onPress={copy} style={styles.copy} />
        </View>
      </View>
      <View style={styles.foot}><Primary label="Done" onPress={onDone} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1, paddingHorizontal: 24, gap: 28, alignItems: 'center', justifyContent: 'center' },
  tile: { width: 64, height: 64, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  card: { alignSelf: 'stretch', borderRadius: 16, paddingTop: 28, paddingBottom: 20, paddingHorizontal: 24, gap: 6, alignItems: 'center' },
  line: { fontFamily: font.mono, fontSize: 28, lineHeight: 36, letterSpacing: 3, includeFontPadding: false },
  copy: { marginTop: 8 },
  foot: { paddingHorizontal: 24 },
});
