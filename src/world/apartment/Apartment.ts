import * as THREE from 'three';
import { LAYER, type Physics, type Vec3 } from '../../physics/Physics';
import { en } from '../../i18n/en';
import { HOB } from '../../balance/cooking';
import { ITEMS } from '../../balance/items';
import { Belongings } from '../../inventory/Belongings';
import { Store } from '../../inventory/Store';
import { Hob } from './Hob';
import type { DayLight } from '../dayLight';
import { SOURCES, doorway } from '../bounce';
import { HOME } from '../district/layout';
import { hollow, type Colour, plate, vessel } from './Builder';
import { cushion, drape, duvet, garment, heap, piping, sleeve } from './shapes';
import { BESIDE_WALL, Frame, type Facing, type Finish } from './Frame';
import { Bag, Barometer, Bed, Curtains, Flap, Hinge, Interactable, Lamp, Openable, Shutter, Slide, Television } from './interactables';
import { ROOMS, WINDOWS, lit, type Materials, type RoomLight, type RoomName, HALL_SOUTH } from './materials';
import { DOOR_TOP, Site, cloth, gloss, matte, metal, wood, wool, type Ground, type Opening } from './Site';
import { picture } from './textures';

/** Ninth floor. The street is at Y = 0. */
export const APARTMENT_ORIGIN = HOME;
/** Just inside the front door, facing the hall. For someone who comes in from outside. */
export const ARRIVAL = { at: [9.75, 0, 5.02] as Vec3, yaw: Math.PI / 2 };
/** Beside the bed, in apartment coordinates. */
export const START: Vec3 = [2.62, 0, 2.5];
const isRoom = (place: string): place is RoomName => (ROOMS as readonly string[]).includes(place);
const CEILING = 2.7;

const PAINT = { bedroom: '#8b9a93', living: '#d8c7a4', kitchen: '#dccfaf', bathroom: '#d9d9cc', hall: '#bcb19b', trim: '#e4dfd3', outside: '#6f6a64' };
const OAK = '#b98d5e', PINE = '#d3ae7c', WALNUT = '#6d4a33', WHITE = '#dedbd2', CARCASS = '#e8e3d8', KITCHEN = '#5f7468';

/** The player's home: rooms, furniture, lamps, and everything that can be used. */
export class Apartment extends Site {
  /** Everything that can be seen, apart from the lamps, which must stay in the picture. */
  readonly root = new THREE.Group();
  private readonly sky = new THREE.DirectionalLight(0xffffff, 0);
  private readonly staleShadows = new Set<THREE.DirectionalLight | THREE.PointLight>();
  private readonly lamps: { lamp: Lamp; room: RoomName }[] = [];
  private readonly curtains: Partial<Record<keyof typeof WINDOWS, Curtains>> = {};
  private clockFace: { texture: THREE.CanvasTexture; context: CanvasRenderingContext2D; label: string } | null = null;

  readonly tv = new Television('tv');

  roomAt(x: number, z: number): RoomName {
    if (z < 4.25) return x < 3.85 ? 'bedroom' : x < 7.95 ? 'living' : 'kitchen';
    return x < 2.65 ? 'bathroom' : 'hall';
  }

  /** What the feet land on. */
  floorAt(x: number, z: number): 'stepWood' | 'stepStone' | 'stepSoft' {
    if ((x > 4.5 && x < 7 && z > 1.15 && z < 2.95) || (x > 2.2 && x < 2.95 && z > 1.75 && z < 3.15)) return 'stepSoft';
    const room = this.roomAt(x, z);
    return room === 'kitchen' || room === 'bathroom' ? 'stepStone' : 'stepWood';
  }

  constructor(physics: Physics, materials: Materials, private readonly light: RoomLight, belongings = new Belongings(), ground?: Ground) {
    super(physics, materials, light, belongings, APARTMENT_ORIGIN, ground);
    this.shell();
    this.bedroom();
    this.living();
    this.kitchen();
    this.bathroom();
    this.hall();
    this.root.add(this.b.finish(), this.lights);
    this.addSky();
    this.light.uContact.value = this.contactShadows([0, 0, 10.4, 7], 80);
  }

  /** Something moved here, so the shadows around it are out of date. */
  protected override disturb(at: Vec3): void {
    if (!this.staleShadows) return; // Still being built.
    this.staleShadows.add(this.sky);
    for (const { lamp } of this.lamps) {
      const p = lamp.light.position;
      if (lamp.on && lamp.light.castShadow && Math.hypot(p.x - at[0], p.z - at[2]) < 5.5) this.staleShadows.add(lamp.light);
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
    windows.forEach((name, i) => this.light.uWindow.value[i]!.copy(outside).multiplyScalar(through(name) * 11));
    for (const curtain of Object.values(this.curtains)) curtain.glow(outside);
    this.sky.color.setRGB(outside.x, outside.y, outside.z);
    this.sky.intensity = this.b.root.visible ? 3.4 : 0;

    // Each room keeps some light of its own, then shares part of it through open doors.
    const own = Object.fromEntries(ROOMS.map((room) => [room, new THREE.Vector3(0.024, 0.028, 0.037)])) as Record<RoomName, THREE.Vector3>;
    for (const name of windows) {
      const { x, y } = WINDOWS[name];
      // A drawn curtain lets little light straight through, but the lit cloth itself still brightens the room.
      const glow = 0.5 + 0.5 * (this.curtains[name]?.openness ?? 1);
      own[name].addScaledVector(outside, glow * (x[1] - x[0]) * (y[1] - y[0]) * 0.27);
    }
    for (const { lamp, room } of this.lamps) if (lamp.on) own[room].addScaledVector(new THREE.Vector3(1, 0.8, 0.6), lamp.power * 0.034);
    if (this.tv.on) own.living.addScaledVector(new THREE.Vector3(0.62, 0.8, 1), 0.07);
    const total = Object.fromEntries(ROOMS.map((room) => [room, own[room].clone()])) as Record<RoomName, THREE.Vector3>;
    const share = (a: RoomName, b: RoomName, amount: number) => {
      total[a].addScaledVector(own[b], amount);
      total[b].addScaledVector(own[a], amount);
    };
    share('living', 'kitchen', 0.35);
    for (const { door, rooms } of this.doors) if (isRoom(rooms[0]) && isRoom(rooms[1])) share(rooms[0], rooms[1], 0.015 + 0.16 * door.openness);
    ROOMS.forEach((room, i) => this.light.uRoom.value[i]!.copy(total[room]));
    this.shineBounced();
    this.drawClock(this.powered ? time : '');
  }

  /** Light that comes back from walls, floors and furniture, from every window and lamp as it is now. */
  private shineBounced(): void {
    const open = new Map<string, number>();
    for (const { door, rooms } of this.doors) open.set(rooms[0], doorway(door.openness));
    // All rooms meet in the hall.
    const way = (from: string, to: string) => (from === to ? 1 : (from === 'hall' ? 1 : open.get(from)!) * (to === 'hall' ? 1 : open.get(to)!));
    const dark = new THREE.Vector3(), rooms: string[] = [];
    const lights = SOURCES.home.map((name) => {
      const [room, what] = name.split('-') as [string, string | undefined];
      rooms.push(room === 'kitchen' || room === 'tv' ? 'living' : room === 'bedside' ? 'bedroom' : room);
      if (what === 'window') return this.light.uWindow.value[(['bedroom', 'living', 'kitchen'] as string[]).indexOf(room)]!;
      if (name === 'tv') return this.tv.on ? new THREE.Vector3(0.22, 0.28, 0.35) : dark;
      const lamp = this.lamps.find((one) => one.lamp.id === name)!.lamp, { r, g, b } = lamp.light.color;
      return lamp.on ? new THREE.Vector3(r, g, b).multiplyScalar(lamp.power) : dark;
    });
    this.light.bounce.shine(lights, (source, room) => way(rooms[source]!, room));
  }


  private powered = true;

  /** The city's electricity stops: lamps and the alarm clock go dark. */
  cutPower(): void {
    this.powered = false;
    for (const thing of this.things) if (thing instanceof Lamp || thing instanceof Television) thing.cutPower();
  }

  override dispose(): void {
    super.dispose();
    this.light.uContact.value?.dispose();
  }

  // ---------------------------------------------------------------- helpers

  barometer!: Barometer;
  private hangBarometer([x, y, z]: Vec3): void {
    const { b } = this, flat: Vec3 = [Math.PI / 2, 0, 0];
    b.tube('wood', WALNUT, [x, y, z + 0.014], 0.028, 0.1, 0.104, { turn: flat, touch: false });
    b.tube('metal', '#c0a869', [x, y, z + 0.031], 0.01, 0.084, 0.088, { turn: flat, touch: false });
    const face = this.printed(256, 256, (c, w = 256) => {
      c.fillStyle = '#e9e2cd'; c.fillRect(0, 0, w, w);
      c.translate(w / 2, w / 2);
      for (let i = -10; i <= 10; i++) { c.save(); c.rotate((i / 10) * 1.9); c.fillStyle = i < -5 ? '#8c2f24' : '#2d2923'; c.fillRect(-1.5, -112, 3, i % 5 ? 12 : 24); c.restore(); }
      // A cloud, half a sun and a sun, so nothing has to be read.
      const cloud = (cx: number, cy: number) => { c.beginPath(); for (const [dx, dy, r] of [[-12, 0, 9], [0, -7, 12], [12, 0, 9]] as const) { c.moveTo(cx + dx + r, cy + dy); c.arc(cx + dx, cy + dy, r, 0, 7); } c.fill(); };
      c.fillStyle = '#5d5a55'; cloud(-62, 22); for (const dx of [-12, 0, 12]) c.fillRect(-63 + dx, 36, 2.5, 12);
      c.fillStyle = '#c08a2a'; c.beginPath(); c.arc(62, 26, 12, 0, 7); c.fill();
      for (let i = 0; i < 8; i++) { c.save(); c.translate(62, 26); c.rotate((i * Math.PI) / 4); c.fillRect(-1.5, 15, 3, 7); c.restore(); }
    }, 0.4);
    b.mesh(new THREE.CircleGeometry(0.084, 40), face, [x, y, z + 0.0365], [0, 0, 0]);
    const hand = new THREE.BoxGeometry(0.004, 0.07, 0.0015).translate(0, 0.026, 0);
    const needle = b.mesh(hand, this.materials.matte, [x, y, z + 0.039], [0, 0, 0]);
    const own = new Float32Array(hand.getAttribute('position').count * 3).fill(0.02);
    hand.setAttribute('color', new THREE.BufferAttribute(own, 3));
    b.ball('metal', '#c0a869', [x, y, z + 0.04], [0.007, 0.007, 0.004]);
    const thing = this.barometer = this.add(new Barometer('barometer', needle));
    thing.at = [x, y, z];
    b.owned({ thing }, () => b.touch([x - 0.11, y - 0.11, z - 0.02], [x + 0.11, y + 0.11, z + 0.045]));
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
    const cloth = lit(new THREE.MeshStandardMaterial({ color: colour, map: shared.map, normalMap: shared.normalMap, normalScale: shared.normalScale, roughness: 1, vertexColors: true, side: THREE.DoubleSide }), this.light);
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
    light.shadow.camera.near = 0.14;
    // Kept small: shadow depth is coarse far from the lamp, and more would let light through walls.
    light.shadow.bias = -0.0008;
    light.shadow.normalBias = 0.03;
    light.shadow.radius = 4;
    light.shadow.autoUpdate = false;
    this.lights.add(light);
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

  // ---------------------------------------------------------------- rooms

  private shell(): void {
    const { b } = this;
    const floor = (material: 'boards' | 'tile' | 'slate', colour: Colour, x0: number, x1: number, z0: number, z1: number) =>
      b.box(material, colour, [x0, -0.2, z0], [x1, 0, z1], { grain: 0 });
    floor('boards', '#fff6ea', 0, 7.95, 0, 4.25);
    floor('slate', '#e8e2da', 7.95, 10.4, 0, 4.25);
    floor('tile', '#7f8c8b', 0, 2.65, 4.25, 7);
    floor('boards', '#fff6ea', 2.65, 10.4, 4.25, HALL_SOUTH + 0.05);
    b.box('wood', WALNUT, [7.92, 0, 1.6], [7.98, 0.006, 3.6], { grain: 2 });
    // The sill of the front door.
    b.box('wood', WALNUT, [10.39, -0.05, 4.622], [10.612, 0.007, 5.538], { grain: 2, touch: false });
    b.solid([-0.3, -0.2, -0.3], [10.7, 0, 7.2]);
    b.footprints.length = 0; // The floor itself casts no contact shadow.
    b.box('wall', '#dcd8ce', [-0.3, CEILING, -0.3], [10.7, CEILING + 0.2, 7.2]);

    const hole = ({ x, y }: (typeof WINDOWS)[keyof typeof WINDOWS]): Opening => ({ from: x[0], to: x[1], y0: y[0], y1: y[1] });
    this.wall('x', -0.3, 0, -0.3, 3.85, [null, PAINT.bedroom], [hole(WINDOWS.bedroom)]);
    this.wall('x', -0.3, 0, 3.85, 7.95, [null, PAINT.living], [hole(WINDOWS.living)]);
    this.wall('x', -0.3, 0, 7.95, 10.7, [null, PAINT.kitchen], [hole(WINDOWS.kitchen)]);
    for (const name of Object.keys(WINDOWS) as (keyof typeof WINDOWS)[]) this.pane(WINDOWS[name].x, WINDOWS[name].y);

    this.wall('z', -0.2, 0, 0, 4.25, [null, PAINT.bedroom]);
    this.wall('z', -0.2, 0, 4.25, 7.1, [null, PAINT.bathroom]);
    this.wall('z', 3.8, 3.9, 0, 4.2, [PAINT.bedroom, PAINT.living]);
    this.wall('z', 7.9, 8, 0, 4.2, [PAINT.living, PAINT.kitchen], [{ from: 1.6, to: 3.6, y0: 0, y1: 2.25 }]);
    this.wall('z', 10.4, 10.6, 0, 4.25, [PAINT.kitchen, null]);
    this.wall('z', 10.4, 10.6, 4.25, HALL_SOUTH + 0.1, [PAINT.hall, null], [{ from: 4.62, to: 5.54, y0: 0, y1: DOOR_TOP }]);
    this.wall('x', 4.2, 4.3, -0.15, 2.65, [PAINT.bedroom, PAINT.bathroom]);
    this.wall('x', 4.2, 4.3, 2.65, 3.85, [PAINT.bedroom, PAINT.hall], [{ from: 2.82, to: 3.67, y0: 0, y1: DOOR_TOP }]);
    this.wall('x', 4.2, 4.3, 3.85, 7.95, [PAINT.living, PAINT.hall], [{ from: 5.2, to: 6.05, y0: 0, y1: DOOR_TOP }]);
    this.wall('x', 4.2, 4.3, 7.95, 10.55, [PAINT.kitchen, PAINT.hall]);
    this.wall('z', 2.6, 2.7, 4.3, 7.1, [PAINT.bathroom, PAINT.hall], [{ from: 4.75, to: 5.55, y0: 0, y1: DOOR_TOP }]);
    this.wall('x', HALL_SOUTH, HALL_SOUTH + 0.1, 2.7, 10.6, [PAINT.hall, null]);
    this.wall('x', 7, 7.1, 0, 2.6, [PAINT.bathroom, null]);

    this.door('bedroom-door', 'x', 4.25, 2.82, 3.67, ['bedroom', 'hall']);
    this.door('living-door', 'x', 4.25, 5.2, 6.05, ['living', 'hall']);
    this.door('bathroom-door', 'z', 2.65, 4.75, 5.55, ['bathroom', 'hall']);
  }

  private bedroom(): void {
    const { b } = this;
    // Bed, head against the west wall.
    const bed = this.add(new Bed('bed'));
    bed.at = [1.1, 0.5, 2.3];
    b.owned({ thing: bed }, () => {
      b.box('wood', WALNUT, [0.02, 0, 1.56], [0.08, 0.98, 3.04], { round: 0.012, grain: 2 });
      b.box('wood', WALNUT, [0.08, 0.16, 1.58], [2.12, 0.32, 3.02], { round: 0.01 });
      for (const x of [0.18, 2.03]) for (const z of [1.63, 2.93]) b.box('wood', WALNUT, [x, 0, z], [x + 0.055, 0.16, z + 0.055]);
      b.box('cloth', '#ded9cd', [0.09, 0.32, 1.61], [2.09, 0.52, 2.99], { round: 0.07 });
      this.pillow([0.37, 0.6, 1.98], [0.46, 0.21, 0.66], '#d9d6cc', [0, 0.06, 0.14]);
      this.pillow([0.39, 0.61, 2.65], [0.46, 0.22, 0.66], '#d3d0c6', [0, -0.12, 0.18]);
      // The duvet was thrown back on the side you got out of.
      b.shape('cloth', '#6f8390', duvet(1.5, 1.9, 0.7, 0.3), [1.37, 0.52, 2.3], [-Math.PI / 2, 0, 0]);
      b.touch([0.09, 0.3, 1.58], [2.12, 0.62, 3.02]);
    });
    b.solid([0, 0, 1.56], [2.12, 0.6, 3.04]);

    // Bedside table with lamp, clock and postcard.
    const n = this.frame(0.02, 1.02, 'east');
    n.carcass(wood(WALNUT), [0, 0.12], [0.46, 0.5], 0.4);
    for (const u of [0.02, 0.4]) for (const w of [0.02, 0.34]) n.box(wood(WALNUT), [u, 0, w], [u + 0.04, 0.12, w + 0.04]);
    n.solid([0, 0, 0], [0.46, 0.5, 0.42]);
    const bedside = n.drawer('bedside-drawer', wood(WALNUT), wood(PINE), [0.02, 0.3], [0.44, 0.48], 0.4, { travel: 0.26 });
    this.storage(bedside, 4, 2, [n.shelf([0.065, 0.336, 0.075], [0.395, 0.39], 0.1, bedside.part)]);
    this.books(n, 0.05, 0.3, 0.14, 0.14, 4, 0.16);
    b.tube('gloss', '#7f9390', [0.17, 0.515, 1.16], 0.03, 0.06, 0.065, { touch: false });
    b.ball('gloss', '#7f9390', [0.17, 0.6, 1.16], [0.055, 0.075, 0.055]);
    const shade = lit(new THREE.MeshStandardMaterial({ color: '#e8d9bd', emissive: '#ffb873', side: THREE.DoubleSide, roughness: 0.95 }), this.light);
    b.mesh(new THREE.CylinderGeometry(0.075, 0.12, 0.16, 32, 1, true), shade, [0.17, 0.76, 1.16]);
    const glow = new THREE.PointLight('#ffb978', 1, 3, 1.7);
    glow.position.set(0.17, 0.79, 1.16);
    // With the other lamps, which stay when the flat is out of sight. One lamp less, and the graphics card builds every surface again.
    this.lights.add(glow);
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
      b.shape(i % 3 ? 'cloth' : 'wool', colour, garment(0.44, long, 0.065, i + 1), [3.51, 1.65, 0.447 + u], [0, Math.PI / 2, 0]);
      w.box(metal('#77736b'), [u + 0.024, 1.6, 0.27], [u + 0.03, 1.74, 0.276], { touch: false });
    });
    b.model('box', [3.5, 1.867, 1.82], 0.08, { scale: 0.86 });
    b.shape('wool', '#38414c', heap(0.2, 0.12, 0.17, 3), [3.5, 0.075, 0.8]);
    const slide = (id: string, u0: number, u1: number, d: number, travel: number) => w.mover([u0, 0, d], () => {
      w.box(wood(PINE), [u0, 0.03, d], [u1, 2.17, d + 0.018], { grain: 1, round: 0.003 });
      const h = travel > 0 ? u0 + 0.05 : u1 - 0.05;
      w.box(wood(WALNUT), [h - 0.012, 0.95, d + 0.018], [h + 0.012, 1.2, d + 0.022]);
    }, (part) => {
      const [x, z] = w.direction(travel, 0);
      return new Slide(id, 'wardrobe', part, b.origin, [x, 0, z]);
    });
    this.storage(slide('wardrobe-left', 0.01, 0.96, 0.584, 0.93), 8, 3, [w.shelf([0.05, 1.868, 0.05], [0.91, 0.52], 0.3)]);
    this.storage(slide('wardrobe-right', 0.94, 1.89, 0.606, -0.93), 8, 3, [w.shelf([0.99, 0.02, 0.05], [1.85, 0.52], 0.42)]);

    // Chest of drawers on the south wall.
    const d = this.frame(0.45, 4.2, 'north');
    d.carcass(wood(OAK), [0, 0.08], [1.1, 0.84], 0.44);
    d.box(wood(OAK), [-0.015, 0.84, 0], [1.115, 0.865, 0.475], { round: 0.006 });
    for (const u of [0.02, 1.03]) for (const q of [0.02, 0.38]) d.box(wood(WALNUT), [u, 0, q], [u + 0.05, 0.08, q + 0.05]);
    d.solid([0, 0, 0], [1.1, 0.87, 0.46]);
    [0, 1, 2].forEach((i) => {
      const drawer = d.drawer(`dresser-drawer-${i + 1}`, wood(OAK), wood(PINE), [0.02, 0.1 + i * 0.242], [1.08, 0.34 + i * 0.242], 0.44, {
      contents: (y) => {
        const shades = [['#4a5561', '#7d8a86'], ['#a59a84', '#5d4a45'], ['#d8d4c8', '#97a4a8']][i]!;
        d.box(wool(shades[0]!), [0.08, y, 0.14], [0.44, y + 0.06, 0.38], { round: 0.025, touch: false });
        d.box(cloth(shades[1]!), [0.1, y + 0.058, 0.15], [0.42, y + 0.105, 0.37], { round: 0.022, touch: false });
      },
      });
      this.storage(drawer, 5, 3, [d.shelf([0.5, 0.136 + i * 0.242, 0.075], [1.03, 0.43], 0.17, drawer.part)]);
    });
    b.model('vase', [0.66, 0.865, 4.0], 0, { scale: 0.85 });
    b.model('photo-stand', [1.42, 0.865, 4.02], Math.PI / 2 - 0.3);
    // Packed, and never picked up.
    b.model('suitcase', [2.0, 0, 4.05], Math.PI + 0.06);
    b.solid([1.66, 0, 3.93], [2.35, 0.57, 4.2]);
    d.box(matte('#2d2b2a'), [0.75, 0.866, 0.16], [0.98, 0.885, 0.32], { round: 0.004 });

    // Laundry on a basket nobody emptied.
    b.model('basket', [0.37, 0, 0.42], 0.4, { scale: 2.1 });
    b.shape('cloth', '#5d6f7c', heap(0.19, 0.12, 0.18, 1), [0.36, 0.41, 0.41]);
    b.shape('wool', '#b9b2a2', heap(0.13, 0.08, 0.14, 5), [0.42, 0.5, 0.46]);
    b.shape('cloth', '#8d8f8a', heap(0.2, 0.06, 0.15, 8), [0.85, 0.03, 0.5]);
    b.solid([0.13, 0, 0.19], [0.59, 0.5, 0.65]);

    b.box('carpet', '#9a6650', [2.2, 0.001, 1.75], [2.95, 0.014, 3.15], { round: 0.006, touch: false });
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
    if (!Site.canDraw) return;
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
    const pile = this.materials.carpet as THREE.MeshStandardMaterial;
    if (pile.normalMap) {
      rug.normalMap = pile.normalMap.clone();
      rug.normalMap.repeat.set(5, 3.6);
    }
    b.mesh(new THREE.PlaneGeometry(2.5, 1.8), rug, [5.75, 0.008, 2.05], [-Math.PI / 2, 0, 0]);

    // Sofa under the window, facing the television.
    const s = this.frame(4.72, 0.32, 'south');
    const fabric = '#5f6d63';
    s.box(wool(fabric), [0, 0.12, 0], [2.1, 0.31, 0.88], { round: 0.03 });
    s.box(wool(fabric), [0, 0.3, 0], [2.1, 0.78, 0.2], { round: 0.09 });
    for (const u of [0, 1.9]) {
      s.box(wool(fabric), [u, 0.12, 0.02], [u + 0.2, 0.61, 0.91], { round: 0.09 });
    }
    [0.62, 1.48].forEach((u, i) => {
      const seat = s.at(u, 0.395, 0.56), back = s.at(u, 0.65, 0.29);
      b.shape('wool', '#69786d', cushion(0.87, 0.215, 0.74, 0.8, i + 2), seat);
      b.shape('wool', '#55625a', piping(0.865, 0.735), seat);
      b.shape('wool', '#69786d', cushion(0.85, 0.27, 0.46, 0.45, i + 5), back, [Math.PI / 2 - 0.2, 0, i ? -0.02 : 0.03]);
    });
    for (const u of [0.06, 1.98]) for (const q of [0.06, 0.78]) s.box(wood(WALNUT), [u, 0, q], [u + 0.05, 0.12, q + 0.05]);
    this.pillow([5.13, 0.68, 0.8], [0.46, 0.2, 0.44], '#b8773f', [1.12, 0.25, 0], 'wool');
    this.pillow([6.4, 0.66, 0.8], [0.44, 0.18, 0.44], '#c9bfa8', [1.18, -0.35, 0.15]);
    // Blanket over the arm, from sleeping here.
    b.shape('wool', '#93836d', drape([[6.42, 0.51], [6.56, 0.53], [6.6, 0.6], [6.66, 0.63], [6.78, 0.63], [6.84, 0.58], [6.855, 0.4], [6.86, 0.2]], 0.64, 0.016, 2), [0, 0, 0.78]);
    s.solid([0, 0, 0], [2.1, 0.8, 0.92]);

    // Coffee table with what was left on it.
    const t = this.frame(5.2, 1.72, 'south');
    b.model('coffee-table', [5.75, 0, 2.0], Math.PI / 2);
    b.solid([5.16, 0, 1.71], [6.34, 0.41, 2.29]);
    this.mug(5.5, 0.39, 1.83, '#b5533c');
    this.mug(5.9, 0.39, 2.16, '#dcd7ca');
    t.box(matte('#30333a'), [0.84, 0.39, 0.1], [0.885, 0.405, 0.27], { round: 0.006 });
    t.box(matte('#c9b27a'), [0.04, 0.39, 0.28], [0.27, 0.402, 0.55], { turn: [0, 0.12, 0] });
    t.box(matte('#8f3f35'), [0.06, 0.402, 0.29], [0.25, 0.414, 0.53], { turn: [0, -0.1, 0] });
    // Small table within reach of the sofa, and a chair nobody has moved since.
    b.model('side-table', [4.29, 0, 0.66]);
    b.solid([4.01, 0, 0.43], [4.57, 0.55, 0.89]);
    this.mug(4.42, 0.551, 0.78, '#50707a');
    b.model('armchair', [4.55, 0, 3.5], 2.45);
    b.solid([4.2, 0, 3.12], [4.92, 0.9, 3.9]);
    this.paper('leaflet', 'leaflet', 'leaflet', [5.68, 0.393, 1.98], [-Math.PI / 2, 0, -0.2], 0.15, 0.21, '#d7dfdc');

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
    b.model('old-books', [4.02, 0.777, 1.66], Math.PI / 2);
    b.ball('gloss', '#c4b89c', [4.03, 1.19, 2.42], [0.07, 0.07, 0.07]);
    b.model('plant-small', [4.04, 1.457, 1.74], 0.6);

    // Television on a low cabinet, left on.
    const v = this.frame(6.3, 4.2, 'north');
    const low = 0.62, stand: Vec3 = [7.05, 0, 4.03];
    b.model('tv-cabinet', stand, Math.PI, { scale: low });
    v.solid([0, 0, 0], [1.5, 0.5, 0.36]);
    // Slatted doors that roll into the sides.
    for (const [id, model, edge] of [['tv-cupboard-1', 'tv-door-right', 0], ['tv-cupboard-2', 'tv-door-left', 1.5]] as const) {
      const shutter = v.mover([edge, 0, 0.17], () => b.model(model, stand, Math.PI, { scale: low, touch: false }), (part) => new Shutter(id, 'cupboard', part));
      const [near, far] = edge ? [0.76, 1.48] : [0.02, 0.74];
      b.owned({ thing: shutter }, () => { shutter.cover = v.touch([near, 0.1, 0.3], [far, 0.41, 0.33]); });
      b.owned({ thing: shutter }, () => v.touch(edge ? [1.4, 0.1, 0.3] : [0.02, 0.1, 0.3], edge ? [1.48, 0.41, 0.335] : [0.1, 0.41, 0.335]));
    }
    for (let i = 0; i < 9; i++) v.box(matte(['#38343c', '#7b3b32', '#2f4a55', '#c2a35d'][i % 4]!), [0.42 + i * 0.016, 0.112, 0.08], [0.434 + i * 0.016, 0.3, 0.22], { touch: false });
    v.box(matte('#2a2c30'), [0.82, 0.112, 0.06], [1.07, 0.16, 0.24], { round: 0.006, touch: false });
    v.box(gloss('#15171a'), [0.2, 0.49, 0.16], [1.3, 1.13, 0.2], { round: 0.008 });
    v.box(gloss('#07090b'), [0.212, 0.506, 0.2], [1.288, 1.118, 0.202], { touch: false });
    this.add(this.tv).at = v.at(0.75, 0.81, 0.2);
    b.owned({ thing: this.tv }, () => v.touch([0.2, 0.49, 0.15], [1.3, 1.13, 0.215]));
    this.tvScreen(v.at(0.75, 0.812, 0.2035));
    v.box(matte('#1b1c1f'), [0.55, 0.42, 0.1], [0.95, 0.432, 0.28], { round: 0.005 });
    v.box(matte('#1b1c1f'), [0.7, 0.43, 0.16], [0.8, 0.55, 0.18]);

    b.model('plant-large', [7.46, 0, 0.52], 0.8, { scale: 1.12 });
    b.solid([7.24, 0, 0.3], [7.7, 0.9, 0.74]);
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

  /** The broadcast is a plain card with the words being read: this city has no studio left. */
  private tvScreen(at: Vec3): void {
    if (!Site.canDraw) return;
    const texture = picture(1024, 582, () => {});
    texture.anisotropy = 8;
    const c = (texture.image as HTMLCanvasElement).getContext('2d')!;
    const material = new THREE.MeshBasicMaterial({ map: texture });
    const mesh = this.b.mesh(new THREE.PlaneGeometry(1.076, 0.612), material, at, [0, Math.PI, 0]);
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.visible = false;
    this.tv.onScreen = (text, state) => {
      mesh.visible = state !== 'off';
      if (state === 'off') return;
      const back = c.createLinearGradient(0, 0, 0, 582);
      back.addColorStop(0, '#1c3346'); back.addColorStop(1, '#0e1b27');
      c.fillStyle = state === 'on' ? back : '#101215';
      c.fillRect(0, 0, 1024, 582);
      const font = (size: number) => `600 ${size}px Bahnschrift, "Arial Narrow", sans-serif`;
      c.textBaseline = 'alphabetic';
      if (state === 'noSignal') {
        c.fillStyle = '#7d858c'; c.font = font(44); c.textAlign = 'center';
        c.fillText(en.broadcast.noSignal, 512, 304);
      } else {
        c.fillStyle = '#b8432f'; c.fillRect(0, 0, 1024, 92);
        c.fillStyle = '#f3ede2'; c.font = font(46); c.textAlign = 'left';
        c.fillText(en.broadcast.title, 48, 62);
        c.font = font(50);
        const rows: string[] = [''];
        for (const word of (text ?? '').split(' ')) {
          const longer = `${rows.at(-1)!} ${word}`.trim();
          if (c.measureText(longer).width > 920) rows.push(word); else rows[rows.length - 1] = longer;
        }
        rows.forEach((row, i) => c.fillText(row, 48, 190 + i * 64));
        c.fillStyle = 'rgb(243 237 226 / 0.65)'; c.font = font(30);
        c.fillText(en.broadcast.footer, 48, 546);
      }
      texture.needsUpdate = true;
    };
  }

  private kitchen(): void {
    const { b } = this;
    const door = matte(KITCHEN), inside = matte(CARCASS), top = '#8a7558';
    // Run along the window wall.
    const n = this.frame(8, 0, 'south');
    const base = (u0: number, u1: number, shelves: number[] = [], top = true) => {
      n.carcass(inside, [u0, 0.1], [u1, 0.86], 0.56, shelves, top);
      n.box(matte('#2b2f2d'), [u0, 0, 0.02], [u1, 0.1, 0.5]);
    };
    base(0, 0.6, [0.46]); base(0.6, 1.2); base(1.2, 1.8, [], false); base(1.8, 2.4);
    n.solid([0, 0, 0], [2.4, 0.9, 0.6]);
    this.storage(n.door('kitchen-cupboard-1', 'cupboard', door, [0.002, 0.1], [0.598, 0.86], 0.56, { hinge: 'start', angle: BESIDE_WALL }), 5, 3, [n.shelf([0.03, 0.477, 0.04], [0.57, 0.5], 0.35)]);
    for (let i = 0; i < 4; i++) b.tube('gloss', '#e4e0d4', [8.2, 0.125 + i * 0.012, 0.3], 0.01, 0.12, 0.08, { touch: false });
    b.tube('metal', '#6d6e6c', [8.4, 0.17, 0.36], 0.1, 0.1, 0.095, { touch: false });
    ([[0.1, 0.4], [0.4, 0.68], [0.68, 0.86]] as const).forEach(([y0, y1], i) => {
      const cutlery = i === 2;
      const drawer = n.drawer(`kitchen-drawer-${i + 1}`, door, inside, [0.602, y0], [1.198, y1], 0.56, {
        // Spoons and forks on the left.
        travel: 0.38, contents: (y) => { if (cutlery) for (let j = 0; j < 6; j++) n.box(metal('#c6c6c0'), [0.655 + j * 0.028, y, 0.24], [0.665 + j * 0.028, y + 0.004, 0.43], { touch: false }); },
      });
      this.storage(drawer, cutlery ? 3 : 5, 3, [n.shelf([cutlery ? 0.84 : 0.65, y0 + 0.037, 0.075], [1.15, 0.54], (y1 - y0) * 0.75 - 0.03, drawer.part)]);
    });
    this.storage(n.door('sink-cupboard', 'cupboard', door, [1.202, 0.1], [1.688, 0.86], 0.56, { hinge: 'start' }), 5, 2, [n.shelf([1.23, 0.119, 0.29], [1.71, 0.53], 0.5)]);
    b.tube('gloss', '#d8d6cc', [9.5, 0.5, 0.25], 0.72, 0.03, 0.03, { touch: false });
    n.box(door, [1.692, 0.1, 0.56], [2.398, 0.86, 0.58], { round: 0.003 });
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
    this.tap('kitchen-tap', [9.5, 1.1, 0.22], 0.37, [[9.44, 0.9, 0.04], [9.56, 1.27, 0.26]]);
    b.tube('gloss', '#dcd7ca', [9.42, 0.745, 0.33], 0.02, 0.11, 0.07, { touch: false });
    b.shape('gloss', '#8fa3a3', vessel(0.075, 0.05, 0.06, true), [9.6, 0.73, 0.28]);
    n.box({ material: 'tile', colour: '#d9d6cb' }, [0, 0.9, 0], [2.4, 1.09, 0.008], { touch: false });
    // Things on the worktop.
    n.box(gloss('#b9b6ac'), [0.16, 0.9, 0.16], [0.44, 1.09, 0.34], { round: 0.035 });
    b.tube('gloss', '#3c4b4e', [8.72, 0.995, 0.24], 0.19, 0.07, 0.085);
    b.model('cutting-board', [9.0, 0.9, 0.36], 0.22, { scale: 0.9 });
    b.model('microwave', [10.08, 0.9, 0.23], 0, { scale: 0.47 });

    // East wall: stove, cupboard and fridge.
    const e = this.frame(10.4, 0.6, 'west');
    const cooker: Vec3 = [10.066, 0, 0.9], fit = 1.047;
    b.model('stove', cooker, -Math.PI / 2, { scale: fit });
    e.solid([0, 0, 0], [1.2, 0.9, 0.62]);
    e.mover([0, 0.372, 0.638], () => b.model('stove-door', cooker, -Math.PI / 2, { scale: fit }),
      (part) => new Flap('oven-door', 'oven', part, e.direction(0, 1)));

    // The large plate in front, on the left. Only pots stand there.
    const hob = this.add(new Hob([9.921, 0.905, 0.809], [9.765, 0.822, 0.785]));
    hob.dish = () => this.belongings.store(HOB).stacks[0]?.dish ?? null;
    b.root.add(hob.root);
    this.belongings.addStore(new Store(HOB, 3, 2, { accepts: (kind) => !!ITEMS[kind].cooks }));
    this.items.addShelves(HOB, [e.shelf([0.074, 0.905, 0.379], [0.344, 0.579], 0.5)]);
    b.owned({ thing: hob }, () => { b.touch([9.8, 0.89, 0.62], [10.36, 0.912, 1.18]); b.touch([9.752, 0.76, 0.62], [9.8, 0.905, 1.18]); });

    e.carcass(inside, [0.6, 0.1], [1.2, 0.86], 0.56, [0.46]);
    e.box(matte('#2b2f2d'), [0.6, 0, 0.02], [1.2, 0.1, 0.5]);
    this.storage(e.door('kitchen-cupboard-2', 'cupboard', door, [0.602, 0.1], [1.198, 0.86], 0.56, { hinge: 'end' }), 5, 3, [0.477, 0.119].map((y) => e.shelf([0.63, y, 0.04], [1.17, 0.52], 0.33)));
    e.box(wood(top), [0.6, 0.86, 0], [1.2, 0.9, 0.61], { grain: 2 });
    e.box({ material: 'tile', colour: '#d9d6cb' }, [0, 0.9, 0], [1.2, 1.45, 0.008], { touch: false });
    const kettle = e.at(0.8, 1, 0.3);
    b.tube('metal', '#b4b4ae', kettle, 0.19, 0.065, 0.085);
    b.shape('matte', '#22242a', new THREE.TorusGeometry(0.06, 0.01, 8, 18, Math.PI), [kettle[0], 1.095, kettle[2]], [0, Math.PI / 2, 0]);

    // Wall cupboards. The hood sits over the stove.
    e.box(metal('#a6a7a4'), [0.02, 1.5, 0], [0.58, 1.58, 0.45], { round: 0.006 });
    e.box(metal('#a6a7a4'), [0.18, 1.58, 0], [0.42, CEILING, 0.24]);
    e.carcass(inside, [0.6, 1.45], [1.2, 2.2], 0.32, [1.82]);
    this.storage(e.door('wall-cupboard-2', 'cupboard', door, [0.602, 1.45], [1.198, 2.2], 0.32, { hinge: 'end', angle: BESIDE_WALL }), 5, 2, [e.shelf([0.63, 1.837, 0.03], [1.17, 0.28], 0.33)]);
    for (const [u, c] of [[0.7, '#b5533c'], [0.8, '#dcd7ca'], [0.92, '#50707a']] as const) this.mug(...e.at(u, 1.468, 0.2), c);
    n.carcass(inside, [0, 1.45], [0.6, 2.2], 0.32, [1.82]);
    this.storage(n.door('wall-cupboard-1', 'cupboard', door, [0.002, 1.45], [0.598, 2.2], 0.32, { hinge: 'start', angle: BESIDE_WALL }), 5, 2, [n.shelf([0.03, 1.837, 0.03], [0.57, 0.28], 0.33)]);
    for (let i = 0; i < 6; i++) b.tube('gloss', '#e4e0d4', [8.2, 1.473 + i * 0.011, 0.17], 0.009, 0.105, 0.07, { touch: false });
    for (const x of [8.38, 8.47]) b.shape('gloss', '#b8ccd0', vessel(0.033, 0.028, 0.11, false, 0.002), [x, 1.47, 0.19]);

    // Fridge and freezer.
    const f = this.frame(10.4, 1.84, 'west');
    const white = gloss(WHITE);
    f.carcass(white, [0, 0.04], [0.6, 0.58], 0.56, [0.3]);
    f.carcass(white, [0, 0.58], [0.6, 1.78], 0.56, [0.86, 1.14, 1.42]);
    f.solid([0, 0, 0], [0.6, 1.8, 0.62]);
    const fridge = f.door('fridge-door', 'fridge', white, [0, 0.59], [0.6, 1.78], 0.56, {
      hinge: 'end', thick: 0.055, pushes: true, angle: 1.65, round: 0.014, extra: () => {
        for (const y of [0.7, 1.05, 1.4]) f.box(gloss('#c9d2d2'), [0.06, y, 0.5], [0.54, y + 0.07, 0.558], { touch: false });
      },
    });
    const freezer = f.door('freezer-door', 'freezer', white, [0, 0.04], [0.6, 0.58], 0.56, { hinge: 'end', thick: 0.055, pushes: true, angle: 1.65, round: 0.014 });
    this.storage(fridge, 5, 2, [1.437, 1.157, 0.877, 0.599].map((y) => f.shelf([0.04, y, 0.05], [0.56, 0.46], 0.255)), 'fridge');
    this.storage(freezer, 5, 2, [0.317, 0.059].map((y) => f.shelf([0.04, y, 0.05], [0.56, 0.5], 0.23)), 'freezer');
    // The list hangs on the side that faces the room.
    this.paper('shopping-list', 'list', 'list', [10.02, 1.35, 2.443], [0, 0, 0.05], 0.1, 0.17);
    b.box('gloss', '#b0423a', [10.005, 1.425, 2.443], [10.035, 1.455, 2.453], { round: 0.004, touch: false });

    // Table against the hall wall, set for one, never cleared.
    const t = this.frame(8.75, 4.2, 'north');
    b.model('kitchen-table', [9.32, 0, 3.845], 0, { scale: 0.9385 });
    t.solid([0, 0, 0], [1.15, 0.76, 0.72]);
    b.model('trashbag', [10.13, 0, 3.86], 0.7, { scale: 0.92 });
    b.solid([9.92, 0, 3.64], [10.4, 0.5, 4.1]);
    b.shape('gloss', '#dcd7ca', plate(0.13), [9.25, 0.751, 3.66]);
    b.ball('matte', '#8a5a33', [9.23, 0.768, 3.67], [0.05, 0.016, 0.035], [0, 0.6, 0]);
    b.ball('matte', '#7d8646', [9.29, 0.765, 3.63], [0.03, 0.01, 0.03]);
    // The fork beside it: a handle that widens, a neck and four tines.
    const fork = (z: number, dx = 0): Vec3 => [9.426 + z * Math.sin(0.3) + dx * Math.cos(0.3), 0.7535, 3.655 + z * Math.cos(0.3) - dx * Math.sin(0.3)];
    for (const [z, long, wide, dx] of [[0.055, 0.09, 0.012, 0], [-0.015, 0.06, 0.006, 0], [-0.052, 0.02, 0.022, 0], ...[-0.009, -0.003, 0.003, 0.009].map((x) => [-0.082, 0.045, 0.0028, x])] as [number, number, number, number][]) {
      const [x, y, w] = fork(z, dx);
      b.box('metal', '#c6c6c0', [x - wide / 2, y - 0.0015, w - long / 2], [x + wide / 2, y + 0.0015, w + long / 2], { touch: false, turn: [0, 0.3, 0], round: 0.001 });
    }
    b.shape('gloss', '#b8ccd0', vessel(0.034, 0.028, 0.12, false, 0.002), [9.45, 0.751, 3.9]);
    b.shape('gloss', '#8fa3a3', vessel(0.12, 0.055, 0.075, true), [8.98, 0.751, 3.95]);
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
    // Filled when the queues began, just in case.
    b.box('gloss', '#7f9a9a', [0.1, 0.36, 6.32], [1.62, 0.365, 6.94], { touch: false });
    t.solid([0, 0, 0], [1.7, 0.57, 0.73]);
    b.tube('metal', '#c4c5c2', [0.07, 0.72, 6.63], 0.05, 0.012, 0.012, { turn: [0, 0, Math.PI / 2], touch: false });
    b.box('metal', '#c4c5c2', [0.01, 0.7, 6.57], [0.05, 0.74, 6.69], { round: 0.01, touch: false });

    // The spout reaches out over the water.
    b.tube('metal', '#c4c5c2', [0.12, 0.72, 6.63], 0.1, 0.012, 0.012, { turn: [0, 0, Math.PI / 2], touch: false });
    b.tube('metal', '#c4c5c2', [0.168, 0.707, 6.63], 0.036, 0.011, 0.012, { touch: false });
    for (const z of [6.585, 6.675]) b.tube('metal', '#c4c5c2', [0.065, 0.72, z], 0.03, 0.016, 0.016, { turn: [0, 0, Math.PI / 2], touch: false });
    this.tap('bathtub-tap', [0.168, 0.688, 6.63], 0.323, [[0.01, 0.64, 6.54], [0.2, 0.77, 6.72]]);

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
    this.tap('bathroom-tap', [1.1, 0.985, 4.46], 0.15, [[1.05, 0.83, 4.33], [1.15, 1.03, 4.5]]);
    v.solid([0, 0, 0], [0.7, 0.82, 0.44]);
    const inBasin = (u0: number, u1: number) => [0.457, 0.139].map((y) => v.shelf([u0, y, 0.03], [u1, 0.36], 0.28));
    this.storage(v.door('basin-cupboard-1', 'cupboard', wood(OAK), [0.002, 0.12], [0.349, 0.78], 0.4, { hinge: 'start' }), 3, 2, inBasin(0.025, 0.345));
    this.storage(v.door('basin-cupboard-2', 'cupboard', wood(OAK), [0.351, 0.12], [0.698, 0.78], 0.4, { hinge: 'end' }), 3, 2, inBasin(0.355, 0.675));
    v.carcass(matte(CARCASS), [0.05, 1.3], [0.65, 1.9], 0.13, [1.58]);
    this.storage(v.door('mirror-cabinet', 'cupboard', gloss('#aebcbd'), [0.052, 1.3], [0.648, 1.9], 0.13, { hinge: 'start', thick: 0.012 }), 5, 1, [1.597, 1.319].map((y) => v.shelf([0.08, y, 0.014], [0.62, 0.118], 0.25)));
    b.shape('gloss', '#8fa3a3', vessel(0.034, 0.03, 0.1, false, 0.0025), [1.36, 0.82, 4.5]);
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
    b.shape('cloth', '#5d6f7c', heap(0.16, 0.1, 0.14, 2), m.at(0.29, 0.31, 0.36));
    m.solid([0, 0, 0], [0.6, 0.86, 0.6]);
    m.mover([0.52, 0.2, 0.65], () => {
      b.shape('gloss', '#c2c1ba', new THREE.TorusGeometry(0.175, 0.034, 12, 40), m.at(0.3, 0.44, 0.6));
      b.shape('gloss', '#33393c', new THREE.SphereGeometry(0.16, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1), m.at(0.3, 0.44, 0.6), [-Math.PI / 2, 0, 0]);
      m.box(gloss('#e9e6dc'), [0.075, 0.4, 0.6], [0.11, 0.48, 0.63], { round: 0.01, touch: false });
      b.touch(...((): [Vec3, Vec3] => { const p = m.at(0.08, 0.22, 0.585), q = m.at(0.52, 0.66, 0.65); return [[Math.min(p[0], q[0]), 0.22, Math.min(p[2], q[2])], [Math.max(p[0], q[0]), 0.66, Math.max(p[2], q[2])]]; })());
    }, (part) => {
      const leaf = m.direction(-0.44, 0), out = m.direction(0, 1);
      return new Hinge('washer-door', 'washer', { part, origin: b.origin, leaf, angle: Math.sign(leaf[1] * out[0] - leaf[0] * out[1]) * 1.9 });
    });

    b.box('carpet', '#a9b5ad', [0.75, 0.001, 5.62], [1.5, 0.02, 6.14], { round: 0.008, touch: false });
    b.tube('metal', '#c4c5c2', [2.55, 1.3, 6.2], 0.6, 0.01, 0.01, { turn: [Math.PI / 2, 0, 0], touch: false });
    b.shape('wool', '#c07f55', drape([[2.522, 0.72], [2.526, 1.0], [2.53, 1.28], [2.55, 1.318], [2.572, 1.28], [2.576, 0.95]], 0.4, 0.01, 4), [0, 0, 6.17]);
    b.model('plunger', [0.13, 0, 5.86]);
    this.ceilingLamp('bathroom', [1.3, 2.55, 5.6], 6, false, 'globe', [{ at: [2.7, 1.12, 4.52], facing: 'east' }]);
  }

  private hall(): void {
    const { b } = this, S = HALL_SOUTH;
    // Front door. It opens into the hall.
    const leave: { thing?: Interactable } = {};
    const part = b.part([10.43, 0, 5.528], leave, () => {
      const c = '#5d4636';
      b.box('wood', c, [10.43, 0.03, 4.632], [10.48, DOOR_TOP - 0.012, 5.528], { grain: 1 });
      for (const [y0, y1] of [[0.16, 0.86], [1.06, 1.88]] as const) for (const x of [10.418, 10.48]) b.box('wood', '#6b5140', [x, y0, 4.75], [x + 0.012, y1, 5.41], { grain: 1, round: 0.004 });
      for (const [face, out] of [[10.43, -1], [10.48, 1]] as const) {
        const box = (d0: number, d1: number, y0: number, y1: number, z0: number, z1: number, touch: boolean) => {
          const x0 = face + out * d0, x1 = face + out * d1;
          b.box('metal', '#a19a8c', [Math.min(x0, x1), y0, z0], [Math.max(x0, x1), y1, z1], { round: 0.005, touch });
        };
        box(0, 0.015, 0.88, 1.1, 4.685, 4.735, true);
        box(0.04, 0.055, 0.995, 1.012, 4.69, 4.83, true);
        box(0.01, 0.05, 0.997, 1.01, 4.7, 4.715, false);
      }
      b.tube('metal', '#8b8577', [10.425, 1.5, 5.08], 0.012, 0.014, 0.014, { turn: [0, 0, Math.PI / 2], touch: false });
      b.box('metal', '#c0a869', [10.492, 1.58, 5.03], [10.496, 1.66, 5.13], { round: 0.004, touch: false });
      // Two bolts and a chain, both new.
      for (const y of [1.28, 1.68]) {
        b.box('metal', '#bdb7a6', [10.41, y, 4.64], [10.43, y + 0.035, 4.8], { round: 0.004 });
        b.tube('metal', '#d2ccba', [10.408, y + 0.017, 4.7], 0.15, 0.008, 0.008, { turn: [Math.PI / 2, 0, 0], touch: false });
      }
    });
    const bar = b.physics.addBox([0, 0.03, -0.896], [0.05, DOOR_TOP, 0], LAYER.walk, undefined, part.body);
    const front = new Hinge('front-door', 'frontDoor', { part, origin: b.origin, leaf: [0, -0.896], angle: 1.5, pushes: true, bar });
    leave.thing = this.add(front);
    const [ox, oy, oz] = this.origin;
    this.doors.push({ door: front, rooms: ['hall', 'stairs'], way: { across: 'x', wall: 10.45 + ox, from: 4.63 + oz, to: 5.53 + oz, floor: oy } });
    b.box('carpet', '#6a5a45', [9.6, 0.001, 4.72], [10.25, 0.018, 5.44], { round: 0.008, touch: false });
    this.paper('neighbour-note', 'neighbour', 'neighbour', [10.05, 0.022, 5.2], [-Math.PI / 2, 0, 0.7], 0.14, 0.2);

    // Shoe cabinet.
    const s = this.frame(7.0, S, 'north');
    s.carcass(wood(OAK), [0, 0.08], [0.9, 0.8], 0.3, [0.42]);
    s.box(wood(OAK), [-0.01, 0.8, 0], [0.91, 0.825, 0.33], { round: 0.006 });
    s.box(matte('#2b2f2d'), [0.03, 0, 0.02], [0.87, 0.08, 0.26]);
    s.solid([0, 0, 0], [0.9, 0.83, 0.33]);
    s.door('shoe-cupboard-1', 'cupboard', wood(OAK), [0.002, 0.08], [0.449, 0.8], 0.3, { hinge: 'start' });
    this.storage(s.door('shoe-cupboard-2', 'cupboard', wood(OAK), [0.451, 0.08], [0.898, 0.8], 0.3, { hinge: 'end', angle: BESIDE_WALL }), 4, 2, [s.shelf([0.46, 0.437, 0.03], [0.87, 0.25], 0.33)]);
    const shoes = (f: Frame, u: number, y: number, w: number, colour: Colour) => {
      for (const du of [0, 0.105]) {
        f.box(matte(colour), [u + du, y + 0.012, w], [u + du + 0.085, y + 0.06, w + 0.24], { round: 0.028, touch: false });
        f.box(matte(colour), [u + du + 0.006, y + 0.04, w], [u + du + 0.079, y + 0.105, w + 0.11], { round: 0.03, touch: false });
        f.box(matte('#d8d2c2'), [u + du - 0.002, y, w - 0.002], [u + du + 0.087, y + 0.018, w + 0.243], { round: 0.008, touch: false });
      }
    };
    shoes(s, 0.06, 0.098, 0.03, '#3b2f2a'); shoes(s, 0.6, 0.098, 0.03, '#6f7f86'); shoes(s, 0.1, 0.436, 0.03, '#a45f3f');
    b.shape('gloss', '#50707a', vessel(0.09, 0.055, 0.04, true), [7.28, 0.8255, S - 0.15]);
    b.box('metal', '#c0a869', [7.26, 0.832, S - 0.16], [7.3, 0.838, S - 0.145], { touch: false, turn: [0, 0.6, 0] });
    b.box('cloth', '#d9dcd8', [7.55, 0.826, S - 0.22], [7.7, 0.842, S - 0.12], { round: 0.006, turn: [0, 0.2, 0], touch: false });

    // Coats.
    const k = this.frame(8.4, S, 'north');
    k.box(wood(WALNUT), [0, 1.62, 0], [1.0, 1.72, 0.02], { round: 0.004 });
    [0.1, 0.36, 0.62, 0.88].forEach((u) => k.box(metal('#7d776a'), [u, 1.65, 0.02], [u + 0.015, 1.665, 0.09], { touch: false }));
    const coat = (u: number, colour: Colour, long: number) => {
      const at = k.at(u, 1.68, 0.095);
      b.shape('wool', colour, garment(0.44, long, 0.12, u * 10), at, [0, Math.PI / 2, 0]);
      for (const side of [-1, 1]) b.shape('wool', colour, sleeve(0.14, long * 0.74, u * 10 + side), [at[0] + side * 0.185, at[1] - 0.02, at[2]], [side * 0.05, Math.PI / 2, 0]);
    };
    coat(0.12, '#3d4a45', 0.98); coat(0.64, '#8a6a3f', 0.8);
    this.backpack(k.at(0.888, 1.655, 0));
    b.model('boots', [8.72, 0, S - 0.18], Math.PI + 0.1, { scale: 0.92 });
    b.model('box', [8.12, 0, S - 0.26], 0.06, { scale: 0.92 });
    b.solid([7.92, 0, S - 0.5], [8.32, 0.7, S]);
    b.model('suitcase-stickers', [9.93, 0, S - 0.15], Math.PI - 0.05);
    b.solid([9.57, 0, S - 0.28], [10.3, 0.57, S]);
    b.model('photo-wall', [8.55, 1.4, 4.318]);
    this.paper('building-notice', 'notice', 'notice', [6.72, 1.5, 4.302], [0, 0, -0.03], 0.2, 0.28, '#e4dcc4');
    this.hangBarometer([7.35, 1.52, 4.3]);
    this.print([4.5, 1.6, S], 'north', 0.62, 0.44, '#2f2b28', (c, cw, ch) => {
      // Old city map, unlabelled.
      c.fillStyle = '#d8cba9'; c.fillRect(0, 0, cw, ch);
      c.strokeStyle = '#8a7657'; c.lineWidth = 3;
      for (let i = 0; i < 11; i++) { c.beginPath(); c.moveTo(i * 52 - 20, 0); c.lineTo(i * 48 + 30, ch); c.stroke(); }
      for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(0, i * 50); c.lineTo(cw, i * 46 + 22); c.stroke(); }
      c.strokeStyle = '#6d8b93'; c.lineWidth = 26; c.beginPath(); c.moveTo(0, ch * 0.75); c.bezierCurveTo(cw * 0.3, ch * 0.4, cw * 0.6, ch * 0.95, cw, ch * 0.3); c.stroke();
    });
    this.ceilingLamp('hall', [6.4, 2.55, 5.35], 7, true, 'globe', [{ at: [4.55, 1.12, 4.3], facing: 'south' }, { at: [10.4, 1.12, 5.74], facing: 'west' }]);
  }

  /** Hangs from its hook until the player puts it on. `at` is the hook on the wall. */
  private backpack([x, y, z]: Vec3): void {
    const { b } = this;
    const canvas = '#4d5a4a', strap = '#6b4a30';
    const owner: { thing?: Interactable } = {};
    const part = b.part([x, y, z], owner, () => {
      b.box('wool', canvas, [x - 0.155, y - 0.53, z - 0.2], [x + 0.155, y - 0.07, z - 0.03], { round: 0.06 });
      b.box('wool', canvas, [x - 0.115, y - 0.49, z - 0.265], [x + 0.115, y - 0.26, z - 0.18], { round: 0.035 });
      b.box('wool', '#44503f', [x - 0.16, y - 0.2, z - 0.235], [x + 0.16, y - 0.06, z - 0.025], { round: 0.045 });
      for (const dx of [-0.07, 0.07]) {
        b.box('matte', strap, [x + dx - 0.011, y - 0.3, z - 0.243], [x + dx + 0.011, y - 0.11, z - 0.236], { round: 0.003, touch: false });
        b.box('metal', '#b9a679', [x + dx - 0.015, y - 0.27, z - 0.275], [x + dx + 0.015, y - 0.24, z - 0.262], { round: 0.004, touch: false });
      }
      b.shape('matte', strap, new THREE.TorusGeometry(0.035, 0.007, 8, 20, Math.PI), [x, y - 0.062, z - 0.06]);
    });
    const bag = this.add(new Bag('backpack', () => this.belongings.wearPack(), () => {
      part.group.visible = false;
      for (let i = 0; i < part.body.numColliders(); i++) part.body.collider(i).setEnabled(false);
      this.disturb(bag.at);
    }));
    bag.at = [x, y, z];
    owner.thing = bag;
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
    this.lights.add(sky, sky.target);
  }

  /** True while any door or drawer is open. Used by tests. */
  get openThings(): Openable[] { return this.things.filter((thing): thing is Openable => thing instanceof Openable && thing.open); }
}
