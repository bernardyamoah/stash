// A26 use your own server (Pairing v2): the one place a library address is typed, by the first device
// of a self-hosted library. Continue creates the library there and lands on "You're set". Later devices
// get the address from the QR code. If that server already has a library, connect it by its code.
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CircleX, ScanLine, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import StashShare from '../../../modules/stash-share';
import { Field } from '../../organise/BoardSheets';
import { ErrorLine, type Fail, Primary, YoureSet, finishPairing } from '../../settings/PairKit';
import { deviceName } from '../../settings/Pairing';
import { RecoveryCode } from '../../settings/Recovery';
import { connectFirstDevice } from '../../sync';
import { SyncError } from '../../sync/engine';
import { font, useColors } from '../../theme';
import { AppBar } from '../../ui/m3/AppBar';

export default function OwnServer() {
  const c = useColors();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<Fail | null>(null);
  const [set, setSet] = useState(false);
  const [recovery, setRecovery] = useState<string | null>(null);
  const [taken, setTaken] = useState(false); // the server already has a library: join it by its code

  const youreSet = () => { setSet(true); setTimeout(finishPairing, 1200); };
  const go = async () => {
    if (taken) return router.replace('/pair/scan');
    const u = url.trim();
    if (!u || busy) return;
    setBusy(true);
    setFail(null);
    try {
      const code = await connectFirstDevice(deviceName(), u);
      StashShare.haptic('confirm');
      if (code) setRecovery(code);
      else youreSet();
    } catch (e) {
      const status = e instanceof SyncError ? e.status : -1;
      setTaken(status === 409);
      setFail(
        status === 409 ? { kind: 'other', text: (e as Error).message, icon: ScanLine }
        : status === 0 ? { kind: 'offline', text: 'Can’t reach that server.', icon: WifiOff }
        : { kind: 'other', text: 'That’s not a Stash server.', icon: CircleX },
      );
    } finally {
      setBusy(false);
    }
  };

  if (set) return <YoureSet />;
  if (recovery) return <RecoveryCode code={recovery} onDone={youreSet} />;
  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <StatusBar style="auto" />
      <AppBar title="Your own server" back />
      <View style={styles.body}>
        <View style={styles.field}>
          <Text style={[styles.label, { color: c.textSecondary }]}>Server address</Text>
          <Field
            value={url}
            onChangeText={(v) => { setUrl(v); setFail(null); setTaken(false); }}
            placeholder="https://stash.example.com"
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            returnKeyType="go"
            onSubmitEditing={go}
            accessibilityLabel="Server address"
            style={styles.input}
          />
          {fail ? <ErrorLine fail={fail} /> : null}
        </View>
        <Primary label={taken ? 'Connect it' : busy ? 'Connecting…' : 'Continue'} disabled={!url.trim() || busy} onPress={go} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 24, paddingTop: 12, gap: 24 },
  field: { gap: 8 },
  label: { fontFamily: font.w450, fontSize: 13, lineHeight: 16 },
  input: { height: 52, fontSize: 16 },
});
