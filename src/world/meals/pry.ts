/** Forcing the boot of a car open: what every moment looks like. Times are seconds, angles radians. */
export const PRY = {
  seconds: 3.15,
  /** The lock gives. */
  burst: 2.42,
  /** Moments that are heard. */
  heard: [[0.5, 'wedge'], [0.8, 'wedge'], [0.98, 'strain'], [1.5, 'strain'], [2.0, 'strain']] as const,
  /** How the bar stands at first: its free end up and to the right. */
  up: 0.72, aside: 0.62,
};
export interface Pry {
  /** 0 the bar is out of sight, 1 at the gap. */ bar: number;
  /** Metres that the end of the bar is away from the gap. */ out: number;
  /** How far the free end is pushed down. */ push: number;
  /** How hard both arms work, 0 to 1. */ effort: number;
  /** How far the lid bends open before the lock gives. */ lid: number;
  /** 0 the player's own view, 1 bent over the lock. */ lean: number;
  /** The jolt when it gives, 0 to 1. */ jolt: number;
  /** The car on its springs, in radians: below 0 its back is pressed down. */ rock: number;
}

const smooth = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
/** Values at moments, with a soft way between them. */
const through = (t: number, points: readonly (readonly [number, number])[]): number => {
  const next = points.findIndex(([at]) => at > t);
  if (next === 0) return points[0]![1];
  if (next < 0) return points.at(-1)![1];
  const [from, a] = points[next - 1]!, [until, b] = points[next]!;
  return a + (b - a) * smooth((t - from) / (until - from));
};

/** Two knocks to get into the gap, three times the whole weight, and then it flies open. */
export function pryAt(t: number): Pry {
  const push = through(t, [[0.9, 0], [1.3, 0.3], [1.45, 0.2], [1.82, 0.5], [1.97, 0.38], [2.36, 0.74], [PRY.burst, 0.78], [2.52, 1.02], [2.7, 0.95]]);
  const gone = t >= PRY.burst, effort = gone ? 0 : through(t, [[0.88, 0], [1.2, 0.8], [1.45, 0.25], [1.75, 0.9], [1.97, 0.35], [2.3, 1]]), since = t - PRY.burst;
  return {
    bar: Math.min(smooth(t / 0.4), 1 - smooth((t - 2.62) / 0.4)),
    out: through(t, [[0.36, 0.11], [0.5, 0.012], [0.66, 0.085], [0.8, 0]]) + (gone ? 0.2 * smooth((t - PRY.burst) / 0.16) : 0),
    push,
    effort,
    lid: gone ? 0 : push * 0.1 * (0.55 + 0.45 * effort),
    lean: Math.min(smooth(t / 0.5), 1 - smooth((t - 2.55) / 0.55)),
    jolt: gone ? Math.exp(-(t - PRY.burst) * 7) : 0,
    rock: gone ? -0.017 * Math.exp(-5 * since) * Math.cos(15 * since) : -0.017 * effort,
  };
}
