import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import type { Builder } from '../apartment/Builder';
import { groundFloors, FrontBuilder, type Front, type FrontKit, type Shaper, type Wall } from './fronts';
import type { Colour } from '../apartment/Builder';

const UP = new THREE.Vector3(0, 1, 0), near = (v: number) => Math.round(v * 1e9) / 1e9;

/** Builds the same things turned around the vertical axis, and moved. Only after a quarter turn can it also stop people: everything else needs a block of its own. */
export class Turned implements Shaper {
  private readonly cos: number;
  private readonly sin: number;
  private readonly q: THREE.Quaternion;
  constructor(private readonly b: Builder, private readonly angle: number, private readonly at: Vec3 = [0, 0, 0]) {
    this.cos = near(Math.cos(angle)); this.sin = near(Math.sin(angle));
    this.q = new THREE.Quaternion().setFromAxisAngle(UP, angle);
  }
  point([x, y, z]: Vec3): Vec3 { return [x * this.cos + z * this.sin + this.at[0], y + this.at[1], z * this.cos - x * this.sin + this.at[2]]; }
  private turn(by: Vec3 = [0, 0, 0]): Vec3 { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...by)).premultiply(this.q)); return [e.x, e.y, e.z]; }
  private space(min: Vec3, max: Vec3): [Vec3, Vec3] {
    const a = this.point(min), c = this.point(max);
    return [[Math.min(a[0], c[0]), a[1], Math.min(a[2], c[2])], [Math.max(a[0], c[0]), c[1], Math.max(a[2], c[2])]];
  }
  private get square(): boolean { return this.cos === 0 || this.sin === 0; }

  box(material: Parameters<Builder['box']>[0], colour: Colour, min: Vec3, max: Vec3, options: Parameters<Builder['box']>[4] = {}): void {
    const half: Vec3 = [(max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2], c = this.point([min[0] + half[0], min[1] + half[1], min[2] + half[2]]);
    this.b.box(material, colour, [c[0] - half[0], c[1] - half[1], c[2] - half[2]], [c[0] + half[0], c[1] + half[1], c[2] + half[2]], { ...options, touch: false, turn: this.turn(options.turn) });
    if (options.touch !== false && this.square) this.b.reach(...this.space(min, max));
  }
  tube(material: Parameters<Builder['tube']>[0], colour: Colour, centre: Vec3, height: number, top: number, bottom = top, options: Parameters<Builder['tube']>[6] = {}): void {
    this.b.tube(material, colour, this.point(centre), height, top, bottom, { ...options, touch: false, turn: this.turn(options.turn) });
  }
  ball(material: Parameters<Builder['ball']>[0], colour: Colour, centre: Vec3, radii: Vec3, turn?: Vec3): void { this.b.ball(material, colour, this.point(centre), radii, this.turn(turn)); }
  shape(material: Parameters<Builder['shape']>[0], colour: Colour, geometry: THREE.BufferGeometry, centre: Vec3, turn?: Vec3): void { this.b.shape(material, colour, geometry, this.point(centre), this.turn(turn)); }
  mesh(geometry: THREE.BufferGeometry, material: THREE.Material, centre: Vec3, turn?: Vec3): THREE.Mesh { return this.b.mesh(geometry, material, this.point(centre), this.turn(turn)); }
  model(name: Parameters<Builder['model']>[0], at: Vec3, turn = 0, options: Parameters<Builder['model']>[3] = {}): void { this.b.model(name, this.point(at), turn + this.angle, options); }
  solid(min: Vec3, max: Vec3): void { this.b.solid(...this.space(min, max)); }
  touch(min: Vec3, max: Vec3): ReturnType<Builder['touch']> { return this.b.touch(...this.space(min, max)); }
}

/** The same kit for something that stands at an angle. */
export function turnedKit(kit: FrontKit<Builder>, angle: number, at?: Vec3): FrontKit<Turned> {
  const b = new Turned(kit.b, angle, at);
  return { b, bulb: kit.bulb, board: (where, turn, ...rest) => kit.board(b.point(where), turn + angle, ...rest) };
}

/** Ground floor and shops of a house side that looks east (1) or west (-1). Everything is given in Z of the world. */
export class SideFront {
  readonly kit: FrontKit<Turned>;
  readonly shops: FrontBuilder;
  private readonly face: number;
  constructor(kit: FrontKit<Builder>, x: number, private readonly look: 1 | -1) {
    this.kit = turnedKit(kit, look * (Math.PI / 2));
    this.face = x * look;
    this.shops = new FrontBuilder(this.kit, this.face, 1);
  }
  /** From and to along the front, as it counts for `shops`. */
  span(z0: number, z1: number): [number, number] { return this.look > 0 ? [-z1, -z0] : [z0, z1]; }
  along(z: number): number { return this.look > 0 ? -z : z; }
  /** From north to south. */
  floors(fronts: readonly Front[], colour: Colour, material: Wall): void {
    const all = fronts.map(({ from, to, kind }): Front => { const [a, c] = this.span(from, to); return { from: a, to: c, kind }; });
    groundFloors(this.kit.b, this.face, 1, this.look > 0 ? all.reverse() : all, colour, material);
  }
}
