import type { Way } from '../flames';
import { en } from '../../i18n/en';
import * as THREE from 'three';
import type { Passage } from '../../audio/hearing';
import type { SoundName } from '../../audio/synth';
import type { Belongings } from '../../inventory/Belongings';
import type { Physics, Vec3 } from '../../physics/Physics';
import type { DayLight } from '../dayLight';
import type { Hinge, Interactable, Walker, Wire } from '../apartment/interactables';
import type { Materials } from '../apartment/materials';
import type { Site } from '../apartment/Site';
import { Grocery } from './Grocery';
import { CLOSED, PLACES, districtAt, isOpen, type Outside } from '../../geo/places';
import { HOME, KERB, STREET } from './layout';
import { NearLamps, addLamps, lightAt, type PlaceLight } from './light';
import { weatherAir } from '../air';
import type { Conditions } from '../../core/Weather';
import type { DistrictPlace, PlaceParts } from './Place';
import { Pharmacy } from './Pharmacy';
import { FAR_AWAY } from '../../balance/world';
import { Distant, Hidden } from '../distant';
import { Block } from './Block';
import { Stairwell } from './Stairwell';
import { Street } from './Street';
import { TeoFlat } from './Teo';

/** Everything outside the front door: which place is where, what can be seen from here, and what is left in it. */
export class District {
  readonly root = new THREE.Group();
  readonly stairs: Stairwell;
  readonly street: Street;
  readonly block: Block;
  private readonly places: Record<Outside, DistrictPlace>;
  readonly sites: readonly DistrictPlace[];
  private readonly byId = new Map<string, Interactable>();
  /** Doors between two places. They are seen from both sides, also while one of the places is not drawn. */
  /** Lamps of both streets, for rain and mist. */
  readonly lamps: NearLamps;
  private readonly between = new THREE.Group();
  private readonly blinds: THREE.Mesh[];
  /** Doors on the upper landings. Nobody can see them from the street. */
  private readonly upstairs = new Hidden();
  private fromOutside = false;
  private readonly distant: Distant;

  constructor(physics: Physics, materials: Materials, belongings: Belongings) {
    const parts = (place: Outside, origin: Vec3): PlaceParts => ({
      physics, belongings, materials: (light) => materials.under(light),
      ground: (at) => (districtAt(at) === place ? [at[0] + HOME[0] - origin[0], at[1] + HOME[1] - origin[1], at[2] + HOME[2] - origin[2]] : null),
    });
    this.stairs = new Stairwell(parts('stairs', HOME));
    this.street = new Street(parts('street', [0, 0, 0]));
    this.block = new Block(parts('block', [0, 0, 0]), this.street.light);
    this.places = {
      stairs: this.stairs, teo: new TeoFlat(parts('teo', HOME)), street: this.street, block: this.block,
      grocery: new Grocery(parts('grocery', [0, KERB, 0])), pharmacy: new Pharmacy(parts('pharmacy', [0, KERB, 0])),
    };
    this.sites = Object.values(this.places);
    this.distant = new Distant(['street', 'grocery', 'pharmacy'].map((name) => this.places[name as Outside].root));
    this.lamps = new NearLamps([this.street.light, this.block.light]);
    for (const site of this.sites) {
      this.root.add(site.root);
      for (const thing of site.things) {
        if (this.byId.has(thing.id)) throw new Error(`Two things share the id ${thing.id}`);
        this.byId.set(thing.id, thing);
      }
    }
    this.between.position.set(...HOME);
    this.root.add(this.between);
    for (const id of ['teo-door', 'house-door']) this.share(this.door(id));
    // While the place behind a closed door is not drawn, the gaps around the leaf have to be dark. A box and not a sheet: whoever looks past the edge at an angle would see around a sheet.
    const dark = new THREE.MeshBasicMaterial({ color: '#050505', side: THREE.BackSide });
    this.blinds = ([[[10.1, 4.4], [10.598, 5.76]], [[10.402, 4.4], [10.9, 5.76]], [[10.9, 4], [12.4, 4.398]], [[10.9, 4.302], [12.4, 4.8]]] as const).map(([[x0, z0], [x1, z1]], i) => {
      const blind = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 2.6, z1 - z0), dark);
      blind.position.set((x0 + x1) / 2, 1.2 + i * 0.004, (z0 + z1) / 2);
      this.between.add(blind);
      return blind;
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
  /** Teo's key has been found, so his door no longer keeps anyone out. */
  get teoOpened(): boolean { return (this.stairs.letterbox.taken || this.stairs.letterbox.forced) && (this.door('teo-door').open || this.door('teo-door').openness > 0); }
  private door(id: string): Hinge { return this.byId.get(id) as Hinge; }

  /** What the feet land on, or null inside the flat. */
  floorAt(at: Vec3): 'stepWood' | 'stepStone' | 'stepSoft' | null {
    const place = districtAt(at);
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
    const { stairs, teo, street, grocery, pharmacy, block } = this.places;
    const outdoors = !!here && !!PLACES[here].overlooks, next = this.door('teo-door').openness > 0;
    const flat = !here || (here === 'stairs' && high && frontDoor > 0) || (here === 'teo' && next && frontDoor > 0);
    stairs.visible = here === 'stairs' || (!here && frontDoor > 0) || (here === 'teo' && next) || (outdoors && at[0] + HOME[0] > FAR_AWAY.stairs);
    if (outdoors !== this.fromOutside) {
      this.fromOutside = outdoors;
      if (outdoors) this.stairs.landings((thing) => this.upstairs.hide(thing)); else this.upstairs.showAll();
    }
    teo.visible = here === 'teo' || (next && (here === 'stairs' ? high : !here && frontDoor > 0));
    // The street lies below the windows, so it can be seen from the flats as well.
    street.visible = here !== 'stairs' || low || (high && (flat || teo.visible));
    pharmacy.visible = block.visible = street.visible;
    // Behind the front door seen from the landing and from the hall, then the same for Teo's.
    [stairs.visible && !flat, flat && !stairs.visible, stairs.visible && !teo.visible, teo.visible && !stairs.visible].forEach((on, i) => { this.blinds[i]!.visible = on; });
    grocery.visible = outdoors || (here === 'stairs' && low);
    return flat;
  }

  /** Decides which cars are locked. The same seed locks the same ones. */
  lockCars(seed: number): void { this.street.lockCars(seed); this.block.lockCars(seed); }
  /** Before a picture is drawn: how finely each car has to be shown. */
  lookAt(eyes: THREE.Camera): void { this.distant.look(eyes.position.x < STREET.west ? eyes.position : null); this.street.look(eyes); this.block.look(eyes); this.lamps.update(eyes.position); }
  /** The part of the west barrier that can be cut. */
  get wire(): Wire { return this.street.wire; }
  get streetSeen(): boolean { return this.places.street.visible; }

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
      const { light } = places[name], window = PLACES[name].overlooks ? here !== name : isOpen(here);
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
    // Lamps shine across the border between the two streets.
    if (site === this.street) addLamps(sum!, this.block.light, eyes); else if (site === this.block) addLamps(sum!, this.street.light, eyes);
    return sum;
  }

  dispose(): void {
    for (const site of this.sites) site.dispose();
    this.between.traverse((object) => { if (object instanceof THREE.Mesh && !object.userData.shared) object.geometry.dispose(); });
  }
}
