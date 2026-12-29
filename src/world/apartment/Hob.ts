import * as THREE from 'three';
import { HOB } from '../../balance/cooking';
import { en } from '../../i18n/en';
import type { Dish } from '../../inventory/Store';
import type { Vec3 } from '../../physics/Physics';
import { Steam } from '../steam';
import { Interactable, type UseResult } from './interactables';

/** One plate of the stove. It glows while it is on, and what boils on it steams. */
export class Hob extends Interactable {
  on = false;
  /** Whether the city still gives power. */
  power = true;
  /** What is in the pot on it. */
  dish: () => Dish | null = () => null;
  private glow = 0;
  private readonly plate: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly lamp: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly cloud: Steam;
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
    this.cloud = new Steam();
    this.cloud.mesh.position.set(plate[0], plate[1] + 0.11, plate[2]);
    for (const one of [this.plate, this.lamp, this.cloud.mesh]) { one.visible = false; one.castShadow = false; this.root.add(one); }
  }

  get verb(): string { return en.verbs.cookAt; }
  use(): UseResult { return { cook: HOB }; }

  override get state(): number { return Number(this.on); }
  override set state(value: number) { this.on = value > 0; }

  override update(seconds: number): boolean {
    const hot = this.on && this.power, dish = this.dish(), near = (now: number, goal: number, speed: number) => now + (goal - now) * Math.min(1, seconds * speed);
    this.glow = near(this.glow, hot ? 1 : 0, hot ? 0.5 : 0.25);
    this.plate.visible = this.glow > 0.02;
    this.plate.material.opacity = 0.5 * this.glow;
    this.lamp.visible = hot;
    this.lamp.material.opacity = 1;
    this.cloud.update(seconds, dish, hot);
    return false;
  }
}
