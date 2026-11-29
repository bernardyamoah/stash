// A2/A3 in stash.pen "Update variants · phone": the first Settings row while a newer release exists.
// Install downloads the APK in the row, then hands it to Android's installer, which updates in place
// (same release key) and asks once to allow installs from Stash.
import { File, Paths } from 'expo-file-system';
import { CircleArrowDown } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useColors } from '../theme';
import { ListDivider, ListRow } from '../ui/m3/List';
import { TextButton } from '../ui/m3/TextButton';
import { snack } from '../ui/Snackbar';
import type { Update } from './release';
import { setUpdateProgress, useUpdate } from './store';

export const APK = 'Stash-android.apk';

async function installApk(u: Update) {
  const file = new File(Paths.cache, `Stash-${u.version}.apk`);
  // Keep only this version's download: an older one is 50 MB of nothing.
  for (const f of Paths.cache.list()) if (f instanceof File && /^Stash-.+\.apk$/.test(f.name) && f.name !== file.name) f.delete();
  setUpdateProgress(0);
  try {
    if (!file.exists || file.size !== u.size) {
      await File.downloadFileAsync(u.url, file, {
        idempotent: true,
        onProgress: ({ bytesWritten, totalBytes }) => setUpdateProgress(bytesWritten / (totalBytes > 0 ? totalBytes : u.size)),
      });
    }
    await file.preview({ mimeType: 'application/vnd.android.package-archive' });
  } finally {
    setUpdateProgress(null);
  }
}

export function UpdateRow() {
  const c = useColors();
  const { update, progress, installed } = useUpdate();
  if (!update) return null;
  const install = () => installApk(update).catch(() => snack({ text: "Couldn't download the update" }));
  return (
    <>
      <ListRow
        leading={<CircleArrowDown size={20} color={c.textPrimary} strokeWidth={1.75} />}
        title={`Stash ${update.version}`}
        supporting={progress === null ? `Installed ${installed}` : `Downloading · ${Math.round(progress * 100)}%`}
        trailing={progress === null ? <TextButton label="Install" tone="primary" onPress={install} /> : undefined}
      />
      {progress !== null ? (
        <View style={styles.bar}>
          <View style={[styles.track, { backgroundColor: c.border }]}>
            <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: c.accent }]} />
          </View>
        </View>
      ) : null}
      <ListDivider />
    </>
  );
}

const styles = StyleSheet.create({
  bar: { paddingLeft: 52, paddingRight: 16, paddingBottom: 8, marginTop: -8 },
  track: { height: 3, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 3, borderRadius: 2 },
});
