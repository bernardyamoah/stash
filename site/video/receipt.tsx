// Android's own share sheet for the videos; the Receipt sheet itself lives in ../src/sheet.tsx.
import { BrandMark } from '../src/kit'
import { Stagger } from '../src/marks'
export { R0, Receipt, type R } from '../src/sheet'

/** Android's own share sheet over the TikTok, with Stash in the app row. */
export function SystemShare({ up }: { up: boolean }) {
  return (
    <div className="system-share" data-up={up || undefined}>
      <span className="qsheet-handle" />
      <div className="system-share-title">Share</div>
      <div className="system-share-link"><img src="/img/notebook.webp" alt="" /><div><b>Spacing rules I keep coming back to</b><span>tiktok.com</span></div></div>
      <div className="system-share-apps">
        <span data-target="share-stash"><i className="app-icon stash"><Stagger size={30} /></i>Stash</span>
        <span><i className="app-icon"><BrandMark brand="gmail" size={26} tile={false} /></i>Gmail</span>
        <span><i className="app-icon"><BrandMark brand="slack" size={26} tile={false} /></i>Slack</span>
        <span><i className="app-icon"><BrandMark brand="google-drive" size={26} tile={false} /></i>Drive</span>
      </div>
    </div>
  )
}
