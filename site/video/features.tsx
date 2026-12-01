// The feature videos: the real web app (0.4.17) filmed frame by frame by brag-output/work/film.mjs into
// cap/<name>/, shown in a window under a caption that changes with the story.
import { B, rise, type Scene, type Video } from './player'
import { MacHero, Outro, PhoneShare, Words } from './intro'

/** One filmed take: frame i of cap/<name>/ at local time t. */
const Take = ({ name, n, t, at = 0 }: { name: string; n: number; t: number; at?: number }) => {
  const i = Math.max(0, Math.min(n - 1, Math.floor((t - at) * 30)))
  return <img className="vtake" src={`/video/cap/${name}/${String(i).padStart(4, '0')}.jpg`} alt="" />
}

/** The caption whose time has come, rising in; the one before steps out. */
const Captions = ({ t, lines }: { t: number; lines: [number, string][] }) => {
  const k = lines.reduce((a, [at], i) => (t >= at ? i : a), 0)
  const [at, text] = lines[k]
  return <div className="vcap" key={k}><Words text={text} t={t} t0={at + 0.05} className="vh2" /></div>
}

const beatsFor = (frames: number, tail = 0) => Math.ceil((frames / 30 + tail) / B)

/** A take in the app window with captions over it. */
const film = (name: string, frames: number, lines: [number, string][]): Scene => ({
  beats: beatsFor(frames),
  render: (t) => <><Captions t={t} lines={lines} /><div className="vwin" style={rise(t, 0, 20)}><Take name={name} n={frames} t={t} /></div></>,
})
const end = (line: string): Scene => ({ beats: 5, render: (t) => <Outro t={t} line={line} /> })

// Frame counts come from film.mjs's output (cap/<name>/).
export const F = { boards: 329, shared: 198, join: 239, activity: 267, macapp: 555 }

export const boards: Video = { scenes: [
  film('boards', F.boards, [[0, 'Pick a few saves.'], [3.6, 'Put them on a board.'], [8.0, 'Boards are yours to make.']]),
  end('Boards, on phone, Mac and web.'),
] }

export const shared: Video = { scenes: [
  film('shared', F.shared, [[0, 'A board you share with friends.'], [2.4, 'Send them a link.']]),
  film('join', F.join, [[0, 'They join with just a name.'], [5.0, 'Every card says who added it.']]),
  end('Shared boards. No account.'),
] }

export const activity: Video = { scenes: [
  film('activity', F.activity, [[0, 'A friend adds to your board.'], [1.6, 'The bell lights up.'], [3.3, 'Activity shows who added what.']]),
  end('Know when friends add.'),
] }

export const macapp: Video = { scenes: [
  film('macapp', F.macapp, [[0, 'A sidebar that folds away.'], [5.2, '⌘K searches everything.'], [8.0, 'Float any card above your work.']]),
  end('Stash for Mac.'),
] }

export const share: Video = { scenes: [
  { beats: 12, render: (t) => <>
    <div className="vabs" style={{ left: 64, top: 190, width: 360 }}><Words text={'Share from\nany app.'} t={t} t0={0.15} className="vh2" /><p className="vsub" style={rise(t, 0.5, 10)}>Saved before you pick a board.</p></div>
    <div className="vbox" data-ss-fill style={{ left: 470, top: 12, width: 386, height: 528 }}><div className="slot-box"><PhoneShare /></div></div>
  </> },
  { beats: 11, render: (t) => <>
    <div className="vabs" style={{ left: 64, top: 40 }}><Words text="And it's on your Mac." t={t} t0={0.1} className="vh2" /></div>
    <div className="vbox" data-ss-fill style={{ left: 40, top: 111, width: 880, height: 429 }}><div className="slot-box"><MacHero /></div></div>
  </> },
  end('Save from anywhere.'),
] }

// What's new clips (app/assets/whatsnew): one feature each, no end card, played muted on a loop.
export const wnMeaning: Video = { scenes: [film('meaning', 233, [[0, 'Type what you remember.'], [4.3, 'The closest come first, with why.']])] }
export const wnActivity: Video = { scenes: [film('activity2', 264, [[0, 'Activity, board by board.'], [4.2, 'Who added what, at a glance.']])] }
export const wnCommand: Video = { scenes: [film('meaning', 118, [[0, '⌘K jumps anywhere.'], [2.4, 'And finds the closest saves as you type.']])] }
