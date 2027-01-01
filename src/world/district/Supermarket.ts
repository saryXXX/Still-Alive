import * as THREE from 'three';
import { en } from '../../i18n/en';
import type { Vec3 } from '../../physics/Physics';
import type { Passage } from '../../audio/hearing';
import type { Way } from '../flames';
import { picture } from '../apartment/textures';
import { Reply } from '../apartment/interactables';
import { gloss, matte, metal, Site, type Opening, DOOR_TOP } from '../apartment/Site';
import type { Frame } from '../apartment/Frame';
import type { DayLight } from '../dayLight';
import { KERB, TILIA as T } from './layout';
import { createPlaceLight, setOpening, shineIn, skyLight, throughOpening } from './light';
import { DistrictPlace, letters, weather, type PlaceParts } from './Place';

const NO = { touch: false } as const, S = Math.PI / 2, [X0, X1] = T.x, [Z0, Z1] = T.z, HIGH = T.high;
const STEEL = '#8d918f', SHELF = '#b3b4ab', RED = '#7c1f1d', PAINT = '#bfc1b4', DARK = '#23282a';
/** Boards of the long shelves: height, depth, and the free space above. The lowest one only carries crates. */
const BOARDS = [[0.58, 0.4, 0.38], [1.0, 0.4, 0.38], [1.42, 0.4, 0.42]] as const;
/** The long shelves: three double rows from west to east. Only some of their parts still hold something. */
export const ROWS = [-63.55, -60.6, -57.7] as const, ROW = { from: 20.85, parts: 6 } as const;
const STOCKED: readonly (readonly [row: number, side: 'north' | 'south', part: number])[] = [
  [0, 'north', 1], [0, 'north', 4], [0, 'south', 2], [0, 'south', 5], [1, 'north', 0], [1, 'north', 3], [1, 'south', 1], [1, 'south', 4], [2, 'north', 2], [2, 'north', 5], [2, 'south', 0], [2, 'south', 3],
];

/** A wire or a rod between two points. */
export const rod = (from: Vec3, to: Vec3, r: number, sides = 6): { shape: THREE.BufferGeometry; middle: Vec3 } => {
  const a = new THREE.Vector3(...from), c = new THREE.Vector3(...to), way = c.clone().sub(a), middle = a.clone().add(c).multiplyScalar(0.5);
  return { shape: new THREE.CylinderGeometry(r, r, way.length(), sides, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())), middle: [middle.x, middle.y, middle.z] };
};

/** The sales room of the supermarket on the avenue. Forty people stood in it on the last day, and most shelves are empty since. */
export class Supermarket extends DistrictPlace {
  private readonly tubes = this.shining('#eef4ea', 2.2);
  /** Newspaper in front of the windows, with daylight behind it. */
  private readonly papers = this.shining('#ffffff', 1);

  constructor(parts: PlaceParts) {
    super(parts, createPlaceLight([X0, KERB, Z0], [X1, KERB + HIGH, Z1], { place: 'tilia' }), [0, KERB, 0]);
    this.ceiling = HIGH; this.b.edges = 3;
    this.room();
    this.windows();
    this.rows();
    this.chillers();
    this.chests();
    this.coolers();
    this.counter();
    this.tills();
    this.fruit();
    this.bread();
    this.desk();
    this.trolleys();
    this.ceilings();
    this.leftovers();
    this.settle([X0, Z0, X1, Z1], 40);
  }

  // Somebody pushed the glass apart, and since then it is open.
  override get passages(): Passage[] { return [...super.passages, { rooms: ['tilia', 'avenue'], open: 0.4 }]; }
  override get ways(): Way[] { return [...super.ways, { across: 'x', wall: X0 - 0.2, from: T.gap[0], to: T.gap[1], floor: KERB, open: 1 }]; }

  private room(): void {
    const { b } = this, grey = '#a3a196', [y0, y1] = T.glass;
    b.box('terrazzo', '#a8a498', [X0 - 0.3, -0.12, Z0 - 0.2], [X1 + 0.1, 0.006, Z1 + 0.2], { grain: 0 }); b.solid([X0 - 0.3, -0.3, Z0 - 0.2], [X1 + 0.1, 0, Z1 + 0.2]);
    b.footprints.length = 0;
    b.box('wall', '#c3c0b4', [X0 - 0.1, HIGH, Z0 - 0.1], [X1 + 0.1, HIGH + 0.08, Z1 + 0.1]);
    const pane = ([from, to]: readonly [number, number]): Opening => ({ from, to, y0, y1 });
    this.wall('z', X0 - 0.14, X0, Z0, Z1, [null, PAINT], [pane(T.papers[0]), pane(T.papers[1]), { from: T.gap[0], to: T.gap[1], y0: 0, y1: 2.25 }, pane(T.papers[2])]);
    this.wall('x', Z1, Z1 + 0.14, X0, X1, [PAINT, null], T.southPapers.map(pane));
    this.wall('x', Z0 - 0.1, Z0, X0, X1, [null, PAINT]);
    // The same wall is the store's on the other side.
    this.wall('z', X1, X1 + 0.07, Z0, Z1, [PAINT, grey], [{ from: T.inner[0], to: T.inner[1], y0: 0, y1: DOOR_TOP }]);
    const middle = X1 + 0.075, door = this.door('tilia-store-door', 'z', middle, T.inner[0], T.inner[1], ['tilia', 'depot'], { name: 'storeDoor', into: -1, leaf: (a0, a1, top) => {
      b.box('metal', '#6d736b', [middle - 0.021, 0.008, a0], [middle + 0.021, top, a1], { grain: 1, round: 0.004 });
      for (const s of [-1, 1]) {
        const face = (d: number, e: number): [number, number] => (s > 0 ? [middle + d, middle + e] : [middle - e, middle - d]), put = (c: string, d: number, e: number, p0: number, q0: number, p1: number, q1: number, round = 0.003) => { const [p, q] = face(d, e); b.box('metal', c, [p, q0, p0], [q, q1, p1], { round }); };
        // Steel where trolleys push it open, and a round window above.
        put('#8b8f8b', 0.021, 0.025, a0 + 0.06, 0.12, a1 - 0.06, 0.95); put('#8f8d85', 0.021, 0.029, a0 + 0.028, 0.98, a0 + 0.078, 1.16); put('#a19a8c', 0.029, 0.066, a0 + 0.045, 1.06, a0 + 0.062, 1.077); put('#a19a8c', 0.055, 0.07, a0 + 0.045, 1.059, a0 + 0.17, 1.078);
        const [p, q] = face(0.021, 0.026), m = (a0 + a1) / 2;
        b.shape('matte', '#1b1d1c', new THREE.CircleGeometry(0.15, 28), [s > 0 ? q : p, 1.56, m], [0, s * S, 0]); b.shape('metal', STEEL, new THREE.TorusGeometry(0.155, 0.014, 8, 30), [s > 0 ? q : p, 1.56, m], [0, S, 0]);
      }
    } });
    door.title = en.tilia.inner;
    this.board([X1 - 0.012, 2.3, (T.inner[0] + T.inner[1]) / 2], -S, 0.9, 0.2, (c, w, h) => { c.fillStyle = '#ded8c6'; c.fillRect(0, 0, w, h); letters(c, en.tilia.staff, w / 2, h * 0.54, h * 0.6, RED, { fit: w * 0.9 }); weather(c, w, h, 0.5, 5); }, { pixels: 256 });
    // Two columns hold the house above. A red band runs around the room, as in every shop of this chain.
    for (const [x, z] of [[20.62, ROWS[0]], [20.62, ROWS[2]]] as const) { b.box('wall', PAINT, [x - 0.2, 0, z - 0.2], [x + 0.2, HIGH, z + 0.2]); b.box('gloss', RED, [x - 0.21, 2.45, z - 0.21], [x + 0.21, 2.6, z + 0.21], NO); b.box('metal', STEEL, [x - 0.215, 0, z - 0.215], [x + 0.215, 0.5, z + 0.215], { ...NO, round: 0.01 }); b.solid([x - 0.21, 0, z - 0.21], [x + 0.21, HIGH, z + 0.21]); }
    for (const [p, q] of [[[X0, Z0], [X1, Z0 + 0.008]], [[X0, Z1 - 0.008], [X1, Z1]], [[X1 - 0.008, Z0], [X1, Z1]], [[X0, Z0], [X0 + 0.008, Z1]]] as const) b.box('gloss', RED, [p[0], 2.78, p[1]], [q[0], 2.96, q[1]], NO);
  }

  /** Frames, and newspaper that glows when the sun is behind it. */
  private windows(): void {
    const { b } = this, [y0, y1] = T.glass, h = y1 - y0;
    if (Site.canDraw) this.papers.emissiveMap = this.papers.map = picture(1024, 812, (c) => {
      const { width: w, height: q } = c.canvas, r = (i: number, k: number) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
      c.fillStyle = '#f4f1e4'; c.fillRect(0, 0, w, q);
      for (let i = 0; i < 24; i++) {
        const row = Math.floor(i / 6), cx = ((i % 6) + 0.5) * (w / 6) + (r(i, 1) - 0.5) * 24, cy = (row + 0.5) * (q / 4) + (r(i, 2) - 0.5) * 20, sw = w / 6 + 26, sh = q / 4 + 26;
        // One sheet has come down, and two hang by a corner.
        if (i === 15) continue;
        c.save(); c.translate(cx, cy); c.rotate((r(i, 3) - 0.5) * (i === 9 || i === 20 ? 0.5 : 0.07));
        const tone = 92 + r(i, 4) * 34; c.fillStyle = `rgb(${tone + 14} ${tone + 2} ${tone - 24})`; c.fillRect(-sw / 2, -sh / 2, sw, sh);
        c.fillStyle = 'rgb(38 30 22 / 0.5)'; c.fillRect(-sw * 0.42, -sh * 0.43, sw * (0.4 + 0.42 * r(i, 5)), sh * 0.07);
        for (let k = 0; k < 3; k++) { if (k === Math.floor(r(i, 6) * 3)) { c.fillStyle = 'rgb(38 30 22 / 0.3)'; c.fillRect(-sw * 0.42 + k * sw * 0.29, -sh * 0.3, sw * 0.26, sh * 0.3); } c.fillStyle = 'rgb(38 30 22 / 0.22)'; for (let y = k === Math.floor(r(i, 6) * 3) ? 0.05 : -0.3; y < 0.42; y += 0.045) c.fillRect(-sw * 0.42 + k * sw * 0.29, y * sh, sw * 0.26 * (0.8 + 0.2 * r(i * 7 + k, y * 90)), sh * 0.016); }
        c.strokeStyle = 'rgb(30 24 16 / 0.35)'; c.lineWidth = 2; c.strokeRect(-sw / 2, -sh / 2, sw, sh); c.restore();
      }
    });
    const hang = (at: Vec3, turn: number, w: number) => b.mesh(new THREE.PlaneGeometry(w, h), this.papers, at, [0, turn, 0]);
    for (const [from, to] of T.papers) {
      hang([X0 - 0.09, (y0 + y1) / 2, (from + to) / 2], S, to - from);
      for (const z of [from, (from + to) / 2 - 0.025, to - 0.05]) b.box('gloss', '#4b5250', [X0 - 0.085, y0, z], [X0 - 0.03, y1, z + 0.05], NO);
      for (const y of [y0, y1 - 0.05]) b.box('gloss', '#4b5250', [X0 - 0.085, y, from], [X0 - 0.03, y + 0.05, to], NO);
      b.box('concrete', '#a9a498', [X0 - 0.09, y0 - 0.02, from], [X0 + 0.05, y0 + 0.006, to], { ...NO, round: 0.006 });
    }
    for (const [from, to] of T.southPapers) {
      hang([(from + to) / 2, (y0 + y1) / 2, Z1 + 0.09], Math.PI, to - from);
      for (const x of [from, (from + to) / 2 - 0.025, to - 0.05]) b.box('gloss', '#4b5250', [x, y0, Z1 + 0.03], [x + 0.05, y1, Z1 + 0.085], NO);
      for (const y of [y0, y1 - 0.05]) b.box('gloss', '#4b5250', [from, y, Z1 + 0.03], [to, y + 0.05, Z1 + 0.085], NO);
      b.box('concrete', '#a9a498', [from, y0 - 0.02, Z1 - 0.05], [to, y0 + 0.006, Z1 + 0.09], { ...NO, round: 0.006 });
    }
    const [g0, g1] = T.gap, y = KERB + (y0 + y1) / 2;
    setOpening(this.light, 0, [X0, y, (T.papers[0][0] + T.papers[2][1]) / 2], [0, h / 2, (T.papers[2][1] - T.papers[0][0]) / 2], [1, 0, 0]);
    setOpening(this.light, 1, [X0 - 0.1, KERB + 1.12, (g0 + g1) / 2], [0, 1.12, (g1 - g0) / 2], [1, 0, 0]);
    setOpening(this.light, 2, [(T.southPapers[0][0] + T.southPapers[1][1]) / 2, y, Z1], [(T.southPapers[1][1] - T.southPapers[0][0]) / 2, h / 2, 0], [0, 0, -1]);
    // Glass in both leaves of the door.
    for (const [a, c] of [[-60.38, g0 - 0.03], [g1 + 0.03, -57.92]] as const) b.box('glass', '#b9ccd2', [X0 - 0.27, 0.09, a], [X0 - 0.262, 2.25, c]);
  }

  /** Long shelves on both sides of a back of steel. */
  private rows(): void {
    const { b } = this, { from: a, parts } = ROW, c = a + parts;
    ROWS.forEach((z, row) => {
      b.box('matte', '#9da098', [a, 0.1, z - 0.014], [c, 1.86, z + 0.014]);
      for (let i = 0; i <= parts; i++) b.box('metal', STEEL, [a + i - 0.02, 0, z - 0.03], [a + i + 0.02, 1.88, z + 0.03], { ...NO, round: 0.004 });
      b.solid([a - 0.03, 0, z - 0.47], [c + 0.03, 1.88, z + 0.47]);
      for (const side of ['north', 'south'] as const) {
        const f = this.frame(0, z + (side === 'south' ? 0.014 : -0.014), side), has = STOCKED.filter(([r, s]) => r === row && s === side).map(([, , part]) => part);
        const bare = this.add(new Reply(`tilia-bare-${row + 1}-${side}`, 'bare', en.tilia.bare)); bare.at = f.at(a + parts / 2, 1, 0.4);
        b.owned({ thing: bare }, () => {
          f.box(matte(SHELF), [a, 0.12, 0], [c, 0.15, 0.45]); f.box(matte('#5b605d'), [a, 0, 0.02], [c, 0.12, 0.41]);
          for (const [y, deep] of BOARDS) f.box(matte(SHELF), [a, y - 0.022, 0], [c, y, deep], { round: 0.003 });
          // Hands cannot reach between the boards without meeting the shelf.
          for (let i = 0; i < parts; i++) if (!has.includes(i)) for (const [y, deep, clear] of BOARDS) f.touch([a + i + 0.03, y, 0.02], [a + i + 0.97, y + clear, deep - 0.03]);
        });
        for (const [y, deep] of [[0.15, 0.45], ...BOARDS] as const) {
          f.box(gloss(RED), [a, y - 0.034, deep], [c, y + 0.008, deep + 0.006], NO);
          for (let i = 0; i < parts * 4; i++) { const r = Math.abs(Math.sin((i + row * 31 + y * 17) * 12.9898) * 43758.5453) % 1; if (r > (has.includes(Math.floor(i / 4)) ? 0.15 : 0.62)) f.box({ material: 'cloth', colour: r > 0.93 ? '#c9b23c' : '#dcd7c8' }, [a + i * 0.25 + 0.06 + r * 0.06, y - 0.03, deep + 0.006], [a + i * 0.25 + 0.13 + r * 0.06, y + 0.004, deep + 0.0075], NO); }
        }
        for (const part of has) {
          const id = `tilia-shelf-${STOCKED.findIndex(([r, s, p]) => r === row && s === side && p === part) + 1}`;
          this.shelving(id, 'shelf', f.at(a + part + 0.5, 1, 0.3), 6, 2, BOARDS.map(([y, deep, clear]) => f.shelf([a + part + 0.04, y, 0.03], [a + part + 0.96, deep - 0.02], clear)));
        }
        // Broken cartons at the bottom, where people did not look twice.
        for (let i = 0; i < parts; i++) { const r = Math.abs(Math.sin((i * 7 + row * 13 + (side === 'north' ? 3 : 0)) * 78.233) * 9631.7) % 1; if (r > 0.55) { const at = f.at(a + i + 0.5, 0.16, 0.2); b.box('cloth', ['#a98f63', '#9b8054', '#b39a70'][i % 3]!, [at[0] - 0.19, at[1], at[2] - 0.13], [at[0] + 0.19, at[1] + 0.02 + 0.1 * (r - 0.5), at[2] + 0.13], { ...NO, turn: [0, r * 2.4, 0.04] }); } }
      }
      // Ends of sheet steel.
      for (const x of [a - 0.02, c + 0.02]) b.box('matte', '#a7a99f', [x - 0.01, 0, z - 0.46], [x + 0.01, 1.86, z + 0.46], { round: 0.003 });
    });
  }

  private chiller(f: Frame, u: number, wide: number, id: string | null): void {
    const { b } = this, white = gloss('#c4c7c1'), high = 2.0;
    f.box(white, [u, 0, 0], [u + 0.03, high, 0.8]); f.box(white, [u + wide - 0.03, 0, 0], [u + wide, high, 0.8]); f.box(gloss('#a9adaa'), [u, 0, 0], [u + wide, high, 0.05]); f.box(white, [u, high, 0], [u + wide, high + 0.22, 0.86], { round: 0.012 }); f.box(white, [u, 0, 0.05], [u + wide, 0.4, 0.86], { round: 0.012 });
    f.box(matte(DARK), [u + 0.03, 0.03, 0.86], [u + wide - 0.03, 0.12, 0.865], NO); f.box(gloss('#3d6a78'), [u, high + 0.04, 0.86], [u + wide, high + 0.18, 0.864], NO);
    const boards = [[0.42, 0.76], [0.86, 0.6], [1.26, 0.56], [1.64, 0.5]] as const;
    const draw = () => { for (const [y, deep] of boards) f.box(metal('#989c9a'), [u + 0.03, y - 0.018, 0.05], [u + wide - 0.03, y, deep], { round: 0.003 }); };
    for (const [y, deep] of boards) f.box(gloss('#cfd0c8'), [u + 0.03, y - 0.04, deep], [u + wide - 0.03, y + 0.02, deep + 0.006], NO);
    if (id) { draw(); this.shelving(id, 'chiller', f.at(u + wide / 2, 1.1, 0.5), 6, 2, boards.slice(1).map(([y, deep]) => f.shelf([u + 0.06, y, 0.09], [u + wide - 0.06, deep - 0.03], 0.34)), 'fridge'); }
    else { const thing = this.things.find((one) => one.id === 'tilia-cold') ?? this.add(new Reply('tilia-cold', 'chiller', en.tilia.cold)); thing.at = f.at(u + wide / 2, 1, 0.6); b.owned({ thing }, () => { draw(); for (const [y, deep] of boards) f.touch([u + 0.04, y, 0.06], [u + wide - 0.04, y + 0.34, deep - 0.02]); }); }
    f.solid([u, 0, 0], [u + wide, high + 0.22, 0.87]);
  }
  /** Open cold shelves along the back wall, where the milk was. */
  private chillers(): void { const f = this.frame(0, Z0, 'south'); for (let i = 0; i < 7; i++) this.chiller(f, 20.9 + i * 1.05, 1.04, i === 1 ? 'tilia-chiller-1' : i === 3 ? 'tilia-chiller-2' : i === 5 ? 'tilia-chiller-3' : null); }

  /** Freezers one could look into from above. Their lids are pushed aside, and the ice has run out below them. */
  private chests(): void {
    const { b } = this;
    for (const [i, z] of [-65.3, -63.35, -61.4].entries()) {
      const [x0, x1, z0, z1] = [28.48, 29.36, z - 0.93, z + 0.93], white = '#c4c7c1', t = 0.05;
      b.box('gloss', white, [x0, 0.06, z0], [x0 + t, 0.86, z1], { round: 0.01 }); b.box('gloss', white, [x1 - t, 0.06, z0], [x1, 0.86, z1], { round: 0.01 }); b.box('gloss', white, [x0, 0.06, z0], [x1, 0.86, z0 + t], { round: 0.01 }); b.box('gloss', white, [x0, 0.06, z1 - t], [x1, 0.86, z1], { round: 0.01 });
      b.box('matte', DARK, [x0 + 0.05, 0, z0 + 0.05], [x1 - 0.05, 0.07, z1 - 0.05]); b.box('gloss', '#8f9c9f', [x0 + t, 0.3, z0 + t], [x1 - t, 0.34, z1 - t]); b.box('gloss', RED, [x0 - 0.004, 0.66, z0 + 0.02], [x0, 0.76, z1 - 0.02], NO);
      for (const x of [x0, x1 - 0.03]) b.box('metal', STEEL, [x, 0.86, z0], [x + 0.03, 0.9, z1], NO);
      b.box('glass', '#b6cbd0', [x0 + 0.02, 0.885, z0 + 0.02], [x1 - 0.02, 0.892, z0 + 0.95]); b.box('glass', '#b6cbd0', [x0 + 0.02, 0.9, z0 + 0.1 + i * 0.05], [x1 - 0.02, 0.907, z0 + 1.0 + i * 0.05]);
      b.solid([x0, 0, z0], [x1, 0.9, z1]);
      if (i !== 1) this.shelving(`tilia-chest-${i ? 2 : 1}`, 'chest', [x0 + 0.44, 0.6, z + 0.45], 5, 3, [{ corner: [x0 + 0.1, 0.345, z1 - 0.1], across: [0, -0.82], forward: [0.66, 0], clear: 0.5, part: null }], 'freezer');
      b.shape('gloss', '#8f9a99', new THREE.CircleGeometry(0.4, 26).rotateX(-S).scale(0.7, 1, 1.3 + i * 0.2), [x0 - 0.15, 0.0085 + i * 0.0006, z]);
    }
    b.model('wet-floor', [27.75, 0.006, -62.4], 0.5); b.solid(...b.boxOf('wet-floor', [27.75, 0, -62.4], 0.5));
  }

  /** Drinks behind glass doors along the south wall. */
  private coolers(): void {
    const f = this.frame(0, Z1 - 0.02, 'north'), white = gloss('#c4c7c1');
    for (let i = 0; i < 6; i++) {
      const u = 23.2 + i * 0.94;
      f.carcass(white, [u, 0.12], [u + 0.92, 2.05], 0.64, [0.6, 1.08, 1.56]); f.box(matte('#2b2f2d'), [u, 0, 0.05], [u + 0.92, 0.12, 0.6]); f.box(gloss(RED), [u, 2.05, 0], [u + 0.92, 2.3, 0.68], { round: 0.01 }); f.solid([u, 0, 0], [u + 0.92, 2.3, 0.7]);
      const door = f.door(`tilia-cooler-${i + 1}`, 'cooler', { material: 'glass', colour: '#c3d3d6' }, [u + 0.02, 0.14], [u + 0.9, 2.03], 0.64, { hinge: i % 2 ? 'end' : 'start', thick: 0.03, angle: 1.5, pushes: true,
        extra: () => { for (const [a0, y0, a1, y1] of [[u + 0.02, 0.14, u + 0.07, 2.03], [u + 0.85, 0.14, u + 0.9, 2.03], [u + 0.07, 0.14, u + 0.85, 0.2], [u + 0.07, 1.97, u + 0.85, 2.03]] as const) f.box(metal('#4a4d4b'), [a0, y0, 0.638], [a1, y1, 0.672], { round: 0.004 }); } });
      this.storage(door, 5, 2, [0.62, 1.1, 1.58].map((y) => f.shelf([u + 0.05, y, 0.08], [u + 0.87, 0.56], 0.38)), 'fridge');
    }
  }

  /** Cheese and meat behind curved glass, in the far corner from the door. */
  private counter(): void {
    const { b } = this, [x0, x1, back, front] = [15.5, 19.5, -66.35, -65.4];
    b.box('tile', '#cfd2ca', [X0 + 0.002, 0, Z0], [19.9, 2.2, Z0 + 0.012], { ...NO, grain: 0 });
    b.box('gloss', '#c4c7c1', [x0, 0.1, back], [x1, 0.86, front], { round: 0.01 }); b.box('matte', DARK, [x0 + 0.05, 0, back + 0.05], [x1 - 0.05, 0.1, front - 0.08]); b.box('gloss', RED, [x0, 0.3, front], [x1, 0.72, front + 0.012], { ...NO, round: 0.005 });
    b.box('metal', '#a3a7a5', [x0 + 0.03, 0.86, back + 0.28], [x1 - 0.03, 0.87, front - 0.02], NO); b.box('metal', STEEL, [x0, 0.86, back], [x1, 0.92, back + 0.28], { round: 0.008 });
    const glass = new THREE.CylinderGeometry(0.42, 0.42, x1 - x0 - 0.04, 20, 1, true, 0, S).rotateZ(S).rotateX(0);
    b.shape('glass', '#b9ccd2', glass, [(x0 + x1) / 2, 0.87, front - 0.44], [0, 0, 0]); b.box('metal', STEEL, [x0, 1.28, back + 0.26], [x1, 1.3, front - 0.42], { ...NO, round: 0.005 });
    for (const x of [x0, x1 - 0.03]) b.box('gloss', '#b9bcb5', [x, 0.86, back + 0.26], [x + 0.03, 1.28, front - 0.1], { round: 0.02 });
    // Trays with nothing but a rim of something dried.
    for (let i = 0; i < 7; i++) { const x = x0 + 0.1 + i * 0.55; b.box('metal', '#8f9391', [x, 0.871, back + 0.34], [x + 0.48, 0.9, front - 0.12], { ...NO, round: 0.006 }); b.box('matte', ['#5b4536', '#6a5a3c', '#4f3a30'][i % 3]!, [x + 0.03, 0.9, back + 0.37], [x + 0.45, 0.902, front - 0.15], NO); b.box('gloss', '#3f5f3a', [x + 0.02, 0.9, front - 0.14], [x + 0.46, 0.915, front - 0.125], NO); }
    const thing = this.things.find((one) => one.id === 'tilia-cold')!; b.owned({ thing }, () => b.touch([x0, 0.3, back + 0.26], [x1, 1.3, front + 0.02]));
    b.solid([x0, 0, back], [x1, 1.28, front]);
    this.board([(x0 + x1) / 2, 2.52, Z0 + 0.01], 0, 2.6, 0.36, (c, w, h) => { c.fillStyle = RED; c.fillRect(0, 0, w, h); letters(c, en.tilia.fresh, w / 2, h * 0.54, h * 0.56, '#eadfbf', { fit: w * 0.92 }); weather(c, w, h, 0.5, 31); });
    // A slicer nobody cleaned, and hooks.
    b.box('metal', '#a3a7a5', [16.2, 0.92, back + 0.03], [16.6, 0.98, back + 0.25], { round: 0.01 }); b.tube('metal', '#b7bab8', [16.4, 1.12, back + 0.14], 0.012, 0.14, 0.14, { ...NO, turn: [0, 0, S], segments: 28 }); b.box('metal', '#8f9391', [16.42, 0.98, back + 0.06], [16.56, 1.1, back + 0.22], { ...NO, round: 0.02 });
    b.tube('metal', STEEL, [17.2, 1.9, Z0 + 0.12], 3.2, 0.012, 0.012, { ...NO, turn: [0, 0, S], segments: 10 }); for (let i = 0; i < 9; i++) b.shape('metal', '#a9adab', new THREE.TorusGeometry(0.035, 0.005, 6, 14, 4.2), [15.8 + i * 0.35, 1.84, Z0 + 0.12], [0, S, 0]);
  }

  /** Three tills with a belt. The registers stand open. */
  private tills(): void {
    const { b } = this;
    for (const [i, z] of [-63.75, -61.75, -56.2].entries()) {
      const [x0, x1, z0, z1] = [16.7, 19.1, z - 0.32, z + 0.3], south = i === 2 ? -1 : 1, seat = z + south * 0.66;
      b.box('matte', '#8f928a', [x0, 0.08, z0], [x1, 0.8, z1]); b.box('matte', DARK, [x0 + 0.04, 0, z0 + 0.04], [x1 - 0.04, 0.08, z1 - 0.04]); b.box('gloss', RED, [x0 + 0.02, 0.42, south > 0 ? z0 - 0.008 : z1], [x1 - 0.02, 0.68, south > 0 ? z0 : z1 + 0.008], NO);
      b.box('metal', STEEL, [x0 - 0.02, 0.8, z0 - 0.03], [x1 + 0.02, 0.85, z1 + 0.03], { round: 0.012 }); b.box('matte', '#1d1f1f', [17.75, 0.851, z0 + 0.06], [x1 - 0.06, 0.858, z1 - 0.06], NO); b.tube('metal', '#a9adab', [x1 - 0.07, 0.855, z], 0.5, 0.018, 0.018, { ...NO, turn: [S, 0, 0], segments: 14 });
      b.box('glass', '#1f2a2c', [17.4, 0.851, z - 0.12], [17.66, 0.856, z + 0.12], NO); b.box('metal', '#9a9e9c', [x0 + 0.02, 0.85, z0 + 0.04], [17.3, 0.855, z1 - 0.04], NO);
      b.solid([x0 - 0.02, 0, z0 - 0.03], [x1 + 0.02, 0.86, z1 + 0.03]);
      const coins = this.add(new Reply(`tilia-register-${i + 1}`, 'till', en.tilia.till)); coins.at = [17.15, 1.1, z + south * 0.12];
      b.owned({ thing: coins }, () => b.model('register', [17.1, 0.855, z + south * 0.02], south > 0 ? 0 : Math.PI, { scale: 0.8 }));
      // Under the belt, on the side of whoever sat there.
      const f = this.frame(0, south > 0 ? z1 : z0, south > 0 ? 'south' : 'north'); f.box(matte('#6f726b'), [x0 + 0.3, 0.18, 0], [x1 - 0.5, 0.2, 0.17]); for (const u of [x0 + 0.3, x1 - 0.52]) f.box(matte('#6f726b'), [u, 0.18, 0], [u + 0.02, 0.56, 0.17]); f.solid([x0 + 0.3, 0.1, 0], [x1 - 0.5, 0.56, 0.17]);
      this.shelving(`tilia-till-${i + 1}`, 'till', f.at((x0 + x1) / 2, 0.4, 0.1), 8, 1, [f.shelf([x0 + 0.34, 0.202, 0.01], [x1 - 0.54, 0.155], 0.33)]);
      // A rack for sweets at the end of the belt, a number on a pole, a stool.
      for (const y of [0.35, 0.6, 0.85, 1.1]) b.box('metal', '#9a9e9c', [x1 + 0.06, y, z - 0.26], [x1 + 0.3, y + 0.012, z + 0.24], { round: 0.003 }); for (const q of [z - 0.25, z + 0.22]) b.box('metal', STEEL, [x1 + 0.05, 0, q], [x1 + 0.08, 1.3, q + 0.02], NO); b.solid([x1 + 0.03, 0, z - 0.27], [x1 + 0.31, 1.25, z + 0.25]);
      b.tube('metal', STEEL, [x0 + 0.1, 1.5, z - south * 0.2], 1.3, 0.016, 0.016, { ...NO, segments: 12 });
      for (const turn of [S, -S]) this.board([x0 + 0.1 + (turn > 0 ? 0.05 : -0.05), 2.22, z - south * 0.2], turn, 0.3, 0.3, (c, w, h) => { c.fillStyle = i === 1 ? '#d9cfae' : '#8f8b7d'; c.fillRect(0, 0, w, h); letters(c, en.tilia.tills(i + 1), w / 2, h * 0.55, h * 0.8, RED); }, { pixels: 96 });
      b.box('matte', '#3a3d3c', [x0 + 0.055, 2.065, z - south * 0.2 - 0.155], [x0 + 0.145, 2.375, z - south * 0.2 + 0.155], NO);
      const sx = 17.35 + (i === 1 ? 0.5 : 0); b.tube('matte', '#2c3336', [sx, 0.56, seat], 0.06, 0.17, 0.18, { segments: 24 }); b.tube('metal', STEEL, [sx, 0.28, seat], 0.52, 0.022, 0.022, { ...NO, segments: 12 }); b.tube('metal', '#5b605e', [sx, 0.018, seat], 0.036, 0.2, 0.21, { ...NO, segments: 24 }); b.solid([sx - 0.17, 0, seat - 0.17], [sx + 0.17, 0.6, seat + 0.17]);
    }
    // What was allowed, on the post beside the entrance. And what Ines wrote on the last day.
    this.board([X0 + 0.012, 1.5, -57.98], S, 0.36, 0.5, (c, w, h) => { c.fillStyle = '#d9c24a'; c.fillRect(0, 0, w, h); const [a, d] = en.tilia.two; letters(c, a!, w / 2, h * 0.36, h * 0.16, '#26231f', { fit: w * 0.9 }); letters(c, d!, w / 2, h * 0.62, h * 0.13, '#26231f', { fit: w * 0.9 }); weather(c, w, h, 0.6, 3); }, { pixels: 256 });
    this.paper('tilia-note', 'letter', 'tiliaNote', [18.3, 0.862, -61.78], [-S, 0, 0.3], 0.16, 0.21, '#e9e0c6');
  }

  /** Sloping stands for fruit and vegetables, back to back, and an old scale. */
  private fruit(): void {
    const { b } = this, [x0, x1, z] = [20.9, 25.3, -55.35];
    b.box('wood', '#7f6242', [x0, 0, z - 0.5], [x1, 0.5, z + 0.5]); b.solid([x0, 0, z - 0.62], [x1, 0.95, z + 0.62]); b.box('wood', '#8f6f4a', [x0, 0.5, z - 0.03], [x1, 1.06, z + 0.03]);
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {
      const x = x0 + 0.32 + i * 0.63, at: Vec3 = [x, 0.52, z + s * 0.3], id = (s < 0 ? { 1: 1, 4: 2 } : { 2: 3, 5: 4 })[i as 1];
      b.model('crate', at, S, { scale: 1.04, touch: !id });
      if (id) this.shelving(`tilia-fruit-${id}`, 'fruit', at, 3, 2, [{ corner: [x - 0.17 * s, 0.55, z + s * 0.09], across: [0.34 * s, 0], forward: [0, 0.42 * s], clear: 0.42, part: null }]);
      // Dry leaves and a stain in the others.
      else for (let k = 0; k < 4; k++) { const r = Math.abs(Math.sin((i * 5 + k * 3 + s) * 12.9898) * 43758.5453) % 1; b.box('cloth', ['#5b5a33', '#6f5a34', '#4d4a2c'][k % 3]!, [x - 0.12 + r * 0.16, 0.548, z + s * (0.16 + 0.07 * k)], [x - 0.04 + r * 0.16, 0.553, z + s * (0.16 + 0.07 * k) + 0.05], { ...NO, turn: [0, r * 6, 0.1] }); }
    }
    for (const x of [x0 + 0.1, x1 - 0.1]) b.tube('metal', STEEL, [x, 1.55, z], 1.1, 0.014, 0.014, { ...NO, segments: 10 });
    for (const turn of [0, Math.PI]) this.board([(x0 + x1) / 2, 2.0, z + (turn ? -0.012 : 0.012)], turn, x1 - x0 - 0.2, 0.3, (c, w, h) => { c.fillStyle = '#3f5f3a'; c.fillRect(0, 0, w, h); letters(c, en.tilia.fruit, w / 2, h * 0.54, h * 0.62, '#eadfbf', { fit: w * 0.9 }); weather(c, w, h, 0.5, 9); }, { pixels: 768 });
    b.model('wood-crate', [26.05, 0, -55.2], 0.3); b.solid(...b.boxOf('wood-crate', [26.05, 0, -55.2], 0.3)); b.model('wood-crate', [26.1, 0.35, -55.23], 0.12);
  }

  /** Bread lay here, for an hour each morning. */
  private bread(): void {
    const f = this.frame(X1, 0, 'west'), wood = { material: 'wood', colour: '#8f6d45' } as const, [u0, u1] = [-58.2, -54.4];
    f.carcass(wood, [u0, 0], [u1, 2.0], 0.5, [], true); f.solid([u0, 0, 0], [u1, 2.0, 0.5]); f.box(wood, [(u0 + u1) / 2 - 0.02, 0, 0.012], [(u0 + u1) / 2 + 0.02, 2.0, 0.5]);
    const half = (u1 - u0) / 2;
    for (let k = 0; k < 2; k++) {
      const a = u0 + k * half + 0.02, c = a + half - 0.04, boards = [0.5, 0.95, 1.4] as const;
      for (const y of boards) for (let i = 0; i < 6; i++) f.box(wood, [a, y - 0.02, 0.03 + i * 0.075], [c, y, 0.085 + i * 0.075], NO);
      this.shelving(`tilia-bread-${k + 1}`, 'bread', f.at((a + c) / 2, 1, 0.3), 8, 2, boards.map((y) => f.shelf([a + 0.05, y, 0.04], [c - 0.05, 0.46], 0.4)));
    }
    this.board([X1 - 0.51, 2.16, (u0 + u1) / 2], -S, 1.5, 0.3, (c, w, h) => { c.fillStyle = '#6b4a2b'; c.fillRect(0, 0, w, h); letters(c, en.tilia.bread, w / 2, h * 0.54, h * 0.66, '#eadfbf'); weather(c, w, h, 0.4, 17); });
  }

  private desk(): void {
    const { b } = this, [x0, x1, z0, z1] = [16.2, 19.4, -54.5, -53.95];
    b.box('matte', '#8f928a', [x0, 0, z0], [x1, 1.0, z0 + 0.05]); b.box('matte', '#8f928a', [x0, 0, z0 + 0.05], [x0 + 0.05, 1.0, z1]); b.box('matte', '#8f928a', [x1 - 0.05, 0, z0 + 0.05], [x1, 1.0, z1]); b.box('matte', '#a5a79d', [x0 + 0.05, 0.48, z0 + 0.05], [x1 - 0.05, 0.5, z1 - 0.02]); b.box('matte', '#6f726b', [x0 + 0.05, 0.03, z0 + 0.05], [x1 - 0.05, 0.06, z1 - 0.02]);
    b.box('gloss', RED, [x0, 0.2, z0 - 0.01], [x1, 0.8, z0], { ...NO, round: 0.004 }); b.box('wood', '#8a6b4a', [x0 - 0.03, 1.0, z0 - 0.05], [x1 + 0.03, 1.04, z1 + 0.03], { round: 0.008 }); b.solid([x0, 0, z0], [x1, 1.04, z1]);
    const f = this.frame(0, z0 + 0.05, 'south');
    this.shelving('tilia-desk', 'desk', [(x0 + x1) / 2, 0.5, z1], 8, 2, [0.062, 0.502].map((y) => f.shelf([x0 + 0.1, y, 0.03], [x0 + 2.2, 0.46], 0.4)));
    this.board([(x0 + x1) / 2, 0.52, z0 - 0.0115], Math.PI, 1.5, 0.28, (c, w, h) => { c.fillStyle = RED; c.fillRect(0, 0, w, h); letters(c, en.tilia.desk, w / 2, h * 0.54, h * 0.6, '#eadfbf', { fit: w * 0.9 }); });
    this.paper('tilia-notice', 'notice', 'tiliaNotice', [X0 + 0.006, 1.5, -60.15], [0, S, 0.02], 0.3, 0.42, '#ece5ce');
    b.model('plant-large', [19.9, 0, -53.5], 1.1, { scale: 0.62 }); b.solid(...b.boxOf('plant-large', [19.9, 0, -53.5], 1.1, 0.5)); b.box('matte', '#3a3d3c', [18.5, 1.04, -54.4], [18.95, 1.07, -54.1], { round: 0.005 }); b.box('matte', '#1b1d1d', [18.54, 1.07, -54.2], [18.91, 1.36, -54.17], { round: 0.008 });
  }

  /** A basket of wire on four wheels, narrower in front so that one slides into the next. */
  private trolley(x: number, z: number, turn: number, id?: string, tilt = false): void {
    const { b } = this, c = Math.cos(turn), s = Math.sin(turn), at = (u: number, y: number, w: number): Vec3 => { const [v, q] = tilt ? [0.28 - w, u * 0.02 + y] : [y, w]; const [yy, ww] = tilt ? [v + 0.02, q - 0.5] : [v, q]; return [x + u * c + ww * s, yy, z - u * s + ww * c]; };
    const wire = (p: Vec3, q: Vec3, r = 0.0032, colour = '#a3a7a5', sides = 5) => { const { shape, middle } = rod(at(...p), at(...q), r, sides); b.shape('metal', colour, shape, middle); };
    // u runs from the handle to the front.
    const wide = (u: number) => 0.27 - 0.075 * ((u + 0.42) / 0.86), low = (u: number) => 0.46 + 0.1 * ((u + 0.42) / 0.86), [a, e] = [-0.42, 0.44], top = 0.98;
    const draw = () => {
      for (const y of [0, 0.2, 0.42, 0.66, 1]) { const rim = y === 1 ? 0.007 : 0.0035, h = (u: number) => low(u) + (top - low(u)) * y; for (const q of [-1, 1]) wire([a, h(a), q * wide(a)], [e, h(e), q * wide(e)], rim); for (const u of [a, e]) wire([u, h(u), -wide(u)], [u, h(u), wide(u)], rim); }
      for (let i = 0; i <= 9; i++) { const u = a + ((e - a) * i) / 9; for (const q of [-1, 1]) wire([u, low(u), q * wide(u)], [u, top, q * wide(u)]); wire([u, low(u), -wide(u)], [u, low(u), wide(u)]); }
      for (let i = 1; i < 6; i++) for (const u of [a, e]) { const q = -1 + i / 3; wire([u, low(u), q * wide(u)], [u, top, q * wide(u)]); } for (let i = 1; i < 4; i++) wire([a, low(a), (-1 + i / 2) * wide(a)], [e, low(e), (-1 + i / 2) * wide(e)]);
      for (const q of [-1, 1]) { wire([a - 0.02, 0.12, q * 0.25], [a - 0.02, 1.02, q * 0.26], 0.011, STEEL, 8); wire([a - 0.02, 0.13, q * 0.25], [e - 0.02, 0.13, q * 0.19], 0.011, STEEL, 8); wire([a - 0.02, 1.02, q * 0.26], [a - 0.1, 1.03, q * 0.26], 0.009, STEEL, 8); for (const [u, w] of [[a, 0.25], [e - 0.06, 0.19]] as const) { const p = at(u, 0.055, q * w); b.ball('matte', '#1c1d1d', p, tilt ? [0.05, 0.02, 0.05] : [0.05, 0.055, 0.022], [0, turn, 0]); } }
      const { shape, middle } = rod(at(a - 0.1, 1.03, -0.27), at(a - 0.1, 1.03, 0.27), 0.016, 12); b.shape('gloss', RED, shape, middle);
    };
    const corner = [at(a - 0.1, 0, -0.27), at(a - 0.1, 0, 0.27), at(e, 1.03, -0.27), at(e, 1.03, 0.27)], min = [0, 1, 2].map((i) => Math.min(...corner.map((p) => p[i]!))) as unknown as Vec3, max = [0, 1, 2].map((i) => Math.max(...corner.map((p) => p[i]!))) as unknown as Vec3;
    if (id) b.owned({ thing: this.container(id, 'trolley', [x, 0.7, z], 5, 3) }, () => { draw(); b.touch([min[0], 0.05, min[2]], max); }); else draw();
    b.solid([min[0], 0, min[2]], [max[0], max[1], max[2]]);
  }
  /** One pushed into the other beside the door, and a few where people let go of them. */
  private trolleys(): void {
    const { b } = this;
    for (let i = 0; i < 8; i++) this.trolley(X0 + 0.42, -56.75 + i * 0.27, S);
    for (const x of [X0 + 0.08, X0 + 0.78]) { b.tube('metal', '#b9a238', [x, 0.5, -55.6], 2.9, 0.018, 0.018, { ...NO, turn: [S, 0, 0], segments: 12 }); for (const z of [-57.0, -55.6, -54.2]) b.tube('metal', '#b9a238', [x, 0.25, z], 0.5, 0.018, 0.018, { ...NO, segments: 12 }); }
    b.solid([X0 + 0.05, 0, -57.05], [X0 + 0.81, 1, -54.1]);
    this.trolley(24.7, -62.66, 1.45, 'tilia-trolley-1'); this.trolley(27.9, -56.9, 1.9, 'tilia-trolley-2'); this.trolley(22.1, -64.5, -0.16, undefined, true);
    // A broom leaning where somebody stopped.
    b.model('box', [21.25, 0, -58.45], 0.12, { scale: 0.9 }); b.solid(...b.boxOf('box', [21.25, 0, -58.45], 0.12, 0.9));
    this.luggage('tilia-box-1', 'box', [26.3, 0, -61.35], 0.08); b.solid(...b.boxOf('box', [26.3, 0, -61.35], 0.08));
  }

  /** Lamps, and signs on rods above each aisle. */
  private ceilings(): void {
    const { b, light } = this, places = [[22.2, -62.1], [22.2, -59.1], [26.0, -62.1], [26.0, -59.1], [22.2, -65.4], [26.0, -65.4], [22.6, -55.3], [26.4, -55.3], [17.6, -59.1], [17.6, -63.9], [17.6, -55.2]] as const;
    for (const [x, z] of places) { b.box('matte', '#b7b4aa', [x - 0.79, HIGH - 0.06, z - 0.12], [x + 0.79, HIGH, z + 0.12], NO); for (const q of [-0.05, 0.05]) b.mesh(new THREE.PlaneGeometry(1.5, 0.045), this.tubes, [x, HIGH - 0.062, z + q], [S, 0, 0]); }
    for (const [i, [x, z]] of ([[17.8, -60.4], [23.9, -62.1], [23.9, -58.6], [25.6, -55.4]] as const).entries()) light.uLampAt.value[i]!.set(x, KERB + HIGH - 0.14, z);
    for (const [i, z] of [-65.5, -62.08, -59.15, -56.75].entries()) {
      const [head, small] = en.tilia.aisles[i]!, y = 2.56;
      for (const turn of [S, -S]) this.board([20.3 + (turn > 0 ? 0.014 : -0.014), y, z], turn, 1.5, 0.42, (c, w, h) => { c.fillStyle = '#ded8c6'; c.fillRect(0, 0, w, h); c.fillStyle = RED; c.fillRect(0, 0, w * 0.17, h); letters(c, String(i + 1), w * 0.085, h * 0.55, h * 0.74, '#eadfbf'); letters(c, head!, w * 0.58, h * 0.36, h * 0.4, '#2b2622', { fit: w * 0.76 }); letters(c, small!, w * 0.58, h * 0.74, h * 0.24, '#5b5148', { fit: w * 0.76 }); weather(c, w, h, 0.35, i + 2); });
      b.box('matte', '#8f8b7d', [20.288, y - 0.21, z - 0.75], [20.312, y + 0.21, z + 0.75], NO); for (const q of [-0.6, 0.6]) b.tube('metal', STEEL, [20.3, (HIGH + y + 0.21) / 2, z + q], HIGH - y - 0.21, 0.004, 0.004, { ...NO, segments: 6 });
    }
  }

  /** Paper, packets and footprints of forty people in a hurry. */
  private leftovers(): void {
    const { b } = this, r = (i: number, k: number) => Math.abs(Math.sin((i + 41) * 12.9898 + k * 78.233) * 43758.5453) % 1;
    for (let i = 0; i < 170; i++) {
      const x = X0 + 1 + r(i, 1) * (X1 - X0 - 1.6), z = Z0 + 1 + r(i, 2) * (Z1 - Z0 - 1.6), s = 0.035 + r(i, 3) * 0.075;
      b.box(i % 3 ? 'cloth' : 'matte', ['#d6cfbd', '#b9a27c', '#c4c0b2', '#8f3b2c', '#5f7a86', '#c9b23c', '#8d8878'][i % 7]!, [x - s, 0.007, z - s * 0.7], [x + s, 0.009 + (i % 9 ? 0 : 0.03 * r(i, 5)), z + s * 0.7], { ...NO, turn: [0, r(i, 4) * 6, 0] });
    }
    // A sack of flour that burst in the first aisle, and what ran out of it.
    b.shape('cloth', '#cfcabb', new THREE.CircleGeometry(0.55, 24).rotateX(-S).scale(1.3, 1, 0.7), [23.2, 0.0095, -65.0]); b.shape('cloth', '#d8d3c4', new THREE.CircleGeometry(0.28, 20).rotateX(-S).scale(1.2, 1, 0.8), [23.35, 0.011, -65.1]);
    b.box('cloth', '#c9bfa4', [23.5, 0.008, -65.3], [23.8, 0.06, -65.05], { ...NO, round: 0.02, turn: [0, 0.5, 0] });
  }

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day), { uRoom, uLampLight } = this.light, paper = 0.13, door = 0.42;
    uRoom.value.set(0.02, 0.022, 0.028).addScaledVector(sky, 0.06); if (this.power) uRoom.value.add(new THREE.Vector3(0.12, 0.125, 0.112));
    shineIn(this.light, 0, sky, paper * 0.72); shineIn(this.light, 1, sky, door); shineIn(this.light, 2, sky, paper);
    this.papers.emissive.setRGB(sky.x, sky.y * 0.93, sky.z * 0.74); this.papers.emissiveIntensity = 0.85;
    for (let i = 0; i < 4; i++) uLampLight.value[i]!.set(2.1, 2.2, 2.0).multiplyScalar(this.power ? 1 : 0);
    this.light.bounce!.shine([throughOpening(sky, paper), throughOpening(sky, door), uLampLight.value[0]!]);
  }
}
