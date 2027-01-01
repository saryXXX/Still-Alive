import * as THREE from 'three';
import type { Conditions } from '../core/Weather';
import { seeded } from '../core/random';
import { FIRES } from '../balance/outbreak';
import { AIR } from './air';
import { CORNER, FRONT, GAP, HOME, NORTH_GAP, STREET, WEST_HOUSE } from './district/layout';
import type { NearLamps, PlaceLight } from './district/light';
import { COLOUR, OPEN_SKY } from './Precipitation';

/** Where smoke rises over the city: middle of its foot, height, width. World coordinates. One place for each line of `FIRES`. */
const PLUMES: readonly (readonly [x: number, y: number, z: number, tall: number, wide: number])[] = [
  [-82, 24, -128, 150, 70], [168, 6, -20, 130, 56], [58, 30, -165, 170, 84], [-172, 6, -15, 130, 58], [-30, 34, -235, 210, 100],
];
const MANHOLES: readonly (readonly [number, number])[] = [[-3.4, -9.2], [4.6, -19.6], [15.8, -11.4], [5.2, -56.2], [-7.6, -66.8], [5.6, -92.4], [22.4, -46.3]];
const LEAVES = 160, SPECKS = 170, PUFFS = 14, LAMP_REACH = 5.5;

/** 0 to 1: how much smoke the fire of this line of `FIRES` makes at this moment. */
export function fireAt(index: number, days: number): number {
  const fire = FIRES[index];
  if (!fire) return 0;
  const up = Math.min(1, Math.max(0, (days - fire.from) / 0.25)), down = Math.min(1, Math.max(0, (fire.to - days) / 0.6));
  return Math.min(up, down) * fire.size;
}
/** Warm damp air from the sewers can only be seen in the cold. */
export const steamAt = (temperature: number): number => Math.min(1, Math.max(0, (11 - temperature) / 9));
/** Share of the loose things on the ground that the wind picks up. */
export const liftedBy = (wind: number): number => Math.min(1, Math.max(0, (wind - 0.12) / 0.5));

const NOISE = /* glsl */ `
  float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash1(i), hash1(i + vec2(1, 0)), f.x), mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), f.x), f.y); }
  float cloudy(vec2 p) { float sum = 0.0, k = 0.5; for (int i = 0; i < 5; i++) { sum += k * soft(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; k *= 0.5; } return sum; }
`;
const SMOKE = /* glsl */ `
  uniform vec3 uFoot; uniform vec2 uSize; uniform float uWind;
  varying vec3 vWorld; varying vec2 vAt;
  void main() {
    vAt = vec2(position.x * 2.0, position.y + 0.5);
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - uFoot));
    vec3 p = uFoot + vec3(0.0, vAt.y * uSize.x, 0.0) + side * position.x * uSize.y;
    // Leans over more and more the higher it gets.
    p += vec3(1.0, -0.12, 0.2) * uSize.x * (0.14 + 0.75 * uWind) * pow(vAt.y, 1.7);
    vWorld = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const SMOKE_FRAGMENT = /* glsl */ `
  ${AIR} ${NOISE}
  uniform float uSeed, uTime, uPower, uNight;
  varying vec2 vAt;
  float thick(vec2 at) {
    float wide = 0.13 + 0.62 * pow(at.y, 0.75), bend = (soft(vec2(at.y * 3.0 - uTime * 0.035, uSeed)) - 0.5) * 0.35 * at.y;
    float x = (at.x - bend) / wide;
    float n = cloudy(vec2(x * 1.7 * (0.5 + wide), at.y * 6.5 - uTime * 0.055) + uSeed * 9.0);
    return smoothstep(0.0, 0.42, n * 1.5 - 0.12 - 0.75 * x * x - 0.34 * at.y);
  }
  void main() {
    float d = thick(vAt);
    if (d < 0.004) discard;
    // The side towards the light is brighter, because less smoke lies in front of it.
    float shade = clamp(0.62 + 0.9 * (d - thick(vAt + vec2(uSunTo.x > 0.0 ? 0.09 : -0.09, 0.03))), 0.3, 1.2);
    vec3 color = vec3(0.085, 0.08, 0.078) * (uAmbient * 2.6 + uHorizon * 0.55 + uSun * uSunOn * shade) * shade;
    // At night the fire lights its own smoke from below.
    color += vec3(1.0, 0.36, 0.09) * 0.55 * uNight * exp(-vAt.y * 9.0) * (0.8 + 0.2 * soft(vec2(uTime * 2.0, uSeed)));
    gl_FragColor = vec4(throughAir(color), d * uPower * (1.0 - smoothstep(0.72, 1.0, vAt.y)) * smoothstep(0.0, 0.03, vAt.y) * 0.9);
    #include <colorspace_fragment>
  }
`;
const STEAM = /* glsl */ `
  attribute vec4 aSeed; attribute vec2 aFrom;
  uniform float uTime, uWind;
  varying vec2 vAt; varying vec4 vLight; varying float vTurn;
  ${COLOUR}
  void main() {
    float age = fract(uTime * (0.16 + 0.05 * aSeed.y) + aSeed.x), size = 0.28 + 1.05 * age;
    vec3 p = vec3(aFrom.x, 0.02, aFrom.y) + vec3((aSeed.z - 0.5) * 0.3, age * (1.9 - 0.9 * uWind), (aSeed.w - 0.5) * 0.3) + vec3(1.0, 0.0, 0.25) * age * age * (0.35 + 3.2 * uWind);
    vAt = position.xy * 2.0; vTurn = aSeed.y * 6.3 + age;
    vLight = vec4(lightOn(p), 0.2 * smoothstep(0.0, 0.2, age) * (1.0 - age) * smoothstep(0.4, 1.6, length(p - cameraPosition)));
    vec4 v = viewMatrix * vec4(p, 1.0); v.xy += position.xy * size;
    gl_Position = projectionMatrix * v;
  }
`;
const STEAM_FRAGMENT = /* glsl */ `
  ${NOISE}
  uniform float uPower;
  varying vec2 vAt; varying vec4 vLight; varying float vTurn;
  void main() {
    float c = cos(vTurn), s = sin(vTurn), n = cloudy(mat2(c, s, -s, c) * vAt * 1.3 + vTurn);
    gl_FragColor = vec4(vLight.rgb, vLight.a * uPower * smoothstep(1.0, 0.1, length(vAt)) * smoothstep(0.1, 0.75, n) * 1.6);
    #include <colorspace_fragment>
  }
`;
/** Light that the air itself throws back around a lamp, worked out along the whole line of sight. */
const HALO = /* glsl */ `
  attribute float aLamp;
  uniform vec3 uLampAt[4], uLampLight[4];
  varying vec3 vWorld; varying vec2 vAt; varying vec3 vLamp; varying vec3 vShine;
  void main() {
    int i = int(aLamp + 0.5);
    vLamp = uLampAt[i]; vShine = uLampLight[i]; vAt = position.xy * 2.0;
    vec4 v = viewMatrix * vec4(vLamp, 1.0); v.xy += vAt * ${LAMP_REACH.toFixed(1)};
    vWorld = (inverse(viewMatrix) * v).xyz;
    gl_Position = vShine.r > 0.0 ? projectionMatrix * v : vec4(0.0, 0.0, 2.0, 1.0);
  }
`;
const HALO_FRAGMENT = /* glsl */ `
  uniform float uHaze;
  varying vec3 vWorld; varying vec2 vAt; varying vec3 vLamp; varying vec3 vShine;
  void main() {
    vec3 way = normalize(vWorld - cameraPosition), to = vLamp - cameraPosition;
    float along = dot(to, way), past = sqrt(max(dot(to, to) - along * along, 0.0) + 0.02);
    float edge = max(1.0 - length(vAt), 0.0), seen = (1.5707963 + atan(along / past)) / past * edge * edge;
    gl_FragColor = vec4(vShine * seen * 0.0007 * min(uHaze, 5.0), 1.0);
    #include <colorspace_fragment>
  }
`;
/** Leaves and paper that the wind chases over the ground. */
const BLOWN = /* glsl */ `
  attribute vec4 aSeed;
  uniform vec3 uEyes; uniform float uTime, uBlown, uWind;
  varying vec3 vColour; varying vec2 vAt; varying float vSeen, vLeaf;
  ${OPEN_SKY} ${COLOUR}
  void main() {
    vec2 box = vec2(34.0, 30.0), at = aSeed.xy * box + vec2(uBlown * (0.55 + 0.6 * aSeed.w), uBlown * (0.05 + 0.2 * aSeed.z) + 0.8 * sin(uTime * 0.7 + aSeed.x * 30.0));
    at = uEyes.xz + mod(at - uEyes.xz + box * 0.5, box) - box * 0.5;
    float jump = abs(sin(uBlown * (0.32 + 0.3 * aSeed.z) + aSeed.y * 20.0));
    vec3 p = vec3(at.x, 0.0, at.y);
    p.y = groundAt(p) + 0.025 + jump * jump * jump * (0.08 + 3.4 * uWind * aSeed.z * aSeed.z);
    float a = uBlown * (1.7 + 2.0 * aSeed.w) + aSeed.x * 50.0, b = uBlown * 1.1 * jump + aSeed.y * 50.0;
    vLeaf = step(0.28, aSeed.w);
    vec3 q = vec3(position.x, 0.0, position.y) * mix(vec2(0.2, 0.14), vec2(0.07, 0.055), vLeaf).xxy;
    q = vec3(q.x * cos(a) - q.z * sin(a), 0.0, q.x * sin(a) + q.z * cos(a));
    float tip = (0.25 + 0.75 * jump) * sin(b) * 1.4;
    q = vec3(q.x * cos(tip), q.x * sin(tip), q.z);
    vec2 away = abs(at - uEyes.xz);
    vSeen = covered(p) ? 0.0 : (1.0 - smoothstep(12.0, 15.0, max(away.x, away.y))) * smoothstep(0.5, 1.2, length(p - uEyes));
    vAt = position.xy * 2.0;
    vColour = lightOn(p) * mix(vec3(0.52, 0.5, 0.45), mix(vec3(0.26, 0.15, 0.05), vec3(0.3, 0.22, 0.07), aSeed.x), vLeaf) * (0.75 + 0.35 * abs(cos(tip)));
    gl_Position = vSeen > 0.0 ? projectionMatrix * viewMatrix * vec4(p + q, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
  }
`;
const BLOWN_FRAGMENT = /* glsl */ `
  varying vec3 vColour; varying vec2 vAt; varying float vSeen, vLeaf;
  void main() {
    // A leaf is pointed at both ends.
    if (vLeaf > 0.5 && abs(vAt.y) > (1.0 - vAt.x * vAt.x) * (0.85 + 0.15 * sin(vAt.x * 19.0))) discard;
    gl_FragColor = vec4(vColour * (vLeaf > 0.5 ? 1.0 - 0.3 * smoothstep(0.08, 0.0, abs(vAt.y)) : 1.0), vSeen);
    #include <colorspace_fragment>
  }
`;
/** Dust in the daylight before the windows of the flat. */
const DUST = /* glsl */ `
  attribute vec4 aSeed;
  uniform vec3 uEyes; uniform float uTime;
  varying vec2 vAt; varying float vSeen;
  void main() {
    vec3 box = vec3(4.4, 2.6, 4.4), p = aSeed.xyz * box + uTime * vec3(0.012, -0.008, 0.01) * (0.4 + aSeed.w);
    p += 0.07 * vec3(sin(uTime * 0.21 + aSeed.y * 40.0), sin(uTime * 0.17 + aSeed.z * 40.0), cos(uTime * 0.19 + aSeed.x * 40.0));
    p = uEyes + mod(p - uEyes + box * 0.5, box) - box * 0.5;
    vec3 away = p - uEyes; float far = length(away), size = max(0.0011 + 0.0012 * aSeed.w, far * 0.0009);
    float inside = step(${(HOME[2] + 0.12).toFixed(2)}, p.z) * step(${HOME[1].toFixed(2)}, p.y);
    vSeen = inside * exp(-(p.z - ${HOME[2].toFixed(1)}) * 0.5) * smoothstep(0.7, 1.2, far) * smoothstep(2.2, 1.4, max(abs(away.x), abs(away.z))) * (0.35 + 0.65 * sin(uTime * 0.8 + aSeed.x * 60.0) * sin(uTime * 0.8 + aSeed.x * 60.0));
    vAt = position.xy * 2.0;
    vec4 v = viewMatrix * vec4(p, 1.0); v.xy += vAt * size;
    gl_Position = projectionMatrix * v;
  }
`;
const DUST_FRAGMENT = /* glsl */ `
  uniform vec3 uDust; varying vec2 vAt; varying float vSeen;
  void main() { gl_FragColor = vec4(uDust * vSeen * smoothstep(1.0, 0.2, length(vAt)), 1.0); }
`;
/** Barrier tape with one loose end: it hangs in still air and streams out in a storm. */
const TAPE = /* glsl */ `
  attribute vec3 aFixed; attribute vec4 aSeed; attribute vec3 aOther;
  uniform float uTime, uWind;
  varying vec3 vWorld; varying float vLong;
  void main() {
    float s = position.y + 0.5, gust = clamp(uWind * (0.75 + 0.5 * sin(uTime * 0.9 + aSeed.x * 9.0)), 0.0, 1.0);
    vec3 p, blow = normalize(vec3(1.0, 0.06, 0.25)), across = vec3(0.0, 1.0, 0.0);
    if (aSeed.w > 0.0) {
      // Tied at one end.
      vec3 way = normalize(mix(vec3(0.0, -1.0, 0.0), blow, smoothstep(0.05, 0.75, gust)));
      across = normalize(cross(way, vec3(blow.z, 0.0, -blow.x)));
      p = aFixed + way * s * aSeed.w + vec3(-0.25, 0.1, 1.0) * s * (0.02 + 0.16 * gust) * sin(uTime * (3.0 + 9.0 * gust) - s * 6.0 + aSeed.y * 20.0) + across * s * 0.09 * gust * sin(uTime * 5.3 - s * 9.0 + aSeed.x * 11.0);
      vLong = s * aSeed.w;
    } else {
      // Tied at both ends.
      float loose = 4.0 * s * (1.0 - s);
      p = mix(aFixed, aOther, s) + vec3(0.0, -0.13 * loose, 0.0) + (blow * gust * 0.24 + vec3(0.0, 0.05, 0.12) * gust * sin(uTime * 11.0 - s * 14.0)) * loose;
      vLong = s * distance(aFixed, aOther);
    }
    p += across * position.x * 0.07;
    vWorld = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const TAPE_FRAGMENT = /* glsl */ `
  ${AIR}
  varying float vLong;
  void main() {
    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    vec3 color = mix(vec3(0.5, 0.36, 0.03), vec3(0.03), step(0.5, fract(vLong * 3.2)));
    gl_FragColor = vec4(throughAir(color * (shine(n) + 0.35 * uAmbient)), 1.0);
    #include <colorspace_fragment>
  }
`;
/** Cables between the houses. Never thinner than a line, so they do not flicker far away. */
const CABLE = /* glsl */ `
  attribute vec3 aFixed; attribute vec4 aSeed; attribute vec3 aOther;
  uniform float uTime, uWind;
  varying vec3 vWorld;
  vec3 at(float s) {
    float loose = 4.0 * s * (1.0 - s);
    return mix(aFixed, aOther, s) + loose * (vec3(0.0, -aSeed.z, 0.0) + vec3(1.0, 0.12, 0.0) * (0.35 * uWind + (0.03 + 0.3 * uWind) * sin(uTime * (0.9 + 0.5 * aSeed.x) + aSeed.y * 20.0)));
  }
  void main() {
    float s = position.y + 0.5;
    vec3 p = at(s), along = normalize(at(s + 0.01) - at(s - 0.01)), eye = cameraPosition - p;
    p += normalize(cross(along, eye)) * position.x * max(0.035, length(eye) * 0.0014);
    vWorld = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const CABLE_FRAGMENT = /* glsl */ `
  ${AIR}
  void main() { gl_FragColor = vec4(throughAir(vec3(0.03) * shine(vec3(0.0, 1.0, 0.0))), 1.0); 
    #include <colorspace_fragment>
  }
`;

type Uniforms = Record<string, THREE.IUniform>;
type Strip = { from: readonly [number, number, number]; to?: readonly [number, number, number]; long?: number; sag?: number };

/** Copies of one flat card, each with four numbers of its own. */
function cards(count: number, seed: number, plane = new THREE.PlaneGeometry(1, 1)): THREE.InstancedBufferGeometry {
  const random = seeded(seed), geometry = new THREE.InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, random), 4));
  geometry.instanceCount = count;
  return geometry;
}
function strips(list: readonly Strip[], seed: number): THREE.InstancedBufferGeometry {
  const geometry = cards(list.length, seed, new THREE.PlaneGeometry(1, 1, 1, 20)), own = geometry.getAttribute('aSeed') as THREE.InstancedBufferAttribute;
  geometry.setAttribute('aFixed', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(({ from }) => from)), 3));
  geometry.setAttribute('aOther', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(({ from, to }) => to ?? from)), 3));
  list.forEach(({ long = 0, sag = 0 }, i) => { own.setZ(i, sag); own.setW(i, long); });
  return geometry;
}

function tapes(): Strip[] {
  const random = seeded(31), list: Strip[] = [];
  for (let i = 0; i < 7; i++) list.push({ from: [STREET.west + 0.36, 1.0 + random() * 1.1, -3 - i * 3.3 - random() * 1.5], long: 0.5 + random() * 0.9 });
  for (let i = 0; i < 6; i++) list.push({ from: [STREET.east + 0.3, 1.0 + random() * 1.1, -3 - i * 3.6 - random() * 1.5], long: 0.5 + random() * 0.8 });
  for (let i = 0; i < 8; i++) list.push({ from: [WEST_HOUSE.x[1] + 1 + i * 3.2 + random(), 1.0 + random() * 1.1, STREET.north + 0.36], long: 0.5 + random() * 0.9 });
  // From the street lamp to the notice of the city, and one that tore off the other lamp.
  list.push({ from: [8.33, 1.15, -4.9], to: [6.58, 1.1, -4.82] }, { from: [-10.45, 1.2, -4.9], long: 1.7 });
  return list;
}
const CABLES: readonly Strip[] = [
  { from: [-15.8, 9.4, FRONT], to: [-17.5, 8.6, WEST_HOUSE.front], sag: 0.9 }, { from: [-15.3, 9.1, FRONT], to: [-17.1, 8.4, WEST_HOUSE.front], sag: 1.15 },
  { from: [14.6, 8.2, FRONT], to: [13.4, 9.6, CORNER.front], sag: 1.0 }, { from: [18.9, 11.3, FRONT], to: [19.6, 10.4, CORNER.front], sag: 0.8 },
];

/** Everything that floats, streams or drifts outside: smoke, steam, halos of lamps, leaves, tape, cables. And dust at home. Moved by the graphics card alone. */
export class Airborne {
  readonly root = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly wind = { value: 0 };
  private readonly blown = { value: 0 };
  private readonly night = { value: 0 };
  private readonly eyes = { value: new THREE.Vector3() };
  private readonly dust = { value: new THREE.Vector3() };
  private readonly plumes: { mesh: THREE.Mesh; power: { value: number } }[];
  private readonly steam: THREE.Mesh; private readonly steaming = { value: 0 };
  private readonly loose: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private readonly specks: THREE.Mesh;
  private readonly street: THREE.Mesh[] = [];

  /** `lamps` are those close to the eyes, and `more` the lights of other streets. */
  constructor(light: PlaceLight, close: Pick<NearLamps, 'uLampAt' | 'uLampLight'> = light, more: readonly PlaceLight[] = []) {
    const { outdoor: _, bounce: _none, ...outside } = light, all: Uniforms = { ...outside, uTime: this.time, uWind: this.wind, uBlown: this.blown, uEyes: this.eyes, uNight: this.night };
    const make = <G extends THREE.BufferGeometry>(geometry: G, vertexShader: string, fragmentShader: string, own: Uniforms = {}, options: THREE.ShaderMaterialParameters = {}): THREE.Mesh<G> => {
      const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...all, ...own }, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...options }));
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      this.root.add(mesh);
      return mesh;
    };
    this.plumes = PLUMES.map(([x, y, z, tall, wide], i) => {
      const power = { value: 0 };
      const mesh = make(new THREE.PlaneGeometry(1, 1, 1, 16), SMOKE, SMOKE_FRAGMENT, { uFoot: { value: new THREE.Vector3(x, y, z) }, uSize: { value: new THREE.Vector2(tall, wide) }, uSeed: { value: i * 1.7 + 0.3 }, uPower: power });
      mesh.renderOrder = 3;
      return { mesh, power };
    });
    const puffs = cards(PUFFS * MANHOLES.length, 41);
    puffs.setAttribute('aFrom', new THREE.InstancedBufferAttribute(new Float32Array(MANHOLES.flatMap((at) => Array.from({ length: PUFFS }, () => at).flat())), 2));
    this.steam = make(puffs, STEAM, STEAM_FRAGMENT, { uPower: this.steaming });
    const lamps = cards(light.uLampAt.value.length, 1);
    lamps.setAttribute('aLamp', new THREE.InstancedBufferAttribute(Float32Array.from(light.uLampAt.value, (_lamp, i) => i), 1));
    for (const { uLampAt, uLampLight } of [light, ...more]) this.street.push(make(lamps, HALO, HALO_FRAGMENT, { uLampAt, uLampLight }, { blending: THREE.AdditiveBlending }));
    this.loose = make(cards(LEAVES, 42), BLOWN, BLOWN_FRAGMENT, { uLampAt: close.uLampAt, uLampLight: close.uLampLight });
    const solid = { transparent: false, depthWrite: true };
    this.tapes = make(strips(tapes(), 43), TAPE, TAPE_FRAGMENT, {}, solid);
    this.street.push(this.tapes, make(strips(CABLES, 44), CABLE, CABLE_FRAGMENT, {}, solid));
    this.specks = make(cards(SPECKS, 45), DUST, DUST_FRAGMENT, { uDust: this.dust }, { blending: THREE.AdditiveBlending });
  }

  private readonly tapes: THREE.Mesh<THREE.InstancedBufferGeometry>;
  /** What was tied to the wire goes with it. */
  untie(north: boolean): void {
    const at = this.tapes.geometry.getAttribute('aFixed'), own = this.tapes.geometry.getAttribute('aSeed') as THREE.InstancedBufferAttribute;
    for (let i = 0; i < at.count; i++) if (((at.getX(i) < STREET.west + 1 && at.getZ(i) > GAP.z[0] - 0.1 && at.getZ(i) < GAP.z[1] + 0.1) || (north && at.getZ(i) < STREET.north + 1 && at.getX(i) > NORTH_GAP.x[0] - 0.1 && at.getX(i) < NORTH_GAP.x[1] + 0.1)) && own.getW(i)) { own.setW(i, 0); own.needsUpdate = true; }
  }

  /** `day` counts days since the first midnight, `seconds` is 0 while paused, `calm` stops all movement here. `daylight` is what comes in through the windows of the flat. */
  update(sky: Conditions, eyes: THREE.Vector3, at: { days: number; night: number; streetSeen: boolean; home: boolean; daylight: THREE.Vector3 }, seconds: number, calm: boolean): void {
    const passed = calm ? 0 : seconds;
    this.time.value += passed;
    this.wind.value = sky.wind;
    this.blown.value += passed * (0.4 + 8 * sky.wind);
    this.night.value = at.night;
    this.eyes.value.copy(eyes);
    this.plumes.forEach(({ mesh, power }, i) => { power.value = fireAt(i, at.days) * (1 - 0.45 * Math.max(sky.rain, sky.snow)); mesh.visible = at.streetSeen && power.value > 0.01; });
    this.steaming.value = steamAt(sky.temperature);
    this.steam.visible = at.streetSeen && this.steaming.value > 0;
    for (const mesh of this.street) mesh.visible = at.streetSeen;
    // Wet leaves and snowed-in paper stay where they are.
    this.loose.geometry.instanceCount = Math.round(LEAVES * liftedBy(sky.wind) * (1 - 0.8 * sky.wet) * (1 - Math.min(1, sky.cover * 2)));
    this.loose.visible = at.streetSeen && !at.home && !calm && this.loose.geometry.instanceCount > 0;
    this.dust.value.copy(at.daylight);
    this.specks.visible = at.home && at.daylight.y > 0.02;
  }

  /** Shows one of each, so the graphics driver prepares it before it is needed. The next update hides it again. */
  warm(): void { this.root.children.forEach((mesh) => { mesh.visible = true; }); this.loose.geometry.instanceCount = 1; }

  dispose(): void { for (const mesh of this.root.children as THREE.Mesh[]) { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); } }
}
