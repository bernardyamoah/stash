// A21c type the code (Pairing v2): eight boxes, Connect at 40% until all eight are in. Typed codes go
// to libraryUrl() (the built-in library, or "Use your own server"). Errors as E04: an expired code
// clears and the caret goes back to box 1; a wrong one outlines the boxes in red and shakes the row.
// With ?recovery=1 it's S2 in stash.pen "Recovery variants · phone": sixteen boxes for the recovery code.
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { KeyRound, ScanLine } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import StashShare from '../../../modules/stash-share';
import { posthog } from '../../analytics/posthog';
import { ErrorLine, type Fail, Primary, Quiet, claimFail } from '../../settings/PairKit';
import { CodeBoxes, deviceName } from '../../settings/Pairing';
import { claimCode, libraryUrl } from '../../sync';
import { font, useColors } from '../../theme';
import { AppBar } from '../../ui/m3/AppBar';

export default function TypeCode() {
  const c = useColors();
  const recovery = useLocalSearchParams<{ recovery?: string }>().recovery === '1';
  const length = recovery ? 16 : 8;
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<Fail | null>(null);

  const submit = async () => {
    if (code.length < length || busy) return;
    setBusy(true);
    setFail(null);
    try {
      await claimCode(libraryUrl(), code, deviceName());
      posthog?.capture('device_paired', { pairing_method: recovery ? 'recovery_code' : 'manual_code' });
      StashShare.haptic('confirm');
      router.replace('/pair/connected');
    } catch (e) {
      const f = claimFail(e);
      setFail(f);
      if (f.kind === 'expired') setCode('');
    } finally {
      setBusy(false);
    }
  };
  const offline = fail?.kind === 'offline';

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <StatusBar style="auto" />
      <AppBar title={recovery ? 'Recovery code' : 'Type the code'} back />
      <View style={styles.body}>
        {recovery ? null : <Text style={[styles.hint, { color: c.textSecondary }]}>Open Stash on your other device → Add a device</Text>}
        <View style={styles.entry}>
          <CodeBoxes value={code} length={length} onChange={(v) => { setCode(v); setFail(null); }} onSubmit={submit} error={fail?.kind === 'invalid'} autoFocus />
          {fail ? <ErrorLine fail={fail} /> : null}
        </View>
        <Primary
          label={offline ? 'Try again' : busy ? 'Connecting…' : 'Connect'}
          disabled={code.length < length || busy || fail?.kind === 'invalid'}
          onPress={submit}
        />
        {recovery ? null : (
          <View>
            <Quiet icon={ScanLine} label="Scan instead" onPress={() => router.back()} style={styles.scan} />
            <Quiet icon={KeyRound} label="Use a recovery code" onPress={() => router.push('/pair/type?recovery=1')} style={styles.scan} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 24, paddingTop: 12, gap: 24 },
  hint: { fontFamily: font.w400, fontSize: 16, lineHeight: 24, letterSpacing: -0.15 },
  entry: { gap: 12 },
  scan: { alignSelf: 'flex-start', marginLeft: -12, marginTop: -8 },
});
