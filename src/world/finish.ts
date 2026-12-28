import * as THREE from 'three';
import type { Conditions } from '../core/Weather';
import { drawWorld } from './solid';
import { SUN } from './sun';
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

/** What the air and the movement do to a picture. */
export interface Air { fog: number; beams: number; beamColour: readonly [number, number, number]; blur: number; }
/** How strongly the sun shows in the air: with mist most of all, a little in dry air while it stands low, not at all through closed clouds. */
export const beamsIn = ({ fog, cloud, rain }: Pick<Conditions, 'fog' | 'cloud' | 'rain'>, height: number, strength: number): number =>
  strength * (1 - 0.85 * Math.max(cloud, rain)) * (0.35 + 0.75 * Math.max(0, 1 - height / 0.6) + 1.3 * Math.min(1, fog * 3) * (1 - 0.8 * fog));
/** Share of the last movement that smears. An open shutter of a sixtieth of a second looks the same at any speed of the computer. */
export const blurFor = (seconds: number): number => (seconds > 0 && seconds < 0.1 ? Math.min(0.6, 0.45 / (60 * seconds)) : 0);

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
  uniform mat4 uEye, uSunMatrix;
  uniform vec3 uSunTo;
  uniform highp sampler2DShadow uSunMap;
  uniform float uBeams, uSunShade;
  /** Share of the way to this spot that the sun shines on, as light thrown back by the air. */
  float beams(vec3 p, float turn) {
    if (uBeams <= 0.0 || uSunShade <= 0.0) return 0.0;
    float far = min(length(p), 55.0); vec3 way = normalize(p), eye = uEye[3].xyz, to = mat3(uEye) * way;
    float lit = 0.0;
    for (int i = 0; i < 14; i++) {
      vec3 at = (uSunMatrix * vec4(eye + to * far * (float(i) + turn) / 14.0, 1.0)).xyz;
      vec2 edge = min(at.xy, 1.0 - at.xy);
      lit += min(edge.x, edge.y) <= 0.0 || at.z > 1.0 ? 1.0 : texture(uSunMap, at);
    }
    // Brightest when looking towards the sun.
    return uBeams * (lit / 14.0) * (1.0 - exp(-far * 0.03)) * (0.12 + 0.88 * pow(max(dot(to, uSunTo), 0.0), 5.0));
  }
  void main() {
    vec2 tile = mod(floor(gl_FragCoord.xy), 4.0);
    float jitter = fract((tile.x + 4.0 * tile.y) * 0.4375 + 0.03125);
    // Exactly the middle of a pixel of the full picture. Between two of them, rounding would choose now one, now the other, which shows as faint stripes.
    vec2 at = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * uPixel;
    vec3 p = spot(at);
    float away = -p.z;
    float beam = beams(p, jitter);
    if (away > 70.0) { gl_FragColor = vec4(1.0, away, beam, 1.0); return; }
    // The side that jumps less belongs to the same surface.
    vec3 r = spot(at + vec2(uPixel.x, 0.0)) - p, l = p - spot(at - vec2(uPixel.x, 0.0)), t = spot(at + vec2(0.0, uPixel.y)) - p, b = p - spot(at - vec2(0.0, uPixel.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
    float reach = mix(0.36, 1.3, smoothstep(3.0, 25.0, away)), turn, hidden = 0.0;
    // Every block of 4 by 4 pixels looks in 16 directions. The last step takes their average, so no pattern is left.
    turn = 6.2831853 * jitter;
    vec2 wide = min(reach / away / uLens * 0.5, vec2(0.12));
    for (int i = 0; i < 9; i++) {
      float k = (float(i) + 0.5) / 9.0, a = turn + float(i) * 2.3999632;
      vec3 v = spot(at + vec2(cos(a), sin(a)) * wide * sqrt(k)) - p;
      float d2 = dot(v, v);
      hidden += max(dot(v, n) - 0.012 - 0.0035 * away, 0.0) / (d2 + 0.015) * smoothstep(reach * reach * 2.2, 0.0, d2);
    }
    gl_FragColor = vec4(mix(clamp(1.0 - hidden * reach * 0.13, 0.3, 1.0), 1.0, smoothstep(40.0, 70.0, away)), away, beam, 1.0);
  }
`;
const LAST = /* glsl */ `
  ${DEPTH}
  uniform sampler2D uPicture, uCorners;
  uniform vec3 uTint;
  uniform float uContrast, uColour, uShade, uBlur;
  uniform vec3 uBeamColour;
  uniform mat4 uBefore;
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
    float here = metres(vUv), sum = 0.0, all = 0.0, beam = 0.0;
    // The player's own body moves with the eyes and stays sharp.
    if (uBlur > 0.0 && here > 1.7) {
      // Where this spot was in the picture before. Things close to the eyes stay sharp, because hands and doors do not move with the world.
      vec4 old = uBefore * vec4(spot(vUv), 1.0);
      vec2 path = (vUv - (old.xy / old.w * 0.5 + 0.5)) * uBlur;
      float fast = length(path);
      path *= min(1.0, 0.022 / max(fast, 1e-5));
      if (fast > 0.0012) {
        vec3 trail = c;
        for (int i = 1; i < 7; i++) trail += texture2D(uPicture, vUv - path * (float(i) / 6.0 - 0.5)).rgb;
        c = trail / 7.0;
      }
    }
    ivec2 last = textureSize(uCorners, 0) - 1, first = ivec2(floor(vUv * vec2(last + 1) - 0.5));
    // Neighbours count only when they lie on the same surface.
    for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) {
      vec3 near = texelFetch(uCorners, clamp(first + ivec2(x, y), ivec2(0), last), 0).rgb;
      float w = 1.0 / (0.02 + abs(near.y - here) / here);
      sum += near.x * w; beam += near.z * w; all += w;
    }
    float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= mix(1.0, sum / all, uShade * (1.0 - smoothstep(0.62, 0.95, light)));
    // Bright places take less, so nothing burns out.
    c += uBeamColour * (beam / all) * (1.0 - 0.75 * light);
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
  readonly picture: THREE.WebGLRenderTarget;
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
    this.corners = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader, uniforms: { ...this.shared, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false });
    this.dark = make(CORNERS, { uPixel: { value: new THREE.Vector2() }, uEye: { value: new THREE.Matrix4() }, uBeams: { value: 0 }, uSunMatrix: SUN.uSunMatrix, uSunMap: SUN.uSunMap, uSunShade: SUN.uSunShade, uSunTo: SUN.uSunTo });
    this.last = make(LAST, {
      uPicture: { value: this.picture.texture }, uCorners: { value: this.corners.texture },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uContrast: { value: 1 }, uColour: { value: 1 }, uShade: { value: 1 },
      uBeamColour: { value: new THREE.Vector3() }, uBlur: { value: 0 }, uBefore: { value: new THREE.Matrix4() },
    });
    if (!samples) this.last.defines = { SMOOTH_EDGES: 1 };
    this.shared.uDepth.value = depthTexture;
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
  }

  /** What the camera saw last, to know how the picture moved. */
  private readonly before = new THREE.Matrix4();
  private readonly seen = { at: new THREE.Vector3(), known: false };

  /** `fog` 0 to 1 hides dark corners as well. `beams` is how strongly the air shows the sun, and `blur` how much of the movement smears. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eyes: THREE.PerspectiveCamera, grade: Grade, { fog, beams, beamColour, blur }: Air): void {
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
    u.uBeamColour!.value.set(...beamColour);
    dark.uniforms.uBeams!.value = beams;
    eyes.updateMatrixWorld();
    dark.uniforms.uEye!.value.copy(eyes.matrixWorld);
    // A jump to another place is not a movement.
    const jumped = !this.seen.known || this.seen.at.distanceTo(eyes.position) > 0.6;
    u.uBlur!.value = jumped ? 0 : blur;
    u.uBefore!.value.multiplyMatrices(this.before, eyes.matrixWorld);
    this.before.multiplyMatrices(eyes.projectionMatrix, eyes.matrixWorldInverse);
    this.seen.at.copy(eyes.position); this.seen.known = true;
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
