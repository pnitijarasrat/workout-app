import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { motion } from '../motion'

/** Unfolds its content when opened, and folds it away before removing it. */
export function Unfold({ open, children }: { open: boolean; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  const animation = useRef<Animation | null>(null)
  const wasOpen = useRef(open)
  const [rendered, setRendered] = useState(open)
  if (open && !rendered) setRendered(true)

  useLayoutEffect(() => {
    if (open === wasOpen.current) return
    // Halfway, if it was still moving.
    const from = wasOpen.current || animation.current ? panel.current!.offsetHeight : 0
    wasOpen.current = open
    animation.current?.cancel()
    const to = open ? panel.current!.offsetHeight : 0
    const current = panel.current!.animate({ height: [`${from}px`, `${to}px`] }, motion())
    animation.current = current
    current.onfinish = () => {
      // Open content can grow, so only a closed panel keeps its set height.
      if (open) {
        current.cancel()
        animation.current = null
      } else setRendered(false)
    }
  }, [open])

  return (
    <div ref={panel} className="unfold" inert={!open} aria-hidden={!open}>
      {rendered && children}
    </div>
  )
}
