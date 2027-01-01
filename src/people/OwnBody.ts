import { isOpen } from '../geo/places';
import * as THREE from 'three';
import type { Run } from '../core/Run';
import { MOVEMENT as M } from '../balance/movement';
import { strideAt } from '../player/Gait';
import type { AnyLight, RoomLight } from '../world/apartment/materials';
import { CASTS_LIVING } from '../world/sun';
import { JOINTS, ready, restOf, shapes, type BodyName } from './bodies';
import { dress, silhouette } from './Crowd';
import { Outfit } from './Outfit';
import { applyPose, bendLegs, bow, groundOf, makePose, poseOf, stand, strideOf, undoOf, type Motion } from './pose';

/** Nobody else in the district looks like this. */
export const OWN: BodyName = 'm3';
/** Metres from the eyes back to the middle of the body, standing and with the head bent down. */
const BEHIND = 0.25;
/** The stride of the recorded walk that puts a foot down at every whole step of the gait. */
const FIRST_FOOT = 0.25;
/** And 0 when that is the left one, 0.5 when it is the right one. */
const LEFT_DOWN = 0;
/** How far the back bends when the eyes are as low as in a crouch, in radians, and from how many metres on. */
const BOW = { most: 0.95, from: 0.12, full: 0.7 };
const HEAD = ['Neck', 'Head', 'MJaw'], ARMS = ['UpperArm', 'Forearm', 'Hand', 'Finger2'];
const LEFT = ARMS.map((name) => `L_${name}`), RIGHT = ARMS.map((name) => `R_${name}`);
const smoothstep = THREE.MathUtils.smoothstep;
export const STANDING = M.standHeight - M.eyeDrop;

/** What the player sees of themselves when looking down: chest, arms, legs and shoes, without the head that looks. */
export class OwnBody {
  readonly root = new THREE.Group();
  private readonly joints = { value: JOINTS.map(() => new THREE.Matrix4()) };
  private readonly undo = undoOf(restOf(OWN));
  private readonly ground = groundOf(this.undo);
  private readonly pose = makePose();
  private readonly motion: Motion = { speed: 0, walked: 0, weak: 0.05, sit: 0, ask: 0, search: 0, cough: 0, speak: 0, sinceCough: 99, look: 0, nod: 0, time: 0 };
  /** Joints that are not drawn: 1 the head, 2 also the arms, while the hands are busy in front of the eyes. */
  private readonly hidden = { value: JOINTS.map(() => 0) };
  readonly outfit = new Outfit();
  private readonly made = new Map<string, THREE.Material>();
  private readonly mesh = new THREE.Mesh(shapes[OWN][0]!.body);
  private readonly shadow = new THREE.Mesh(shapes[OWN][1]!.body, silhouette(this.joints));
  private steps: number | null = null;
  private y: number | null = null;
  private aside = 0;
  private air = 0;
  private fast = 0;
  private load = 0;
  /** Where every joint is while nothing moves. */
  private readonly rest = this.undo.map((one) => one.clone().invert());

  constructor(private readonly run: Run, private readonly home: RoomLight) {
    this.mesh.userData.shared = this.shadow.userData.shared = true;
    this.mesh.frustumCulled = false;
    this.shadow.layers.set(CASTS_LIVING);
    this.root.add(this.mesh, this.shadow);
    this.root.visible = this.models.visible = false;
    for (const place of ['stairs', 'street', 'block', 'avenue', 'park'] as const) this.models.add(new THREE.Mesh(this.mesh.geometry, this.clothes(place, run.district.lightOf(place))));
    this.mesh.material = this.clothes('home', home);
    this.root.add(this.models);
  }

  /** One of each kind, for the graphics card to get to know before they are needed. */
  readonly models = new THREE.Group();

  private clothes(place: string, light: AnyLight): THREE.Material {
    let material = this.made.get(place);
    if (!material) this.made.set(place, material = dress(OWN, 'body', '#ffffff', light, this.joints, { hidden: this.hidden, worn: this.outfit.worn }));
    return material;
  }

  /** `eyes` is where the head would be if it did not move with the steps. `busy` are the arms that are in front of the eyes, and `shown` is false while somebody lies in bed. `stooped` is how many metres the eyes are lower than the legs alone say, when somebody bends over something. */
  refresh(seconds: number, eyes: THREE.Vector3, yaw: number, blend: number, busy: { left: boolean; right: boolean }, shown: boolean, stooped = 0): void {
    this.outfit.refresh(this.run.belongings);
    this.root.visible = shown && ready();
    if (!this.root.visible) { this.steps = this.y = null; return; }
    const { run: { player, gait, here, district, at }, motion: m, hidden } = this, site = district.siteAt(at);
    this.mesh.material = site ? this.clothes(here, site.light) : this.clothes('home', this.home);
    this.shadow.visible = isOpen(here);
    const ease = (from: number, to: number, quick: number) => from + (to - from) * (1 - Math.exp(-quick * seconds));
    JOINTS.forEach((name, i) => { hidden.value[i] = HEAD.includes(name) || (busy.left && LEFT.includes(name)) || (busy.right && RIGHT.includes(name)) ? 1 : 0; });

    const { x: vx, z: vz } = player.moving, forward = -vx * Math.sin(yaw) - vz * Math.cos(yaw), side = vx * Math.cos(yaw) - vz * Math.sin(yaw);
    // The legs follow the same steps as the head and the sound of the feet, backwards as well.
    const { steps } = gait.at(blend), gone = this.steps === null || Math.abs(steps - this.steps) > 1 ? 0 : steps - this.steps;
    this.steps = steps;
    // Under too much weight they walk like somebody who is worn out. The steps go on where they were.
    const was = strideOf('m', m.weak);
    this.load = ease(this.load, this.run.belongings.burden, 3);
    m.weak = 0.05 + 0.42 * this.load;
    const clip = strideOf('m', m.weak), back = forward < -0.2 ? -1 : 1;
    m.walked = (m.walked / was + (gone / 2) * back) * clip;
    m.speed = ease(m.speed, player.airborne ? 0 : player.speed, player.speed > m.speed ? 9 : 6.5);
    this.fast = ease(this.fast, back > 0 && !player.airborne && !player.crouching ? Math.max(0, Math.min(1, gait.effort - 1)) : 0, 9);
    if (player.speed > 0.3) {
      // Standing feet come down exactly when they are heard.
      const off = (((m.walked / clip - (steps / 2 + FIRST_FOOT) * back + 0.25) % 0.5) + 0.5) % 0.5 - 0.25;
      m.walked -= off * clip * (1 - Math.exp(-6 * seconds));
    }
    m.time += seconds;
    this.air = ease(this.air, player.airborne ? 1 : 0, 9);
    // Going sideways, the hips turn along a little.
    this.aside = ease(this.aside, player.speed > 0.4 ? Math.max(-0.6, Math.min(0.6, -Math.atan2(side, Math.abs(forward) + 0.6) * back)) : 0, 6);

    const { y } = player.position;
    this.y = this.y === null || Math.abs(y - this.y) > 1 || player.airborne ? y : ease(this.y, y, 16);
    const world = stand(poseOf(m, 'm', this.pose), restOf(OWN), m, this.ground), long = player.speed > 0.4 ? Math.min(1.45, Math.max(1, (2 * player.speed) / (Math.max(0.1, this.pace(player.speed)) * clip))) : 1;
    // A back that stayed upright would leave no room for the legs.
    const low = Math.max(0, STANDING - player.eyeHeight, stooped), bent = bow(world, BOW.most * smoothstep(low, BOW.from, BOW.full));
    bendLegs(world, Math.max(0, low - bent.down), 1 + (long - 1) * Math.min(1, m.speed / 1.5), this.air * 0.12, { phase: m.walked / clip - FIRST_FOOT + LEFT_DOWN, step: strideAt(Math.max(M.walk, player.speed), false), amount: this.fast * (3 - 2 * this.fast) * this.fast, rest: this.rest }, bent.ahead * 0.62);
    applyPose(world, this.undo, this.joints.value);
    const behind = BEHIND + bent.ahead;
    this.root.position.set(eyes.x + Math.sin(yaw) * behind, this.y, eyes.z + Math.cos(yaw) * behind);
    this.root.rotation.y = yaw + this.aside;
  }

  /** Steps in a second at this speed. */
  private pace(speed: number): number { return speed / (speed <= M.walk ? 0.9 * Math.sqrt(speed / M.walk) : 0.9 * (speed / M.walk) ** 0.614); }

  dispose(): void { for (const one of this.made.values()) one.dispose(); this.shadow.material.dispose(); this.root.removeFromParent(); }
}
