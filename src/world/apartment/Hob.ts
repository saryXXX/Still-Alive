import * as THREE from 'three';
import { HOB } from '../../balance/cooking';
import { en } from '../../i18n/en';
import { dishState, isHot, type Dish } from '../../inventory/Store';
import type { Vec3 } from '../../physics/Physics';
import { Interactable, type UseResult } from './interactables';

/** Metres: how high steam rises above a pot. */
const STEAM = { count: 9, high: 0.5 } as const;

/** One plate of the stove. It glows while it is on, and what boils on it steams. */
export class Hob extends Interactable {
  on = false;
  /** Whether the city still gives power. */
  power = true;
  /** What is in the pot on it. */
  dish: () => Dish | null = () => null;
  private glow = 0;
  private steam = 0;
  private readonly plate: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly lamp: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly cloud: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly root = new THREE.Group();

  /** `plate` is the middle of the hot plate, `knob` the switch below it. */
  constructor(plate: Vec3, readonly knob: Vec3) {
    super(HOB, 'stove');
    this.storage = HOB;
    this.at = plate;
    const glowing = (colour: string) => new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    // The plate is 9 cm wide to each side. Around it the white enamel catches a little of the light.
    const ring = new THREE.RingGeometry(0.015, 0.128, 48, 4), at = ring.getAttribute('position'), shine = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) { const r = Math.hypot(at.getX(i), at.getY(i)); shine.fill(r < 0.093 ? 1 : 0.17 * Math.max(0, (0.128 - r) / 0.035), i * 3, i * 3 + 3); }
    ring.setAttribute('color', new THREE.BufferAttribute(shine, 3));
    this.plate = new THREE.Mesh(ring, glowing('#ff3208'));
    this.plate.material.vertexColors = true;
    this.plate.rotation.x = -Math.PI / 2;
    this.plate.position.set(plate[0], plate[1] + 0.002, plate[2]);
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), glowing('#ff6a2a'));
    this.lamp.position.set(knob[0], knob[1] + 0.034, knob[2]);
    const puffs = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1) as unknown as THREE.InstancedBufferGeometry);
    puffs.instanceCount = STEAM.count;
    puffs.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: STEAM.count * 2 }, (_, i) => (i % 2 ? ((i * 0.37) % 1) : i / 2 / STEAM.count))), 2));
    this.cloud = new THREE.Mesh(puffs, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uPower: { value: 0 }, uTint: { value: new THREE.Color() } },
      vertexShader: /* glsl */ `
        attribute vec2 aSeed; uniform float uTime; varying vec2 vAt; varying float vSeen, vTurn;
        void main() {
          float age = fract(uTime * 0.36 + aSeed.x), turn = aSeed.y * 6.28;
          vec3 p = vec3(cos(turn) * 0.045 + 0.03 * age * sin(uTime * 0.9 + turn), age * ${STEAM.high.toFixed(2)}, sin(turn) * 0.045 + 0.03 * age * cos(uTime * 0.7 + turn));
          vAt = position.xy * 2.0; vTurn = turn + age * 1.4; vSeen = smoothstep(0.0, 0.2, age) * (1.0 - age) * (1.0 - age);
          vec4 v = modelViewMatrix * vec4(p, 1.0); v.xy += position.xy * (0.09 + 0.17 * age);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uPower, uTime; uniform vec3 uTint; varying vec2 vAt; varying float vSeen, vTurn;
        void main() {
          float a = atan(vAt.y, vAt.x) + vTurn, r = length(vAt), edge = 1.0 - smoothstep(0.1, 0.72 + 0.14 * sin(a * 3.0) + 0.1 * sin(a * 5.0 + vTurn * 2.0), r);
          gl_FragColor = vec4(uTint, edge * vSeen * uPower * 0.46);
          #include <colorspace_fragment>
        }`,
    }));
    this.cloud.position.set(plate[0], plate[1] + 0.11, plate[2]);
    this.cloud.frustumCulled = false;
    this.cloud.renderOrder = 5;
    for (const one of [this.plate, this.lamp, this.cloud]) { one.visible = false; one.castShadow = false; this.root.add(one); }
  }

  get verb(): string { return en.verbs.cookAt; }
  use(): UseResult { return { cook: true }; }

  override get state(): number { return Number(this.on); }
  override set state(value: number) { this.on = value > 0; }

  override update(seconds: number): boolean {
    const hot = this.on && this.power, dish = this.dish(), state = dish && dishState(dish), near = (now: number, goal: number, speed: number) => now + (goal - now) * Math.min(1, seconds * speed);
    this.glow = near(this.glow, hot ? 1 : 0, hot ? 0.5 : 0.25);
    this.steam = near(this.steam, !dish ? 0 : hot && dish.heated > dish.needs * 0.35 ? 1 : isHot(dish) ? 0.35 : 0, 0.8);
    this.plate.visible = this.glow > 0.02;
    this.plate.material.opacity = 0.5 * this.glow;
    this.lamp.visible = hot;
    this.lamp.material.opacity = 1;
    const { uTime, uPower, uTint } = this.cloud.material.uniforms as { uTime: { value: number }; uPower: { value: number }; uTint: { value: THREE.Color } };
    this.cloud.visible = this.steam > 0.02;
    uTime.value = (uTime.value + seconds) % 1000;
    uPower.value = this.steam * (hot && (state === 'burnt' || state === 'ruined') ? 1.9 : 1);
    // What burns smokes.
    if (hot && state === 'ruined') uTint.value.set('#2a2826'); else if (hot && state === 'burnt') uTint.value.set('#77716a'); else uTint.value.set('#dfe3e4');
    return false;
  }
}
