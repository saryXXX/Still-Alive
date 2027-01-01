import * as THREE from 'three';
import type { Conditions } from '../core/Weather';
import { seeded } from '../core/random';
import { BULGE, CORNER, FRONT, HOUSES, KERB, NORTH, NORTH_HOUSES, PARK, SHED, SHELTER, STREET, WEST_HOUSE, YARD } from './district/layout';
import type { NearLamps, PlaceLight } from './district/light';

const DROPS = 5200, FLAKES = 9000, SPLASHES = 420, PRINTS = 220;
const f = (n: number) => n.toFixed(3);
const { park: BY_PARK, tower: TOWER, market: MARKET, annexe: STORE, garage: GARAGE } = NORTH_HOUSES, { first: FIRST, second: SECOND, strip: STRIP } = NORTH;
const inside = ({ x, z }: { x: readonly [number, number]; z: readonly [number, number] }) => `(p.x > ${f(x[0])} && p.x < ${f(x[1])} && p.z > ${f(z[0])} && p.z < ${f(z[1])})`;

/** Where houses keep the sky off. Everything falls outside of them, also when it is watched from inside. */
export const OPEN_SKY = /* glsl */ `
  /** North of the first street, but not in its courtyard. */
  bool north(vec3 p) { return p.z < (p.x > ${f(PARK.square.x[0])} ? ${f(NORTH.seam)} : ${f(YARD.z[0])}); }
  bool coveredNorth(vec3 p) { return ${inside(BY_PARK)} || ${inside(TOWER)} || ${inside({ x: [MARKET.x[0], MARKET.x[1]], z: MARKET.z })} || ${inside(STORE)} || ${inside(GARAGE)} || (p.x > ${f(CORNER.x[0])} && p.x < ${f(CORNER.x[1])} && p.z > ${f(CORNER.front - 12)}) || (p.x < ${f(WEST_HOUSE.x[1])} && p.x > ${f(WEST_HOUSE.x[0])} && p.z > ${f(PARK.square.z[1])}); }
  bool coveredHere(vec3 p) {
    bool here = p.z > ${f(FRONT - 0.12)};
    if (p.x >= ${f(STREET.west)}) here = here || (p.x > ${f(CORNER.x[0])} && p.z < ${f(CORNER.front)}) || (p.x < ${f(WEST_HOUSE.x[1])} && p.z < ${f(WEST_HOUSE.front)});
    // Behind the barrier: two houses, the first street's own corner, and the roof of the bus stop.
    else here = here || (p.z < ${f(HOUSES[24].front)} && p.x > ${f(HOUSES[24].x[0])} && p.x < ${f(HOUSES[24].x[1])})
      || (p.z < ${f(WEST_HOUSE.front)} && ((p.x > ${f(HOUSES[22].x[0])} && p.x < ${f(HOUSES[22].x[1])}) || p.x > ${f(WEST_HOUSE.x[0])}))
      || (p.y < ${f(KERB + 2.36)} && p.x > ${f(SHELTER.x[0] - 0.12)} && p.x < ${f(SHELTER.x[1] + 0.12)} && p.z > ${f(SHELTER.z[1] - 0.15)} && p.z < ${f(SHELTER.z[0] + 0.15)});
    // The shed in the courtyard.
    return here || (p.y < ${f(KERB + 2.6)} && p.x > ${f(SHED.x[0] - 0.35)} && p.x < ${f(SHED.x[1] + 0.35)} && p.z < ${f(SHED.z[1] + 0.4)});
  }
  float groundNorth(vec3 p) {
    bool across = (p.z > ${f(FIRST.road[0])} && p.z < ${f(FIRST.road[1])}) || (p.z > ${f(SECOND.road[0])} && p.z < ${f(SECOND.road[1])});
    bool planted = p.x > ${f(STRIP.x[0])} && p.x < ${f(STRIP.x[1])} && ((p.z > ${f(STRIP.z[0][0])} && p.z < ${f(STRIP.z[0][1])}) || (p.z > ${f(STRIP.z[1][0])} && p.z < ${f(STRIP.z[1][1])}));
    return p.x > ${f(NORTH.road[0])} && (p.x < ${f(NORTH.road[1])} ? !planted : across) ? 0.0 : ${f(KERB)};
  }
  float groundHere(vec3 p) {
    bool high = p.z > ${f(STREET.road[0])};
    if (p.x < ${f(BULGE.x[1])}) high = high || p.z < (p.x > ${f(BULGE.x[0])} ? ${f(BULGE.z)} : -26.3);
    else high = high || (p.x > 9.6 && p.z < ${f(STREET.road[1])}) || (p.x < -12.1 && p.z < ${f(STREET.road[1] - 1.9)});
    return high ? ${f(KERB)} : 0.0;
  }
  bool covered(vec3 p) { return north(p) ? coveredNorth(p) : coveredHere(p); }
  float groundAt(vec3 p) { return north(p) ? groundNorth(p) : groundHere(p); }
`;
export const COLOUR = /* glsl */ `
  uniform vec3 uHorizon, uAmbient, uLampAt[4], uLampLight[4];
  uniform float uGain;
  vec3 lightOn(vec3 p) {
    vec3 light = (uHorizon * 0.75 + uAmbient) * uGain;
    for (int i = 0; i < 4; i++) { vec3 to = uLampAt[i] - p; light += uLampLight[i] * 0.16 / (dot(to, to) + 0.7); }
    return light;
  }
`;
/** Drops and flakes live in a box around the eyes. What leaves it on one side comes back on the other. */
const FALLING = /* glsl */ `
  attribute vec4 aSeed;
  uniform vec3 uEyes, uMoved, uWay;
  uniform float uTime;
  varying vec2 vAt;
  varying vec4 vLight;
  ${OPEN_SKY}
  ${COLOUR}
  void main() {
    vAt = position.xy * 2.0;
    #ifdef SNOW
      vec3 box = vec3(17.0, 12.0, 17.0);
      vec3 p = aSeed.xyz * box + uMoved * (0.75 + 0.5 * aSeed.w);
      p.xz += 0.28 * vec2(sin(uTime * (0.7 + aSeed.w) + aSeed.x * 40.0), cos(uTime * (0.6 + aSeed.x) + aSeed.z * 40.0));
    #else
      vec3 box = vec3(24.0, 17.0, 24.0);
      vec3 p = aSeed.xyz * box + uMoved * (0.88 + 0.24 * aSeed.w);
    #endif
    p = uEyes + mod(p - uEyes + box * 0.5, box) - box * 0.5;
    vec3 away = p - uEyes;
    float far = length(away);
    vec3 corner;
    #ifdef SNOW
      float size = max((0.007 + 0.014 * aSeed.w * aSeed.w), far * 0.0017);
      corner = (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * vAt.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * vAt.y) * size;
      float seen = 0.95;
    #else
      vec3 along = normalize(uWay);
      float wide = max(0.0018, far * 0.0009);
      corner = normalize(cross(along, away)) * vAt.x * wide + along * vAt.y * (0.16 + 0.16 * aSeed.w);
      float seen = 0.5;
    #endif
    // Nothing right before the eyes, and nothing that ends at a visible edge.
    seen *= smoothstep(0.35, 1.3, far) * (1.0 - smoothstep(box.x * 0.36, box.x * 0.5, max(abs(away.x), abs(away.z))));
    if (covered(p) || p.y < groundAt(p)) seen = 0.0;
    vLight = vec4(lightOn(p), seen);
    gl_Position = seen > 0.0 ? projectionMatrix * viewMatrix * vec4(p + corner, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
  }
`;
const FALLING_FRAGMENT = /* glsl */ `
  varying vec2 vAt;
  varying vec4 vLight;
  void main() {
    #ifdef SNOW
      float shape = smoothstep(1.0, 0.25, length(vAt));
      vec3 color = vLight.rgb * 1.15;
    #else
      float shape = (1.0 - abs(vAt.x)) * smoothstep(1.0, 0.2, abs(vAt.y));
      vec3 color = vLight.rgb;
    #endif
    gl_FragColor = vec4(color, vLight.a * shape);
    #include <colorspace_fragment>
  }
`;
const SPLASH = /* glsl */ `
  attribute vec4 aSeed;
  uniform vec3 uEyes;
  uniform float uTime;
  varying vec2 vAt;
  varying vec4 vLight;
  varying float vAge;
  ${OPEN_SKY}
  ${COLOUR}
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    float life = uTime * (2.4 + aSeed.w) + aSeed.x * 7.0, turn = mod(floor(life), 997.0);
    vAge = fract(life);
    vAt = position.xy * 2.0;
    vec2 box = vec2(16.0), at = vec2(hash(aSeed.xy * 91.0 + turn), hash(aSeed.yz * 73.0 + turn * 1.7)) * box;
    at = uEyes.xz + mod(at - uEyes.xz + box * 0.5, box) - box * 0.5;
    vec3 p = vec3(at.x, 0.0, at.y);
    p.y = groundAt(p) + 0.012;
    float far = length(p - uEyes), seen = covered(p) ? 0.0 : 0.5 * (1.0 - vAge) * (1.0 - smoothstep(5.0, 8.0, far));
    float size = 0.012 + 0.06 * vAge;
    vLight = vec4(lightOn(p + vec3(0.0, 0.3, 0.0)), seen);
    gl_Position = seen > 0.0 ? projectionMatrix * viewMatrix * vec4(p + vec3(vAt.x, 0.0, vAt.y) * size, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
  }
`;
const SPLASH_FRAGMENT = /* glsl */ `
  varying vec2 vAt;
  varying vec4 vLight;
  varying float vAge;
  void main() {
    float d = length(vAt), ring = smoothstep(0.5, 0.8, d) * smoothstep(1.0, 0.85, d);
    gl_FragColor = vec4(vLight.rgb, vLight.a * max(ring, (1.0 - vAge) * smoothstep(0.3, 0.0, d)));
    #include <colorspace_fragment>
  }
`;
/** A sole and a heel, pressed into the snow: dark inside, with an edge that catches the light. */
const PRINT_FRAGMENT = /* glsl */ `
  uniform vec3 uHorizon, uAmbient;
  uniform float uGain, uDeep;
  varying vec2 vUv;
  varying float vFresh;
  float shape(vec2 p) {
    float sole = length((p - vec2(0.5 + 0.05 * p.y, 0.66)) * vec2(2.7, 3.3)), heel = length((p - vec2(0.5, 0.2)) * vec2(3.3, 5.6));
    // Snow never breaks off in a clean line.
    float rough = sin(p.x * 31.0 + p.y * 17.0) * 0.05 + sin(p.y * 47.0 - p.x * 23.0) * 0.05;
    float a = clamp(0.5 + (heel - sole) * 0.8, 0.0, 1.0);
    return mix(heel, sole, a) - 0.32 * a * (1.0 - a) + rough;
  }
  void main() {
    float d = shape(vUv), inside = smoothstep(1.05, 0.7, d), edge = smoothstep(1.4, 1.05, d) * smoothstep(0.8, 1.05, d);
    vec3 color = mix((uAmbient * 0.9 + uHorizon * 0.12) * uGain * 0.42, (uAmbient * 1.6 + uHorizon * 0.5) * uGain * 0.55, edge);
    gl_FragColor = vec4(color, max(inside * 0.75, edge * 0.22) * uDeep * vFresh);
    #include <colorspace_fragment>
  }
`;

function cards(count: number, seed: number): THREE.InstancedBufferGeometry {
  const random = seeded(seed), geometry = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1);
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, random), 4));
  geometry.instanceCount = 0;
  return geometry;
}

/** Everything that falls from the sky, and what it leaves on the ground for a while. Moved by the graphics card alone. */
export class Precipitation {
  readonly root = new THREE.Group();
  private readonly uniforms;
  private readonly rain: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private readonly snow: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private readonly splashes: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private readonly prints: THREE.InstancedMesh;
  private readonly fresh = new THREE.InstancedBufferAttribute(new Float32Array(PRINTS), 1);
  private printed = 0;

  /** `street` gives the light of the lamps. */
  constructor(street: PlaceLight, { uLampAt, uLampLight }: Pick<NearLamps, 'uLampAt' | 'uLampLight'> = street) {
    const { uGain, uHorizon, uAmbient } = street, v = () => ({ value: new THREE.Vector3() });
    const shared = this.uniforms = { uLampAt, uLampLight, uGain, uHorizon, uAmbient, uEyes: v(), uTime: { value: 0 }, rain: { uMoved: v(), uWay: v() }, snow: { uMoved: v(), uWay: v() }, uDeep: { value: 0 } };
    const { rain, snow, uDeep, ...all } = shared;
    const make = (count: number, seed: number, vertexShader: string, fragmentShader: string, own: object, defines = {}) => {
      const mesh = new THREE.Mesh(cards(count, seed), new THREE.ShaderMaterial({ vertexShader, fragmentShader, defines, uniforms: { ...all, ...own }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      mesh.frustumCulled = false;
      // After the city and the sky behind it.
      mesh.renderOrder = 4;
      this.root.add(mesh);
      return mesh;
    };
    this.rain = make(DROPS, 5, FALLING, FALLING_FRAGMENT, rain);
    this.snow = make(FLAKES, 6, FALLING, FALLING_FRAGMENT, snow, { SNOW: '' });
    this.splashes = make(SPLASHES, 7, SPLASH, SPLASH_FRAGMENT, {});
    const sole = new THREE.PlaneGeometry(0.15, 0.32).rotateX(-Math.PI / 2);
    sole.setAttribute('aFresh', this.fresh);
    this.prints = new THREE.InstancedMesh(sole, new THREE.ShaderMaterial({
      uniforms: { uHorizon, uAmbient, uGain, uDeep }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fragmentShader: PRINT_FRAGMENT,
      vertexShader: 'attribute float aFresh; varying vec2 vUv; varying float vFresh; void main() { vUv = uv; vFresh = aFresh; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    }), PRINTS);
    this.prints.frustumCulled = false;
    this.prints.renderOrder = 3;
    this.prints.count = 0;
    this.root.add(this.prints);
  }

  /** `seconds` is 0 while the game is paused. `calm` shows less, for players who asked for less movement. */
  update({ rain, snow, wind, cover }: Conditions, eyes: THREE.Vector3, seconds: number, outside: boolean, calm: boolean): void {
    const u = this.uniforms, share = calm ? 0.35 : 1;
    u.uTime.value += seconds;
    u.uEyes.value.copy(eyes);
    // Leans with the wind, along the street and a little towards the houses.
    u.rain.uWay.value.set(1 + 6.5 * wind * wind, -9.2 - 1.6 * rain, 0.4 + 1.6 * wind * wind);
    u.snow.uWay.value.set(0.25 + 6 * wind * wind, -1.0 - 1.1 * wind, 0.1 + 1.5 * wind * wind);
    for (const one of [u.rain, u.snow]) one.uMoved.value.addScaledVector(one.uWay.value, seconds);
    const amount = (mesh: typeof this.rain, count: number) => { mesh.geometry.instanceCount = Math.round(count * share); mesh.visible = mesh.geometry.instanceCount > 0; };
    amount(this.rain, rain > 0.01 ? DROPS * rain : 0);
    amount(this.snow, snow > 0.01 ? FLAKES * snow ** 0.8 : 0);
    amount(this.splashes, outside && rain > 0.05 ? SPLASHES * Math.min(1, rain * 1.3) * (1 - Math.min(1, cover * 3)) : 0);
    u.uDeep.value = Math.min(1, Math.max(0, (cover - 0.2) / 0.25));
    this.prints.visible = u.uDeep.value > 0 && this.prints.count > 0;
    if (snow > 0.01 && seconds > 0 && this.prints.count) {
      // New snow fills them in.
      for (let i = 0; i < this.prints.count; i++) this.fresh.setX(i, Math.max(0, this.fresh.getX(i) - snow * seconds / 240));
      this.fresh.needsUpdate = true;
    }
  }

  /** A foot came down in the snow. World coordinates; `side` is -1 left or 1 right. */
  print(x: number, y: number, z: number, yaw: number, side: number): void {
    const i = this.printed++ % PRINTS, c = Math.cos(yaw), s = Math.sin(yaw);
    this.prints.setMatrixAt(i, new THREE.Matrix4().makeRotationY(yaw - side * 0.09).setPosition(x + c * side * 0.1, y + 0.012, z - s * side * 0.1));
    this.fresh.setX(i, 1);
    this.prints.instanceMatrix.needsUpdate = this.fresh.needsUpdate = true;
    this.prints.count = Math.min(PRINTS, this.printed);
  }

  /** Something to draw of each kind, so the graphics driver prepares it before it is needed. */
  warm(on: boolean): void {
    for (const mesh of [this.rain, this.snow, this.splashes]) { mesh.visible = on; mesh.geometry.instanceCount = on ? 1 : 0; }
    this.prints.visible = on;
  }

  dispose(): void {
    for (const mesh of [this.rain, this.snow, this.splashes, this.prints]) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
    this.prints.dispose();
  }
}

/** Lightning: a first stroke and one to three more, each dying away at once. */
export class Flashes {
  private strokes: { in: number; power: number }[] = [];
  private light = 0;

  strike(near: number, random: () => number = Math.random): void {
    const power = 0.35 + 0.65 * near;
    let at = 0;
    this.strokes.push({ in: 0, power });
    for (let i = 0; i < 1 + random() * 2.5; i++) this.strokes.push({ in: at += 0.05 + random() * 0.14, power: power * (0.3 + random() * 0.6) });
  }

  /** How bright it is now, 0 to 1. */
  update(seconds: number): number {
    this.light *= Math.exp(-seconds / 0.085);
    for (const stroke of this.strokes) if ((stroke.in -= seconds) <= 0) this.light = Math.min(1, this.light + stroke.power);
    this.strokes = this.strokes.filter((stroke) => stroke.in > 0);
    return this.light < 0.004 ? 0 : this.light;
  }
}
