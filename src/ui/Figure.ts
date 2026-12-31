import * as THREE from 'three';
import type { ItemKind } from '../balance/items';
import type { Belongings } from '../inventory/Belongings';
import { has, JOINTS, ready, restOf, shapes } from '../people/bodies';
import { dress } from '../people/Crowd';
import { ATTACHED, COVERED, Outfit } from '../people/Outfit';
import { OWN } from '../people/OwnBody';
import { applyPose, groundOf, makePose, poseOf, stand, undoOf } from '../people/pose';
import type { RoomLight } from '../world/apartment/materials';
import type { ItemIcons } from './ItemIcons';

/** Where the player's right hand is while they stand with open arms, a little beyond the wrist, and how a tool points from there. */
const GRIP: Partial<Record<ItemKind, readonly [number, number, number]>> = { torch: [0, 0.025, 0.035], crowbar: [-0.007, 0.012, 0.13], boltCutters: [0.043, 0.0145, 0.2], knife: [0, 0.008, 0.088], pan: [0, 0.04, 0.13], opener: [0, 0.01, 0.04], wrench: [0, 0.007, 0.08], hammer: [0, 0.016, 0.1], cleaver: [0, 0.01, 0.1], huntingKnife: [0, 0.013, 0.08], bat: [0, 0.035, 0.3], nailBat: [0, 0.035, 0.3], axe: [0, 0.018, 0.2] };
const none = () => ({ hidden: { value: JOINTS.map(() => 0) }, worn: { value: COVERED.map(() => new THREE.Vector4()) } });

/** The player from outside, with everything they wear: the same body and the same things as in the world, photographed for the inventory. */
export class Figure {
  private readonly body = new THREE.Group();
  private readonly things = new THREE.Group();
  private readonly joints = { value: JOINTS.map(() => new THREE.Matrix4()) };
  private readonly outfit = new Outfit();
  private readonly camera = new THREE.OrthographicCamera();
  private readonly mask: THREE.Mesh | null = null;
  private known = '';
  /** Half of what the picture shows, in metres. */
  private static readonly HALF = 0.99;

  constructor(private readonly icons: ItemIcons, private readonly light: RoomLight, private readonly belongings: Belongings, private readonly shape: (kind: ItemKind) => THREE.Group) {
    const own = { ...none(), worn: this.outfit.worn }, add = (part: 'body' | 'hair' | 'mask', cloth: string) => {
      const mesh = new THREE.Mesh(shapes[OWN][0]![part], dress(OWN, part, cloth, light, this.joints, part === 'body' ? own : none()));
      mesh.frustumCulled = false;
      this.body.add(mesh);
      return mesh;
    };
    add('body', '#ffffff');
    if (has(OWN, 'hair')) add('hair', '#ffffff');
    if (has(OWN, 'mask')) this.mask = add('mask', '#a9c8d6');
    this.body.add(this.things);
    const undo = undoOf(restOf(OWN)), motion = { speed: 0, walked: 0, weak: 0.05, sit: 0, ask: 0, search: 0, cough: 0, speak: 0, sinceCough: 99, look: 0, nod: 0, time: 2.2 };
    applyPose(stand(poseOf(motion, 'm', makePose()), restOf(OWN), motion, groundOf(undo)), undo, this.joints.value);
    this.hand = new THREE.Vector3().setFromMatrixPosition(undo[JOINTS.indexOf('R_Hand')]!.clone().invert());
  }
  private readonly hand: THREE.Vector3;

  /** Puts on whatever is worn now. */
  private refresh(): void {
    const { belongings, things } = this, worn = Object.values(belongings.worn).flatMap((slot) => slot.stacks.map(({ kind }) => kind)), held = belongings.inHand?.kind, key = `${worn.join()} ${held}`;
    this.outfit.refresh(belongings);
    if (key === this.known) return;
    this.known = key;
    if (this.mask) this.mask.visible = worn.includes('mask');
    things.clear();
    const hang = (kind: ItemKind, joint: string, at: readonly [number, number, number], turn: readonly [number, number, number], size: number | readonly [number, number, number], middle: readonly [number, number, number] = [0, 0, 0]) => {
      const place = new THREE.Group(), object = this.shape(kind).clone(), inner = new THREE.Group();
      inner.position.set(...at); inner.rotation.set(...turn);
      if (typeof size === 'number') inner.scale.setScalar(size); else inner.scale.set(...size);
      object.position.set(-middle[0], -middle[1], -middle[2]);
      inner.add(object);
      place.add(inner);
      place.matrixAutoUpdate = false;
      place.matrix.copy(this.joints.value[JOINTS.indexOf(joint)]!);
      things.add(place);
    };
    for (const kind of worn) { const how = ATTACHED[kind]; if (how) hang(kind, how.joint, how.at, how.turn, how.size); }
    // Straps over both shoulders, one across the chest, belts and a scarf: simple rings around the body.
    for (const kind of worn) for (const { joint, geometry, colour, at, turn, size } of STRAPS[kind] ?? []) {
      const place = new THREE.Group(), mesh = new THREE.Mesh(geometry(), this.plain(colour));
      mesh.position.set(...at); mesh.rotation.set(...turn); mesh.scale.set(...size);
      place.add(mesh); place.matrixAutoUpdate = false;
      place.matrix.copy(this.joints.value[JOINTS.indexOf(joint)]!);
      things.add(place);
    }
    if (held && GRIP[held]) hang(held, 'R_Hand', [this.hand.x + Math.sign(this.hand.x) * 0.085, this.hand.y - 0.03, this.hand.z - 0.01], [0, held === 'pan' ? Math.PI : 0, 0], 1, GRIP[held]);
  }

  private readonly cloths = new Map<string, THREE.Material>();
  private plain(colour: string): THREE.Material {
    let cloth = this.cloths.get(colour);
    if (!cloth) this.cloths.set(colour, cloth = this.icons.cloth(colour, this.light));
    return cloth;
  }

  /** A picture of this many pixels, turned by so many radians. Null while the shapes have not arrived. */
  draw(scene: THREE.Scene, turn: number, width: number, height: number): HTMLCanvasElement | null {
    if (!ready()) return null;
    this.refresh();
    const most = this.icons.most, fit = Math.min(1, most[0] / width, most[1] / height);
    width = Math.floor(width * fit); height = Math.floor(height * fit);
    const { camera, body } = this, half = Figure.HALF, wide = (half * width) / height;
    const middle = this.light.uOrigin.value.clone().add(new THREE.Vector3(5.7, 1.2, 2));
    body.position.copy(middle).sub(new THREE.Vector3(0, 0.93, 0));
    body.rotation.y = turn;
    Object.assign(camera, { left: -wide, right: wide, top: half, bottom: -half, near: 0.1, far: 6 });
    camera.position.copy(middle).add(new THREE.Vector3(0, 0.25, -3));
    camera.lookAt(middle);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return this.icons.shoot(scene, body, camera, width, height);
  }

  dispose(): void { this.body.traverse((one) => { if (one instanceof THREE.Mesh && one.parent === this.body) (one.material as THREE.Material).dispose(); }); for (const cloth of this.cloths.values()) cloth.dispose(); }
}

interface Strap { joint: string; geometry: () => THREE.BufferGeometry; colour: string; at: readonly [number, number, number]; turn: readonly [number, number, number]; size: readonly [number, number, number]; }
const ringShape = new THREE.TorusGeometry(1, 0.1, 10, 48), band = new THREE.CylinderGeometry(1, 1, 1, 56, 1, true);
const ring = () => ringShape, flat = () => band;
const shoulders = (colour: string): Strap[] => [-1, 1].map((side) => ({ joint: 'Spine2', geometry: flat, colour, at: [side * 0.122, 1.315, 0.022], turn: [0, side * 0.1, Math.PI / 2 - side * 0.1], size: [0.178, 0.042, 0.158] }));
const STRAPS: Partial<Record<ItemKind, readonly Strap[]>> = {
  backpack: shoulders('#6b4a30'), hikingPack: shoulders('#22262a'), gymBag: shoulders('#d8d4c8'), cityPack: shoulders('#23282e'), armyPack: shoulders('#3b3f2c'),
  satchel: [{ joint: 'Spine1', geometry: flat, colour: '#4a3522', at: [0.035, 1.165, 0.0], turn: [0, 0, -(Math.PI / 2 - 0.46)], size: [0.345, 0.036, 0.158] }],
  pouch: [{ joint: 'Spine', geometry: flat, colour: '#1f2225', at: [0, 1.0, 0.0], turn: [0, 0, 0], size: [0.195, 0.028, 0.15] }],
  toolBelt: [{ joint: 'Spine', geometry: flat, colour: '#6d4a2e', at: [0, 0.95, 0.0], turn: [0, 0, 0], size: [0.216, 0.05, 0.178] }],
  scarf: [
    { joint: 'Neck', geometry: ring, colour: '#8a3b33', at: [0, 1.515, -0.02], turn: [Math.PI / 2 - 0.2, 0, 0], size: [0.1, 0.1, 0.34] },
    { joint: 'Head', geometry: ring, colour: '#7d342d', at: [0, 1.56, -0.034], turn: [Math.PI / 2 - 0.12, 0, 0], size: [0.079, 0.098, 0.36] },
  ],
  goggles: [{ joint: 'Head', geometry: flat, colour: '#1c1f22', at: [0, 1.668, -0.026], turn: [0, 0, 0], size: [0.0935, 0.022, 0.108] }],
  respirator: [{ joint: 'Head', geometry: flat, colour: '#1c1f22', at: [0, 1.6, -0.03], turn: [-0.25, 0, 0], size: [0.084, 0.014, 0.1] }],
};
