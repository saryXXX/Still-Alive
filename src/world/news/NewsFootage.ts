import * as THREE from 'three';
import { newsAt, type Moment } from '../../story/news';
import type { CityBackdrop } from '../CityBackdrop';
import type { DayLight } from '../dayLight';
import { NewsGraphics, PICTURE } from './graphics';
import { castFiles, nightMirror } from './props';
import { avenue, buildSets } from './sets';
import { fetchCars } from '../district/cars';
import { fetchPeople } from '../../people/bodies';
import { fillLater } from '../apartment/models';

/** What has to be there before the broadcast: cars, people and their pictures. */
export const FOOTAGE_FILES: readonly string[] = ['world/cars.mesh', 'world/people.mesh', 'world/people.moves', ...castFiles().map((file) => `world/${file}.webp`)];
export const fetchFootage = (): Promise<unknown> => Promise.all([fetchCars(), fetchPeople(), ...castFiles().map(fillLater)]);

const EVENING: DayLight = { zenith: [0.035, 0.05, 0.095], horizon: [0.15, 0.1, 0.1], sun: [0.1, 0.06, 0.05], ambient: [0.028, 0.035, 0.055] };
const NIGHT: DayLight = { zenith: [0.006, 0.009, 0.016], horizon: [0.035, 0.032, 0.036], sun: [0.02, 0.02, 0.03], ambient: [0.012, 0.015, 0.024] };

/** Puts footage and graphics together and sends them through a bad line: noise, shifted colours, torn rows and lost blocks. */
const TELEVISION = /* glsl */ `
  uniform sampler2D uFootage, uGraphics;
  uniform float uTime, uDamage, uLost, uDark, uRain, uCamera, uSeen, uAspect, uStill;
  varying vec2 vUv;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float rain(vec2 p, float n, float speed) { p.x += p.y * 0.09; vec2 q = vec2(p.x * n, p.y * 2.2 + uTime * speed + hash(vec2(floor(p.x * n), 1.0)) * 9.0); return smoothstep(0.12, 0.0, abs(fract(q.x) - 0.5)) * step(0.86, hash(floor(q))) * smoothstep(0.0, 0.5, fract(q.y)); }
  vec3 picture(vec2 uv) {
    vec3 c = texture2D(uFootage, uv).rgb * uSeen;
    c += uRain * uSeen * vec3(0.5, 0.55, 0.62) * (0.1 * rain(uv, 90.0, 5.0) + 0.06 * rain(uv + 0.3, 150.0, 7.0));
    // A security camera: little colour, and visible lines.
    float grey = dot(c, vec3(0.3, 0.6, 0.1));
    c = mix(c, vec3(grey) * vec3(0.9, 1.05, 0.96), uCamera * 0.72);
    c *= 1.0 - uCamera * 0.16 * step(0.5, fract(uv.y * 180.0));
    vec4 g = texture2D(uGraphics, uv);
    return mix(c, g.rgb / max(g.a, 0.001), g.a);
  }
  void main() {
    vec2 uv = vUv;
    float beat = floor(uTime * mix(9.0, 2.0, uStill)), bad = uDamage * step(1.0 - uDamage * 0.75, hash(vec2(floor(uTime * mix(2.3, 0.6, uStill)), 4.0)));
    // Rows slip sideways, and blocks arrive late or not at all.
    float row = floor(uv.y * 42.0);
    float slip = (hash(vec2(row, beat)) - 0.5) * step(0.82, hash(vec2(row, beat + 9.0))) * bad * 0.12;
    uv.x += slip + (noise(vec2(uv.y * 190.0, uTime * 12.0)) - 0.5) * 0.004 * uDamage * (1.0 - uStill);
    vec2 cell = floor(uv * vec2(32.0, 18.0));
    float gone = step(1.0 - 0.2 * bad, hash(cell + beat * 1.7));
    uv = mix(uv, (cell + 0.5 + 0.12 * (fract(uv * vec2(32.0, 18.0)) - 0.5)) / vec2(32.0, 18.0) + vec2(0.03 * (hash(cell + 3.0) - 0.5), 0.0), gone);
    float split = 0.0007 + 0.006 * bad;
    vec3 color = vec3(picture(uv + vec2(split, 0.0)).r, picture(uv).g, picture(uv - vec2(split, 0.0)).b);
    // No signal: grey snow, dim and even, so that nothing flashes.
    float snow = hash(vUv * vec2(640.0, 360.0) + floor(uTime * mix(24.0, 3.0, uStill)) * 7.13);
    vec4 sign = texture2D(uGraphics, vUv);
    vec3 dead = mix(vec3(0.05 + 0.2 * snow) * (0.85 + 0.15 * noise(vec2(vUv.y * 5.0 - uTime * 0.6, 1.0))), sign.rgb / max(sign.a, 0.001), sign.a);
    color = mix(color, dead, uLost);
    color += (hash(vUv * 913.0 + fract(uTime) * 61.0) - 0.5) * (0.035 + 0.07 * uDamage);
    color *= 0.97 + 0.03 * sin(vUv.y * 2262.0);
    // A faint bar wanders up the picture.
    color *= 1.0 + 0.05 * uDamage * smoothstep(0.12, 0.0, abs(fract(vUv.y - uTime * 0.13) - 0.5));
    vec2 edge = abs(vUv - 0.5) * 2.0;
    color *= 1.0 - 0.34 * pow(max(edge.x, edge.y), 5.0) - 0.12 * dot(edge * edge, vec2(0.5));
    gl_FragColor = vec4(max(color, 0.0) * (1.0 - uDark), 1.0);
  }
`;

/** Shows the broadcast. The picture keeps its 16 to 9 shape in every window. */
export class NewsFootage {
  private readonly sets = buildSets();
  private readonly graphics = new NewsGraphics();
  private readonly target = new THREE.WebGLRenderTarget(1024, 576, { samples: 4, type: THREE.HalfFloatType });
  /** The footage after exposure and colour, as a finished picture. */
  private readonly graded = new THREE.WebGLRenderTarget(1024, 576);
  private readonly city = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 900);
  private readonly avenue = avenue();
  private mirror: THREE.Texture | null = null;
  private readonly texture = new THREE.CanvasTexture(this.graphics.canvas);
  private readonly uniforms = {
    uFootage: { value: this.graded.texture }, uGraphics: { value: this.texture as THREE.Texture }, uTime: { value: 0 }, uDamage: { value: 0 }, uLost: { value: 0 }, uDark: { value: 0 }, uRain: { value: 0 }, uCamera: { value: 0 }, uSeen: { value: 0 }, uAspect: { value: 1 }, uStill: { value: 0 },
  };
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly screen = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.uniforms, depthTest: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: TELEVISION }));
  private readonly grade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uView: { value: this.target.texture }, uGain: { value: 1 } }, depthTest: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D uView; uniform float uGain; varying vec2 vUv; void main() { vec3 c = texture2D(uView, vUv).rgb * uGain; c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0); }',
  }));
  private readonly stage = new THREE.Scene();
  private readonly gradeStage = new THREE.Scene();

  constructor(private readonly backdrop: CityBackdrop) {
    this.stage.add(this.screen);
    this.gradeStage.add(this.grade);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.premultiplyAlpha = false;
    backdrop.scene.add(this.avenue.root);
  }

  /** Draws every kind of picture once, so the broadcast itself never stutters. */
  prepare(renderer: THREE.WebGLRenderer): void {
    this.mirror = nightMirror(renderer);
    this.sets.road.scene.environment = this.mirror;
    this.sets.road.scene.environmentIntensity = 1;
    for (const at of [0, 4, 12, 18, 30, 40, 47]) this.render(renderer, newsAt(at), true);
    for (const shot of ['city', 'hospital', 'road', 'studio'] as const) this.film(renderer, shot, 0, 1);
    this.film(renderer, 'city', 0, 0);
  }

  private film(renderer: THREE.WebGLRenderer, shot: 'city' | 'hospital' | 'road' | 'studio', into: number, report: number): void {
    const gain = (this.grade.material as THREE.ShaderMaterial).uniforms.uGain!;
    const before = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(this.target);
    if (shot === 'city') {
      const late = report > 0;
      this.backdrop.relight(late ? NIGHT : EVENING, late ? 0.05 : 0.42, 1, late ? 0.4 : 1);
      const { city, avenue, backdrop: { scene } } = this;
      city.fov = late ? 30 : 34; city.updateProjectionMatrix();
      city.position.set(-1 + Math.sin(into * 0.2) * 1.4, late ? 15 : 24, late ? 2 : 8);
      city.rotation.set(late ? -0.17 : -0.16, 0.05 - into * (late ? 0.012 : 0.016), 0, 'YXZ');
      avenue.root.visible = true;
      avenue.play(into, late);
      // Haze and mirrored light for the cars. The houses have an air of their own.
      const { horizon } = late ? NIGHT : EVENING;
      scene.fog = new THREE.Fog(new THREE.Color(...horizon), 40, late ? 330 : 420);
      scene.environment = this.mirror; scene.environmentIntensity = late ? 0.35 : 0.8;
      this.backdrop.follow(city, 0);
      gain.value = late ? 3.2 : 1.25;
      renderer.render(this.backdrop.scene, city);
      avenue.root.visible = false;
      scene.fog = scene.environment = null;
    } else {
      const set = this.sets[shot];
      set.play(into);
      gain.value = { hospital: 0.75, road: 1.1, studio: 1.05 }[shot];
      renderer.render(set.scene, set.camera);
    }
    renderer.setRenderTarget(this.graded);
    renderer.render(this.gradeStage, this.flat);
    renderer.setRenderTarget(null);
    renderer.toneMapping = before;
  }

  /** `still` calms every movement of the interference. */
  render(renderer: THREE.WebGLRenderer, moment: Moment, still: boolean): void {
    const { uniforms: u } = this, { beat, into, seconds } = moment, { shot, report, damage } = beat;
    const real = shot === 'city' || shot === 'hospital' || shot === 'road' || shot === 'studio';
    if (real) this.film(renderer, shot, into, report);
    this.graphics.draw(moment);
    this.texture.needsUpdate = true;
    u.uTime.value = seconds;
    // The line is worst at the moment the picture changes.
    u.uDamage.value = Math.min(still ? 0.12 : 1, damage + (seconds > 9 ? 0.5 * Math.max(0, 1 - into / 0.35) : 0));
    u.uLost.value = shot === 'lost' ? 1 : 0;
    u.uDark.value = shot === 'dark' ? Math.min(1, into / 0.12) : shot === 'warning' ? Math.max(0, 1 - into / 0.6) : 0;
    u.uSeen.value = real ? 1 : 0;
    u.uRain.value = shot === 'city' ? 1 : shot === 'road' ? 0.8 : 0;
    u.uCamera.value = shot === 'hospital' ? 1 : 0;
    u.uStill.value = still ? 1 : 0;
    const size = renderer.getSize(new THREE.Vector2()), wide = Math.min(size.x, (size.y * PICTURE.width) / PICTURE.height), high = (wide * PICTURE.height) / PICTURE.width;
    renderer.setRenderTarget(null);
    renderer.setClearColor('#020304');
    renderer.clear();
    renderer.setViewport((size.x - wide) / 2, (size.y - high) / 2, wide, high);
    renderer.render(this.stage, this.flat);
    renderer.setViewport(0, 0, size.x, size.y);
  }

  dispose(): void {
    this.backdrop.scene.remove(this.avenue.root);
    this.mirror?.dispose();
    for (const target of [this.target, this.graded]) target.dispose();
    this.texture.dispose();
    for (const scene of [this.stage, this.gradeStage, this.avenue.root, ...Object.values(this.sets).map((set) => set.scene)]) scene.traverse((child) => {
      if (!(child instanceof THREE.Mesh || child instanceof THREE.Sprite)) return;
      // The shapes and photographs of cars and people belong to the whole game.
      if (child instanceof THREE.Mesh && !child.userData.shared) child.geometry.dispose();
      for (const material of [child.material].flat() as THREE.MeshStandardMaterial[]) {
        for (const picture of [material.map, material.bumpMap, material.roughnessMap, material.emissiveMap, material.userData.livery]) if (picture instanceof THREE.CanvasTexture) picture.dispose();
        material.dispose();
      }
    });
  }
}
