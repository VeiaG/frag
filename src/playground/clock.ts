/** u_time: runs, stops and can be set. Whoever draws a frame ticks it. */
export class Clock {
  time = 0
  playing = true
  /** Someone holds the time in place with the mouse. */
  held = false
  private last = 0

  tick(now: number) {
    // A long gap (hidden tab, a slow compile) doesn't jump the time ahead.
    if (this.playing && !this.held && this.last) this.time += Math.min(0.1, Math.max(0, now - this.last) / 1000)
    this.last = now
  }
}
