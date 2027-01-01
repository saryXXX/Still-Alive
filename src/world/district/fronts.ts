import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import type { Builder, Colour } from '../apartment/Builder';
import type { MaterialName } from '../apartment/materials';
import { DEPOT, KERB } from './layout';
import { weather } from './Place';
import { archPlate } from './shapes';

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;
/** What fronts are made with. `Turned` offers the same for houses that look east or west. */
export type Shaper = Pick<Builder, 'box' | 'tube' | 'ball' | 'shape' | 'mesh' | 'model' | 'solid' | 'touch'>;
export interface FrontKit<B extends Shaper = Shaper> {
  b: B;
  board: (at: Vec3, turn: number, w: number, h: number, draw: Draw, options?: { glow?: number; pixels?: number; clear?: boolean }) => void;
  /** Shines at night, as the street lamps do. */
  bulb: THREE.Material;
}
export interface FrontLook { paint: Colour; trim: Colour; gilt: string; stripes: readonly [Colour, Colour]; name: string; small: string; font?: string; }
const BRASS = '#b58d45', IRON = '#1d1c1b', QUIET = { touch: false } as const;

/** Letters in gold leaf with a dark edge. */
export function gilded(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, gold: string, font = 'Georgia, "Times New Roman", serif', fit?: number, align: CanvasTextAlign = 'center'): void {
  c.font = `700 ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'middle';
  c.fillStyle = 'rgb(0 0 0 / 0.55)'; c.fillText(text, x + size * 0.035, y + size * 0.05, fit);
  const shine = c.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
  shine.addColorStop(0, '#fbe7b0'); shine.addColorStop(0.45, gold); shine.addColorStop(0.55, '#8d6424'); shine.addColorStop(1, gold);
  c.fillStyle = shine; c.fillText(text, x, y, fit);
}

/** Joinery and ironwork in front of a house. `face` is where the wall stands in Z and `out` the way it looks. */
export class FrontBuilder {
  constructor(private readonly kit: FrontKit, private readonly face: number, private readonly out: 1 | -1) {}

  private z(d: number): number { return this.face + this.out * d; }
  at(x: number, y: number, d: number): Vec3 { return [x, KERB + y, this.z(d)]; }
  /** Heights count from the pavement, and `d` is metres in front of the wall. */
  box(material: MaterialName, colour: Colour, [x0, y0, d0]: Vec3, [x1, y1, d1]: Vec3, options: { round?: number; grain?: 0 | 1 | 2; touch?: boolean } = QUIET): void {
    const a = this.z(d0), c = this.z(d1);
    this.kit.b.box(material, colour, [x0, KERB + y0, Math.min(a, c)], [x1, KERB + y1, Math.max(a, c)], { touch: false, ...options });
  }
  private solid([x0, y0, d0]: Vec3, [x1, y1, d1]: Vec3): void {
    const a = this.z(d0), c = this.z(d1);
    this.kit.b.solid([x0, KERB + y0, Math.min(a, c)], [x1, KERB + y1, Math.max(a, c)]);
  }
  private board(at: Vec3, w: number, h: number, draw: Draw, options?: Parameters<FrontKit['board']>[5]): void { this.kit.board(at, this.out > 0 ? 0 : Math.PI, w, h, draw, options); }

  /** A sunken field with a moulding around it. */
  private field(x0: number, y0: number, x1: number, y1: number, d: number, paint: Colour, trim: Colour): void {
    const t = 0.022, box = (a: number, p: number, c: number, q: number) => this.box('gloss', trim, [a, p, d], [c, q, d + 0.016], { round: 0.005 });
    box(x0, y0, x1, y0 + t); box(x0, y1 - t, x1, y1); box(x0, y0 + t, x0 + t, y1 - t); box(x1 - t, y0 + t, x1, y1 - t);
    this.box('gloss', paint, [x0 + 0.055, y0 + 0.055, d], [x1 - 0.055, y1 - 0.055, d + 0.012], { round: 0.006 });
  }

  pilaster(x0: number, x1: number, high: number, paint: Colour, trim: Colour, material: MaterialName = 'gloss'): void {
    this.box(material, paint, [x0, 0, 0.05], [x1, high, 0.12], { touch: true, grain: 1 });
    this.box(material, paint, [x0 - 0.025, 0, 0.05], [x1 + 0.025, 0.36, 0.155], { round: 0.008, grain: 0 });
    this.box(material, trim, [x0 - 0.02, 0.36, 0.05], [x1 + 0.02, 0.39, 0.15], { round: 0.008, grain: 0 });
    this.box(material, trim, [x0 - 0.02, high - 0.24, 0.05], [x1 + 0.02, high - 0.21, 0.15], { round: 0.008, grain: 0 });
    this.box(material, paint, [x0 - 0.03, high - 0.14, 0.05], [x1 + 0.03, high, 0.17], { round: 0.012, grain: 0 });
    const wide = x1 - x0;
    if (wide > 0.34) this.field(x0 + 0.06, 0.48, x1 - 0.06, high - 0.32, 0.12, paint, trim);
    else for (let i = 0; i < 3; i++) { const x = x0 + wide * (0.25 + 0.25 * i); this.box(material, trim, [x - 0.014, 0.48, 0.12], [x + 0.014, high - 0.3, 0.131], { round: 0.005, grain: 1 }); }
    this.solid([x0 - 0.02, 0, 0], [x1 + 0.02, high, 0.15]);
  }

  /** The board with the name, under a cornice on small brackets. */
  fascia(x0: number, x1: number, y0: number, y1: number, { paint, trim, gilt, name, small, font }: FrontLook): void {
    this.box('gloss', paint, [x0, y0, 0.05], [x1, y1, 0.15], { touch: true });
    for (const [a, c, d] of [[y1, y1 + 0.05, 0.24], [y1 + 0.05, y1 + 0.085, 0.3], [y0 - 0.035, y0, 0.18]] as const) this.box('gloss', trim, [x0 - 0.04, a, 0.05], [x1 + 0.04, c, d], { round: 0.01 });
    const n = Math.max(2, Math.round((x1 - x0) / 0.32));
    for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; this.box('gloss', trim, [x - 0.022, y1 - 0.05, 0.15], [x + 0.022, y1, 0.215], { round: 0.008 }); }
    const w = x1 - x0 - 0.16, h = y1 - y0 - 0.1;
    this.board(this.at((x0 + x1) / 2, (y0 + y1) / 2 - 0.015, 0.1535), w, h, (c, cw, ch) => {
      c.fillStyle = paint as string; c.fillRect(0, 0, cw, ch);
      c.strokeStyle = gilt; c.lineWidth = Math.max(2, ch * 0.02); c.strokeRect(ch * 0.07, ch * 0.09, cw - ch * 0.14, ch * 0.82);
      const beside = small !== '' && cw / ch > 9;
      gilded(c, name, beside ? cw * 0.04 : cw / 2, ch * 0.53, ch * (beside ? 0.66 : 0.56), gilt, font, beside ? cw * 0.6 : cw * 0.9, beside ? 'left' : 'center');
      if (beside) gilded(c, small, cw * 0.965, ch * 0.55, ch * 0.3, gilt, font, cw * 0.32, 'right');
      weather(c, cw, ch, 0.45, w);
    }, { pixels: w > 5 ? 2048 : 768 });
  }

  /** Brass lamp on a bent arm that lights the board from above. */
  lamp(x: number, y: number): void {
    const { b, bulb } = this.kit, s = this.out;
    const arm = new THREE.CatmullRomCurve3([[0, 0, 0.05], [0, 0.05, 0.22], [0, 0.06, 0.42], [0, 0, 0.52]].map(([a, h, d]) => new THREE.Vector3(a!, h!, d! * s)));
    b.shape('metal', BRASS, new THREE.TubeGeometry(arm, 14, 0.011, 8), [x, KERB + y, this.face]);
    b.tube('metal', BRASS, this.at(x, y, 0.045 + 0.13), 0.02, 0.035, 0.035, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 14 });
    b.tube('metal', '#2c4a3a', this.at(x, y - 0.03, 0.53), 0.09, 0.028, 0.105, { touch: false, open: true, segments: 20 });
    b.mesh(new THREE.SphereGeometry(0.035, 12, 8), bulb, this.at(x, y - 0.055, 0.53));
  }

  /** Striped canvas on iron arms, with a scalloped edge. */
  awning(x0: number, x1: number, y: number, deep: number, drop: number, [one, two]: FrontLook['stripes']): void {
    const { b } = this.kit, n = Math.max(3, Math.round((x1 - x0) / 0.24)) | 1, wide = (x1 - x0) / n, long = Math.hypot(deep, drop), lean = Math.atan2(drop, deep) * this.out, start = 0.17;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * wide, colour = i % 2 ? two : one, [, my, mz] = this.at(x, y - drop / 2, start + deep / 2);
      b.box('cloth', colour, [x - wide / 2, my - 0.005, mz - long / 2], [x + wide / 2, my + 0.005, mz + long / 2], { touch: false, turn: [lean, 0, 0] });
      this.box('cloth', colour, [x - wide / 2, y - drop - 0.13, start + deep - 0.006], [x + wide / 2, y - drop + 0.002, start + deep + 0.004]);
      const tongue = new THREE.CylinderGeometry(wide / 2, wide / 2, 0.01, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2);
      b.shape('cloth', colour, tongue, this.at(x, y - drop - 0.13, start + deep - 0.001));
    }
    this.box('metal', '#4a4a47', [x0, y - 0.02, 0.13], [x1, y + 0.05, start + 0.02], { round: 0.02 });
    for (const x of [x0 + 0.02, x1 - 0.02]) {
      const [, ay, az] = this.at(x, y - drop, start + deep - 0.03);
      const low = this.at(x, y - drop - 0.12, 0.14), len = Math.hypot(ay - low[1], az - low[2]);
      b.tube('metal', IRON, [x, (ay + low[1]) / 2, (az + low[2]) / 2], len, 0.011, 0.011, { touch: false, turn: [Math.PI / 2 - Math.atan2(0.12, deep) * this.out, 0, 0], segments: 8 });
    }
  }

  /** The timber below a shop window, and the ledge in front of the glass. `back` is how far the glass stands behind the wall. */
  riser(x0: number, x1: number, high: number, back: number, paint: Colour, trim: Colour): void {
    this.box('gloss', paint, [x0, 0, -back], [x1, high - 0.03, 0.06], { touch: true });
    this.box('terrazzo', '#3b3936', [x0, 0, 0.06], [x1, 0.08, 0.1], { grain: 0 });
    this.box('gloss', trim, [x0, high - 0.03, -back], [x1, high, 0.12], { round: 0.008 });
    const n = Math.max(1, Math.round((x1 - x0) / 1.05)), w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) this.field(x0 + i * w + 0.06, 0.115, x0 + (i + 1) * w - 0.06, high - 0.06, 0.06, paint, trim);
    this.solid([x0, 0, -back], [x1, high, 0.1]);
  }

  /** Two uprights, a name and a short awning for a shop whose shutter is down. */
  closed(x0: number, x1: number, look: FrontLook): void {
    this.pilaster(x0 + 0.06, x0 + 0.3, 2.66, look.paint, look.trim); this.pilaster(x1 - 0.3, x1 - 0.06, 2.66, look.paint, look.trim);
    this.fascia(x0 + 0.04, x1 - 0.04, 2.7, 3.2, look);
    this.awning(x0 + 0.4, x1 - 0.4, 2.66, 0.34, 0.2, look.stripes);
    for (const x of [x0 + 0.75, x1 - 0.75]) this.lamp(x, 3.3);
  }

  /** An older way into a house: blocks of stone up to a round arch, a step, one lantern of iron and a row of bells. The door is 2.05 m high, and the arch begins above it. */
  arch(x0: number, x1: number, number: string): void {
    const { b, bulb } = this.kit, m = (x0 + x1) / 2, r = (x1 - x0) / 2, spring = 2.1, wide = 0.27, stone = ['#9d9380', '#a69c88', '#958b79'] as const;
    // Longer and shorter blocks in turn.
    for (const side of [-1, 1] as const) for (let i = 0; i < 7; i++) {
      const y0 = 0.16 + i * ((spring - 0.16) / 7), y1 = y0 + (spring - 0.16) / 7 - 0.012, long = wide + (i % 2 ? 0 : 0.1), a = m + side * r, c = a + side * long;
      this.box('concrete', stone[(i + (side > 0 ? 1 : 0)) % 3]!, [Math.min(a, c), y0, -0.06], [Math.max(a, c), y1, 0.13], { round: 0.014, touch: true, grain: 0 });
    }
    for (const side of [-1, 1] as const) { const a = m + side * r, c = a + side * (wide + 0.13); this.box('concrete', '#7b7365', [Math.min(a, c), 0, -0.06], [Math.max(a, c), 0.16, 0.16], { round: 0.01, touch: true }); this.solid([Math.min(a, c), 0, -0.1], [Math.max(a, c), spring + 0.8, 0.12]); }
    // The wall above, cut out in a half circle, and wedges around it with the number in the middle one.
    const wall = archPlate(-r - 0.02, r + 0.02, 3.03 - spring, r, 0.12);
    b.shape('brick', '#947f78', wall, [m, KERB + spring, Math.min(this.z(-0.06), this.z(0.06))]);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const t0 = (i / n) * Math.PI + 0.012, t1 = ((i + 1) / n) * Math.PI - 0.012, key = i === (n - 1) / 2, R = r + (key ? 0.36 : i % 2 ? 0.27 : 0.3), wedge = new THREE.Shape();
      wedge.moveTo(Math.cos(t0) * r, Math.sin(t0) * r); wedge.lineTo(Math.cos(t0) * R, Math.sin(t0) * R); wedge.lineTo(Math.cos(t1) * R, Math.sin(t1) * R); wedge.lineTo(Math.cos(t1) * r, Math.sin(t1) * r); wedge.closePath();
      const deep = key ? 0.24 : 0.19;
      b.shape('concrete', key ? '#b2a893' : stone[i % 3]!, new THREE.ExtrudeGeometry(wedge, { depth: deep, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }), [m, KERB + spring, this.out > 0 ? this.face - 0.06 : this.face + 0.06 - deep]);
    }
    this.board(this.at(m, spring + r + 0.18, 0.1885), 0.2, 0.2, (c, w, h) => { c.clearRect(0, 0, w, h); c.font = `700 ${h * 0.8}px Georgia, "Times New Roman", serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgb(224 214 190 / 0.5)'; c.fillText(number, w / 2 + 3, h * 0.55 + 3); c.fillStyle = '#2f2a22'; c.fillText(number, w / 2, h * 0.55); }, { pixels: 128, clear: true });
    // Milky glass between wooden rays.
    b.shape('gloss', '#59635f', new THREE.CircleGeometry(r, 28, 0, Math.PI), this.at(m, spring, -0.03), [0, this.out > 0 ? 0 : Math.PI, 0]);
    for (let i = 1; i < 6; i++) { const t = (i / 6) * Math.PI, q = (r + 0.13) / 2, h = (r - 0.13) / 2, [cx, cy, cz] = this.at(m + Math.cos(t) * q, spring + Math.sin(t) * q, -0.025); b.box('wood', '#4a3423', [cx - h, cy - 0.009, cz - 0.012], [cx + h, cy + 0.009, cz + 0.012], { touch: false, turn: [0, 0, t] }); }
    for (const [q, t] of [[0.13, 0.012], [r - 0.012, 0.022]] as const) b.shape('wood', '#4a3423', new THREE.TorusGeometry(q, t, 6, 28, Math.PI), this.at(m, spring, -0.025));
    this.box('wood', '#4a3423', [x0, spring - 0.055, -0.07], [x1, spring + 0.012, 0.03], { round: 0.006, grain: 0 });
    // Two steps' worth of worn stone.
    this.box('concrete', '#8a8171', [x0 - 0.06, -0.02, -0.1], [x1 + 0.06, 0.012, 0.34], { round: 0.006, grain: 0 });
    // A lantern on a bent iron arm to the right of whoever goes in.
    const lx = m - this.out * -1 * (r + 0.62), ly = 2.52, arm = new THREE.CatmullRomCurve3([[0, -0.16, 0.06], [0, 0.02, 0.1], [0, 0.12, 0.24], [0, 0.04, 0.38]].map(([a, h, d]) => new THREE.Vector3(a!, h!, d! * this.out)));
    b.shape('metal', IRON, new THREE.TubeGeometry(arm, 18, 0.011, 7), [lx, KERB + ly, this.face]); this.box('metal', IRON, [lx - 0.03, ly - 0.22, 0.055], [lx + 0.03, ly + 0.06, 0.07], { round: 0.004 });
    b.tube('metal', IRON, this.at(lx, ly - 0.02, 0.38), 0.09, 0.02, 0.1, { touch: false, segments: 4 }); b.tube('glass', '#d9ceb0', this.at(lx, ly - 0.17, 0.38), 0.21, 0.084, 0.06, { touch: false, segments: 4 }); b.tube('metal', IRON, this.at(lx, ly - 0.29, 0.38), 0.025, 0.066, 0.05, { touch: false, segments: 4 });
    for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI * 2; b.box('metal', IRON, [lx + Math.sin(t) * 0.073 - 0.005, KERB + ly - 0.28, this.z(0.38) + Math.cos(t) * 0.073 - 0.005], [lx + Math.sin(t) * 0.073 + 0.005, KERB + ly - 0.06, this.z(0.38) + Math.cos(t) * 0.073 + 0.005], QUIET); }
    b.mesh(new THREE.SphereGeometry(0.032, 12, 8), bulb, this.at(lx, ly - 0.17, 0.38));
    // Bells with names, a few of them scratched out.
    const px = m + this.out * -1 * (r + 0.58);
    this.box('metal', '#6f6248', [px - 0.09, 1.2, 0.055], [px + 0.09, 1.58, 0.075], { round: 0.005 });
    for (let i = 0; i < 8; i++) { const y = 1.24 + i * 0.04; this.box('cloth', i % 5 === 3 ? '#8f8a7c' : '#d6cdb6', [px - 0.068, y - 0.011, 0.075], [px + 0.025, y + 0.011, 0.0765]); b.tube('metal', '#c4bca4', this.at(px + 0.052, y, 0.078), 0.007, 0.0085, 0.0085, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 10 }); }
  }

  /** The way into the house: pillars, a beam with a cornice, a roof of glass and iron, two lanterns, bells and a carpet. */
  portal(x0: number, x1: number, number: string): void {
    const { b, bulb } = this.kit, stone = '#cfc6b2', pale = '#e2dac7', top = 2.86;
    for (const [a, c] of [[x0 - 0.4, x0 - 0.03], [x1 + 0.03, x1 + 0.4]] as const) {
      const m = (a + c) / 2;
      this.box('concrete', stone, [a - 0.03, 0, 0.04], [c + 0.03, 0.42, 0.27], { round: 0.012, touch: true });
      this.box('concrete', pale, [a - 0.02, 0.42, 0.04], [c + 0.02, 0.47, 0.25], { round: 0.018 });
      this.box('concrete', stone, [a, 0.47, 0.04], [c, top - 0.26, 0.17], { touch: true });
      // A half round shaft with grooves, on a base and under a capital.
      b.tube('concrete', pale, this.at(m, (0.52 + top - 0.3) / 2, 0.17), top - 0.82, 0.093, 0.108, { touch: false, segments: 28 });
      for (let i = -3; i <= 3; i++) { const t = i * 0.42, r = 0.103; b.box('concrete', '#a99f8a', [m + Math.sin(t) * r - 0.005, KERB + 0.62, this.z(0.17 + Math.cos(t) * r) - 0.005], [m + Math.sin(t) * r + 0.005, KERB + top - 0.42, this.z(0.17 + Math.cos(t) * r) + 0.005], QUIET); }
      for (const [y, r] of [[0.5, 0.135], [0.545, 0.122], [top - 0.31, 0.118], [top - 0.35, 0.108]] as const) b.tube('concrete', pale, this.at(m, y, 0.17), 0.036, r, r, { touch: false, segments: 28 });
      for (const side of [-1, 1]) b.shape('concrete', pale, new THREE.TorusGeometry(0.038, 0.017, 8, 20), this.at(m + side * 0.105, top - 0.27, 0.235));
      this.box('concrete', pale, [a - 0.03, top - 0.24, 0.04], [c + 0.03, top - 0.18, 0.3], { round: 0.01 });
      this.solid([a - 0.03, 0, 0], [c + 0.03, top, 0.28]);
      // Lantern of brass and glass on the outer side of each pillar.
      const lx = m + (a < x0 ? -0.36 : 0.36), ly = 1.98;
      this.box('metal', BRASS, [lx - 0.045, ly - 0.14, 0.055], [lx + 0.045, ly + 0.16, 0.075], { round: 0.006 });
      this.box('metal', BRASS, [lx - 0.012, ly + 0.12, 0.07], [lx + 0.012, ly + 0.145, 0.2], { round: 0.005 });
      b.tube('metal', IRON, this.at(lx, ly + 0.14, 0.2), 0.09, 0.02, 0.105, { touch: false, segments: 6 });
      b.tube('glass', '#e7dcc0', this.at(lx, ly - 0.02, 0.2), 0.23, 0.082, 0.062, { touch: false, segments: 6 });
      for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; b.box('metal', IRON, [lx + Math.sin(t) * 0.074 - 0.005, KERB + ly - 0.135, this.z(0.2) + Math.cos(t) * 0.074 - 0.005], [lx + Math.sin(t) * 0.074 + 0.005, KERB + ly + 0.1, this.z(0.2) + Math.cos(t) * 0.074 + 0.005], QUIET); }
      b.tube('metal', IRON, this.at(lx, ly - 0.15, 0.2), 0.03, 0.068, 0.03, { touch: false, segments: 6 });
      b.mesh(new THREE.SphereGeometry(0.036, 12, 8), bulb, this.at(lx, ly - 0.02, 0.2));
    }
    // The beam above, with teeth below its cornice and the number in the middle.
    this.box('concrete', stone, [x0 - 0.46, top - 0.18, 0.04], [x1 + 0.46, top + 0.2, 0.24]);
    this.box('concrete', pale, [x0 - 0.5, top + 0.2, 0.04], [x1 + 0.5, top + 0.25, 0.34], { round: 0.012 });
    this.box('concrete', pale, [x0 - 0.55, top + 0.25, 0.04], [x1 + 0.55, top + 0.31, 0.42], { round: 0.016 });
    const n = 17;
    for (let i = 0; i < n; i++) { const x = x0 - 0.42 + ((x1 - x0 + 0.84) * i) / (n - 1); this.box('concrete', pale, [x - 0.028, top + 0.13, 0.24], [x + 0.028, top + 0.2, 0.3], { round: 0.004 }); }
    const m = (x0 + x1) / 2;
    b.tube('concrete', pale, this.at(m, top, 0.24), 0.05, 0.17, 0.18, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 36 });
    this.board(this.at(m, top, 0.2685), 0.3, 0.3, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#173033'; c.beginPath(); c.arc(w / 2, h / 2, w * 0.49, 0, 7); c.fill(); gilded(c, number, w / 2, h * 0.53, h * 0.62, '#e0b558'); }, { pixels: 256, clear: true });
    // Garlands to both sides of it.
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) { const t = i / 8, x = m + side * (0.24 + t * 0.5); b.ball('concrete', pale, this.at(x, top + 0.03 - Math.sin(t * Math.PI) * 0.075, 0.245), [0.034, 0.024 + 0.014 * Math.sin(t * Math.PI), 0.022]); }
    // A roof of glass on wrought iron, held from above.
    const y = top + 0.38, deep = 1.15, a = x0 - 0.5, c = x1 + 0.5, slope = 0.16, bars = 6;
    const lean = Math.atan2(slope, deep) * this.out, long = Math.hypot(slope, deep), [, my, mz] = this.at(0, y - slope / 2, 0.06 + deep / 2);
    b.box('glass', '#c3d6d2', [a, my - 0.004, mz - long / 2], [c, my + 0.004, mz + long / 2], { touch: false, turn: [lean, 0, 0] });
    for (let i = 0; i <= bars; i++) { const x = a + ((c - a) * i) / bars; b.box('metal', IRON, [x - 0.012, my - 0.016, mz - long / 2], [x + 0.012, my + 0.012, mz + long / 2], { touch: false, turn: [lean, 0, 0] }); }
    this.box('metal', IRON, [a - 0.02, y - slope - 0.05, 0.05 + deep], [c + 0.02, y - slope + 0.02, 0.08 + deep], { round: 0.006 });
    this.box('metal', IRON, [a - 0.02, y - 0.03, 0.05], [c + 0.02, y + 0.03, 0.08]);
    for (let i = 0; i < 15; i++) b.shape('metal', BRASS, new THREE.TorusGeometry(0.034, 0.006, 6, 16), this.at(a + 0.06 + ((c - a - 0.12) * i) / 14, y - slope - 0.088, 0.065 + deep));
    for (const x of [a + 0.03, c - 0.03]) for (const [r, h, d] of [[0.17, 0.2, 0.25], [0.1, 0.27, 0.52], [0.055, 0.25, 0.72]] as const) b.shape('metal', IRON, new THREE.TorusGeometry(r, 0.011, 8, 28), this.at(x, y - h - r * 0.4, d), [0, Math.PI / 2, 0]);
    // Bells and names in brass, a worn carpet, and what lets people wipe their shoes.
    const px = x0 - 0.98;
    this.box('metal', BRASS, [px - 0.11, 1.14, 0.055], [px + 0.11, 1.68, 0.075], { round: 0.006 });
    for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) { const bx = px - 0.066 + k * 0.066, by = 1.2 + i * 0.044; this.box('cloth', '#ded6c2', [bx - 0.027, by - 0.009, 0.075], [bx + 0.012, by + 0.009, 0.0765]); b.tube('metal', '#ded9cc', this.at(bx + 0.023, by, 0.077), 0.006, 0.0075, 0.0075, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 10 }); }
    for (let i = 0; i < 6; i++) this.box('matte', '#3a2f22', [px - 0.06, 1.61 + i * 0.009, 0.075], [px + 0.06, 1.6135 + i * 0.009, 0.0757]);
    this.box('carpet', '#5d1f22', [x0 + 0.08, 0.02, 0.18], [x1 - 0.08, 0.034, 1.5], { round: 0.005 });
    for (const x of [x0 + 0.1, x1 - 0.13]) this.box('carpet', '#a98645', [x, 0.034, 0.2], [x + 0.03, 0.0355, 1.48]);
  }
}

/** Height of the ground floors. The painted houses begin above. */
export const CEIL = 3.55;
const STONE = '#7f786b';
export type Wall = 'concrete' | 'brick' | 'oldBrick' | 'plaster';
export type Front = { from: number; to: number; kind: 'wall' | 'parted' | 'raised' | 'rolling' | 'doorway' | 'portal' | 'door' | 'door-painted' | 'window' | 'window-painted' | 'open' | keyof typeof CLOSED };
/** Other ways to be closed: width, height, and height above the pavement. */
const CLOSED = { barred: [1.5, 1.7, 0.85], factory: [2.7, 2.15, 0.8], planks: [1.5, 1.7, 0.85], hatch: [2.7, 2.15, 0.8], entrance: [1.7, 2.55, 0], nailed: [1.7, 2.55, 0], gate: [3.1, 2.85, 0], roller: [3.3, 2.85, 0], papered: [2.9, 2.3, 0.4], sliding: [2.5, 2.62, 0] } as const satisfies Record<string, Vec3>;
/** Where the leaf that opens begins, from the middle of the entrance. */
export const PORTAL = -0.17;
/** Fronts of the same width beside each other. */
export const row = (x0: number, x1: number, kinds: readonly Front['kind'][]): Front[] => kinds.map((kind, i) => ({ from: x0 + ((x1 - x0) * i) / kinds.length, to: x0 + ((x1 - x0) * (i + 1)) / kinds.length, kind }));
/** Ground floors that can be walked past closely. `face` is the height of the wall in Z, and `out` the way it looks. */
export function groundFloors(b: Shaper, face: number, out: 1 | -1, fronts: readonly Front[], colour: Colour, material: Wall): void {
  const z = (d: number) => face + out * d;
  const box = (m: MaterialName, c: Colour, x0: number, y0: number, d0: number, x1: number, y1: number, d1: number, touch = true) =>
    b.box(m, c, [x0, y0, Math.min(z(d0), z(d1))], [x1, y1, Math.max(z(d0), z(d1))], { touch, grain: 0 });
  for (const { from, to, kind } of fronts) {
    if (kind === 'open') { box(material, colour, from, KERB + 3.02, -0.1, to, CEIL, 0.06); continue; }
    if (kind === 'parted' || kind === 'raised' || kind === 'rolling' || kind === 'doorway') { way(b, kind, from, to, face, out, box, colour, material); continue; }
    if (kind === 'portal') {
      // The same entrance as elsewhere, but one of its leaves opens. That one belongs to the stairs behind it.
      const x = (from + to) / 2, [w, h] = CLOSED.entrance, r = w / 2, solid = (a: number, c: number, low: number) => b.solid([a, low, Math.min(z(-0.1), z(0.07))], [c, CEIL, Math.max(z(-0.1), z(0.07))]);
      box(material, colour, from, KERB, -0.1, x - r + 0.03, CEIL, 0.06); box(material, colour, x + r - 0.03, KERB, -0.1, to, CEIL, 0.06); box(material, colour, x - r, KERB + h - 0.05, -0.1, x + r, CEIL, 0.06);
      solid(from, x + PORTAL, KERB); solid(x + r, to, KERB); solid(x + PORTAL, x + r, KERB + 2.06);
      closing(b, 'entrance', [x, KERB, face], out, w, h, PORTAL);
      continue;
    }
    b.solid([from, KERB, Math.min(z(-0.1), z(0.07))], [to, CEIL, Math.max(z(-0.1), z(0.07))]);
    if (kind === 'wall') { box(material, colour, from, KERB, -0.1, to, CEIL, 0.06); continue; }
    const shut = kind in CLOSED ? CLOSED[kind as keyof typeof CLOSED] : null, door = shut ? shut[2] === 0 : kind.startsWith('door'), w = shut?.[0] ?? (door ? 1.08 : 2.1), h = shut?.[1] ?? (door ? 2.4 : 1.85), base = shut ? KERB + shut[2] : door ? KERB : KERB + 0.72, x = (from + to) / 2;
    box(material, colour, from, KERB, -0.1, x - w / 2 + 0.03, CEIL, 0.06); box(material, colour, x + w / 2 - 0.03, KERB, -0.1, to, CEIL, 0.06);
    box(material, colour, x - w / 2, base + h - 0.05, -0.1, x + w / 2, CEIL, 0.06);
    if (!door) box(material, colour, x - w / 2, KERB, -0.1, x + w / 2, base, 0.06);
    if (shut) { closing(b, kind as keyof typeof CLOSED, [x, base, face], out, w, h); continue; }
    b.model(`shutter-${kind}` as 'shutter-door', [x, base, z(0.06)], out > 0 ? 0 : Math.PI);
    box('matte', '#15130f', x - w / 2, base, -0.105, x + w / 2, base + h, -0.09, false);
  }
  const x0 = fronts[0]!.from, x1 = fronts.at(-1)!.to;
  box('concrete', STONE, x0, CEIL - 0.02, -0.05, x1, CEIL + 0.2, 0.2);
  box('concrete', STONE, x0, CEIL + 0.2, -0.05, x1, CEIL + 0.27, 0.27);
  // A stone foot along the walls, except where people walk in.
  for (const { from, to, kind } of fronts) if (kind === 'wall' || kind.startsWith('window') || (kind in CLOSED && CLOSED[kind as keyof typeof CLOSED][2] > 0)) box('concrete', STONE, from, KERB, 0.05, to, KERB + 0.42, 0.1);
}

/** Ways in: glass doors that were pushed apart, a roller door that stopped halfway up, one that still runs, and an ordinary doorway. What moves in the last two belongs to the room behind. */
function way(b: Shaper, kind: 'parted' | 'raised' | 'rolling' | 'doorway', from: number, to: number, face: number, out: 1 | -1, wall: (m: MaterialName, c: Colour, x0: number, y0: number, d0: number, x1: number, y1: number, d1: number, touch?: boolean) => void, colour: Colour, material: Wall): void {
  const x = (from + to) / 2, glass = kind === 'parted', [w, h] = kind === 'doorway' ? [1, 2.05] as const : CLOSED[glass ? 'sliding' : 'roller'], r = w / 2, lap = kind === 'doorway' ? 0 : 0.03;
  const box = (m: MaterialName, c: Colour, x0: number, y0: number, d0: number, x1: number, y1: number, d1: number, round = 0) => b.box(m, c, [x + x0, KERB + y0, Math.min(face + out * d0, face + out * d1)], [x + x1, KERB + y1, Math.max(face + out * d0, face + out * d1)], { touch: false, ...(round ? { round } : {}), grain: x1 - x0 > y1 - y0 ? 0 : 1 });
  const solid = (a: number, c: number, low: number, top: number) => b.solid([x + a, KERB + low, Math.min(face - out * 0.1, face + out * 0.07)], [x + c, KERB + top, Math.max(face - out * 0.1, face + out * 0.07)]);
  wall(material, colour, from, KERB, -0.1, x - r + lap, CEIL, 0.06); wall(material, colour, x + r - lap, KERB, -0.1, to, CEIL, 0.06); wall(material, colour, x - r, KERB + h - lap * 1.6, -0.1, x + r, CEIL, 0.06);
  solid(from - x, -r, 0, CEIL - KERB); solid(r, to - x, 0, CEIL - KERB);
  if (glass) {
    const frame = '#39403f', [a, c] = [-0.27, 0.95];
    solid(-r, a, 0, h); solid(c, r, 0, h); solid(a, c, 2.25, CEIL - KERB);
    box('metal', '#8b8f8d', -r, 0, -0.1, r, 0.012, 0.16); box('gloss', frame, -r, h - 0.34, -0.1, r, h, 0.02); box('gloss', '#161b1b', -r + 0.05, h - 0.29, 0.02, r - 0.05, h - 0.05, 0.022);
    // The left leaf behind its fixed pane, and the edge of the right one. Newspaper still hangs on both.
    for (const [p, q, d] of [[-r, a - 0.05, -0.05], [-r + 0.1, a, -0.09], [c, r, -0.05]] as const) {
      box('gloss', frame, p, 0.012, d - 0.02, p + 0.05, h - 0.34, d + 0.02); box('gloss', frame, q - 0.05, 0.012, d - 0.02, q, h - 0.34, d + 0.02); box('gloss', frame, p + 0.05, 0.012, d - 0.02, q - 0.05, 0.09, d + 0.02); box('gloss', frame, p + 0.05, h - 0.4, d - 0.02, q - 0.05, h - 0.34, d + 0.02);
    }
    for (const [cx, cy, lean, tone] of [[-0.95, 0.5, 0.03, 0], [-0.62, 0.55, -0.05, 1], [-0.98, 1.1, -0.04, 2], [-0.6, 1.16, 0.06, 0], [-0.9, 1.72, 0.05, 1], [-0.58, 1.66, -0.02, 2]] as const) b.box('matte', ['#a59d88', '#b2aa95', '#989079'][tone]!, [x + cx - 0.2, KERB + cy - 0.29, face - out * 0.06 - 0.001], [x + cx + 0.2, KERB + cy + 0.29, face - out * 0.06 + 0.001], { touch: false, turn: [0, 0, lean] });
    box('metal', '#a9adab', a - 0.04, 0.85, -0.065, a - 0.016, 1.35, -0.03, 0.005);
    return;
  }
  if (kind === 'doorway') {
    const frame = '#39443f';
    solid(-r, r, h, CEIL - KERB);
    for (const s of [-1, 1]) box('gloss', frame, s > 0 ? r - 0.012 : -r - 0.07, 0, 0.04, s > 0 ? r + 0.07 : -r + 0.012, h + 0.07, 0.085, 0.004);
    box('gloss', frame, -r + 0.012, h - 0.006, 0.04, r - 0.012, h + 0.07, 0.085, 0.004); box('metal', '#77756c', -r, 0, -0.1, r, 0.012, 0.07);
    // A hood of sheet steel against the rain.
    box('metal', '#5d6361', -r - 0.2, h + 0.2, 0.05, r + 0.2, h + 0.215, 0.55); for (const s of [-1, 1]) box('metal', '#4b5154', s * (r + 0.12) - 0.012, h + 0.08, 0.05, s * (r + 0.12) + 0.012, h + 0.2, 0.42);
    return;
  }
  const rails = () => {
    for (const s of [-1, 1]) box('metal', '#4b5154', s > 0 ? r - 0.1 : -r, 0, -0.1, s > 0 ? r : -r + 0.1, h, 0.075, 0.006);
    box('metal', '#4b5154', -r - 0.06, h - 0.02, -0.05, r + 0.06, h + 0.24, 0.17, 0.02);
  };
  if (kind === 'rolling') { solid(-r, r, h, CEIL - KERB); rails(); box('metal', '#77756c', -r, 0, -0.12, r, 0.008, 0.07); return; }
  const under = DEPOT.under, steel = ['#6f7a80', '#687379', '#747f85'] as const, n = Math.round((h - under) / 0.115);
  solid(-r, r, under, CEIL - KERB);
  for (let i = 0; i < n; i++) { const p = under + 0.07 + ((h - under - 0.07) * i) / n; box('metal', steel[i % 3]!, -r + 0.06, p, -0.1, r - 0.06, p + (h - under - 0.07) / n - 0.012, -0.055, 0.01); }
  box('matte', '#1c1d1c', -r + 0.06, under, -0.1, r - 0.06, under + 0.02, -0.04); box('metal', '#565d60', -r + 0.06, under + 0.015, -0.1, r - 0.06, under + 0.08, -0.035, 0.008);
  rails(); box('metal', '#b9a238', -r + 0.06, under + 0.02, -0.034, r - 0.06, under + 0.05, -0.033);
}

/** What fills an opening that nobody can go through. `at` is the middle of its lower edge on the wall. */
function closing(b: Shaper, kind: keyof typeof CLOSED, [x, y, face]: Vec3, out: 1 | -1, w: number, h: number, /** Where the closed part ends, when the rest can be opened. */ until?: number): void {
  const box = (m: MaterialName, c: Colour, x0: number, y0: number, d0: number, x1: number, y1: number, d1: number, round = 0) =>
    b.box(m, c, [x + x0, y + y0, Math.min(face + out * d0, face + out * d1)], [x + x1, y + y1, Math.max(face + out * d0, face + out * d1)], { touch: false, ...(round ? { round } : {}), grain: x1 - x0 > y1 - y0 ? 0 : 1 });
  const r = w / 2, chance = (k: number) => Math.abs(Math.sin((x + k * 3.7) * 12.9898) * 43758.5453) % 1;
  const board = (cx: number, cy: number, long: number, wide: number, lean: number, d: number, c: Colour) => b.box('wood', c, [x + cx - long / 2, y + cy - wide / 2, face + out * d - 0.012], [x + cx + long / 2, y + cy + wide / 2, face + out * d + 0.012], { touch: false, turn: [0, 0, lean], grain: 0 });
  // Behind it nobody has a lamp on.
  if (until === undefined) box('matte', '#14130f', -r, 0, -0.14, r, h, -0.12);
  if (kind === 'barred' || kind === 'planks') {
    const paint = '#cfc8b8', t = 0.07;
    // Curtains that somebody drew before leaving.
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const a = s * (r - 0.06 - i * 0.085 * (0.7 + 0.5 * chance(3))); box('cloth', i % 2 ? '#8f8168' : '#a3957a', Math.min(a, a - s * 0.085), 0.05, -0.115 - (i % 2) * 0.004, Math.max(a, a - s * 0.085), h - 0.05, -0.105 + (i % 2) * 0.006); }
    box('gloss', '#1b2122', -r + t, t, -0.1, -0.03, h - t, -0.097); box('gloss', '#1b2122', 0.03, t, -0.1, r - t, h - t, -0.097);
    for (const [a, p, c, q] of [[-r, 0, -r + t, h], [r - t, 0, r, h], [-r + t, h - t, r - t, h], [-r + t, 0, r - t, t], [-0.03, t, 0.03, h - t], [-r + t, h * 0.68, r - t, h * 0.68 + 0.045]] as const) box('gloss', paint, a, p, -0.1, c, q, -0.05);
    box('concrete', '#8c8578', -r - 0.1, -0.07, -0.1, r + 0.1, 0, 0.13, 0.012); box('concrete', '#8c8578', -r - 0.08, h, 0.04, r + 0.08, h + 0.2, 0.09);
    if (kind === 'barred') { for (const q of [0.12, h / 2, h - 0.12]) box('metal', IRON, -r - 0.05, q - 0.012, 0.075, r + 0.05, q + 0.012, 0.087); for (let i = 0; i <= 10; i++) b.tube('metal', IRON, [x - r + (w * i) / 10, y + h / 2, face + out * 0.081], h - 0.06, 0.008, 0.008, { touch: false, segments: 6 }); }
    else for (let i = 0; i < 6; i++) board((chance(i) - 0.5) * 0.08, 0.16 + i * 0.28, w + 0.28, 0.2, (chance(i + 9) - 0.5) * 0.09, 0.075 + (i % 2) * 0.012, ['#9b8260', '#8a7252', '#a58d6b'][i % 3]!);
  } else if (kind === 'factory' || kind === 'hatch') {
    const steel = '#3e4a48', columns = 6, rows = 5;
    for (let i = 0; i < columns; i++) for (let k = 0; k < rows; k++) {
      // Old panes: some clouded, some painted over, a few gone.
      const q = chance(i * 7 + k), a = -r + (w * i) / columns, p = (h * k) / rows;
      if (q > 0.07) box('gloss', q < 0.2 ? '#59605a' : q < 0.45 ? '#2a3230' : '#1a2020', a, p, -0.09, a + w / columns, p + h / rows, -0.086);
    }
    for (let i = 0; i <= columns; i++) { const a = -r + (w * i) / columns, t = i % 3 ? 0.012 : 0.028; box('gloss', steel, a - t, 0, -0.1, a + t, h, i % 3 ? -0.07 : -0.05); }
    for (let k = 0; k <= rows; k++) { const p = (h * k) / rows, t = k % rows ? 0.012 : 0.03; box('gloss', steel, -r, Math.max(0, p - t), -0.1, r, Math.min(h, p + t), k % rows ? -0.07 : -0.05); }
    box('concrete', '#7d766a', -r - 0.12, -0.12, -0.1, r + 0.12, 0, 0.15, 0.015);
    // Bricks on end above the window.
    for (let i = 0, n = Math.round((w + 0.3) / 0.085); i < n; i++) box('oldBrick', i % 3 ? '#b7a8a0' : '#9b8a82', -r - 0.15 + ((w + 0.3) * i) / n + 0.005, h, 0.05, -r - 0.15 + ((w + 0.3) * (i + 1)) / n - 0.005, h + 0.24, 0.085);
    if (kind === 'hatch') { box('wood', '#a08660', -r + 0.02, 0.02, 0.055, -0.01, h - 0.05, 0.075); box('wood', '#94795a', 0.01, 0.02, 0.055, r - 0.02, h - 0.05, 0.075); for (const q of [0.35, h - 0.4]) box('wood', '#7d6547', -r - 0.05, q, 0.075, r + 0.05, q + 0.1, 0.1); }
  } else if (kind === 'entrance' || kind === 'nailed') {
    const oak = '#4a3526', dark = '#33241a', top = h - 0.42;
    box('concrete', '#8c8578', -r - 0.2, 0, 0.04, -r, h + 0.2, 0.13, 0.015); box('concrete', '#8c8578', r, 0, 0.04, r + 0.2, h + 0.2, 0.13, 0.015); box('concrete', '#99917f', -r - 0.28, h + 0.2, 0.04, r + 0.28, h + 0.36, 0.24, 0.02);
    box('concrete', '#8c8578', -r, 0, -0.1, r, 0.03, 0.2);
    box('wood', oak, -r, top, -0.1, r, top + 0.07, -0.03); box('gloss', '#1a2020', -r, top + 0.07, -0.09, r, h, -0.085);
    for (const s of until === undefined ? [-1, 1] : [-1]) {
      const a = s > 0 ? 0.005 : -r, c = s > 0 ? r : until ?? -0.005, low = 0.95;
      for (const [p, q, u, v] of [[a, 0.03, a + 0.12, top], [c - 0.12, 0.03, c, top], [a + 0.12, 0.03, c - 0.12, 0.26], [a + 0.12, low - 0.1, c - 0.12, low + 0.02], [a + 0.12, top - 0.13, c - 0.12, top]] as const) box('wood', oak, p, q, -0.1, u, v, -0.055, 0.004);
      box('wood', dark, a + 0.12, 0.26, -0.1, c - 0.12, low - 0.1, -0.082); box('gloss', '#1a2020', a + 0.12, low + 0.02, -0.09, c - 0.12, top - 0.13, -0.085);
      for (let i = 0; i < 4; i++) { const u = a + 0.12 + ((c - a - 0.24) * (i + 0.5)) / 4; b.tube('metal', IRON, [x + u, y + (low + top - 0.11) / 2, face - out * 0.075], top - low - 0.15, 0.007, 0.007, { touch: false, segments: 6 }); }
      if (until !== undefined) continue;
      box('metal', '#8d7a4c', s * 0.05 - 0.018, 0.98, -0.055, s * 0.05 + 0.018, 1.2, -0.048);
      b.tube('metal', '#8d7a4c', [x + s * 0.05, y + 1.08, face - out * 0.02], 0.12, 0.009, 0.009, { touch: false, segments: 8 });
    }
    if (kind === 'entrance') { box('metal', '#8d7a4c', r + 0.05, 1.2, 0.13, r + 0.16, 1.6, 0.142, 0.004); for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) b.tube('metal', '#d6d0bd', [x + r + 0.082 + k * 0.045, y + 1.25 + i * 0.055, face + out * 0.145], 0.008, 0.01, 0.01, { touch: false, turn: [Math.PI / 2, 0, 0], segments: 8 }); }
    else for (const [cy, lean] of [[0.42, 0.05], [0.8, -0.04], [1.2, 0.12], [1.62, -0.09], [2.05, 0.03]] as const) board(0, cy, w + 0.34, 0.19, lean, 0.15 + Math.abs(lean) * 0.1, lean > 0 ? '#97805e' : '#a58d6b');
  } else if (kind === 'roller') {
    // Slats of a door that was let down for the last time, in two rails.
    const n = 24, steel = ['#6f7a80', '#687379', '#747f85'] as const;
    for (let i = 0; i < n; i++) { const p = 0.1 + ((h - 0.1) * i) / n; box('metal', steel[i % 3]!, -r + 0.06, p, -0.1, r - 0.06, p + (h - 0.1) / n - 0.012, -0.055, 0.01); }
    box('matte', '#1c1d1c', -r + 0.06, 0, -0.1, r - 0.06, 0.04, -0.05); box('metal', '#565d60', -r + 0.06, 0.04, -0.1, r - 0.06, 0.11, -0.035, 0.008);
    for (const s of [-1, 1]) box('metal', '#4b5154', s > 0 ? r - 0.1 : -r, 0, -0.1, s > 0 ? r : -r + 0.1, h, 0.075, 0.006);
    box('metal', '#4b5154', -r - 0.06, h - 0.02, -0.05, r + 0.06, h + 0.24, 0.17, 0.02);
    box('metal', '#2b2e2f', -0.16, 0.3, -0.05, 0.16, 0.33, -0.01, 0.008);
  } else if (kind === 'papered' || kind === 'sliding') {
    // Large panes. Somebody hung newspaper behind them, and not very straight.
    const frame = '#39403f', panes = 2, t = 0.05, foot = kind === 'sliding' ? 0.03 : 0;
    for (let i = 0; i < panes; i++) {
      const a = -r + t + ((w - t) * i) / panes, c = -r + ((w - t) * (i + 1)) / panes;
      box('gloss', '#161b1b', a, foot + t, -0.112, c, h - t, -0.11);
      const sheets = kind === 'sliding' ? 3 : 4;
      for (let k = 0; k < sheets * 3; k++) {
        const q = chance(i * 31 + k), cx = a + ((c - a) * ((k % sheets) + 0.5)) / sheets, cy = t + 0.3 + Math.floor(k / sheets) * 0.56;
        if (q < (kind === 'sliding' ? 0.45 : 0.16) || cy > h - 0.3) continue;
        b.box('matte', ['#a59d88', '#b2aa95', '#989079', '#aea38a'][Math.floor(q * 4)]!, [x + cx - 0.2, y + cy - 0.29, face - out * 0.107 - 0.001], [x + cx + 0.2, y + cy + 0.29, face - out * 0.107 + 0.001], { touch: false, turn: [0, 0, (chance(k + i * 5 + 2) - 0.5) * 0.12] });
      }
      box('gloss', frame, a - t, foot, -0.1, a, h, -0.045); box('gloss', frame, c, foot, -0.1, c + t, h, -0.045);
    }
    box('gloss', frame, -r, foot, -0.1, r, foot + t, -0.045); box('gloss', frame, -r, h - t, -0.1, r, h, -0.045);
    if (kind === 'sliding') { box('metal', '#8b8f8d', -r, 0, -0.1, r, 0.03, 0.16); box('gloss', frame, -r, h - 0.34, -0.1, r, h - 0.22, 0.02); for (const s of [-1, 1]) box('metal', '#a9adab', s * 0.1 - 0.012, 0.85, -0.045, s * 0.1 + 0.012, 1.35, -0.015, 0.005); } else box('concrete', '#8c8578', -r - 0.06, -0.07, -0.1, r + 0.06, 0, 0.12, 0.012);
  } else {
    // Two leaves of steel on rails, with ribs, rust below and a chain around the handles.
    const green = '#3d4a41';
    box('metal', '#4b4a45', -r - 0.15, h - 0.02, 0.03, r + 0.15, h + 0.1, 0.12);
    for (const s of [-1, 1]) {
      const a = s > 0 ? 0.01 : -r, c = s > 0 ? r : -0.01, n = 9;
      box('gloss', green, a, 0.03, -0.09, c, h - 0.02, -0.06);
      for (let i = 0; i <= n; i++) { const u = a + ((c - a) * i) / n; box('gloss', green, Math.max(a, u - 0.03), 0.03, -0.06, Math.min(c, u + 0.03), h - 0.02, -0.035); }
      box('gloss', '#33302a', a, 0.03, -0.035, c, 0.2, -0.028); box('gloss', green, a, 1.0, -0.035, c, 1.1, -0.02); box('gloss', green, a, h - 0.2, -0.035, c, h - 0.1, -0.02);
      box('metal', '#77756c', s * 0.13 - 0.015, 0.98, -0.02, s * 0.13 + 0.015, 1.4, 0.03, 0.006);
    }
    for (let i = 0; i < 7; i++) b.shape('metal', '#8a877c', new THREE.TorusGeometry(0.026, 0.006, 6, 10), [x - 0.13 + i * 0.043, y + 1.22 - Math.sin((i / 6) * Math.PI) * 0.05, face + out * 0.035], [i % 2 ? 0 : Math.PI / 2, 0, 0]);
    box('metal', '#6f6a58', -0.035, 1.05, 0.03, 0.035, 1.13, 0.06, 0.006);
  }
}
