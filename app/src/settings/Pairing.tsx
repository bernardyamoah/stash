// Settings > Devices (A14): pairing this phone with a library, showing a code for another
// device, and the sync line. Sheets are the shared native form sheet (ui/Sheet.tsx).
import Constants from 'expo-constants';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Field } from '../organise/BoardSheets';
import { plural } from '../organise/data';
import { timeAgo } from '../sources';
import { claimCode, createLibrary, makePairCode, type Pairing, typedUrl } from '../sync';
import { normalizeCode } from '../sync/engine';
import { font, radius, type as ty, useColors } from '../theme';
import { Press } from '../ui/Press';
import { Sheet } from '../ui/Sheet';

export const deviceName = () => Constants.deviceName ?? 'Android phone';
const message = (e: unknown) => (e instanceof Error && e.message) || 'Something went wrong';

/** "just now", "5m ago", "3 Nov". */
export function ago(t: number, now = Date.now()) {
  const a = timeAgo(t, now);
  return a === 'now' ? 'just now' : /\d[mhd]$/.test(a) ? `${a} ago` : a;
}

/** "Synced · just now", "Synced · 5m ago", "Not synced". */
export function syncLine(p: Extract<Pairing, { state: 'paired' }>, now = Date.now()) {
  if (p.error) return 'Not synced';
  return p.lastSync ? `Synced · ${ago(p.lastSync, now)}` : 'Syncing';
}

/** DESIGN.md "Pairing code": eight JetBrains Mono boxes in two groups of four. Editable when given onChange. */
export function CodeBoxes({ value, onChange }: { value: string; onChange?: (v: string) => void }) {
  const c = useColors();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focus, setFocus] = useState(false);
  const box = (i: number) => (
    <View
      key={i}
      style={[styles.box, { backgroundColor: c.sunken, borderColor: onChange && focus && i === Math.min(value.length, 7) ? c.accent : 'transparent' }]}
    >
      <Text style={[styles.boxChar, { color: c.textPrimary }]}>{value[i] ?? ''}</Text>
    </View>
  );
  const boxes = (
    <View style={styles.code} pointerEvents="none">
      <View style={styles.group}>{[0, 1, 2, 3].map(box)}</View>
      <View style={styles.group}>{[4, 5, 6, 7].map(box)}</View>
    </View>
  );
  if (!onChange) {
    return <View accessible accessibilityLabel={`Code ${value.split('').join(' ')}`}>{boxes}</View>;
  }
  // One real input laid over the boxes: typing, deleting and pasting "ABCD-EFGH" all work natively.
  return (
    <Pressable onPress={() => input.current?.focus()}>
      {boxes}
      <TextInput
        ref={input}
        value={value}
        onChangeText={(t) => onChange(normalizeCode(t))}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        caretHidden
        accessibilityLabel="Pairing code, 8 characters"
        style={[StyleSheet.absoluteFill, { opacity: 0 }]}
      />
    </Pressable>
  );
}

function Label({ children }: { children: string }) {
  const c = useColors();
  return <Text style={[ty.labelStrong, { color: c.textSecondary }]}>{children}</Text>;
}

/** Unpaired: the library URL and a code from a paired device, or start the library here. */
export function PairSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const [url, setUrl] = useState(typedUrl);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'pair' | 'create' | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (visible) { setUrl(typedUrl()); setCode(''); setError(null); } }, [visible]);

  const run = async (what: 'pair' | 'create') => {
    setBusy(what);
    setError(null);
    try {
      if (what === 'pair') await claimCode(url, code, deviceName());
      else await createLibrary(url, deviceName());
      onClose();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  };
  const hasUrl = url.trim().length > 0;

  return (
    <Sheet visible={visible} onClose={onClose} title="Pair with a library">
      <View style={{ gap: 6 }}>
        <Label>Library URL</Label>
        <Field
          value={url}
          onChangeText={setUrl}
          placeholder="http://192.168.1.20:8787"
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus={!url}
          returnKeyType="next"
          accessibilityLabel="Library URL"
        />
      </View>
      <View style={{ gap: 6 }}>
        <Label>Code from a paired device</Label>
        <CodeBoxes value={code} onChange={setCode} />
      </View>
      {error ? <Text style={[ty.body, { color: c.textPrimary }]}>{error}</Text> : null}
      <View style={{ gap: 4 }}>
        <Button full label={busy === 'pair' ? 'Pairing…' : 'Pair'} disabled={!hasUrl || code.length < 8 || !!busy} onPress={() => run('pair')} />
        <Press
          onPress={() => run('create')}
          disabled={!hasUrl || !!busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: !hasUrl || !!busy }}
          style={[styles.quiet, { opacity: !hasUrl || busy ? 0.4 : 1 }]}
        >
          <Text style={[ty.cardTitle, { color: c.textSecondary }]}>{busy === 'create' ? 'Creating…' : 'Create a library here'}</Text>
        </Press>
      </View>
    </Sheet>
  );
}

/** Paired: a fresh single-use code for another device, with the URL it needs. */
export function CodeSheet({ visible, baseUrl, onClose }: { visible: boolean; baseUrl: string; onClose: () => void }) {
  const c = useColors();
  const [res, setRes] = useState<{ code: string; expiresAt: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const load = () => {
    setRes(null);
    setError(null);
    makePairCode().then(setRes, (e) => setError(message(e)));
  };
  useEffect(() => {
    if (!visible) return;
    load();
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, [visible]);

  const left = res ? Math.ceil((res.expiresAt - now) / 60_000) : 0;
  const status = error ?? (!res ? 'Getting a code…' : left > 0 ? `Single use · expires in ${plural(left, 'minute')}` : 'Expired');

  return (
    <Sheet visible={visible} onClose={onClose} title="Pair a device">
      <View style={{ gap: 6 }}>
        <Label>Library URL</Label>
        <Text selectable style={[ty.body, { color: c.textPrimary }]}>{baseUrl}</Text>
      </View>
      <View style={{ gap: 8 }}>
        <Label>Code</Label>
        <CodeBoxes value={res ? normalizeCode(res.code) : ''} />
        <Text style={[ty.label, { color: c.textSecondary }]}>{status}</Text>
      </View>
      {error || (res && left <= 0) ? <Button full label="New code" onPress={load} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  code: { flexDirection: 'row', gap: 16 },
  group: { flex: 1, flexDirection: 'row', gap: 6 },
  box: { flex: 1, height: 52, borderRadius: radius.input, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  boxChar: { fontFamily: font.mono, fontSize: 22, lineHeight: 28, includeFontPadding: false },
  quiet: { height: 48, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
});
