import * as THREE from 'three';
import type { DayLight } from '../dayLight';
import { BESIDE_WALL } from '../apartment/Frame';
import { cushion } from '../apartment/shapes';
import { DOOR_TOP, matte, wood, gloss } from '../apartment/Site';
import { HOME, TEO as T } from './layout';
import { doorway } from '../bounce';
import { createPlaceLight, setOpening, shineIn, skyLight, throughOpening } from './light';
import { DistrictPlace, letters, type PlaceParts } from './Place';
import { TEO_DOOR } from './Stairwell';

const WINDOWS = [[12.1, 14.1], [15.9, 17.3]] as const, HIGH = [0.9, 2.25] as const;
const PAINT = { living: '#a9b39c', bedroom: '#c7a98c' };

/** 9B. Teo, his wife and Mina left it in one evening. */
export class TeoFlat extends DistrictPlace {
  private readonly shade = this.shining('#ffcf96', 1.6);

  constructor(parts: PlaceParts) {
    super(parts, createPlaceLight([HOME[0] + T.x[0], HOME[1], T.z[0]], [HOME[0] + T.x[1], HOME[1] + 2.7, T.z[1]], { place: 'teo' }), HOME);
    const { b } = this, [x0, x1] = T.x, [z0, z1] = T.z;
    b.box('boards', '#e9d9c4', [x0, -0.2, z0], [x1, 0, z1], { grain: 0 });
    b.solid([x0, -0.2, z0 - 0.3], [x1 + 0.3, 0, z1 + 0.1]);
    b.footprints.length = 0;
    b.box('wall', '#dcd8ce', [x0 - 0.1, 2.7, z0 - 0.2], [x1 + 0.2, 2.8, z1 + 0.1]);
    const hole = ([a, c]: readonly [number, number]) => ({ from: a, to: c, y0: HIGH[0], y1: HIGH[1] });
    this.wall('x', -0.2, 0, x0 - 0.1, 15.25, [null, PAINT.living], [hole(WINDOWS[0])]);
    this.wall('x', -0.2, 0, 15.25, x1 + 0.2, [null, PAINT.bedroom], [hole(WINDOWS[1])]);
    for (const w of WINDOWS) this.pane(w, HIGH);
    this.wall('z', x0 - 0.1, x0, 0, z1, [null, PAINT.living]);
    this.wall('z', x1, x1 + 0.2, 0, z1, [PAINT.bedroom, null]);
    this.wall('z', 15.2, 15.3, 0, z1, [PAINT.living, PAINT.bedroom], [{ from: 2.9, to: 3.75, y0: 0, y1: DOOR_TOP }]);
    this.wall('x', z1, z1 + 0.1, x0, 15.2, [PAINT.living, '#4c5f55'], [{ from: TEO_DOOR[0], to: TEO_DOOR[1], y0: 0, y1: DOOR_TOP }]);
    this.wall('x', z1, z1 + 0.1, 15.3, x1, [PAINT.bedroom, null]);
    this.door('teo-bedroom-door', 'z', 15.25, 2.9, 3.75, ['teo', 'teo'], { into: -1 });
    this.living();
    this.bedroom();
    this.settle([x0, z0, x1, z1], 64);
    setOpening(this.light, 0, [HOME[0] + 13.1, HOME[1] + 1.57, 0], [1, 0.67, 0], [0, 0, 1]);
    setOpening(this.light, 1, [HOME[0] + 16.6, HOME[1] + 1.57, 0], [0.7, 0.67, 0], [0, 0, 1]);
    this.light.uLampAt.value[0]!.set(HOME[0] + 13, HOME[1] + 2.15, 2.2);
  }

  private living(): void {
    const { b } = this;
    // Kitchen corner on the west wall.
    const k = this.frame(10.7, 0.05, 'east'), blue = wood('#6d7f86');
    k.carcass(blue, [0, 0.1], [1.5, 0.86], 0.52, [0.46]);
    k.box(matte('#2b2f2d'), [0.02, 0, 0.04], [1.48, 0.1, 0.46]);
    k.box({ material: 'slate', colour: '#e8e2da' }, [0, 0.86, 0], [1.52, 0.9, 0.58], { round: 0.004 });
    k.solid([0, 0, 0], [1.52, 0.9, 0.58]);
    this.storage(k.door('teo-cupboard-1', 'cupboard', blue, [0, 0.1], [0.748, 0.86], 0.52, { hinge: 'start', angle: BESIDE_WALL }), 5, 2, [k.shelf([0.04, 0.118, 0.05], [0.72, 0.42], 0.33), k.shelf([0.04, 0.476, 0.05], [0.72, 0.42], 0.33)]);
    this.storage(k.door('teo-cupboard-2', 'cupboard', blue, [0.752, 0.1], [1.5, 0.86], 0.52, { hinge: 'end' }), 5, 2, [k.shelf([0.78, 0.118, 0.05], [1.46, 0.42], 0.33), k.shelf([0.78, 0.476, 0.05], [1.46, 0.42], 0.33)]);
    k.box({ material: 'metal', colour: '#8f918f' }, [0.18, 0.885, 0.12], [0.66, 0.905, 0.46], { round: 0.01 });
    b.tube('metal', '#a19a8c', k.at(0.42, 1.02, 0.09), 0.24, 0.012, 0.012);
    // Freezer: still cold while there is power.
    const f = this.frame(10.7, 1.62, 'east'), white = gloss('#d5d2c8');
    f.carcass(white, [0, 0.04], [0.56, 0.86], 0.52, [0.42]);
    f.solid([0, 0, 0], [0.56, 0.88, 0.58]);
    this.storage(f.door('teo-freezer', 'freezer', white, [0, 0.04], [0.56, 0.86], 0.52, { hinge: 'end', thick: 0.05, angle: 1.65, pushes: true, round: 0.012 }), 5, 2, [f.shelf([0.04, 0.44, 0.05], [0.52, 0.44], 0.34), f.shelf([0.04, 0.06, 0.05], [0.52, 0.44], 0.3)], 'freezer');
    // Sofa corner, left in a hurry.
    b.model('armchair', [14.45, 0, 1.0], -Math.PI / 2 - 0.35); b.solid([14.0, 0, 0.55], [14.95, 0.8, 1.45]);
    b.model('coffee-table', [13.1, 0, 1.5], 0.12, { scale: 0.85 }); b.solid(...b.boxOf('coffee-table', [13.1, 0, 1.5], 0.12, 0.85));
    b.box('carpet', '#9a5a48', [12.0, 0.001, 0.75], [14.2, 0.012, 2.5], { touch: false });
    this.paper('teo-letter', 'letter', 'teoLetter', [12.95, b.boxOf('coffee-table', [0, 0, 0], 0, 0.85)[1][1] + 0.004, 1.5], [-Math.PI / 2, 0, 0.3], 0.2, 0.28);
    b.model('suitcase', [14.8, 0, 3.98], Math.PI + 0.1); b.solid([14.4, 0, 3.8], [15.18, 0.6, 4.2]);
    for (const [x, z, turn, colour] of [[13.8, 3.4, 0.5, '#7d8c93'], [12.6, 3.0, 2.2, '#c79a4e'], [14.3, 2.5, 1.2, '#b9b2a2']] as const) b.shape('cloth', colour, cushion(0.42, 0.05, 0.3, 0.2, Math.round(x * 9)), [x, 0.03, z], [0, turn, 0]);
    this.print([15.2, 1.55, 1.7], 'west', 0.5, 0.36, '#6d4a33', (c, w, h) => {
      // Drawn by Mina, who is six: a farm, a sun and three people.
      c.fillStyle = '#efe8d6'; c.fillRect(0, 0, w, h);
      c.lineWidth = 9; c.lineCap = 'round';
      c.strokeStyle = '#d9a92f'; c.beginPath(); c.arc(w * 0.84, h * 0.2, 34, 0, 7); c.stroke();
      c.strokeStyle = '#4d7a3f'; for (let i = 0; i < 46; i++) { c.beginPath(); c.moveTo(i * 12, h * 0.95); c.lineTo(i * 12 + 6, h * (0.82 + 0.05 * Math.sin(i * 3))); c.stroke(); }
      c.strokeStyle = '#a4442f'; c.strokeRect(w * 0.1, h * 0.42, w * 0.28, h * 0.4); c.beginPath(); c.moveTo(w * 0.07, h * 0.43); c.lineTo(w * 0.24, h * 0.2); c.lineTo(w * 0.42, h * 0.43); c.stroke();
      c.strokeStyle = '#33404f'; [0.52, 0.62, 0.7].forEach((x, i) => { const y = h * (0.5 + i * 0.07); c.beginPath(); c.arc(w * x, y, 15, 0, 7); c.moveTo(w * x, y + 15); c.lineTo(w * x, h * 0.72); c.lineTo(w * x - 14, h * 0.84); c.moveTo(w * x, h * 0.72); c.lineTo(w * x + 14, h * 0.84); c.moveTo(w * x - 20, h * 0.66); c.lineTo(w * x + 20, h * 0.64); c.stroke(); });
      letters(c, 'MINA', w * 0.26, h * 0.1, 40, '#33404f');
    });
    b.mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.2, 32, 1, true), this.shade, [13, 2.2, 2.2]);
    b.tube('matte', '#2c2a28', [13, 2.5, 2.2], 0.4, 0.004, 0.004, { touch: false, segments: 6 });
  }

  private bedroom(): void {
    const { b } = this;
    // A stripped bed.
    b.box('wood', '#8a6b4a', [16.35, 0, 0.35], [17.98, 0.3, 0.4], { round: 0.01 });
    b.box('wood', '#8a6b4a', [16.35, 0.12, 0.4], [17.95, 0.28, 2.35], { round: 0.01 });
    b.box('cloth', '#d9d2c2', [16.38, 0.28, 0.42], [17.92, 0.46, 2.32], { round: 0.05 });
    b.solid([16.35, 0, 0.35], [18, 0.5, 2.35]);
    b.shape('cloth', '#8d9aa0', cushion(0.6, 0.12, 0.42, 0.14, 3), [17.5, 0.5, 0.75], [0, 0.4, 0]);
    // Dresser, emptied and shut again.
    const d = this.frame(17.98, 4.3, 'north'), pine = wood('#b98d5e');
    d.carcass(pine, [-1.2, 0.06], [0, 0.86], 0.4);
    d.box(pine, [-1.22, 0.86, 0], [0.01, 0.885, 0.43], { round: 0.005 });
    d.solid([-1.2, 0, 0], [0, 0.88, 0.43]);
    [0.08, 0.34, 0.6].forEach((y, i) => { const slide = d.drawer(`teo-drawer-${i + 1}`, pine, wood('#e8e3d8'), [-1.18, y], [-0.02, y + 0.25], 0.4); this.storage(slide, 5, 2, [d.shelf([-1.12, y + 0.036, 0.09], [-0.08, 0.38], 0.16, slide.part)]); });
    b.model('box', [15.62, 0, 1.0], 0.25); b.solid(...b.boxOf('box', [15.62, 0, 1.0], 0.25));
    b.model('old-books', [17.3, 0.886, 4.1], Math.PI, { scale: 0.9 });
  }

  override relight(day: DayLight): void {
    super.relight(day);
    const sky = skyLight(day);
    this.light.uRoom.value.set(0.024, 0.028, 0.037).addScaledVector(sky, 0.5);
    if (this.power) this.light.uRoom.value.add(new THREE.Vector3(0.1, 0.08, 0.055));
    shineIn(this.light, 0, sky); shineIn(this.light, 1, sky);
    const lamp = this.light.uLampLight.value[0]!.set(2.4, 1.7, 1.0).multiplyScalar(this.power ? 1 : 0), window = throughOpening(sky), open = this.doors[0]!.door.openness;
    this.light.bounce!.shine([window, window, lamp], (source, room) => ((source === 1) === (room === 'bedroom') ? 1 : doorway(open)));
  }
}
