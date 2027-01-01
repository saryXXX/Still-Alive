import * as THREE from 'three';
import { districtAt, isOpen } from '../geo/places';
import { ROOM_BOXES, type BounceBox } from './bounce';
import { HOME, TEO } from './district/layout';
import type { Vec3 } from '../physics/Physics';
import type { Run } from '../core/Run';
import { ITEMS } from '../balance/items';
import type { Dish, Stack } from '../inventory/Store';
import { CAMP, FIREWOOD } from './items/campfire';
import { POT } from './items/pot';
import { Steam } from './steam';
import { CANDLE, candleHeight } from './items/candle';
import { FLAMES, TORCH, WAYS } from './torch';

const SHOWN = 34;
/** Pots away from the kitchen that are seen steaming at once. */
const POTS = 3;

const NOISE = /* glsl */ `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`;
/** Always turned towards the eye, and upright. */
const CARD = 'varying vec2 vUv; void main() { vUv = uv; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec2 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xy + vec2(0.0, 0.0001)); c.xy += (position.x * vec2(up.y, -up.x) + position.y * up) * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * c; }';
const FLAME = /* glsl */ `
  uniform float uTime, uGlow, uBlue, uFoot;
  varying vec2 vUv;
  ${NOISE}
  void main() {
    vec2 p = vec2(vUv.x - 0.5, vUv.y);
    p.x += (noise(vec2(uTime * 1.3, p.y * 2.0 - uTime * 1.6)) - 0.5) * 0.14 * p.y;
    float y = p.y / (0.84 + 0.1 * noise(vec2(uTime * 1.9, 4.0)));
    float width = 0.27 * pow(clamp(y, 0.0, 1.0), 0.5) * pow(clamp(1.0 - y, 0.0, 1.0), 0.8) * 1.9;
    float body = smoothstep(width, width * 0.3, abs(p.x)) * step(0.0, 1.0 - y);
    float core = smoothstep(width * 0.8, 0.0, abs(p.x)) * smoothstep(1.0, 0.2, y);
    vec3 color = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.84, 0.5), core) * (0.9 + 0.9 * core);
    color = mix(color, vec3(0.16, 0.26, 0.8), smoothstep(0.16, 0.0, y) * 0.7 * uFoot);
    // Between boards a flame has no clear beginning.
    body *= mix(smoothstep(0.0, 0.4, y), 1.0, uFoot);
    // Gas burns blue, and lets through what is behind it.
    color = mix(color, mix(vec3(0.05, 0.2, 0.95), vec3(0.45, 0.7, 1.0), core * 0.6), uBlue);
    gl_FragColor = vec4(color * body * uGlow, body * uGlow * (1.0 - 0.7 * uBlue));
    #include <colorspace_fragment>
  }
`;
const HALO = /* glsl */ `
  uniform float uGlow, uBlue;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0, edge = 1.0 - smoothstep(0.5, 1.0, d);
    gl_FragColor = vec4(mix(vec3(1.0, 0.47, 0.15), vec3(0.08, 0.16, 0.5), uBlue) * uGlow * edge * (0.16 * exp(-d * d * 26.0) + 0.05 * exp(-d * 4.5)), 0.0);
    #include <colorspace_fragment>
  }
`;

/** A flame with the glow around it. Its foot is where it is placed. */
export class Flame {
  readonly root = new THREE.Group();
  private readonly uniforms = { uTime: { value: 0 }, uGlow: { value: 1 }, uBlue: { value: 0 }, uFoot: { value: 1 } };
  constructor(tall = 0.046, private readonly seed = Math.random() * 90) {
    const card = (size: number, y: number, fragmentShader: string, over: THREE.BlendingDstFactor, order: number) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        uniforms: this.uniforms, vertexShader: CARD, fragmentShader, transparent: true, depthWrite: false, toneMapped: false,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: over,
      }));
      mesh.scale.setScalar(size);
      mesh.position.y = y;
      mesh.renderOrder = order;
      mesh.castShadow = false;
      this.root.add(mesh);
    };
    card(tall, tall * 0.42, FLAME, THREE.OneMinusSrcAlphaFactor, 5);
    card(tall * 9, tall * 0.4, HALO, THREE.OneFactor, 6);
    this.root.visible = false;
  }
  /** How bright, 0 to 1, at this moment. `still` for whoever wants less movement. */
  show(glow: number, time: number, still = false, size = 1, blue = false, halo = true): void {
    // Many tongues burn as one: a single glow is around all of them.
    this.root.children[1]!.visible = halo;
    this.root.scale.setScalar(size);
    this.uniforms.uBlue.value = Number(blue);
    this.uniforms.uFoot.value = size > 1.5 ? 0 : 1;
    this.root.visible = glow > 0;
    this.uniforms.uGlow.value = glow;
    this.uniforms.uTime.value = still ? this.seed : this.seed + time;
  }
  dispose(): void { for (const { geometry, material } of this.root.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) { geometry.dispose(); material.dispose(); } }
}

/** A flame is never quite steady, and its last minutes are weak. */
export function flicker(seed: number, time: number, left: number, still: boolean): number {
  const alive = still ? 1 : 0.93 + 0.045 * Math.sin(time * 7.1 + seed + 2 * Math.sin(time * 1.7 + seed)) + 0.035 * Math.sin(time * 12.7 + seed * 3);
  return alive * Math.min(1, 0.45 + left / 20);
}

export interface Box { min: Vec3; max: Vec3; }
/** An open door in the world: the wall it is in lies at `wall` on the axis across it, and it is open between `from` and `to`. */
export interface Way { across: 'x' | 'z'; wall: number; from: number; to: number; floor: number; open: number; }

/** The walls that hold the light of a flame, in the world. Null under the sky, where nothing does. */
export function roomAround(run: Pick<Run, 'apartment' | 'district'>, at: Vec3): Box | null {
  const place = districtAt(at), box = (x0: number, x1: number, z0: number, z1: number, low = -0.3, high = 2.9): Box => ({ min: [x0 + HOME[0], low + HOME[1], z0 + HOME[2]], max: [x1 + HOME[0], high + HOME[1], z1 + HOME[2]] });
  if (isOpen(place)) return null;
  if (!place) {
    const room = run.apartment.roomAt(at[0], at[2]);
    if (room === 'bedroom') return box(-0.3, 3.85, -0.3, 4.25);
    if (room === 'bathroom') return box(-0.3, 2.65, 4.25, 7.3);
    if (room === 'hall') return box(2.65, 10.5, 4.25, 6.75);
    return box(3.85, 10.6, -0.3, 4.25);
  }
  if (place === 'teo') return at[0] < 15.25 ? box(TEO.x[0] - 0.1, 15.25, -0.3, TEO.z[1] + 0.05) : box(15.25, TEO.x[1] + 0.3, -0.3, TEO.z[1] + 0.05);
  if (place === 'flat1a' || place === 'flat2b' || place === 'flat11' || place === 'flat22') {
    const [x, y, z] = [at[0] + HOME[0], at[1] + HOME[1], at[2] + HOME[2]], gap = ({ min, max }: BounceBox) => Math.max(min[0] - x, x - max[0], min[2] - z, z - max[2]), { min, max } = [...ROOM_BOXES[place]].sort((a, b) => gap(a) - gap(b))[0]!;
    return { min: [min[0] - 0.05, Math.min(min[1], y) - 0.3, min[2] - 0.2], max: [max[0] + 0.05, max[1] + 0.2, max[2] + 0.05] };
  }
  const { uMin, uMax } = run.district.lightOf(place), low = uMin.value, high = uMax.value;
  // Light reaches the flights above and below, not the whole house.
  const y: [number, number] = place === 'stairs' || place === 'stairs17' || place === 'stairs4' ? [at[1] + HOME[1] - 2.8, at[1] + HOME[1] + 2.8] : [low.y - 0.3, high.y + 0.3];
  return { min: [low.x - 0.1, y[0], low.z - 0.1], max: [high.x + 0.1, y[1], high.z + 0.1] };
}

/** Open doors in the walls of this room. */
export function waysOut(box: Box, ways: readonly Way[]): Way[] {
  return ways.filter(({ across, wall, from, to, floor, open }) => {
    const i = across === 'x' ? 0 : 2, along = 2 - i;
    return open > 0.02 && Math.min(Math.abs(wall - box.min[i]!), Math.abs(wall - box.max[i]!)) < 0.2 && to > box.min[along]! && from < box.max[along]! && floor > box.min[1] - 0.4 && floor < box.max[1];
  }).slice(0, WAYS);
}

const strength = { hand: 1, stood: 1.15, match: 0.5, camp: 0.3, fire: 1.5 };
const FAR = 1e4;

/** One tongue of flame, from the middle of what it burns on. Sizes are in candle flames. */
interface Tongue { x: number; y: number; z: number; size: number; blue: boolean }
/** Under a pot the flames of a fire come out at its sides. */
function tonguesOf(stack: Stack, pot: boolean): Tongue[] {
  const { heats } = ITEMS[stack.kind], round = (n: number, r: number, y: number, size: (i: number) => number, blue: boolean) => Array.from({ length: n }, (_, i): Tongue => { const a = ((i + 0.3) * 2 * Math.PI) / n; return { x: r * Math.cos(a), y, z: r * Math.sin(a), size: size(i), blue }; });
  if (heats === 'camp') return round(pot ? 12 : 9, pot ? 0.078 : 0.027, CAMP.burner - (pot ? 0.001 : 0.004), () => (pot ? 0.8 : 0.55), true);
  if (heats === 'fire') return [...round(7, pot ? POT.radius + 0.028 : 0.075, pot ? 0.085 : 0.05, (i) => 3 + ((i * 37) % 11) / 9, false), ...(pot ? round(4, 0.06, 0.02, () => 2.4, false) : [...round(3, 0.03, 0.08, (i) => 4.4 + i * 0.5, false)])];
  return [{ x: 0, y: (Math.min(stack.count, 3) - 1) * CANDLE.size + candleHeight(stack), z: 0, size: 1, blue: false }];
}

/** Every candle that burns: how it is seen, and the light it gives. */
export class Flames {
  readonly root = new THREE.Group();
  private readonly pool = Array.from({ length: SHOWN }, (_, i) => new Flame(CANDLE.flame, i * 7.3));
  private readonly steam = Array.from({ length: POTS }, () => new Steam());
  private last = 0;
  constructor() { for (const flame of this.pool) this.root.add(flame.root); for (const { mesh } of this.steam) this.root.add(mesh); }

  /** What rises from pots on small stoves and fires. */
  private boil(run: Run, eyes: THREE.Vector3, time: number): void {
    const seconds = Math.min(0.1, Math.max(0, time - this.last)), pots: { dish: Dish; hot: boolean; at: THREE.Vector3; far: number }[] = [];
    this.last = time;
    for (const { stack, at } of run.belongings.loose.values()) {
      const dish = ITEMS[stack.kind].heats && run.belongings.contents(stack.uid)[0]?.dish;
      if (!dish) continue;
      const over = new THREE.Vector3(at[0] + HOME[0], at[1] + HOME[1] + (ITEMS[stack.kind].heats === 'camp' ? CAMP.size[1] : FIREWOOD[1]) + POT.height, at[2] + HOME[2]);
      pots.push({ dish, hot: !!stack.lit, at: over, far: eyes.distanceTo(over) });
    }
    pots.sort((a, b) => a.far - b.far);
    this.steam.forEach((steam, i) => { const pot = pots[i]; if (pot) steam.mesh.position.copy(pot.at); steam.update(seconds, pot?.dish ?? null, !!pot?.hot); });
  }

  /** `held` is where the flame in the hand is, in the world, with how bright it is. */
  update(run: Run, eyes: THREE.Vector3, time: number, still: boolean, held: { at: THREE.Vector3; glow: number } | null): void {
    const { uFlameAt, uFlameMin, uFlameMax, uFlameBase, uFlameWay } = TORCH;
    let slot = 0;
    if (held && held.glow > 0) {
      uFlameAt.value[0]!.set(held.at.x, held.at.y, held.at.z, held.glow * strength.hand);
      uFlameMin.value[0]!.setScalar(-FAR); uFlameMax.value[0]!.setScalar(FAR);
      uFlameBase.value[0] = -FAR;
      slot = 1;
    }
    const standing = run.belongings.burning.flatMap((stack) => {
      const loose = run.belongings.loose.get(stack.uid);
      if (!loose) return [];
      const at: Vec3 = [loose.at[0] + HOME[0], loose.at[1] + HOME[1], loose.at[2] + HOME[2]];
      return [{ stack, near: loose.at, at, heats: ITEMS[stack.kind].heats, far: eyes.distanceTo(new THREE.Vector3(...at)) }];
    }).sort((a, b) => a.far - b.far);
    const ways = standing.length ? run.ways : [];
    let shown = 0;
    for (const one of standing) {
      const { stack, at, heats } = one, tongues = tonguesOf(stack, !!heats && run.belongings.contents(stack.uid).length > 0), glow = flicker(stack.uid, time, stack.left!, still);
      if (shown + tongues.length <= this.pool.length) for (const { x, y, z, size, blue } of tongues) {
        const flame = this.pool[shown]!;
        flame.root.position.set(at[0] + x, at[1] + y, at[2] + z);
        flame.show(heats ? 0.8 : glow, time * (heats === 'fire' ? 1.5 : heats ? 2.6 : 1), still, size, blue, !heats || x === tongues[0]!.x);
        shown++;
      }
      const wick = at[1] + (heats ? (heats === 'fire' ? 0.5 : 0.15) : tongues[0]!.y);
      if (slot >= FLAMES) continue;
      uFlameAt.value[slot]!.set(one.at[0], wick + CANDLE.flame * 0.5, one.at[2], glow * (heats ? strength[heats] : strength.stood));
      uFlameBase.value[slot] = one.at[1];
      const box = roomAround(run, one.near);
      if (box) { uFlameMin.value[slot]!.set(...box.min); uFlameMax.value[slot]!.set(...box.max); } else { uFlameMin.value[slot]!.setScalar(-FAR); uFlameMax.value[slot]!.setScalar(FAR); }
      const open = box ? waysOut(box, ways) : [];
      for (let w = 0; w < WAYS; w++) {
        const way = open[w], value = uFlameWay.value[slot * WAYS + w]!;
        // Doors in walls across X are marked by a brightness of more than 2.
        if (way) value.set(way.wall, way.from, way.to, way.open + (way.across === 'x' ? 2 : 0)); else value.w = 0;
      }
      slot++;
    }
    for (; shown < this.pool.length; shown++) this.pool[shown]!.show(0, 0);
    this.boil(run, eyes, time);
    for (; slot < FLAMES; slot++) uFlameAt.value[slot]!.w = 0;
  }

  /** So that the first candle does not make the picture wait. */
  warm(on: boolean): void { this.pool[0]!.show(on ? 1 : 0, 0); }
  dispose(): void { for (const flame of this.pool) flame.dispose(); for (const steam of this.steam) steam.dispose(); for (const at of TORCH.uFlameAt.value) at.w = 0; }
}
