import * as THREE from 'three';
import { MOVEMENT } from '../balance/movement';
import { STREAM } from '../balance/world';
import { chipName } from '../core/quality';
import { WAYS } from '../geo/lines';
import { WORLD, areaAt } from '../geo/areas';
import { groundAt } from '../geo/ground';
import { Sectors, type Sector } from '../geo/sectors';
import { en } from '../i18n/en';
import { LAYER, Physics } from '../physics/Physics';
import { Input } from '../player/Input';
import { NO_INPUT, PlayerController } from '../player/PlayerController';
import { Changes } from '../stream/Changes';
import { Streaming, type Detail, type Maker, type Pause, type Placed } from '../stream/Streaming';
import { el } from '../ui/dom';
import type { Far, Piece, Shape } from './shapes';
import type { Question } from './shapes.worker';
import './worldtest.css';

const t = en.worldTest, STEP = 1 / 60, SEED = 1;
/** Metres per second. The last one is a car, to see what more speed would do. */
const SPEEDS = { walk: MOVEMENT.walk, run: MOVEMENT.run, car: 14 } as const;
type Speed = keyof typeof SPEEDS;
/** A picture that takes longer than this is felt as a jerk. */
const JERK = 25;
const LONG = 1000;
interface Walk { speed: Speed; gone: number; next: number; times: number[]; held: number; seconds: number; late: Late[]; }
/** Where a jerk was, and how long each part of the work before it took, in milliseconds. */
interface Late { metres: number; took: number; steps: number; loading: number; drawing: number; }
export interface Report { speed: Speed; metres: number; pictures: number; perSecond: number; middle: number; p99: number; worst: number; jerks: number; held: number; slowestStep: number; triangles: number; calls: number; megabytes: number | null; failed: number; late: Late[]; }

/** `used` gets the arrays that nobody needs any more. */
const geometryOf = ({ position, normal, colour, index }: Piece, used: ArrayBufferLike[]): THREE.BufferGeometry => {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(position, 3));
  shape.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  shape.setAttribute('color', new THREE.BufferAttribute(colour, 4, true));
  shape.setIndex(new THREE.BufferAttribute(index, 1));
  shape.computeBoundingSphere();
  // The graphics chip has its own copy from then on. Keeping both took a gigabyte and made the browser stop to tidy up.
  for (const one of [...Object.values(shape.attributes), shape.index!]) (one as THREE.BufferAttribute).onUpload(function (this: THREE.BufferAttribute) { used.push(this.array.buffer); (this as { array: unknown }).array = null; });
  return shape;
};

/** A walk through grey blocks as heavy as real streets, with the body and the physics of the game. Shows whether the world can load without a pause. */
export class WorldTest {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly eyes = new THREE.PerspectiveCamera(70, 1, 0.07, 6000);
  private readonly input: Input;
  private readonly sectors: Sectors;
  private readonly worker = new Worker(new URL('./shapes.worker.ts', import.meta.url), { type: 'module' });
  private readonly waiting = new Map<number, { done(answer: never): void; failed(error: Error): void }>();
  private asked = 0;
  /** Arrays that the graphics chip has taken in. They go back to the second thread: thrown away here, the browser stopped the picture for 16 to 34 ms to tidy them up. */
  private readonly used: ArrayBufferLike[] = [];
  private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  /** The same without leaving a trace in the picture. */
  private readonly unseen = Object.assign(this.material.clone(), { colorWrite: false, depthWrite: false });
  /** One pixel for each sector: whether something better than outlines is there. */
  private readonly mask: THREE.DataTexture;
  private readonly changes = new Changes();
  private readonly crateShape = new THREE.BoxGeometry(0.6, 0.6, 0.6);
  private readonly crateLook = new THREE.MeshLambertMaterial({ color: '#c8742a' });
  private physics!: Physics;
  private player!: PlayerController;
  private streaming!: Streaming<Shape>;
  private readonly readout = el('p', { className: 'numbers' });
  private readonly result = el('p', { className: 'result', role: 'status' });
  private readonly hint = el('p', { className: 'hint' });
  private walk: Walk | null = null;
  private last = 0;
  private over = 0;
  private shown = 0;
  private recent: number[] = [];
  private spent = { steps: 0, loading: 0, drawing: 0 };
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  report: Report | null = null;

  constructor(canvas: HTMLCanvasElement, private readonly ui: HTMLElement) {
    const wanted = Number(new URLSearchParams(location.search).get('size'));
    this.sectors = new Sectors(SEED, [64, 96, 128].includes(wanted) ? wanted : undefined);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.input = new Input(canvas);
    this.mask = new THREE.DataTexture(new Uint8Array(this.sectors.columns * this.sectors.rows), this.sectors.columns, this.sectors.rows, THREE.RedFormat);
    this.scene.background = new THREE.Color('#aeb9c4');
    this.scene.fog = new THREE.Fog('#aeb9c4', 200, 4200);
    const sun = new THREE.DirectionalLight('#fff2dd', 2.2);
    sun.position.set(-0.5, 0.8, 0.35);
    this.scene.add(sun, new THREE.HemisphereLight('#c4d4e4', '#6d675c', 1.5));
    this.worker.onmessage = ({ data }: MessageEvent<{ id: number }>) => { this.waiting.get(data.id)?.done(data as never); this.waiting.delete(data.id); };
    this.worker.onerror = (event) => { for (const one of this.waiting.values()) one.failed(new Error(event.message)); this.waiting.clear(); };
  }

  async start(): Promise<void> {
    const buttons = (Object.keys(SPEEDS) as Speed[]).map((speed) => { const button = el('button', { type: 'button' }, t.speeds[speed]); button.addEventListener('click', () => this.begin(speed)); return button; });
    this.ui.replaceChildren(el('section', { className: 'world-test' }, el('h1', {}, t.title), el('p', {}, t.about), el('div', { className: 'choices' }, ...buttons), this.hint, this.result, this.readout));
    this.hint.textContent = t.loading;
    await Physics.load();
    this.physics = new Physics();
    const { far } = await this.ask<{ far: Far }>({});
    this.addFar(far);
    this.streaming = new Streaming(this.sectors, this.maker);
    this.player = new PlayerController(this.physics, [3, 0.05, -14.5]);
    this.input.yaw = Math.PI / 2;
    this.input.onUse = () => this.pick();
    this.input.active = true;
    addEventListener('resize', () => this.resize());
    this.resize();
    Object.assign(window, { worldTest: this });
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => this.picture(now));
  }

  private ask<T>(question: Omit<Question, 'id' | 'seed' | 'size'>): Promise<T> {
    return new Promise((done, failed) => { const id = ++this.asked; this.waiting.set(id, { done, failed }); this.worker.postMessage({ id, seed: SEED, size: this.sectors.size, ...question } satisfies Question); });
  }

  /** The game stays away from outlines in every sector that has something better. */
  private outlines(material: THREE.MeshLambertMaterial, place: string): THREE.MeshLambertMaterial {
    const { sectors: { west, north, columns, rows, size }, mask } = this;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uMask: { value: mask } });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSpot;').replace('#include <project_vertex>', `#include <project_vertex>\nvSpot = (${place} - vec2(${((west - 0.5) * size).toFixed(1)}, ${((north - 0.5) * size).toFixed(1)})) / ${size.toFixed(1)};`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSpot;\nuniform sampler2D uMask;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (texelFetch(uMask, clamp(ivec2(floor(vSpot)), ivec2(0), ivec2(${columns - 1}, ${rows - 1})), 0).r > 0.5) discard;`);
    };
    return material;
  }

  private addFar({ ground, blocks }: Far): void {
    const land = new THREE.Mesh(geometryOf(ground, this.used), this.outlines(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'transformed.xz'));
    const count = blocks.length / 7, box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), houses = new THREE.InstancedMesh(box, this.outlines(new THREE.MeshLambertMaterial(), 'instanceMatrix[3].xz'), count), m = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const [x, y, z, w, h, d, shade] = blocks.subarray(i * 7, i * 7 + 7) as unknown as [number, number, number, number, number, number, number];
      houses.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z)); houses.setColorAt(i, c.setRGB(shade, shade * 0.98, shade * 0.94));
    }
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#4d7185' }));
    sea.position.set(WORLD.west - 3900, -0.6, 0);
    land.frustumCulled = houses.frustumCulled = false;
    this.scene.add(land, houses, sea);
  }

  private readonly maker: Maker<Shape> = {
    prepare: async ({ ix, iz }, detail) => (await this.ask<{ shape: Shape }>({ at: { ix, iz, detail } })).shape,
    place: (sector, detail, shape) => this.place(sector, detail, shape),
    cover: (sector, on) => {
      const i = (sector.iz - this.sectors.north) * this.sectors.columns + sector.ix - this.sectors.west, data = this.mask.image.data as Uint8Array;
      if (data[i] === (on ? 255 : 0)) return;
      data[i] = on ? 255 : 0;
      this.mask.needsUpdate = true;
    },
  };

  private *place(sector: Sector, _detail: Detail, shape: Shape): Generator<Pause, Placed> {
    const { physics, scene } = this, meshes: THREE.Mesh[] = [], solid = LAYER.walk | LAYER.touch, bodies: ReturnType<Physics['addBox']>[] = [];
    if (shape.heights) { bodies.push(physics.addGround(shape.heights, shape.points, [sector.x, sector.z], sector.size, solid)); yield 'more'; }
    for (let i = 0; i < shape.solids.length; i += STREAM.solids * 6) { bodies.push(physics.addBoxes(shape.solids.subarray(i, i + STREAM.solids * 6), solid)); yield 'more'; }
    for (const { id, x, y, z } of shape.crates) if (!this.changes.isGone(sector.id, id)) {
      const mesh = new THREE.Mesh(this.crateShape, this.crateLook), crate = { sector: sector.id, id, mesh, body: null as ReturnType<Physics['addBox']> | null };
      mesh.position.set(x, y + 0.3, z); mesh.visible = false;
      crate.body = physics.addBox([x - 0.3, y, z - 0.3], [x + 0.3, y + 0.6, z + 0.3], solid, crate);
      bodies.push(crate.body); meshes.push(mesh); scene.add(mesh);
    }
    yield 'more';
    for (const piece of shape.pieces) {
      const mesh = new THREE.Mesh(geometryOf(piece, this.used), this.material), full = piece.index.length;
      mesh.position.set(sector.x, 0, sector.z);
      // One triangle of it is drawn unseen. The driver takes a shape in when it is first really drawn, and a whole sector at once took 50 ms.
      mesh.geometry.setDrawRange(0, 3); mesh.material = this.unseen; mesh.frustumCulled = false; scene.add(mesh); meshes.push(mesh);
      yield 'picture';
      mesh.visible = false; mesh.material = this.material; mesh.frustumCulled = true; mesh.geometry.setDrawRange(0, full);
    }
    const { crateShape } = this;
    return {
      show: (on) => { for (const mesh of meshes) mesh.visible = on; },
      *remove() {
        for (const mesh of meshes) { scene.remove(mesh); if (mesh.geometry !== crateShape) mesh.geometry.dispose(); yield 'more'; }
        for (const [i, body] of bodies.entries()) { if (physics.world.colliders.contains(body.handle)) physics.removeBox(body); if (i % 12 === 11) yield 'more'; }
      },
    };
  }

  private pick(): void {
    const { x, y, z } = this.player.position, look = this.eyes.getWorldDirection(new THREE.Vector3());
    const seen = this.physics.look([x, y + this.player.eyeHeight, z], [look.x, look.y, look.z], 2.4)?.owner as { sector: string; id: string; mesh: THREE.Mesh; body: ReturnType<Physics['addBox']> } | undefined;
    if (!seen) return;
    this.changes.take(seen.sector, seen.id);
    this.physics.removeBox(seen.body);
    seen.mesh.removeFromParent();
  }

  begin(speed: Speed): void {
    this.input.release();
    this.player.stand([3, groundAt(3, -14.5) + 0.05, -14.5]);
    this.report = null;
    this.result.textContent = '';
    const way = WAYS.get('west-road')!;
    this.walk = { speed, gone: 0, next: way.findIndex(({ x }) => x > 3) - 1, times: [], held: 0, seconds: 0, late: [] };
  }

  private picture(now: number): void {
    const passed = now - this.last, { player, input, walk, streaming } = this;
    this.last = now;
    const { x, z } = player.position, ready = streaming.isHere(x, z), quiet = streaming.count.waiting === 0;
    // The walk begins once everything around is there. After that nothing waits.
    if (walk && (walk.times.length || quiet)) {
      if (walk.times.length || walk.seconds) { walk.times.push(passed); if (passed > JERK) walk.late.push({ metres: Math.round(walk.gone), took: Math.round(passed), ...this.spent }); }
      walk.seconds += passed / 1000;
      if (!ready) walk.held++;
      if (walk.gone >= LONG) this.finish(walk);
    }
    const going = this.walk && this.walk.seconds > 0 ? this.walk : null;
    const a = performance.now();
    this.over = Math.min(this.over + passed / 1000, 0.1);
    while (this.over >= STEP) {
      this.over -= STEP;
      if (!ready) continue;
      this.physics.step(STEP);
      if (going) this.follow(going); else player.update(this.walk ? NO_INPUT : input.move, input.yaw, STEP);
    }
    const b = performance.now(), { moving } = player;
    streaming.update(player.position.x, player.position.z, moving.x, moving.z);
    const c = performance.now();
    const { x: ex, y: ey, z: ez } = player.position, sway = going && !this.calm.matches ? Math.sin(going.seconds * 0.5) * 0.9 : 0;
    this.eyes.position.set(ex, ey + player.eyeHeight, ez);
    this.eyes.rotation.set(going ? -0.03 : input.pitch, input.yaw + sway, 0, 'YXZ');
    this.renderer.render(this.scene, this.eyes);
    if (this.used.length) { this.worker.postMessage({ used: this.used }, this.used as ArrayBuffer[]); this.used.length = 0; }
    this.spent = { steps: Math.round(b - a), loading: Math.round(c - b), drawing: Math.round(performance.now() - c) };
    this.recent.push(passed);
    if (now - this.shown > 500) this.tell(now, ready);
  }

  /** Along the main road to the west. */
  private follow(walk: Walk): void {
    const { player } = this, way = WAYS.get('west-road')!, { x, z } = player.position;
    while (walk.next > 0 && Math.hypot(way[walk.next]!.x - x, way[walk.next]!.z - z) < 5) walk.next--;
    const to = way[walk.next]!, yaw = Math.atan2(-(to.x - x), -(to.z - z));
    this.input.yaw += Math.atan2(Math.sin(yaw - this.input.yaw), Math.cos(yaw - this.input.yaw)) * 0.05;
    player.update({ side: 0, forward: 1, run: walk.speed !== 'walk', crouch: false }, yaw, STEP, SPEEDS[walk.speed] / (walk.speed === 'walk' ? MOVEMENT.walk : MOVEMENT.run));
    walk.gone += Math.hypot(player.position.x - x, player.position.z - z);
  }

  private finish({ speed, gone, times, held, late }: Walk): void {
    this.walk = null;
    const sorted = [...times].sort((a, b) => a - b), at = (share: number) => +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!.toFixed(1), { render } = this.renderer.info, memory = (performance as { memory?: { usedJSHeapSize: number } }).memory;
    this.report = { speed, metres: Math.round(gone), pictures: times.length, perSecond: Math.round((1000 * times.length) / times.reduce((a, b) => a + b, 0)), middle: at(0.5), p99: at(0.99), worst: at(1), jerks: times.filter((ms) => ms > JERK).length, held,
      slowestStep: +this.streaming.slowest.toFixed(1), triangles: render.triangles, calls: render.calls, megabytes: memory ? Math.round(memory.usedJSHeapSize / 1e6) : null, failed: this.streaming.failed, late: late.slice(0, 20) };
    this.result.textContent = t.result(this.report);
  }

  private tell(now: number, ready: boolean): void {
    const { near, mid, waiting } = this.streaming.count, { x, y, z } = this.player.position, area = areaAt([x, z]), { render } = this.renderer.info, sector = this.sectors.at(x, z);
    this.hint.textContent = !ready ? t.loading : this.walk ? (this.walk.seconds ? t.walking(Math.round(this.walk.gone), LONG) : t.settling) : this.input.locked ? t.keys : t.click;
    const gl = this.renderer.getContext(), names = gl.getExtension('WEBGL_debug_renderer_info');
    this.readout.textContent = t.numbers({ perSecond: Math.round((1000 * this.recent.length) / this.recent.reduce((a, b) => a + b, 0)), worst: Math.round(Math.max(...this.recent)), near, mid, waiting, x: Math.round(x), y: Math.round(y), z: Math.round(z),
      place: area ? area.neighbourhood ?? area.region : '-', sector: sector ? `${sector.id} (${sector.size} m)` : '-', triangles: +(render.triangles / 1e6).toFixed(2), calls: render.calls, chip: chipName(names ? String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)) : '') });
    this.recent = [];
    this.shown = now;
  }

  private resize(): void {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.eyes.aspect = innerWidth / innerHeight;
    this.eyes.updateProjectionMatrix();
  }
}
