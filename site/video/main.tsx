// Dev-only page for the demo videos (not in the site build): /video/?v=intro plays one, ?rec puts it on the
// virtual clock for scripts/record-video.mjs. The page is 960 × 540, filmed at 2x for 1920 × 1080.
import './clock-first'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import './video.css'
import { Player } from './player'
import { VIDEOS } from './videos'

const q = new URLSearchParams(location.search)
const v = q.get('v') ?? 'intro'
if (q.has('nocap')) document.documentElement.classList.add('nocap') // a caption-free still, for the site's poster
if (VIDEOS[v].vertical) document.documentElement.classList.add('vert') // 540 × 960, filmed at 2x for 1080 × 1920
createRoot(document.getElementById('root')!).render(<Player video={VIDEOS[v]} />)
