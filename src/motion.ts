const easing = 'cubic-bezier(0.25, 0.7, 0.3, 1)'

/** The one speed of everything that opens or closes, or none if the phone asks for less motion. */
export const motion = (): KeyframeAnimationOptions => ({
  duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220,
  easing,
  fill: 'forwards',
})

/** Scrolls just far enough to show something that opened off screen. */
export const bringIntoView = (element: HTMLElement | null) =>
  element?.scrollIntoView({ block: 'nearest', behavior: motion().duration ? 'smooth' : 'instant' })
