const TOO_SLOW = 1 / 52;
/** A sharp picture may come this slowly before the graphics level goes down, when a smaller one does not help. */
const MUCH_TOO_SLOW = 1 / 36;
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
  /** Frame time before the last step down, to see whether it helped. 0 when nothing has to be proven. */
  private before = 0;
  /** Seconds in which a smaller picture is not tried again, because the last one did not make anything quicker. */
  private useless = 0;
  /** Seconds that even the smallest picture came too slowly. */
  struggling = 0;

  /** Forgets everything, because something else is drawn from now on. */
  reset(): void { this.step = this.time = this.frames = this.calm = this.struggling = this.before = this.useless = 0; this.patience = 12; }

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
    this.useless = Math.max(0, this.useless - elapsed);
    // Where the processor is the slow part, fewer pixels only make the picture coarse. Then it stays sharp instead of going up and down.
    if (this.before && average > this.before * 0.95) {
      this.before = 0;
      this.useless = 90;
      this.step--;
      return true;
    }
    this.before = 0;
    if (average > TOO_SLOW && this.step < STEPS.length - 1 && !this.useless) {
      this.before = average;
      if (this.calm < 0) this.patience *= 2;
      this.step++;
      this.calm = 0;
      return true;
    }
    this.struggling = average > (this.useless ? MUCH_TOO_SLOW : TOO_SLOW) ? this.struggling + elapsed : 0;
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
