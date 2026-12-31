import { CUTTING } from '../../balance/barrier';

/** Bolt cutters at one wire: what every moment looks like. */
export interface Clip {
  /** 0 out of sight, 1 in the hands before the eyes. */ shown: number;
  /** Metres that the jaws are away from the wire. */ away: number;
  /** How far each handle is turned out, in radians. */ open: number;
  /** How hard both arms press, 0 to 1. */ effort: number;
  /** The jolt when it gives, 0 to 1. */ jolt: number;
}
const smooth = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
/** Wide open to the next wire, around it, both handles together with all one has, and it snaps. `t` is seconds at this wire, `first` when the tool still has to come up. */
export function clipAt(t: number, first: boolean): Clip {
  const { snap, seconds } = CUTTING, gone = t >= snap, hold = smooth((t - 0.45) / 0.25), press = Math.max(0, Math.min(1, (t - 0.75) / (snap - 0.75)));
  return {
    shown: first ? smooth(t / 0.45) : 1,
    away: gone ? 0.05 * smooth((t - snap - 0.1) / (seconds - snap - 0.1)) : 0.05 * (1 - smooth((t - 0.2) / 0.35)),
    open: gone ? 0.4 * smooth((t - snap - 0.18) / 0.3) : 0.4 - 0.17 * hold - 0.11 * press,
    effort: gone ? 0 : smooth((t - 0.7) / 0.3),
    jolt: gone ? Math.exp(-(t - snap) * 9) : 0,
  };
}
