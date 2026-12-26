/** Work that can be put down at every `yield`, so that a slow phone draws and answers taps in between. */
export type Slowly<T = void> = Generator<void, T>

/** Lets the browser have a turn. A timer would wait longer than it has to. */
export const breath = () => new Promise<void>((done) => {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = () => {
    port1.close()
    done()
  }
  port2.postMessage(0)
})

/** A job of several steps that can be done bit by bit, and finished on the spot when somebody can't wait. */
export function job(steps: Slowly) {
  let left: Slowly | undefined = steps
  return {
    get done() { return !left },
    /** At most `turn` ms at a time, or one step where that takes longer. Resolves when all of it is done. */
    async grow(turn = 9) {
      for (let since = performance.now(); left; ) {
        if (left.next().done) left = undefined
        else if (performance.now() - since > turn) {
          await breath()
          since = performance.now()
        }
      }
    },
    finish() {
      const rest = left
      left = undefined
      while (rest && !rest.next().done);
    },
    /** Leaves it as it is. */
    drop() { left = undefined },
  }
}
