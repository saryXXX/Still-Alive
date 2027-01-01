import type { Vec3 } from '../../physics/Physics';
import { KERB, NORTH, NORTH_HOUSES, PARK } from './layout';
import { beside, type PlaceLight } from './light';
import { buildNorth, PARK_LAMPS, PARK_TREES } from './northShell';
import { OpenPlace } from './OpenPlace';
import type { PlaceParts } from './Place';
import { plantTrees } from './trees';

const S = Math.PI / 2;

/** A square, a small park behind an iron gate, and the lane from it to the avenue. Its plain shapes come from files. */
export class Park extends OpenPlace {
  constructor(parts: PlaceParts, street: PlaceLight) {
    super(parts, beside(street, [PARK.x[0], KERB, PARK.z[0]], [NORTH.west, 40, PARK.square.z[1]]), [0, 0, 0]);
    this.shell(['p:0', 'p:1'], buildNorth);
    plantTrees(this.b, this.materials.wood, this.light, PARK_TREES, 1709);
    this.gate();
    this.furniture();
    this.settle([PARK.x[0], PARK.z[0], NORTH.west, PARK.square.z[1]], 16);
    this.castShadows();
    this.divide(({ z }) => (z < NORTH.edge ? 'p:1' : 'p:0'));
  }

  /** Two leaves of iron between the square and the park. They were opened for the last time some days ago. */
  private gate(): void {
    const { b } = this, x = PARK.gate, z0 = NORTH_HOUSES.park.z[1], z1 = PARK.z[1], middle = (z0 + z1) / 2, hinge = 1.4336;
    for (const [name, side, open] of [['iron-gate-left', -1, -1.38], ['iron-gate-right', 1, 1.24]] as const) {
      const turn = S + open, c = Math.cos(turn), s = Math.sin(turn), at: Vec3 = [x - side * hinge * c, KERB, middle - side * hinge + side * hinge * s];
      b.model(name, at, turn, { touch: false });
      b.block([at[0] + (side * hinge * c) / 2, KERB, at[2] - (side * hinge * s) / 2], [hinge, 2.9, 0.07], turn);
    }
    for (const z of [z0 + 0.06, z1 - 0.06]) { b.box('metal', '#26282a', [x - 0.05, KERB, z - 0.05], [x + 0.05, KERB + 2.5, z + 0.05], { round: 0.008 }); b.ball('metal', '#26282a', [x, KERB + 2.55, z], [0.07, 0.07, 0.07]); b.solid([x - 0.06, KERB, z - 0.06], [x + 0.06, 3, z + 0.06]); }
  }

  private furniture(): void {
    const { b } = this;
    const put = (name: 'trash-can' | 'trash-can-rusted' | 'utility-box' | 'trashbag' | 'park-bench' | 'picnic-table' | 'hydrant', at: Vec3, turn = 0, scale = 1, solid = true) => { b.model(name, at, turn, { scale }); if (solid) b.solid(...b.boxOf(name, at, turn, scale)); };
    this.lamps(PARK_LAMPS);
    put('park-bench', [-20.4, KERB, -45.5], 0); put('park-bench', [-22.3, KERB, -47.4], S);
    put('park-bench', [-34.9, KERB, -59.4], S + 0.06); put('park-bench', [-34.2, KERB, -69.4], S - 0.05); put('park-bench', [-31.7, KERB, -79.6], -S + 0.04); put('park-bench', [-35.4, KERB, -84.3], S);
    put('picnic-table', [-30.6, KERB, -67.9], 0.35);
    this.planter([-15.9, KERB, -54.3]); this.planter([-20.9, KERB, -54.3]); this.planter([-22.2, KERB, -77.5]);
    put('trash-can', [-24.2, KERB, -54.3], 0.3); put('trash-can-rusted', [-34.9, KERB, -61.0], 1.2); put('trash-can', [-27.0, KERB, -77.4], 2.2);
    put('trashbag', [-34.8, KERB, -62.0], 0.7); put('trashbag', [-24.9, KERB, -54.2], 2.2, 0.9); put('trashbag', [-26.3, KERB, -77.3], 1.4);
    put('utility-box', [-15.0, KERB, -41.4], Math.PI);
    // Beside both house doors. They shine while the city has power.
    const lit: { at: Vec3; turn: number }[] = [];
    for (const [x, z, turn] of [[-19.95, NORTH_HOUSES.park.z[1], 0], [-16.85, NORTH_HOUSES.park.z[1], 0], [-22.75, NORTH_HOUSES.tower.z[1], 0], [-19.25, NORTH_HOUSES.tower.z[1], 0]] as const) lit.push({ at: [x, KERB + 1.75, z + 0.27], turn });
    b.many('wall-lamp', lit.map(({ at, turn }) => ({ at, turn, scale: 0.62 })));
    for (const [id, name, at, turn, scale] of [
      ['luggage-p-1', 'suitcase', [-21.6, KERB, -46.9], 1.3, 1], ['luggage-p-2', 'crate', [-29.3, KERB, -66.0], 0.5, 1], ['luggage-p-3', 'box', [-36.3, KERB, -84.1], 0.9, 1],
    ] as const) { this.luggage(id, name, at, turn, scale); b.solid(...b.boxOf(name, at, turn, scale)); }
  }
}
