import * as THREE from 'three';
import type { Conditions } from '../core/Weather';
import { drawWorld } from './solid';
import type { DayLight } from './dayLight';

/** The mood of a picture: a tint for each colour, contrast and richness of colour. */
export interface Grade { tint: readonly [number, number, number]; contrast: number; colour: number; }

/** The mood of this light and weather. Small steps, so nothing important changes. */
export function gradeFor({ ambient, sun }: DayLight, { cloud, storm, cover, name }: Pick<Conditions, 'cloud' | 'storm' | 'cover' | 'name'>, indoors: boolean): Grade {
  const night = 1 - Math.min(1, ambient[1] / 0.1), clear = 1 - cloud;
  // Low sun is much redder than blue.
  const low = Math.min(1, Math.max(0, (sun[0] / Math.max(0.001, sun[2]) - 1.45) / 1.4)) * clear * (1 - night) * (indoors ? 0.45 : 1);
  const cold = Math.max(night * 0.7, storm * 0.9, cover * 0.6, cloud * 0.35) * (indoors ? 0.5 : 1), heat = name === 'heat' ? 1 : 0;
  return {
    tint: [1 + 0.05 * low - 0.035 * cold + 0.025 * heat, 1 + 0.004 * low + 0.012 * heat, 1 - 0.06 * low + 0.035 * cold - 0.035 * heat],
    contrast: 1.03 + 0.04 * low + 0.03 * storm - 0.015 * cover,
    colour: 1.02 + 0.09 * low - 0.16 * cold,
  };
}

const QUAD = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */ `
  uniform sampler2D uDepth;
  uniform vec2 uLens, uReach; // half the view at one metre; near and far
  varying vec2 vUv;
  float metres(vec2 at) { float d = texture2D(uDepth, at).r; return uReach.x * uReach.y / (uReach.y - d * (uReach.y - uReach.x)); }
  vec3 spot(vec2 at) { float z = metres(at); return vec3((at * 2.0 - 1.0) * uLens * z, -z); }
`;
const CORNERS = /* glsl */ `
  ${DEPTH}
  uniform vec2 uPixel;
  void main() {
    vec3 p = spot(vUv);
    float away = -p.z;
    if (away > 70.0) { gl_FragColor = vec4(1.0, away, 0.0, 1.0); return; }
    // The side that jumps less belongs to the same surface.
    vec3 r = spot(vUv + vec2(uPixel.x, 0.0)) - p, l = p - spot(vUv - vec2(uPixel.x, 0.0)), t = spot(vUv + vec2(0.0, uPixel.y)) - p, b = p - spot(vUv - vec2(0.0, uPixel.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
    float reach = mix(0.36, 1.3, smoothstep(3.0, 25.0, away)), turn, hidden = 0.0;
    // Every block of 4 by 4 pixels looks in 16 directions. The last step takes their average, so no pattern is left.
    vec2 tile = mod(floor(gl_FragCoord.xy), 4.0);
    turn = 6.2831853 * fract((tile.x + 4.0 * tile.y) * 0.4375 + 0.03125);
    vec2 wide = min(reach / away / uLens * 0.5, vec2(0.12));
    for (int i = 0; i < 9; i++) {
      float k = (float(i) + 0.5) / 9.0, a = turn + float(i) * 2.3999632;
      vec3 v = spot(vUv + vec2(cos(a), sin(a)) * wide * sqrt(k)) - p;
      float d2 = dot(v, v);
      hidden += max(dot(v, n) - 0.012 - 0.0035 * away, 0.0) / (d2 + 0.015) * smoothstep(reach * reach * 2.2, 0.0, d2);
    }
    gl_FragColor = vec4(mix(clamp(1.0 - hidden * reach * 0.13, 0.3, 1.0), 1.0, smoothstep(40.0, 70.0, away)), away, 0.0, 1.0);
  }
`;
const LAST = /* glsl */ `
  ${DEPTH}
  uniform sampler2D uPicture, uCorners;
  uniform vec3 uTint;
  uniform float uContrast, uColour, uShade;
  float bright(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  /** The picture with stairs along edges smoothed out, by looking along the edge. Not needed where the graphics chip did it already. */
  vec3 picture() {
    vec3 here = texture2D(uPicture, vUv).rgb;
    #ifdef SMOOTH_EDGES
      vec2 px = 1.0 / vec2(textureSize(uPicture, 0));
      float nw = bright(texture2D(uPicture, vUv + vec2(-px.x, px.y)).rgb), ne = bright(texture2D(uPicture, vUv + px).rgb), sw = bright(texture2D(uPicture, vUv - px).rgb), se = bright(texture2D(uPicture, vUv + vec2(px.x, -px.y)).rgb), m = bright(here);
      float least = min(m, min(min(nw, ne), min(sw, se))), most = max(m, max(max(nw, ne), max(sw, se)));
      if (most - least < max(0.03, most * 0.09)) return here;
      // Across the slope of brightness, which is along the edge.
      vec2 way = vec2(nw + ne - sw - se, nw + sw - ne - se);
      float small = 1.0 / (min(abs(way.x), abs(way.y)) + max((nw + ne + sw + se) * 0.03125, 0.0078));
      way = clamp(way * small, -8.0, 8.0) * px;
      vec3 a = 0.5 * (texture2D(uPicture, vUv - way / 6.0).rgb + texture2D(uPicture, vUv + way / 6.0).rgb);
      vec3 b = a * 0.5 + 0.25 * (texture2D(uPicture, vUv - way * 0.5).rgb + texture2D(uPicture, vUv + way * 0.5).rgb);
      float l = bright(b);
      return l < least || l > most ? a : b;
    #else
      return here;
    #endif
  }
  void main() {
    vec3 c = picture();
    float here = metres(vUv), sum = 0.0, all = 0.0;
    ivec2 last = textureSize(uCorners, 0) - 1, first = ivec2(floor(vUv * vec2(last + 1) - 0.5));
    // Neighbours count only when they lie on the same surface.
    for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) {
      vec2 near = texelFetch(uCorners, clamp(first + ivec2(x, y), ivec2(0), last), 0).rg;
      float w = 1.0 / (0.02 + abs(near.y - here) / here);
      sum += near.x * w; all += w;
    }
    float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= mix(1.0, sum / all, uShade * (1.0 - smoothstep(0.62, 0.95, light)));
    c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uColour) * uTint;
    // Around a dark grey, so that nights stay as readable as they were.
    c = clamp((c - 0.3) * uContrast + 0.3, 0.0, 1.0);
    vec2 off = vUv - 0.5;
    c *= 1.0 - 0.22 * smoothstep(0.16, 0.62, dot(off, off));
    gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, 1.0);
  }
`;

/** Draws the world into a picture first, then darkens corners and sets the mood. */
export class Finish {
  private readonly picture: THREE.WebGLRenderTarget;
  private readonly corners: THREE.WebGLRenderTarget;
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly stage = new THREE.Scene();
  private readonly flat = new THREE.Camera();
  private readonly shared = { uDepth: { value: null as THREE.Texture | null }, uLens: { value: new THREE.Vector2() }, uReach: { value: new THREE.Vector2() } };
  private readonly dark: THREE.ShaderMaterial;
  private readonly last: THREE.ShaderMaterial;

  /** `samples` for each pixel along edges. 0 smooths them afterwards, which is quicker. */
  constructor(readonly samples: number) {
    const depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.picture = new THREE.WebGLRenderTarget(4, 4, { samples, depthTexture, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false });
    // Light and colours are worked out as for the screen itself: things outside and inside do it in different ways.
    (this.picture as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    this.picture.texture.internalFormat = 'RGBA8';
    this.corners = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RGFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader, uniforms: { ...this.shared, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false });
    this.dark = make(CORNERS, { uPixel: { value: new THREE.Vector2() } });
    this.last = make(LAST, {
      uPicture: { value: this.picture.texture }, uCorners: { value: this.corners.texture },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uContrast: { value: 1 }, uColour: { value: 1 }, uShade: { value: 1 },
    });
    if (!samples) this.last.defines = { SMOOTH_EDGES: 1 };
    this.shared.uDepth.value = depthTexture;
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
  }

  /** `fog` 0 to 1 hides dark corners as well. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eyes: THREE.PerspectiveCamera, grade: Grade, fog: number): void {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()), { picture, corners, dark, last, quad } = this;
    if (picture.width !== size.x || picture.height !== size.y) {
      picture.setSize(size.x, size.y);
      corners.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
    }
    const u = last.uniforms, tall = Math.tan((eyes.fov * Math.PI) / 360) / eyes.zoom;
    this.shared.uLens.value.set(tall * eyes.aspect, tall);
    this.shared.uReach.value.set(eyes.near, eyes.far);
    dark.uniforms.uPixel!.value.set(1 / size.x, 1 / size.y);
    u.uTint!.value.set(...grade.tint); u.uContrast!.value = grade.contrast; u.uColour!.value = grade.colour; u.uShade!.value = 1 - 0.85 * fog;
    renderer.setRenderTarget(picture);
    drawWorld(renderer, scene, eyes);
    const { autoUpdate, needsUpdate } = renderer.shadowMap;
    quad.material = dark;
    renderer.setRenderTarget(corners);
    renderer.render(this.stage, this.flat);
    quad.material = last;
    renderer.setRenderTarget(null);
    renderer.render(this.stage, this.flat);
    Object.assign(renderer.shadowMap, { autoUpdate, needsUpdate });
  }

  dispose(): void { this.picture.depthTexture?.dispose(); this.picture.dispose(); this.corners.dispose(); this.dark.dispose(); this.last.dispose(); this.quad.geometry.dispose(); }
}
