// A20 first launch (Pairing v2, replaces the A13 pages): the demo loop, one question, two choices.
// "Yes, connect it" opens the scanner; "No, start fresh" creates the library at the built-in address
// and lands on A20b "You're set", which holds 1.2s and goes Home. Settings › "Connect to your Stash"
// opens this screen too.
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ChevronRight, CircleX, type LucideIcon, Plus, ScanLine } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import StashShare from '../../modules/stash-share';
import { PairDemo } from '../settings/PairDemo';
import { ErrorLine, type Fail, Quiet, Swap, YoureSet, finishPairing } from '../settings/PairKit';
import { deviceName } from '../settings/Pairing';
import { RecoveryCode } from '../settings/Recovery';
import { connectFirstDevice } from '../sync';
import { SyncError } from '../sync/engine';
import { font, type as ty, useColors } from '../theme';
import { Spinner } from '../ui/Card';
import { Press } from '../ui/Press';

export default function FirstLaunch() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<Fail | null>(null);
  const [set, setSet] = useState(false);
  const [recovery, setRecovery] = useState<string | null>(null);

  const youreSet = () => { setSet(true); setTimeout(finishPairing, 1200); };
  const fresh = async () => {
    setBusy(true);
    setFail(null);
    try {
      const code = await connectFirstDevice(deviceName());
      StashShare.haptic('confirm');
      if (code) setRecovery(code);
      else youreSet();
    } catch (e) {
      // Can't reach the library (offline): start on this phone alone; sync can come later from Settings.
      // Anything the library refused (such as its daily limit on new libraries) is said here instead.
      if (e instanceof SyncError && e.status !== 0) {
        setFail({ kind: 'other', text: e.message, icon: CircleX });
        return;
      }
      StashShare.haptic('confirm');
      finishPairing();
    } finally {
      setBusy(false);
    }
  };

  if (set) return <YoureSet />;
  if (recovery) return <RecoveryCode code={recovery} onDone={youreSet} />;
  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom + 8 }]}>
      <StatusBar style="auto" />
      <PairDemo style={styles.demo} />
      <Text style={[ty.display, styles.title, { color: c.textPrimary }]}>Do you already use Stash on another device?</Text>
      <View style={styles.choices}>
        <Choice icon={ScanLine} label="Yes, connect it" disabled={busy} onPress={() => { setFail(null); router.push('/pair/scan'); }} />
        <Choice icon={Plus} label="No, start fresh" busy={busy} disabled={busy} onPress={fresh} />
        {fail ? <ErrorLine fail={fail} /> : null}
      </View>
      <Quiet label="Use your own server" onPress={() => router.push('/pair/server')} style={styles.own} />
    </View>
  );
}

/** A20 choice tile: 64dp on sunken, icon, label, chevron (a spinner while it works). */
function Choice({ icon: Icon, label, onPress, busy = false, disabled }: { icon: LucideIcon; label: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  const c = useColors();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      style={[styles.choice, { backgroundColor: c.sunken }]}
    >
      <Icon size={22} color={c.textPrimary} strokeWidth={1.75} />
      <Text numberOfLines={1} style={[styles.choiceText, { color: c.textPrimary }]}>{label}</Text>
      <Swap on={busy} off={<ChevronRight size={20} color={c.textTertiary} strokeWidth={1.75} />} onNode={<Spinner color={c.textSecondary} size={18} />} />
    </Press>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  demo: { flex: 1 },
  title: { paddingHorizontal: 24, paddingTop: 20 },
  choices: { paddingHorizontal: 24, paddingTop: 32, gap: 12 },
  choice: { height: 64, borderRadius: 16, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 14 },
  choiceText: { flex: 1, fontFamily: font.w450, fontSize: 16, lineHeight: 20 },
  own: { alignSelf: 'center', marginTop: 16 },
});
