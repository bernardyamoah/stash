// Copied from style-kit (registry/ui/toast.tsx, a personal UI kit): the kit's toast is Sileo, used as-is.
'use client'

import type { ReactNode } from 'react'
import { Toaster as Sileo, sileo } from 'sileo'
import type { SileoPosition } from 'sileo'
import './toast.css'

// The kit's toast is Sileo (github.com/hiaaryan/sileo, MIT): physics-based,
// it grows into its description and settles back. toast.css paints it in the
// style's --toast-* tokens, so it follows data-style and data-mode.

type Action = { label: string; onClick: () => void }
type Opts = { description?: ReactNode; action?: Action; error?: boolean; duration?: number | null }

// toast('Saved') for the common case; toast.success / error / warning / info /
// action / promise / dismiss / clear are Sileo's own calls.
function show(message: string, { description, action, error, duration }: Opts = {}) {
  const opts = { title: message, description, duration, button: action && { title: action.label, onClick: action.onClick } }
  if (error) return sileo.error(opts)
  return action ? sileo.action(opts) : sileo.success(opts)
}

export const toast = Object.assign(show, sileo)
export const useToast = () => toast

export function Toaster({ children, position = 'bottom-center' }: { children?: ReactNode; position?: SileoPosition }) {
  return (
    <Sileo position={position} options={{ duration: 4000 }}>
      {children}
    </Sileo>
  )
}
