import * as THREE from 'three';
import { LAYERS } from './layers';

/** Light that comes from one side: the sun by day, the moon by night. */
export interface Beam { /** From the ground to the light, one metre long. */ to: readonly [number, number, number]; /** 0 while it rises or sets, 1 above the roofs. */ strength: number; moon: boolean; }

/** How far north of the street's line the sun comes up and goes down. It makes the light run along the street in the morning and in the late afternoon, when shadows are longest. */
const BEYOND = 0.5;
const ease = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

/** Where the light stands at this hour. East is +X, north is -Z. Long days have a high sun. */
export function beamAt(hours: number, { rise, set }: { rise: number; set: number }): Beam {
  const day = hours >= rise && hours <= set, night = 24 - (set - rise);
  const way = day ? (hours - rise) / (set - rise) : ((hours - set + 24) % 24) / night;
  const highest = day ? Math.min(1.18, Math.max(0.42, 0.84 + 0.075 * (set - rise - 13))) : 0.9;
  const round = -BEYOND + (Math.PI + 2 * BEYOND) * way, up = highest * Math.sin(Math.PI * way), flat = Math.cos(up);
  return { to: [flat * Math.cos(round), Math.sin(up), flat * Math.sin(round)], strength: ease(Math.sin(up) / 0.13), moon: !day };
}

/** Looks of everything outside at the sun. One set for the whole game, because there is one sun. */
export const SUN = {
  /** 0 without a moving sun, as in the menu and the news. */
  uSunOn: { value: 0 },
  uSunTo: { value: new THREE.Vector3(-0.62, 0.42, 0.5).normalize() },
  uSunMap: { value: null as THREE.Texture | null },
  /** The shadows of a moment ago. They fade into the new ones, so that no edge ever crawls or jumps. */
  uSunPast: { value: null as THREE.Texture | null },
  uSunPastMatrix: { value: new THREE.Matrix4() },
  /** 0 while only the past counts, 1 when the new shadows have taken over. */
  uSunFade: { value: 1 },
  /** People move, so theirs are drawn every time, in a map of their own. */
  uSunLiving: { value: null as THREE.Texture | null },
  uSunPeople: { value: 0 },
  /** 0 until there are shadows to look up. */
  uSunShade: { value: 0 },
  uSunMatrix: { value: new THREE.Matrix4() },
  /** Size of one pixel of the map, or 0 for hard edges. */
  uSunSoft: { value: 0 },
};

/** The glow around the sun, for the sky and for the air before it. Needs uSun, uSunTo and uSunOn. */
export const SUN_GLOW = /* glsl */ `
  vec3 sunGlow(vec3 way) {
    float near = max(dot(way, uSunTo), 0.0);
    return uSun * uSunOn * (0.30 * pow(near, 5.0) + 0.55 * pow(near, 42.0));
  }
`;

/** Share of the sun that reaches this point. Needs vWorld. */
export const SUN_SHADE = /* glsl */ `
  uniform highp sampler2DShadow uSunMap, uSunPast, uSunLiving;
  uniform mat4 uSunMatrix, uSunPastMatrix;
  uniform float uSunShade, uSunSoft, uSunFade, uSunPeople;
  /** Always the same places around the spot: a pattern that depends on the screen would swim over everything when the eyes move. */
  float sunSoftly(highp sampler2DShadow map, vec3 at) {
    float lit = texture(map, at);
    if (uSunSoft <= 0.0) return lit;
    vec2 a = vec2(uSunSoft, uSunSoft * 0.5), b = vec2(-a.y, a.x);
    return (lit * 2.0 + texture(map, vec3(at.xy + a, at.z)) + texture(map, vec3(at.xy - a, at.z)) + texture(map, vec3(at.xy + b, at.z)) + texture(map, vec3(at.xy - b, at.z))) / 6.0;
  }
  float sunKnown = -1.0;
  float sunHere() {
    if (uSunShade <= 0.0) return 1.0;
    if (sunKnown >= 0.0) return sunKnown;
    vec3 at = (uSunMatrix * vec4(vWorld + uSunTo * 0.02, 1.0)).xyz;
    vec2 edge = min(at.xy, 1.0 - at.xy);
    float inside = smoothstep(0.0, 0.03, min(edge.x, edge.y));
    if (inside <= 0.0 || at.z > 1.0) return sunKnown = 1.0;
    float lit = sunSoftly(uSunMap, at);
    if (uSunFade < 1.0) {
      vec3 was = (uSunPastMatrix * vec4(vWorld + uSunTo * 0.02, 1.0)).xyz;
      vec2 rim = min(was.xy, 1.0 - was.xy);
      lit = mix(min(rim.x, rim.y) <= 0.0 ? 1.0 : sunSoftly(uSunPast, was), lit, uSunFade);
    }
    if (uSunPeople > 0.0 && lit > 0.0) lit *= sunSoftly(uSunLiving, at);
    return sunKnown = mix(1.0, lit, inside * uSunShade);
  }
`;

/** What throws shadows outside, and people, who are only drawn there when the computer is quick. */
export const CASTS = LAYERS.casts, CASTS_LIVING = LAYERS.castsLiving;
/** Pushed back a little where a surface lies flat to the light, so that nothing throws a shadow on itself. */
export const OUTLINE = { side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2.6, polygonOffsetUnits: 4 } as const;
/** The street with the houses around it. World coordinates. */
const AREA = { at: new THREE.Vector3(1, 6, -14), half: 38, tall: 32 } as const;
/** Where its middle can be, in X and Z. It follows whoever walks on in large steps, one drawing fading into the next. */
export type Middle = readonly [x: number, z: number];
const MIDDLES: readonly Middle[] = [[1, -14], [-28, -14], [-58, -14], [1, -49], [1, -80], [-26, -62], [-26, -84]], SLACK = 3;
/** Which middle belongs to this place, if `now` is the one in use. It only changes well past the half way. */
export function middleFor(x: number, z: number, now: Middle): Middle {
  let best = now;
  const far = ([a, c]: Middle) => Math.hypot(x - a, z - c);
  for (const middle of MIDDLES) if (far(middle) + SLACK * 2 < far(best)) best = middle;
  return best;
}

/** Real seconds from one drawing of the still shadows to the next. The sun turns by a fifth of a degree in that time. */
const EVERY = 2;

/**
 * The street as the sun sees it. Houses and cars are drawn now and then, always from a sun that stands still, and one drawing fades into the next.
 * Drawn in every picture from a sun that creeps on, their edges would crawl over the street.
 */
export class SunShadows {
  private still: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null = null;
  private living: THREE.WebGLRenderTarget | null = null;
  private readonly camera = new THREE.OrthographicCamera(-AREA.half, AREA.half, AREA.tall, -AREA.tall, 1, 330);
  private readonly plain = new THREE.MeshBasicMaterial(OUTLINE);
  private readonly seen = new THREE.Vector3();
  private since = Infinity;
  private middle = MIDDLES[0]!;

  /** `size` is the width of the map in pixels. */
  resize(size: number, soft: boolean): void {
    if (this.still?.[0].width !== size) {
      this.dispose();
      this.still = [map(size), map(size)];
      this.since = Infinity;
    }
    SUN.uSunSoft.value = soft ? 1.7 / size : 0;
  }

  /** Lets the sun move on. `people` are drawn in every picture, where the computer is quick. */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, beam: Beam, seconds: number, people: boolean, [x, z]: Middle = MIDDLES[0]!): void {
    const { still, seen } = this;
    if (!still) return;
    this.since += seconds;
    const to = new THREE.Vector3(...beam.to), jumped = seen.angleTo(to) > 0.03 || this.since === Infinity;
    SUN.uSunTo.value.copy(to);
    SUN.uSunOn.value = beam.strength;
    if (jumped || this.since >= EVERY) {
      this.middle = middleFor(x, z, this.middle);
      still.reverse();
      const [now, past] = still;
      SUN.uSunPastMatrix.value.copy(SUN.uSunMatrix.value);
      this.since = 0;
      seen.copy(to);
      this.look(to);
      this.paint(renderer, scene, now, CASTS);
      SUN.uSunMap.value = now.depthTexture;
      // After a night of sleep nothing fades: the light is simply another one.
      SUN.uSunPast.value = jumped ? now.depthTexture : past.depthTexture;
      if (jumped) SUN.uSunPastMatrix.value.copy(SUN.uSunMatrix.value);
      SUN.uSunShade.value = 1;
    }
    SUN.uSunFade.value = Math.min(1, this.since / EVERY);
    SUN.uSunPeople.value = people ? 1 : 0;
    if (!people) return;
    this.living ??= map(2048);
    this.paint(renderer, scene, this.living, CASTS_LIVING);
    SUN.uSunLiving.value = this.living.depthTexture;
  }

  private look(to: THREE.Vector3): void {
    const { camera } = this;
    const at = AREA.at.clone().setX(this.middle[0]).setZ(this.middle[1]);
    camera.position.copy(at).addScaledVector(to, 230);
    camera.up.set(0, 1, 0);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    SUN.uSunMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.49998, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
  }

  private paint(renderer: THREE.WebGLRenderer, scene: THREE.Scene, target: THREE.WebGLRenderTarget, layer: number): void {
    const { camera } = this, { autoClear, shadowMap } = renderer, { autoUpdate, needsUpdate } = shadowMap, { background, overrideMaterial } = scene, before = renderer.getRenderTarget();
    Object.assign(shadowMap, { autoUpdate: false, needsUpdate: false });
    renderer.setRenderTarget(target);
    scene.background = null;
    renderer.autoClear = true;
    scene.overrideMaterial = this.plain;
    camera.layers.set(layer);
    renderer.render(scene, camera);
    scene.overrideMaterial = overrideMaterial;
    renderer.setRenderTarget(before);
    renderer.autoClear = autoClear;
    scene.background = background;
    Object.assign(shadowMap, { autoUpdate, needsUpdate });
  }

  /** Back to the still light of the menu and the news. */
  static rest(): void {
    SUN.uSunOn.value = SUN.uSunShade.value = 0;
    SUN.uSunTo.value.set(-0.62, 0.42, 0.5).normalize();
  }

  dispose(): void {
    for (const target of [...(this.still ?? []), this.living]) { target?.depthTexture?.dispose(); target?.dispose(); }
    this.still = this.living = null;
    SUN.uSunMap.value = SUN.uSunPast.value = SUN.uSunLiving.value = null;
    SUN.uSunShade.value = SUN.uSunPeople.value = 0;
    SUN.uSunFade.value = 1;
  }
}

function map(size: number): THREE.WebGLRenderTarget {
  const depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  depthTexture.compareFunction = THREE.LessEqualCompare;
  depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
  return new THREE.WebGLRenderTarget(size, size, { depthTexture });
}
