import * as THREE from 'three';
import { LAYER, type Physics, type Vec3 } from '../../physics/Physics';
import { en } from '../../i18n/en';
import type { DayLight } from '../dayLight';
import { Builder, hollow, type Colour } from './Builder';
import { Frame, type Facing, type Finish } from './Frame';
import { Curtains, Flap, Hinge, Interactable, Lamp, Note, Openable, Reply, Slide, type NoteName, type ThingName, type Walker } from './interactables';
import { ROOMS, WINDOWS, lit, type Materials, type RoomLight, type RoomName } from './materials';
import { picture } from './textures';

/** Ninth floor. The street is at Y = 0. */
export const APARTMENT_ORIGIN: Vec3 = [-5.2, 29.4, 0];
/** Beside the bed, in apartment coordinates. */
export const START: Vec3 = [2.62, 0, 2.5];
const CEILING = 2.7;
const DOOR_TOP = 2.05;

const wood = (colour: Colour): Finish => ({ material: 'wood', colour });
const matte = (colour: Colour): Finish => ({ material: 'matte', colour });
const gloss = (colour: Colour): Finish => ({ material: 'gloss', colour });
const cloth = (colour: Colour): Finish => ({ material: 'cloth', colour });
const metal = (colour: Colour): Finish => ({ material: 'metal', colour });

const PAINT = { bedroom: '#8d9a97', living: '#cbc2ae', kitchen: '#d2cbb8', bathroom: '#d8d8d0', hall: '#b9a98f', trim: '#e4dfd3', outside: '#6f6a64' };
const OAK = '#b98d5e', PINE = '#d3ae7c', WALNUT = '#6d4a33', WHITE = '#dedbd2', CARCASS = '#e8e3d8', KITCHEN = '#5f7468';

interface Opening { from: number; to: number; y0: number; y1: number; }

/** The player's home: rooms, furniture, lamps, and everything that can be used. */
export class Apartment {
  readonly things: Interactable[] = [];
  readonly root: THREE.Group;
  private readonly b: Builder;
  private readonly sky = new THREE.DirectionalLight(0xffffff, 0);
  private readonly staleShadows = new Set<THREE.DirectionalLight | THREE.PointLight>();
  private readonly lamps: { lamp: Lamp; room: RoomName }[] = [];
  private readonly doors: { door: Hinge; rooms: [RoomName, RoomName] }[] = [];
  private readonly curtains: Partial<Record<keyof typeof WINDOWS, Curtains>> = {};
  private clockFace: { texture: THREE.CanvasTexture; context: CanvasRenderingContext2D; label: string } | null = null;

  constructor(physics: Physics, private readonly materials: Materials, private readonly light: RoomLight) {
    this.b = new Builder(physics, materials, APARTMENT_ORIGIN);
    this.shell();
    this.bedroom();
    this.living();
    this.kitchen();
    this.bathroom();
    this.hall();
    this.root = this.b.finish();
    this.addSky();
    this.light.uContact.value = this.contactShadows();
  }

  /** Moves doors and drawers. */
  update(seconds: number, player: Walker): void {
    for (const thing of this.things) {
      if (!thing.update(seconds, player)) continue;
      this.staleShadows.add(this.sky);
      for (const { lamp } of this.lamps) {
        const p = lamp.light.position;
        if (lamp.on && Math.hypot(p.x - thing.at[0], p.z - thing.at[2]) < 5.5) this.staleShadows.add(lamp.light);
      }
    }
  }

  /** Redraws one outdated shadow per frame, so a swinging door never causes a stutter. */
  refreshShadows(): void {
    const [next] = this.staleShadows;
    if (!next) return;
    this.staleShadows.delete(next);
    next.shadow.needsUpdate = true;
  }

  /** Sets daylight and the light that bounces between rooms. */
  relight(day: DayLight, time: string): void {
    const horizon = new THREE.Vector3(...day.horizon);
    const zenith = new THREE.Vector3(...day.zenith);
    const outside = horizon.clone().multiplyScalar(0.72).addScaledVector(zenith, 0.8);
    const through = (name: keyof typeof WINDOWS) => {
      const curtain = this.curtains[name];
      return curtain ? 0.2 + 0.8 * curtain.openness : 1;
    };
    const windows = (Object.keys(WINDOWS) as (keyof typeof WINDOWS)[]);
    windows.forEach((name, i) => this.light.uWindow.value[i]!.copy(outside).multiplyScalar(through(name) * 9));
    for (const curtain of Object.values(this.curtains)) curtain.glow(outside);
    this.sky.color.setRGB(outside.x, outside.y, outside.z);
    this.sky.intensity = 3.4;

    // Each room keeps some light of its own, then shares part of it through open doors.
    const own = Object.fromEntries(ROOMS.map((room) => [room, new THREE.Vector3(0.02, 0.023, 0.03)])) as Record<RoomName, THREE.Vector3>;
    for (const name of windows) {
      const { x, y } = WINDOWS[name];
      own[name].addScaledVector(outside, through(name) * (x[1] - x[0]) * (y[1] - y[0]) * 0.42);
    }
    for (const { lamp, room } of this.lamps) if (lamp.on) own[room].addScaledVector(new THREE.Vector3(1, 0.8, 0.6), lamp.power * 0.034);
    const total = Object.fromEntries(ROOMS.map((room) => [room, own[room].clone()])) as Record<RoomName, THREE.Vector3>;
    const share = (a: RoomName, b: RoomName, amount: number) => {
      total[a].addScaledVector(own[b], amount);
      total[b].addScaledVector(own[a], amount);
    };
    share('living', 'kitchen', 0.35);
    for (const { door, rooms } of this.doors) share(...rooms, 0.015 + 0.16 * door.openness);
    ROOMS.forEach((room, i) => this.light.uRoom.value[i]!.copy(total[room]));
    this.drawClock(time);
  }

  dispose(): void {
    this.root.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
      if (object instanceof THREE.Light) object.dispose();
    });
    this.light.uContact.value?.dispose();
  }

  // ---------------------------------------------------------------- helpers

  private add = <T extends Interactable>(thing: T): T => {
    if (this.things.some((other) => other.id === thing.id)) throw new Error(`Two things share the id ${thing.id}`);
    this.things.push(thing);
    return thing;
  };

  private frame(x: number, z: number, facing: Facing): Frame { return new Frame(this.b, x, z, facing, this.add); }

  /** Straight wall along X or Z. `t0` to `t1` is its thickness. Colours are for its lower and higher side. */
  private wall(along: 'x' | 'z', t0: number, t1: number, from: number, to: number, colours: [Colour | null, Colour | null], openings: Opening[] = []): void {
    const { b } = this;
    const place = (a: number, y: number, t: number): Vec3 => (along === 'x' ? [a, y, t] : [t, y, a]);
    const paint = { sides: { axis: (along === 'x' ? 2 : 0) as 0 | 2, negative: colours[0] ?? PAINT.outside, positive: colours[1] ?? PAINT.outside } };
    const piece = (a0: number, a1: number, y0: number, y1: number) => {
      if (a1 - a0 < 0.001 || y1 - y0 < 0.001) return;
      b.box('wall', PAINT.trim, place(a0, y0, t0), place(a1, y1, t1), paint);
    };
    let at = from;
    let floorFrom = from;
    const grounded: [number, number][] = [];
    for (const opening of openings) {
      piece(at, opening.from, 0, CEILING);
      piece(opening.from, opening.to, 0, opening.y0);
      piece(opening.from, opening.to, opening.y1, CEILING);
      at = opening.to;
      if (opening.y0 > 0) continue;
      grounded.push([floorFrom, opening.from]);
      floorFrom = opening.to;
      this.casing(along, t0, t1, opening);
    }
    piece(at, to, 0, CEILING);
    grounded.push([floorFrom, to]);
    for (const [a0, a1] of grounded) {
      if (a1 - a0 < 0.001) continue;
      b.solid(place(a0, 0, t0), place(a1, CEILING, t1));
      if (colours[0]) b.box('matte', PAINT.trim, place(a0, 0, t0 - 0.013), place(a1, 0.085, t0), { touch: false });
      if (colours[1]) b.box('matte', PAINT.trim, place(a0, 0, t1), place(a1, 0.085, t1 + 0.013), { touch: false });
    }
  }

  /** Painted frame around a doorway. */
  private casing(along: 'x' | 'z', t0: number, t1: number, { from, to, y1 }: Opening): void {
    const place = (a: number, y: number, t: number): Vec3 => (along === 'x' ? [a, y, t] : [t, y, a]);
    const face = 0.016, wide = 0.065;
    const strip = (a0: number, a1: number, y0: number, top: number) =>
      this.b.box('matte', PAINT.trim, place(a0, y0, t0 - face), place(a1, top, t1 + face), { round: 0.004 });
    strip(from - wide, from + 0.012, 0, y1 + wide);
    strip(to - 0.012, to + wide, 0, y1 + wide);
    strip(from + 0.012, to - 0.012, y1 - 0.012, y1 + wide);
  }

  /** Room door. The hinge is at `to`, clear of neighbouring doors; it swings away from whoever opens it. */
  private door(id: string, along: 'x' | 'z', middle: number, from: number, to: number, rooms: [RoomName, RoomName]): void {
    const place = (a: number, y: number, t: number): Vec3 => (along === 'x' ? [a, y, t] : [t, y, a]);
    const { b } = this;
    const a0 = from + 0.015, a1 = to - 0.015, top = DOOR_TOP - 0.016, half = 0.019;
    const owner: { thing?: Interactable } = {};
    const part = b.part(place(a1, 0, middle), owner, () => {
      const colour = '#d9d3c4';
      const slab = (u0: number, u1: number, y0: number, y1: number, t: number) =>
        b.box('matte', colour, place(u0, y0, middle - t), place(u1, y1, middle + t), { round: 0.003 });
      // Rails and stiles around two sunken panels.
      const w = 0.105;
      slab(a0, a0 + w, 0.008, top, half); slab(a1 - w, a1, 0.008, top, half);
      slab(a0 + w, a1 - w, 0.008, 0.2, half); slab(a0 + w, a1 - w, 0.92, 1.05, half); slab(a0 + w, a1 - w, top - w, top, half);
      slab(a0 + w, a1 - w, 0.2, 0.92, 0.008); slab(a0 + w, a1 - w, 1.05, top - w, 0.008);
      for (const side of [-1, 1]) {
        const t = (d: number) => middle + side * d;
        const bar = (u0: number, u1: number, y0: number, y1: number, d0: number, d1: number) => {
          const [p, q] = side > 0 ? [t(d0), t(d1)] : [t(d1), t(d0)];
          b.box('metal', '#a19a8c', place(u0, y0, p), place(u1, y1, q), { round: 0.005 });
        };
        bar(a0 + 0.03, a0 + 0.075, 0.9, 1.1, half, half + 0.006);
        bar(a0 + 0.045, a0 + 0.06, 1.0, 1.015, half, half + 0.05);
        bar(a0 + 0.045, a0 + 0.17, 0.998, 1.017, half + 0.04, half + 0.056);
      }
    });
    // Blocks walking wherever the leaf is.
    const centre = (a1 - a0) / 2;
    const p = place(-centre, top / 2, 0);
    const size = along === 'x' ? [centre, top / 2, half] : [half, top / 2, centre];
    b.physics.addBox([p[0] - size[0]!, 0, p[2] - size[2]!], [p[0] + size[0]!, top, p[2] + size[2]!], LAYER.walk, undefined, part.body);
    const leaf: readonly [number, number] = along === 'x' ? [a0 - a1, 0] : [0, a0 - a1];
    const door = new Hinge(id, 'door', { part, origin: b.origin, leaf, angle: 1.6, bothWays: true, pushes: true });
    owner.thing = this.add(door);
    this.doors.push({ door, rooms });
  }

  private window(name: keyof typeof WINDOWS): void {
    const { b } = this;
    const { x: [x0, x1], y: [y0, y1] } = WINDOWS[name];
    const frame = PAINT.trim, t = 0.05;
    const bar = (a0: number, a1: number, c0: number, c1: number) => b.box('gloss', frame, [a0, c0, -0.2], [a1, c1, -0.14], { round: 0.006 });
    bar(x0, x1, y0, y0 + t); bar(x0, x1, y1 - t, y1); bar(x0, x0 + t, y0 + t, y1 - t); bar(x1 - t, x1, y0 + t, y1 - t);
    const panes = Math.round((x1 - x0) / 0.8);
    for (let i = 1; i < panes; i++) {
      const x = x0 + ((x1 - x0) * i) / panes;
      bar(x - 0.03, x + 0.03, y0 + t, y1 - t);
    }
    b.box('glass', '#b9ccd2', [x0 + t, y0 + t, -0.172], [x1 - t, y1 - t, -0.168]);
    // Sill and plastered reveal.
    b.box('matte', frame, [x0 - 0.06, y0 - 0.03, -0.14], [x1 + 0.06, y0, 0.06], { round: 0.006 });
  }

  private hangCurtains(name: 'bedroom' | 'living', colour: Colour, drop: number, open: boolean): void {
    const { b } = this;
    const { x: [x0, x1], y: [, y1] } = WINDOWS[name];
    const left = x0 - 0.18, right = x1 + 0.18, top = y1 + 0.12, half = (right - left) / 2 + 0.02;
    b.tube('metal', '#4b4640', [(left + right) / 2, top + 0.012, 0.19], right - left + 0.2, 0.011, 0.011, { turn: [0, 0, Math.PI / 2], touch: false });
    for (const x of [left - 0.1, right + 0.1]) b.ball('metal', '#4b4640', [x, top + 0.012, 0.19], [0.022, 0.022, 0.022]);
    const owner: { thing?: Interactable } = {};
    const panels: THREE.Object3D[] = [];
    const height = top - drop;
    // Own material, because daylight shines through the cloth.
    const shared = this.materials.cloth as THREE.MeshStandardMaterial;
    const cloth = lit(new THREE.MeshStandardMaterial({ color: colour, map: shared.map, bumpMap: shared.bumpMap, bumpScale: 0.5, roughness: 1, vertexColors: true, side: THREE.DoubleSide }), this.light);
    const shine = cloth.onBeforeCompile;
    cloth.onBeforeCompile = (shader, renderer) => {
      shine(shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vColor.rgb;');
    };
    cloth.customProgramCacheKey = () => 'curtain';
    for (const side of [1, -1]) {
      const part = b.part([side > 0 ? left : right, drop, 0.19], owner, () => {
        const sheet = new THREE.PlaneGeometry(half, height, 72, 6);
        const p = sheet.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const u = p.getX(i) / half + 0.5;
          const fall = 0.5 - p.getY(i) / height;
          p.setZ(i, Math.sin(u * Math.PI * 17 + Math.sin(u * 9) * 0.8) * (0.022 + 0.014 * fall) + Math.sin(u * 23) * 0.006 * fall);
        }
        sheet.computeVertexNormals();
        b.shape('cloth', '#ffffff', sheet, [(side > 0 ? left : right) + (side * half) / 2, drop + height / 2, 0.19]);
      });
      for (const child of part.group.children) {
        if (!(child instanceof THREE.Mesh)) continue;
        child.material = cloth;
        // Less light reaches the depth of a fold.
        const at = child.geometry.getAttribute('position'), tint = child.geometry.getAttribute('color');
        for (let i = 0; i < at.count; i++) {
          const k = 0.35 + 0.65 * Math.min(1, Math.max(0, (at.getZ(i) + 0.036) / 0.072));
          tint.setXYZ(i, k, k, k);
        }
      }
      panels.push(part.group);
    }
    const curtains = new Curtains(`${name}-curtains`, panels, cloth, open);
    owner.thing = curtains;
    b.owned(owner, () => {
      b.touch([left, drop, 0.15], [left + half * 0.24, top, 0.23]);
      b.touch([right - half * 0.24, drop, 0.15], [right, top, 0.23]);
      curtains.cover = b.touch([left, drop, 0.15], [right, top, 0.23]);
    });
    curtains.at = [(x0 + x1) / 2, 1.5, 0];
    curtains.settle();
    this.curtains[name] = this.add(curtains);
  }

  private radiator(x0: number, x1: number): void {
    const { b } = this;
    for (let x = x0; x < x1 - 0.04; x += 0.062) b.box('gloss', '#e2dfd6', [x, 0.14, 0.05], [x + 0.05, 0.58, 0.13], { round: 0.02, touch: false });
    b.touch([x0, 0.14, 0.05], [x1, 0.58, 0.13]);
    b.tube('metal', '#c9c6bd', [x1 + 0.02, 0.1, 0.09], 0.2, 0.011, 0.011, { touch: false });
    b.solid([x0, 0, 0], [x1, 0.6, 0.14]);
  }

  /** Hanging lamp with its wall switch. */
  private ceilingLamp(room: RoomName, [x, y, z]: Vec3, power: number, on: boolean, style: 'drum' | 'globe', switches: { at: Vec3; facing: Facing }[]): void {
    const { b } = this;
    const shade = lit(new THREE.MeshStandardMaterial({ color: '#efe3cc', emissive: '#ffc78a', side: THREE.DoubleSide, roughness: 0.9 }), this.light);
    b.tube('matte', '#e9e4d8', [x, CEILING - 0.012, z], 0.024, 0.05, 0.05, { touch: false });
    if (style === 'drum') {
      b.tube('matte', '#2c2a28', [x, (CEILING + y) / 2, z], CEILING - y, 0.004, 0.004, { touch: false, segments: 6 });
      b.mesh(new THREE.CylinderGeometry(0.17, 0.23, 0.2, 40, 1, true), shade, [x, y, z]);
    } else {
      b.mesh(new THREE.SphereGeometry(0.13, 32, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.62, 1), shade, [x, CEILING - 0.022, z]);
    }
    const light = new THREE.PointLight('#ffd3a3', power, 8.5, 1.8);
    light.position.set(x, style === 'drum' ? y - 0.04 : CEILING - 0.16, z);
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.camera.near = 0.08;
    light.shadow.bias = -0.004;
    light.shadow.normalBias = 0.03;
    light.shadow.radius = 3;
    light.shadow.autoUpdate = false;
    b.root.add(light);
    const lamp = this.add(new Lamp(`${room}-light`, 'light', light, shade, power, on));
    lamp.at = [x, y, z];
    this.lamps.push({ lamp, room });
    for (const { at, facing } of switches) {
      const f = this.frame(at[0], at[2], facing);
      b.owned({ thing: lamp }, () => {
        f.box(gloss('#ece8dd'), [-0.042, at[1] - 0.042, 0], [0.042, at[1] + 0.042, 0.009], { round: 0.004 });
        f.box(gloss('#f6f3ea'), [-0.02, at[1] - 0.028, 0.009], [0.02, at[1] + 0.028, 0.014], { round: 0.003 });
        f.b.touch(...this.around(at, 0.075));
      });
    }
  }

  private around([x, y, z]: Vec3, r: number): [Vec3, Vec3] { return [[x - r, y - r, z - r], [x + r, y + r, z + r]]; }

  private static canDraw = typeof document !== 'undefined';

  private printed(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void, roughness = 0.9): THREE.MeshStandardMaterial {
    const map = Apartment.canDraw ? picture(width, height, draw) : null;
    return lit(new THREE.MeshStandardMaterial({ map, roughness, side: THREE.DoubleSide }), this.light);
  }

  /** Sheet of paper that can be read. */
  private paper(id: string, name: ThingName, note: NoteName, at: Vec3, turn: Vec3, w: number, h: number, colour = '#e9e3d2'): void {
    const { b } = this;
    const material = this.printed(256, Math.round((256 * h) / w), (c) => {
      const { width, height } = c.canvas;
      c.fillStyle = colour;
      c.fillRect(0, 0, width, height);
      c.fillStyle = '#3a3733';
      c.fillRect(24, 26, width * 0.55, 13);
      // Lines too small to read from a distance. The real text appears when it is picked up.
      c.fillStyle = 'rgb(58 55 51 / 0.55)';
      for (let y = 62, i = 0; y < height - 30; y += 15, i++) if (i % 5 !== 3) c.fillRect(24, y, (width - 48) * (0.6 + 0.4 * Math.abs(Math.sin(i * 2.7))), 4);
    });
    b.mesh(new THREE.PlaneGeometry(w, h), material, at, turn);
    const thing = this.add(new Note(id, name, note));
    thing.at = at;
    b.owned({ thing }, () => b.touch(...this.around(at, Math.max(w, h) * 0.55)));
  }

  /** Framed print on a wall. */
  private print(at: Vec3, facing: Facing, w: number, h: number, frame: Colour, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): void {
    const f = this.frame(at[0], at[2], facing);
    f.box(wood(frame), [-w / 2 - 0.02, at[1] - h / 2 - 0.02, 0], [w / 2 + 0.02, at[1] + h / 2 + 0.02, 0.022], { round: 0.004 });
    const turn = { south: 0, north: Math.PI, east: Math.PI / 2, west: -Math.PI / 2 }[facing];
    const material = this.printed(512, Math.round((512 * h) / w), (c) => draw(c, c.canvas.width, c.canvas.height), 0.5);
    this.b.mesh(new THREE.PlaneGeometry(w, h), material, f.at(0, at[1], 0.0235), [0, turn, 0]);
  }

  private books(f: Frame, u0: number, u1: number, y: number, w0: number, seed: number): void {
    const colours = ['#7b3b32', '#2f4a55', '#c2a35d', '#55603f', '#d6cdb9', '#38343c', '#9c6b45', '#6c7f86', '#a8453a', '#e0d8c5'];
    let u = u0, i = seed;
    while (u < u1 - 0.05) {
      i++;
      const r = (Math.sin(i * 91.7) + 1) / 2;
      const thick = 0.016 + r * 0.032, high = 0.17 + ((i * 37) % 10) * 0.009, deep = 0.12 + ((i * 53) % 7) * 0.009;
      f.box(matte(colours[(i * 7) % colours.length]!), [u, y, w0], [u + thick, y + high, w0 + deep], { round: 0.003, touch: false });
      u += thick + 0.0015;
      if (i % 9 === 0) u += 0.07;
    }
  }

  private pillow(centre: Vec3, size: Vec3, colour: Colour, turn: Vec3 = [0, 0, 0]): void {
    const shape = new THREE.SphereGeometry(1, 28, 18);
    const p = shape.getAttribute('position');
    // A ball squeezed toward a box looks like a stuffed cushion.
    for (let i = 0; i < p.count; i++) {
      const soft = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.45);
      p.setXYZ(i, soft(p.getX(i)) * size[0] / 2, p.getY(i) * size[1] / 2, soft(p.getZ(i)) * size[2] / 2);
    }
    shape.computeVertexNormals();
    this.b.shape('cloth', colour, shape, centre, turn);
  }

  private tin(x: number, y: number, z: number, colour: Colour, h = 0.11): void {
    this.b.tube('metal', '#b9b8b2', [x, y + h / 2, z], h, 0.037, 0.037, { touch: false });
    this.b.tube('matte', colour, [x, y + h / 2, z], h - 0.018, 0.0376, 0.0376, { touch: false });
  }

  private bottle(x: number, y: number, z: number, colour: Colour, h = 0.24, r = 0.034): void {
    this.b.tube('gloss', colour, [x, y + h * 0.35, z], h * 0.7, r, r, { touch: false });
    this.b.tube('gloss', colour, [x, y + h * 0.77, z], h * 0.14, r * 0.4, r, { touch: false });
    this.b.tube('matte', '#dcdad2', [x, y + h * 0.92, z], h * 0.16, r * 0.42, r * 0.42, { touch: false });
  }

  private mug(x: number, y: number, z: number, colour: Colour): void {
    this.b.tube('gloss', colour, [x, y + 0.045, z], 0.09, 0.04, 0.037, { open: true, touch: false });
    this.b.tube('gloss', colour, [x, y + 0.004, z], 0.008, 0.037, 0.037, { touch: false });
    this.b.tube('matte', '#2b1a12', [x, y + 0.05, z], 0.002, 0.038, 0.038, { touch: false });
    this.b.shape('gloss', colour, new THREE.TorusGeometry(0.025, 0.006, 8, 16), [x + 0.045, y + 0.046, z]);
  }

  private plant(x: number, z: number, size: number): void {
    const { b } = this;
    b.tube('matte', '#a45f3f', [x, 0.16 * size, z], 0.32 * size, 0.17 * size, 0.12 * size);
    b.tube('matte', '#2c211a', [x, 0.31 * size, z], 0.02, 0.155 * size, 0.155 * size, { touch: false });
    for (let i = 0; i < 26; i++) {
      const angle = i * 2.399, up = 0.35 + (i / 26) * 0.95, spread = 0.12 + 0.26 * Math.sin((i / 26) * Math.PI);
      const px = x + Math.cos(angle) * spread * size, pz = z + Math.sin(angle) * spread * size, py = (0.3 + up * 0.75) * size;
      // Nobody has watered it lately.
      const colour = ['#4c6236', '#5c6f3a', '#7b7a3d', '#8d7440'][i % 4]!;
      b.ball('matte', colour, [px, py, pz], [0.15 * size, 0.006, 0.055 * size], [0, -angle, -0.35 - 0.45 * (1 - i / 26)]);
      const stem = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0), new THREE.Vector3((px - x) * 0.3, (py - 0.31 * size) * 0.6, (pz - z) * 0.3), new THREE.Vector3(px - x, py - 0.31 * size, pz - z),
      ]), 8, 0.005, 5);
      b.shape('matte', '#5a5b33', stem, [x, 0.31 * size, z]);
    }
    b.solid([x - 0.17 * size, 0, z - 0.17 * size], [x + 0.17 * size, 1, z + 0.17 * size]);
  }

  private chair(x: number, z: number, turn: number, colour: Colour): void {
    const { b } = this;
    const c = Math.cos(turn), s = Math.sin(turn);
    const at = (dx: number, y: number, dz: number): Vec3 => [x + dx * c + dz * s, y, z - dx * s + dz * c];
    const part = (dx: number, y: number, dz: number, w: number, h: number, d: number) => {
      const p = at(dx, y, dz);
      b.box('wood', colour, [p[0] - w / 2, p[1] - h / 2, p[2] - d / 2], [p[0] + w / 2, p[1] + h / 2, p[2] + d / 2], { round: 0.008, turn: [0, turn, 0], touch: false });
    };
    part(0, 0.45, 0, 0.42, 0.03, 0.42);
    for (const dx of [-0.18, 0.18]) {
      part(dx, 0.215, -0.18, 0.035, 0.43, 0.035);
      part(dx, 0.45, 0.19, 0.035, 0.9, 0.035);
    }
    for (const y of [0.62, 0.74, 0.86]) part(0, y, 0.19, 0.34, 0.055, 0.018);
    b.touch([x - 0.2, 0, z - 0.2], [x + 0.2, 0.47, z + 0.2]);
    b.solid([x - 0.2, 0, z - 0.2], [x + 0.2, 0.9, z + 0.2]);
  }

  // ---------------------------------------------------------------- rooms

  private shell(): void {
    const { b } = this;
    const floor = (material: 'boards' | 'tile', colour: Colour, x0: number, x1: number, z0: number, z1: number) =>
      b.box(material, colour, [x0, -0.2, z0], [x1, 0, z1], { grain: 0 });
    floor('boards', '#e9dcc8', 0, 7.95, 0, 4.25);
    floor('tile', '#9c9a90', 7.95, 10.4, 0, 4.25);
    floor('tile', '#7f8c8b', 0, 2.65, 4.25, 7);
    floor('boards', '#e9dcc8', 2.65, 10.4, 4.25, 5.95);
    b.box('wood', WALNUT, [7.92, 0, 1.6], [7.98, 0.006, 3.6], { grain: 2 });
    b.solid([-0.3, -0.2, -0.3], [10.7, 0, 7.2]);
    b.footprints.length = 0; // The floor itself casts no contact shadow.
    b.box('wall', '#dcd8ce', [-0.3, CEILING, -0.3], [10.7, CEILING + 0.2, 7.2]);

    const hole = ({ x, y }: (typeof WINDOWS)[keyof typeof WINDOWS]): Opening => ({ from: x[0], to: x[1], y0: y[0], y1: y[1] });
    this.wall('x', -0.3, 0, -0.3, 3.85, [null, PAINT.bedroom], [hole(WINDOWS.bedroom)]);
    this.wall('x', -0.3, 0, 3.85, 7.95, [null, PAINT.living], [hole(WINDOWS.living)]);
    this.wall('x', -0.3, 0, 7.95, 10.7, [null, PAINT.kitchen], [hole(WINDOWS.kitchen)]);
    for (const name of Object.keys(WINDOWS) as (keyof typeof WINDOWS)[]) this.window(name);

    this.wall('z', -0.2, 0, 0, 4.25, [null, PAINT.bedroom]);
    this.wall('z', -0.2, 0, 4.25, 7.1, [null, PAINT.bathroom]);
    this.wall('z', 3.8, 3.9, 0, 4.2, [PAINT.bedroom, PAINT.living]);
    this.wall('z', 7.9, 8, 0, 4.2, [PAINT.living, PAINT.kitchen], [{ from: 1.6, to: 3.6, y0: 0, y1: 2.25 }]);
    this.wall('z', 10.4, 10.6, 0, 4.25, [PAINT.kitchen, null]);
    this.wall('z', 10.4, 10.6, 4.25, 6, [PAINT.hall, null], [{ from: 4.62, to: 5.54, y0: 0, y1: DOOR_TOP }]);
    this.wall('x', 4.2, 4.3, -0.15, 2.65, [PAINT.bedroom, PAINT.bathroom]);
    this.wall('x', 4.2, 4.3, 2.65, 3.85, [PAINT.bedroom, PAINT.hall], [{ from: 2.82, to: 3.67, y0: 0, y1: DOOR_TOP }]);
    this.wall('x', 4.2, 4.3, 3.85, 7.95, [PAINT.living, PAINT.hall], [{ from: 5.2, to: 6.05, y0: 0, y1: DOOR_TOP }]);
    this.wall('x', 4.2, 4.3, 7.95, 10.55, [PAINT.kitchen, PAINT.hall]);
    this.wall('z', 2.6, 2.7, 4.3, 7.1, [PAINT.bathroom, PAINT.hall], [{ from: 4.75, to: 5.55, y0: 0, y1: DOOR_TOP }]);
    this.wall('x', 5.9, 6, 2.7, 10.6, [PAINT.hall, null]);
    this.wall('x', 7, 7.1, 0, 2.6, [PAINT.bathroom, null]);

    this.door('bedroom-door', 'x', 4.25, 2.82, 3.67, ['bedroom', 'hall']);
    this.door('living-door', 'x', 4.25, 5.2, 6.05, ['living', 'hall']);
    this.door('bathroom-door', 'z', 2.65, 4.75, 5.55, ['bathroom', 'hall']);
  }

  private bedroom(): void {
    const { b } = this;
    // Bed, head against the west wall.
    b.box('wood', WALNUT, [0.02, 0, 1.56], [0.08, 0.98, 3.04], { round: 0.012, grain: 2 });
    b.box('wood', WALNUT, [0.08, 0.16, 1.58], [2.12, 0.32, 3.02], { round: 0.01 });
    for (const x of [0.18, 2.03]) for (const z of [1.63, 2.93]) b.box('wood', WALNUT, [x, 0, z], [x + 0.055, 0.16, z + 0.055]);
    b.box('cloth', '#ded9cd', [0.09, 0.32, 1.61], [2.09, 0.52, 2.99], { round: 0.06 });
    this.pillow([0.36, 0.59, 1.98], [0.42, 0.17, 0.62], '#d9d6cc', [0, 0.06, 0.14]);
    this.pillow([0.38, 0.6, 2.66], [0.42, 0.18, 0.62], '#d3d0c6', [0, -0.12, 0.18]);
    // The duvet was thrown back on the side you got out of.
    const duvet = new THREE.PlaneGeometry(1.36, 1.62, 60, 60);
    const p = duvet.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 1.36 + 0.5, v = p.getY(i) / 1.62 + 0.5;
      const over = Math.max(0, Math.abs(v - 0.5) * 1.62 - 0.7);
      const thrown = Math.max(0, 1 - Math.hypot(u, (v - 0.08) * 1.15) / 0.62);
      const folds = Math.sin(u * 17 + v * 8 + Math.sin(v * 11) * 1.4) * 0.012 + Math.sin(u * 6 - v * 19) * 0.011;
      p.setXYZ(i, p.getX(i) + thrown * 0.24, p.getY(i) * (over > 0 ? 0.955 : 1), 0.055 + folds + thrown * 0.13 - over * 2.3);
    }
    duvet.computeVertexNormals();
    b.shape('cloth', '#6f8390', duvet, [1.36, 0.52, 2.3], [-Math.PI / 2, 0, 0]);
    b.touch([0.09, 0.3, 1.58], [2.12, 0.62, 3.02]);
    b.solid([0, 0, 1.56], [2.12, 0.6, 3.04]);

    // Bedside table with lamp, clock and postcard.
    const n = this.frame(0.02, 1.02, 'east');
    n.carcass(wood(WALNUT), [0, 0.12], [0.46, 0.5], 0.4);
    for (const u of [0.02, 0.4]) for (const w of [0.02, 0.34]) n.box(wood(WALNUT), [u, 0, w], [u + 0.04, 0.12, w + 0.04]);
    n.solid([0, 0, 0], [0.46, 0.5, 0.42]);
    n.drawer('bedside-drawer', wood(WALNUT), wood(PINE), [0.02, 0.3], [0.44, 0.48], 0.4, {
      travel: 0.26, contents: (y) => {
        n.box(matte('#b0423a'), [0.1, y, 0.22], [0.19, y + 0.022, 0.35], { round: 0.004 });
        n.box(matte('#e6e2d6'), [0.25, y, 0.18], [0.35, y + 0.012, 0.32]);
      },
    });
    this.books(n, 0.05, 0.3, 0.14, 0.14, 4);
    b.tube('gloss', '#7f9390', [0.17, 0.515, 1.16], 0.03, 0.06, 0.065, { touch: false });
    b.ball('gloss', '#7f9390', [0.17, 0.6, 1.16], [0.055, 0.075, 0.055]);
    const shade = lit(new THREE.MeshStandardMaterial({ color: '#e8d9bd', emissive: '#ffb873', side: THREE.DoubleSide, roughness: 0.95 }), this.light);
    b.mesh(new THREE.CylinderGeometry(0.075, 0.12, 0.16, 32, 1, true), shade, [0.17, 0.76, 1.16]);
    const glow = new THREE.PointLight('#ffb978', 1, 3, 1.7);
    glow.position.set(0.17, 0.79, 1.16);
    b.root.add(glow);
    const lamp = this.add(new Lamp('bedside-lamp', 'lamp', glow, shade, 1.5, false));
    lamp.at = [0.17, 0.7, 1.16];
    this.lamps.push({ lamp, room: 'bedroom' });
    b.owned({ thing: lamp }, () => b.touch([0.05, 0.5, 1.04], [0.29, 0.85, 1.28]));
    this.alarmClock([0.32, 0.545, 1.37]);
    this.paper('postcard', 'postcard', 'postcard', [0.3, 0.503, 1.2], [-Math.PI / 2, 0, 0.5], 0.09, 0.13, '#d8cfb8');

    // Wardrobe with two sliding doors.
    const w = this.frame(3.8, 0.42, 'west');
    w.carcass(wood(OAK), [0, 0], [1.9, 2.2], 0.58, [1.85]);
    w.box(wood(OAK), [0.94, 0.018, 0.012], [0.958, 1.85, 0.55]);
    w.solid([0, 0, 0], [1.9, 2.2, 0.63]);
    b.tube('metal', '#8c8c88', [3.5, 1.72, 1.37], 1.84, 0.012, 0.012, { turn: [Math.PI / 2, 0, 0], touch: false });
    ['#39424d', '#7a5a45', '#8e9b8c', '#4d3c42', '#c9bea6', '#2f3a35', '#76808a', '#a5684a'].forEach((colour, i) => {
      const u = 0.12 + i * 0.105 + (i > 4 ? 0.38 : 0), long = 0.72 + ((i * 29) % 5) * 0.08;
      w.box(cloth(colour), [u, 1.62 - long, 0.08], [u + 0.055, 1.62, 0.5], { round: 0.025, touch: false });
      w.box(metal('#77736b'), [u + 0.024, 1.6, 0.27], [u + 0.03, 1.74, 0.276], { touch: false });
    });
    w.box(matte('#9b7a52'), [1.1, 1.867, 0.1], [1.6, 2.08, 0.46], { round: 0.004 });
    w.box(matte('#38414c'), [0.2, 0.018, 0.12], [0.52, 0.12, 0.42], { round: 0.03 });
    const slide = (id: string, u0: number, u1: number, d: number, travel: number) => w.mover([u0, 0, d], () => {
      w.box(wood(PINE), [u0, 0.03, d], [u1, 2.17, d + 0.018], { grain: 1, round: 0.003 });
      const h = travel > 0 ? u0 + 0.05 : u1 - 0.05;
      w.box(wood(WALNUT), [h - 0.012, 0.95, d + 0.018], [h + 0.012, 1.2, d + 0.022]);
    }, (part) => {
      const [x, z] = w.direction(travel, 0);
      return new Slide(id, 'wardrobe', part, b.origin, [x, 0, z]);
    });
    slide('wardrobe-left', 0.01, 0.96, 0.584, 0.93);
    slide('wardrobe-right', 0.94, 1.89, 0.606, -0.93);

    // Chest of drawers on the south wall.
    const d = this.frame(0.45, 4.2, 'north');
    d.carcass(wood(OAK), [0, 0.08], [1.1, 0.84], 0.44);
    d.box(wood(OAK), [-0.015, 0.84, 0], [1.115, 0.865, 0.475], { round: 0.006 });
    for (const u of [0.02, 1.03]) for (const q of [0.02, 0.38]) d.box(wood(WALNUT), [u, 0, q], [u + 0.05, 0.08, q + 0.05]);
    d.solid([0, 0, 0], [1.1, 0.87, 0.46]);
    [0, 1, 2].forEach((i) => d.drawer(`dresser-drawer-${i + 1}`, wood(OAK), wood(PINE), [0.02, 0.1 + i * 0.242], [1.08, 0.34 + i * 0.242], 0.44, {
      contents: (y) => {
        const shades = [['#4a5561', '#7d8a86'], ['#a59a84', '#5d4a45'], ['#d8d4c8', '#97a4a8']][i]!;
        shades.forEach((colour, k) => {
          d.box(cloth(colour), [0.08 + k * 0.45, y, 0.14], [0.44 + k * 0.45, y + 0.06, 0.38], { round: 0.025, touch: false });
          d.box(cloth(shades[1 - k]!), [0.1 + k * 0.45, y + 0.058, 0.15], [0.42 + k * 0.45, y + 0.105, 0.37], { round: 0.022, touch: false });
        });
      },
    }));
    b.tube('gloss', '#c9c2b2', [0.72, 0.95, 4.02], 0.17, 0.03, 0.055, { touch: false });
    d.box(matte('#2d2b2a'), [0.75, 0.866, 0.16], [0.98, 0.885, 0.32], { round: 0.004 });

    // Laundry on a basket nobody emptied.
    b.tube('cloth', '#b79d78', [0.36, 0.25, 0.42], 0.5, 0.23, 0.18, { open: true });
    b.ball('cloth', '#5d6f7c', [0.33, 0.47, 0.4], [0.17, 0.1, 0.15], [0.2, 0.4, 0.1]);
    b.ball('cloth', '#b9b2a2', [0.42, 0.5, 0.49], [0.12, 0.09, 0.13], [0.5, 1, 0.3]);
    b.solid([0.13, 0, 0.19], [0.59, 0.5, 0.65]);

    b.box('cloth', '#8a5b48', [2.2, 0.001, 1.75], [2.95, 0.014, 3.15], { round: 0.006, touch: false });
    this.radiator(1.25, 2.55);
    this.hangCurtains('bedroom', '#7c5c50', 0.05, false);
    this.print([0, 1.72, 2.3], 'east', 0.84, 0.56, WALNUT, (c, cw, ch) => {
      // A quiet coast.
      const sky = c.createLinearGradient(0, 0, 0, ch * 0.6);
      sky.addColorStop(0, '#9fb0b3'); sky.addColorStop(1, '#e2d3ba');
      c.fillStyle = sky; c.fillRect(0, 0, cw, ch);
      c.fillStyle = '#4e6a72'; c.fillRect(0, ch * 0.58, cw, ch * 0.42);
      c.fillStyle = '#d9c9a5'; c.beginPath(); c.moveTo(0, ch); c.lineTo(0, ch * 0.86); c.quadraticCurveTo(cw * 0.5, ch * 0.7, cw, ch * 0.92); c.lineTo(cw, ch); c.fill();
      c.fillStyle = '#39474a'; c.beginPath(); c.moveTo(cw * 0.62, ch * 0.585); c.lineTo(cw * 0.75, ch * 0.45); c.lineTo(cw * 0.9, ch * 0.5); c.lineTo(cw, ch * 0.44); c.lineTo(cw, ch * 0.585); c.fill();
    });
    this.ceilingLamp('bedroom', [1.9, 2.3, 2.2], 7, false, 'drum', [{ at: [2.62, 1.12, 4.2], facing: 'north' }]);
  }

  private alarmClock([x, y, z]: Vec3): void {
    const { b } = this;
    b.box('gloss', '#24262a', [x - 0.03, y - 0.04, z - 0.075], [x + 0.03, y + 0.04, z + 0.075], { round: 0.012, turn: [0, 0.25, 0], touch: false });
    if (!Apartment.canDraw) return;
    const texture = picture(256, 128, () => {});
    this.clockFace = { texture, context: (texture.image as HTMLCanvasElement).getContext('2d')!, label: '' };
    const face = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    const mesh = b.mesh(new THREE.PlaneGeometry(0.115, 0.055), face, [x + 0.0303, y, z - 0.0078], [0, Math.PI / 2 + 0.25, 0]);
    mesh.receiveShadow = false;
  }

  private drawClock(label: string): void {
    const face = this.clockFace;
    if (!face || face.label === label) return;
    face.label = label;
    const c = face.context;
    c.fillStyle = '#0c0808';
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = '#e8653a';
    c.font = '600 92px Bahnschrift, "Arial Narrow", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, 128, 70);
    face.texture.needsUpdate = true;
  }

  private living(): void {
    const { b } = this;
    // Rug
    const rug = this.printed(512, 384, (c) => {
      c.fillStyle = '#8c4a3a'; c.fillRect(0, 0, 512, 384);
      c.strokeStyle = '#d9c39b'; c.lineWidth = 7; c.strokeRect(20, 20, 472, 344);
      c.strokeStyle = '#2f3f4a'; c.lineWidth = 12; c.strokeRect(38, 38, 436, 308);
      for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) {
        c.save(); c.translate(92 + i * 55, 84 + j * 54); c.rotate(Math.PI / 4);
        c.fillStyle = (i + j) % 2 ? '#d9c39b' : '#2f3f4a'; c.fillRect(-13, -13, 26, 26);
        c.fillStyle = '#8c4a3a'; c.fillRect(-6, -6, 12, 12); c.restore();
      }
      // Pile and wear.
      const pixels = c.getImageData(0, 0, 512, 384);
      for (let i = 0; i < pixels.data.length; i += 4) {
        const k = 0.8 + Math.random() * 0.24;
        for (let j = 0; j < 3; j++) pixels.data[i + j]! *= k;
      }
      c.putImageData(pixels, 0, 0);
    }, 1);
    b.mesh(new THREE.PlaneGeometry(2.5, 1.8), rug, [5.75, 0.008, 2.05], [-Math.PI / 2, 0, 0]);

    // Sofa under the window, facing the television.
    const s = this.frame(4.72, 0.32, 'south');
    const fabric = '#5b6b62';
    s.box(cloth(fabric), [0, 0.12, 0], [2.1, 0.32, 0.88], { round: 0.03 });
    s.box(cloth(fabric), [0, 0.3, 0], [2.1, 0.76, 0.22], { round: 0.07 });
    s.box(cloth(fabric), [0, 0.12, 0.02], [0.2, 0.6, 0.9], { round: 0.07 });
    s.box(cloth(fabric), [1.9, 0.12, 0.02], [2.1, 0.6, 0.9], { round: 0.07 });
    for (const u of [0.2, 1.05]) {
      s.box(cloth('#64756b'), [u + 0.005, 0.31, 0.2], [u + 0.845, 0.47, 0.9], { round: 0.055 });
      s.box(cloth('#64756b'), [u + 0.01, 0.46, 0.17], [u + 0.84, 0.84, 0.36], { round: 0.075, turn: [-0.14, 0, 0] });
    }
    for (const u of [0.06, 1.98]) for (const q of [0.06, 0.78]) s.box(wood(WALNUT), [u, 0, q], [u + 0.05, 0.12, q + 0.05]);
    this.pillow([5.12, 0.62, 0.78], [0.42, 0.16, 0.4], '#b8773f', [1.15, 0.25, 0]);
    this.pillow([6.42, 0.62, 0.77], [0.4, 0.15, 0.4], '#c9bfa8', [1.2, -0.3, 0.1]);
    // Blanket over the arm, from sleeping here.
    b.box('cloth', '#93836d', [6.59, 0.585, 0.42], [6.86, 0.63, 1.1], { round: 0.02 });
    b.box('cloth', '#93836d', [6.815, 0.24, 0.42], [6.85, 0.62, 1.1], { round: 0.015 });
    s.solid([0, 0, 0], [2.1, 0.8, 0.92]);

    // Coffee table with what was left on it.
    const t = this.frame(5.2, 1.72, 'south');
    t.box(wood(OAK), [0, 0.37, 0], [1.1, 0.405, 0.56], { round: 0.01 });
    t.box(wood(OAK), [0.05, 0.14, 0.05], [1.05, 0.16, 0.51]);
    for (const u of [0.04, 1.01]) for (const q of [0.04, 0.47]) t.box(wood(OAK), [u, 0, q], [u + 0.05, 0.37, q + 0.05], { round: 0.006 });
    t.solid([0, 0, 0], [1.1, 0.41, 0.56]);
    this.mug(5.42, 0.405, 1.9, '#b5533c');
    this.mug(5.9, 0.405, 2.14, '#dcd7ca');
    t.box(matte('#30333a'), [0.84, 0.405, 0.1], [0.885, 0.42, 0.27], { round: 0.006 });
    t.box(matte('#c9b27a'), [0.1, 0.16, 0.15], [0.33, 0.185, 0.42]);
    t.box(matte('#8f3f35'), [0.12, 0.185, 0.16], [0.31, 0.205, 0.4]);
    this.paper('leaflet', 'leaflet', 'leaflet', [5.66, 0.408, 1.98], [-Math.PI / 2, 0, -0.2], 0.15, 0.21, '#d7dfdc');

    // Bookshelf on the west wall.
    const k = this.frame(3.9, 1.5, 'east');
    const levels = [0.4, 0.76, 1.1, 1.44];
    k.carcass(wood(PINE), [0, 0], [1.3, 1.85], 0.27, levels);
    k.solid([0, 0, 0], [1.3, 1.85, 0.28]);
    this.books(k, 0.03, 0.8, 0.02, 0.04, 1);
    this.books(k, 0.03, 1.24, 0.417, 0.04, 20);
    this.books(k, 0.4, 1.24, 0.777, 0.04, 44);
    this.books(k, 0.03, 0.66, 1.117, 0.04, 61);
    this.books(k, 0.75, 1.24, 1.457, 0.04, 85);
    k.box(matte('#a88d62'), [0.86, 0.02, 0.05], [1.24, 0.26, 0.25], { round: 0.006 });
    b.tube('gloss', '#50707a', [4.03, 0.86, 1.68], 0.17, 0.035, 0.06, { touch: false });
    b.ball('gloss', '#c4b89c', [4.03, 1.19, 2.42], [0.07, 0.07, 0.07]);
    b.tube('matte', '#a45f3f', [4.03, 1.51, 1.74], 0.1, 0.055, 0.04, { touch: false });
    for (let i = 0; i < 9; i++) b.ball('matte', '#66703c', [4.03 + Math.cos(i * 2.4) * 0.05, 1.6 + (i % 3) * 0.025, 1.74 + Math.sin(i * 2.4) * 0.05], [0.05, 0.006, 0.018], [0, -i * 2.4, 0.5]);

    // Television on a low cabinet. The broadcast comes with the opening (phase 8).
    const v = this.frame(6.3, 4.2, 'north');
    v.carcass(wood(WALNUT), [0, 0.1], [1.5, 0.48], 0.4);
    v.box(wood(WALNUT), [0.741, 0.118, 0.012], [0.759, 0.462, 0.4]);
    for (const u of [0.05, 1.4]) for (const q of [0.05, 0.31]) v.box(metal('#3a3835'), [u, 0, q], [u + 0.04, 0.1, q + 0.04]);
    v.solid([0, 0, 0], [1.5, 0.5, 0.42]);
    v.drawer('tv-drawer-1', wood(WALNUT), wood(PINE), [0.02, 0.12], [0.745, 0.46], 0.4, {
      contents: (y) => {
        for (let i = 0; i < 9; i++) v.box(matte(['#38343c', '#7b3b32', '#2f4a55', '#c2a35d'][i % 4]!), [0.08 + i * 0.016, y, 0.15], [0.094 + i * 0.016, y + 0.19, 0.29], { touch: false });
      },
    });
    v.drawer('tv-drawer-2', wood(WALNUT), wood(PINE), [0.755, 0.12], [1.48, 0.46], 0.4, {
      contents: (y) => {
        v.box(matte('#2a2c30'), [0.85, y, 0.14], [1.1, y + 0.05, 0.34], { round: 0.006 });
        for (let i = 0; i < 4; i++) b.tube('metal', i % 2 ? '#b8862f' : '#2b2b2b', v.at(1.2 + i * 0.03, y + 0.008, 0.25), 0.05, 0.007, 0.007, { turn: [Math.PI / 2, 0, 0.4 * i], touch: false });
      },
    });
    v.box(gloss('#15171a'), [0.2, 0.55, 0.16], [1.3, 1.19, 0.2], { round: 0.008 });
    v.box(gloss('#07090b'), [0.215, 0.572, 0.2], [1.285, 1.175, 0.202], { touch: false });
    v.box(matte('#1b1c1f'), [0.55, 0.48, 0.1], [0.95, 0.492, 0.28], { round: 0.005 });
    v.box(matte('#1b1c1f'), [0.7, 0.49, 0.16], [0.8, 0.6, 0.18]);

    this.plant(7.5, 0.5, 1);
    this.radiator(4.9, 6.9);
    this.hangCurtains('living', '#b3a588', 0.36, true);
    this.print([3.9, 1.6, 3.5], 'east', 0.5, 0.7, '#2f2b28', (c, cw, ch) => {
      c.fillStyle = '#e6dcc6'; c.fillRect(0, 0, cw, ch);
      c.fillStyle = '#b5533c'; c.beginPath(); c.arc(cw * 0.6, ch * 0.32, cw * 0.2, 0, 7); c.fill();
      c.fillStyle = '#2f4a55'; c.beginPath(); c.moveTo(0, ch * 0.8); c.lineTo(cw * 0.45, ch * 0.42); c.lineTo(cw, ch * 0.75); c.lineTo(cw, ch); c.lineTo(0, ch); c.fill();
      c.fillStyle = '#c2a35d'; c.beginPath(); c.moveTo(0, ch); c.lineTo(0, ch * 0.88); c.lineTo(cw, ch * 0.7); c.lineTo(cw, ch); c.fill();
    });
    this.ceilingLamp('living', [5.75, 2.25, 2.1], 9, false, 'drum', [{ at: [5.02, 1.12, 4.2], facing: 'north' }]);
  }

  private kitchen(): void {
    const { b } = this;
    const door = matte(KITCHEN), inside = matte(CARCASS), top = '#8a7558';
    // Run along the window wall.
    const n = this.frame(8, 0, 'south');
    const base = (u0: number, u1: number, shelves: number[] = []) => {
      n.carcass(inside, [u0, 0.1], [u1, 0.86], 0.56, shelves);
      n.box(matte('#2b2f2d'), [u0, 0, 0.02], [u1, 0.1, 0.5]);
    };
    base(0, 0.6, [0.46]); base(0.6, 1.2); base(1.2, 1.8); base(1.8, 2.4);
    n.solid([0, 0, 0], [2.4, 0.9, 0.6]);
    n.door('kitchen-cupboard-1', 'cupboard', door, [0.002, 0.1], [0.598, 0.86], 0.56, { hinge: 'start' });
    for (let i = 0; i < 4; i++) b.tube('gloss', '#e4e0d4', [8.2, 0.125 + i * 0.012, 0.3], 0.01, 0.12, 0.08, { touch: false });
    b.tube('metal', '#6d6e6c', [8.4, 0.17, 0.36], 0.1, 0.1, 0.095, { touch: false });
    this.tin(8.14, 0.476, 0.4, '#a8382c'); this.tin(8.23, 0.476, 0.36, '#a8382c'); this.tin(8.42, 0.476, 0.42, '#c39b3c', 0.08);
    [0, 1, 2].forEach((i) => n.drawer(`kitchen-drawer-${i + 1}`, door, inside, [0.602, [0.1, 0.4, 0.68][i]!], [1.198, [0.4, 0.68, 0.86][i]!], 0.56, {
      travel: 0.38, contents: (y) => {
        if (i === 2) for (let j = 0; j < 9; j++) n.box(metal('#c6c6c0'), [0.68 + j * 0.05, y, 0.24], [0.69 + j * 0.05, y + 0.004, 0.43], { touch: false });
        if (i === 1) for (const u of [0.7, 0.92]) n.box(cloth(u < 0.8 ? '#b8773f' : '#d5d0c2'), [u, y, 0.2], [u + 0.18, y + 0.05, 0.44], { round: 0.015, touch: false });
        if (i === 0) { b.tube('metal', '#3a3b3b', [8.88, y + 0.05, 0.32], 0.09, 0.14, 0.12, { touch: false }); }
      },
    }));
    n.door('sink-cupboard', 'cupboard', door, [1.202, 0.1], [1.798, 0.86], 0.56, { hinge: 'end' });
    b.tube('gloss', '#d8d6cc', [9.5, 0.5, 0.25], 0.72, 0.03, 0.03, { touch: false });
    this.bottle(9.32, 0.12, 0.42, '#5f8d74', 0.27); this.bottle(9.41, 0.12, 0.36, '#c9a13c', 0.22);
    n.box(door, [1.802, 0.1, 0.56], [2.398, 0.86, 0.58], { round: 0.003 });
    // Worktop around the sink.
    const y0 = 0.86, y1 = 0.9;
    n.box(wood(top), [0, y0, 0], [1.24, y1, 0.61], { grain: 0 });
    n.box(wood(top), [1.76, y0, 0], [2.4, y1, 0.61], { grain: 0 });
    n.box(wood(top), [1.24, y0, 0], [1.76, y1, 0.13], { grain: 0 });
    n.box(wood(top), [1.24, y0, 0.52], [1.76, y1, 0.61], { grain: 0 });
    n.box(metal('#a9aba9'), [1.24, 0.72, 0.13], [1.76, 0.73, 0.52]);
    for (const [p, q] of [[[1.24, 0.72, 0.13], [1.25, 0.905, 0.52]], [[1.75, 0.72, 0.13], [1.76, 0.905, 0.52]], [[1.24, 0.72, 0.13], [1.76, 0.905, 0.14]], [[1.24, 0.72, 0.51], [1.76, 0.905, 0.52]]] as [Vec3, Vec3][]) n.box(metal('#a9aba9'), p, q);
    b.tube('metal', '#c4c5c2', [9.5, 1.03, 0.07], 0.26, 0.014, 0.018, { touch: false });
    b.shape('metal', '#c4c5c2', new THREE.TorusGeometry(0.075, 0.011, 10, 20, Math.PI), [9.5, 1.16, 0.145], [0, Math.PI / 2, 0]);
    b.tube('metal', '#c4c5c2', [9.5, 1.13, 0.22], 0.06, 0.011, 0.011, { touch: false });
    b.tube('gloss', '#dcd7ca', [9.42, 0.745, 0.33], 0.02, 0.11, 0.07, { touch: false });
    b.tube('gloss', '#8fa3a3', [9.6, 0.76, 0.28], 0.06, 0.075, 0.05, { touch: false, open: true });
    n.box({ material: 'tile', colour: '#d9d6cb' }, [0, 0.9, 0], [2.4, 1.09, 0.008], { touch: false });
    // Things on the worktop.
    n.box(gloss('#b9b6ac'), [0.16, 0.9, 0.16], [0.44, 1.09, 0.34], { round: 0.035 });
    b.tube('gloss', '#3c4b4e', [8.72, 0.995, 0.24], 0.19, 0.07, 0.085);
    n.box(wood(PINE), [0.9, 0.9, 0.06], [1.14, 1.08, 0.08], { turn: [-0.12, 0, 0] });

    // East wall: stove, cupboard and fridge.
    const e = this.frame(10.4, 0.6, 'west');
    e.box(gloss('#d9d7cf'), [0.005, 0.04, 0], [0.595, 0.12, 0.57]);
    e.carcass(gloss('#d9d7cf'), [0.005, 0.12], [0.595, 0.76], 0.57, [0.4]);
    e.box(gloss('#d9d7cf'), [0.005, 0.76, 0], [0.595, 0.9, 0.59], { round: 0.004 });
    e.box(gloss('#17181a'), [0.02, 0.9, 0.03], [0.58, 0.908, 0.57]);
    for (const u of [0.17, 0.43]) for (const q of [0.18, 0.42]) {
      const c = e.at(u, 0.917, q);
      b.tube('metal', '#35373a', c, 0.018, 0.05, 0.055, { touch: false });
      for (const r of [0, Math.PI / 2]) b.box('metal', '#26282a', [c[0] - 0.085, 0.93, c[2] - 0.005], [c[0] + 0.085, 0.94, c[2] + 0.005], { turn: [0, r, 0], touch: false });
    }
    for (let i = 0; i < 5; i++) b.tube('metal', '#3a3c3e', e.at(0.1 + i * 0.1, 0.83, 0.605), 0.03, 0.018, 0.018, { turn: [0, 0, Math.PI / 2], touch: false });
    e.mover([0, 0.14, 0.57], () => {
      e.box(gloss('#d9d7cf'), [0.01, 0.14, 0.57], [0.59, 0.74, 0.6], { round: 0.006 });
      e.box(gloss('#1a1b1d'), [0.09, 0.26, 0.6], [0.51, 0.6, 0.602], { touch: false });
      e.box(metal('#a9a9a4'), [0.08, 0.675, 0.625], [0.52, 0.69, 0.64], { round: 0.005 });
      for (const u of [0.09, 0.5]) e.box(metal('#a9a9a4'), [u, 0.677, 0.6], [u + 0.01, 0.688, 0.63], { touch: false });
    }, (part) => new Flap('oven-door', 'oven', part, e.direction(0, 1)));
    // The pan from the last meal cooked here.
    const pan = e.at(0.43, 0.96, 0.42);
    b.tube('metal', '#2c2e30', pan, 0.045, 0.13, 0.11, { open: true, touch: false });
    b.tube('metal', '#232527', [pan[0], 0.942, pan[2]], 0.006, 0.11, 0.11, { touch: false });
    b.box('matte', '#1e1f20', [pan[0] - 0.33, 0.965, pan[2] - 0.012], [pan[0] - 0.12, 0.98, pan[2] + 0.012], { round: 0.006, touch: false });

    e.carcass(inside, [0.6, 0.1], [1.2, 0.86], 0.56, [0.46]);
    e.box(matte('#2b2f2d'), [0.6, 0, 0.02], [1.2, 0.1, 0.5]);
    e.door('kitchen-cupboard-2', 'cupboard', door, [0.602, 0.1], [1.198, 0.86], 0.56, { hinge: 'end' });
    e.box(wood(top), [0.6, 0.86, 0], [1.2, 0.9, 0.61], { grain: 2 });
    e.box({ material: 'tile', colour: '#d9d6cb' }, [0, 0.9, 0], [1.2, 1.45, 0.008], { touch: false });
    e.box(matte('#b98d5e'), [0.72, 0.118, 0.12], [0.98, 0.34, 0.42], { round: 0.004 });
    for (const u of [0.72, 0.84, 1.02]) this.bottle(...e.at(u, 0.476, 0.32), '#7a8f55', 0.26, 0.032);
    // A kettle, and bread that has gone hard.
    const kettle = e.at(0.8, 1, 0.3);
    b.tube('metal', '#b4b4ae', kettle, 0.19, 0.065, 0.085);
    b.shape('matte', '#22242a', new THREE.TorusGeometry(0.06, 0.01, 8, 18, Math.PI), [kettle[0], 1.095, kettle[2]], [0, Math.PI / 2, 0]);
    b.ball('matte', '#a87642', e.at(1.04, 0.945, 0.34), [0.07, 0.05, 0.12]);

    // Wall cupboards. The hood sits over the stove.
    e.box(metal('#a6a7a4'), [0.02, 1.5, 0], [0.58, 1.58, 0.45], { round: 0.006 });
    e.box(metal('#a6a7a4'), [0.18, 1.58, 0], [0.42, CEILING, 0.24]);
    e.carcass(inside, [0.6, 1.45], [1.2, 2.2], 0.32, [1.82]);
    e.door('wall-cupboard-2', 'cupboard', door, [0.602, 1.45], [1.198, 2.2], 0.32, { hinge: 'end' });
    for (const [u, c] of [[0.7, '#b5533c'], [0.8, '#dcd7ca'], [0.92, '#50707a']] as const) this.mug(...e.at(u, 1.468, 0.2), c);
    e.box(matte('#c9a13c'), [0.68, 1.836, 0.1], [0.82, 2.08, 0.17]);
    e.box(matte('#8f3f35'), [0.86, 1.836, 0.1], [0.98, 2.03, 0.18]);
    n.carcass(inside, [0, 1.45], [0.6, 2.2], 0.32, [1.82]);
    n.door('wall-cupboard-1', 'cupboard', door, [0.002, 1.45], [0.598, 2.2], 0.32, { hinge: 'start' });
    for (let i = 0; i < 6; i++) b.tube('gloss', '#e4e0d4', [8.2, 1.473 + i * 0.011, 0.17], 0.009, 0.105, 0.07, { touch: false });
    for (const x of [8.38, 8.47]) b.tube('gloss', '#b8ccd0', [x, 1.525, 0.19], 0.11, 0.033, 0.028, { open: true, touch: false });
    this.tin(8.14, 1.836, 0.2, '#50707a'); this.tin(8.24, 1.836, 0.17, '#a8382c'); this.tin(8.44, 1.836, 0.2, '#66703c');

    // Fridge and freezer.
    const f = this.frame(10.4, 1.84, 'west');
    const white = gloss(WHITE);
    f.carcass(white, [0, 0.04], [0.6, 0.58], 0.56, [0.3]);
    f.carcass(white, [0, 0.58], [0.6, 1.78], 0.56, [0.86, 1.14, 1.42]);
    f.solid([0, 0, 0], [0.6, 1.8, 0.62]);
    f.door('fridge-door', 'fridge', white, [0, 0.59], [0.6, 1.78], 0.56, {
      hinge: 'end', thick: 0.055, pushes: true, angle: 1.65, round: 0.014, extra: () => {
        for (const y of [0.7, 1.05, 1.4]) f.box(gloss('#c9d2d2'), [0.06, y, 0.5], [0.54, y + 0.07, 0.558], { touch: false });
        this.bottle(...f.at(0.42, 0.72, 0.525), '#dfe4e2', 0.26, 0.026);
      },
    });
    f.door('freezer-door', 'freezer', white, [0, 0.04], [0.6, 0.58], 0.56, { hinge: 'end', thick: 0.055, pushes: true, angle: 1.65, round: 0.014 });
    // Not much left.
    f.box(matte('#dfe4e6'), [0.1, 1.158, 0.2], [0.17, 1.35, 0.27], { round: 0.004 });
    f.box(matte('#4a6f8c'), [0.099, 1.2, 0.199], [0.171, 1.28, 0.271], { touch: false });
    b.tube('gloss', '#9c4b33', f.at(0.36, 1.21, 0.24), 0.1, 0.036, 0.036, { touch: false });
    b.tube('metal', '#c3a24c', f.at(0.36, 1.268, 0.24), 0.016, 0.037, 0.037, { touch: false });
    b.ball('matte', '#6f7a3e', f.at(0.2, 0.92, 0.3), [0.055, 0.045, 0.075]);
    f.box(matte('#c9bf9f'), [0.32, 0.876, 0.2], [0.5, 0.93, 0.32], { round: 0.006 });
    b.tube('gloss', '#dcd7ca', f.at(0.3, 1.465, 0.28), 0.06, 0.085, 0.05, { touch: false });
    for (const u of [0.12, 0.34]) f.box(matte(u < 0.2 ? '#5d7f5a' : '#7f96a6'), [u, 0.316, 0.15], [u + 0.18, 0.37, 0.4], { round: 0.006 });
    // The list hangs on the side that faces the room.
    this.paper('shopping-list', 'list', 'list', [10.02, 1.35, 2.443], [0, 0, 0.05], 0.1, 0.17);
    b.box('gloss', '#b0423a', [10.005, 1.425, 2.443], [10.035, 1.455, 2.453], { round: 0.004, touch: false });

    // Table against the hall wall, set for one, never cleared.
    const t = this.frame(8.75, 4.2, 'north');
    t.box(wood(PINE), [0, 0.72, 0.02], [1.15, 0.75, 0.76], { round: 0.008 });
    for (const u of [0.04, 1.06]) for (const q of [0.06, 0.67]) t.box(wood(PINE), [u, 0, q], [u + 0.05, 0.72, q + 0.05], { round: 0.005 });
    t.solid([0, 0, 0], [1.15, 0.76, 0.77]);
    b.tube('gloss', '#dcd7ca', [9.25, 0.758, 3.66], 0.014, 0.13, 0.085, { touch: false });
    b.ball('matte', '#8a5a33', [9.23, 0.77, 3.67], [0.05, 0.016, 0.035], [0, 0.6, 0]);
    b.ball('matte', '#7d8646', [9.29, 0.768, 3.63], [0.03, 0.01, 0.03]);
    b.box('metal', '#c6c6c0', [9.42, 0.75, 3.56], [9.432, 0.753, 3.75], { touch: false, turn: [0, 0.3, 0] });
    b.tube('gloss', '#b8ccd0', [9.45, 0.81, 3.9], 0.12, 0.034, 0.028, { open: true, touch: false });
    this.bottle(9.65, 0.75, 4.02, '#a9c4cc', 0.3, 0.04);
    b.tube('gloss', '#8fa3a3', [8.98, 0.79, 3.95], 0.075, 0.12, 0.06, { open: true, touch: false });
    for (const [x, z, c] of [[8.95, 3.93, '#a34a35'], [9.02, 3.99, '#b58a3a']] as const) b.ball('matte', c, [x, 0.8, z], [0.036, 0.034, 0.036]);
    this.chair(9.2, 3.12, Math.PI + 0.35, PINE);
    this.ceilingLamp('kitchen', [9.2, 2.25, 2.2], 8, false, 'drum', [{ at: [8, 1.12, 3.85], facing: 'east' }]);
    this.print([10.4, 1.65, 3.4], 'west', 0.32, 0.45, PINE, (c, cw, ch) => {
      c.fillStyle = '#efe7d4'; c.fillRect(0, 0, cw, ch);
      // Calendar: days crossed off until they stopped.
      c.fillStyle = '#a8453a'; c.fillRect(0, 0, cw, ch * 0.24);
      c.strokeStyle = '#7d7568'; c.lineWidth = 2;
      for (let i = 0; i < 35; i++) {
        const x = 30 + (i % 7) * 65, y = ch * 0.3 + Math.floor(i / 7) * 92;
        c.strokeRect(x, y, 60, 84);
        if (i < 17) { c.save(); c.strokeStyle = '#2f3f4a'; c.lineWidth = 6; c.beginPath(); c.moveTo(x + 10, y + 14); c.lineTo(x + 50, y + 70); c.moveTo(x + 50, y + 14); c.lineTo(x + 10, y + 70); c.stroke(); c.restore(); }
      }
    });
  }

  private bathroom(): void {
    const { b } = this;
    const tile: Finish = { material: 'tile', colour: '#dfe3df' };
    const high = 1.65;
    b.box('tile', tile.colour, [0, 0, 4.3], [2.6, high, 4.308], { touch: false });
    b.box('tile', tile.colour, [0, 0, 4.308], [0.008, high, 7], { touch: false });
    b.box('tile', tile.colour, [0.008, 0, 6.992], [2.6, high, 7], { touch: false });
    b.box('tile', tile.colour, [2.592, 0, 5.62], [2.6, high, 6.992], { touch: false });
    b.box('tile', tile.colour, [2.592, 0, 4.308], [2.6, high, 4.68], { touch: false });

    // Bath along the south wall.
    const w = '#eceae3';
    const t = this.frame(0.01, 6.99, 'north');
    t.box(gloss(w), [0, 0, 0], [1.7, 0.1, 0.72]);
    t.box(gloss(w), [0, 0.1, 0.66], [1.7, 0.56, 0.72], { round: 0.02 });
    t.box(gloss(w), [0, 0.1, 0], [1.7, 0.56, 0.06], { round: 0.02 });
    t.box(gloss(w), [0, 0.1, 0.04], [0.1, 0.56, 0.68], { round: 0.02 });
    t.box(gloss(w), [1.6, 0.1, 0.04], [1.7, 0.56, 0.68], { round: 0.02 });
    // Filled while the taps still ran.
    b.box('gloss', '#7f9a9a', [0.1, 0.36, 6.32], [1.62, 0.365, 6.94], { touch: false });
    t.solid([0, 0, 0], [1.7, 0.57, 0.73]);
    b.tube('metal', '#c4c5c2', [0.07, 0.72, 6.63], 0.05, 0.012, 0.012, { turn: [0, 0, Math.PI / 2], touch: false });
    b.box('metal', '#c4c5c2', [0.01, 0.7, 6.57], [0.05, 0.74, 6.69], { round: 0.01, touch: false });

    // Toilet on the west wall.
    b.box('gloss', w, [0.01, 0.4, 5.32], [0.19, 0.8, 5.7], { round: 0.03 });
    b.tube('gloss', w, [0.4, 0.2, 5.51], 0.4, 0.17, 0.12);
    b.shape('gloss', '#f1efe8', new THREE.CylinderGeometry(0.2, 0.19, 0.045, 32).scale(1.18, 1, 0.95), [0.42, 0.425, 5.51]);
    b.tube('metal', '#c4c5c2', [0.1, 0.806, 5.51], 0.012, 0.022, 0.022, { touch: false });
    b.solid([0, 0, 5.31], [0.66, 0.8, 5.71]);
    b.tube('matte', '#e9e6dc', [0.08, 0.78, 5.95], 0.1, 0.055, 0.055, { turn: [Math.PI / 2, 0, 0], touch: false });

    // Basin with a cupboard and a mirror cabinet.
    const v = this.frame(0.75, 4.308, 'south');
    v.carcass(wood(OAK), [0, 0.12], [0.7, 0.78], 0.4, [0.44]);
    v.box(matte('#2b2f2d'), [0.02, 0, 0.02], [0.68, 0.12, 0.34]);
    v.box(gloss(w), [-0.01, 0.78, 0], [0.71, 0.82, 0.44], { round: 0.01 });
    b.shape('gloss', w, hollow(0.2, 0.13, 0.1, 40, 0.012).scale(1.2, 1, 0.8), [1.1, 0.87, 4.54]);
    b.shape('gloss', '#d9d8d0', new THREE.CylinderGeometry(0.14, 0.14, 0.006, 32).scale(1.2, 1, 0.8), [1.1, 0.826, 4.54]);
    b.tube('metal', '#c4c5c2', [1.1, 0.91, 4.355], 0.18, 0.012, 0.015, { touch: false });
    b.box('metal', '#c4c5c2', [1.09, 0.985, 4.35], [1.11, 1.0, 4.47], { round: 0.005, touch: false });
    v.solid([0, 0, 0], [0.7, 0.82, 0.44]);
    v.door('basin-cupboard-1', 'cupboard', wood(OAK), [0.002, 0.12], [0.349, 0.78], 0.4, { hinge: 'start' });
    v.door('basin-cupboard-2', 'cupboard', wood(OAK), [0.351, 0.12], [0.698, 0.78], 0.4, { hinge: 'end' });
    this.bottle(0.9, 0.14, 4.52, '#6f93a8', 0.26, 0.04); this.bottle(1.02, 0.14, 4.48, '#d9b8a5', 0.2, 0.03);
    for (const x of [0.88, 1.0, 1.12]) b.tube('matte', '#ece9e0', [x, 0.506, 4.5], 0.1, 0.055, 0.055, { touch: false });
    v.box(cloth('#8fa3a3'), [0.46, 0.14, 0.08], [0.66, 0.24, 0.34], { round: 0.03, touch: false });
    v.carcass(matte(CARCASS), [0.05, 1.3], [0.65, 1.9], 0.13, [1.58]);
    v.door('mirror-cabinet', 'cupboard', gloss('#aebcbd'), [0.052, 1.3], [0.648, 1.9], 0.13, { hinge: 'start', thick: 0.012 });
    b.tube('matte', '#c77f3a', [0.92, 1.36, 4.37], 0.075, 0.024, 0.024, { touch: false });
    b.tube('matte', '#e9e6dc', [0.92, 1.405, 4.37], 0.018, 0.025, 0.025, { touch: false });
    v.box(matte('#dfe3df'), [0.3, 1.32, 0.03], [0.42, 1.37, 0.09]);
    b.tube('gloss', '#8fa3a3', [1.36, 0.87, 4.5], 0.1, 0.034, 0.03, { open: true, touch: false });
    for (const [dx, c] of [[-0.01, '#b0423a'], [0.012, '#3f6f8c']] as const) b.box('matte', c, [1.356 + dx, 0.84, 4.497], [1.364 + dx, 1.0, 4.505], { turn: [0.12, 0, dx * 12], touch: false });

    // Washing machine beside the bath.
    const m = this.frame(1.86, 6.985, 'north');
    m.carcass(gloss(WHITE), [0, 0.03], [0.6, 0.85], 0.58);
    m.box(gloss(WHITE), [0, 0.7, 0.4], [0.6, 0.85, 0.585], { round: 0.006 });
    m.box(gloss(WHITE), [0, 0.03, 0.56], [0.6, 0.18, 0.585]);
    m.box(gloss(WHITE), [0, 0.18, 0.56], [0.1, 0.7, 0.585]);
    m.box(gloss(WHITE), [0.5, 0.18, 0.56], [0.6, 0.7, 0.585]);
    m.box(matte('#2a2c30'), [0.36, 0.755, 0.585], [0.52, 0.8, 0.587], { touch: false });
    b.tube('gloss', '#c9c7bf', m.at(0.14, 0.777, 0.6), 0.03, 0.03, 0.03, { turn: [Math.PI / 2, 0, 0], touch: false });
    b.shape('metal', '#8b8d8c', new THREE.CylinderGeometry(0.22, 0.22, 0.38, 32, 1, true), m.at(0.3, 0.44, 0.36), [Math.PI / 2, 0, 0]);
    b.ball('cloth', '#5d6f7c', m.at(0.28, 0.3, 0.36), [0.15, 0.09, 0.14]);
    m.solid([0, 0, 0], [0.6, 0.86, 0.6]);
    m.mover([0.52, 0.2, 0.587], () => {
      b.shape('gloss', '#c2c1ba', new THREE.TorusGeometry(0.175, 0.034, 12, 40), m.at(0.3, 0.44, 0.6));
      b.shape('gloss', '#33393c', new THREE.SphereGeometry(0.16, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1), m.at(0.3, 0.44, 0.6), [-Math.PI / 2, 0, 0]);
      m.box(gloss('#e9e6dc'), [0.075, 0.4, 0.6], [0.11, 0.48, 0.63], { round: 0.01, touch: false });
      b.touch(...((): [Vec3, Vec3] => { const p = m.at(0.08, 0.22, 0.585), q = m.at(0.52, 0.66, 0.65); return [[Math.min(p[0], q[0]), 0.22, Math.min(p[2], q[2])], [Math.max(p[0], q[0]), 0.66, Math.max(p[2], q[2])]]; })());
    }, (part) => {
      const leaf = m.direction(-0.44, 0), out = m.direction(0, 1);
      return new Hinge('washer-door', 'washer', { part, origin: b.origin, leaf, angle: Math.sign(leaf[1] * out[0] - leaf[0] * out[1]) * 1.9 });
    });

    b.box('cloth', '#a9b5ad', [0.75, 0.001, 5.62], [1.5, 0.02, 6.14], { round: 0.008, touch: false });
    b.tube('metal', '#c4c5c2', [2.55, 1.3, 6.2], 0.6, 0.01, 0.01, { turn: [Math.PI / 2, 0, 0], touch: false });
    b.box('cloth', '#c07f55', [2.53, 0.72, 5.98], [2.57, 1.315, 6.36], { round: 0.015 });
    this.ceilingLamp('bathroom', [1.3, 2.55, 5.6], 6, false, 'globe', [{ at: [2.7, 1.12, 4.52], facing: 'east' }]);
  }

  private hall(): void {
    const { b } = this;
    // Front door. Leaving comes with the city district (phase 9).
    const reply = this.add(new Reply('front-door', 'frontDoor', en.frontDoorClosed));
    reply.at = [10.4, 1, 5.08];
    b.owned({ thing: reply }, () => {
      const c = '#5d4636';
      b.box('wood', c, [10.43, 0.01, 4.632], [10.48, DOOR_TOP - 0.012, 5.528], { grain: 1 });
      for (const [y0, y1] of [[0.16, 0.86], [1.06, 1.88]] as const) b.box('wood', '#6b5140', [10.418, y0, 4.75], [10.43, y1, 5.41], { grain: 1, round: 0.004 });
      b.box('metal', '#a19a8c', [10.415, 0.88, 4.685], [10.43, 1.1, 4.735], { round: 0.005 });
      b.box('metal', '#a19a8c', [10.375, 0.995, 4.69], [10.39, 1.012, 4.83], { round: 0.005 });
      b.box('metal', '#a19a8c', [10.38, 0.997, 4.7], [10.42, 1.01, 4.715], { touch: false });
      b.tube('metal', '#8b8577', [10.425, 1.5, 5.08], 0.012, 0.014, 0.014, { turn: [0, 0, Math.PI / 2], touch: false });
      // Two bolts and a chain, both new.
      for (const y of [1.28, 1.68]) {
        b.box('metal', '#bdb7a6', [10.41, y, 4.64], [10.43, y + 0.035, 4.8], { round: 0.004 });
        b.tube('metal', '#d2ccba', [10.408, y + 0.017, 4.7], 0.15, 0.008, 0.008, { turn: [Math.PI / 2, 0, 0], touch: false });
      }
    });
    b.solid([10.4, 0, 4.62], [10.6, DOOR_TOP, 5.54]);
    b.box('cloth', '#6a5a45', [9.6, 0.001, 4.72], [10.25, 0.018, 5.44], { round: 0.008, touch: false });
    this.paper('neighbour-note', 'neighbour', 'neighbour', [10.05, 0.022, 5.2], [-Math.PI / 2, 0, 0.7], 0.14, 0.2);

    // Shoe cabinet.
    const s = this.frame(7.0, 5.9, 'north');
    s.carcass(wood(OAK), [0, 0.08], [0.9, 0.8], 0.3, [0.42]);
    s.box(wood(OAK), [-0.01, 0.8, 0], [0.91, 0.825, 0.33], { round: 0.006 });
    s.box(matte('#2b2f2d'), [0.03, 0, 0.02], [0.87, 0.08, 0.26]);
    s.solid([0, 0, 0], [0.9, 0.83, 0.33]);
    s.door('shoe-cupboard-1', 'cupboard', wood(OAK), [0.002, 0.08], [0.449, 0.8], 0.3, { hinge: 'start' });
    s.door('shoe-cupboard-2', 'cupboard', wood(OAK), [0.451, 0.08], [0.898, 0.8], 0.3, { hinge: 'end' });
    const shoes = (f: Frame, u: number, y: number, w: number, colour: Colour) => {
      for (const du of [0, 0.105]) {
        f.box(matte(colour), [u + du, y + 0.012, w], [u + du + 0.085, y + 0.06, w + 0.24], { round: 0.028, touch: false });
        f.box(matte(colour), [u + du + 0.006, y + 0.04, w], [u + du + 0.079, y + 0.105, w + 0.11], { round: 0.03, touch: false });
        f.box(matte('#d8d2c2'), [u + du - 0.002, y, w - 0.002], [u + du + 0.087, y + 0.018, w + 0.243], { round: 0.008, touch: false });
      }
    };
    shoes(s, 0.06, 0.098, 0.03, '#3b2f2a'); shoes(s, 0.6, 0.098, 0.03, '#6f7f86'); shoes(s, 0.1, 0.436, 0.03, '#a45f3f');
    b.tube('gloss', '#50707a', [7.28, 0.845, 5.75], 0.04, 0.09, 0.055, { open: true, touch: false });
    b.box('metal', '#c0a869', [7.26, 0.832, 5.74], [7.3, 0.838, 5.755], { touch: false, turn: [0, 0.6, 0] });
    b.box('cloth', '#d9dcd8', [7.55, 0.826, 5.68], [7.7, 0.842, 5.78], { round: 0.006, turn: [0, 0.2, 0], touch: false });

    // Coats.
    const k = this.frame(8.4, 5.9, 'north');
    k.box(wood(WALNUT), [0, 1.62, 0], [1.0, 1.72, 0.02], { round: 0.004 });
    [0.1, 0.36, 0.62, 0.88].forEach((u) => k.box(metal('#7d776a'), [u, 1.65, 0.02], [u + 0.015, 1.665, 0.09], { touch: false }));
    const coat = (u: number, colour: Colour, long: number) => {
      k.box(cloth(colour), [u - 0.17, 1.66 - long, 0.03], [u + 0.17, 1.6, 0.13], { round: 0.05 });
      k.box(cloth(colour), [u - 0.09, 1.52, 0.04], [u + 0.09, 1.68, 0.14], { round: 0.045 });
      for (const side of [-1, 1]) k.box(cloth(colour), [u + side * 0.19 - 0.045, 0.98, 0.04], [u + side * 0.19 + 0.045, 1.57, 0.13], { round: 0.04, turn: [0, 0, side * 0.05] });
    };
    coat(0.12, '#3d4a45', 0.98); coat(0.64, '#8a6a3f', 0.8);
    const shoeFrame = this.frame(8.5, 5.9, 'north');
    shoes(shoeFrame, 0.05, 0.001, 0.08, '#54483d');
    this.paper('building-notice', 'notice', 'notice', [6.72, 1.5, 4.302], [0, 0, -0.03], 0.2, 0.28, '#e4dcc4');
    this.print([4.5, 1.6, 5.9], 'north', 0.62, 0.44, '#2f2b28', (c, cw, ch) => {
      // Old city map, unlabelled.
      c.fillStyle = '#d8cba9'; c.fillRect(0, 0, cw, ch);
      c.strokeStyle = '#8a7657'; c.lineWidth = 3;
      for (let i = 0; i < 11; i++) { c.beginPath(); c.moveTo(i * 52 - 20, 0); c.lineTo(i * 48 + 30, ch); c.stroke(); }
      for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(0, i * 50); c.lineTo(cw, i * 46 + 22); c.stroke(); }
      c.strokeStyle = '#6d8b93'; c.lineWidth = 26; c.beginPath(); c.moveTo(0, ch * 0.75); c.bezierCurveTo(cw * 0.3, ch * 0.4, cw * 0.6, ch * 0.95, cw, ch * 0.3); c.stroke();
    });
    this.ceilingLamp('hall', [6.4, 2.55, 5.1], 7, true, 'globe', [{ at: [4.55, 1.12, 4.3], facing: 'south' }, { at: [10.4, 1.12, 5.72], facing: 'west' }]);
  }

  // ---------------------------------------------------------------- light

  private addSky(): void {
    const { sky } = this;
    sky.position.set(3.2, 6.2, -7.6);
    sky.target.position.set(5.2, 0, 2.4);
    sky.castShadow = true;
    sky.shadow.mapSize.set(2048, 2048);
    Object.assign(sky.shadow.camera, { left: -7.5, right: 7.5, top: 6, bottom: -6, near: 1, far: 22 });
    sky.shadow.bias = -0.0006;
    sky.shadow.normalBias = 0.015;
    sky.shadow.radius = 5;
    sky.shadow.autoUpdate = false;
    sky.shadow.needsUpdate = true;
    this.root.add(sky, sky.target);
  }

  /** Soft dark areas on the floor beside walls and under furniture. */
  private contactShadows(): THREE.Texture | null {
    if (!Apartment.canDraw) return null;
    const scale = 80;
    const texture = picture(Math.round(10.4 * scale), 7 * scale, (c) => {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      const shade = (blur: number, colour: string) => {
        c.filter = `blur(${blur}px)`;
        c.fillStyle = colour;
        for (const { min, max } of this.b.footprints) c.fillRect(min[0] * scale, min[2] * scale, (max[0] - min[0]) * scale, (max[2] - min[2]) * scale);
      };
      shade(20, 'rgb(0 0 0 / 0.68)');
      shade(6, 'rgb(0 0 0 / 0.68)');
    });
    texture.colorSpace = THREE.NoColorSpace;
    return texture;
  }

  /** True while any door or drawer is open. Used by tests. */
  get openThings(): Openable[] { return this.things.filter((thing): thing is Openable => thing instanceof Openable && thing.open); }
}
