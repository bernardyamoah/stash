// Plays a video: scenes on a beat grid, each mounted only while it is on, so its stage script starts on its cut.
import { useEffect, useState, type ReactNode } from 'react'

export const BPM = 110
export const B = 60 / BPM
export type Scene = { beats: number; render: (t: number) => ReactNode }
export type Video = { scenes: Scene[]; vertical?: boolean }

const clamp = (x: number) => Math.max(0, Math.min(1, x))
export const lin = (a: number, b: number, t: number) => clamp((t - a) / (b - a))
export const out = (x: number) => 1 - Math.pow(1 - clamp(x), 4)
/** Rise and fade in from t0 over 0.6s. */
export const rise = (t: number, t0: number, dy = 16) => {
  const p = out(lin(t0, t0 + 0.6, t))
  return { opacity: p, transform: `translateY(${(1 - p) * dy}px)` }
}

const T0 = performance.now()
export const starts = (v: Video) => v.scenes.reduce<number[]>((a, s, i) => [...a, i ? a[i - 1] + v.scenes[i - 1].beats : 0], [])
export const duration = (v: Video) => v.scenes.reduce((n, s) => n + s.beats, 0) * B

export function Player({ video }: { video: Video }) {
  const [t, setT] = useState(0)
  useEffect(() => {
    let id = 0
    const tick = () => { setT((performance.now() - T0) / 1000); id = requestAnimationFrame(tick) }
    id = requestAnimationFrame(tick)
    ;(window as any).DURATION = duration(video)
    ;(window as any).BEATS = video.scenes.map((s) => s.beats)
    return () => cancelAnimationFrame(id)
  }, [video])
  const at = starts(video)
  const last = video.scenes.length - 1
  return (
    <div className="vframe">
      {video.scenes.map((s, i) => {
        const a = at[i] * B, b = a + s.beats * B
        if (t < a || t >= b) return null
        const fin = i === 0 ? 1 : out(lin(a, a + 0.3, t)), fout = i === last ? 1 : 1 - lin(b - 0.22, b, t)
        return <div key={i} className="vscene" style={{ opacity: Math.min(fin, fout) }}>{s.render(t - a)}</div>
      })}
    </div>
  )
}
