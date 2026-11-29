// Mounts a page: hydrates the prerendered HTML (npm run build), or renders fresh in `vite dev`.
import { StrictMode, type ComponentType } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'

export function mount(Page: ComponentType) {
  const root = document.getElementById('root')!
  const app = <StrictMode><Page /></StrictMode>
  if (root.hasChildNodes()) hydrateRoot(root, app)
  else createRoot(root).render(app)
}
