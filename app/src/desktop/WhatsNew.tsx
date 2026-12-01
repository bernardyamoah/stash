// What's new (stash.pen "What's new variants · Mac and web", picked 30 Nov 2026).
// Mac: C · Rail button, opening B · One at a time. The gift button always sits in the rail; a cobalt dot marks it
// after an update until it's opened; the dialog steps through the release's notes, one picture each.
// Web: B · Its own page. It replaces the library once after an update; About › What's new opens it again.
import { Asset } from 'expo-asset';
import { Image } from 'expo-image';
import { ChevronLeft, Gift } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useColors } from '../theme';
import { useUpdate } from '../update/store';
import { compareVersions } from '../update/release';
import { RELEASES, type Release } from '../whatsnew/notes';
import { markSeen, releaseFor, useUnseen } from '../whatsnew/seen';
import { tauri } from './tauri';
import { Dialog, IconButton } from './ui';

/** The running build's version: the Mac shell's own (the web bundle's app.json can be stale), else the bundle's. */
export function useInstalled() {
  const { installed } = useUpdate();
  const [shell, setShell] = useState<string | null>(null);
  useEffect(() => { tauri?.app.getVersion().then(setShell, () => setShell(installed)); }, []);
  return tauri ? shell : installed;
}

/** Mac rail: always there for this build's notes; the dot shows while they're unseen. */
export function WhatsNewButton({ installed, onOpen }: { installed: string; onOpen: (r: Release) => void }) {
  const c = useColors();
  const unseen = useUnseen(installed);
  const release = unseen ?? releaseFor(installed);
  if (!release) return null;
  return (
    <IconButton side="right" label="What's new" onClick={() => { if (unseen) markSeen(unseen.version); onOpen(release); }}>
      <Gift size={20} color={c.textSecondary} strokeWidth={1.75} />
      {unseen ? <span className="dot rail-dot" style={{ background: c.accent }} /> : null}
    </IconButton>
  );
}

/** Web: true once, the first time this build runs with notes not yet seen. */
export function useShowPageOnce(installed: string | null) {
  const unseen = useUnseen(installed ?? '0.0.0');
  return installed && !tauri ? unseen : null;
}

/** A note's video: muted and looping, from the app's own assets (same origin, so the desktop's isolation allows it). */
function NoteVideo({ source }: { source: number }) {
  return <video src={Asset.fromModule(source).uri} autoPlay muted loop playsInline style={{ width: '100%', height: '100%', objectFit: 'contain' }} />;
}

export function WhatsNewDialog({ release, onClose }: { release: Release; onClose: () => void }) {
  const c = useColors();
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(true);
  const note = release.notes[i];
  const last = i === release.notes.length - 1;
  const Icon = note.icon;
  return (
    <Dialog title="What's new" showTitle={false} className="wn-dialog" open={open} onClose={onClose} actions={<>
      <span className="wn-dots" aria-label={`${i + 1} of ${release.notes.length}`}>
        {release.notes.map((n, k) => <i key={n.title} data-on={k === i} />)}
      </span>
      {last ? null : <button className="btn btn-quiet press" onClick={() => setOpen(false)}>Skip</button>}
      <button className="btn btn-primary press" autoFocus onClick={() => (last ? setOpen(false) : setI(i + 1))}>{last ? 'Done' : 'Next'}</button>
    </>}>
      <div className="wn-picture" key={`p${i}`}>
        {note.video ? <NoteVideo source={note.video} />
          : note.picture
          ? <Image source={c.bg === '#0D0D12' ? note.picture.dark : note.picture.light} style={{ width: '100%', height: '100%' }} contentFit="contain" />
          : <Icon size={40} color={c.textSecondary} strokeWidth={1.5} />}
      </div>
      <div className="wn-text" key={`t${i}`} aria-live="polite">
        <span className="label" style={{ fontSize: 13 }}>Stash {release.version}</span>
        <span className="title">{note.title}</span>
        <span>{note.line}</span>
      </div>
    </Dialog>
  );
}

/** Every release up to this build, newest first. */
export function WhatsNewPage({ installed, onBack }: { installed: string; onBack: () => void }) {
  const c = useColors();
  const releases = RELEASES.filter((r) => compareVersions(r.version, installed) <= 0);
  return (
    <div className="scroll">
      <div className="settings">
        <button className="backlink" onClick={onBack}><ChevronLeft size={16} color="currentColor" strokeWidth={1.75} />Library</button>
        <span className="display">What's new</span>
        {releases.map((r) => (
          <section key={r.version} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="wn-head">
              <span className="strong" style={{ fontSize: 15 }}>Stash {r.version}</span>
              <span className="label" style={{ fontSize: 13 }}>{r.date}</span>
              {r.version === installed ? <span className="wn-chip">Installed</span> : null}
            </span>
            <div className="group">
              {r.notes.map(({ title, line, icon: Icon, video }) => (
                <div key={title} className="srow wn-row">
                  <Icon size={16} color={c.textSecondary} strokeWidth={1.75} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span className="grow"><span className="strong" style={{ fontSize: 14 }}>{title}</span><span className="label" style={{ fontSize: 13 }}>{line}</span>
                    {video ? <span className="wn-video"><NoteVideo source={video} /></span> : null}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
