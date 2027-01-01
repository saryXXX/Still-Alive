import type { Way } from '../flames';
import { en } from '../../i18n/en';
import * as THREE from 'three';
import type { Passage, Place } from '../../audio/hearing';
import type { SoundName } from '../../audio/synth';
import type { Belongings } from '../../inventory/Belongings';
import type { Physics, Vec3 } from '../../physics/Physics';
import type { DayLight } from '../dayLight';
import type { Fence, Hinge, Interactable, Walker, Wire } from '../apartment/interactables';
import type { MaterialName, Materials } from '../apartment/materials';
import type { Site } from '../apartment/Site';
import { Grocery } from './Grocery';
import { CLOSED, PLACES, districtAt, isOpen, streetAt, type Outside } from '../../geo/places';
import { DEPOT, FOUR, FRONT, GARAGE, HOME, KERB, LAUNDRY, PARK, SEVENTEEN, SHED, TILIA, YARD, windowOf, type Part } from './layout';
import { NearLamps, addLamps, lightAt, type PlaceLight } from './light';
import { weatherAir } from '../air';
import type { Conditions } from '../../core/Weather';
import type { DistrictPlace, PlaceParts } from './Place';
import { Pharmacy } from './Pharmacy';
import { Launderette } from './Launderette';
import { Shed } from './Shed';
import { Depot } from './Depot';
import { Garage } from './Garage';
import { Supermarket } from './Supermarket';
import { FAR_AWAY } from '../../balance/world';
import { Distant, Hidden } from '../distant';
import { Avenue } from './Avenue';
import { Block } from './Block';
import { isSoft } from './northShell';
import { Park } from './Park';
import { Stairwell } from './Stairwell';
import { LateRooms } from '../rooms';
import { sideways, through, type Gap, type View } from './glimpse';
import { Flat1A } from './Flat1A';
import { Flat2B } from './Flat2B';
import type { LockedFlat } from './loot';
import { Flat11 } from './Flat11';
import { Flat22 } from './Flat22';
import { floorNear, Stairs17 } from './Stairs17';
import { DOOR_4, landingOf4, Stairs4 } from './Stairs4';
import { Street } from './Street';
import { TeoFlat } from './Teo';

/** The windows of number 17, seen from above. */
const outlook = (columns: readonly number[]): Gap[] => columns.map((c) => { const [from, to] = windowOf(c), z = c === 4 ? SEVENTEEN.b.deep : FRONT + 0.1; return [from, z, to, z]; });
const OUTLOOK = { stairs17: outlook([3]), flat1a: outlook([0, 1, 2]), flat2b: outlook([4, 5, 6]) };
/** Both ways into the supermarket, and the door between its two rooms. */
const FRONT_GAP: Gap = [TILIA.x[0] - 0.2, TILIA.gap[0], TILIA.x[0] - 0.2, TILIA.gap[1]], RAMP_GAP: Gap = [DEPOT.ramp[0], DEPOT.z[1] + 0.25, DEPOT.ramp[1], DEPOT.z[1] + 0.25], STORE_GAP: Gap = [TILIA.x[1] + 0.075, TILIA.inner[0], TILIA.x[1] + 0.075, TILIA.inner[1]];
/** The roller door of the workshop, and its door to the yard. */
const ROLLER_GAP: Gap = [GARAGE.roller[0], GARAGE.z[1] + 0.3, GARAGE.roller[1], GARAGE.z[1] + 0.3], YARD_GAP: Gap = [GARAGE.x[1] + 0.22, GARAGE.door[0], GARAGE.x[1] + 0.22, GARAGE.door[1]];
/** The long windows of number 4, by the side they look to, and its door. */
const SIDE_4 = { south: (a: number, c: number): Gap => [a, FOUR.front + 0.1, c, FOUR.front + 0.1], north: (a: number, c: number): Gap => [a, FOUR.a.z[0] - 0.1, c, FOUR.a.z[0] - 0.1], west: [FOUR.a.x[0] - 0.1, FOUR.a.z[0], FOUR.a.x[0] - 0.1, FOUR.a.z[1]] as Gap, east: [FOUR.b.x[1] + 0.1, FOUR.b.z[0], FOUR.b.x[1] + 0.1, FOUR.b.z[1]] as Gap };
const DOOR_GAP_4: Gap = [FOUR.door[0], DOOR_4, FOUR.door[1], DOOR_4];
const HOUSE_DOOR: Gap = [SEVENTEEN.door[0], 0, SEVENTEEN.door[1], 0];

/** Everything outside the front door: which place is where, what can be seen from here, and what is left in it. */
export class District {
  readonly root = new THREE.Group();
  readonly stairs: Stairwell;
  readonly street: Street;
  readonly block: Block;
  readonly avenue: Avenue;
  readonly park: Park;
  readonly stairs17: Stairs17;
  readonly stairs4: Stairs4;
  /** Doors of number 4, and the dark behind them. */
  private readonly between4 = new THREE.Group();
  private readonly blinds4: THREE.Mesh[];
  private readonly places: Record<Outside, DistrictPlace>;
  readonly sites: readonly DistrictPlace[];
  private readonly byId = new Map<string, Interactable>();
  /** Doors between two places. They are seen from both sides, also while one of the places is not drawn. */
  /** Lamps of both streets, for rain and mist. */
  readonly lamps: NearLamps;
  private readonly between = new THREE.Group();
  private readonly blinds: THREE.Mesh[];
  /** The same for number 17, whose doors begin at another corner. */
  private readonly between17 = new THREE.Group();
  /** Doors on the upper landings. Nobody can see them from the street. */
  private readonly upstairs = new Hidden();
  private fromOutside = false;
  /** Small things of each street, seen from another one. */
  private readonly distant: readonly { from: Outside; there: Distant }[];
  /** The same for the launderette and the shed, seen from across the street. */
  private readonly farWash: Distant;
  private readonly farShed: Distant;
  private readonly farTilia: Distant;
  private readonly farDepot: Distant;
  /** The door between the sales room and the store, and the dark on either side of it. */
  private readonly storeDoor = new THREE.Group();
  private readonly storeBlinds: THREE.Mesh[];
  readonly shed: Shed;
  readonly garage: Garage;
  private readonly farWorkshop: Distant;
  /** Both doors of the workshop that move, and the dark outside while nothing of the street is drawn. */
  private readonly garageDoors = new THREE.Group();
  private readonly garageBlinds: THREE.Mesh[];

  constructor(physics: Physics, materials: Materials, belongings: Belongings) {
    const parts = (place: Outside, origin: Vec3): PlaceParts => ({
      physics, belongings, materials: (light) => materials.under(light),
      ground: (at) => (districtAt(at) === place ? [at[0] + HOME[0] - origin[0], at[1] + HOME[1] - origin[1], at[2] + HOME[2] - origin[2]] : null),
    });
    this.stairs = new Stairwell(parts('stairs', HOME));
    this.street = new Street(parts('street', [0, 0, 0]));
    this.block = new Block(parts('block', [0, 0, 0]), this.street.light);
    this.avenue = new Avenue(parts('avenue', [0, 0, 0]), this.street.light);
    this.park = new Park(parts('park', [0, 0, 0]), this.street.light);
    this.stairs17 = new Stairs17(parts('stairs17', [0, KERB, 0]));
    this.stairs4 = new Stairs4(parts('stairs4', [0, KERB, 0]));
    const level = (floor: number): Vec3 => [0, KERB + floor * SEVENTEEN.storey, 0];
    this.shed = new Shed(parts('shed', [0, KERB, 0]));
    this.garage = new Garage(parts('garage', [0, KERB, 0]));
    this.places = {
      garage: this.garage,
      laundry: new Launderette(parts('laundry', [0, KERB, 0])), shed: this.shed, tilia: new Supermarket(parts('tilia', [0, KERB, 0])), depot: new Depot(parts('depot', [0, KERB, 0])),
      stairs: this.stairs, teo: new TeoFlat(parts('teo', HOME)), street: this.street, block: this.block, avenue: this.avenue, park: this.park,
      grocery: new Grocery(parts('grocery', [0, KERB, 0])), pharmacy: new Pharmacy(parts('pharmacy', [0, KERB, 0])),
      stairs17: this.stairs17, flat1a: new Flat1A(parts('flat1a', level(SEVENTEEN.a.floor))), flat2b: new Flat2B(parts('flat2b', level(SEVENTEEN.b.floor))),
      stairs4: this.stairs4, flat11: new Flat11(parts('flat11', level(FOUR.a.floor))), flat22: new Flat22(parts('flat22', level(FOUR.b.floor))),
    };
    this.sites = Object.values(this.places);
    this.distant = ([['street', 'grocery', 'pharmacy', 'stairs'], ['block'], ['avenue'], ['park']] as const).map((names) => ({ from: names[0], there: new Distant(names.map((name) => this.places[name].root)) }));
    this.farWash = new Distant([this.places.laundry.root]); this.farShed = new Distant([this.shed.root]); this.farTilia = new Distant([this.places.tilia.root]); this.farDepot = new Distant([this.places.depot.root]); this.farWorkshop = new Distant([this.garage.root]);
    this.lamps = new NearLamps([this.street, this.block, this.avenue, this.park].map(({ light }) => light));
    for (const site of this.sites) {
      this.root.add(site.root);
      for (const thing of site.things) {
        if (this.byId.has(thing.id)) throw new Error(`Two things share the id ${thing.id}`);
        this.byId.set(thing.id, thing);
      }
    }
    this.between.position.set(...HOME);
    this.between17.position.set(0, KERB, 0);
    this.storeDoor.position.set(0, KERB, 0); this.storeDoor.add(this.door('tilia-store-door').leaf);
    this.garageDoors.position.set(0, KERB, 0); this.garageDoors.add(this.garage.roller.leaf, this.door('garage-door').leaf);
    this.between4.position.set(0, KERB, 0);
    this.root.add(this.between, this.between17, this.between4, this.storeDoor, this.garageDoors);
    for (const id of ['teo-door', 'house-door']) this.share(this.door(id));
    // While the place behind a closed door is not drawn, the gaps around the leaf have to be dark. A box and not a sheet: whoever looks past the edge at an angle would see around a sheet.
    const dark = new THREE.MeshBasicMaterial({ color: '#050505', side: THREE.BackSide });
    this.storeBlinds = [0.05, -0.05].map((side) => {
      const wide = 0.3, [z0, z1] = TILIA.inner, blind = new THREE.Mesh(new THREE.BoxGeometry(wide, 2.2, z1 - z0 + 0.3), dark);
      blind.position.set(TILIA.x[1] + 0.075 + side + Math.sign(side) * (wide / 2), 1.06, (z0 + z1) / 2); this.storeDoor.add(blind); return blind;
    });
    const { roller: [r0, r1], tall, door: [g0, g1], x: [, gx], z: [, gz] } = GARAGE;
    this.garageBlinds = ([[r0 - 0.1, -0.02, gz + 0.3, r1 + 0.1, tall + 0.1, gz + 0.6], [gx + 0.26, -0.02, g0 - 0.15, gx + 0.56, 2.15, g1 + 0.15]] as const).map(([x0, y0, z0, x1, y1, z1]) => { const blind = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), dark); blind.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); this.garageDoors.add(blind); return blind; });
    const { streetDoor, doorA, doorB } = this.stairs17, { door: [h0, h1], flatDoors: [f0, f1], stairs: { x: [west, east] }, storey } = SEVENTEEN;
    for (const door of [streetDoor, doorA, doorB]) this.between17.add(door.leaf);
    this.blinds = ([[[10.1, 4.4], [10.598, 5.76]], [[10.402, 4.4], [10.9, 5.76]], [[10.9, 4], [12.4, 4.398]], [[10.9, 4.302], [12.4, 4.8]]] as const).map(([[x0, z0], [x1, z1]], i) => {
      const blind = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 2.6, z1 - z0), dark);
      blind.position.set((x0 + x1) / 2, 1.2 + i * 0.004, (z0 + z1) / 2);
      this.between.add(blind);
      return blind;
    });
    this.late = [new LateRooms([this.stairs17.root, this.places.flat1a.root, this.places.flat2b.root, this.between17], [SEVENTEEN.door[0], KERB, 0]), new LateRooms([this.stairs4.root, this.places.flat11.root, this.places.flat22.root, this.between4], [FOUR.door[0], KERB, FOUR.face])];
    // Behind the house door seen from the street, then behind the doors of both flats, seen from the stairs and from inside.
    for (const [x0, x1, z0, z1, floor] of [[h0 - 0.2, h1 + 0.2, -0.22, 0.2, 0], [west - 0.5, west - 0.055, f0 - 0.2, f1 + 0.2, 1], [west - 0.095, west + 0.35, f0 - 0.2, f1 + 0.2, 1], [east + 0.055, east + 0.5, f0 - 0.2, f1 + 0.2, 2], [east - 0.35, east + 0.095, f0 - 0.2, f1 + 0.2, 2]] as const) {
      const blind = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 2.24, z1 - z0), dark);
      blind.position.set((x0 + x1) / 2, floor * storey + 1.0, (z0 + z1) / 2);
      this.between17.add(blind);
      this.blinds.push(blind);
    }
    for (const door of [this.stairs4.streetDoor, this.stairs4.doorA, this.stairs4.doorB]) this.between4.add(door.leaf);
    const { stairs: { x: [w4, e4] }, flatDoors: [d0, d1], door: [p0, p1] } = FOUR;
    this.blinds4 = ([[p0 - 0.04, p1 + 0.04, DOOR_4 - 0.4, DOOR_4 - 0.04, 0], [w4 - 0.5, w4 - 0.055, d0 - 0.2, d1 + 0.2, 1], [w4 - 0.095, w4 + 0.35, d0 - 0.2, d1 + 0.2, 1], [e4 + 0.055, e4 + 0.5, d0 - 0.2, d1 + 0.2, 2], [e4 - 0.35, e4 + 0.095, d0 - 0.2, d1 + 0.2, 2]] as const).map(([x0, x1, z0, z1, floor]) => {
      const blind = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 2.16, z1 - z0), dark);
      blind.position.set((x0 + x1) / 2, floor * FOUR.storey + 1.03, (z0 + z1) / 2); this.between4.add(blind); return blind;
    });
  }

  /** Keeps this door of the flat or the house in sight from both sides. */
  share(door: Hinge): void { this.between.add(door.leaf); }

  onNoise(heard: (name: SoundName, at: Vec3, seconds?: number) => void): void { for (const site of this.sites) site.onNoise = heard; }

  /** Bodies come later, so they are looked for as well. */
  thing(id: string): Interactable | undefined { return this.byId.get(id) ?? this.bodies.find(({ thing }) => thing.id === id)?.thing; }
  /** Seats belong to a car, not to one of its doors. */
  nameOf(storage: string): string | null { return storage.startsWith('car-') ? en.things.car : null; }
  siteAt(at: Vec3): DistrictPlace | null { const place = districtAt(at); return place && this.places[place]; }
  /** The light of this place, for those who walk around in it. */
  lightOf(place: Outside): PlaceLight { return this.places[place].light; }
  get passages(): Passage[] { return this.sites.flatMap((site) => site.passages); }
  get ways(): Way[] { return this.sites.flatMap((site) => site.ways); }
  get bodies(): Site['bodies'] { return this.sites.flatMap((site) => site.bodies); }
  /** The rooms of number 17 and of number 4, which come and go. */
  readonly late: readonly LateRooms[];
  /** Flats that were locked and no longer keep anyone out. */
  get opened(): LockedFlat[] { return [...(this.teoOpened ? ['teo'] as const : []), ...(this.stairs17.doorB.state ? ['flat2b'] as const : []), ...(this.stairs4.doorB.state ? ['flat22'] as const : []), ...(this.shed.door_.whole ? [] : ['shed'] as const), ...(this.avenue.yardGate.whole && !this.garage.roller.free ? [] : ['garage'] as const)]; }
  /** Where somebody finds firm ground when they wake up here: on the stairs, the closest landing. */
  levelNear(at: Vec3): Vec3 { const place = districtAt(at); return place === 'stairs' ? this.stairs.levelNear(at) : place === 'stairs17' ? floorNear(at) : place === 'stairs4' ? landingOf4(at) : at; }
  /** Teo's key has been found, so his door no longer keeps anyone out. */
  private get teoOpened(): boolean { return (this.stairs.letterbox.taken || this.stairs.letterbox.forced) && (this.door('teo-door').open || this.door('teo-door').openness > 0); }
  private door(id: string): Hinge { return this.byId.get(id) as Hinge; }

  /** What the feet land on, or null inside the flat. */
  floorAt(at: Vec3): 'stepWood' | 'stepStone' | 'stepSoft' | null {
    const place = districtAt(at);
    if (place === 'flat1a' || place === 'flat2b') return at[2] > SEVENTEEN.a.bath && (place === 'flat1a' ? at[0] + HOME[0] > SEVENTEEN.a.walls[1] : at[0] + HOME[0] > SEVENTEEN.b.walls[0] && at[0] + HOME[0] < SEVENTEEN.b.walls[1]) ? 'stepStone' : 'stepWood';
    if (place === 'shed') return 'stepWood';
    if (place === 'flat11' || place === 'flat22') {
      const x = at[0] + HOME[0], z = at[2] + HOME[2], { a, b } = FOUR;
      return (place === 'flat11' ? x > a.walls.bath && z > a.walls.bedroom && z < a.walls.living : x < b.walls.bath && z > b.walls.bedroom) ? 'stepStone' : 'stepWood';
    }
    if (place === 'park' || place === 'avenue') return isSoft(at[0] + HOME[0], at[2] + HOME[2]) ? 'stepSoft' : 'stepStone';
    // Only the hall of number 17 has a floor of stone.
    if (place === 'stairs17') return at[1] + HOME[1] > KERB + 0.05 ? 'stepWood' : 'stepStone';
    if (place !== 'teo') return place && 'stepStone';
    return at[0] > 12 && at[0] < 14.2 && at[2] > 0.75 && at[2] < 2.5 ? 'stepSoft' : 'stepWood';
  }

  update(seconds: number, player: Walker): void { for (const site of this.sites) site.update(seconds, player); }

  cutPower(): void { for (const site of this.sites) site.cutPower(); }
  cutWater(): void { for (const site of this.sites) site.cutWater(); }
  save(): Record<string, number> { return Object.assign({}, ...this.sites.map((site) => site.save())) as Record<string, number>; }
  restore(states: Record<string, number>): void { for (const site of this.sites) site.restore(states); }

  /** Draws only what can be seen from `at`, in apartment coordinates. Returns whether that includes the flat. */
  look(at: Vec3, frontDoor: number): boolean {
    const here = districtAt(at), high = at[1] > -3.4, low = at[1] < 3.4 - HOME[1];
    const { stairs, teo, street, grocery, pharmacy, block, avenue, park, stairs17, flat1a, flat2b, tilia, depot } = this.places, inTilia = here === 'tilia', inDepot = here === 'depot', market = inTilia || inDepot, in4 = here === 'stairs4' || here === 'flat11' || here === 'flat22';
    const outdoors = !!here && !!PLACES[here].overlooks, next = this.door('teo-door').openness > 0;
    const flat = !here || (here === 'stairs' && high && frontDoor > 0) || (here === 'teo' && next && frontDoor > 0);
    // These lie on the same side of the road as the house of the player and the market. Nobody there looks into either.
    const beside = here === 'stairs17' || here === 'flat1a' || here === 'flat2b' || here === 'laundry';
    stairs.visible = here === 'stairs' || (!here && frontDoor > 0) || (here === 'teo' && next) || (outdoors && !beside && !in4 && at[0] + HOME[0] > FAR_AWAY.stairs && at[2] + HOME[2] > YARD.z[1]);
    if (outdoors !== this.fromOutside) {
      this.fromOutside = outdoors;
      if (outdoors) this.stairs.landings((thing) => this.upstairs.hide(thing)); else this.upstairs.showAll();
    }
    teo.visible = here === 'teo' || (next && (here === 'stairs' ? high : !here && frontDoor > 0));
    // The street lies below the windows, so it can be seen from the flats as well.
    street.visible = here !== 'stairs' || low || (high && (flat || teo.visible));
    pharmacy.visible = block.visible = avenue.visible = park.visible = street.visible;
    // Walls and houses stand between these streets, whatever way somebody looks.
    const X = at[0] + HOME[0], Y = at[1] + HOME[1] - KERB, Z = at[2] + HOME[2], behind = here === 'park' && X < PARK.square.x[0];
    const north = here === 'avenue' || here === 'park', aside = here === 'avenue' && X > FAR_AWAY.aside;
    if (here === 'avenue') block.visible = Z > FAR_AWAY.block && !aside;
    // The pharmacy looks south, and its house stands between.
    if (north || in4) pharmacy.visible = false;
    if (behind) street.visible = false;
    // Out of the supermarket one sees the avenue, and from its very door the first street beyond the barrier.
    if (market) { block.visible = pharmacy.visible = false; street.visible = inTilia && X < TILIA.x[0] + 2.2; park.visible = inTilia; }
    if (here === 'garage') { block.visible = pharmacy.visible = street.visible = false; avenue.visible = park.visible = true; }
    if ((here === 'block' && Z < YARD.z[1]) || here === 'shed') avenue.visible = false;
    if (here === 'block' && X < FAR_AWAY.park) park.visible = false;
    this.avenue.onlyShell(here === 'block' && X < FAR_AWAY.avenue);
    // Behind the front door seen from the landing and from the hall, then the same for Teo's.
    [stairs.visible && !flat, flat && !stairs.visible, stairs.visible && !teo.visible, teo.visible && !stairs.visible].forEach((on, i) => { this.blinds[i]!.visible = on; });
    // Number 17 is empty behind its painted front until somebody is inside, or close to an open door.
    const { streetDoor, doorA, doorB } = this.stairs17, inA = here === 'flat1a', inB = here === 'flat2b', { storey, door } = SEVENTEEN;
    const passing = isOpen(here) && streetDoor.openness > 0 && Math.hypot(X - door[0], at[2]) < 30;
    stairs17.visible = here === 'stairs17' || passing || (inA && doorA.openness > 0) || (inB && doorB.openness > 0);
    const level = (floor: number) => here === 'stairs17' && Y > (floor - 0.75) * storey && Y < (floor + 1) * storey;
    flat1a.visible = inA || (doorA.openness > 0 && level(1)); flat2b.visible = inB || (doorB.openness > 0 && level(2));
    const { visible } = stairs17;
    // A door that stands open lies in the flat, and so does the side that is seen from there.
    for (const [door, flat, inside] of [[doorA, flat1a, inA], [doorB, flat2b, inB]] as const) (inside || door.openness > 0.5 ? flat : stairs17).shineOn(door.leaf);
    [!visible, visible && !flat1a.visible, inA && !visible, visible && !flat2b.visible, inB && !visible].forEach((on, i) => { this.blinds[4 + i]!.visible = on; });
    // Number 4 is as empty behind its front.
    {
      const { streetDoor, doorA, doorB } = this.stairs4, { stairs4, flat11, flat22 } = this.places, inA = here === 'flat11', inB = here === 'flat22';
      const passing = isOpen(here) && streetDoor.openness > 0 && Z > FOUR.face && Math.hypot(X - FOUR.door[0], Z - FOUR.face) < 30;
      stairs4.visible = here === 'stairs4' || passing || (inA && doorA.openness > 0) || (inB && doorB.openness > 0);
      const level = (floor: number) => here === 'stairs4' && Y > (floor - 0.75) * FOUR.storey && Y < (floor + 1) * FOUR.storey;
      flat11.visible = inA || (doorA.openness > 0 && level(1)); flat22.visible = inB || (doorB.openness > 0 && level(2));
      for (const [door, flat, inside] of [[doorA, flat11, inA], [doorB, flat22, inB]] as const) (inside || door.openness > 0.5 ? flat : stairs4).shineOn(door.leaf);
      (here === 'stairs4' && streetDoor.openness < 0.5 ? stairs4 : park).shineOn(streetDoor.leaf);
      [!stairs4.visible, stairs4.visible && !flat11.visible, inA && !stairs4.visible, stairs4.visible && !flat22.visible, inB && !stairs4.visible].forEach((on, i) => { this.blinds4[i]!.visible = on; });
      this.between4.visible = park.visible || stairs4.visible || flat11.visible || flat22.visible;
    }
    // Those who stand further away see the front of the launderette and of the shed, with nothing behind them.
    const near = here === 'block' || here === 'laundry' || here === 'shed', wash = near || (here === 'street' && X < FAR_AWAY.launderette), hut = near && Z < FAR_AWAY.shed;
    this.places.laundry.visible = wash; this.places.shed.visible = hut;
    this.block.farWash.visible = !wash; this.block.farShed.visible = !hut;
    const washDoor = this.door('laundry-door'), hutDoor = this.shed.door_;
    (here === 'stairs17' && streetDoor.openness < 0.5 ? stairs17 : block).shineOn(streetDoor.leaf);
    (here === 'laundry' && washDoor.openness < 0.5 ? this.places.laundry : this.block).shineOn(washDoor.leaf);
    (here === 'shed' && hutDoor.openness < 0.5 ? this.shed : this.block).shineOn(hutDoor.leaf); this.block.shineOn(this.shed.padlock);
    const inner = this.door('tilia-store-door'), ajar = inner.openness > 0, from = (x: number, z: number, near: number) => here === 'avenue' && Math.hypot(X - x, Z - z) < near;
    tilia.visible = inTilia || (inDepot && ajar) || (X < TILIA.x[0] && from(TILIA.x[0], (TILIA.gap[0] + TILIA.gap[1]) / 2, FAR_AWAY.tilia));
    depot.visible = inDepot || (tilia.visible && ajar) || (Z > DEPOT.z[1] && from((DEPOT.ramp[0] + DEPOT.ramp[1]) / 2, DEPOT.z[1], FAR_AWAY.ramp));
    if (depot.visible && ajar) tilia.visible = true;
    this.avenue.farTilia.visible = avenue.visible && !tilia.visible; this.avenue.farDepot.visible = avenue.visible && !depot.visible;
    this.storeDoor.visible = tilia.visible || depot.visible; this.storeBlinds[0]!.visible = !depot.visible; this.storeBlinds[1]!.visible = !tilia.visible;
    (!inTilia && !(inDepot && inner.openness > 0.5) ? depot : tilia).shineOn(inner.leaf);
    // The workshop: through its roller door from the street, and through its door from the yard.
    const { garage } = this.places, inside = here === 'garage', { roller } = this.garage, back = this.door('garage-door');
    garage.visible = inside || (roller.openness > 0 && Z > GARAGE.z[1] && from((GARAGE.roller[0] + GARAGE.roller[1]) / 2, GARAGE.z[1], FAR_AWAY.garage)) || (back.openness > 0 && X > GARAGE.x[1] && Z < GARAGE.z[1] && here === 'avenue');
    this.avenue.farGarage.visible = avenue.visible && !garage.visible; this.garageDoors.visible = avenue.visible || garage.visible; for (const blind of this.garageBlinds) blind.visible = false;
    (inside && roller.openness < 0.5 ? garage : avenue).shineOn(roller.leaf); (inside || back.openness > 0.5 ? garage : avenue).shineOn(back.leaf);
    grocery.visible = (outdoors && !market && !inside && !beside && !behind && !aside && !(here === 'avenue' && Z < FAR_AWAY.market)) || (here === 'stairs' && low);
    // From further away, and from nine floors up, the shops of the first street are only their fronts.
    const flatFront = in4 || (here === 'block' && X < FAR_AWAY.shops[0]) || (here === 'avenue' && Z < FAR_AWAY.shops[1]);
    this.street.farGrocery.visible = flatFront && grocery.visible; this.street.farPharmacy.visible = (flatFront || Y > FAR_AWAY.above) && pharmacy.visible;
    if (flatFront) grocery.visible = false;
    if (this.street.farPharmacy.visible) pharmacy.visible = false;
    return flat;
  }

  /** Right before a picture is drawn. Inside number 17 the street is only drawn when a window, or the open house door, is in view, also through the open door of a flat. */
  glimpse(eyes: THREE.PerspectiveCamera, here: Place): boolean {
    const market = here === 'tilia' || here === 'depot', { tilia, depot } = this.places;
    const { garage } = this.places, inside = here === 'garage';
    if (!market && !inside && !(here === 'avenue' && (tilia.visible || depot.visible || garage.visible)) && here !== 'stairs17' && here !== 'flat1a' && here !== 'flat2b' && here !== 'stairs4' && here !== 'flat11' && here !== 'flat22') return true;
    const { street, pharmacy, block, avenue, park } = this.places, { streetDoor, doorA, doorB } = this.stairs17, { x, z } = eyes.position;
    const view: View = { x, z, middle: Math.atan2(-Math.sin(eyes.rotation.y), -Math.cos(eyes.rotation.y)), half: sideways(eyes.fov, eyes.aspect, eyes.rotation.x) };
    if (here === 'stairs4' || here === 'flat11' || here === 'flat22') return this.glimpse4(view, here);
    const back = this.door('garage-door').openness > 0, out_ = () => (this.garage.roller.openness > 0 && !!through(view, ROLLER_GAP)) || (back && !!through(view, YARD_GAP));
    if (inside) { if (!out_()) { avenue.visible = park.visible = false; for (const blind of this.garageBlinds) blind.visible = true; } return true; }
    if (here === 'avenue') {
      if (garage.visible && !out_()) garage.visible = false;
      // Each room through its own opening, or through the other one and the door between both.
      const front = through(view, FRONT_GAP), ramp = z > RAMP_GAP[1] - 0.3 ? through(view, RAMP_GAP) : null, ajar = this.door('tilia-store-door').openness > 0;
      if (!(front && x < TILIA.x[0]) && !(ajar && ramp && through(ramp, STORE_GAP))) tilia.visible = false;
      if (!ramp && !(ajar && front && through(front, STORE_GAP))) depot.visible = false;
      return true;
    }
    if (market) {
      const next = this.door('tilia-store-door').openness > 0 ? through(view, STORE_GAP) : null, [front, ramp] = here === 'tilia' ? [view, next] : [next, view];
      const seen = (!!front && !!through(front, FRONT_GAP)) || (!!ramp && !!through(ramp, RAMP_GAP));
      if (!seen) street.visible = avenue.visible = park.visible = false;
      // The other room is only there through its door. People in this one are always drawn.
      if (!next) this.places[here === 'tilia' ? 'depot' : 'tilia'].visible = false;
      return true;
    }
    const out = (place: keyof typeof OUTLOOK, from: View | null): boolean => !!from && (OUTLOOK[place].some((gap) => through(from, gap)) || (place === 'stairs17' && streetDoor.openness > 0 && !!through(from, HOUSE_DOOR)));
    const { stairs: { x: [west, east] }, flatDoors: [z0, z1] } = SEVENTEEN, by = (door: Hinge, at: number): View | null => (door.openness > 0 ? through(view, [at, z0, at, z1]) : null);
    const seen = out(here, view) || (here === 'stairs17' ? out('flat1a', by(doorA, west)) || out('flat2b', by(doorB, east)) : out('stairs17', here === 'flat1a' ? by(doorA, west) : by(doorB, east)));
    if (!seen) street.visible = pharmacy.visible = block.visible = avenue.visible = park.visible = false;
    return seen;
  }

  /** The same for number 4. Each side of the house overlooks other streets. */
  private glimpse4(view: View, here: 'stairs4' | 'flat11' | 'flat22'): boolean {
    const { street, grocery, block, avenue, park } = this.places, { streetDoor, doorA, doorB } = this.stairs4, { a, b, stairs: { x: [west, east] }, flatDoors: [z0, z1] } = FOUR;
    const sides = { stairs4: [['south', SIDE_4.south(west, east)]], flat11: [['south', SIDE_4.south(...a.x)], ['west', SIDE_4.west], ['north', SIDE_4.north(...a.x)]], flat22: [['south', SIDE_4.south(...b.x)], ['east', SIDE_4.east], ['north', SIDE_4.north(b.back, b.x[1])]] } as const;
    const seen = new Set<keyof typeof SIDE_4>(), by = (door: Hinge, at: number): View | null => (door.openness > 0 ? through(view, [at, z0, at, z1]) : null);
    const out = (place: keyof typeof sides, from: View | null) => { if (!from) return; for (const [side, gap] of sides[place]) if (through(from, gap)) seen.add(side); if (place === 'stairs4' && streetDoor.openness > 0 && through(from, DOOR_GAP_4)) seen.add('south'); };
    out(here, view);
    if (here === 'stairs4') { out('flat11', by(doorA, west)); out('flat22', by(doorB, east)); } else out('stairs4', here === 'flat11' ? by(doorA, west) : by(doorB, east));
    const south = seen.has('south'), any = seen.size > 0;
    // In the west lies nothing but the park and the houses behind it, in the north the avenue and the park.
    if (!south) grocery.visible = this.street.farGrocery.visible = false;
    street.visible &&= south || seen.has('east'); block.visible &&= south || seen.has('west'); avenue.visible &&= south || seen.has('east') || seen.has('north'); park.visible &&= any;
    return any;
  }

  /** Decides which cars are locked. The same seed locks the same ones. */
  lockCars(seed: number): void { this.street.lockCars(seed); this.block.lockCars(seed); this.avenue.lockCars(seed); }
  /** Before a picture is drawn: how finely each car has to be shown. */
  lookAt(eyes: THREE.Camera): void { const { x, y, z } = eyes.position, in_ = y < FAR_AWAY.above ? streetAt(x, z) : null;
    for (const { from, there } of this.distant) there.look(in_ === from ? null : eyes.position);
    const from = (x: number, z: number, near: number) => (Math.hypot(eyes.position.x - x, eyes.position.z - z) < near ? null : eyes.position);
    this.farWash.look(from((LAUNDRY.x[0] + LAUNDRY.x[1]) / 2, 2, 11)); this.farShed.look(from((SHED.x[0] + SHED.x[1]) / 2, SHED.z[1], 7)); this.farTilia.look(from(TILIA.x[0] + 3, -58.8, 11)); this.farDepot.look(from((DEPOT.ramp[0] + DEPOT.ramp[1]) / 2, DEPOT.z[1], 9)); this.farWorkshop.look(from(21.5, -84, 9));
    for (const street of [this.street, this.block, this.avenue, this.park]) street.look(eyes); this.lamps.update(eyes.position); }
  /** The part of the west barrier that can be cut. */
  get wire(): Wire { return this.street.wire; }
  get fence(): Fence { return this.street.fenced; }
  /** Shapes of the streets behind the barriers, as they come and go. */
  mount(part: Part, ...rest: [MaterialName, THREE.BufferGeometry]): THREE.Mesh { return (part.startsWith('s') ? this.block : part.startsWith('n') ? this.avenue : this.park).mount(part, ...rest); }
  showPart(part: Part, on: boolean): void { for (const street of [this.block, this.avenue, this.park]) street.showPart(part, on); }
  /** Whether anything under the open sky is drawn. */
  get streetSeen(): boolean { const { street, block, avenue, park } = this.places; return street.visible || block.visible || avenue.visible || park.visible; }

  /** How bright the outside is drawn, as for the city behind it. */
  brighten(gain: number): void { this.places.street.light.uGain.value = gain; }

  /** Light of the street, for whatever falls there. */
  get outdoors(): PlaceLight { return this.places.street.light; }
  /** Rain, fog and snow in the street. */
  weather(conditions: Conditions, seconds: number, here: string | null): void {
    const { outdoors, places } = this;
    weatherAir(outdoors, conditions, seconds);
    // The air inside a house is clear, but not the air in front of its windows.
    for (const name of CLOSED) {
      const { light } = places[name], window = (name === 'tilia' || name === 'depot') && (here === 'tilia' || here === 'depot') ? false : PLACES[name].overlooks ? here !== name : isOpen(here);
      light.uHorizon.value.copy(outdoors.uHorizon.value);
      light.uGain.value = outdoors.uGain.value;
      light.uHaze.value = outdoors.uHaze.value;
      light.uFog.value = window ? outdoors.uFog.value : 0;
    }
  }

  relight(day: DayLight): void { for (const site of this.sites) if (site.visible) site.relight(day); }

  /** Light on the hands at this point in the world, or null inside the flat. */
  shineOn(at: Vec3, eyes: THREE.Vector3): THREE.Vector3 | null {
    const site = this.siteAt(at), sum = site && lightAt(site.light, eyes);
    // Lamps shine across the borders between the streets.
    const open = [this.street, this.block, this.avenue, this.park] as const;
    if (sum && open.some((one) => one === site)) for (const other of open) if (other !== site) addLamps(sum, other.light, eyes);
    return sum;
  }

  dispose(): void {
    for (const site of this.sites) site.dispose();
    for (const doors of [this.between, this.between17, this.between4]) doors.traverse((object) => { if (object instanceof THREE.Mesh && !object.userData.shared) object.geometry.dispose(); });
  }
}
