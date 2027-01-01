import * as THREE from 'three';
import { Sectors, type Sector } from '../geo/sectors';
import type { MaterialName } from '../world/apartment/materials';
import { ALL_PARTS, PARTS, type Part } from '../world/district/layout';
import type { Warmer } from '../world/warm';
import type { Shape } from './packed';
import { Streaming, type Pause, type Placed, type Rings } from './Streaming';

interface City { cover(sector: string, on: boolean): void; }
/** The places that the parts belong to. */
export interface Streets { mount(part: Part, material: MaterialName, geometry: THREE.BufferGeometry): THREE.Mesh; showPart(part: Part, on: boolean): void; }
/** All shapes that one sector brings. */
type Shapes = { part: Part; shape: Shape }[];
type Work = { done: (shapes: Shape[]) => void; failed: (error: Error) => void };

/** Brings the streets behind the barriers in, one part at a time, and takes it away again far from there. */
export class BlockStream {
  private readonly worker = new Worker(new URL('./packed.worker.ts', import.meta.url), { type: 'module' });
  private readonly waiting = new Map<number, Work>();
  private asked = 0;
  private readonly here = new Set<string>();
  readonly streaming: Streaming<Shapes>;
  /** Sends new shapes to the graphics card a little at a time. Without it they come at once, as while loading. */
  warmer: Warmer | null = null;

  constructor(private readonly streets: Streets, private readonly city: City, seed: number, private readonly ground: (west: boolean, north: boolean) => void, rings: Partial<Rings> = {}) {
    this.worker.onmessage = ({ data }: MessageEvent<{ id: number; shapes?: Shape[]; error?: string }>) => {
      const one = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.shapes) one?.done(data.shapes); else one?.failed(new Error(data.error));
    };
    this.worker.onerror = () => { for (const { failed } of this.waiting.values()) failed(new Error('The second thread stopped')); this.waiting.clear(); };
    for (const part of ALL_PARTS) streets.showPart(part, false);
    ground(false, false);
    this.streaming = new Streaming<Shapes>(new Sectors(seed), {
      prepare: ({ id }, detail) => (detail === 'near' && this.builds(id) ? Promise.all(PARTS[id]!.map(async (part) => (await this.fetch(part)).map((shape) => ({ part, shape })))).then((all) => all.flat()) : Promise.resolve([])),
      place: (sector, detail, shapes) => this.place(sector, detail === 'near', shapes),
      cover: () => {},
    }, { mid: -1, ...rings });
  }

  private builds(id: string): boolean { return Object.hasOwn(PARTS, id); }
  private again = 0;
  private async fetch(part: Part): Promise<Shape[]> {
    // After a connection that broke, not at once again.
    const wait = this.again - performance.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    try { return await new Promise<Shape[]>((done, failed) => { const id = ++this.asked; this.waiting.set(id, { done, failed }); this.worker.postMessage({ id, sector: part, root: new URL(import.meta.env.BASE_URL, document.baseURI).href }); }); } catch (error) { this.again = performance.now() + 5000; throw error; }
  }

  update(x: number, z: number, vx: number, vz: number): void { this.streaming.update(x, z, vx, vz); }
  /** Everything is there. */
  get complete(): boolean { return Object.keys(PARTS).every((sector) => this.here.has(sector)); }
  isHere(sector: string): boolean { return this.here.has(sector); }

  private *place({ id }: Sector, near: boolean, shapes: Shapes): Generator<Pause, Placed> {
    if (!near || !this.builds(id)) return { show: () => {}, *remove() {} };
    const { streets } = this, meshes: THREE.Mesh[] = [];
    for (const { part, shape } of shapes) {
      const geometry = new THREE.BufferGeometry(), free = function (this: THREE.BufferAttribute) { (this as { array: unknown }).array = null; };
      for (const [name, array, size, normalized] of [['position', shape.position, 3, false], ['normal', shape.normal, 4, true], ['uv', shape.uv, 2, false], ['color', shape.colour, 4, true]] as const) geometry.setAttribute(name, new THREE.BufferAttribute(array, size, normalized).onUpload(free));
      geometry.setIndex(new THREE.BufferAttribute(shape.index, 1).onUpload(free));
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3().fromArray(shape.round), shape.round[3]);
      const mesh = streets.mount(part, shape.material, geometry);
      meshes.push(mesh);
      this.warmer?.add([mesh]);
      yield 'picture';
      while (this.warmer && !this.warmer.done) yield 'picture';
    }
    return {
      show: (on) => {
        for (const mesh of meshes) mesh.visible = on;
        if (on) this.here.add(id); else this.here.delete(id);
        for (const part of PARTS[id]!) streets.showPart(part, on);
        this.city.cover(id, on);
        this.ground(this.isHere('s:0:0'), this.isHere('s:0:0') && this.isHere('s:0:-1'));
      },
      *remove() { for (const mesh of meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); yield 'picture'; } },
    };
  }

  /** Waits until everything around this spot is there, for somebody who comes back to it. */
  async settle(x: number, z: number): Promise<void> {
    const start = performance.now();
    for (this.update(x, z, 0, 0); !this.streaming.settled; this.update(x, z, 0, 0)) {
      await new Promise((resolve) => setTimeout(resolve, 8));
      if (performance.now() - start > 60_000) throw new Error('The street did not arrive');
    }
  }

  dispose(): void { this.worker.terminate(); this.waiting.clear(); for (const sector of Object.keys(PARTS)) this.city.cover(sector, false); }
}
