import * as THREE from 'three';
import { TORCH, TORCH_LIGHT } from '../torch';
import { BOUNCED, Bounce, type BounceUniforms, type LitPlace } from '../bounce';
import { CORNER, FRONT, NORTH, NORTH_HOUSES, PARK, WEST_HOUSE } from './layout';
import { AIR, airUniforms, type AirUniforms } from '../air';
import type { DayLight } from '../dayLight';
import type { Vec3 } from '../../physics/Physics';

const OPENINGS = 3, LAMPS = 4;
const vectors = (n: number) => ({ value: Array.from({ length: n }, () => new THREE.Vector3()) });

/** Light of one place outside the flat: what bounces around, daylight through openings, and lamps. No lights of the 3D engine are used there. */
export interface PlaceLight extends AirUniforms, Partial<BounceUniforms> {
  /** Adds up the bounced light. Not under the open sky. */
  bounce?: Bounce;
  /** Under the open sky. */
  outdoor: boolean;
  /** Corners in the world. */
  uMin: THREE.IUniform<THREE.Vector3>; uMax: THREE.IUniform<THREE.Vector3>;
  /** Everything repeats at this height, as in a stairwell. 0 for a single floor. */
  uRepeat: THREE.IUniform<number>;
  uRoom: THREE.IUniform<THREE.Vector3>;
  uOpenAt: THREE.IUniform<THREE.Vector3[]>; uOpenHalf: THREE.IUniform<THREE.Vector3[]>; uOpenTo: THREE.IUniform<THREE.Vector3[]>; uOpenLight: THREE.IUniform<THREE.Vector3[]>;
  uLampAt: THREE.IUniform<THREE.Vector3[]>; uLampLight: THREE.IUniform<THREE.Vector3[]>;
  uContact: THREE.IUniform<THREE.Texture | null>;
  /** The floor that the contact shadows cover: X, Z and their sizes. */
  uContactArea: THREE.IUniform<THREE.Vector4>;
  uHorizon: THREE.IUniform<THREE.Vector3>; uZenith: THREE.IUniform<THREE.Vector3>; uSun: THREE.IUniform<THREE.Vector3>; uAmbient: THREE.IUniform<THREE.Vector3>;
  uGain: THREE.IUniform<number>; uReady: THREE.IUniform<number>;
}

export function createPlaceLight(min: Vec3, max: Vec3, { outdoor = false, repeat = 0, place }: { outdoor?: boolean; repeat?: number; place?: LitPlace } = {}): PlaceLight {
  const bounce = place && new Bounce(place), v = () => ({ value: new THREE.Vector3() });
  return {
    outdoor, uMin: { value: new THREE.Vector3(...min) }, uMax: { value: new THREE.Vector3(...max) }, uRepeat: { value: repeat }, uRoom: v(),
    uOpenAt: vectors(OPENINGS), uOpenHalf: vectors(OPENINGS), uOpenTo: { value: Array.from({ length: OPENINGS }, () => new THREE.Vector3(0, 0, 1)) }, uOpenLight: vectors(OPENINGS),
    uLampAt: vectors(LAMPS), uLampLight: vectors(LAMPS),
    uContact: { value: null }, uContactArea: { value: new THREE.Vector4(min[0], min[2], max[0] - min[0], max[2] - min[2]) },
    uHorizon: v(), uZenith: v(), uSun: v(), uAmbient: v(), uGain: { value: 1 }, uReady: { value: 1 }, ...airUniforms(), ...(bounce && { bounce, ...bounce.uniforms }),
  };
}

/** The same sky as over the first street, and lamps of its own. */
export function beside(street: PlaceLight, min: Vec3, max: Vec3): PlaceLight {
  const own = createPlaceLight(min, max, { outdoor: true }), { uMin, uMax, uLampAt, uLampLight, uContact, uContactArea } = own;
  return { ...own, ...street, uMin, uMax, uLampAt, uLampLight, uContact, uContactArea };
}

/** What comes through a window at this time of day. */
export const skyLight = (day: DayLight): THREE.Vector3 => new THREE.Vector3(...day.horizon).multiplyScalar(0.72).addScaledVector(new THREE.Vector3(...day.zenith), 0.8);

/** An opening that lets light in: its middle, half its size (0 across the wall) and the way it shines. */
export function setOpening(light: PlaceLight, i: number, at: Vec3, half: Vec3, to: Vec3): void {
  light.uOpenAt.value[i]!.set(...at); light.uOpenHalf.value[i]!.set(...half); light.uOpenTo.value[i]!.set(...to);
}
/** Same strength as a window of the flat with this much sky behind it. */
export function shineIn(light: PlaceLight, i: number, sky: THREE.Vector3, share = 1): void {
  const h = light.uOpenHalf.value[i]!, area = 4 * Math.max(h.x, h.z) * h.y;
  light.uOpenLight.value[i]!.copy(sky).multiplyScalar(11 * area * share);
}

/** The strength of the sky in an opening, as the bounced light counts it. */
export const throughOpening = (sky: THREE.Vector3, share = 1): THREE.Vector3 => sky.clone().multiplyScalar(11 * share);

/** About how bright it is at a point in the world, for the hands of the player. */
export function lightAt(light: PlaceLight, p: THREE.Vector3): THREE.Vector3 {
  const sum = light.bounce?.at(p) ?? light.uRoom.value.clone();
  if (light.outdoor) sum.copy(light.uAmbient.value).multiplyScalar(1.45).addScaledVector(light.uSun.value, 0.3).multiplyScalar(0.9 * light.uGain.value);
  const wrap = (y: number) => { const r = light.uRepeat.value; return r ? y - r * Math.round(y / r) : y; };
  light.uOpenAt.value.forEach((at, i) => { sum.addScaledVector(light.uOpenLight.value[i]!, 0.45 / ((at.x - p.x) ** 2 + wrap(at.y - p.y) ** 2 + (at.z - p.z) ** 2 + 1.2)); });
  return addLamps(sum, light, p, wrap);
}
/** The lamps closest to the eyes, wherever they stand. For what falls or drifts through the air. */
export class NearLamps {
  readonly uLampAt = vectors(LAMPS); readonly uLampLight = vectors(LAMPS);
  constructor(readonly lights: readonly PlaceLight[]) { this.update(new THREE.Vector3()); }
  update(eyes: THREE.Vector3): void {
    const all = this.lights.flatMap((light) => light.uLampAt.value.map((at, i) => ({ at, shine: light.uLampLight.value[i]!, far: at.distanceToSquared(eyes) }))).sort((a, b) => a.far - b.far);
    for (let i = 0; i < LAMPS; i++) { this.uLampAt.value[i]!.copy(all[i]!.at); this.uLampLight.value[i]!.copy(all[i]!.shine); }
  }
}
export function addLamps(sum: THREE.Vector3, light: PlaceLight, p: THREE.Vector3, wrap = (y: number) => y): THREE.Vector3 {
  light.uLampAt.value.forEach((at, i) => { sum.addScaledVector(light.uLampLight.value[i]!, 0.5 / ((at.x - p.x) ** 2 + wrap(at.y - p.y) ** 2 + (at.z - p.z) ** 2 + 0.6)); });
  return sum;
}

const n = (value: number) => value.toFixed(3);
const INSIDE = /* glsl */ `
  varying vec3 vApartment;
  uniform vec3 uMin, uMax, uRoom;
  uniform float uRepeat;
  uniform vec3 uOpenAt[${OPENINGS}], uOpenHalf[${OPENINGS}], uOpenTo[${OPENINGS}], uOpenLight[${OPENINGS}];
  uniform vec3 uLampAt[${LAMPS}], uLampLight[${LAMPS}];
  uniform sampler2D uContact;
  uniform vec4 uContactArea;

  vec3 toward(vec3 at, vec3 p) {
    vec3 to = at - p;
    if (uRepeat > 0.0) to.y -= uRepeat * floor(to.y / uRepeat + 0.5);
    return to;
  }

  vec3 lamps(vec3 p, vec3 n) {
    vec3 light = vec3(0.0);
    for (int i = 0; i < ${LAMPS}; i++) {
      if (uLampLight[i].r <= 0.0) continue;
      vec3 to = toward(uLampAt[i], p);
      float d2 = dot(to, to);
      light += uLampLight[i] * max(0.1 + 0.9 * dot(n, to / sqrt(d2 + 0.001)), 0.0) / (d2 + 0.35);
    }
    return light;
  }

  float contactAt(vec3 p, vec3 n) {
    vec2 at = (p.xz - uContactArea.xy) / uContactArea.zw;
    if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) return 1.0;
    float contact = texture2D(uContact, vec2(at.x, 1.0 - at.y)).r;
    return mix(contact, 1.0, smoothstep(0.02, n.y > 0.5 ? 0.12 : 0.7, p.y - uMin.y));
  }
`;

const INDOOR = /* glsl */ `
  ${BOUNCED}
  vec3 placeLight(vec3 n) {
    vec3 p = vApartment + n * 0.06;
    vec3 light = uRoom * (1.0 - uBounceOn) * (0.86 + 0.14 * n.y) + lamps(p, n);
    for (int i = 0; i < ${OPENINGS}; i++) {
      if (uOpenLight[i].g <= 0.0) continue;
      vec3 to = toward(uOpenAt[i], p);
      to = sign(to) * max(abs(to) - uOpenHalf[i] * 0.7, 0.0);
      float d2 = dot(to, to) + 0.05;
      vec3 dir = to / sqrt(d2);
      light += uOpenLight[i] * max(0.12 + 0.88 * dot(n, dir), 0.0) * (0.15 + 0.85 * max(-dot(dir, uOpenTo[i]), 0.0)) / (d2 + 1.1);
    }
    // Corners see less of the room.
    vec4 d = max(vec4(p.x - uMin.x, uMax.x - p.x, p.z - uMin.z, uMax.z - p.z), 0.0);
    vec4 k = 1.0 - 0.58 * (0.5 - 0.5 * vec4(n.x, -n.x, n.z, -n.z)) * exp(-d * 3.6);
    light *= k.x * k.y * k.z * k.w;
    if (uRepeat <= 0.0) light *= contactAt(p, n) * mix(0.75, 1.0, smoothstep(0.0, 0.35, uMax.y - p.y + (n.y < -0.5 ? 0.35 : 0.0)));
    if (uBounceOn > 0.5) light += bounced(vApartment, n) * (uRepeat > 0.0 ? 1.0 : mix(1.0, contactAt(p, n), 0.75));
    return light;
  }

  vec3 placeReflection(vec3 r, float rough) {
    vec3 seen = placeLight(r) * 0.24;
    for (int i = 0; i < ${OPENINGS}; i++) {
      float away = -dot(r, uOpenTo[i]);
      if (away < 0.02 || uOpenLight[i].g <= 0.0) continue;
      vec3 to = toward(uOpenAt[i], vApartment);
      float t = -dot(to, uOpenTo[i]) / away;
      if (t < 0.0) continue;
      vec3 off = abs(r * t - to) - uOpenHalf[i];
      float blur = 0.02 + t * rough * rough * 1.5, out_ = max(max(off.x, off.y), off.z);
      float area = 4.0 * max(uOpenHalf[i].x, uOpenHalf[i].z) * uOpenHalf[i].y;
      seen += uOpenLight[i] / area * 0.17 * (1.0 - smoothstep(-blur, blur, out_)) * min(1.0, 0.8 / blur);
    }
    return seen;
  }
`;

const OUTDOOR = /* glsl */ `
  ${AIR.replace('varying vec3 vWorld;', '#define vWorld vApartment')}
  vec3 placeLight(vec3 n) {
    return PI * shine(n) * contactAt(vApartment + n * 0.06, n) + lamps(vApartment, n);
  }
  vec3 placeReflection(vec3 r, float rough) {
    // Clouds can be seen in water and on smooth cars.
    vec3 sky = skyAt(r, 1.0 + 7.0 * rough, 1.0 - smoothstep(0.3, 0.55, rough));
    // Houses stand all around, so low reflections show dark walls.
    vec3 walls = uAmbient * 0.5 + uSun * 0.06;
    vec3 sharp = mix(walls, sky, smoothstep(0.12, 0.5 + 0.4 * rough, r.y));
    // In the avenue the houses stand to the east and west, and in its side streets to the north and south again.
    bool north = vApartment.z < ${n(NORTH.seam)}, avenue = north && vApartment.x < ${n(NORTH_HOUSES.market.x[0])};
    if (rough < 0.4 && uWet > 0.01 && !(north && vApartment.x < ${n(NORTH.west)})) {
      // Water shows where the houses end and the open street begins.
      vec2 ends = !north ? vec2(${n(CORNER.front)}, ${n(FRONT)}) : avenue ? vec2(${n(NORTH.west)}, ${n(NORTH_HOUSES.market.x[0])}) : vApartment.z > -60.0 ? vec2(${n(NORTH.first.z[0])}, ${n(NORTH.first.z[1])}) : vec2(${n(NORTH.second.z[0])}, ${n(NORTH.second.z[1])});
      float at = avenue ? vApartment.x : vApartment.z, way = avenue ? r.x : r.z, t = (way > 0.0 ? ends.y - at : at - ends.x) / max(abs(way), 0.001);
      vec3 hit = vApartment + r * t;
      if (avenue) hit.x = hit.z;
      float open = north || r.z > 0.0 ? 0.0 : smoothstep(${n(WEST_HOUSE.x[1])} - 1.0, ${n(WEST_HOUSE.x[1])}, hit.x) * smoothstep(${n(CORNER.x[0])} + 1.0, ${n(CORNER.x[0])}, hit.x);
      float roof = mix(36.0, 14.0, open), far = 1.0 - exp(-pow(t * 0.0043 * uHaze, 1.35));
      vec2 pane = abs(fract(vec2(hit.x / 3.1, hit.y / 3.6)) - 0.5);
      vec3 wall = shine(avenue ? vec3(-sign(r.x), 0.0, 0.0) : vec3(0.0, 0.0, -sign(r.z))) * vec3(0.5, 0.42, 0.38) * (0.85 + 0.55 * max(1.0 - 3.0 * rough, 0.0) * step(pane.x, 0.2) * step(pane.y, 0.27) * step(0.35, hash(floor(vec2(hit.x / 3.1, hit.y / 3.6)))) * (1.0 - open));
      wall = mix(wall, sky, max(far, smoothstep(60.0, 130.0, t)));
      sharp = mix(sharp, mix(wall, sky, smoothstep(roof - 1.5, roof + 1.5, hit.y)), 1.0 - rough);
    }
    // Rough metal shows everything around it at once.
    vec3 seen = mix(sharp, shine(r) + lamps(vApartment, r) * 0.32, rough);
    // A smooth surface, such as wet asphalt, shows the lamps themselves.
    float gloss = 1.0 - rough;
    if (gloss > 0.5) for (int i = 0; i < ${LAMPS}; i++) {
      if (uLampLight[i].r <= 0.0) continue;
      vec3 to = uLampAt[i] - vApartment;
      float near = max(dot(r, normalize(to)), 0.0), k = gloss * gloss * gloss;
      seen += uLampLight[i] * (0.9 * pow(near, mix(24.0, 1600.0, k * k)) + 0.1 * pow(near, 40.0)) * k / (1.0 + 0.012 * dot(to, to));
    }
    return seen;
  }

  /** Rain and snow on everything that faces the sky. "up" is the sky as the eye sees it. */
  void weathered(inout vec3 colour, inout float rough, inout float metal, inout vec3 normal, vec3 flatNormal, vec3 up) {
    float facing = smoothstep(0.55, 0.92, dot(flatNormal, up));
    vec3 p = vApartment;
    if (uWet > 0.01) {
      float low = facing * (1.0 - smoothstep(0.17, 0.2, p.y)), damp = uWet * mix(0.4, 1.0, facing);
      float level = 0.68 * patches(p.xz * 0.42 + 3.0) + 0.32 * patches(p.xz * 1.9), edge = 1.02 - 0.5 * uWet;
      // Grass drinks it.
      if (p.z < ${n(PARK.z[1])} && (p.x < ${n(PARK.x[1])} || (p.x > ${n(NORTH.strip.x[0] + 0.15)} && p.x < ${n(NORTH.strip.x[1] - 0.15)} && p.y > 0.1))) low = 0.0;
      float puddle = low * smoothstep(edge, edge + 0.07, level);
      colour *= 1.0 - 0.48 * damp - 0.2 * puddle;
      rough = mix(mix(rough, min(rough, 0.36), damp * facing), 0.045, puddle);
      vec3 water = up;
      if (uRain > 0.02 && puddle > 0.0) {
        // Rings of drops that just fell.
        vec2 cell = floor(p.xz * 7.0), f = fract(p.xz * 7.0) - 0.5;
        float t = uClock * 1.7 + hash(cell) * 9.0, age = fract(t);
        vec2 off = f - (vec2(hash(cell + floor(t)), hash(cell - floor(t))) - 0.5) * 0.5;
        float d = length(off), ring = sin((d - age * 0.5) * 42.0) * smoothstep(0.12, 0.0, abs(d - age * 0.5)) * (1.0 - age);
        water = normalize(up + 0.16 * uRain * ring * (viewMatrix * vec4(off.x / max(d, 0.01), 0.0, off.y / max(d, 0.01), 0.0)).xyz);
      }
      normal = normalize(mix(normal, water, puddle));
    }
    // Litter and paint that lie on the ground disappear under it, sides and all.
    if (p.y < 0.05 || (p.y > 0.12 && p.y < 0.2)) facing = max(facing, uSnow);
    float snow = facing * snowAt(p);
    if (snow > 0.0) {
      float grain = patches(p.xz * 5.0) * 0.5 + patches(p.xz * 23.0) * 0.5;
      colour = mix(colour, vec3(0.64, 0.68, 0.74) * (0.88 + 0.2 * grain), snow);
      rough = mix(rough, 0.92, snow);
      metal *= 1.0 - snow;
      normal = normalize(mix(normal, up, 0.7 * snow));
    }
  }
`;

/** Lets a standard material be lit by its place alone. */
export function placeLit<T extends THREE.MeshStandardMaterial>(material: T, light: PlaceLight): T {
  const { outdoor, bounce: _, ...uniforms } = light;
  // The far city is drawn without tone mapping, and the street has to match it.
  material.toneMapped = !outdoor;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, TORCH);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vApartment;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 inPlace = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          inPlace = instanceMatrix * inPlace;
        #endif
        vApartment = (modelMatrix * inPlace).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${INSIDE}\n${outdoor ? OUTDOOR : INDOOR}\n${TORCH_LIGHT}`)
      .replace('#include <lights_fragment_begin>', `
        vec3 geometryPosition = -vViewPosition;
        vec3 geometryNormal = normal;
        vec3 geometryViewDir = normalize(vViewPosition);
        vec3 geometryClearcoatNormal = vec3(0.0);
        // Three works this out in the part that is replaced here. Without it nothing mirrors anything.
        material.dfg = textureLod(dfgLUT, vec2(material.roughness, saturate(dot(geometryNormal, geometryViewDir))), 0.0).rg;
        vec3 iblIrradiance = vec3(0.0), clearcoatRadiance = vec3(0.0);
        vec3 irradiance = placeLight(inverseTransformDirection(geometryNormal, viewMatrix)) + torch(vApartment, inverseTransformDirection(geometryNormal, viewMatrix));
        vec3 radiance = placeReflection(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), material.roughness);`)
      .replace('#include <lights_fragment_maps>', '');
    // Fog between the player in the street and a lit shop.
    if (!outdoor) shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHorizon; uniform float uHaze, uFog, uGain;')
      .replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\nif (uFog > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizon * 0.92 * uGain, (1.0 - exp(-pow(length(vApartment - cameraPosition) * 0.0043 * uHaze, 1.35))) * 0.96);');
    if (outdoor) shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_fragment>', 'weathered(diffuseColor.rgb, roughnessFactor, metalnessFactor, normal, nonPerturbedNormal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);\n#include <lights_physical_fragment>')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = throughAir(gl_FragColor.rgb);');
  };
  material.customProgramCacheKey = () => (outdoor ? 'street' : 'place');
  return material;
}
