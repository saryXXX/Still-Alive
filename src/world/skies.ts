import * as THREE from 'three';
import type { Conditions } from '../core/Weather';
import lights from './skies.json';

/** Photographed skies, in the order in which `tools/pack-skies.py` packs them. The sun is taken out: ours moves. */
export const PHOTOS = ['clear', 'partly', 'overcast', 'heavy', 'sunrise', 'sunset', 'dusk', 'night'] as const;
export type Photo = (typeof PHOTOS)[number];
export type Shares = Record<Photo, number>;
export const SKY_FILE = 'skies';
/** How many can be seen through each other at once. */
const MOST = 5;

/** Which photo belongs to a cloudless sky at an hour of an equinox day, where the sun rises at 6.5 and sets at 19.5. */
const HOURS: readonly [number, Photo | 'day'][] = [[0, 'night'], [5, 'night'], [5.9, 'dusk'], [6.9, 'sunrise'], [9, 'day'], [16.6, 'day'], [18.8, 'sunset'], [20, 'dusk'], [21, 'night'], [24, 'night']];
/** Where the sun of the photo has to be, as an angle around the player: east is 0, south a quarter turn. Low suns stand where ours rises and sets. */
const TURN: Shares = { clear: 1.6, partly: 1.6, overcast: 1.6, heavy: 1.6, sunrise: -0.4, sunset: Math.PI + 0.4, dusk: Math.PI + 0.5, night: 0.4 };
/** The same photo serves before sunrise, seen towards the east. */
const turnOf = (name: Photo, morning: boolean): number => (name === 'dusk' && morning ? -0.5 : TURN[name]);
/** Radians for each second of slow wind. Low suns stay where they are. */
const DRIFT: Shares = { clear: 0.0006, partly: 0.0011, overcast: 0.0011, heavy: 0.0016, sunrise: 0, sunset: 0, dusk: 0, night: 0.0002 };

const smooth = (from: number, to: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };

/** How much of each photo is in the sky. Together 1. */
export function sharesOf(hours: number, { cloud, storm, rain, snow }: Pick<Conditions, 'cloud' | 'storm' | 'rain' | 'snow'>): Shares {
  const out = Object.fromEntries(PHOTOS.map((name) => [name, 0])) as Shares;
  const h = ((hours % 24) + 24) % 24, next = HOURS.findIndex(([at]) => at > h), [from, a] = HOURS[next - 1]!, [to, b] = HOURS[next]!;
  const t = smooth(from, to, h), covered = smooth(0.5, 0.85, cloud), some = smooth(0.06, 0.3, cloud), heavy = smooth(0.1, 0.7, Math.max(storm, rain, snow));
  for (const [name, part] of [[a, 1 - t], [b, t]] as const) {
    const open = part * (1 - covered);
    if (name === 'day') { out.clear += open * (1 - some); out.partly += open * some; } else out[name] += open;
  }
  out.overcast = covered * (1 - heavy);
  out.heavy = covered * heavy;
  return out;
}

/** The photos in the sky, and how they light what stands below. One set for the whole game, like the sun. */
export const SKY = {
  uSkies: { value: null as THREE.Texture | null },
  /** 0 until the photos arrived, and in the menu and the news. */
  uSkyOn: { value: 0 },
  /** Layer, share, turn. */
  uSkyParts: { value: Array.from({ length: MOST }, () => new THREE.Vector3()) },
  /** Light on everything, more of it from above, and from the side of the sun. */
  uSkyAll: { value: new THREE.Vector3() }, uSkyUp: { value: new THREE.Vector3() }, uSkySide: { value: new THREE.Vector3() },
  /** Points to the bright side of the sky, along the ground. */
  uSkyTo: { value: new THREE.Vector2(1, 0) },
};

/** Share of the colours that comes from the photos, in the sky and in its light. The rest follows the hour and the weather. */
const TINT = 0.6, LIGHT_TINT = 0.22;
/** Sets the sky for this moment. `on` fades it in, `drift` is how long the wind has moved it. Before noon it is morning. */
export function setSky(shares: Shares, on: number, drift: number, morning = false): void {
  SKY.uSkyOn.value = SKY.uSkies.value ? on : 0;
  const parts = PHOTOS.map((name, layer) => [layer, shares[name], turnOf(name, morning) + DRIFT[name] * drift] as const).filter(([, share]) => share > 0.002).sort((a, b) => b[1] - a[1]);
  SKY.uSkyParts.value.forEach((part, i) => { const [layer, share, turn] = parts[i] ?? [0, 0, 0]; part.set(layer, share, turn % (2 * Math.PI)); });
  const sums = [SKY.uSkyAll.value, SKY.uSkyUp.value, SKY.uSkySide.value], to = SKY.uSkyTo.value.set(0, 0);
  for (const sum of sums) sum.set(0, 0, 0);
  for (const name of PHOTOS) {
    lights[name].forEach((light, i) => { sums[i]!.x += light[0]! * shares[name]; sums[i]!.y += light[1]! * shares[name]; sums[i]!.z += light[2]! * shares[name]; });
    const side = lights[name][2]![1]! * shares[name];
    to.x += Math.cos(turnOf(name, morning)) * side; to.y += Math.sin(turnOf(name, morning)) * side;
  }
  if (to.length() > 0.001) to.normalize();
}

/** Needs uHorizon and uZenith. */
export const SKY_LOOK = /* glsl */ `
  uniform highp sampler2DArray uSkies;
  uniform float uSkyOn;
  uniform vec3 uSkyParts[${MOST}];
  /** The sky without its sun. The hour and the weather say how bright it is, the photos what is in it. "blur" is a mip level, and "clear" how much of the photos can be made out. */
  vec3 skyAt(vec3 way, float blur, float clear) {
    float up = clamp(way.y, 0.0, 1.0);
    vec3 plain = mix(uHorizon * 0.92, uZenith, pow(smoothstep(0.0, 0.62, up), 0.62));
    // Down at the horizon everything drowns in haze, so that far houses fade into it.
    float seen = uSkyOn * clear * smoothstep(0.015, 0.16, up);
    if (seen <= 0.0) return plain;
    float round_ = atan(way.z, way.x), high = asin(up) / 1.5707963;
    vec3 photo = vec3(0.0); float stars = 0.0;
    for (int i = 0; i < ${MOST}; i++) {
      vec3 part = uSkyParts[i];
      if (part.y <= 0.0) break;
      vec3 look = textureLod(uSkies, vec3((round_ - part.z) / 6.2831853 + 0.5, clamp(high, 0.002, 0.998), part.x), blur).rgb;
      look *= look * 3.0;
      if (part.x > ${PHOTOS.indexOf('night')}.0 - 0.5) { float star = max(look.g - 1.25, 0.0); stars += part.y * star * star * 1.6; look = mix(vec3(1.0), look, 0.6); }
      photo += part.y * look;
    }
    float light = dot(photo, vec3(0.2126, 0.7152, 0.0722)), level = dot(plain, vec3(0.2126, 0.7152, 0.0722));
    return mix(plain, mix(plain * light, level * photo, ${TINT}) , seen) + vec3(0.085, 0.09, 0.1) * min(stars, 2.0) * seen;
  }
`;

/** Light of the whole sky on something that looks along n. Needs uAmbient. */
export const SKY_LIGHT = /* glsl */ `
  uniform vec3 uSkyAll, uSkyUp, uSkySide;
  uniform vec2 uSkyTo;
  vec3 skyShine(vec3 n) {
    vec3 even = vec3(1.45 + 0.35 * n.y);
    if (uSkyOn <= 0.0) return uAmbient * even;
    vec3 from = 1.45 * mix(vec3(1.0), uSkyAll, ${LIGHT_TINT}) + uSkyUp * (0.8 * n.y) + uSkySide * (1.1 * dot(n.xz, uSkyTo));
    return uAmbient * mix(even, max(from, 0.5), uSkyOn);
  }
`;
