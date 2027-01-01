import type { Vec3 } from '../../physics/Physics';
import * as THREE from 'three';
import type { Colour } from '../apartment/Builder';
import type { Opening } from '../apartment/Site';
import { band, alongOf, outOf, OUTER, type Look } from './band';
import { Flat17, type Room } from './Flat17';
import { BAND } from './layout';
import { setOpening } from './light';
import type { PlaceParts } from './Place';

/** What one of the long windows counts for: as much as the part of it close to somebody. */
const NEAR = 2.3;

/** A flat in number 4. Its windows go round corners, so each side of the house is one source of light for all rooms behind it. */
export abstract class Flat4 extends Flat17 {
  private readonly sides: { side: Look; at: number; from: number; to: number }[] = [];
  /** Rooms without a window of their own. */
  protected readonly inner: readonly Room[] = ['bath'];

  constructor(parts: PlaceParts, name: 'flat11' | 'flat22', floor: number, x: readonly [number, number], z: readonly [number, number]) { super(parts, name, floor, x, z); }

  /** An outer wall of one room with its piece of glass. `closed` leaves a part of the glass behind plaster, where something tall stands. */
  protected outer(side: Look, at: number, from: number, to: number, colour: Colour, closed: 'start' | 'end' | null = null, by = 0): void {
    const along = alongOf(side), out = outOf(side), a = from + (closed === 'start' ? by : 0), c = to - (closed === 'end' ? by : 0), hole = band(this.b, side, at, a, c);
    this.wall(along, Math.min(at, at + out * OUTER), Math.max(at, at + out * OUTER), from, to, out > 0 ? [colour, null] : [null, colour], [hole]);
  }
  /** One side of the house as a source of light, from and to along it. At most three, in the order of the light that was followed. */
  protected look(side: Look, at: number, from: number, to: number): void { this.sides.push({ side, at, from, to }); }

  protected settled(area: readonly [number, number, number, number]): void {
    this.finished(area);
    const [low, high] = BAND.high, y = this.origin[1] + (low + high) / 2;
    this.sides.forEach(({ side, at, from, to }, i) => {
      const along = alongOf(side), out = outOf(side), face = at + out * 0.05, m = (from + to) / 2, half = (to - from) / 2;
      setOpening(this.light, i, along === 'x' ? [m, y, face] : [face, y, m], along === 'x' ? [half, (high - low) / 2, 0] : [0, (high - low) / 2, half], along === 'x' ? [0, 0, -out] : [-out, 0, 0]);
    });
  }
  protected override share(i: number): number { const { from, to } = this.sides[i]!; return Math.min(1, NEAR / (to - from)); }
  protected override ownWindows(reach: Record<string, number>[]): void {
    for (let i = 0; i < 3; i++) for (const room of ['kitchen', 'living', 'bedroom', 'bath'] as const) reach[i]![room] = this.inner.includes(room) ? Math.max(...(['kitchen', 'living', 'bedroom'] as const).map((from) => this.reach(from, room))) : 1;
  }

  /** A curtain that covers the glass from one place to another. */
  protected curtain(side: Look, at: number, from: number, to: number, colour: Colour, drop = 0.1): void {
    const { b } = this, along = alongOf(side), out = outOf(side), top = BAND.high[1] + 0.12, wide = to - from, sheet = new THREE.PlaneGeometry(wide, top - drop, Math.round(wide * 40), 4), p = sheet.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const t = p.getX(i) / wide + 0.5, down = 0.5 - p.getY(i) / (top - drop); p.setZ(i, Math.sin(t * wide * 46) * (0.016 + 0.014 * down) + 0.007 * Math.sin(t * wide * 19)); }
    sheet.computeVertexNormals();
    sheet.rotateY({ south: Math.PI, north: 0, west: Math.PI / 2, east: -Math.PI / 2 }[side]);
    const d = at - out * 0.1, y = (top + drop) / 2, m = (from + to) / 2;
    b.shape('cloth', colour, sheet, along === 'x' ? [m, y, d] : [d, y, m]);
  }
  /** The rail it runs in. */
  protected track(side: Look, at: number, from: number, to: number): void {
    const along = alongOf(side), d = at - outOf(side) * 0.1, y = BAND.high[1] + 0.12, lo: Vec3 = along === 'x' ? [from, y, d - 0.012] : [d - 0.012, y, from], hi: Vec3 = along === 'x' ? [to, y + 0.02, d + 0.012] : [d + 0.012, y + 0.02, to];
    this.b.box('metal', '#8f9697', lo, hi, { touch: false });
  }
  protected doorway([from, to]: readonly [number, number]): Opening { return { from, to, y0: 0, y1: 2.05 }; }
}
