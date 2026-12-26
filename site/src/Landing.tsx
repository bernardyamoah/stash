// The landing page (stash.pen W01, W02; copy in design-pass/website/COPY.md).
import { Cloud, Globe, QrCode, Smartphone } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { ArticleCard, CodeCard, IMG, ImageCard, LinkCard, NoteCard, PostCard, QuoteCard, SRC, VideoCard } from './cards'
import { ClipboardTileStill, MenuBarStill, PairStill, TextSelectStill } from './demos/Stills'
import { useReveal } from './reveal'
import { Watch } from './Watch'
import { Footer, Nav } from './layout'
import { Android, Apple, Chrome, Dribbble, GitHub, Instagram, Medium, TikTok, Windows, X, YouTube } from './marks'
import { PLATFORMS, PlatformTable } from './platforms'
import { RELEASES, REPO, WORKER_SETUP, assetUrl, usePlatform } from './release'

const HeroDemo = lazy(() => import('./demos/Hero'))
const ProblemDemo = lazy(() => import('./demos/Problem'))
const ShareDemo = lazy(() => import('./demos/Capture').then((m) => ({ default: m.ShareDemo })))
const ExtensionDemo = lazy(() => import('./demos/Capture').then((m) => ({ default: m.ExtensionDemo })))
const DropDemo = lazy(() => import('./demos/Capture').then((m) => ({ default: m.DropDemo })))

/** A fixed-size slot for an animated panel: the page reserves its box (no layout shift) and the stage
 *  mounts in the browser. `label` says what it shows, for screen readers. */
function Slot({ name, label, children }: { name: string; label: string; children: ReactNode }) {
  const [on, setOn] = useState(false)
  useEffect(() => setOn(true), [])
  return (
    <div className={`slot slot-${name}`} role="img" aria-label={label}>
      <div className="slot-box" aria-hidden>{on ? <Suspense fallback={null}>{children}</Suspense> : null}</div>
    </div>
  )
}

const HERO_BUTTON = {
  mac: { label: 'Download for Mac', icon: <Apple size={18} />, href: assetUrl('mac') },
  windows: { label: 'Download for Windows', icon: <Windows size={16} />, href: assetUrl('msi') },
  android: { label: 'Download for Android', icon: <Android size={18} />, href: assetUrl('apk') },
}

function Hero() {
  const platform = usePlatform()
  const b = HERO_BUTTON[platform]
  return (
    <section className="hero">
      <div className="wrap hero-copy">
        <h1 data-load style={{ '--d': '0ms' } as CSSProperties}>A pinboard for <br />everything you save.</h1>
        <p className="lead" data-load style={{ '--d': '90ms' } as CSSProperties}>Share a TikTok, copy a line, drop a screenshot. Each becomes a card.</p>
        <a className="btn btn-ink btn-lg" data-load style={{ '--d': '170ms' } as CSSProperties} href={b.href}><span className="btn-mark">{b.icon}</span>{b.label}</a>
        <div className="hero-links" data-load style={{ '--d': '230ms' } as CSSProperties}>
          {platform !== 'mac' ? <a href="/download/#mac"><Apple size={15} />Mac</a> : null}
          {platform !== 'android' ? <a href="/download/#android"><Android size={16} />Android</a> : null}
          {platform !== 'windows' ? <a href="/download/#windows"><Windows size={13} />Windows</a> : null}
          <a href="/download/#chrome"><Chrome size={15} /><span className="long">Chrome extension</span><span className="short">Chrome</span></a>
          <a href="/app/"><Globe size={15} strokeWidth={1.75} /><span className="long">Web app</span><span className="short">Web</span></a>
        </div>
      </div>
      <div className="wrap hero-visual" data-load style={{ '--d': '300ms' } as CSSProperties}>
        <Slot name="hero" label="The Stash Mac app showing a board of saved cards, with the phone's quick-save sheet saving a TikTok to the Motion board.">
          <HeroDemo />
        </Slot>
      </div>
    </section>
  )
}

function Traits() {
  return (
    <section className="wrap traits" data-enter-group>
      <div className="trait">
        <div className="trait-visual marks">
          <TikTok size={21} /><X size={19} /><Instagram size={20} /><YouTube size={21} /><Dribbble size={20} /><Medium size={22} />
        </div>
        <h3>Saves from anywhere</h3>
        <p>Share sheet, text selection, clipboard, the extension, or drag and drop.</p>
      </div>
      <div className="trait">
        <div className="trait-visual"><span className="fchip" data-on>Posts</span><span className="fchip">#onboarding</span><span className="fchip">#fintech</span></div>
        <h3>Sorts itself</h3>
        <p>Every save gets a type and tags. Boards are yours to make.</p>
      </div>
      <div className="trait">
        <div className="trait-visual code-boxes" aria-label="Code K 7 Q M 8 X P L">
          <span>{'K7QM'.split('').map((c) => <i key={c}>{c}</i>)}</span><span>{'8XPL'.split('').map((c) => <i key={c}>{c}</i>)}</span>
        </div>
        <h3>No account</h3>
        <p>Devices pair by QR or code, with no sign-up.</p>
      </div>
    </section>
  )
}

function Problem() {
  return (
    <section className="wrap section">
      <div className="panel problem" data-enter>
        <h2>Bookmarks in one app.<br />Screenshots in another.</h2>
        <div className="problem-fix">
          <h3>Stash puts them on one board.</h3>
          <p>Each save gets a type and tags, so search finds it by what it is.</p>
        </div>
        <Slot name="problem" label="Notes, Pinterest boards, X bookmarks, Photos, TikTok favourites, Instagram saved, Chrome tabs and screenshots each land on one Stash board as a card.">
          <ProblemDemo />
        </Slot>
      </div>
    </section>
  )
}

const KINDS: { card: ReactNode; title: string; line: string }[][] = [
  [
    { card: <ImageCard img={IMG.bangor} ratio="284 / 178" src={SRC.instagram()} />, title: 'Images', line: 'Screenshots, photos and shots, kept at their own shape.' },
    { card: <QuoteCard text="Good defaults beat good settings. Most people never open the preferences screen." src={SRC.chrome()} />, title: 'Quotes', line: 'Copied text keeps the page it came from.' },
  ],
  [
    { card: <VideoCard img={IMG.desk} ratio="284 / 316" title="3 spacing rules every interface needs" src={SRC.tiktok()} length="0:48" />, title: 'Videos', line: 'TikToks, Reels and YouTube, with the thumbnail and length.' },
    { card: <CodeCard lang="CSS" code={'.card:active {\n  scale: 0.97;\n  transition: scale\n    160ms ease-out;\n}'} src={SRC.github()} />, title: 'Code', line: 'Snippets in a monospace block, with the language.' },
  ],
  [
    { card: <PostCard name="Mara Okafor" handle="@maraokafor" text="Stop designing empty states last. They are the first screen every new user sees." img={IMG.food} src={SRC.x()} />, title: 'X posts', line: 'The author, the text and the first image or clip.' },
    { card: <NoteCard text="Use this gradient for the paywall hero, peach to lilac" time="5h" />, title: 'Notes', line: 'Your own words, written straight into Stash.' },
  ],
  [
    { card: <ArticleCard img={IMG.tv} title="The Case for Quieter Interfaces" src={SRC.ux()} />, title: 'Articles', line: 'Title, site and read time. Opens in a clean reader.' },
    { card: <LinkCard title="Hick's law and the cost of choice" src={SRC.medium()} />, title: 'Links', line: 'Any other link keeps its title, site and favicon.' },
  ],
]

function Kinds() {
  return (
    <section className="wrap section">
      <div className="section-head" data-enter-group>
        <h2>Save nearly anything.</h2>
        <p className="lead">Each kind gets a card that fits it. Nothing is cropped to a square.</p>
      </div>
      <div className="kinds" data-enter-group>
        {KINDS.map((col, i) => (
          <div key={i} className="kinds-col">
            {col.map((k) => (
              <div key={k.title} className="kind">
                {k.card}
                <div className="kind-text"><h3>{k.title}</h3><p>{k.line}</p></div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

function Panel({ title, line, children, className, keys }: { title: string; line: string; children: ReactNode; className?: string; keys?: ReactNode }) {
  return (
    <div className={`panel cap ${className ?? ''}`}>
      <div className="cap-text">
        <h3>{title}</h3>
        {keys}
        <p>{line}</p>
      </div>
      <div className="cap-visual">{children}</div>
    </div>
  )
}

const Keys = () => (
  <div className="keys"><kbd>⌥</kbd><kbd>⇧</kbd><kbd>S</kbd><span>saves the page, no popup</span></div>
)

function Capture() {
  return (
    <section className="wrap section capture" id="capture">
      <div className="section-head" data-enter-group>
        <h2>Save from where you are.</h2>
        <p className="lead">Stash saves first and asks later. Boards, tags and notes can wait.</p>
      </div>
      <div className="bento" data-enter-group>
        <Panel className="cap-share" title="Share sheet" line="Share from TikTok, X or any app. It saves before the sheet opens.">
          <Slot name="share" label="Sharing a TikTok to Stash: the quick-save sheet says Saved and files it on the Motion board."><ShareDemo /></Slot>
        </Panel>
        <Panel className="cap-ext" title="Chrome extension" keys={<Keys />} line="One click saves the page. Right-click saves an image, a link or a selection.">
          <Slot name="ext" label="The Stash extension's popup over an article: Saved, with its tags, being added to the Onboarding board."><ExtensionDemo /></Slot>
        </Panel>
        <Panel className="cap-third" title="Text selection" line="Select a line in any app and tap Save to Stash. It keeps it as a quote."><TextSelectStill /></Panel>
        <Panel className="cap-third" title="Clipboard tile" line="Copy something on Android, then tap Save clipboard in Quick Settings."><ClipboardTileStill /></Panel>
        <Panel className="cap-third" title="Mac menu bar" line="Copy on your Mac and it lands in Clipboard, with the page it came from."><MenuBarStill /></Panel>
        <Panel className="cap-drop" title="Screenshots and files" line="Drag a screenshot onto the Mac app, or share it from your phone's gallery.">
          <Slot name="drop" label="Dragging three screenshots onto the Stash Mac app: Drop to save."><DropDemo /></Slot>
        </Panel>
      </div>
    </section>
  )
}

function Pairing() {
  return (
    <section className="wrap section pairing" data-enter-group>
      <div className="panel pair-panel"><PairStill /></div>
      <div className="pair-copy">
        <h2>No account.<br />Pair with a code.</h2>
        <ul className="rows">
          <li><span className="row-icon"><QrCode size={18} strokeWidth={1.75} /></span><div><h3>Pair once</h3><p>The Mac app shows a QR code. Your phone scans it, and the extension takes the 8-character code.</p></div></li>
          <li><span className="row-icon"><Cloud size={18} strokeWidth={1.75} /></span><div><h3>Sync, or your own server</h3><p>Items and boards sync through Stash's server, or a Cloudflare Worker on your own account.</p></div></li>
          <li><span className="row-icon"><Smartphone size={18} strokeWidth={1.75} /></span><div><h3>Or no sync</h3><p>The phone works on its own if you never set one up.</p></div></li>
        </ul>
      </div>
    </section>
  )
}

const REPO_INDEX: [string, string][] = [
  ['app/', 'Android app and the web app, built with Expo'],
  ['desktop/', 'Mac and Windows apps, built with Tauri'],
  ['extension/', 'Chrome extension, Manifest V3'],
  ['worker/', 'The sync backend, a Cloudflare Worker'],
]

function OpenSource() {
  return (
    <section className="wrap section oss" data-enter-group>
      <div>
        <h2>Open source,<br />MIT licence.</h2>
        <p className="lead">Read the code, change it, run your own copy.</p>
        <pre className="terminal"><code>{'git clone https://github.com/bernardyamoah/stash\ncd stash/worker\nnpm install\nnpx wrangler deploy'}</code></pre>
        <a className="quiet-link" href={WORKER_SETUP}>Full Worker setup on GitHub</a>
      </div>
      <div className="repo">
        <a className="repo-head" href={REPO}><GitHub size={18} />github.com/bernardyamoah/stash</a>
        {REPO_INDEX.map(([dir, what]) => <div key={dir} className="repo-row"><code>{dir}</code><span>{what}</span></div>)}
      </div>
    </section>
  )
}

function GetStash() {
  return (
    <section className="wrap section" id="get">
      <div className="section-head get-head" data-enter-group>
        <div><h2>Get Stash.</h2><p className="lead">Free on every platform. Every build comes from GitHub Releases.</p></div>
        <a className="quiet-link" href={RELEASES}><GitHub size={16} />All releases</a>
      </div>
      <PlatformTable platforms={PLATFORMS} />
    </section>
  )
}

const FAQ: [string, string][] = [
  ['Do I need an account?', "No. There's no sign-up. Devices pair once, with a QR code or an 8-character code."],
  ['Where do my saves live?', "On your devices. If you sync, a copy is also kept on Stash's server, which its maker runs on Cloudflare. Choose Use your own server when you set up, and that copy goes to your own Cloudflare account instead."],
  ['Does anything go to a third party?', "Yes, some things. The downloads from GitHub send anonymous usage counts and crash reports to PostHog, never what you save. Turn that off in Settings, under Share anonymous usage. If you sync through Stash's server, it may send a save to TypeSafe to pick its type and tags, and Cloudflare's AI describes pictures for search."],
  ['What if I delete something by mistake?', 'It goes to Trash and stays there for 30 days. Restore it any time before then.'],
  ['Is it really free?', 'Yes. Stash is open source under the MIT licence. Download a release or build it yourself.'],
  ['Which devices does it run on?', "Android, Mac with Apple silicon, Windows, any browser through the web app, and Chrome, Arc, Edge or Brave through the extension. iPhone isn't out yet."],
]

function Questions() {
  return (
    <section className="wrap section faq">
      <div data-enter><h2>Questions.</h2><p className="lead">Privacy first, since it's your stuff.</p></div>
      <dl data-enter-group>{FAQ.map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
    </section>
  )
}

export default function Landing() {
  useReveal()
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Traits />
        <Watch />
        <Problem />
        <Kinds />
        <Capture />
        <Pairing />
        <OpenSource />
        <GetStash />
        <Questions />
      </main>
      <Footer />
    </>
  )
}
