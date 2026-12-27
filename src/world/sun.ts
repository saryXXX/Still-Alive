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
  uniform highp sampler2DShadow uSunMap;
  uniform mat4 uSunMatrix;
  uniform float uSunShade, uSunSoft;
  float sunKnown = -1.0;
  float sunHere() {
    if (uSunShade <= 0.0) return 1.0;
    if (sunKnown >= 0.0) return sunKnown;
    vec3 at = (uSunMatrix * vec4(vWorld + uSunTo * 0.02, 1.0)).xyz;
    vec2 edge = min(at.xy, 1.0 - at.xy);
    float inside = smoothstep(0.0, 0.03, min(edge.x, edge.y));
    if (inside <= 0.0 || at.z > 1.0) return sunKnown = 1.0;
    float lit = texture(uSunMap, at);
    if (uSunSoft > 0.0) {
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
      vec2 a = vec2(cos(turn), sin(turn)) * uSunSoft, b = vec2(-a.y, a.x);
      lit = (lit + texture(uSunMap, vec3(at.xy + a, at.z)) + texture(uSunMap, vec3(at.xy - a, at.z)) + texture(uSunMap, vec3(at.xy + b * 0.55, at.z)) + texture(uSunMap, vec3(at.xy - b * 0.55, at.z))) * 0.2;
    }
    return sunKnown = mix(1.0, lit, inside * uSunShade);
  }
`;

/** What throws shadows outside, and people, who are only drawn there when the computer is quick. */
export const CASTS = LAYERS.casts, CASTS_LIVING = LAYERS.castsLiving;
/** Pushed back a little where a surface lies flat to the light, so that nothing throws a shadow on itself. */
export const OUTLINE = { side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2.6, polygonOffsetUnits: 4 } as const;
/** The street with the houses around it. World coordinates. */
const AREA = { at: new THREE.Vector3(1, 6, -14), half: 38, tall: 32 } as const;

/** The street as the sun sees it. */
export class SunShadows {
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly camera = new THREE.OrthographicCamera(-AREA.half, AREA.half, AREA.tall, -AREA.tall, 1, 330);
  private readonly plain = new THREE.MeshBasicMaterial(OUTLINE);
  private readonly seen = new THREE.Vector3();
  private since = Infinity;

  /** `size` is the width of the map in pixels. */
  resize(size: number, soft: boolean): void {
    if (this.target?.width !== size) {
      this.dispose();
      const depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
      depthTexture.compareFunction = THREE.LessEqualCompare;
      depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
      this.target = new THREE.WebGLRenderTarget(size, size, { depthTexture });
      this.since = Infinity;
    }
    SUN.uSunSoft.value = soft ? 2.4 / size : 0;
  }

  /** Draws the shadows again when enough time passed or the light jumped. `every` 0 is each picture, with people. */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, beam: Beam, seconds: number, every: number): void {
    const { camera, target } = this;
    if (!target) return;
    this.since += seconds;
    const to = new THREE.Vector3(...beam.to);
    SUN.uSunTo.value.copy(to);
    SUN.uSunOn.value = beam.strength;
    if (this.since < every && this.seen.angleTo(to) < 0.02) return;
    this.since = 0;
    this.seen.copy(to);
    camera.position.copy(AREA.at).addScaledVector(to, 230);
    camera.up.set(0, 1, 0);
    camera.lookAt(AREA.at);
    camera.updateMatrixWorld();
    const { autoClear, shadowMap } = renderer, { autoUpdate, needsUpdate } = shadowMap, { background, overrideMaterial } = scene, before = renderer.getRenderTarget();
    Object.assign(shadowMap, { autoUpdate: false, needsUpdate: false });
    // Nothing may look at the map while it is drawn.
    SUN.uSunMap.value = null;
    renderer.setRenderTarget(target);
    scene.background = null;
    renderer.autoClear = true;
    scene.overrideMaterial = this.plain;
    camera.layers.set(CASTS);
    renderer.render(scene, camera);
    scene.overrideMaterial = overrideMaterial;
    if (every === 0) { renderer.autoClear = false; camera.layers.set(CASTS_LIVING); renderer.render(scene, camera); }
    renderer.setRenderTarget(before);
    renderer.autoClear = autoClear;
    scene.background = background;
    Object.assign(shadowMap, { autoUpdate, needsUpdate });
    SUN.uSunMap.value = target.depthTexture;
    SUN.uSunShade.value = 1;
    SUN.uSunMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.49998, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
  }

  /** Back to the still light of the menu and the news. */
  static rest(): void {
    SUN.uSunOn.value = SUN.uSunShade.value = 0;
    SUN.uSunTo.value.set(-0.62, 0.42, 0.5).normalize();
  }

  dispose(): void { this.target?.depthTexture?.dispose(); this.target?.dispose(); this.target = null; SUN.uSunMap.value = null; SUN.uSunShade.value = 0; }
}
