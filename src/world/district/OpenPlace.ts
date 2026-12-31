import * as THREE from 'three';
import { Store } from '../../inventory/Store';
import { LAYER, type Vec3 } from '../../physics/Physics';
import { Boot, CarDoor, UPRIGHT, type CarLock, type Walker } from '../apartment/interactables';
import { boundsOf } from '../apartment/models';
import type { DayLight } from '../dayLight';
import { CASTS } from '../sun';
import { CARGO, piecesFor, type Packed } from './cargo';
import { CARS, CAR_TOPS, Shards, carMaterials, hingeOf, lipOf, makeCar, type CarBody, type CarName, type CarOptions } from './cars';
import { KERB } from './layout';
import { DistrictPlace } from './Place';

/** Columns and rows of the boots. */
const BOOT_SIZE: Partial<Record<CarName, [number, number]>> = { estate: [7, 5], van: [8, 6], limousine: [7, 5] };

/** A street under the open sky, with cars and lamps. */
export abstract class OpenPlace extends DistrictPlace {
  protected readonly lantern = this.shining('#ffd6a0', 6);
  private readonly near: THREE.LOD[] = [];

  /** Chooses how finely each car is drawn, the same for every step of one picture. */
  look(eyes: THREE.Camera): void { for (const car of this.near) car.update(eyes); }

  /** Lamps on posts. The light knows them in the same order. */
  protected lamps(places: readonly Vec3[]): void {
    const { b } = this;
    places.forEach((at, i) => {
      b.model('street-lamp', at, 0, { touch: false });
      b.mesh(new THREE.SphereGeometry(0.05, 12, 8), this.lantern, [at[0], KERB + 3.36, at[2]]);
      b.touch([at[0] - 0.08, at[1], at[2] - 0.08], [at[0] + 0.08, 3, at[2] + 0.08]); b.solid([at[0] - 0.12, at[1], at[2] - 0.12], [at[0] + 0.12, 3, at[2] + 0.12]);
      this.light.uLampAt.value[i]!.set(at[0], 3.45, at[2]);
    });
  }

  /** Glass on its way down, and the cars that can be opened. */
  private readonly falling: Shards[] = [];
  readonly parked: { lock: CarLock; boot: Boot; doors: CarDoor[]; at: Vec3 }[] = [];
  override update(seconds: number, player: Walker): void {
    super.update(seconds, player);
    for (let i = this.falling.length; i--;) if (!this.falling[i]!.update(seconds)) this.falling.splice(i, 1);
    for (const { lock, at } of this.parked) {
      if (!lock.alarm) continue;
      const before = Math.floor(lock.alarm / 0.8);
      lock.alarm = Math.max(0, lock.alarm - seconds);
      if (Math.floor(lock.alarm / 0.8) !== before) this.onNoise('horn', this.toFlat(at));
    }
  }

  /** Boxes and cases tell from outside whether there is anything to find in this place. They go when it is empty. */
  private load(body: CarBody, place: string, packed: readonly Packed[], first = 1): void {
    const { b } = this, pieces = packed.map(({ name, at, turn = 0, scale = 1, flat }) => {
      // Lying down, half its thickness is under its middle, and its handle points to the back of the car.
      const long = (boundsOf(name).max[1]! * scale) / 2, thick = boundsOf(name).max[2]! * scale;
      const piece = b.detached(() => { b.model(name, flat ? [0, thick, long] : [0, 0, 0], 0, { scale, touch: false, tilt: flat ? [-Math.PI / 2, 0, 0] : undefined });
        // An open crate with nothing in it would say the opposite.
        if (name === 'crate') b.model('box', [0, 0.02 * scale, 0], Math.PI / 2 + 0.05, { scale: scale * 0.74, touch: false });
      });
      piece.position.set(...at); piece.rotation.y = turn; piece.name = `cargo-${place}`; piece.visible = false;
      body.carry(piece);
      return piece;
    });
    const show = () => { const n = piecesFor(this.belongings.store(place).stacks.length, pieces.length, first); pieces.forEach((piece, i) => { piece.visible = i < n; }); };
    this.belongings.listen((changed) => { if (!changed || changed === place) show(); });
    show();
  }

  private surfaces: ReturnType<typeof carMaterials> | null = null;
  /** A car, van or wreck. `id` tells two of the same kind apart. */
  protected park = (name: CarName, at: Vec3, turn: number, options: CarOptions, opens = true, id: string = name): void => {
    const { b } = this, materials = this.surfaces ??= carMaterials(this.light);
    const { width, height, length } = CARS[name], group = makeCar(name, options, materials), size: Vec3 = [width, height, length], tops = CAR_TOPS[name];
    group.position.set(...at); group.rotation.y = turn; b.root.add(group);
    group.traverse((one) => { if (one instanceof THREE.LOD) { one.autoUpdate = false; this.near.push(one); } });
    if (!opens) return b.block(at, size, turn, undefined, tops);
    const body = group.userData.body as CarBody, lock: CarLock = { held: true, alarm: 0, armed: false }, sin = Math.sin(turn), cos = Math.cos(turn);
    const put = (x: number, y: number, z: number): Vec3 => [at[0] + x * cos + z * sin, y, at[2] - x * sin + z * cos];
    const lip = lipOf(name), boot = this.add(new Boot(`boot-${id}`, (angle) => body.turn('boot', angle), { at, turn, lip }));
    boot.at = put(0, 0.9, lip[2]);
    this.belongings.addStore(new Store(boot.id, ...BOOT_SIZE[name] ?? [7, 4]));
    const seats = `car-${id}`, doors = (['left', 'right'] as const).map((side) => {
      const [x, y, z] = lipOf(name, side), out = side === 'left' ? 1 : -1, hinge = hingeOf(name, side), long = hinge[2] - z;
      // The window lies above the middle of the door, a little further in.
      const shards = new Shards([x * 0.93, y + 0.24, z + long * 0.42], out, long * 0.6, materials.crumbs);
      const door = this.add(new CarDoor(`${seats}-${side}`, seats, lock, (angle) => body.turn(side, angle), (gone, now) => {
        body.shatter(side, gone);
        if (!gone) return void shards.mesh.removeFromParent();
        group.add(shards.mesh);
        if (now) this.falling.push(shards); else shards.settle();
      }, { at, turn: turn - out * (Math.PI / 2), lip: [out * z, y, -out * x], roll: UPRIGHT }));
      door.at = put(x, 0.9, z + long / 2);
      // Wider than the car itself, so that hands meet it first.
      const half = long / 2 + 0.04, [cx, , cz] = b.world(put(out * (width / 2), 0, z + long / 2)), q = { x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) };
      b.physics.addBox([cx - 0.03, 0.3, cz - half], [cx + 0.03, height - 0.06, cz + half], LAYER.touch, { thing: door }, undefined, q);
      return door;
    });
    this.belongings.addStore(new Store(seats, 6, 3));
    this.load(body, boot.id, CARGO[name].boot); this.load(body, seats, CARGO[name].seats, 2);
    this.parked.push({ lock, boot, doors, at: put(0, 0.8, length * 0.4) });
    // Only the back of the car leads into its boot.
    const n = Math.max(1, tops.filter(([, to]) => to! <= hingeOf(name, 'boot')[2] + 0.12).length);
    b.block(at, size, turn, { thing: boot }, tops.slice(0, n)); b.block(at, size, turn, undefined, tops.slice(n), false);
  };

  /** Everything solid that stands in the street throws a shadow. */
  protected castShadows(): void {
    this.root.traverse((object) => {
      if (object instanceof THREE.Mesh && !(object.material as THREE.Material).transparent) object.layers.enable(CASTS);
    });
  }

  override relight(day: DayLight): void {
    super.relight(day);
    const { light } = this, dark = 1 - Math.min(1, day.ambient[1] / 0.12);
    light.uHorizon.value.set(...day.horizon); light.uZenith.value.set(...day.zenith); light.uSun.value.set(...day.sun); light.uAmbient.value.set(...day.ambient);
    const on = this.power && dark > 0.05;
    this.lantern.emissiveIntensity = on ? 5 : 0;
    for (const lamp of light.uLampLight.value) lamp.set(9, 6.4, 3.6).multiplyScalar(on ? 0.4 + 0.6 * dark : 0);
  }
}
