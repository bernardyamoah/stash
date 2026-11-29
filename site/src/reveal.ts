import { useEffect } from 'react'

/** Blur-fade entrances (index.css, Entrances): each [data-enter] or [data-enter-group] comes in once,
 *  when its top passes 80% of the viewport. The hero runs on load in CSS, not here. */
export function useReveal() {
  useEffect(reveal, [])
}

function reveal() {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.setAttribute('data-in', ''); io.unobserve(e.target) }
  }, { rootMargin: '0px 0px -20% 0px' })
  document.querySelectorAll('[data-enter],[data-enter-group]').forEach((el) => io.observe(el))
  return () => io.disconnect()
}
