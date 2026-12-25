/**
 * Whether the app was opened from the Home Screen, rather than in Safari. The
 * two store data apart, so nothing should be entered in Safari.
 */
export const isInstalled = (): boolean =>
  // Only Safari on the iPhone has `standalone`.
  (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches
