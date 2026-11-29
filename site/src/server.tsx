// Prerender: scripts/prerender.mjs renders each page to HTML at build time, so the copy is in the
// page before any script runs. The animated panels mount in the browser only (Landing's Slot).
import { renderToString } from 'react-dom/server'
import DownloadPage from './Download'
import Landing from './Landing'

export const render = (page: 'landing' | 'download') => renderToString(page === 'landing' ? <Landing /> : <DownloadPage />)
