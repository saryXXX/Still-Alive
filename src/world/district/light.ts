import * as THREE from 'three';
import { AIR } from '../air';
import type { DayLight } from '../dayLight';
import type { Vec3 } from '../../physics/Physics';

const OPENINGS = 3, LAMPS = 4;
const vectors = (n: number) => ({ value: Array.from({ length: n }, () => new THREE.Vector3()) });

/** Light of one place outside the flat: what bounces around, daylight through openings, and lamps. No lights of the 3D engine are used there. */
export interface PlaceLight {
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

export function createPlaceLight(min: Vec3, max: Vec3, { outdoor = false, repeat = 0 } = {}): PlaceLight {
  const v = () => ({ value: new THREE.Vector3() });
  return {
    outdoor, uMin: { value: new THREE.Vector3(...min) }, uMax: { value: new THREE.Vector3(...max) }, uRepeat: { value: repeat }, uRoom: v(),
    uOpenAt: vectors(OPENINGS), uOpenHalf: vectors(OPENINGS), uOpenTo: { value: Array.from({ length: OPENINGS }, () => new THREE.Vector3(0, 0, 1)) }, uOpenLight: vectors(OPENINGS),
    uLampAt: vectors(LAMPS), uLampLight: vectors(LAMPS),
    uContact: { value: null }, uContactArea: { value: new THREE.Vector4(min[0], min[2], max[0] - min[0], max[2] - min[2]) },
    uHorizon: v(), uZenith: v(), uSun: v(), uAmbient: v(), uGain: { value: 1 }, uReady: { value: 1 },
  };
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

/** About how bright it is at a point in the world, for the hands of the player. */
export function lightAt(light: PlaceLight, p: THREE.Vector3): THREE.Vector3 {
  const sum = light.uRoom.value.clone();
  if (light.outdoor) sum.copy(light.uAmbient.value).multiplyScalar(1.45).addScaledVector(light.uSun.value, 0.3).multiplyScalar(0.9 * light.uGain.value);
  const wrap = (y: number) => { const r = light.uRepeat.value; return r ? y - r * Math.round(y / r) : y; };
  light.uOpenAt.value.forEach((at, i) => { sum.addScaledVector(light.uOpenLight.value[i]!, 0.45 / ((at.x - p.x) ** 2 + wrap(at.y - p.y) ** 2 + (at.z - p.z) ** 2 + 1.2)); });
  light.uLampAt.value.forEach((at, i) => { sum.addScaledVector(light.uLampLight.value[i]!, 0.5 / ((at.x - p.x) ** 2 + wrap(at.y - p.y) ** 2 + (at.z - p.z) ** 2 + 0.6)); });
  return sum;
}

const INSIDE = /* glsl */ `
  varying vec3 vApartment;
  uniform vec3 uMin, uMax, uRoom, uZenith;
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
  vec3 placeLight(vec3 n) {
    vec3 p = vApartment + n * 0.06;
    vec3 light = uRoom * (0.86 + 0.14 * n.y) + lamps(p, n);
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
    vec3 sky = mix(uHorizon * 0.92, uZenith, pow(smoothstep(0.0, 0.62, max(r.y, 0.0)), 0.62));
    // Houses stand all around, so low reflections show dark walls.
    vec3 walls = uAmbient * 0.5 + uSun * 0.06;
    vec3 sharp = mix(walls, sky, smoothstep(0.12, 0.5 + 0.4 * rough, r.y));
    // Rough metal shows everything around it at once.
    return mix(sharp, shine(r) + lamps(vApartment, r) * 0.32, rough);
  }
`;

/** Lets a standard material be lit by its place alone. */
export function placeLit<T extends THREE.MeshStandardMaterial>(material: T, light: PlaceLight): T {
  const { outdoor, ...uniforms } = light;
  // The far city is drawn without tone mapping, and the street has to match it.
  material.toneMapped = !outdoor;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vApartment;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 inPlace = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          inPlace = instanceMatrix * inPlace;
        #endif
        vApartment = (modelMatrix * inPlace).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${INSIDE}\n${outdoor ? OUTDOOR : INDOOR}`)
      .replace('#include <lights_fragment_begin>', `
        vec3 geometryPosition = -vViewPosition;
        vec3 geometryNormal = normal;
        vec3 geometryViewDir = normalize(vViewPosition);
        vec3 geometryClearcoatNormal = vec3(0.0);
        vec3 iblIrradiance = vec3(0.0), clearcoatRadiance = vec3(0.0);
        vec3 irradiance = placeLight(inverseTransformDirection(geometryNormal, viewMatrix));
        vec3 radiance = placeReflection(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), material.roughness);`)
      .replace('#include <lights_fragment_maps>', '');
    if (outdoor) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = throughAir(gl_FragColor.rgb);');
  };
  material.customProgramCacheKey = () => (outdoor ? 'street' : 'place');
  return material;
}
