import * as THREE from 'three';
import { seeded } from '../core/random';
import type { CityBackdrop } from './CityBackdrop';
import type { DayLight } from './dayLight';

/** The evening outside the menu: a little more colour than any hour of a real run. */
export const MENU_LIGHT: DayLight = { zenith: [0.036, 0.052, 0.1], horizon: [0.235, 0.135, 0.185], sun: [0.24, 0.13, 0.13], ambient: [0.024, 0.032, 0.056] };

const EYE = new THREE.Vector3(0, 0.05, 1.6);
const FOV = 40;
const HALF_HEIGHT = Math.tan((FOV * Math.PI) / 360) * EYE.z;
/** Top of the window sill, seen from the eye. */
const SILL = -0.35;
const POST = 0.075;
const FLAME = new THREE.Vector3(0, 0.165, 0);
const LANTERN_Z = 0.17;
const LANTERN_SCALE = 1.34;

const NOISE = /* glsl */ `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`;

/** Wet glass: the city behind it is blurred, and every drop bends its own small picture of it. */
const GLASS = /* glsl */ `
  uniform sampler2D uView;
  uniform vec2 uScreen;
  uniform vec3 uLamp;
  uniform float uTime, uGlow, uFlash;
  varying vec3 vWorld;
  ${NOISE}

  /** Drops that hold on, slip, and leave a wet line. xy: slope, z: drop, w: line. */
  vec4 running(vec2 p, float n, float seed) {
    const float TALL = 0.2;
    float column = floor(p.x * n);
    float h = hash(vec2(column, seed));
    float y = p.y * n * TALL + uTime * (0.035 + 0.05 * h) + h * 19.0;
    float row = floor(y);
    float a = hash(vec2(column + seed, row)), b = hash(vec2(row, column + 7.0 + seed));
    if (b < 0.25) return vec4(0.0);
    vec2 f = vec2(fract(p.x * n) - 0.5, fract(y) - 0.5);
    float slip = fract(uTime * 0.05 + a);
    float at = 0.22 - 0.5 * smoothstep(0.55, 1.0, slip) + 0.03 * sin(uTime * 0.7 + a * 6.0);
    float x = (a - 0.5) * 0.55 + 0.05 * sin(p.y * 55.0 + a * 40.0);
    float size = 0.09 + 0.1 * b;
    vec2 d = vec2(f.x - x, (f.y - at) / TALL * 0.8);
    float drop = smoothstep(size, size * 0.35, length(d));
    float line = smoothstep(size * 0.6, size * 0.1, abs(f.x - x)) * smoothstep(at, at + 0.04, f.y) * smoothstep(0.5, at, f.y);
    // The line breaks up into small beads.
    vec2 bead = vec2(d.x, fract(p.y * n * 2.6) - 0.5);
    float beads = smoothstep(0.075, 0.02, length(bead * vec2(1.0, 0.45))) * line;
    return vec4(d / size * drop + bead * 6.0 * beads, max(drop, beads), line);
  }

  /** Small beads that sit still, grow and dry. */
  vec4 resting(vec2 p, float n) {
    vec2 cell = floor(p * n), f = fract(p * n) - 0.5;
    float a = hash(cell), b = hash(cell + 31.7);
    vec2 d = f - (vec2(a, b) - 0.5) * 0.6;
    float life = fract(uTime * 0.012 + a * 13.0);
    float size = (0.07 + 0.17 * b * b) * smoothstep(0.0, 0.15, life) * smoothstep(1.0, 0.9, life);
    float drop = step(0.42, hash(cell + 3.1)) * smoothstep(size, size * 0.4, length(d));
    return vec4(d / max(size, 0.01) * drop, drop, 0.0);
  }

  vec3 behind(vec2 uv, float blur) {
    vec3 sum = vec3(0.0);
    float turn = hash(gl_FragCoord.xy) * 6.283;
    for (int i = 0; i < 5; i++) {
      float a = turn + float(i) * 1.2566;
      sum += textureLod(uView, uv + vec2(cos(a), sin(a) * uScreen.x / uScreen.y) * blur * 0.0016, blur).rgb;
    }
    return sum / 5.0;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / uScreen, p = vWorld.xy;
    vec4 wet = running(p, 10.0, 1.0);
    vec4 more = running(p + 0.37, 19.0, 5.0);
    wet = more.z > wet.z ? vec4(more.xyz, max(wet.w, more.w)) : vec4(wet.xyz, max(wet.w, more.w));
    vec4 still = resting(p, 38.0), tiny = resting(p + 0.21, 84.0);
    if (wet.z < 0.05) wet.xyz = still.z > 0.05 ? still.xyz : tiny.xyz * 0.8;

    float mist = 0.55 + 0.45 * noise(p * 5.0) - 0.75 * wet.w;
    vec3 color = behind(uv, 1.1 + 1.5 * clamp(mist, 0.0, 1.0));
    // Breath on the cold glass catches a little light near the frame.
    color = mix(color, color * 0.9 + vec3(0.012, 0.011, 0.016), clamp(mist, 0.0, 1.0) * 0.6);
    color *= 1.0 + 0.22 * wet.w;
    if (wet.z > 0.01) {
      vec3 bent = behind(uv - wet.xy * vec2(0.035, 0.06), 1.2);
      float rim = smoothstep(0.35, 1.0, length(wet.xy));
      bent *= 1.12 - 0.6 * rim * smoothstep(-0.3, 0.9, wet.y);
      bent += vec3(0.16, 0.16, 0.21) * smoothstep(0.4, 0.0, length(wet.xy - vec2(-0.25, 0.4)));
      // The lamp in the room sparkles in every drop near it.
      vec2 to = uLamp.xy - p;
      float near = uGlow / (1.0 + dot(to, to) * 22.0);
      bent += vec3(1.0, 0.5, 0.17) * near * (0.12 + 1.3 * smoothstep(0.35, 0.95, dot(wet.xy, normalize(to))));
      color = mix(color, bent, wet.z);
    }
    // Lightning behind the clouds: the sky first, and every drop on the glass.
    color += uFlash * vec3(0.52, 0.6, 0.86) * (0.1 + 0.34 * smoothstep(0.25, 1.0, uv.y) + color * 1.6 + 0.25 * wet.z);
    // The lamp mirrored in the glass.
    vec2 mirrored = (p - uLamp.xy - vec2(-0.05, 0.02)) * vec2(1.0, 0.75);
    color += vec3(1.0, 0.46, 0.15) * uGlow * (0.1 * exp(-dot(mirrored, mirrored) * 26.0) + 0.05 * exp(-dot(mirrored, mirrored) * 4.0));
    gl_FragColor = vec4(color + (hash(gl_FragCoord.xy + 0.5) - 0.5) / 180.0, 1.0);
    #include <colorspace_fragment>
  }
`;
const WORLD_VERTEX = 'varying vec3 vWorld; varying vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
/** Always turned towards the eye. */
const CARD_VERTEX = 'varying vec2 vUv; void main() { vUv = uv; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * c; }';

const FLAME_FRAGMENT = /* glsl */ `
  uniform float uTime, uGlow;
  varying vec2 vUv;
  ${NOISE}
  void main() {
    vec2 p = vec2(vUv.x - 0.5, vUv.y);
    p.x += (noise(vec2(uTime * 1.7, p.y * 2.5 - uTime * 2.2)) - 0.5) * 0.2 * p.y;
    float tall = 0.8 + 0.12 * noise(vec2(uTime * 2.3, 4.0));
    float y = p.y / tall;
    float width = 0.21 * pow(clamp(y, 0.0, 1.0), 0.45) * pow(clamp(1.0 - y, 0.0, 1.0), 0.75) * 1.9;
    float body = smoothstep(width, width * 0.35, abs(p.x)) * step(0.0, 1.0 - y);
    float core = smoothstep(width * 0.75, 0.0, abs(p.x)) * smoothstep(1.0, 0.25, y);
    vec3 color = mix(vec3(1.0, 0.32, 0.05), vec3(1.0, 0.82, 0.45), core) * (0.9 + 0.9 * core);
    color = mix(color, vec3(0.2, 0.32, 0.9), smoothstep(0.16, 0.0, y) * 0.6);
    gl_FragColor = vec4(color * body * uGlow, body * uGlow);
    #include <colorspace_fragment>
  }
`;
const HALO_FRAGMENT = /* glsl */ `
  uniform float uGlow;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float edge = 1.0 - smoothstep(0.55, 1.0, d);
    gl_FragColor = vec4(vec3(1.0, 0.45, 0.13) * uGlow * edge * (0.12 * exp(-d * d * 30.0) + 0.085 * exp(-d * 4.0)), 0.0);
    #include <colorspace_fragment>
  }
`;

type Maps = Pick<THREE.MeshStandardMaterialParameters, 'map' | 'normalMap' | 'roughnessMap'>;

/** A box whose texture coordinates are metres, with the grain along its longest side. */
function beam(w: number, h: number, d: number): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(w, h, d, 1, 1, 1);
  const { position, normal, uv } = geometry.attributes as Record<string, THREE.BufferAttribute>;
  const size = [w, h, d], long = size.indexOf(Math.max(...size));
  for (let i = 0; i < position!.count; i++) {
    const at = [position!.getX(i), position!.getY(i), position!.getZ(i)], n = [normal!.getX(i), normal!.getY(i), normal!.getZ(i)];
    const sides = [0, 1, 2].filter((axis) => Math.abs(n[axis]!) < 0.5);
    const along = sides.includes(long) ? long : sides[0]!, across = sides.find((axis) => axis !== along)!;
    uv!.setXY(i, at[across]! + 0.31 * across, at[along]!);
  }
  return geometry;
}

const lathe = (profile: readonly (readonly [number, number])[], segments = 48) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);

/** A storm lantern, modelled from its real parts: tank, burner, globe, cage, chimney and handle. */
function lantern(metal: THREE.Material, brass: THREE.Material, glass: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => { const mesh = new THREE.Mesh(geometry, material); group.add(mesh); return mesh; };
  add(lathe([[0, 0], [0.088, 0], [0.094, 0.004], [0.094, 0.012], [0.09, 0.016], [0.092, 0.03], [0.09, 0.046], [0.08, 0.06], [0.062, 0.07], [0.044, 0.075], [0.04, 0.08], [0, 0.08]]), metal);
  add(lathe([[0.03, 0.078], [0.036, 0.082], [0.036, 0.092], [0.052, 0.097], [0.056, 0.103], [0.054, 0.108], [0.03, 0.111], [0.018, 0.124], [0.012, 0.125], [0, 0.124]]), brass);
  add(lathe([[0.049, 0.107], [0.056, 0.122], [0.064, 0.15], [0.066, 0.172], [0.062, 0.2], [0.053, 0.23], [0.047, 0.25]], 64), glass).renderOrder = 3;
  add(lathe([[0.05, 0.248], [0.058, 0.252], [0.058, 0.26], [0.044, 0.268], [0.042, 0.29], [0.054, 0.296], [0.056, 0.302], [0.04, 0.312], [0.037, 0.332], [0.046, 0.338], [0.046, 0.344], [0.03, 0.356], [0.012, 0.362], [0, 0.363]]), metal);
  const tube = (points: number[][], radius: number, material = metal) =>
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal'), 48, radius, 10), material);
  for (const side of [-1, 1]) {
    tube([[side * 0.07, 0.052, 0], [side * 0.098, 0.062, 0], [side * 0.108, 0.1, 0], [side * 0.108, 0.2, 0], [side * 0.1, 0.262, 0], [side * 0.078, 0.292, 0], [side * 0.046, 0.3, 0]], 0.0075);
    const ear = add(new THREE.CylinderGeometry(0.009, 0.009, 0.01, 16), brass);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(side * 0.112, 0.25, 0);
  }
  // Wire cage in front of the globe, and the handle leaning back a little.
  for (const y of [0.15, 0.212]) {
    const ring = add(new THREE.TorusGeometry(y < 0.2 ? 0.069 : 0.063, 0.0016, 8, 64), metal);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
  }
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    tube([[0.055, 0.107], [0.069, 0.15], [0.07, 0.18], [0.062, 0.212], [0.05, 0.25]].map(([r, y]) => [r! * c, y!, r! * s]), 0.0014);
  }
  tube(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [-Math.cos(a) * 0.114 * (1 + 0.05 * Math.sin(a)), 0.25 + Math.sin(a) * 0.2, -Math.sin(a) * 0.03]; }), 0.0026);
  const cap = add(new THREE.CylinderGeometry(0.014, 0.016, 0.014, 20), brass);
  cap.position.set(0.042, 0.075, 0.042);
  return group;
}

/** An old sheet of paper with raised corners. */
function paper(): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(0.3, 0.2, 24, 16);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / 0.15, y = position.getY(i) / 0.1;
    position.setZ(i, 0.004 + 0.02 * Math.max(0, x * y) ** 3 + 0.012 * Math.max(0, -x * y) ** 2 + 0.0015 * Math.sin(x * 9 + y * 4));
  }
  const canvas = Object.assign(document.createElement('canvas'), { width: 384, height: 256 }), c = canvas.getContext('2d')!, random = seeded(5);
  c.fillStyle = '#f2e2c0';
  c.fillRect(0, 0, 384, 256);
  for (let i = 0; i < 70; i++) {
    const x = random() * 384, y = random() * 256, r = 10 + random() * 60, stain = c.createRadialGradient(x, y, 0, x, y, r);
    stain.addColorStop(0, random() > 0.5 ? 'rgb(96 74 44 / 0.12)' : 'rgb(222 206 172 / 0.12)');
    stain.addColorStop(1, 'transparent');
    c.fillStyle = stain;
    c.fillRect(0, 0, 384, 256);
  }
  // Faded handwriting, too worn to read.
  c.strokeStyle = 'rgb(52 40 30 / 0.4)';
  c.lineWidth = 1.4;
  for (let row = 0; row < 9; row++) {
    c.beginPath();
    for (let x = 34; x < 340 - (row === 8 ? 150 : random() * 40); x += 3) c.lineTo(x, 42 + row * 21 + Math.sin(x * 0.9) * 2.6 * random());
    c.stroke();
  }
  geometry.computeVertexNormals();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide }));
  mesh.rotation.set(-Math.PI / 2, 0, 0.16);
  return mesh;
}

/** A soft dark spot where something stands on the sill. */
function contact(width: number, depth: number, strength: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, vertexShader: WORLD_VERTEX, uniforms: { uStrength: { value: strength } },
    fragmentShader: 'uniform float uStrength; varying vec2 vUv; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uStrength * smoothstep(1.0, 0.45, length(vUv - 0.5) * 2.0)); }',
  }));
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/** The view behind the menus: a lamp on the sill of a rainy window, with the city of the game outside. */
export class MenuRoom {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20);
  private readonly view = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
  private readonly uniforms = {
    uView: { value: this.view.texture }, uScreen: { value: new THREE.Vector2(1, 1) }, uLamp: { value: new THREE.Vector3() }, uTime: { value: 40 }, uGlow: { value: 0 }, uFlash: { value: 0 },
  };
  private readonly wood = new THREE.MeshStandardMaterial({ color: '#4a3524', roughness: 0.9 });
  private readonly plaster = new THREE.MeshStandardMaterial({ color: '#6d8ba8', roughness: 0.95 });
  private readonly light = new THREE.PointLight('#ff9a45', 0, 0, 2);
  private readonly lamp = new THREE.Group();
  private readonly posts = [0, 1].map(() => new THREE.Mesh(beam(POST, 2.4, 0.11), this.wood));
  private readonly trims = [0, 1].map(() => new THREE.Mesh(beam(0.022, 2.4, 0.03), this.wood));
  private readonly walls = [0, 1].map(() => new THREE.Mesh(beam(2, 2.4, 0.02), this.plaster));
  private readonly glass: THREE.Mesh;
  private readonly sheet = new THREE.Group();
  private readonly motes: THREE.Points;
  private readonly lean = new THREE.Vector2();
  /** Where the pointer is, -1 to 1. */
  private readonly pointer = new THREE.Vector2();
  private readonly globe: THREE.MeshStandardMaterial;
  private readonly sky = new THREE.DirectionalLight('#8a86b0', 0.28);
  /** Seconds since the last lightning, and how strong it was. */
  private flashed = { ago: 99, strength: 0 };
  private lit = false;
  /** 0 to 1 while the lamp is being lit. */
  private warmth = 0;
  private reflections: THREE.WebGLRenderTarget | null = null;

  constructor() {
    const { scene, uniforms, wood, lamp } = this;
    this.glass = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms, vertexShader: WORLD_VERTEX, fragmentShader: GLASS }));
    const sill = new THREE.Mesh(beam(5, 0.05, 0.42), wood);
    sill.position.set(0, SILL - 0.025, 0.16);
    const rail = new THREE.Mesh(beam(5, 0.05, 0.06), wood);
    rail.position.set(0, SILL + 0.02, 0);
    const below = new THREE.Mesh(new THREE.PlaneGeometry(5, 1), new THREE.MeshStandardMaterial({ color: '#141a20', roughness: 1 }));
    below.position.set(0, SILL - 0.55, 0.33);
    scene.add(this.glass, sill, rail, below, ...this.posts, ...this.trims, ...this.walls);

    const metal = new THREE.MeshStandardMaterial({ color: '#33291f', metalness: 0.8, roughness: 0.4 });
    const brass = new THREE.MeshStandardMaterial({ color: '#7d5526', metalness: 0.9, roughness: 0.34 });
    const globe = new THREE.MeshStandardMaterial({ color: '#ffd9a0', transparent: true, opacity: 0.1, roughness: 0.06, metalness: 0, side: THREE.DoubleSide, depthWrite: false, emissive: '#ff8a35', emissiveIntensity: 0 });
    this.globe = globe;
    const card = (size: number, fragmentShader: string, blending: THREE.Blending) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms, vertexShader: CARD_VERTEX, fragmentShader, transparent: true, premultipliedAlpha: true, blending, depthWrite: false, depthTest: size < 0.5 }));
      mesh.scale.setScalar(size);
      mesh.position.copy(FLAME);
      return mesh;
    };
    const flame = card(0.1, FLAME_FRAGMENT, THREE.CustomBlending);
    Object.assign(flame.material as THREE.ShaderMaterial, { blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    flame.renderOrder = 2;
    const halo = card(1.5, HALO_FRAGMENT, THREE.CustomBlending);
    Object.assign(halo.material as THREE.ShaderMaterial, { blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    halo.renderOrder = 4;
    this.light.position.copy(FLAME);
    const shade = contact(0.34, 0.26, 0.85);
    shade.position.y = 0.0015;
    lamp.add(lantern(metal, brass, globe), flame, halo, this.light, shade);
    lamp.rotation.y = 0.35;
    const under = contact(0.36, 0.25, 0.5);
    under.position.y = 0.001;
    this.sheet.add(paper(), under);
    scene.add(lamp, this.sheet);

    // Cold light from the window, and a trace of the lamp coming back from the room.
    const { sky } = this;
    sky.position.set(-0.4, 0.8, -1);
    scene.add(sky, new THREE.HemisphereLight('#5a7090', '#3a2a1c', 0.75));

    const random = seeded(12), count = 70, spots = new Float32Array(count * 3), seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) { spots.set([(random() - 0.5) * 1.5, random() * 0.9 - 0.12, (random() - 0.4) * 0.5], i * 3); seeds[i] = random(); }
    const dust = new THREE.BufferGeometry();
    dust.setAttribute('position', new THREE.BufferAttribute(spots, 3));
    dust.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    this.motes = new THREE.Points(dust, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime, uGlow; uniform vec2 uScreen; varying float vBright;
        void main() {
          vec3 p = position;
          p += 0.05 * vec3(sin(uTime * 0.21 + aSeed * 40.0), sin(uTime * 0.17 + aSeed * 71.0), cos(uTime * 0.13 + aSeed * 23.0));
          p.y = mod(p.y + 0.12 + uTime * (0.004 + 0.008 * aSeed), 0.95) - 0.12;
          vBright = uGlow * (0.4 + 0.6 * sin(uTime * (0.4 + aSeed) + aSeed * 50.0)) / (1.0 + dot(p, p) * 7.0);
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = uScreen.y * (0.0018 + 0.0032 * aSeed) / -view.z;
        }`,
      fragmentShader: 'varying float vBright; void main() { gl_FragColor = vec4(vec3(1.0, 0.68, 0.34) * max(vBright, 0.0) * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)), 1.0);\n#include <colorspace_fragment>\n}',
    }));
    this.motes.frustumCulled = false;
    this.motes.renderOrder = 5;
    scene.add(this.motes);
    addEventListener('pointermove', (event) => this.pointer.set((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1));
  }

  /** Lightning far away, 0 to 1. Soft, and never more than two pulses: quick flashes can harm people. */
  flash(strength: number): void { this.flashed = { ago: 0, strength }; }

  /** The wood arrives with the textures of the apartment. The lamp is lit once it is there. */
  furnish(wood: Maps, plaster: Maps): void {
    Object.assign(this.wood, wood);
    Object.assign(this.plaster, plaster);
    this.plaster.needsUpdate = true;
    this.wood.color.set('#66706a');
    this.wood.normalScale.set(1.1, -1.1);
    this.wood.needsUpdate = true;
    this.lit = true;
  }

  /** Something for the metal of the lamp to mirror: a dark room, the evening window and the flame. */
  private mirror(renderer: THREE.WebGLRenderer): void {
    const room = new THREE.Scene(), box = (color: [number, number, number], size: [number, number, number], at: [number, number, number]) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), side: THREE.DoubleSide }));
      mesh.position.set(...at);
      room.add(mesh);
    };
    box([0.012, 0.014, 0.02], [10, 10, 10], [0, 0, 0]);
    box([0.75, 0.5, 0.75], [4, 3, 0.1], [-1, 0.5, -3]);
    box([0.3, 0.12, 0.035], [2, 0.1, 2], [0.4, -1.6, 1]);
    box([0.32, 0.34, 0.5], [0.5, 3, 0.1], [2.6, 1, 3]);
    const generator = new THREE.PMREMGenerator(renderer);
    this.reflections = generator.fromScene(room, 0.03);
    this.scene.environment = this.reflections.texture;
    this.scene.environmentIntensity = 0.75;
    generator.dispose();
  }

  resize(width: number, height: number, ratio: number): void {
    const { camera, lamp } = this, aspect = width / height, wide = aspect > 1.15;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    this.uniforms.uScreen.value.set(Math.floor(width * ratio), Math.floor(height * ratio));
    // The glass blurs the city anyway, so half the size is enough.
    this.view.setSize(Math.ceil((width * ratio) / 2), Math.ceil((height * ratio) / 2));
    const half = HALF_HEIGHT * aspect, left = half * (wide ? -0.6 : -0.93), right = half * (wide ? 0.9 : 0.93);
    [left, right].forEach((x, i) => {
      const out = i ? 1 : -1;
      this.posts[i]!.position.set(x + (out * POST) / 2, 0.4, 0.02);
      this.trims[i]!.position.set(x + out * 0.011 - out * 0.018, 0.4, 0.0);
      this.walls[i]!.position.set(x + out * (POST + 1), 0.4, 0.05);
    });
    this.glass.scale.set(right - left + 0.05, 2.4, 1);
    this.glass.position.set((left + right) / 2, 0.4, -0.01);
    lamp.scale.setScalar(wide ? LANTERN_SCALE : LANTERN_SCALE * Math.max(0.6, aspect * 0.8));
    lamp.position.set(half * (wide ? 0.665 : 0.64), SILL, LANTERN_Z);
    this.sheet.position.set(half * (wide ? -0.2 : -0.35), SILL + 0.001, 0.21);
    lamp.updateMatrixWorld();
    this.uniforms.uLamp.value.copy(FLAME).applyMatrix4(lamp.matrixWorld);
    this.motes.position.copy(this.uniforms.uLamp.value);
  }

  /** `still` keeps the picture but stops everything that moves. */
  render(renderer: THREE.WebGLRenderer, city: CityBackdrop, seconds: number, still: boolean): void {
    if (!this.reflections) this.mirror(renderer);
    const { uTime, uGlow } = this.uniforms, { camera } = this;
    const step = Math.min(seconds, 0.1);
    if (!still) uTime.value += step;
    const { flashed } = this, ago = (flashed.ago += step);
    const pulse = (at: number, fall: number) => (ago < at ? 0 : Math.min(1, (ago - at) / 0.05) * Math.exp(-(ago - at) * fall));
    this.uniforms.uFlash.value = still ? 0 : flashed.strength * (0.75 * pulse(0, 7) + 0.6 * pulse(0.38, 3.6));
    this.sky.intensity = 0.28 + 1.9 * this.uniforms.uFlash.value;
    if (this.lit) this.warmth = still ? 1 : Math.min(1, this.warmth + step / 1.6);
    const t = uTime.value, unsteady = still ? 1 : 0.93 + 0.05 * Math.sin(t * 7.3 + 2 * Math.sin(t * 1.9)) + 0.04 * Math.sin(t * 13.1 + 3 * Math.sin(t * 0.7));
    uGlow.value = this.warmth * this.warmth * (3 - 2 * this.warmth) * unsteady;
    this.light.intensity = 0.5 * uGlow.value;
    this.globe.emissiveIntensity = 0.12 * uGlow.value;
    if (!still) this.lean.lerp(this.pointer, 1 - Math.exp(-step * 2.5));
    else this.lean.set(0, 0);
    camera.position.set(EYE.x + this.lean.x * 0.022, EYE.y - this.lean.y * 0.012, EYE.z);

    renderer.setRenderTarget(this.view);
    renderer.render(city.scene, city.camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, camera);
  }

  /** Gives the picture of the city back while a run is played. It returns by itself. */
  rest(): void { this.view.dispose(); }
}
