const TOO_SLOW = 1 / 52;
const SMOOTH = 1 / 58;
const STEPS = [1, 0.85, 0.72, 0.6] as const;

/** Lowers the drawing resolution when frames come too slowly, and tries again later. */
export class AdaptiveResolution {
  private step = 0;
  private time = 0;
  private frames = 0;
  private calm = 0;
  /** Seconds of smooth play needed before trying a sharper picture. Doubles after each failed try. */
  private patience = 12;

  get scale(): number { return STEPS[this.step]!; }
  /** Seconds that even the smallest picture came too slowly. */
  struggling = 0;

  /** Forgets everything, because something else is drawn from now on. */
  reset(): void { this.step = this.time = this.frames = this.calm = this.struggling = 0; this.patience = 12; }

  /** Returns true when the scale changed. */
  frame(seconds: number): boolean {
    // Hidden tabs and loading pauses say nothing about the graphics card.
    if (seconds <= 0 || seconds > 0.1) return false;
    this.time += seconds;
    this.frames++;
    if (this.time < 1) return false;
    const average = this.time / this.frames;
    const elapsed = this.time;
    this.time = this.frames = 0;
    if (average > TOO_SLOW && this.step < STEPS.length - 1) {
      if (this.calm < 0) this.patience *= 2;
      this.step++;
      this.calm = 0;
      return true;
    }
    this.struggling = average > TOO_SLOW ? this.struggling + elapsed : 0;
    this.calm = average < SMOOTH ? this.calm + elapsed : 0;
    if (this.calm > this.patience && this.step > 0) {
      this.step--;
      // Below zero marks a trial: failing soon after means this size is too much.
      this.calm = -5;
      return true;
    }
    return false;
  }
}
