import * as THREE from 'three';
import type { Physics, Vec3 } from '../../physics/Physics';
import type { Climate } from '../../balance/items';
import type { Belongings } from '../../inventory/Belongings';
import { Store } from '../../inventory/Store';
import type { DayLight } from '../dayLight';
import { Site, type Ground } from '../apartment/Site';
import type { Shelf } from '../apartment/Frame';
import { Shelving, type ThingName } from '../apartment/interactables';
import { placeLit, type PlaceLight } from './light';
import type { Materials } from '../apartment/materials';
import { picture } from '../apartment/textures';

/** Boards of the steel shelves, by height, with the free space above each. */
export const BOARDS = [[0.59, 0.44], [1.06, 0.45], [1.54, 0.4]] as const;
export const SHELF_WIDE = 1.02, SHELF_DEEP = 0.467;
const SCALE = 0.093;
export type Side = 'north' | 'south' | 'east' | 'west';
const TOWARD: Record<Side, readonly [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

/** Cells of a suitcase or a box. */
const LUGGAGE_SIZE = [5, 3] as const;

export interface PlaceParts { physics: Physics; belongings: Belongings; materials: (light: PlaceLight) => Materials; ground: Ground; }

/** A place outside the flat. It brings its own light, so nothing here needs the lamps and shadows of the flat. */
export abstract class DistrictPlace extends Site {
  private readonly glowing: THREE.MeshStandardMaterial[] = [];
  /** How a lamp flickers: 1 is steady light. */
  protected power = true;

  constructor({ physics, belongings, materials, ground }: PlaceParts, readonly light: PlaceLight, origin: Vec3) {
    super(physics, materials(light), light, belongings, origin, ground);
  }

  get root(): THREE.Group { return this.b.root; }

  /** Call once everything stands. `scale` is pixels per metre of the contact shadows. */
  protected settle(area: readonly [number, number, number, number], scale: number): void {
    this.b.finish();
    // Nothing here is lit by the lamps of the flat, so nothing needs to be drawn into their shadows.
    this.b.root.traverse((object) => { object.castShadow = object.receiveShadow = false; });
    this.light.uContact.value = this.contactShadows(area, scale) ?? null;
    const [x0, z0, x1, z1] = area;
    this.light.uContactArea.value.set(x0 + this.origin[0], z0 + this.origin[2], x1 - x0, z1 - z0);
  }

  /** The city's electricity stops. */
  cutPower(): void { this.power = false; }

  /** Daylight and lamps of this moment. */
  relight(_day: DayLight): void {
    for (const material of this.glowing) material.emissiveIntensity = this.power ? material.userData.strength as number : 0;
  }

  /** Room for things in something that is not furniture, such as a car. */
  protected container(id: string, name: ThingName, at: Vec3, columns: number, rows: number): Shelving {
    const thing = this.add(new Shelving(id, name));
    thing.at = at;
    this.belongings.addStore(new Store(id, columns, rows));
    return thing;
  }

  /** A suitcase or a box that somebody left, with room for what is in it. The caller decides what of it stops people. */
  protected luggage(id: string, name: 'suitcase' | 'suitcase-stickers' | 'box' | 'crate', at: Vec3, turn = 0, scale = 1): void {
    const thing = this.container(id, name === 'box' ? 'box' : name === 'crate' ? 'crate' : 'suitcase', [at[0], at[1] + 0.3, at[2]], ...LUGGAGE_SIZE);
    this.b.owned({ thing }, () => { this.b.model(name, at, turn, { scale }); });
  }

  /** Shelves that stand open. */
  protected shelving(id: string, name: ThingName, at: Vec3, columns: number, rows: number, shelves: Shelf[], climate: Climate = 'room'): void {
    const thing = this.add(new Shelving(id, name));
    thing.at = at;
    this.storage(thing, columns, rows, shelves, climate);
  }

  /** Steel shelves against (x, z), looking toward `side`. With an id they can be searched. */
  protected rack(x: number, z: number, side: Side, id?: string): void {
    const { b } = this, [fx, fz] = TOWARD[side], along = [fz, -fx] as const, wide = SHELF_WIDE - 0.08, deep = SHELF_DEEP - 0.06;
    const turn = fx ? Math.PI / 2 : 0, box = b.boxOf('shelves', [x, 0, z], turn, SCALE);
    b.model('shelves', [x, 0, z], turn, { scale: SCALE, touch: false });
    b.solid(box[0], box[1]);
    if (!id) { b.touch(box[0], box[1]); return; }
    const shelf = ([y, clear]: readonly [number, number]): Shelf => ({
      corner: [x - (along[0] * wide) / 2 - (fx * deep) / 2, y, z - (along[1] * wide) / 2 - (fz * deep) / 2], across: [along[0] * wide, along[1] * wide], forward: [fx * deep, fz * deep], clear, part: null,
    });
    this.shelving(id, id.includes('-lost-') ? 'lostShelf' : 'shelf', [x, 1, z], 6, 2, BOARDS.map(shelf));
    // Prices along the edges, for things that are long gone.
    for (const [y] of BOARDS) for (const u of [-0.34, -0.1, 0.17, 0.36]) {
      const px = x + along[0] * u + fx * (SHELF_DEEP / 2 + 0.004), pz = z + along[1] * u + fz * (SHELF_DEEP / 2 + 0.004), hx = Math.abs(along[0]) * 0.03 + 0.002, hz = Math.abs(along[1]) * 0.03 + 0.002;
      b.box('cloth', u > 0.3 ? '#c9b23c' : '#e2dccb', [px - hx, y - 0.032, pz - hz], [px + hx, y - 0.006, pz + hz], { touch: false });
    }
  }

  /** Surface that shines while there is electricity. */
  protected shining(colour: string, strength: number): THREE.MeshStandardMaterial {
    const material = placeLit(new THREE.MeshStandardMaterial({ color: '#d8d6d0', emissive: colour, emissiveIntensity: strength, roughness: 0.5 }), this.light);
    material.userData.strength = strength;
    this.glowing.push(material);
    return material;
  }

  /** Lettering on a board, flat against a wall. `turn` 0 faces south, π north. */
  protected board(at: Vec3, turn: number, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, options: { glow?: number; pixels?: number; clear?: boolean } = {}): void {
    if (!Site.canDraw) return;
    const width = options.pixels ?? 512;
    const map = picture(width, Math.round((width * h) / w), (c) => draw(c, c.canvas.width, c.canvas.height));
    const material = placeLit(new THREE.MeshStandardMaterial({ map, roughness: 0.7, side: THREE.DoubleSide, transparent: options.clear ?? false, depthWrite: !options.clear }), this.light);
    if (options.glow) {
      Object.assign(material, { emissiveMap: map, emissive: new THREE.Color('#ffffff') });
      material.userData.strength = options.glow;
      this.glowing.push(material);
    }
    this.b.mesh(new THREE.PlaneGeometry(w, h), material, at, [0, turn, 0]);
  }

  override dispose(): void {
    super.dispose();
    for (const material of this.glowing) material.dispose();
    this.light.uContact.value?.dispose();
    this.light.bounce?.dispose();
  }
}

/** Text in the lettering of the city. */
export function letters(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, colour: string, options: { align?: CanvasTextAlign; weight?: number; fit?: number } = {}): void {
  c.fillStyle = colour;
  c.font = `${options.weight ?? 700} ${size}px Bahnschrift, "Arial Narrow", sans-serif`;
  c.textAlign = options.align ?? 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y, options.fit);
}
/** Rain, dust and rust over a board. */
export function weather(c: CanvasRenderingContext2D, w: number, h: number, amount: number, seed = 1): void {
  for (let i = 0; i < 260 * amount; i++) {
    const r = Math.abs(Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453) % 1, q = Math.abs(Math.sin(i * 39.346 + seed * 11.135) * 24634.6345) % 1;
    c.fillStyle = `rgb(${i % 3 ? '40 36 30' : '150 140 122'} / ${0.03 + 0.09 * q})`;
    c.fillRect(r * w, q * h - h * 0.1, 1 + q * w * 0.012, h * (0.05 + 0.4 * r));
  }
}
