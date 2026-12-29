import * as THREE from 'three';
import { dishState, isHot, type Dish } from '../inventory/Store';

/** Metres: how high steam rises above a pot. */
const STEAM = { count: 9, high: 0.5 } as const;

/** What rises from a pot: steam while it boils, and smoke when it burns. */
export class Steam {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private power = 0;

  constructor() {
    const puffs = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1) as unknown as THREE.InstancedBufferGeometry);
    puffs.instanceCount = STEAM.count;
    puffs.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: STEAM.count * 2 }, (_, i) => (i % 2 ? ((i * 0.37) % 1) : i / 2 / STEAM.count))), 2));
    this.mesh = new THREE.Mesh(puffs, new THREE.ShaderMaterial({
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
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
  }

  update(seconds: number, dish: Dish | null, hot: boolean): void {
    const state = dish && dishState(dish), { uTime, uPower, uTint } = this.mesh.material.uniforms as { uTime: { value: number }; uPower: { value: number }; uTint: { value: THREE.Color } };
    const goal = !dish ? 0 : hot && dish.heated > dish.needs * 0.35 ? 1 : isHot(dish) ? 0.35 : 0;
    this.power += (goal - this.power) * Math.min(1, seconds * 0.8);
    this.mesh.visible = this.power > 0.02;
    uTime.value = (uTime.value + seconds) % 1000;
    uPower.value = this.power * (hot && (state === 'burnt' || state === 'ruined') ? 1.9 : 1);
    // What burns smokes.
    if (hot && state === 'ruined') uTint.value.set('#2a2826'); else if (hot && state === 'burnt') uTint.value.set('#77716a'); else uTint.value.set('#dfe3e4');
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
