import * as THREE from 'three';
import { Copies } from './simplify';
import { seeded } from '../core/random';
import { loadTexture, type Models } from './apartment/models';
import type { Conditions } from '../core/Weather';
import { AIR, airUniforms, weatherAir } from './air';
import type { DayLight, Rgb } from './dayLight';
import { CASTS, SUN_GLOW } from './sun';
import { PHOTOS, setSky, sharesOf, SKY, SKY_FILE, SKY_LOOK } from './skies';
import { FRONT, HOLES } from './district/layout';

/** Small repeatable random generator: the same seed always builds the same city. */
/** What the shader paints on a block. */
const PLAIN = 0, WINDOWS = 1, STREET = 2, LEDGE = 3;
interface Block { x: number; y: number; z: number; w: number; h: number; d: number; kind: number; seed: number; }
/** Every wall is made of pieces 3 metres wide and 3 metres high. */
const BAY = 3;

/** Street grid of buildings, denser and taller away from the viewer. */
function layoutCity(): Block[] {
  const random = seeded(1919);
  const blocks: Block[] = [];
  const spacing = 26;
  for (let row = 0; row < 17; row++) {
    for (let col = -13; col <= 13; col++) {
      if (col === 0) continue; // The avenue the camera looks along.
      const x = col * spacing + (random() - 0.5) * 3 - Math.sign(col) * 5;
      const z = -row * spacing - 34 + (random() - 0.5) * 3;
      const tall = random() ** 2.6 * 52 * Math.min(1, row / 6 + 0.12);
      const h = Math.round((13 + random() * 15 + tall) / BAY) * BAY;
      const w = (4 + Math.floor(random() * 3)) * BAY;
      const d = (4 + Math.floor(random() * 3)) * BAY;
      const seed = blocks.length % 251 + 1;
      blocks.push({ x, y: h / 2, z, w, h, d, kind: WINDOWS, seed });
      // Roof edge, and the pavement around the building.
      blocks.push({ x, y: h + 0.3, z, w: w + 0.7, h: 0.6, d: d + 0.7, kind: LEDGE, seed });
      if (row < 8) blocks.push({ x, y: 0.08, z, w: w + 5, h: 0.16, d: d + 5, kind: PLAIN, seed: 9 });
      // Roof details break up the flat tops: stair huts, tanks, masts.
      const huts = 1 + Math.floor(random() * 3);
      for (let i = 0; i < huts; i++) {
        const mast = random() > 0.72;
        const rh = mast ? 4 + random() * 6 : 1.4 + random() * 2.2;
        const rw = mast ? 0.18 : 2 + random() * 3.4;
        blocks.push({
          x: x + (random() - 0.5) * (w - 4), y: h + 0.5 + rh / 2, z: z + (random() - 0.5) * (d - 4),
          w: rw, h: rh, d: rw, kind: PLAIN, seed,
        });
      }
    }
  }
  return blocks;
}

/** The house of the player and its neighbours on the south side of the street. */
const HOME_ROW: Block[] = [
  [-0.5, 27, 36, 201], [-24.6, 21, 24, 57], [-49, 24, 30, 63], [-74, 24, 21, 47], [23.6, 21, 30, 52], [48, 24, 21, 185], [73, 24, 27, 191],
].flatMap(([x, w, h, seed]) => [
  { x: x!, y: h! / 2, z: FRONT + 7.5, w: w!, h: h!, d: 15, kind: WINDOWS, seed: seed! },
  { x: x!, y: h! + 0.3, z: FRONT + 7.5, w: w! + 0.5, h: 0.6, d: 15.5, kind: LEDGE, seed: seed! },
]);

/** Many blocks in one drawing. */
function stack(blocks: readonly Block[], material: THREE.Material): THREE.InstancedMesh {
  const geometry = new THREE.BoxGeometry(1, 1, 1), mesh = new THREE.InstancedMesh(geometry, material, blocks.length), matrix = new THREE.Matrix4();
  blocks.forEach((b, i) => mesh.setMatrixAt(i, matrix.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y, b.z)));
  geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(blocks.flatMap((b) => [b.w, b.h, b.d])), 3));
  geometry.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(blocks.flatMap((b) => [b.seed, b.kind])), 2));
  mesh.frustumCulled = false;
  return mesh;
}

const VERTEX = /* glsl */ `
  attribute vec3 aSize;
  attribute vec2 aInfo; // x: seed, y: kind
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vFace;
  varying float vTop;
  flat varying vec2 vInfo;
  void main() {
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 local = (position + 0.5) * aSize;
    vFace = vec2(abs(normal.x) > 0.5 ? local.z : local.x, local.y);
    vTop = aSize.y;
    vInfo = aInfo;
    vNormalW = normal;
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT = /* glsl */ `
  ${AIR}
  uniform float uPower, uDark;
  uniform sampler2DArray uColour, uRelief, uMask;
  varying vec3 vNormalW;
  varying vec2 vFace;
  varying float vTop;
  flat varying vec2 vInfo;

  float smoothNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }

  /** Plaster and brick paints seen in old districts. */
  vec3 paint(float seed) {
    float k = hash(vec2(seed, 7.0));
    vec3 c = k < 0.3 ? vec3(0.34, 0.17, 0.11) : k < 0.5 ? vec3(0.36, 0.28, 0.19) : k < 0.72 ? vec3(0.33, 0.32, 0.3) : k < 0.88 ? vec3(0.46, 0.4, 0.31) : vec3(0.2, 0.24, 0.25);
    return c * (0.62 + 0.5 * hash(vec2(seed, 3.0)));
  }

  /** Which wall piece stands here. */
  float piece(vec2 cell, float seed) {
    float style = floor(hash(vec2(seed, 13.0)) * 4.0);
    float column = mod(cell.x, 3.0);
    if (cell.y < 0.5) return column == 1.0 ? 7.0 : 2.0;
    bool top = cell.y > vTop / 3.0 - 1.5;
    if (style < 1.0) return top ? 3.0 : (column == 2.0 ? 5.0 : 0.0);
    if (style < 2.0) return top ? 4.0 : 1.0;
    if (style < 3.0) return top ? 3.0 : (column == 1.0 ? 2.0 : 0.0);
    return top ? 4.0 : (column == 0.0 ? 6.0 : 1.0);
  }

  /** Places that are built in detail are left out here. */
  uniform vec3 uHoleMin[4], uHoleMax[4];

  void main() {
    if (vWorld.y < 5.0) for (int i = 0; i < 4; i++) if (all(greaterThan(vWorld, uHoleMin[i])) && all(lessThan(vWorld, uHoleMax[i]))) discard;
    float seed = vInfo.x, kind = vInfo.y;
    bool wall = kind == 1.0 && abs(vNormalW.y) < 0.5;
    vec3 color = paint(seed);
    vec3 n = vNormalW;
    vec2 grime = abs(vNormalW.y) > 0.5 ? vWorld.xz : vFace;
    if (kind == 2.0) {
      color = vec3(0.075);
      float dash = step(abs(vWorld.x), 0.09) * step(fract(vWorld.z / 6.0), 0.5) + step(abs(abs(vWorld.x) - 5.6), 0.07);
      color += 0.22 * min(dash, 1.0) * smoothNoise(vWorld.xz * 1.7);
    } else if (kind == 3.0) color = mix(vec3(0.07), vec3(0.42, 0.38, 0.31), step(0.55, hash(vec2(seed, 5.0))));
    else if (!wall) color = vNormalW.y > 0.5 && kind == 1.0 ? vec3(0.11, 0.105, 0.1) : vec3(0.27, 0.26, 0.245);

    vec2 scaled = vFace / 3.0, cell = floor(scaled), p = fract(scaled);
    vec2 dx = dFdx(scaled), dy = dFdy(scaled);
    vec4 mask = vec4(0.0);
    float shade = 1.0;
    if (wall) {
      vec3 at = vec3(p.x, 1.0 - p.y, piece(cell, seed));
      vec2 gx = vec2(dx.x, -dx.y), gy = vec2(dy.x, -dy.y);
      mask = textureGrad(uMask, at, gx, gy);
      vec3 tex = pow(textureGrad(uColour, at, gx, gy).rgb, vec3(2.2));
      vec3 relief = textureGrad(uRelief, at, gx, gy).xyz * 2.0 - 1.0;
      vec3 trim = tex * mix(2.2, 9.0, step(0.55, hash(vec2(seed, 5.0))));
      color = mix(trim, color * clamp(dot(tex, vec3(0.3, 0.6, 0.1)) / 0.2, 0.3, 1.8), mask.g);
      vec3 along = abs(vNormalW.x) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
      n = normalize(along * relief.x + vec3(0.0, 1.0, 0.0) * relief.y + vNormalW * max(relief.z, 0.2));
      // Deep parts of the wall see less sky.
      shade = mix(0.4, 1.0, smoothstep(0.1, 0.6, mask.b));
      // A floor band every third storey ties the front together.
      float band = step(mod(cell.y, 3.0), 0.5) * step(p.y, 0.07) * step(0.5, cell.y);
      color = mix(color, color * 1.5, band * (1.0 - mask.r));
    }
    float snow = vNormalW.y > 0.5 ? snowAt(vWorld) : 0.0;
    color *= 1.0 - uWet * (kind == 2.0 ? 0.45 : 0.22);
    // Weathered walls: broad stains, and streaks running down.
    float stain = 0.55 * smoothNoise(grime * 0.23 + seed) + 0.45 * smoothNoise(grime * vec2(1.7, 0.16) + seed * 3.0);
    color *= mix(0.6 + 0.65 * stain, 1.0, snow);
    color = mix(color, vec3(0.62, 0.66, 0.72), snow);
    color *= shade * shine(n);
    // The wet avenue mirrors the end of the street.
    if (kind == 2.0) color += uHorizon * uWet * (1.0 - snow) * 0.75 * pow(1.0 - abs(normalize(cameraPosition - vWorld).y), 5.0);

    if (wall && mask.r > 0.01) {
      float small = max(length(dx), length(dy));
      float key = hash(cell + seed * 17.0 + vNormalW.xz * 5.0);
      // Far windows shrink below a pixel: fade to their average instead of shimmering.
      float lit = mix(step(key, uPower), uPower, smoothstep(0.5, 1.4, small)) * uDark;
      vec3 lamp = mix(vec3(1.0, 0.56, 0.24), vec3(0.86, 0.82, 0.7), step(0.8, hash(cell * 1.7 + seed)));
      lamp *= 0.35 + 0.65 * hash(cell * 2.3 + seed);
      // Curtains and blinds, so rooms are not flat squares.
      float style = hash(cell * 3.1 + seed * 5.0);
      float down = smoothstep(0.24, 0.76, p.y);
      float curtain = smoothstep(0.1, 0.16, abs(p.x - 0.5)) * step(style, 0.45);
      float blind = step(1.15 - style, down) * step(0.45, style);
      float cover = max(curtain, blind);
      vec3 sky = uHorizon * (0.1 + 0.3 * hash(cell * 4.3 + seed) * down);
      vec3 cloth = vec3(0.5, 0.46, 0.4) * (0.5 + 0.5 * hash(cell * 5.7)) * shine(vNormalW) * 0.6;
      vec3 glass = mix(sky * 0.8, cloth + sky * 0.45, cover);
      color = mix(color, glass + lamp * lit * (1.0 - 0.6 * cover) * (0.55 + 0.6 * down), mask.r);
    }
    gl_FragColor = vec4(throughAir(color), 1.0);
    #include <colorspace_fragment>
  }
`;

/** Fire escapes and air conditioners on the nearest buildings. */
const FIXTURE_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vUv;
  void main() {
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vNormalW = mat3(instanceMatrix) * normal;
    vUv = uv;
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const FIXTURE_FRAGMENT = /* glsl */ `
  ${AIR}
  uniform sampler2D uMap;
  varying vec3 vNormalW;
  varying vec2 vUv;
  void main() {
    vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
    gl_FragColor = vec4(throughAir(texture2D(uMap, vUv).rgb * shine(n)), 1.0);
    #include <colorspace_fragment>
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uHorizon, uZenith, uSun, uSunTo;
  uniform float uSunOn;
  ${SUN_GLOW}
  ${SKY_LOOK}
  uniform float uGain, uClouds, uTime, uFog, uDusk;
  varying vec3 vDirection;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float smoothNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    vec3 way = normalize(vDirection);
    float up = clamp(way.y, 0.0, 1.0);
    vec3 color = skyAt(way, 0.0, 1.0);
    // Painted clouds, until the photographed ones are here.
    if (uClouds > 0.0 && uSkyOn < 1.0) {
      vec2 p = way.xz / (up + 0.16) * 1.3 + vec2(uTime * 0.012, uTime * 0.004);
      float thick = 0.0, gain = 0.52;
      for (int i = 0; i < 5; i++) { thick += gain * smoothNoise(p); p = p * 2.07 + 3.1; gain *= 0.5; }
      float cover = smoothstep(0.36, 0.68, thick) * smoothstep(0.02, 0.2, up);
      // Dark undersides, and edges that still catch the evening.
      vec3 cloud = mix(uHorizon * mix(vec3(1.0), vec3(1.15, 0.85, 0.95), uDusk), uZenith * 0.75 + uHorizon * 0.12, smoothstep(0.42, 0.78, thick));
      color = mix(color, cloud, cover * 0.85 * uClouds * (1.0 - uSkyOn));
    }
    if (uSunOn > 0.0) {
      float near = dot(way, uSunTo);
      color += sunGlow(way);
      // The disc itself, with a soft rim.
      color += (uSun * 5.0 + 0.05) * uSunOn * smoothstep(0.99972, 0.99988, near) * (1.0 - uClouds);
    }
    color = mix(color, uHorizon * 0.92, uFog);
    color *= uGain;
    color += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Loads a strip of square pictures as layers, so neighbours never bleed into each other. */
async function loadLayers(file: string, count?: number): Promise<THREE.DataArrayTexture> {
  const image = (await loadTexture(file)).image as ImageBitmap;
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, image.width, image.height);
  const layers = new THREE.DataArrayTexture(new Uint8Array(data.buffer), image.width, count ? image.height / count : image.width, count ?? image.height / image.width);
  layers.wrapS = layers.wrapT = THREE.RepeatWrapping;
  layers.minFilter = THREE.LinearMipmapLinearFilter;
  layers.magFilter = THREE.LinearFilter;
  layers.generateMipmaps = true;
  layers.anisotropy = 8;
  layers.needsUpdate = true;
  return layers;
}

const colour = () => ({ value: new THREE.Vector3() });

/** The city seen from the player's window. Used behind the menus, and later through the apartment glass. */
export class CityBackdrop {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, 1, 0.5, 900);
  private readonly uniforms = {
    uHorizon: colour(), uZenith: colour(), uSun: colour(), uAmbient: colour(),
    uReady: { value: 0 }, uColour: { value: null as THREE.Texture | null }, uRelief: { value: null as THREE.Texture | null }, uMask: { value: null as THREE.Texture | null },
    uHoleMin: { value: HOLES.map(() => new THREE.Vector3()) }, uHoleMax: { value: HOLES.map(() => new THREE.Vector3()) },
    uPower: { value: 0.3 }, uDark: { value: 1 }, uGain: { value: 1 }, uClouds: { value: 0 }, uTime: { value: 0 }, uDusk: { value: 1 },
    ...airUniforms(),
  };
  private readonly sky: THREE.Mesh;
  private time = 0;
  private walls = false;
  private skies = false;
  /** Fades the photos in, 0 to 1. */
  private photos = 0;
  /** Done when the buildings can be seen. */
  readonly ready: Promise<void>;
  private fixtures = false;
  private readonly copies: Copies[] = [];

  private readonly blocks = layoutCity();
  private readonly city: THREE.InstancedMesh;
  private readonly home: THREE.InstancedMesh;

  /** Makes room for the streets a player can walk, and adds the buildings on their side. */
  open(on: boolean): void {
    this.home.visible = on;
    HOLES.forEach(([min, max], i) => { this.uniforms.uHoleMin.value[i]!.set(...(on ? min : [0, 0, 0] as const)); this.uniforms.uHoleMax.value[i]!.set(...(on ? max : [0, 0, 0] as const)); });
  }

  constructor() {
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms });
    const city = this.city = stack(this.blocks, material);
    // The player's own side of the street. Only there while somebody could walk outside.
    this.home = stack(HOME_ROW, material);
    this.home.visible = false;
    const matrix = new THREE.Matrix4();

    const groundGeometry = new THREE.BoxGeometry(1, 1, 1);
    groundGeometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array([1200, 1, 1200]), 3));
    groundGeometry.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array([5, STREET]), 2));
    const ground = new THREE.InstancedMesh(groundGeometry, material, 1);
    ground.setMatrixAt(0, matrix.makeScale(1200, 1, 1200).setPosition(0, -0.5, -300));
    ground.frustumCulled = false;

    const sky = this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(800, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms: this.uniforms, fragmentShader: SKY_FRAGMENT,
        vertexShader: 'varying vec3 vDirection; void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      }),
    );
    // Drawn last, so it costs nothing where walls cover it.
    sky.frustumCulled = false;
    // Drawn after the rooms, so only the part seen through windows costs time.
    city.renderOrder = ground.renderOrder = this.home.renderOrder = 1;
    sky.renderOrder = 2;
    city.layers.enable(CASTS); this.home.layers.enable(CASTS);
    this.scene.add(sky, city, ground, this.home);
    this.ready = this.loadWalls();
  }

  private async loadWalls(): Promise<void> {
    const [colour, relief, mask] = await Promise.all(['city_c', 'city_n', 'city_m'].map((file) => loadLayers(file)));
    Object.assign(this.uniforms.uColour, { value: colour });
    Object.assign(this.uniforms.uRelief, { value: relief });
    Object.assign(this.uniforms.uMask, { value: mask });
    this.walls = true;
  }

  /** Fetches the photographed skies. Until then, and if they never come, the sky is painted. */
  loadSkies(): void {
    if (this.skies) return;
    this.skies = true;
    loadLayers(SKY_FILE, PHOTOS.length).then((layers) => {
      layers.wrapT = THREE.ClampToEdgeWrapping;
      SKY.uSkies.value = layers;
    }, () => { this.skies = false; });
  }

  /** Hangs fire escapes and air conditioners on the buildings close to the window. */
  addFixtures(models: Models): void {
    if (this.fixtures) return;
    this.fixtures = true;
    const random = seeded(77);
    const places: Record<'fire-escape' | 'aircon' | 'aircon-rusted', THREE.Matrix4[]> = { 'fire-escape': [], aircon: [], 'aircon-rusted': [] };
    const place = (x: number, y: number, z: number, turn: number) => new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);
    for (const b of this.blocks) {
      if (b.kind !== WINDOWS || b.z < -95 || Math.abs(b.x) > 75) continue;
      // Sides that can be seen: the front, and the one facing the avenue.
      const inward = -Math.sign(b.x);
      const sides = [
        { width: b.w, at: (u: number, y: number, out: number) => place(b.x + u, y, b.z + b.d / 2 + out, 0) },
        { width: b.d, at: (u: number, y: number, out: number) => place(b.x + inward * (b.w / 2 + out), y, b.z + u, (inward * Math.PI) / 2) },
      ];
      sides.forEach(({ width, at }, side) => {
        const escape = random() < (side ? 0.55 : 0.4) && width >= 12;
        const middle = (Math.floor(random() * (width / BAY - 2)) - (width / BAY - 3) / 2) * BAY;
        if (escape) for (let y = 3.4; y + 9.8 < b.h + 2; y += 9.0) places['fire-escape'].push(at(middle, y, 0.68));
        for (let floor = 2; floor < b.h / BAY; floor++) for (let column = 0; column < width / BAY; column++) {
          if (random() > 0.1) continue;
          const u = (column + 1 - width / BAY / 2) * BAY;
          if (escape && Math.abs(u - middle) < 4) continue;
          places[random() < 0.6 ? 'aircon' : 'aircon-rusted'].push(at(u, floor * BAY + 0.15, 0.2));
        }
      });
    }
    for (const [name, matrices] of Object.entries(places)) for (const { geometry, material } of models[name as keyof typeof places]) {
      if (!material.map) continue;
      const copies = new Copies(geometry, new THREE.ShaderMaterial({
        vertexShader: FIXTURE_VERTEX, fragmentShader: FIXTURE_FRAGMENT, side: THREE.DoubleSide, uniforms: { ...this.uniforms, uMap: { value: material.map } },
      }), matrices, name === 'fire-escape' ? 0.16 : 0.13, name === 'fire-escape' ? 34 : 16);
      for (const mesh of copies.meshes) { mesh.renderOrder = 1; this.scene.add(mesh); }
      this.copies.push(copies);
    }
  }

  /** The city fades out of the haze once its walls are loaded. */
  private appear(seconds: number): void {
    this.city.visible = this.walls;
    if (this.walls) this.uniforms.uReady.value = Math.min(1, this.uniforms.uReady.value + seconds / 1.2);
  }

  /** `power` is the share of windows still lit, 0 to 1. `gain` brightens the view, so daylight outside looks bright from inside a room. `clouds` is for the menu. */
  relight(light: DayLight, power: number, gain = 1, clouds = 0): void {
    this.uniforms.uClouds.value = clouds;
    this.uniforms.uGain.value = gain;
    const set = (uniform: { value: THREE.Vector3 }, c: Rgb) => uniform.value.set(c[0], c[1], c[2]);
    set(this.uniforms.uHorizon, light.horizon);
    set(this.uniforms.uZenith, light.zenith);
    set(this.uniforms.uSun, light.sun);
    set(this.uniforms.uAmbient, light.ambient);
    this.uniforms.uPower.value = power;
    // Lamps are hard to see in daylight.
    this.uniforms.uDark.value = 1 - 0.85 * Math.min(1, light.ambient[1] / 0.17);
  }

  /** Weather of a run, at this hour of an equinox day. Without it the air is dry and clear, as the menu and the news need it. `seconds` moves the clouds. */
  weather(conditions: Conditions | null, seconds = 0, equinox = 12): void {
    const u = this.uniforms;
    u.uDusk.value = conditions ? 0 : 1;
    if (!conditions) { SKY.uSkyOn.value = this.photos = 0; u.uHaze.value = 1; u.uFog.value = u.uWet.value = u.uSnow.value = u.uRain.value = 0; return; }
    weatherAir(u, conditions, seconds);
    u.uClouds.value = conditions.cloud;
    u.uTime.value = this.time += seconds * (1 + 5 * conditions.wind);
    if (SKY.uSkies.value) this.photos = Math.min(1, this.photos + 1 / 90);
    setSky(sharesOf(equinox, conditions), this.photos * this.photos * (3 - 2 * this.photos), this.time, equinox < 12);
  }

  /** Keeps the sky around whichever camera is drawing. */
  follow(camera: THREE.Camera, seconds: number): void {
    this.appear(seconds);
    this.sky.position.copy(camera.position);
    for (const copies of this.copies) copies.look(camera);
  }

  /** Slow drift behind the title. */
  drift(frameSeconds: number): void {
    this.time += frameSeconds;
    this.uniforms.uTime.value = this.time;
    this.camera.position.set(Math.sin(this.time * 0.05) * 0.7, 31 + Math.sin(this.time * 0.037) * 0.3, 14);
    this.camera.lookAt(Math.sin(this.time * 0.031) * 2, 27, -120);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 62 : 46;
    this.camera.updateProjectionMatrix();
  }
}
