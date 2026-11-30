// "Watch it work" (stash.pen, W01 · Watch it work): one player and six chapters below it. The films are
// recorded from the app (copy/brag-output-*/work) into public/films; nothing loads until Play.
import { Play } from 'lucide-react'
import { useRef, useState } from 'react'

const FILMS = [
  { id: 'intro', label: 'Intro', length: '0:23' },
  { id: 'share', label: 'Share sheet', length: '0:15' },
  { id: 'boards', label: 'Boards', length: '0:14' },
  { id: 'shared', label: 'Shared boards', length: '0:18' },
  { id: 'activity', label: 'Activity', length: '0:12' },
  { id: 'macapp', label: 'Mac app', length: '0:21' },
]

export function Watch() {
  const [on, setOn] = useState(0)
  const [playing, setPlaying] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const film = FILMS[on]
  const play = (i: number) => {
    setOn(i)
    setPlaying(true)
    // The src changes with `on`; play once React has swapped it in.
    requestAnimationFrame(() => video.current?.play().catch(() => {}))
  }
  return (
    <section className="wrap section watch" id="watch">
      <div className="section-head" data-enter-group>
        <h2>Watch it work.</h2>
        <p className="lead">Each one under half a minute, filmed in the app.</p>
      </div>
      <div className="watch-player" data-enter>
        <video
          ref={video}
          key={film.id}
          src={`/films/${film.id}.mp4`}
          poster={`/films/${film.id}.webp`}
          preload="none"
          playsInline
          controls={playing}
          aria-label={`${film.label}, ${film.length}`}
          onEnded={() => setPlaying(false)}
        />
        {playing ? null : (
          <button className="watch-play" onClick={() => play(on)}>
            <Play size={18} fill="currentColor" strokeWidth={0} />Play<span>{film.length}</span>
          </button>
        )}
      </div>
      <div className="watch-chapters" data-enter-group>
        {FILMS.map((f, i) => (
          <button key={f.id} className="watch-chapter" aria-pressed={i === on} onClick={() => play(i)}>
            <img src={`/films/${f.id}.webp`} alt="" width={640} height={360} loading="lazy" decoding="async" />
            <span className="watch-label"><b>{f.label}</b><span>{f.length}</span></span>
          </button>
        ))}
      </div>
    </section>
  )
}
