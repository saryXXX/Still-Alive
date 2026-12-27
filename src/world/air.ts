import type { Conditions } from '../core/Weather';
import { SKY, SKY_LIGHT, SKY_LOOK } from './skies';
import { SUN, SUN_GLOW, SUN_SHADE } from './sun';

/** What the weather changes in the picture of everything outside. */
export const airUniforms = () => ({ uHaze: { value: 1 }, uFog: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 }, uRain: { value: 0 }, uClock: { value: 0 }, ...SUN, ...SKY });
export type AirUniforms = ReturnType<typeof airUniforms>;

/** How thick the air is: 1 on a clear day. In dense fog the other side of the street is a shadow. */
export const hazeOf = ({ fog, rain, snow, storm }: Pick<Conditions, 'fog' | 'rain' | 'snow' | 'storm'>): number => 1 + 10.5 * fog ** 1.4 + 1.7 * rain + 5 * snow + 0.6 * storm;

export function weatherAir(u: AirUniforms, conditions: Conditions, seconds = 0): void {
  u.uHaze.value = hazeOf(conditions);
  u.uFog.value = Math.min(1, (u.uHaze.value - 1) / 8);
  u.uWet.value = conditions.wet * (1 - 0.8 * conditions.cover); u.uSnow.value = conditions.cover; u.uRain.value = conditions.rain;
  u.uClock.value += seconds;
}

/** Light and haze of the city, shared by the far buildings and the street. */
export const AIR = /* glsl */ `
  uniform vec3 uHorizon, uZenith, uSun, uAmbient;
  uniform float uGain, uReady, uHaze, uFog, uWet, uSnow, uRain, uClock;
  uniform vec3 uSunTo;
  uniform float uSunOn;
  varying vec3 vWorld;
  ${SUN_GLOW}
  ${SKY_LOOK}
  ${SKY_LIGHT}
  ${SUN_SHADE}

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float patches(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  /** Where snow lies: thin places first show the ground. */
  float snowAt(vec3 p) {
    if (uSnow <= 0.01) return 0.0;
    float thin = 0.62 * patches(p.xz * 0.7) + 0.38 * patches(p.xz * 3.1 + 9.0);
    return smoothstep(thin * 0.62, thin * 0.62 + 0.22, uSnow);
  }

  vec3 shine(vec3 n) {
    float side = max(dot(n, uSunTo), 0.0);
    // Streets are darker near the ground.
    float occlusion = mix(0.52, 1.0, smoothstep(0.0, 24.0, vWorld.y));
    vec3 around = skyShine(n);
    if (uSunShade <= 0.0) return (around + uSun * side) * occlusion;
    // What the lit walls and the ground throw back keeps the shade from going grey.
    around += uSun * uSunOn * (0.075 - 0.03 * n.y);
    return around * mix(occlusion, 1.0, 0.2) + uSun * (side * uSunOn * sunHere() * 1.15);
  }

  vec3 throughAir(vec3 color) {
    float thick = uHaze;
    if (uFog > 0.02) {
      // Fog lies low and comes in banks that drift. On average it hides as much as even fog.
      vec3 between = mix(cameraPosition, vWorld, 0.6);
      float bank = 0.65 * patches(between.xz * 0.05 - uClock * vec2(0.035, 0.012)) + 0.35 * patches(between.xz * 0.17 - uClock * vec2(0.07, 0.02) + 7.0);
      thick *= mix(1.0, (0.5 + 0.56 * exp(-max(between.y, 0.0) * 0.045)) * (0.55 + 0.9 * bank), min(uFog * 1.3, 1.0));
    }
    float haze = 1.0 - exp(-pow(length(vWorld - cameraPosition) * 0.0043 * thick, 1.35));
    float low = exp(-max(vWorld.y, 0.0) * 0.022);
    color = mix(color, uHorizon * 0.92 + sunGlow(normalize(vWorld - cameraPosition)) * (1.0 - 0.8 * uFog), clamp(max(haze * (0.62 + 0.5 * max(low, uFog)), 1.0 - uReady), 0.0, 1.0));
    color *= uGain;
    // One step of noise hides banding in the dark sky and haze.
    return color + (hash(gl_FragCoord.xy) - 0.5) / 160.0;
  }
`;
