import type { Vec3 } from '../../physics/Physics';
import type { Builder } from '../apartment/Builder';
import type { Opening } from '../apartment/Site';
import { BAND } from './layout';

export type Look = 'north' | 'south' | 'east' | 'west';
/** Along which axis a wall of this side runs, and which way is out. */
export const alongOf = (side: Look): 'x' | 'z' => (side === 'north' || side === 'south' ? 'x' : 'z');
export const outOf = (side: Look): 1 | -1 => (side === 'south' || side === 'east' ? 1 : -1);
/** How thick the outer walls are, from their inner face to just behind the painted front. */
export const OUTER = 0.15;
const LEAF = '#2f302f', SILL = '#cfc8b8', NO = { touch: false } as const;

/** A piece of the band of glass that runs around number 4, seen from inside. `at` is the inner face of the wall, and the bars stand where the painted front has them. Returns the hole for the wall. */
export function band(b: Builder, side: Look, at: number, from: number, to: number, floor = 0): Opening {
  const along = alongOf(side), out = outOf(side), [y0, y1] = BAND.high, start = (along === 'x' ? BAND.x : BAND.z) + BAND.first;
  const box = (material: 'gloss' | 'glass' | 'terrazzo' | 'metal', colour: string, a0: number, p: number, d0: number, a1: number, q: number, d1: number, round = 0.004) => {
    const t0 = Math.min(at + out * d0, at + out * d1), t1 = Math.max(at + out * d0, at + out * d1), lo: Vec3 = along === 'x' ? [a0, floor + p, t0] : [t0, floor + p, a0], hi: Vec3 = along === 'x' ? [a1, floor + q, t1] : [t1, floor + q, a1];
    b.box(material, colour, lo, hi, { ...NO, round: material === 'glass' ? 0 : round });
  };
  const bar = (a0: number, a1: number, p: number, q: number) => box('gloss', LEAF, a0, p, 0.055, a1, q, 0.12);
  bar(from, to, y0, y0 + 0.045); bar(from, to, y1 - 0.045, y1);
  const bars = [from + 0.02, to - 0.02];
  for (let i = Math.ceil((from - start + 0.12) / BAND.every); start + i * BAND.every < to - 0.12; i++) bars.push(start + i * BAND.every);
  for (const a of bars) bar(a - 0.03 < from ? from : a - 0.03, a + 0.03 > to ? to : a + 0.03, y0 + 0.045, y1 - 0.045);
  box('glass', '#b9ccd2', from, y0 + 0.045, 0.086, to, y1 - 0.045, 0.09);
  // A sill of polished stone inside.
  box('terrazzo', SILL, from, y0 - 0.03, -0.05, to, y0 + 0.003, 0.055);
  return { from, to, y0, y1 };
}
