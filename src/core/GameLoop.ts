export const FIXED_STEP = 1 / 60;
/** Longest frame that is simulated. A hidden tab must not cause a huge catch-up. */
const MAX_FRAME = 0.25;

/** Simulates in fixed steps and renders once per frame, so gameplay is the same at any frame rate. */
export class GameLoop {
  private accumulator = 0;
  private last: number | null = null;
  private frame = 0;

  constructor(
    private readonly update: (step: number) => void,
    private readonly render: (frameSeconds: number) => void,
  ) {}

  /** How far the drawn moment lies between the last two steps, 0 to 1. */
  get between(): number { return Math.min(1, this.accumulator / FIXED_STEP); }

  start(): void {
    if (this.frame) return;
    this.last = null;
    this.frame = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** One frame. Separate from the browser timer so tests can call it. */
  advance(seconds: number): void {
    const frameSeconds = Math.min(Math.max(seconds, 0), MAX_FRAME);
    this.accumulator += frameSeconds;
    while (this.accumulator >= FIXED_STEP - 1e-9) {
      this.update(FIXED_STEP);
      this.accumulator -= FIXED_STEP;
    }
    this.render(frameSeconds);
  }

  private tick = (now: number): void => {
    this.frame = requestAnimationFrame(this.tick);
    const seconds = this.last === null ? 0 : (now - this.last) / 1000;
    this.last = now;
    this.advance(seconds);
  };
}
