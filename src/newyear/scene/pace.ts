/** This many frames are looked at together, as one hiccup among them says nothing. When things are really bad, fewer will do. */
const LOOK = 24, FEW = 10
/** A frame is late when it takes this many times as long as it should. Screens round up to whole turns, so nothing lies in between. */
const LATE = 1.4
/** Every change of size costs a frame of its own, and the first ones after it say little. */
const REST = 250
/** After this long without trouble the town gets some of its pixels back. When that turns out to be too much, it waits longer and longer before the next try. */
const PATIENCE = [6000, 60_000, 300_000]

/**
 * Decides how many pixels the town is drawn with. A device that can't keep up loses pixels, quickly, and nothing else. It gets
 * them back when there is room. Pixels are never taken where that wouldn't help: a phone or laptop that saves power shows only
 * 30 frames a second, however little there is to draw.
 */
export function createPace(best: number, least: number) {
  let ratio = best
  /** The least time this screen lets pass between two frames. */
  let screen = 0
  let shortest = [Infinity, Infinity]
  const frames: number[] = []
  let since = 0, rest = 0
  /** Where the present run of trouble began: how large the picture was and how late the frames were. */
  let trouble: { ratio: number; late: number } | undefined
  /** The size to go back to if growing was a mistake. */
  let tried: number | undefined
  let failed = 0

  function become(next: number, now: number) {
    ratio = next
    rest = now + REST
    since = now
    frames.length = 0
    return true
  }

  return {
    get ratio() { return ratio },
    /** While there is nothing to draw yet, the time between two turns tells how fast this screen is. */
    idle(gap: number) {
      if (gap > 4) shortest = [gap, ...shortest].sort((a, b) => a - b).slice(0, 2)
    },
    /** A frame came `gap` ms after the last one and should have come after `want`. `grow`: this is a good moment to try a larger picture. True when the size has changed. */
    drew(gap: number, want: number, now: number, grow: boolean) {
      if (!screen) {
        screen = Number.isFinite(shortest[1]) ? shortest[1]! : 16
        rest = now + 400
        since = now
      }
      if (gap >= 200 || now < rest) return false
      frames.push(gap / Math.max(want, screen))
      if (frames.length < LOOK && !(frames.length === FEW && frames.every((f) => f > 2))) return false
      const late = frames.sort((a, b) => a - b)[frames.length >> 1]!, usual = late * Math.max(want, screen)
      frames.length = 0
      // The screen has become faster: the phone is being charged, say.
      if (usual < screen * 0.75) screen = usual
      if (late <= LATE) {
        trouble = undefined
        if (now - since > 2000) tried = undefined
        // At half speed there is always room, so only full speed counts.
        if (!grow || ratio >= best || (want > 20 && screen < 20) || now - since < PATIENCE[failed]!) return false
        tried = ratio
        return become(Math.min(best, ratio * 1.2), now)
      }
      if (tried !== undefined) {
        const back = tried
        tried = undefined
        failed = Math.min(failed + 1, PATIENCE.length - 1)
        return become(back, now)
      }
      trouble ??= { ratio, late }
      if (ratio > least) return become(Math.max(least, ratio * Math.min(0.88, Math.max(0.7, Math.sqrt(1 / late)))), now)
      // As small as it gets, and no faster for it. So it wasn't the pixels, and the town can have them back.
      if (late > trouble.late * 0.9 && trouble.ratio > ratio) {
        const back = trouble.ratio
        screen = usual
        trouble = undefined
        return become(back, now)
      }
      return false
    },
  }
}
