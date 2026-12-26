import * as THREE from 'three';
import type { DayLight, Rgb } from './dayLight';

/** Small repeatable random generator: the same seed always builds the same city. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Block { x: number; y: number; z: number; w: number; h: number; d: number; windows: number; }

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
      const h = 13 + random() * 15 + tall;
      const w = 14 + random() * 6;
      const d = 14 + random() * 6;
      blocks.push({ x, y: h / 2, z, w, h, d, windows: 1 });
      // Roof details break up the flat tops: stair huts, tanks, masts.
      const huts = 1 + Math.floor(random() * 3);
      for (let i = 0; i < huts; i++) {
        const mast = random() > 0.72;
        const rh = mast ? 4 + random() * 6 : 1.4 + random() * 2.2;
        const rw = mast ? 0.18 : 2 + random() * 3.4;
        blocks.push({
          x: x + (random() - 0.5) * (w - 4), y: h + rh / 2, z: z + (random() - 0.5) * (d - 4),
          w: rw, h: rh, d: rw, windows: 0,
        });
      }
    }
  }
  return blocks;
}

const VERTEX = /* glsl */ `
  attribute vec3 aSize;
  attribute vec2 aInfo; // x: seed, y: has windows
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vFace;
  varying vec2 vInfo;
  void main() {
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vec3 local = (position + 0.5) * aSize;
    vFace = vec2(abs(normal.x) > 0.5 ? local.z : local.x, local.y);
    vInfo = aInfo;
    vNormalW = normal;
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uHorizon, uSun, uAmbient;
  uniform float uPower, uDark, uGain;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec2 vFace;
  varying vec2 vInfo;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  float smoothNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }

  void main() {
    float dist = length(vWorld - cameraPosition);
    float seed = vInfo.x;
    float wallTone = 0.34 + 0.3 * hash(vec2(seed, 3.0));
    vec3 wall = mix(vec3(0.62, 0.6, 0.58), vec3(0.6, 0.5, 0.43), hash(vec2(seed, 7.0))) * wallTone;
    float side = max(dot(vNormalW, normalize(vec3(-0.62, 0.42, 0.5))), 0.0);
    // Streets are darker near the ground.
    float occlusion = mix(0.45, 1.0, smoothstep(0.0, 24.0, vWorld.y));
    vec3 color = wall * (uAmbient * 1.5 + uSun * side) * occlusion;

    // Weathered concrete: broad stains, and streaks running down the walls.
    vec2 grime = abs(vNormalW.y) > 0.5 ? vWorld.xz : vFace;
    float stain = 0.6 * smoothNoise(grime * 0.23 + seed) + 0.4 * smoothNoise(grime * vec2(1.7, 0.16) + seed * 3.0);
    color *= 0.72 + 0.5 * stain;

    if (vInfo.y > 0.5 && abs(vNormalW.y) < 0.5) {
      vec2 cellSize = vec2(2.3 + hash(vec2(seed, 11.0)) * 0.9, 3.1);
      vec2 cell = floor(vFace / cellSize);
      vec2 p = fract(vFace / cellSize);
      vec2 aa = fwidth(vFace / cellSize) + 0.001;
      vec2 lo = smoothstep(vec2(0.24, 0.26) - aa, vec2(0.24, 0.26) + aa, p);
      vec2 hi = 1.0 - smoothstep(vec2(0.76, 0.8) - aa, vec2(0.76, 0.8) + aa, p);
      float pane = lo.x * lo.y * hi.x * hi.y;
      // Close up: a recessed frame, a sill that catches light, and a floor line.
      float near = 1.0 - smoothstep(0.03, 0.12, max(aa.x, aa.y));
      vec2 q = abs(p - vec2(0.5, 0.53)) / vec2(0.26, 0.27);
      float recess = (1.0 - smoothstep(1.0, 1.22, max(q.x, q.y))) * near;
      float sill = step(abs(p.x - 0.5), 0.31) * step(0.19, p.y) * step(p.y, 0.245) * near;
      color *= 1.0 - 0.55 * recess * (1.0 - sill) + 0.5 * sill;
      color *= 1.0 - 0.3 * near * step(p.y, 0.05);
      // Far windows shrink below a pixel: fade to their average instead of shimmering.
      pane = mix(pane, 0.28, smoothstep(0.35, 0.9, max(aa.x, aa.y)));
      float key = hash(cell + seed * 17.0 + vNormalW.xz * 5.0);
      float lit = step(key, uPower) * uDark;
      vec3 lamp = mix(vec3(1.0, 0.56, 0.24), vec3(0.86, 0.82, 0.7), step(0.8, hash(cell * 1.7 + seed)));
      lamp *= 0.35 + 0.65 * hash(cell * 2.3 + seed);
      // Curtains, blinds and a middle bar, so lit rooms are not flat squares.
      vec2 inside = (p - vec2(0.24, 0.26)) / vec2(0.52, 0.54);
      float style = hash(cell * 3.1 + seed * 5.0);
      float curtain = 1.0 - 0.6 * smoothstep(0.2, 0.32, abs(inside.x - 0.5)) * step(style, 0.6);
      float blind = 1.0 - 0.72 * step(1.0 - (style - 0.6) * 2.0, inside.y) * step(0.6, style);
      float glow = 0.55 + 0.6 * smoothstep(0.0, 1.0, inside.y);
      lamp *= mix(1.0, curtain * blind * glow, near);
      float bar = step(abs(inside.x - 0.5), 0.035) * near;
      vec3 glass = uHorizon * 0.22 + uAmbient * 0.2;
      color = mix(color, (glass + lamp * lit) * (1.0 - 0.8 * bar), pane);
    }

    float haze = 1.0 - exp(-pow(dist * 0.0043, 1.35));
    float low = exp(-max(vWorld.y, 0.0) * 0.022);
    color = mix(color, uHorizon * 0.92, clamp(haze * (0.62 + 0.5 * low), 0.0, 1.0));
    color *= uGain;
    // One step of noise hides banding in the dark sky and haze.
    color += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uHorizon, uZenith;
  uniform float uGain;
  varying vec3 vDirection;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    float up = clamp(normalize(vDirection).y, 0.0, 1.0);
    vec3 color = mix(uHorizon * 0.92, uZenith, pow(smoothstep(0.0, 0.62, up), 0.62)) * uGain;
    color += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const colour = () => ({ value: new THREE.Vector3() });

/** The city seen from the player's window. Used behind the menus, and later through the apartment glass. */
export class CityBackdrop {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(46, 1, 0.5, 900);
  private readonly uniforms = {
    uHorizon: colour(), uZenith: colour(), uSun: colour(), uAmbient: colour(),
    uPower: { value: 0.3 }, uDark: { value: 1 }, uGain: { value: 1 },
  };
  private readonly sky: THREE.Mesh;
  private time = 0;

  constructor() {
    const blocks = layoutCity();
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const sizes = new Float32Array(blocks.length * 3);
    const info = new Float32Array(blocks.length * 2);
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms });
    const city = new THREE.InstancedMesh(geometry, material, blocks.length);
    const matrix = new THREE.Matrix4();
    blocks.forEach((b, i) => {
      matrix.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y, b.z);
      city.setMatrixAt(i, matrix);
      sizes.set([b.w, b.h, b.d], i * 3);
      info.set([(i % 251) + 1, b.windows], i * 2);
    });
    geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(sizes, 3));
    geometry.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 2));
    city.frustumCulled = false;

    const groundGeometry = new THREE.BoxGeometry(1, 1, 1);
    groundGeometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array([1200, 1, 1200]), 3));
    groundGeometry.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array([5, 0]), 2));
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
    sky.renderOrder = 1;
    sky.frustumCulled = false;
    this.scene.add(sky, city, ground);
  }

  /** `power` is the share of windows still lit, 0 to 1. */
  /** `gain` brightens the view, so daylight outside looks bright from inside a room. */
  relight(light: DayLight, power: number, gain = 1): void {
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

  /** Keeps the sky around whichever camera is drawing. */
  follow(camera: THREE.Camera): void { this.sky.position.copy(camera.position); }

  /** Slow drift behind the title. */
  drift(frameSeconds: number): void {
    this.time += frameSeconds;
    this.camera.position.set(Math.sin(this.time * 0.05) * 0.7, 31 + Math.sin(this.time * 0.037) * 0.3, 14);
    this.camera.lookAt(Math.sin(this.time * 0.031) * 2, 27, -120);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? 62 : 46;
    this.camera.updateProjectionMatrix();
  }
}
