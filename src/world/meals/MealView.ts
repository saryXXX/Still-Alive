import { Flame } from '../flames';
import { CANDLE, candleHeight, candleScale } from '../items/candle';
import * as THREE from 'three';
import { MUG, fareKey, mugShape, spoonful, surface as broth, type Fare } from '../items/pot';
import { LAYERS } from '../layers';
import { ITEMS, type ItemKind } from '../../balance/items';
import type { Vec3 } from '../../physics/Physics';
import { hollow, type Builder } from '../apartment/Builder';
import type { Touch } from '../apartment/interactables';
import { boundsOf, type ModelName } from '../apartment/models';
import type { ItemViews } from '../items/ItemViews';
import type { HandAt } from '../items/folding';
import { MORSELS, type HandFood } from './bites';
import { Hand, grasp, type HandShape } from './Hand';
import { PhoneModel, type Card, type PhoneFace } from './phone';
import { PHONE } from './phoneSize';
import { SWINGS, type WeaponClass } from '../../balance/weapons';
import { CUTTER_GRIP, CUTTER_WIDE, cutterHalf } from '../items/cutters';
import type { Clip } from './clip';
import { PRY, pryAt, type Pry } from './pry';
import { joltAt, strikeAt } from './strike';
import type { Shapes } from './shapes';
import { THUMB, mix, type Pose } from './skeleton';
import { Fingers, type Play } from './Fingers';
import { ELBOW, eased, holding } from './holding';

/** Drawn after the room, so hands never sink into a wall or a worktop. */
const LAYER = LAYERS.hands;
/** Where food goes: just below the eyes, out of sight. */
const MOUTH: Vec3 = [0, -0.1, -0.062];
/** Closer than the room needs, because a bottle comes right up to the face. */
const NEAR = 0.008;
/** Where the opening of a bottle is while it is filled, before it follows the tap. */
const UNDER = new THREE.Vector3(0.01, -0.06, -0.5);
/** As far as a hand gets from the eyes, in metres. */
const REACH = 0.78;

type Key = readonly [seconds: number, at: Vec3, turn: Vec3];
interface Prop { object: THREE.Object3D; from?: number; until?: number; level?: (seconds: number) => number; }
interface Arm { left?: boolean; /** What the fingers do besides holding. */ play?: Play; /** A grip that goes on changing by itself. */ live?: (time: number) => Pose; /** Where the forearm comes from, if not from beside the body. */ elbow?: Vec3; hold: Pose; /** How the hand changes on the way. Before the first and after the last moment it stays. */ holds?: readonly (readonly [seconds: number, hold: Pose])[]; keys: Key[]; props: Prop[]; }
interface Act {
  seconds: number;
  arms: Arm[];
  /** Moments when the head moves with a bite or a gulp. */
  nods: readonly number[];
  /** Leans the head back while drinking, in radians. */
  lean?: readonly [from: number, until: number, angle: number];
  /** Waits at this moment until it is released. */
  hold?: number;
  /** Follows the tap in view, and says when each portion has run in. */
  tap?: { portions: readonly number[]; poured: () => void };
  /** Something small, such as opening a drawer. Anything else may take its place. */
  brief?: boolean;
}
export type Meal = ItemKind | 'tap';
type Contents = 'beans' | 'tomatoes' | 'jam' | 'sardines';

const euler = (turn: Vec3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn));
/** Position that brings a point of the held thing to `target`. */
function bring(local: Vec3, turn: Vec3, target: Vec3): Vec3 {
  const p = new THREE.Vector3(...local).applyQuaternion(euler(turn));
  return [target[0] - p.x, target[1] - p.y, target[2] - p.z];
}
const HOLDING: Play = {};
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

const SPOON_LENGTH = 0.118;
/** The same hand before it closes. */
const ready = (pose: Pose): Pose => ({ ...pose, bend: pose.bend.map((v, i) => (i < THUMB ? (i % 4 ? v * 0.42 : v) : v * 0.5)) });
/** Food that is held and tipped into the mouth: height of the hand, thickness there, and how far the hand is from the middle. */
const TIPPED: Partial<Record<ItemKind, { like: 'round' | 'square'; hand: number; radius: number; aside: number; top?: Vec3 }>> = {
  water: { like: 'round', hand: 0.095, radius: 0.037, aside: 0 },
  milk: { like: 'square', hand: 0.1, radius: 0.037, aside: 0.012 },
  jug: { like: 'round', hand: 0.1, radius: 0.046, aside: 0 },
  canister: { like: 'round', hand: 0.13, radius: 0.044, aside: 0.036, top: [0.036, 0.27, 0] },
  cereal: { like: 'square', hand: 0.12, radius: 0.031, aside: 0.055 },
  peas: { like: 'square', hand: 0.09, radius: 0.031, aside: 0.04 },
};
const SPOONED = ['beans', 'tomatoes', 'jam', 'sardines'] as const;

/** Everything that can be eaten or drunk must be playable. */
export const canPlay = (kind: ItemKind) => kind in TIPPED || kind in MORSELS || (SPOONED as readonly string[]).includes(kind);

const POCKET: readonly [Vec3, Vec3] = [[0.16, -0.5, -0.2], [-1.1, 0, -0.25]];
const GLANCE: readonly [Vec3, Vec3] = [[0.012, -0.045, -0.27], [-0.2, -0.06, 0]];
/** Field of view, up and down, that the hands are arranged for. */
/** Hands that swing while walking and while running. */
let loose: Pose | null = null, closed: Pose | null = null;
const LOOSE = (): Pose => (loose ??= mix(grasp('round', 0.041), grasp('fist'), 0.45)), FIST = (): Pose => (closed ??= grasp('fist'));
/** Fingers bent over an edge. */
let hooked: Pose | null = null;
const HOOKED = (): Pose => (hooked ??= mix(grasp('reach'), grasp('hook'), 0.42));
const VIEW = Math.tan((35 * Math.PI) / 180);
const EAR: readonly [Vec3, Vec3] = [[0.112, -0.07, -0.068], [-0.1, -1.5, 0.1]];
/** While it is read, the thumb comes over the screen now and then, and goes back beside it. */
const scrolling = (time: number): Pose => { const t = (time % 2.6) / 2.6; return grasp('phone', t < 0.4 ? 0.62 * Math.sin((Math.PI * t) / 0.4) ** 2 : 0); };
/** Upright and close enough to read. It overshoots a little and settles, as a hand does. */
const look = ([x, y, z]: Vec3): Act => ({
  seconds: 1.15, hold: 0.62, nods: [],
  arms: [{ hold: grasp('phone'), live: scrolling, props: [], elbow: [0.33, -0.37, -0.15], keys: [[0, ...POCKET], [0.44, [x + 0.002, y + 0.004, z + 0.004], [0.05, 0.03, 0.02]], [0.6, [x, y, z], [0, 0, 0]], [0.64, [x, y, z], [0, 0, 0]], [1.15, ...POCKET]] }],
});
/** Out of the pocket, a glance at the name, a tap, to the ear. Afterwards a glance again, and back. */
const ANSWER: Act = {
  seconds: 3.7, hold: 2, nods: [],
  arms: [{ hold: grasp('phone'), holds: [[0.85, grasp('phone')], [1.12, grasp('phone', 0.75)], [1.2, grasp('phone', 1)], [1.3, grasp('phone', 0.75)], [1.6, grasp('phone')]], props: [], keys: [[0, ...POCKET], [0.6, ...GLANCE], [1.12, ...GLANCE], [1.2, [0.012, -0.047, -0.276], [-0.23, -0.06, 0]], [1.32, ...GLANCE], [1.95, ...EAR], [2, ...EAR], [2.55, ...GLANCE], [3.15, ...GLANCE], [3.7, ...POCKET]] }],
};

interface Rigged { arm: Arm; group: THREE.Group; hand: Hand; fingers: Fingers; /** When it was bent last. */ seen: number; }
/** Moment at which a reaching hand arrives. */
export const TOUCHED = 0.17;
interface Gripped { at: THREE.Vector3; turn: THREE.Quaternion }
const CUTTER_ELBOW: Vec3 = [0.46, -0.8, -0.12];
/** Where a hand is that holds one handle of the bolt cutters, thumb towards the jaws and forearm from its own side. */
function cutterGrip(side: 1 | -1, bolt: THREE.Vector3, half: THREE.Quaternion): Gripped {
  const at = new THREE.Vector3(side * CUTTER_WIDE, 0, CUTTER_GRIP).applyQuaternion(half).add(bolt), along = new THREE.Vector3(0, 0, -1).applyQuaternion(half), back = new THREE.Vector3(side * CUTTER_ELBOW[0], CUTTER_ELBOW[1], CUTTER_ELBOW[2]).sub(at);
  back.addScaledVector(along, -back.dot(along)).normalize();
  return { at, turn: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along.clone().cross(back), along, back)) };
}
/** How each tool lies in the hand: thickness of its handle, the middle of the grip on it, and where the hand holds it. */
interface Carried { radius: number; grip: Vec3; at: Vec3; turn: Vec3; /** Its handle points ahead when it lies there. */ back?: true; /** Turned in the fist, so that its edge looks ahead. */ roll?: number; /** It stands upright, so nothing has to be turned. */ upright?: true; /** Metres below the right hand where the left one holds it too. */ left?: number; }
const EDGE = Math.PI / 2;
const CARRIED: Partial<Record<ItemKind, Carried>> = {
  torch: { radius: 0.0165, grip: [0, 0.025, 0.035], at: [0.185, -0.17, -0.36], turn: [-1.42, 0.06, 0.05] },
  crowbar: { radius: 0.0095, grip: [-0.007, 0.012, 0.13], at: [0.2, -0.2, -0.38], turn: [-0.62, 0.15, 0.2] },
  knife: { radius: 0.0095, grip: [0.0005, 0.008, 0.088], at: [0.19, -0.18, -0.36], turn: [-0.85, 0.1, 0.22] },
  pan: { radius: 0.0095, grip: [0, 0.04, 0.13], at: [0.2, -0.2, -0.38], turn: [-0.95, 0.25, 0.3], back: true },
  wrench: { radius: 0.0095, grip: [0, 0.0075, 0.08], at: [0.195, -0.19, -0.37], turn: [-0.7, 0.12, 0.18], roll: EDGE },
  hammer: { radius: 0.0145, grip: [0, 0.017, 0.11], at: [0.195, -0.2, -0.38], turn: [-0.62, 0.15, 0.2], roll: EDGE },
  cleaver: { radius: 0.0125, grip: [0, 0.01, 0.085], at: [0.195, -0.19, -0.37], turn: [-0.75, 0.12, 0.2], roll: EDGE },
  huntingKnife: { radius: 0.0125, grip: [0, 0.013, 0.082], at: [0.19, -0.18, -0.36], turn: [-0.85, 0.1, 0.22], roll: EDGE },
  bat: { radius: 0.0135, grip: [0, 0.035, 0.24], at: [0.12, -0.125, -0.42], turn: [-0.45, 0.1, -0.32], left: 0.095 },
  nailBat: { radius: 0.0135, grip: [0, 0.035, 0.24], at: [0.12, -0.125, -0.42], turn: [-0.45, 0.1, -0.32], left: 0.095 },
  axe: { radius: 0.0165, grip: [-0.002, 0.018, 0.08], at: [0.16, -0.12, -0.42], turn: [-0.55, 0.1, 0.42], roll: EDGE, left: 0.16 },
  candle: { radius: 0.0285, grip: [0, 0.028, 0], at: [0.17, -0.2, -0.42], turn: [-0.12, 0.35, -0.06], upright: true },
  opener: { radius: 0.0095, grip: [0, 0.01, 0.04], at: [0.19, -0.17, -0.35], turn: [-0.9, 0.1, 0.2] },
};
/**
 * Bolt cutters are long and heavy: each hand has its own handle, and they lie across the body with the jaws up and to the left.
 * `bolt` is where the two halves turn and `hands` the middle between both grips, as the eyes see them, and `open` how far each handle stands out.
 */
const CUTTERS = (() => {
  const open = 0.09, bolt = new THREE.Vector3(-0.1, -0.075, -0.8), hands = new THREE.Vector3(0.055, -0.215, -0.42), tilt = -0.25;
  const ahead = bolt.clone().sub(hands).normalize(), right = ahead.clone().cross(new THREE.Vector3(0, 1, 0)).normalize().applyAxisAngle(ahead, tilt), whole = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, right.clone().cross(ahead), ahead.clone().negate()));
  const [r, l] = ([1, -1] as const).map((side) => cutterGrip(side, bolt, whole.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side * open)))) as [Gripped, Gripped];
  const back = r.turn.clone().invert(), { x, y, z } = new THREE.Euler().setFromQuaternion(r.turn);
  return { open, at: r.at.toArray() as Vec3, turn: [x, y, z] as Vec3, /** The bolt and both halves as the right hand sees them, and the left hand. */ bolt: bolt.sub(r.at).applyQuaternion(back), whole: back.clone().multiply(whole), left: { at: l.at.clone().sub(r.at).applyQuaternion(back), turn: back.clone().multiply(l.turn) } };
})();
/** The head of a match between two fingers, as the right hand sees it, and the seconds at which things happen to it. */
const MATCH_TIP: Vec3 = [-0.062, 0.002, 0], MATCH = { struck: 0.5, lit: 1.12, out: 1.36 } as const;
function matchStick(b: Builder): void {
  b.tube('matte', '#c9a877', [-0.034, 0, 0], 0.052, 0.0013, 0.0013, { turn: [0, 0, Math.PI / 2], touch: false, segments: 5 });
  b.ball('matte', '#3b1712', MATCH_TIP, [0.0032, 0.0024, 0.0024]);
}
export const canCarry = (kind: ItemKind): boolean => kind === 'boltCutters' || kind in CARRIED;
/** Where both hands hold the crowbar that forces something, in metres from its flat end. */
const GRIPS = { right: 0.4, left: 0.23 };
/** Seconds to raise or lower a tool, and to use one with force. */
const RAISE = 0.22, HEAVE = 0.55;
const DOWN: readonly [Vec3, Vec3] = [[0.2, -0.46, -0.24], [-0.75, 0.1, -0.35]];

/** The player's own hands: eating and drinking, the phone, and whatever they touch. */
export class MealView {
  private readonly rig = new THREE.Group();
  private readonly held = new THREE.Group();
  /** Both fists, seen while running. */
  private readonly fists = new THREE.Group();
  private runners: Rigged[] = [];
  /** Both hands on the edge of something that is climbed. */
  private readonly ledge = new THREE.Group();
  private pullers: Rigged[] = [];
  /** Where the edge is for each hand as the eyes see it, how far the climb is, 0 to 1, and how much the hands are there. */
  private edge: { at: readonly [THREE.Vector3, THREE.Vector3]; turn: THREE.Quaternion; done: number; below: number } | null = null;
  private gripped = 0;
  private leaning = 0;
  /** Both hands on the crowbar while it forces something open. */
  private readonly lever = new THREE.Group();
  private readonly bar = new THREE.Group();
  private pryers: Rigged[] = [];
  private prying: { time: number; heard: (what: 'wedge' | 'strain') => void; burst: (() => void) | null; done: () => void } | null = null;
  /** The gap as the eyes see it, and which way the car faces. */
  private gap: { at: THREE.Vector3; turn: THREE.Quaternion; roll: number } | null = null;
  /** Both hands on the bolt cutters while they go through wire. */
  private readonly shears = new THREE.Group();
  private readonly halves = [new THREE.Group(), new THREE.Group()] as const;
  private cutters: Rigged[] = [];
  private clipping: { at: THREE.Vector3; now: Clip } | null = null;
  /** Both hands on something that is folded, tied or nailed together. */
  private readonly bench = new THREE.Group();
  private workers: Rigged[] = [];
  private readonly mallet = new THREE.Group();
  private task: { hands: readonly [HandAt, HandAt]; turn: THREE.Quaternion } | null = null;
  private atWork = 0;
  private working = false;
  /** The tool in the hand while it does nothing else. */
  private readonly tool = new THREE.Group();
  private carried: { kind: ItemKind; rigged: Rigged; other: Rigged | null } | null = null;
  /** How far the left hand is at the handle that it holds too, 0 to 1. It lets go to reach for something. */
  private second = 1;
  private wanted: ItemKind | null = null;
  /** 0 out of sight, 1 held up. */
  private raised = 0;
  private heaving = HEAVE;
  private pump = { steps: 0, amount: 0, stroll: 0 };
  /** Size of the page in pixels, for placing the phone. */
  private page = { width: 1600, height: 900 };
  private act: Act | null = null;
  private arms: Rigged[] = [];
  private time = 0;
  private finish: (() => void) | null = null;
  private readonly phone = new PhoneModel();
  private released = false;
  /** Runs on while a hand waits, so that it never looks frozen. */
  private alive = 0;
  /** What the hand does with the phone, or null when it is in the pocket. */
  phoneUse: 'look' | 'call' | null = null;

  constructor(
    private readonly scene: THREE.Scene, private readonly items: ItemViews, private readonly shapes: Shapes,
    private readonly materials: { /** For the right and the left hand. */ skins: readonly [THREE.Material, THREE.Material]; food: THREE.Material; /** Like the clothes that are worn. */ sleeve?: THREE.Material }, private readonly hand: HandShape,
    private readonly calm: () => boolean,
  ) {
    this.rig.visible = false;
    this.rig.matrixAutoUpdate = false;
    this.rig.add(this.held, this.fists, this.tool, this.ledge, this.lever, this.shears, this.bench);
    this.fists.visible = this.tool.visible = this.ledge.visible = this.lever.visible = this.shears.visible = this.bench.visible = false;
    scene.add(this.rig);
  }

  /** Called with every bite and gulp, at the moment it is seen. */
  onMouthful: (drink: boolean) => void = () => {};

  /** Anything at all to draw. */
  private get shown(): boolean { return this.fists.visible || this.tool.visible || this.ledge.visible || this.lever.visible || this.shears.visible || this.bench.visible || this.act !== null; }

  /** Which hands are in front of the eyes. */
  get handsSeen(): { left: boolean; right: boolean } {
    const arms = this.act?.arms ?? [], fists = this.fists.visible || this.ledge.visible || this.lever.visible || this.shears.visible || this.bench.visible;
    return { left: fists || arms.some(({ left }) => left) || (this.tool.visible && !!this.carried?.other && this.second > 0.05), right: fists || this.tool.visible || arms.some(({ left }) => !left) };
  }
  /** The tool is up and pointing ahead. */
  get aiming(): number { return this.carried && this.tool.visible ? this.raised : 0; }

  /**
   * Every picture: the edge that is climbed, or null. Both hands reach for it, press the body up, and let go when it is below.
   * `below` is how far under the middle of the view the edge lies, in radians, before the head leans over.
   */
  climb(edge: { at: readonly [THREE.Vector3, THREE.Vector3]; turn: THREE.Quaternion; done: number; below: number } | null, seconds: number): void {
    if (this.calm()) edge = null;
    if (edge) this.edge = edge;
    const there = edge && edge.done < 0.74 && !this.busy;
    this.leaning += ((there ? Math.max(0, Math.min(0.62, edge!.below - 0.36)) : 0) - this.leaning) * (1 - Math.exp(-(there ? 13 : 6) * seconds));
    this.gripped = Math.max(0, Math.min(1, this.gripped + (there ? seconds / 0.11 : -seconds / 0.2)));
    if (this.gripped > 0 && !this.pullers.length) {
      this.pullers = [false, true].map((left) => this.build({ left, hold: grasp('reach'), props: [], keys: [] }, this.ledge));
      this.ledge.traverse((child) => child.layers.set(LAYER));
    }
    this.ledge.visible = this.gripped > 0 && this.edge !== null;
    if (this.ledge.visible) this.fists.visible = false;
    this.rig.visible = this.shown;
  }
  /**
   * Every picture: where both hands work as the eyes see it, and which way the player faces there, or null when they are done.
   * With `hammer` the right one holds it, and its point is the nail.
   */
  work(task: { hands: readonly [HandAt, HandAt]; turn: THREE.Quaternion } | null, hammer: boolean, seconds: number): void {
    this.working = task !== null;
    if (task) this.task = task;
    this.atWork = Math.max(0, Math.min(1, this.atWork + (task ? seconds / 0.35 : -seconds / 0.25)));
    if (task && !this.workers.length) {
      const { grip } = CARRIED.hammer!, object = this.items.special('held hammer', 'hammer'), lies = new THREE.Group();
      object.position.set(-grip[0], -grip[1], -grip[2]);
      lies.rotation.x = Math.PI / 2;
      lies.add(object);
      this.mallet.rotation.y = CARRIED.hammer!.roll!;
      this.mallet.add(lies);
      this.workers = [false, true].map((left) => this.build({ left, hold: grasp('reach'), props: left ? [] : [{ object: this.mallet }], keys: [] }, this.bench));
      this.bench.traverse((child) => child.layers.set(LAYER));
    }
    if (task) this.mallet.visible = hammer;
    this.bench.visible = this.atWork > 0 && this.task !== null;
    if (this.bench.visible) this.fists.visible = false;
    this.rig.visible = this.shown;
  }
  private poseWork({ hands, turn }: { hands: readonly [HandAt, HandAt]; turn: THREE.Quaternion }): void {
    const on = smooth(this.atWork), hammer = this.mallet.visible;
    for (const worker of this.workers) {
      const left = !!worker.arm.left, side = left ? -1 : 1, { at, grip, blow } = hands[left ? 0 : 1], to = at.clone(), nailing = hammer && !left && blow !== undefined, { group } = worker;
      // The head of the hammer is ahead of the hand, and comes down on the nail.
      if (nailing) to.add(new THREE.Vector3(0.02, 0.035 + 0.15 * (1 - blow), 0.21 - 0.03 * (1 - blow)).applyQuaternion(turn));
      to.z = Math.min(to.z, -0.27);
      // Closed hands show more of the arm, which must not end in view.
      // What is really held is never let go.
      const far = hands[left ? 0 : 1].hold || hands[left ? 0 : 1].mix ? 0.9 : REACH - 0.2 * grip;
      if (to.length() > far) to.setLength(far);
      const held = holding(hands[left ? 0 : 1], left, to, turn), flat = held.turn;
      if (nailing) flat.copy(turn).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75 - 0.78 * blow, 0.1, 0.08)));
      group.position.set(side * 0.26, -0.56, -0.22).lerp(to, on);
      group.quaternion.setFromEuler(new THREE.Euler(-0.6, side * 0.1, 0)).slerp(flat, on);
      worker.arm.hold = nailing ? grasp('haft', 0.0165) : mix(eased(held.hold, 0.7), held.hold, on);
      worker.arm.play = nailing ? { slack: 0.8 * (1 - blow) } : held.play;
      this.bend(worker);
    }
  }

  /** What should be in the hand. It is raised and lowered by itself, and stays down while the hands eat or hold the phone. */
  carry(kind: ItemKind | null): void { this.wanted = kind && canCarry(kind) ? kind : null; }
  private readonly flame = new Flame(CANDLE.flame);
  private wax: THREE.Object3D | null = null;
  /** The candle in the hand: how much of it is left, and how bright it burns, 0 when it does not. */
  candle(left: number, glow: number, time: number, still: boolean): void {
    if (!this.wax) return;
    const [, grip] = CARRIED.candle!.grip;
    this.wax.scale.y = candleScale(left);
    this.flame.root.position.y = candleHeight({ left }) - grip;
    this.flame.show(glow, time, still);
  }
  /** Where the wick of the candle in the hand is, as the eyes see it. */
  get wick(): THREE.Vector3 | null {
    if (this.carried?.kind !== 'candle' || !this.tool.visible) return null;
    const { position, quaternion } = this.carried.rigged.group;
    return new THREE.Vector3(0, this.flame.root.position.y, 0).applyQuaternion(quaternion).add(position);
  }

  private readonly spark = new Flame(0.034);
  /** Where the burning match is, as the eyes see it, or null. */
  get match(): THREE.Vector3 | null {
    const group = this.arms[0]?.group;
    return group && this.moments.length && this.time >= MATCH.struck && this.time < MATCH.out ? this.spark.root.position.clone().applyQuaternion(group.quaternion).add(group.position) : null;
  }
  /** The water that is poured or drunk next is cloudy. */
  murky = false;
  private moments: { at: number; run: () => void }[] = [];
  /**
   * Strikes a match and holds it to a wick, `at` where the eyes see it. `lit` runs when the flames meet.
   * The left hand does it while the right one holds something.
   */
  kindle(at: THREE.Vector3, struck: () => void, lit: () => void): boolean {
    if (this.busy || this.moments.length || (this.act && this.time < TOUCHED)) return false;
    const left = this.aiming > 0, side = left ? -1 : 1, stick = this.items.special('match', matchStick);
    this.spark.root.position.set(side * MATCH_TIP[0], MATCH_TIP[1], MATCH_TIP[2]);
    if (left) stick.rotation.y = Math.PI;
    // No farther than an arm reaches.
    const to = at.clone();
    if (to.length() > 0.62) to.setLength(0.62);
    const turn: Vec3 = [0.1, side * 0.5, side * -0.25], held = (x: number, y: number, z: number): Vec3 => bring([side * MATCH_TIP[0], MATCH_TIP[1], MATCH_TIP[2]], turn, [to.x + side * x, to.y + y, to.z + z]);
    const near: Vec3 = held(0.004, 0.012, 0.012), wait = held(0.1, -0.05, 0.05), flick = held(0.15, -0.02, 0.06), away: Vec3 = [side * 0.24, -0.5, -0.26];
    this.start({
      seconds: 1.75, nods: [], brief: true, arms: [{
        left, hold: grasp('spoon'), props: [{ object: stick }, { object: this.spark.root, from: MATCH.struck, until: MATCH.out }],
        keys: [[0, away, turn], [0.38, wait, turn], [0.5, flick, turn], [0.78, wait, turn], [1.02, near, turn], [1.2, near, turn], [1.42, held(0.13, -0.03, 0.05), turn], [1.75, away, turn]],
      }],
    }, null);
    this.moments = [{ at: MATCH.struck, run: struck }, { at: MATCH.lit, run: lit }];
    return true;
  }

  /** Forces something open with both hands on the bar. `burst` runs when it gives. */
  pry(heard: (what: 'wedge' | 'strain') => void, burst: () => void, done: () => void): boolean {
    if (this.busy) return false;
    if (this.act) this.stop();
    if (!this.pryers.length) {
      const object = this.items.special('held pry', 'crowbar');
      // Its flat end is where the bar starts, and the rest of it lies along negative Z.
      object.position.set(0.008, -0.012, -0.25);
      this.bar.add(object);
      // The weight comes from above, so the right elbow stays low beside the body and never swings out.
      this.pryers = [false, true].map((left) => this.build({ left, hold: grasp('haft', 0.0095), ...(left ? {} : { elbow: CUTTER_ELBOW }), props: [], keys: [] }, this.lever));
      this.lever.add(this.bar);
      this.lever.traverse((child) => child.layers.set(LAYER));
    }
    this.prying = { time: 0, heard, burst, done };
    this.gap = null;
    return true;
  }
  /** What happens at this moment of forcing it, or null. */
  get effort(): Pry | null { return this.prying && pryAt(this.prying.time); }
  /** Every picture while something is forced: where the gap is for the eyes. */
  aim(at: THREE.Vector3, turn: THREE.Quaternion, roll = 0): void {
    // For a gap that stands upright the whole movement lies on its side.
    this.gap = { at, turn: roll ? turn.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll)) : turn, roll };
    this.lever.visible = this.rig.visible = true;
    this.fists.visible = false;
  }
  private endPry(): void {
    const { prying } = this;
    this.prying = null;
    this.lever.visible = false;
    prying?.done();
  }
  /** Every picture while wire is cut: where it is for the eyes, and what the tool does. Null when it is over. */
  clip(at: THREE.Vector3 | null, now: Clip | null): void {
    if (!at || !now) { if (this.clipping) { this.clipping = null; this.shears.visible = false; this.rig.visible = this.shown; } return; }
    if (this.act) this.stop();
    if (!this.cutters.length) {
      ([1, -1] as const).forEach((side, i) => { this.halves[i]!.add(this.items.special(`held cutter ${side}`, (b) => cutterHalf(b, side))); this.shears.add(this.halves[i]!); });
      this.cutters = [false, true].map((left) => this.build({ left, hold: grasp('haft', 0.0125), elbow: CUTTER_ELBOW, props: [], keys: [] }, this.shears));
      this.shears.traverse((child) => child.layers.set(LAYER));
    }
    this.clipping = { at, now };
    this.shears.visible = this.rig.visible = true;
    this.fists.visible = false;
  }
  private poseShears({ at, now }: { at: THREE.Vector3; now: Clip }): void {
    const shake = now.effort * 0.004 * Math.sin(this.alive * 43), body = new THREE.Vector3(0.02, -0.5, -0.1);
    const ahead = at.clone().sub(body).normalize(), right = ahead.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), up = right.clone().cross(ahead);
    const whole = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, ahead.clone().negate()));
    // The jaws close around the wire, a little before the bolt.
    const bolt = at.clone().addScaledVector(ahead, -0.045 - now.away).add(new THREE.Vector3(shake, shake * 0.7, 0));
    bolt.y -= 0.5 * (1 - now.shown);
    this.halves.forEach((half, i) => {
      const side = i ? -1 : 1;
      half.position.copy(bolt);
      half.quaternion.copy(whole).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side * now.open));
      const { group, arm } = this.cutters[i]!;
      const held = cutterGrip(side, bolt, half.quaternion);
      group.position.copy(held.at); group.quaternion.copy(held.turn);
      arm.play = { slack: 0.45 * (1 - now.effort) };
      this.bend(this.cutters[i]!);
    });
  }

  /** Puts weight behind the tool, as for a lock that will not give. */
  heave(): void { if (this.carried && !this.calm()) this.heaving = 0; }

  /** A blow with the tool in the hand. `lands` is called when it arrives. False while the hand has something else to do. */
  strike(kind: WeaponClass, lands: () => boolean): boolean {
    if (this.striking || this.busy || !this.carried || this.raised < 0.9) return false;
    // Blows that follow each other go the other way.
    this.way = this.sinceBlow < 0.9 && this.way === 0 ? 1 : 0;
    this.striking = { kind, time: 0, lands, way: this.way, solid: false };
    return true;
  }
  private striking: { kind: WeaponClass; time: number; lands: (() => boolean) | null; way: 0 | 1; solid: boolean } | null = null;
  private way: 0 | 1 = 0;
  private sinceBlow = 9;
  /** The jerk that goes through the player when a blow lands, -1 to 1. */
  get jolt(): number { return this.striking && !this.calm() ? joltAt(this.striking.kind, this.striking.time) * (this.striking.solid ? 1 : 0.15) : 0; }

  private moveTool(seconds: number): void {
    const up = this.carried && this.carried.kind === this.wanted && !this.busy && !this.ledge.visible;
    this.heaving = Math.min(HEAVE, this.heaving + seconds);
    this.second = Math.max(0, Math.min(1, this.second + (this.act ? -1 : 1) * (seconds / RAISE)));
    this.sinceBlow += seconds;
    const { striking } = this;
    if (striking) {
      this.sinceBlow = 0;
      striking.time += seconds;
      const { hit, seconds: long } = SWINGS[striking.kind];
      if (striking.lands && striking.time >= hit) { const { lands } = striking; striking.lands = null; striking.solid = lands(); }
      if (striking.time >= long || !up) this.striking = null;
    }
    this.raised = this.calm() ? Number(!!up) : Math.max(0, Math.min(1, this.raised + (up ? 1 : -1) * (seconds / RAISE)));
    if (this.raised === 0 && this.carried?.kind !== (this.wanted ?? undefined)) {
      this.tool.clear();
      this.carried = null;
      if (this.wanted) this.takeUp(this.wanted);
    }
    this.tool.visible = !!this.carried && this.raised > 0;
    this.rig.visible = this.shown;
  }

  private takeUp(kind: ItemKind): void {
    if (kind === 'boltCutters') {
      const held = new THREE.Group(), hold = grasp('haft', 0.0125);
      for (const side of [1, -1] as const) { const half = this.items.special(`carried cutter ${side}`, (b) => cutterHalf(b, side)); half.rotation.y = side * CUTTERS.open; held.add(half); }
      held.position.copy(CUTTERS.bolt); held.quaternion.copy(CUTTERS.whole);
      this.carried = { kind, rigged: this.build({ hold, elbow: CUTTER_ELBOW, props: [{ object: held }], keys: [] }, this.tool), other: this.build({ left: true, hold, elbow: CUTTER_ELBOW, props: [], keys: [] }, this.tool) };
      this.tool.traverse((child) => child.layers.set(LAYER));
      return;
    }
    const { radius, grip, back, roll = 0, left, upright } = CARRIED[kind]!, object = this.items.special(`held ${kind}`, kind), turned = new THREE.Group();
    // Tools lie along the ground with their far end ahead. In a fist that end is on the side of the thumb.
    object.position.set(-grip[0], -grip[1], -grip[2]);
    if (back) object.rotation.y = Math.PI;
    if (!upright) turned.rotation.x = Math.PI / 2;
    turned.add(object);
    if (kind === 'candle') { this.wax = object; turned.add(this.flame.root); }
    const held = new THREE.Group();
    held.rotation.y = roll;
    held.add(turned);
    this.carried = { kind, rigged: this.build({ hold: grasp('haft', radius), props: [{ object: held }], keys: [] }, this.tool), other: left ? this.build({ left: true, hold: grasp('haft', radius), props: [], keys: [] }, this.tool) : null };
    this.tool.traverse((child) => child.layers.set(LAYER));
  }
  get busy(): boolean { return (this.act !== null && !this.act.brief) || this.prying !== null || this.clipping !== null || this.working; }

  /** Sends every shape to the graphics card ahead of time, so the first bite never causes a stutter. */
  prepare(renderer: THREE.WebGLRenderer, eyes: THREE.PerspectiveCamera): void {
    for (const kind of Object.keys(CARRIED) as ItemKind[]) {
      this.takeUp(kind);
      this.rig.traverse((child) => { child.visible = true; child.frustumCulled = false; });
      this.render(renderer, eyes, false);
      this.tool.clear();
      this.carried = null;
    }
    this.pry(() => {}, () => {}, () => {});
    this.aim(new THREE.Vector3(0, -0.2, -0.5), new THREE.Quaternion());
    this.rig.traverse((child) => { child.visible = true; child.frustumCulled = false; });
    this.render(renderer, eyes, false);
    this.stop();
    for (const meal of [...EDIBLE, 'tap' as const, null]) {
      if (meal) this.play(meal, () => {}); else this.takePhone('call');
      if (!meal) this.swing(0, 1);
      this.rig.traverse((child) => { child.visible = true; child.frustumCulled = false; });
      this.render(renderer, eyes, false);
      this.stop();
    }
    // Everything was shown for a moment.
    this.lever.visible = this.ledge.visible = this.fists.visible = this.tool.visible = false;
    this.rig.visible = false;
  }

  /** Starts the movement. `done` runs when the last bite or gulp is taken. */
  /** `fare` is what a pot holds: a portion of it is eaten or drunk from a mug. */
  play(meal: Meal, done: () => void, fare?: Fare): boolean {
    if (this.busy) return false;
    this.start(fare ? (fare.id === 'water' ? this.sipHot() : this.spoon(fare)) : this.plan(meal), done);
    return true;
  }

  /**
   * Holds a bottle under running water, from one level to another, 0 to 1. `poured` runs for every portion.
   * Returns for how many seconds the water has to run, or 0 when the hands are busy.
   */
  fill(kind: ItemKind, from: number, to: number, portions: number, poured: () => void, done: () => void): number {
    if ((this.busy && !this.act?.tap) || !(kind in TIPPED)) return 0;
    const pours = Math.max(1.1, Math.min(4.4, 0.8 + 0.22 * portions)), start = 0.62, end = start + pours;
    this.start(this.underTap(kind, from, to, start, end), done);
    this.act = { ...this.act!, tap: { portions: Array.from({ length: portions }, (_, i) => start + (pours * (i + 1)) / portions), poured } };
    return pours + 0.45;
  }
  /** Every picture while something is filled: where the water comes out, as the eyes see it. */
  under(spout: THREE.Vector3): void { this.spout.copy(spout); }
  private readonly spout = new THREE.Vector3(0, 0, -0.5);

  /** Takes the phone out to read, or to answer and hold to the ear. It stays until `putAway`. */
  takePhone(use: 'look' | 'call'): boolean {
    if (this.busy) return false;
    this.start(use === 'look' ? look(this.reading) : ANSWER, null);
    this.phoneUse = use;
    return true;
  }

  /**
   * The right hand goes to something `far` metres ahead, touches it, and comes back. `touched` runs on contact
   * and returns what the hand brings along. Returns false when a hand is still on its way to something else.
   */
  reach(how: Touch, far: number, touched: () => ItemKind | null): boolean {
    if (this.busy || (this.act && this.time < TOUCHED)) return false;
    const z = -Math.max(0.34, Math.min(0.6, far - 0.02));
    // With a tool in the right hand, the left one reaches out.
    const left = this.aiming > 0, side = left ? -1 : 1, mirror = ([x, y, z]: Vec3): Vec3 => [side * x, y, z], turned = ([x, y, z]: Vec3): Vec3 => [x, side * y, side * z];
    const at: Vec3 = [0.03, how === 'pick' ? -0.035 : -0.02, z], turn: Vec3 = how === 'pick' ? [-0.12, 0.1, -0.1] : how === 'hold' ? [0.06, 0.2, -0.3] : [0.2, 0.5, -0.25];
    const after: Vec3 = how === 'press' ? [0.032, -0.03, z + 0.05] : [0.06, -0.06, z + 0.1];
    const closed = how === 'press' ? grasp('point') : how === 'hold' ? grasp('hook') : grasp('round', 0.036), open = how === 'press' ? closed : how === 'hold' ? grasp('reach') : ready(closed);
    // The fingers close as they arrive, and open again on the way back unless something is in them.
    // A handle is pressed down and drawn along, what is picked up is lifted out, and a switch gives way under the finger.
    const [x, y] = at, [rx, ry, rz] = turn, end = how === 'press' ? 0.66 : 0.92;
    const path: Key[] = how === 'hold' ? [[0.23, [x, y, z - 0.012], turn], [0.37, [x + 0.004, y - 0.03, z - 0.006], [rx + 0.12, ry + 0.05, rz - 0.55]], [0.56, after, [rx + 0.05, ry + 0.1, rz - 0.4]]]
      : how === 'pick' ? [[0.24, [x, y - 0.008, z - 0.01], [rx - 0.06, ry, rz]], [0.36, [x, y + 0.02, z + 0.02], [rx + 0.12, ry + 0.1, rz + 0.06]], [0.58, after, [rx + 0.25, ry + 0.25, rz + 0.12]]]
        : [[0.21, [x, y, z - 0.014], [rx - 0.06, ry, rz]], [0.33, after, turn]];
    const arm: Arm = {
      left, hold: open, holds: [[TOUCHED - 0.06, open], [TOUCHED + 0.09, closed], [how === 'hold' ? 0.52 : 0.4, closed], [end - 0.12, how === 'pick' ? closed : open]], props: [], play: how === 'pick' ? HOLDING : { loose: 0.3 },
      keys: ([[0, ...DOWN], [TOUCHED, at, turn], ...path, [end, ...DOWN]] as Key[]).map(([when, place, way]): Key => [when, mirror(place), turned(way)]),
    };
    this.start({ seconds: end, nods: [], arms: [arm], brief: true }, () => {
      const kind = touched();
      const carrier = this.arms[0];
      if (!kind || !carrier || carrier.arm !== arm) return;
      // Its middle lies in the palm, however large it is.
      const object = this.items.special(`held ${kind}`, kind);
      const box = new THREE.Box3().setFromObject(object), middle = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3()), radius = Math.max(0.026, Math.min(0.046, Math.min(size.x, size.z) / 2)), full = grasp('round', radius);
      object.position.set(side * (radius - size.x / 2) - middle.x, -middle.y, -middle.z);
      arm.holds = [[TOUCHED - 0.05, open], [TOUCHED + 0.05, full]];
      object.traverse((child) => child.layers.set(LAYER));
      carrier.group.add(object);
    });
    return true;
  }

  /** Where the arms are while running and while walking. Both are 0 when they hang out of sight. */
  swing(steps: number, amount: number, stroll = 0): void {
    const free = !this.act && !this.calm();
    this.pump = { steps, amount: free ? amount : 0, stroll: free ? stroll : 0 };
    // With a tool in the hand the arms stay where they are.
    const seen = Math.max(this.pump.amount, this.pump.stroll - 0.25) > 0.03 && !this.wanted && !this.carried && !this.ledge.visible && !this.lever.visible && !this.shears.visible;
    if (seen && !this.runners.length) {
      this.runners = [false, true].map((left) => this.build({ left, hold: grasp('fist'), props: [], keys: [] }, this.fists));
      this.fists.traverse((child) => child.layers.set(LAYER));
    }
    this.fists.visible = seen;
    this.rig.visible = this.shown;
  }

  /** Tells the hands how large the page is. */
  fit(width: number, height: number): void { this.page = { width, height }; }

  /** Where the phone is held for reading: as large as fits, with room below for the button. */
  private get reading(): Vec3 {
    const { width, height } = this.page;
    const high = Math.min(height * 0.82, height - 84, (width * 0.94 * PHONE.h) / PHONE.w);
    const middle = Math.max(8, (height - high - 64) / 2) + high / 2;
    const away = (PHONE.h * height) / (high * VIEW);
    return [0, (1 - (2 * middle) / height) * away * VIEW, -away - PHONE.front];
  }

  /** Keeps a page element exactly on the glass of the phone, also while the hand moves. */
  dress(face: HTMLElement, eyes: THREE.PerspectiveCamera): void {
    const phone = this.arms[0]?.group;
    if (!this.phoneUse || !phone) return;
    const { width, height } = this.page, { screenW, screenH, front } = PHONE;
    const [x, y, z] = this.reading, scale = height / (2 * VIEW * (-z - front));
    const rest = { left: Math.round(width / 2 + (x - screenW) * scale), top: Math.round(height / 2 - (y + screenH) * scale), width: Math.round(2 * screenW * scale), height: Math.round(2 * screenH * scale) };
    for (const [key, value] of Object.entries(rest)) face.style.setProperty(key, `${value}px`);
    face.style.setProperty('--wide', `${rest.width}px`);
    const still = this.time === this.act?.hold && Math.abs(eyes.fov - 70) < 0.02;
    if (still) { face.style.transform = 'none'; return; }
    phone.updateMatrix();
    // From pixels of the element to metres on the glass, through the eyes, to pixels of the page.
    const m = new THREE.Matrix4().set(width / 2, 0, 0, width / 2 - rest.left, 0, -height / 2, 0, height / 2 - rest.top, 0, 0, 0, 0, 0, 0, 0, 1)
      .multiply(eyes.projectionMatrix).multiply(phone.matrix)
      .multiply(new THREE.Matrix4().set((2 * screenW) / rest.width, 0, 0, -screenW, 0, (-2 * screenH) / rest.height, 0, screenH, 0, 0, 1, front, 0, 0, 0, 1));
    const e = m.elements, w = e[15]!;
    // The page is flat: depth stays out of it, but the matrix must be one that can be undone.
    Object.assign(e, { 2: 0, 6: 0, 10: w, 14: 0, 8: 0, 9: 0, 11: 0 });
    face.style.transform = `matrix3d(${e.map((value) => value / w).join()})`;
  }

  putAway(): void { if (this.phoneUse) this.released = true; }

  /** What the screen of the phone shows. */
  showPhone(face: PhoneFace, seconds = 0, cards: readonly Card[] = []): void { this.phone.show(face, seconds, cards); }

  private start(act: Act, done: (() => void) | null): void {
    if (this.act) this.stop();
    this.fists.visible = false;
    this.act = act.hold === undefined ? act : { ...act, arms: act.arms.map((arm) => ({ ...arm, props: [{ object: this.phone.object }] })) };
    this.finish = done;
    this.released = false;
    this.time = 0;
    for (const arm of this.act.arms) this.arms.push(this.build(arm, this.held));
    this.held.traverse((child) => child.layers.set(LAYER));
    this.rig.visible = true;
    this.pose();
  }

  stop(): void {
    this.act = null;
    this.moments = [];
    this.finish = null;
    this.phoneUse = null;
    this.held.clear();
    this.arms = [];
    if (this.prying) this.endPry();
    this.rig.visible = this.shown;
  }

  update(seconds: number): void {
    this.alive += seconds;
    this.moveTool(seconds);
    if (this.prying) {
      const { prying } = this, before = prying.time;
      prying.time += seconds;
      for (const [at, what] of PRY.heard) if (before < at && prying.time >= at) prying.heard(what);
      if (prying.burst && prying.time >= PRY.burst) { const { burst } = prying; prying.burst = null; burst(); }
      if (this.prying && prying.time >= PRY.seconds) this.endPry();
    }
    if (!this.act) return;
    const before = this.time;
    this.time += seconds;
    if (this.moments.length) this.spark.show(1, this.alive, this.calm());
    for (const { at, run } of this.moments) if (before < at && this.time >= at) run();
    if (!this.act) return;
    const { hold } = this.act;
    if (hold !== undefined && !this.released) this.time = Math.min(this.time, hold);
    for (const at of this.act.nods) if (before < at + 0.1 && this.time >= at + 0.1) this.onMouthful(this.act.lean !== undefined);
    if (this.act.tap) for (const at of this.act.tap.portions) if (before < at && this.time >= at) this.act.tap.poured();
    // Swallowed: what follows is only lowering the hands. A reaching hand has touched something.
    if (this.finish && this.time >= (this.act.brief ? TOUCHED : this.act.seconds - (this.act.tap ? 0 : 0.4))) {
      const { finish } = this;
      this.finish = null;
      finish();
    }
    if (this.act && this.time >= this.act.seconds) this.stop();
  }

  /** How far the head tips back now, in radians. */
  get headTilt(): number {
    // Climbing, the eyes follow the hands down to the edge.
    const down = this.calm() ? 0 : -this.leaning;
    if (!this.act || this.calm()) return down;
    const { nods, lean } = this.act;
    let tilt = down;
    for (const at of nods) {
      const t = (this.time - at) / 0.34;
      if (t > 0 && t < 1) tilt -= Math.sin(t * Math.PI) * 0.016;
    }
    if (lean) tilt += lean[2] * smooth(Math.max(0, Math.min(1, (this.time - lean[0]) / 0.45))) * (1 - smooth(Math.max(0, Math.min(1, (this.time - lean[1]) / 0.45))));
    return tilt;
  }

  render(renderer: THREE.WebGLRenderer, eyes: THREE.PerspectiveCamera, pose = true): void {
    if (!this.rig.visible) return;
    if (pose) this.pose();
    eyes.updateMatrixWorld();
    this.rig.matrix.copy(eyes.matrixWorld);
    this.rig.matrixWorldNeedsUpdate = true;
    this.scene.traverse((child) => { if (child instanceof THREE.Light) child.layers.enable(LAYER); });
    const { mask } = eyes.layers;
    const { near } = eyes;
    const { background } = this.scene;
    const { autoClear, shadowMap } = renderer;
    const { autoUpdate, needsUpdate } = shadowMap;
    eyes.layers.set(LAYER);
    eyes.near = NEAR;
    eyes.updateProjectionMatrix();
    this.scene.background = null;
    renderer.autoClear = false;
    Object.assign(shadowMap, { autoUpdate: false, needsUpdate: false });
    renderer.clearDepth();
    renderer.render(this.scene, eyes);
    Object.assign(shadowMap, { autoUpdate, needsUpdate });
    renderer.autoClear = autoClear;
    this.scene.background = background;
    eyes.layers.mask = mask;
    eyes.near = near;
    eyes.updateProjectionMatrix();
  }

  dispose(): void {
    this.stop();
    this.hand.geometry.dispose();
    this.phone.dispose();
    this.scene.remove(this.rig);
  }

  // ---------------------------------------------------------------- posing

  private pose(): void {
    const { steps, amount, stroll } = this.pump;
    if (this.fists.visible) for (const runner of this.runners) {
      const side = runner.arm.left ? -1 : 1, way = Math.sin(steps * Math.PI) * side;
      // Walking, a loose hand comes up into view with every other step. Running, bent arms pump, and the hands close.
      const walk = stroll * (1 - amount), front = Math.max(0, way), late = Math.sin(steps * Math.PI - 0.5) * side;
      const swing = walk * 0.165 * (way * 0.5 + 0.5) ** 1.5 + amount * (0.06 * way + 0.02 * front);
      runner.group.position.set(side * (0.215 + 0.035 * walk - 0.035 * way * amount - 0.02 * way * walk), -0.44 + 0.225 * amount + 0.075 * walk + swing, -0.31 - (0.05 + 0.1 * way) * amount - (0.12 + 0.07 * way) * walk);
      runner.group.rotation.set(0.25 + 0.4 * way * amount - 0.35 * walk + 0.3 * late * walk, side * (0.3 - 0.12 * walk), side * (-0.12 - 0.1 * late * (walk + amount * 0.6)));
      // The hand opens on its way forward and closes on its way back.
      runner.arm.hold = mix(LOOSE(), FIST(), Math.max(0, Math.min(1, smooth(Math.min(1, amount * 1.6)) * 0.86 + 0.3 * (0.5 - 0.5 * late) * (0.4 + walk))));
      runner.arm.play = { loose: 1 - 0.55 * Math.min(1, amount) };
      this.bend(runner);
    }
    if (this.ledge.visible && this.edge) for (const puller of this.pullers) {
      const { at, turn, done } = this.edge, side = puller.arm.left ? -1 : 1, on = smooth(this.gripped), to = at[puller.arm.left ? 0 : 1].clone();
      // An edge far below the eyes would never be seen: the hands stay just inside the view.
      to.z = Math.min(to.z, -0.36);
      to.y = Math.max(to.y, 0.56 * to.z);
      // The weight comes onto them: a little deeper, and the wrists fold back.
      const press = Math.sin(Math.PI * Math.min(1, done / 0.8));
      to.y -= 0.012 * press;
      puller.group.position.set(side * 0.24, -0.5, -0.24).lerp(to, on);
      puller.group.quaternion.setFromEuler(new THREE.Euler(-0.6, side * 0.1, 0)).slerp(turn.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1 + 0.22 * press, side * 0.16, side * -0.06))), on);
      puller.arm.hold = mix(grasp('reach'), HOOKED(), on * (0.35 + 0.65 * press));
      puller.arm.play = { loose: 0.5 * (1 - on) };
      this.bend(puller);
    }
    if (this.bench.visible && this.task) this.poseWork(this.task);
    if (this.clipping) this.poseShears(this.clipping);
    if (this.lever.visible && this.gap && this.prying) this.poseLever(this.gap, pryAt(this.prying.time));
    if (this.carried && this.tool.visible) {
      const { kind, rigged } = this.carried, { at, turn } = kind === 'boltCutters' ? CUTTERS : CARRIED[kind]!, down = 1 - smooth(this.raised), sway = Math.sin(steps * Math.PI) * (0.006 + 0.02 * amount);
      const push = Math.sin(Math.PI * Math.min(1, this.heaving / HEAVE)), breath = this.calm() ? 0 : Math.sin(this.alive * 1.3) * 0.0025;
      rigged.group.position.set(at[0] + sway + 0.02 * down - 0.1 * push, at[1] - 0.34 * down + Math.abs(sway) * 0.7 + breath + 0.05 * push, at[2] + 0.06 * down - 0.1 * push);
      rigged.group.rotation.set(turn[0] + 0.5 * down - 0.75 * push, turn[1] + 0.25 * push, turn[2] + sway * 2);
      // The grip gives on the way back and is firm when it lands.
      rigged.arm.play = this.striking ? { slack: Math.max(0, Math.sin(Math.PI * Math.min(1, this.striking.time / SWINGS[this.striking.kind].hit))) } : HOLDING;
      if (this.striking && !this.calm()) {
        const [x, y, z, rx, ry, rz] = strikeAt(this.striking.kind, this.striking.time, this.striking.way, this.striking.solid), { position, rotation } = rigged.group;
        position.x += x; position.y += y; position.z += z; rotation.x += rx; rotation.y += ry; rotation.z += rz;
      }
      this.bend(rigged);
      const { other } = this.carried;
      if (other) {
        const { position, quaternion } = rigged.group, along = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion);
        other.group.visible = this.second > 0;
        if (kind === 'boltCutters') { other.group.position.copy(CUTTERS.left.at).applyQuaternion(quaternion).add(position); other.group.quaternion.copy(quaternion).multiply(CUTTERS.left.turn); } else {
          other.group.position.copy(position).addScaledVector(along, -CARRIED[kind]!.left!);
          const back = new THREE.Vector3(-0.34, -0.42, 0.02).sub(other.group.position);
          back.addScaledVector(along, -back.dot(along)).normalize();
          other.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along.clone().cross(back), along, back));
        }
        other.group.position.x -= 0.12 * (1 - smooth(this.second)); other.group.position.y -= 0.4 * (1 - smooth(this.second));
        this.bend(other);
      }
    }
    const t = this.time;
    this.held.position.set(0, 0, 0);
    if (this.act?.tap) {
      // On the line from the eyes to the water, as far away as an arm reaches, so that it runs into the opening.
      const { spout } = this, far = Math.min(0.56, spout.length() - 0.02), on = smooth(Math.max(0, Math.min(1, t / 0.5))) * (1 - smooth(Math.max(0, Math.min(1, (t - this.act.seconds + 0.45) / 0.45))));
      if (spout.z < -0.1) this.held.position.copy(spout).setLength(far).sub(UNDER).multiplyScalar(on);
    }
    for (const rigged of this.arms) {
      const { arm, group } = rigged;
      const { keys } = arm;
      const next = Math.max(1, keys.findIndex(([at]) => at >= t));
      const a = keys[next - 1]!, b = t >= keys.at(-1)![0] ? keys.at(-1)! : keys[next]!;
      const s = b === a ? 1 : smooth(Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0] || 1))));
      group.position.set(...a[1]).lerp(new THREE.Vector3(...b[1]), s);
      group.quaternion.copy(euler(a[2])).slerp(euler(b[2]), s);
      for (const { object, from = -1, until = 99, level } of arm.props) {
        object.visible = t >= from && t < until;
        if (level) object.scale.y = Math.max(0.01, level(t));
      }
      this.bend(rigged);
    }
  }

  private poseLever({ at, turn }: { at: THREE.Vector3; turn: THREE.Quaternion }, { bar, out, push, effort }: Pry): void {
    // The free end comes towards the player, who looks along positive Z of the car: their right is its negative X.
    const shake = effort * 0.006, up = PRY.up - push + shake * Math.sin(this.alive * 47), aside = PRY.aside + shake * Math.sin(this.alive * 39);
    const free = new THREE.Vector3(-Math.sin(aside) * Math.cos(up), Math.sin(up), -Math.cos(aside) * Math.cos(up));
    const z = free.clone().negate(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x);
    const there = turn.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)));
    const { bar: lever } = this;
    lever.position.set(0.02, -0.72, -0.3).lerp(at.clone().addScaledVector(free.clone().applyQuaternion(turn), out), bar);
    lever.quaternion.copy(there).premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5 * (1 - bar), 0, 0)));
    for (const { arm, group } of this.pryers) {
      group.position.set(0, 0, -GRIPS[arm.left ? 'left' : 'right']).applyQuaternion(lever.quaternion).add(lever.position);
      // Around the bar each hand turns so that its forearm comes from its own side of the body.
      const along = new THREE.Vector3(0, 0, 1).applyQuaternion(lever.quaternion), back = new THREE.Vector3(...(arm.left ? [-0.34, -0.42, 0.02] as const : CUTTER_ELBOW)).sub(group.position);
      back.addScaledVector(along, -back.dot(along)).normalize();
      group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along.clone().cross(back), along, back));
    }
    for (const pryer of this.pryers) { pryer.arm.play = { slack: 0.5 * (1 - Math.min(1, effort)) }; this.bend(pryer); }
  }

  /** The forearm always comes from the elbow beside the body, and the fingers are where they are at this moment. */
  private bend(rigged: Rigged): void {
    const { arm, group, hand, fingers } = rigged;
    const [x, y, z] = arm.elbow ?? ELBOW, side = arm.left ? -1 : 1;
    const elbow = new THREE.Vector3(x * side, y, z).sub(group.position).applyQuaternion(group.quaternion.clone().invert());
    elbow.x *= side;
    const holds = arm.holds ?? [[0, arm.hold] as const], next = holds.findIndex(([at]) => at > this.time);
    const [from, a] = holds[next < 0 ? holds.length - 1 : Math.max(0, next - 1)]!, [until, b] = holds[next < 0 ? holds.length - 1 : next]!;
    const pose = arm.live && !this.calm() ? arm.live(this.alive) : mix(a, b, until > from ? smooth((this.time - from) / (until - from)) : 1);
    // Living hands are never still: the fingers follow the grip in their own time.
    if (this.calm()) return hand.pose(pose, elbow);
    if (rigged.seen < 0) fingers.reset();
    const seconds = Math.max(0, this.alive - Math.max(0, rigged.seen));
    rigged.seen = this.alive;
    hand.pose(fingers.step(pose, seconds, group.position, group.quaternion, !!arm.left, arm.play ?? HOLDING, this.hand.skeleton.data.rest[0]!), elbow);
  }

  private build(arm: Arm, into: THREE.Group): Rigged {
    const group = new THREE.Group(), hand = new Hand(this.hand, this.materials.skins[arm.left ? 1 : 0], arm.left);
    hand.sleeve.add(new THREE.Mesh(this.shapes.get('sleeve')!.geometry, this.materials.sleeve ?? this.materials.food));
    group.add(hand.object, ...arm.props.map(({ object }) => object));
    into.add(group);
    return { arm, group, hand, fingers: new Fingers(arm.left ? 2 : 1), seen: -1 };
  }

  // ---------------------------------------------------------------- choreography

  private plan(meal: Meal): Act {
    if (meal === 'tap') return this.fromTap();
    if (meal in TIPPED) return this.tip(meal);
    if (meal in MORSELS) return this.bite(meal as HandFood);
    return this.spoon(meal as Contents);
  }

  private sipHot(): Act {
    const mug = this.items.special('mug', mugShape), water = this.items.special('mug of water', (b) => broth(b, { id: 'water', of: [], state: 'done' }, MUG.radius - 0.003));
    mug.position.y = water.position.y = -0.042;
    water.position.y += MUG.full - 0.006;
    const local: Vec3 = [0, MUG.height - 0.042, 0.03], at = (seconds: number, angle: number): Key => [seconds, bring(local, [angle, 0, 0], MOUTH), [angle, 0, 0]];
    return {
      seconds: 3.4, nods: [1.3, 1.75, 2.15], lean: [0.8, 2.4, 0.07],
      arms: [{ hold: grasp('round', MUG.radius), props: [{ object: water, until: 1.2 }, { object: mug }], keys: [
        [0, [0.17, -0.55, -0.3], [-0.3, 0, -0.1]], [0.55, [0.06, -0.14, -0.36], [0.05, 0, 0]], [0.8, [0.05, -0.12, -0.34], [0.08, 0, 0]], at(1.2, 0.5), at(1.5, 0.62), at(1.65, 0.6), at(1.95, 0.8), at(2.4, 1), [2.9, [0.07, -0.17, -0.35], [0.1, 0, 0.03]], [3.4, [0.17, -0.55, -0.3], [-0.3, 0, -0.1]],
      ] }],
    };
  }

  private tip(kind: ItemKind): Act {
    const { like, hand, radius, aside, top } = TIPPED[kind]!;
    const height = kind === 'water' || kind === 'jug' ? 0.24 : kind === 'cereal' ? 0.27 : kind === 'peas' ? 0.2 : boundsOf(kind as ModelName).max[1]!;
    const local: Vec3 = top ? [top[0] - aside, top[1] - hand, top[2]] : [-aside, height - hand, 0];
    const object = this.items.special(`held ${kind}`, kind === 'water' ? 'open' : kind);
    object.position.set(-aside, -hand, 0);
    const at = (seconds: number, angle: number): Key => [seconds, bring(local, [angle, 0, 0], MOUTH), [angle, 0, 0]];
    const gulps = [1.15, 1.55, 1.95];
    return {
      seconds: 3.1,
      arms: [{
        hold: grasp(like, radius), props: [{ object }],
        keys: [
          [0, [0.17, -0.55, -0.3], [-0.3, 0, -0.1]], [0.5, [0.075 + aside * 0.5, -0.17, -0.36], [0.12, 0, 0.05]], [0.62, [0.075 + aside * 0.5, -0.165, -0.36], [0.14, 0, 0.05]],
          at(1.05, 1.22), at(1.25, 1.3), at(1.4, 1.28), at(1.65, 1.4), at(1.8, 1.38), at(2.1, 1.52), at(2.25, 1.5),
          [2.65, [0.08 + aside * 0.5, -0.18, -0.35], [0.15, 0, 0.04]], [3.1, [0.17, -0.55, -0.3], [-0.3, 0, -0.1]],
        ],
      }],
      nods: gulps, lean: [0.7, 2.25, 0.11],
    };
  }

  /** The opening is at `UNDER`. Fuller is heavier: the hand sinks a little and the wrist gives. */
  private underTap(kind: ItemKind, from: number, to: number, start: number, end: number): Act {
    const { like, hand, radius, aside, top } = TIPPED[kind]!, clear = kind === 'water' || kind === 'jug', height = clear ? 0.24 : boundsOf(kind as ModelName).max[1]!;
    const local: Vec3 = top ? [top[0] - aside, top[1] - hand, top[2]] : [-aside, height - hand, 0];
    const props: Prop[] = [];
    if (clear) {
      const wall = this.items.special(`clear ${kind}`, (b) => clearBottle(b, kind)), water = this.items.special(`${this.murky ? 'cloudy ' : ''}water in ${kind}`, (b) => waterIn(b, kind, this.murky)), high = kind === 'water' ? 0.172 : 0.195;
      wall.position.set(-aside, -hand, 0); water.position.set(-aside, 0.004 - hand, 0);
      props.push({ object: water, from: from > 0 ? -1 : start, level: (t) => high * (from + (to - from) * Math.max(0, Math.min(1, (t - start) / (end - start)))) }, { object: wall });
    } else { const object = this.items.special(`held ${kind}`, kind); object.position.set(-aside, -hand, 0); props.push({ object }); }
    const heavy = (ITEMS[kind].weight * to) / 5, below: Vec3 = [UNDER.x, UNDER.y - 0.012, UNDER.z];
    const at = (seconds: number, turn: Vec3, down = 0): Key => [seconds, bring(local, turn, [below[0], below[1] - down, below[2]]), turn];
    return {
      seconds: end + 0.62,
      arms: [{
        hold: grasp(like, radius), props,
        keys: [[0, [0.17, -0.55, -0.3], [-0.3, 0, -0.1]], at(0.5, [0.1, 0, 0.09]), at(start, [0.09, 0, 0.08]), at(end, [0.05, 0, 0.03], 0.008 + 0.022 * heavy), at(end + 0.1, [0.03, 0, 0.02], 0.02 + 0.03 * heavy), [end + 0.62, [0.17, -0.55, -0.3], [-0.2, 0, -0.1]]],
      }, {
        // The other hand turns the tap on, and off again.
        left: true, hold: grasp('reach'), props: [], holds: [[0.2, grasp('reach')], [0.34, grasp('hook')], [0.52, grasp('hook')], [0.66, grasp('reach')], [end - 0.2, grasp('reach')], [end - 0.06, grasp('hook')], [end + 0.1, grasp('hook')], [end + 0.26, grasp('reach')]],
        keys: [[0, [-0.2, -0.5, -0.26], [-0.4, 0, 0.2]], [0.32, [UNDER.x - 0.035, UNDER.y + 0.045, UNDER.z + 0.01], [0.1, -0.2, 0.5]], [0.5, [UNDER.x - 0.03, UNDER.y + 0.05, UNDER.z + 0.01], [0.1, -0.2, 0]], [0.95, [-0.2, -0.5, -0.26], [-0.4, 0, 0.2]],
          [Math.max(0.96, end - 0.42), [-0.2, -0.5, -0.26], [-0.4, 0, 0.2]], [end - 0.04, [UNDER.x - 0.03, UNDER.y + 0.05, UNDER.z + 0.01], [0.1, -0.2, 0]], [end + 0.12, [UNDER.x - 0.035, UNDER.y + 0.045, UNDER.z + 0.01], [0.1, -0.2, 0.5]], [end + 0.62, [-0.2, -0.5, -0.26], [-0.4, 0, 0.2]]],
      }],
      nods: [],
    };
  }

  private fromTap(): Act {
    const tumbler = this.items.special('glass', glass), water = this.items.special(`glass ${this.murky ? 'cloudy ' : ''}water`, (b) => b.tube('gloss', this.murky ? '#b3ac94' : '#a9c6cc', [0, 0.05, 0], 0.1, 0.0312, 0.0268, { touch: false, segments: 32 }));
    tumbler.position.set(0, -0.055, 0);
    water.position.set(0, -0.047, 0);
    // Fills under the tap, then goes down with every gulp.
    const level = (t: number) => (t < 1.4 ? smooth(Math.max(0, Math.min(1, (t - 0.5) / 0.6))) : 1 - Math.max(0, Math.min(1, (t - 1.7) / 0.95)));
    const local: Vec3 = [0, 0.063, 0.02];
    const at = (seconds: number, angle: number): Key => [seconds, bring(local, [angle, 0, 0], MOUTH), [angle, 0, 0]];
    return {
      seconds: 3.6,
      arms: [{
        hold: grasp('round', 0.0315), props: [{ object: water, from: 0.52, until: 2.65, level }, { object: tumbler }],
        keys: [
          [0, [0.17, -0.5, -0.3], [-0.2, 0, -0.1]], [0.5, [0.012, -0.085, -0.43], [0.02, 0, 0]], [1.15, [0.012, -0.088, -0.43], [0.02, 0, 0]],
          at(1.6, 0.75), at(1.85, 0.95), at(2.2, 1.15), at(2.6, 1.4), at(2.75, 1.4), [3.15, [0.08, -0.2, -0.36], [0.1, 0, 0]], [3.6, [0.17, -0.55, -0.3], [-0.2, 0, -0.1]],
        ],
      }],
      nods: [1.75, 2.1, 2.45], lean: [1.25, 2.75, 0.09],
    };
  }

  private bite(kind: HandFood): Act {
    const morsel = MORSELS[kind];
    const { hold, bites } = morsel;
    const wraps = 'grip' in hold;
    const count = bites.length;
    const first = 0.95, every = 0.85;
    const rest: Vec3 = wraps ? [0.055, -0.145, -0.31] : [0.085, -0.13, -0.31];
    const restTurn: Vec3 = wraps ? [0.42, 0.1, 0.08] : [0.1, 0.22, -0.04];
    const biteTurn: Vec3 = wraps ? [0.95, 0, 0.05] : [0.12, 1.02, 0];
    const props: Prop[] = [];
    for (let i = 0; i <= count; i++) {
      const { geometry } = this.shapes.get(`${kind} ${i}`)!;
      // The last piece of thin food is eaten whole. A core stays in the hand.
      props.push({ object: new THREE.Mesh(geometry, this.materials.food), from: i ? first + every * (i - 1) : -1, until: i < count ? first + every * i : wraps ? 99 : first + every * count });
    }
    const keys: Key[] = [[0, [0.18, -0.52, -0.28], [0, 0, -0.2]], [0.5, rest, restTurn]];
    const mouthful = (i: number): Vec3 => (i < count ? bites[i]!.slice(0, 3) as unknown as Vec3 : [-0.012, 0.012, 0]);
    const total = wraps ? count : count + 1;
    for (let i = 0; i < total; i++) {
      const at = first + every * i, target = bring(mouthful(i), biteTurn, MOUTH);
      keys.push([at - 0.05, target, biteTurn], [at + 0.08, [target[0], target[1] - 0.004, target[2] - 0.006], biteTurn]);
      if (i < total - 1) keys.push([at + 0.42, rest, restTurn], [at + 0.48, rest, restTurn]);
    }
    const end = first + every * (total - 1) + 0.75;
    keys.push([end, [0.18, -0.55, -0.28], [0, 0, -0.2]]);
    return {
      seconds: end, nods: Array.from({ length: total }, (_, i) => first + every * i),
      arms: [{ hold: 'grip' in hold ? grasp('ball', hold.grip) : grasp('pinch', hold.pinch), props, keys }],
    };
  }

  private spoon(what: Contents | Fare): Act {
    const fare = typeof what === 'string' ? null : what, kind = fare ? fareKey(fare) : (what as Contents);
    const open = this.items.special(`open ${kind}`, (b) => { if (!fare) return opened(b, what as Contents); mugShape(b); broth(b, fare, MUG.radius - 0.002, MUG.full); });
    const { max } = fare ? { max: [MUG.radius, MUG.full, MUG.radius] } : what === 'jam' ? { max: [0.036, 0.094, 0.036] } : boundsOf(what as Exclude<Contents, 'jam'>);
    const height = max[1]!, flat = kind === 'sardines';
    const hand = flat ? height / 2 : height * 0.5;
    const radius = flat ? 0.044 : Math.min(0.044, max[0]!);
    open.position.set(0, -hand, 0);
    const tilt: Vec3 = [0.5, 0, -0.1];
    const tin: Vec3 = [-0.075, flat ? -0.17 : -0.2, -0.32];
    const surface = new THREE.Vector3(flat ? 0.01 : 0.006, height - hand, 0).applyQuaternion(euler(tilt)).add(new THREE.Vector3(...tin));
    const spoon = this.items.special('spoon', spoonShape);
    const load = this.items.special(`spoonful ${kind}`, (b) => { if (fare) spoonful(b, fare, 0.0115, [-SPOON_LENGTH, 0.0032, 0]); else heapOf(b, what as Contents, 0.011, [-SPOON_LENGTH, 0.003, 0], 9); });
    const load2 = load.clone(), load3 = load.clone();
    const bowl: Vec3 = [-SPOON_LENGTH, 0, 0];
    const dip = (seconds: number, down: number, turn: Vec3): Key => [seconds, bring(bowl, turn, [surface.x, surface.y - down, surface.z]), turn];
    const into: Vec3 = [0, 0.3, 0.72], lift: Vec3 = [0, 0.3, 0.12], eat: Vec3 = [0.02, 1.18, 0.05];
    const keys: Key[] = [[0, [0.24, -0.5, -0.26], [0, 0.2, 0.3]]];
    const times = [0.62, 1.72, 2.82];
    for (const t of times) {
      keys.push(dip(t, -0.03, into), dip(t + 0.14, 0.014, into), dip(t + 0.32, -0.045, lift), [t + 0.66, bring(bowl, eat, MOUTH), eat], [t + 0.76, bring(bowl, eat, MOUTH), eat]);
    }
    const end = 4.15;
    keys.push([end, [0.24, -0.5, -0.26], [0, 0.3, 0.2]]);
    const carried = (object: THREE.Object3D, i: number): Prop => ({ object, from: times[i]! + 0.14, until: times[i]! + 0.72 });
    return {
      seconds: end, nods: times.map((t) => t + 0.68),
      arms: [
        { left: true, hold: flat ? grasp('tray', radius) : grasp('round', radius), props: [{ object: open }], keys: [[0, [-0.2, -0.56, -0.28], [0, 0, 0.2]], [0.5, tin, tilt], [3.6, tin, tilt], [end, [-0.2, -0.56, -0.28], [0, 0, 0.2]]] },
        { hold: grasp('spoon'), props: [{ object: spoon }, carried(load, 0), carried(load2, 1), carried(load3, 2)], keys },
      ],
    };
  }
}

/** Bottle and jug without a cap, clear enough to see the water rise. */
function clearBottle(b: Builder, kind: 'water' | 'jug'): void {
  const jug = kind === 'jug', wall = 0.0012;
  const outside = jug ? [[0.04, 0], [0.044, 0.006], [0.046, 0.05], [0.043, 0.13], [0.039, 0.19], [0.043, 0.24]] : [[0.034, 0], [0.037, 0.006], [0.037, 0.17], [0.03, 0.2], [0.014, 0.226], [0.013, 0.24]];
  const line = [[0, 0], ...outside, ...outside.slice().reverse().map(([x, y]) => [x! - wall, Math.max(wall, y!)]), [0, wall]].map(([x, y]) => new THREE.Vector2(x, y));
  b.shape('glass', jug ? '#a8cdbf' : '#cfe4ea', new THREE.LatheGeometry(line, 36), [0, 0, 0]);
  b.shape('gloss', jug ? '#8fb3a6' : '#b9d3db', new THREE.TorusGeometry(jug ? 0.0425 : 0.0132, 0.0011, 8, 36), [0, 0.24, 0], [Math.PI / 2, 0, 0]);
  if (!jug) { b.shape('matte', '#e6ecec', hollow(0.0376, 0.0376, 0.04, 32, 0.0004), [0, 0.108, 0]); return; }
  const handle = new THREE.CatmullRomCurve3([[-0.036, 0.215, 0], [-0.075, 0.21, 0], [-0.084, 0.15, 0], [-0.07, 0.085, 0], [-0.04, 0.075, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  b.shape('gloss', '#8fb3a6', new THREE.TubeGeometry(handle, 28, 0.0065, 10), [0, 0, 0]);
}
/** One metre of water, as wide as the inside. It is scaled to its level. */
function waterIn(b: Builder, kind: 'water' | 'jug', murky: boolean): void {
  const [top, foot] = kind === 'jug' ? [0.0372, 0.0425] : [0.0355, 0.0355];
  b.tube('glass', murky ? '#97895f' : '#4f93a8', [0, 0.5, 0], 1, top!, foot!, { touch: false, segments: 36 }); b.tube('gloss', murky ? '#b8ad8e' : '#b9d2d8', [0, 1, 0], 0.002, top! * 0.99, top! * 0.99, { touch: false, segments: 36 });
}

function glass(b: Builder): void {
  const wall = [[0, 0], [0.028, 0], [0.034, 0.118], [0.0325, 0.118], [0.0268, 0.008], [0, 0.008]].map(([x, y]) => new THREE.Vector2(x, y));
  b.shape('glass', '#ffffff', new THREE.LatheGeometry(wall, 36), [0, 0, 0]);
  b.shape('gloss', '#c9d8d9', new THREE.TorusGeometry(0.0333, 0.0009, 8, 40), [0, 0.118, 0], [Math.PI / 2, 0, 0]);
}

function spoonShape(b: Builder): void {
  const steel = '#c9cac7';
  const bowl = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.021, 0.0085, 0.0145);
  b.shape('metal', steel, bowl, [-SPOON_LENGTH, 0.003, 0]);
  // The inside of the bowl, a little smaller and facing up.
  const inner = bowl.clone().scale(0.94, 0.86, 0.93);
  inner.scale(1, 1, -1);
  b.shape('metal', '#b4b5b2', inner, [-SPOON_LENGTH, 0.0032, 0]);
  const path = new THREE.CatmullRomCurve3([[-0.098, 0.002, 0], [-0.085, 0.006, 0], [-0.04, 0.004, 0], [0.01, 0, 0], [0.055, 0.004, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  b.shape('metal', steel, new THREE.TubeGeometry(path, 30, 0.0026, 10).scale(1, 0.7, 1.25), [0, 0, 0]);
}

const FOOD: Record<Contents, readonly [colour: string, sauce: string]> = {
  beans: ['#c08a55', '#a4481d'], tomatoes: ['#b5301c', '#a02a16'], jam: ['#b55f1c', '#a5531f'], sardines: ['#a9aaa2', '#8a7a3c'],
};

/** A loose pile of whatever is in the tin. */
function heapOf(b: Builder, kind: Contents, radius: number, [x, y, z]: Vec3, count: number): void {
  const [colour, sauce] = FOOD[kind];
  b.ball('gloss', sauce, [x, y, z], [radius * 1.25, radius * 0.36, radius]);
  if (kind === 'jam') { b.ball('gloss', colour, [x, y + 0.002, z], [radius * 0.8, radius * 0.5, radius * 0.7]); return; }
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, r = radius * 0.85 * Math.sqrt((i + 0.3) / count);
    const size = kind === 'beans' ? [0.0058, 0.0036, 0.0038] : kind === 'tomatoes' ? [0.0075, 0.004, 0.0065] : [0.012, 0.0032, 0.0045];
    b.ball('gloss', colour, [x + Math.cos(a) * r * 1.1, y + radius * 0.2 + (i % 3) * 0.0012, z + Math.sin(a) * r * 0.8], size as unknown as Vec3, [0, a * 1.7, 0]);
  }
}

/** The tin or jar without its lid. */
function opened(b: Builder, kind: Contents): void {
  if (kind === 'jam') {
    b.tube('gloss', '#a5531f', [0, 0.045, 0], 0.09, 0.036, 0.036, { touch: false, segments: 28 });
    b.shape('gloss', '#d8dcd8', new THREE.TorusGeometry(0.0345, 0.0022, 8, 32), [0, 0.092, 0], [Math.PI / 2, 0, 0]);
    heapOf(b, kind, 0.02, [0, 0.09, 0], 1);
    b.box('matte', '#efe6d0', [-0.02, 0.025, 0.0355], [0.02, 0.062, 0.0365], { touch: false });
    return;
  }
  const { max } = boundsOf(kind);
  b.model(kind, [0, 0, 0], 0, { touch: false });
  const top = max[1]!;
  if (kind === 'sardines') {
    b.box('gloss', FOOD.sardines[1], [-max[0]! * 0.84, top - 0.004, -max[2]! * 0.8], [max[0]! * 0.84, top + 0.0012, max[2]! * 0.8], { round: 0.002, touch: false });
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.0148;
      b.ball('gloss', i % 2 ? '#b9bab2' : '#a3a69f', [0.002 * (i % 2), top + 0.002, z], [0.048, 0.0055, 0.0068]);
      b.ball('gloss', '#5f6a72', [0.002 * (i % 2), top + 0.0052, z], [0.042, 0.0028, 0.0032]);
    }
    return;
  }
  const r = max[0]! * 0.9;
  b.tube('gloss', FOOD[kind][1], [0, top - 0.001, 0], 0.004, r, r, { touch: false, segments: 36 });
  b.shape('metal', '#c9c9c4', new THREE.TorusGeometry(r + 0.001, 0.0017, 8, 40), [0, top + 0.0012, 0], [Math.PI / 2, 0, 0]);
  const [colour] = FOOD[kind];
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4, d = r * 0.9 * Math.sqrt((i + 0.5) / 46);
    const size: Vec3 = kind === 'beans' ? [0.0066, 0.0034, 0.0042] : [0.0105, 0.0036, 0.0085];
    if (kind === 'tomatoes' && i > 24) break;
    b.ball('gloss', colour, [Math.cos(a) * d, top + 0.0016, Math.sin(a) * d], size, [0, a * 1.7, 0]);
  }
}

/** What goes from the hand to the mouth as it is. */
export const EDIBLE = (Object.keys(ITEMS) as ItemKind[]).filter((kind) => !ITEMS[kind].raw && (ITEMS[kind].food ?? ITEMS[kind].drink));
