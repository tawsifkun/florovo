import type { TownLook } from '../../shared/newyear'

/**
 * The colour of each night at the top and the bottom of the screen, and the ink that reads on it. The page paints the same
 * behind the canvas while the town loads. No three.js in here, so the first paint doesn't wait for it.
 */
export const NIGHTS: Record<TownLook['sky'], { top: string; bottom: string; ink: string }> = {
  clear: { top: '#0a1330', bottom: '#2b4474', ink: '#f6f0e2' },
  moon: { top: '#0d1a3c', bottom: '#38568a', ink: '#f6f0e2' },
  aurora: { top: '#071326', bottom: '#1b4257', ink: '#f6f0e2' },
  snowfall: { top: '#1c2845', bottom: '#465a80', ink: '#f6f0e2' },
  ember: { top: '#0b1432', bottom: '#3b2b2c', ink: '#f6f0e2' },
}
