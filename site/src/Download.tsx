// /download (stash.pen W03).
import { NotebookText } from 'lucide-react'
import { useReveal } from './reveal'
import { Footer, Nav } from './layout'
import { GitHub } from './marks'
import { PlatformList } from './platforms'
import { RELEASES, WORKER_SETUP, useRelease } from './release'

export default function DownloadPage() {
  useReveal()
  const release = useRelease()
  return (
    <>
      <Nav />
      <main className="wrap dl">
        <header className="dl-head" data-enter-group>
          <div>
            <h1>Download Stash.</h1>
            <p className="lead">{release ? `Version ${release.version}, downloaded ${release.downloads.toLocaleString('en')} times. ` : ''}Free and open source. Every file comes from GitHub Releases.</p>
          </div>
          <div className="dl-links">
            <a className="quiet-link" href={release?.url ?? `${RELEASES}/latest`}><NotebookText size={16} strokeWidth={1.75} />Release notes</a>
            <a className="quiet-link" href={RELEASES}><GitHub size={16} />All releases</a>
          </div>
        </header>
        <PlatformList />
        <div className="after" data-enter-group>
          <section>
            <h2>Pair your devices</h2>
            <p>Open Settings, then Devices, on the Mac app. Scan the QR code with your phone, or type the 8-character code into the extension.</p>
            <a href="/app/">Open the web app</a>
          </section>
          <section>
            <h2>Run your own sync</h2>
            <p>Devices sync through Stash's server unless you deploy the Cloudflare Worker to your own account. The phone also works without sync.</p>
            <a href={WORKER_SETUP}>Worker setup on GitHub</a>
          </section>
        </div>
      </main>
      <Footer />
    </>
  )
}
