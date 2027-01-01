import { ItemThing } from '../world/items/ItemViews';
import { LOOKS } from '../world/items/looks';
import type { Way } from '../world/flames';
import { TIME } from '../balance/time';
import { createProfile, type DifficultyProfile } from '../balance/difficulty';
import { MOVEMENT } from '../balance/movement';
import { NEEDS, SLEEP, SUCCESSOR } from '../balance/needs';
import { en } from '../i18n/en';
import { BODY, Belongings, bagOf, type FlameRefusal, type Meal, type MealRefusal } from '../inventory/Belongings';
import { infoOf, portionOf, portionsIn, type Stack } from '../inventory/Store';
import { Physics, type Vec3 } from '../physics/Physics';
import { Needs } from '../player/Needs';
import { Illness, type Around } from '../player/Illness';
import { Gait } from '../player/Gait';
import { PlayerController, type MoveInput } from '../player/PlayerController';
import { SAVE_VERSION, SaveError, readState, type RunState } from '../save/RunState';
import { APARTMENT_ORIGIN, ARRIVAL, Apartment, START } from '../world/apartment/Apartment';
import { District } from '../world/district/District';
import { MEAL_POT, MEAL_ROOM, MEAL_SPOT } from '../world/items/cooking';
import type { Heat } from './Kitchen';
import { about, districtAt, isOpen } from '../geo/places';
import { WORLD_RULES } from '../geo/sectors';
import { SHUT_IN_DOORS } from '../world/district/Stairwell';
import { GAP, underShelter } from '../world/district/layout';
import { stockArms, stockBlock, stockCamping, stockCars, stockCrafts, stockDistrict, stockGear, stockJugs, stockKitchen, stockLuggage, stockPantry, stockCourtyard, stockNorth, stockSeventeen, stockTilia, stockFour, stockGarage, takenByOthers } from '../world/district/loot';
import type { Passage, Place } from '../audio/hearing';
import type { SoundName } from '../audio/synth';
import { DOUSE, FLAME, ITEMS } from '../balance/items';
import { damageOf, WEAPONS } from '../balance/weapons';
import { Bed, Curtains, type Hinge, isForced, Openable, Tap, type Wire, type Interactable, type UseResult } from '../world/apartment/interactables';
import type { Site } from '../world/apartment/Site';
import type { Materials, RoomLight } from '../world/apartment/materials';
import { supply } from '../world/apartment/supplies';
import { Call } from '../story/Call';
import { forecast, pressure } from '../story/forecast';
import { Story } from '../story/Story';
import { HOUSE, LIGHTNING, TRAVEL } from '../balance/climate';
import { AIR, ILLNESS } from '../balance/disease';
import { CLOUDY, FIRE } from '../balance/cooking';
import { CHECKPOINT, CUTTING, unwatched } from '../balance/barrier';
import { BENCH_SPOT, WEAR, WORN_OUT } from '../balance/crafting';
import { Cookbook } from './Cookbook';
import { Kitchen, type CookEnd } from './Kitchen';
import { Workshop, type WorkEnd } from './Workshop';
import { People } from '../people/People';
import { Contagion, airRoom, susceptibility, type Source } from './Contagion';
import { EventBus } from './EventBus';
import { GameClock, MINUTES_PER_DAY } from './GameClock';
import { Utilities } from './Utilities';
import { ROOM_AIR, Weather, spoiling, type Air, type Conditions, type Outlook } from './Weather';

/** Ends of a sleep. `woken` means the body would not let the player sleep on. */
export type Waking = 'rested' | 'woken' | 'floor';

/** Why a workbench cannot be built here. */
export type NoSpot = 'notHere' | 'noRoom' | 'inTheWay';
/** Why a fire cannot be made here. */
export type NoFire = 'notOutside' | 'weather' | 'noRoom';
const BENCH_ROOMS: ReadonlySet<Place> = new Set<Place>(['bedroom', 'living', 'kitchen']);

/** One playthrough: its rules and everything that changes while playing. */
export class Run {
  readonly bus = new EventBus();
  readonly clock = new GameClock(TIME, this.bus);
  readonly physics = new Physics();
  readonly belongings = new Belongings();
  readonly apartment: Apartment;
  /** Everything outside the front door. */
  readonly district: District;
  readonly player: PlayerController;
  readonly utilities: Utilities;
  /** Making and repairing. */
  readonly workshop: Workshop;
  /** The stove, and what is cooked on it. */
  readonly kitchen: Kitchen;
  readonly cookbook: Cookbook;
  readonly needs: Needs;
  readonly weather: Weather;
  /** The weather of this moment. */
  sky: Conditions;
  /** Where the disease is, and whether the player has it. Hidden: the game only shows what a body feels. */
  readonly contagion: Contagion;
  readonly illness: Illness;
  /** Everybody else in the district. */
  readonly people: People;
  /** Real seconds until the next cough of the player, and what was last breathed in. */
  private untilCough = 20;
  breathing = 0;
  /** Places whose stale air was mentioned, and when in clock minutes. */
  private readonly staleTold = new Map<Place, number>();
  private fell = false;
  private noticed = { seen: -1, told: -1 };
  /** Real seconds until the next flash. */
  private untilFlash = 6;
  readonly story: Story;
  readonly call: Call;
  /** How the body moves while walking, and when each foot comes down. */
  readonly gait = new Gait();
  /** Set while the player sleeps. */
  sleeping: { readonly hours: number; readonly until: number; readonly quality: number } | null = null;
  /** Clock minutes when this run began, for telling how long it lasted. */
  startedAt = this.clock.totalMinutes;
  /** What the player is looking at and can use. */
  focus: Interactable | null = null;
  /** Metres from the eyes to what is in view. */
  focusDistance: number = MOVEMENT.reach;

  /** What was eaten and drunk since midnight. Only for the inventory; `needs` holds the body. */
  today = { kcal: 0, ml: 0 };

  /** Which rules made this world. An old run keeps its own. */
  readonly rules: number;
  /** Names this run among the saves. */
  readonly id: string;
  /** 1 for the first person, one more for each who came after. */
  survivor = 1;

  /** `seed` decides which supplies are found. The same seed gives the same home. */
  constructor(readonly difficulty: DifficultyProfile, materials: Materials, light: RoomLight, readonly seed = 1, saved?: RunState) {
    this.id = saved?.run ?? crypto.randomUUID();
    this.rules = saved?.world.rules ?? WORLD_RULES;
    this.needs = new Needs(difficulty.values.needsRate, this.bus);
    this.contagion = new Contagion(seed, difficulty.values.infectedPeople, SHUT_IN_DOORS);
    this.illness = new Illness(difficulty.values, this.bus, (seed ^ 0x1f83d9ab) >>> 0);
    this.weather = new Weather(seed, difficulty.values.severeWeather);
    this.sky = this.weather.at(this.clock.totalMinutes);
    this.apartment = new Apartment(this.physics, materials, light, this.belongings, (at) => (districtAt(at) ? null : at));
    this.district = new District(this.physics, materials, this.belongings);
    this.district.share(this.thing('front-door') as Hinge);
    if (!saved) { supply(this.belongings, difficulty.values, seed); stockDistrict(this.belongings, difficulty.values, seed); stockLuggage(this.belongings, difficulty.values, seed); stockGear(this.belongings, difficulty.values, seed); stockArms(this.belongings, difficulty.values, seed); stockCrafts(this.belongings, difficulty.values, seed); stockKitchen(this.belongings, difficulty.values, seed); stockCamping(this.belongings, difficulty.values, seed); stockPantry(this.belongings, difficulty.values, seed); stockCars(this.belongings, difficulty.values, seed); stockJugs(this.belongings); stockBlock(this.belongings, difficulty.values, seed); stockSeventeen(this.belongings, difficulty.values, seed); stockCourtyard(this.belongings, difficulty.values, seed); stockNorth(this.belongings, difficulty.values, seed); stockTilia(this.belongings, difficulty.values, seed); stockGarage(this.belongings, difficulty.values, seed); stockFour(this.belongings, difficulty.values, seed); }
    this.story = new Story(this.clock, this.bus, this.belongings);
    this.call = new Call(this.story, this.bus);
    const pries = () => { const tool = this.belongings.inHand; return !!tool && !!ITEMS[tool.kind].pries && tool.left !== 0; };
    for (const site of this.district.sites) for (const thing of site.things) if (isForced(thing)) {
      thing.canPry = pries;
      thing.alert = (how) => {
        if (how === 'force' && pries()) this.wearHand(WEAR.force);
        this.bus.emit('broken', { at: thing.at.map((v, i) => v + site.origin[i]!) as unknown as Vec3, how });
      };
    }
    const cutter = () => { const tool = this.belongings.inHand; return tool && ITEMS[tool.kind].cuts && tool.left !== 0 ? tool : null; };
    for (const door of [this.district.shed.door_, this.district.block.backGate, this.district.avenue.yardGate]) { door.canCut = () => !!cutter(); door.blunted = () => this.wearHand(CUTTING.wear); }
    this.district.wire.refusal = () => this.noCutting(this.district.wire);
    this.district.fence.report = () => this.atFence();
    this.district.lockCars(seed);
    const noise = (name: SoundName, at: Vec3, seconds?: number) => this.bus.emit('sound', { name, at, ...(seconds ? { seconds } : {}) });
    this.apartment.onNoise = noise;
    this.apartment.barometer.report = () => forecast(this);
    this.district.onNoise(noise);
    // Before food ages, so the hour after a cut already counts as warm.
    this.utilities = new Utilities(this.clock, this.bus, difficulty.values);
    this.bus.on('city:cut', ({ what }) => {
      if (what === 'water') { this.apartment.cutWater(); return this.district.cutWater(); }
      this.apartment.cutPower();
      this.kitchen.hob.power = false;
      this.district.cutPower();
      this.belongings.cutPower();
    });
    this.bus.on('clock:hour', () => { this.belongings.spoiling = spoiling(this.indoors); this.belongings.pass(1); takenByOthers(this.belongings, difficulty.values.lootTaken, seed, Math.floor(this.clock.totalMinutes / 60), this.here, this.district.opened); });
    this.bus.on('clock:hour', () => this.withdraw());
    this.bus.on('clock:day', () => { this.today = { kcal: 0, ml: 0 }; });
    for (const thing of [this.apartment, ...this.district.sites].flatMap(({ things }) => things)) if (thing instanceof Tap) thing.cloudy = () => this.utilities.cloudy;
    this.people = new People(this);
    this.workshop = new Workshop(this);
    this.kitchen = new Kitchen(this);
    this.cookbook = new Cookbook(this.bus);
    this.player = new PlayerController(this.physics, [0, 1, 2].map((i) => APARTMENT_ORIGIN[i]! + START[i]!) as unknown as Vec3);
    if (saved) {
      try { this.restore(saved); } catch (error) {
        this.dispose();
        throw error instanceof SaveError ? error : new SaveError('damaged', String(error));
      }
    }
  }

  /** Continues a saved run. Throws a SaveError when the save cannot be used. */
  static from(saved: unknown, materials: Materials, light: RoomLight): Run {
    const state = readState(saved);
    return new Run(createProfile(state.choices), materials, light, state.seed, state);
  }

  /** Everything needed to continue from exactly here. */
  save(look: { yaw: number; pitch: number; crouch: boolean }): RunState {
    const { health, food, water, rest, warmth, wet, stamina, winded, upset } = this.needs;
    const { x, y, z } = this.player.position;
    this.moveAir();
    return structuredClone({
      version: SAVE_VERSION, run: this.id, choices: this.difficulty.choices, seed: this.seed, world: { rules: this.rules },
      minutes: this.clock.totalMinutes, startedAt: this.startedAt, survivor: this.survivor, today: this.today,
      needs: { health, food, water, rest, warmth, wet, stamina, winded, upset }, sleeping: this.sleeping,
      player: { at: [x, y, z], yaw: look.yaw, pitch: look.pitch, crouch: look.crouch },
      city: { power: this.utilities.power, water: this.utilities.water, since: this.utilities.since },
      belongings: this.belongings.save(), things: { ...this.apartment.save(), ...this.district.save() }, stocked: true, luggage: true, gear: true, jugs: true, cars: true, arms: true, crafts: true, kitchen: true, camping: true, pantry: true, block: true, seventeen: true, courtyard: true, north: true, tilia: true, garage: true, four: true, recipes: this.cookbook.save(), work: this.workshop.save(),
      story: this.story.state, weather: { ...this.noticed }, illness: this.illness.state, air: this.contagion.air, people: this.people.save(),
      bodies: this.bodies.map(({ thing, store, at, turn }) => ({ id: thing.id, rows: store.height, at, turn })),
    } satisfies RunState);
  }

  // ---------------------------------------------------------------- the barrier in the west

  /** Wire that is being cut, and the seconds at this strand. `first` until the tool is up. */
  cutting: { wire: Wire; time: number; first: boolean } | null = null;
  /** Why the wire cannot be cut now, or null. */
  private noCutting(wire: Wire): string | null {
    const { inHand, belt } = this.belongings, tool = inHand && ITEMS[inHand.kind].cuts ? inHand : belt.stacks.find(({ kind }) => ITEMS[kind].cuts);
    if (wire.open) return en.barrier;
    if (!unwatched(this.clock.hours)) return en.wire.day;
    if (!tool) return this.belongings.within([]).some(({ kind }) => ITEMS[kind].cuts) ? en.wire.hand : en.wire.tool;
    return tool.left === 0 ? en.wire.worn : null;
  }
  /** Bolt cutters on the belt come into the hand by themselves. */
  startCutting(wire: Wire): void {
    const { belongings } = this, own = belongings.belt.stacks.find(({ kind }) => ITEMS[kind].cuts);
    if (own && !(belongings.inHand && ITEMS[belongings.inHand.kind].cuts)) belongings.hold(own.x);
    this.cutting ??= { wire, time: 0, first: true };
  }
  /** What the rest of the line says to somebody with bolt cutters: where they would be of use. */
  private atFence(): string {
    if (!this.belongings.within([]).some(({ kind }) => ITEMS[kind].cuts)) return en.barrier;
    const x = this.at[0] + APARTMENT_ORIGIN[0], z = this.at[2] + APARTMENT_ORIGIN[2], [z0, z1] = GAP.z;
    if (Math.abs(x - GAP.wire) > 3) return en.wire.line;
    // Facing the wire, north is on the right in the first street, and on the left behind it.
    return en.wire.elsewhere(Math.max(1, Math.round((z > z1 ? z - z1 : z0 - z) / 0.7)), (z > z1) === (x > GAP.wire) ? 'right' : 'left');
  }
  stopCutting(): void { this.cutting = null; }
  /** Metres to the closest point of the gap, not to its middle. */
  private fromWire(): number {
    const x = this.at[0] + APARTMENT_ORIGIN[0], z = this.at[2] + APARTMENT_ORIGIN[2], [z0, z1] = GAP.z;
    return Math.hypot(GAP.wire - x, Math.max(z0 - z, 0, z - z1));
  }
  /** Goes through one strand after the other, for as long as the player stands still. */
  private cut(step: number, { forward, side, jump }: MoveInput): void {
    const { cutting } = this;
    if (!cutting) return;
    const { wire } = cutting, before = cutting.time;
    // Whoever has begun a strand finishes it, also when it gets light meanwhile.
    // A key that is still down from walking up to it does not count at once.
    const moves = (forward || side || jump) && !(cutting.first && before < 0.6);
    const { inHand } = this.belongings;
    if (moves || !inHand || !ITEMS[inHand.kind].cuts || this.fromWire() > MOVEMENT.reach + 0.3 || (before < step && this.noCutting(wire))) return this.stopCutting();
    cutting.time += step;
    if (before < CUTTING.snap && cutting.time >= CUTTING.snap) {
      const tool = this.belongings.inHand;
      if (!tool || !ITEMS[tool.kind].cuts || !tool.left) return this.stopCutting();
      this.wearHand(CUTTING.wear);
      wire.snip();
      // It rings through the whole street. Whoever hears it remembers.
      this.bus.emit('broken', { at: wire.at, how: 'force' });
      this.needs.strain(0.05);
    }
    if (cutting.time < CUTTING.seconds) return;
    Object.assign(cutting, { time: 0, first: false });
    if (wire.open || this.noCutting(wire)) this.stopCutting();
  }
  /** From some day on nobody guards the line. That happens while the player is indoors, or was done before they came back. */
  private withdraw(): void { const { wire } = this.district; if (!wire.left && this.clock.day >= CHECKPOINT.leaves && !isOpen(this.here)) { this.stopCutting(); wire.giveUp(); } }

  private restore(saved: RunState): void {
    this.clock.restore(saved.minutes);
    Object.assign(this, { startedAt: saved.startedAt, survivor: saved.survivor, today: { ...saved.today }, sleeping: saved.sleeping });
    Object.assign(this.needs, saved.needs);
    for (const body of saved.bodies) this.siteAt(body.at).addBody(body);
    this.belongings.restore(saved.belongings);
    this.apartment.restore(saved.things);
    this.district.restore(saved.things);
    if (!saved.stocked) this.fillDistrict();
    if (!saved.luggage) stockLuggage(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    if (!saved.gear) stockGear(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    if (!saved.jugs) stockJugs(this.belongings);
    // The largest things first, or they find no room.
    if (!saved.arms) stockArms(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    if (!saved.crafts) stockCrafts(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    if (!saved.kitchen) stockKitchen(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    this.workshop.restore(saved.work);
    if (!saved.camping) stockCamping(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    if (!saved.pantry) stockPantry(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    // A run from before there was a way out in the west finds it as it is on its day.
    if (!saved.block) { stockBlock(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60)); if (this.clock.day >= CHECKPOINT.leaves) this.district.wire.giveUp(); }
    if (!saved.seventeen) stockSeventeen(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    if (!saved.courtyard) stockCourtyard(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    if (!saved.north) stockNorth(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    if (!saved.tilia) stockTilia(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    if (!saved.garage) stockGarage(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    if (!saved.four) stockFour(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    this.cookbook.restore(saved.recipes);
    if (!saved.cars) stockCars(this.belongings, this.difficulty.values, this.seed, Math.floor(saved.minutes / 60));
    Object.assign(this.utilities, saved.city);
    if (!saved.city.power) { this.kitchen.hob.power = false; this.apartment.cutPower(); this.district.cutPower(); }
    if (!saved.city.water) { this.apartment.cutWater(); this.district.cutWater(); }
    this.story.restore(saved.story);
    this.player.stand(saved.player.at, saved.player.crouch);
    this.noticed = { ...saved.weather };
    this.people.restore(saved.people);
    this.illness.state = { ...saved.illness };
    this.contagion.air = { ...saved.air };
    this.needs.burden = this.illness;
    this.belongings.spoiling = spoiling(this.indoors);
    this.feelWeather();
  }

  /** A run from before there was a city outside: things are there now, less what others took meanwhile. */
  private fillDistrict(): void {
    const { belongings, difficulty: { values }, seed, clock } = this, now = Math.floor(clock.totalMinutes / 60);
    stockDistrict(belongings, values, seed, now);
    for (let hour = 1; hour <= now; hour++) takenByOthers(belongings, values.lootTaken, seed, hour, 'bedroom');
  }

  /** Everything that can be used, inside and outside. */
  thing(id: string): Interactable | undefined { return this.apartment.things.find((t) => t.id === id) ?? this.district.thing(id); }
  /** What a place with things in it is called. Both doors of a car lead to the same seats, which are no thing of their own. */
  nameOf(storage: string): string { const bag = bagOf(storage), found = bag === null ? null : this.belongings.find(bag); return found ? en.items[found.stack.kind].name : this.thing(storage)?.label ?? this.district.nameOf(storage) ?? ''; }
  /** Which room or place this is, in apartment coordinates. */
  placeAt(at: Vec3): Place { return districtAt(at) ?? this.apartment.roomAt(at[0], at[2]); }
  /** Where the player is, in apartment coordinates. */
  get at(): Vec3 { const { x, y, z } = this.player.position, [a, b, c] = APARTMENT_ORIGIN; return [x - a, y - b, z - c]; }
  /** 0 closed to 1 open. */
  get frontDoor(): number { return (this.thing('front-door') as Openable).openness; }
  get here(): Place { return this.placeAt(this.at); }
  /** Something to do on this landing. */
  get errand() { return this.here === 'stairs' && this.at[1] > -1.6 ? this.district.stairs.errand : null; }
  /** Ways that sound can take. */
  get passages(): Passage[] { return [...this.apartment.passages, ...this.district.passages]; }
  /** Doorways that light can take. */
  get ways(): Way[] { return [...this.apartment.ways, ...this.district.ways]; }
  /** Everyone the player used to be, in the order they died. */
  get bodies(): Site['bodies'] {
    const number = (id: string) => Number(id.split('-')[1]);
    return [...this.apartment.bodies, ...this.district.bodies].sort((a, b) => number(a.thing.id) - number(b.thing.id));
  }
  siteAt(at: Vec3): Site { return this.district.siteAt(at) ?? this.apartment; }
  /** The pile of an item, wherever it lies. Hides one piece while it is in the hand. */
  hold(uid: number): () => void {
    const back = [this.apartment, ...this.district.sites].map((site) => site.items.hold(uid));
    return () => { for (const one of back) one(); };
  }

  /**
   * The person is gone, the world stays. Their body and everything they carried remain where they fell,
   * and someone new comes in through the front door on a later morning.
   */
  succeed(): void {
    const { clock, needs, belongings, player } = this, rest = this.restingPlace();
    const store = this.siteAt(rest.at).addBody({ id: `body-${this.bodies.length + 1}`, rows: BODY.rows, ...rest });
    belongings.layDown(store);
    this.sleeping = null;
    this.survivor++;
    const earliest = clock.totalMinutes + SUCCESSOR.afterHours * 60;
    const morning = (Math.ceil((earliest - SUCCESSOR.atHour * 60) / MINUTES_PER_DAY) * 24 + SUCCESSOR.atHour) * 60;
    const away = morning - clock.totalMinutes;
    clock.advanceMinutes(away);
    this.burnCandles(away);
    this.kitchen.pass(away);
    this.kitchen.stop();
    this.story.passOn();
    this.people.forget();
    this.cookbook.forget();
    this.workshop.forget();
    needs.renew();
    this.illness.renew();
    this.contagion.pass(24 * 60, this.around);
    this.noticed = { seen: -1, told: -1 };
    this.today = { kcal: 0, ml: 0 };
    this.startedAt = clock.totalMinutes;
    const [x, y, z] = ARRIVAL.at;
    player.stand([x + APARTMENT_ORIGIN[0], y + APARTMENT_ORIGIN[1] + 0.02, z + APARTMENT_ORIGIN[2]]);
  }

  /** Hours since the heating stopped with the city's electricity, or null while it runs. */
  private get unheated(): number | null {
    const { utilities: { power, since }, clock } = this;
    return power || since === null ? null : (clock.totalMinutes - since) / 60;
  }
  /** Degrees in the flat. */
  get indoors(): number { return this.weather.indoors(this.clock.totalMinutes, this.unheated); }

  /** The air where the player is. */
  get air(): Air {
    const { here, sky } = this;
    // The roof at the bus stop keeps rain and snow off, but not the wind.
    if (isOpen(here)) return { degrees: sky.temperature, wind: sky.wind, ...(here === 'block' && underShelter(this.at[0] + APARTMENT_ORIGIN[0], this.at[2] + APARTMENT_ORIGIN[2]) ? { rain: 0, snow: 0 } : { rain: sky.rain, snow: sky.snow }), sheltered: false, bed: false };
    const cool = about(here)?.cold ? HOUSE.hall : 0;
    return { ...ROOM_AIR, degrees: this.warmth - cool, bed: this.sleeping?.quality === 1 };
  }

  /** The sky can be seen: outside, or through a window. */
  get seesSky(): boolean { const { here } = this, place = about(here); return place ? !!place.sky : here !== 'hall' && here !== 'bathroom'; }
  /** What the sky and a barometer say about the hours ahead. */
  outlook: Outlook | null = null;
  private lookedAt = -1;
  private warmth = 20;

  private feelWeather(): void {
    // The weather moves slowly: a few looks each second are enough.
    const now = this.clock.totalMinutes;
    if (Math.abs(now - this.lookedAt) >= 0.1) {
      this.lookedAt = now;
      this.sky = this.weather.at(now);
      this.warmth = this.weather.indoors(now, this.unheated);
      this.outlook = this.weather.outlook(now, this.difficulty.values.stormWarning);
      this.apartment.barometer.point(pressure(this));
    }
    this.needs.air = this.air;
    this.needs.dressed = { warm: this.belongings.warmth, wet: this.belongings.wetThrough };
  }

  private get around() { return { minutes: this.clock.totalMinutes, sky: this.sky, degrees: this.warmth, passages: this.passages, here: this.here }; }

  /** Lets the air move, the player breathe it, and an illness take its course. */
  private breathe(minutes: number, activity: Around['activity']): void {
    const { contagion, illness, needs, clock, here, sky, difficulty: { values } } = this, now = clock.totalMinutes;
    this.airing += minutes;
    // Air moves slowly: once in a while is enough.
    if (this.airing >= 0.5) this.moveAir();
    // A mask keeps out much of it, never all.
    this.breathing = contagion.breathed(here, this.at, now, sky, this.sources) * this.belongings.airThrough;
    illness.pass(minutes / 60, {
      air: this.breathing, activity, care: needs.care, chilled: needs.wet > 0.5 || needs.warmth < 0.4,
      susceptible: susceptibility(now, values.infectionRisk, 1 - needs.condition),
    });
    needs.burden = illness;
  }
  /** Minutes that the torch has burned and that are not counted yet. */
  private burned = 0;
  /** Seconds of running with a flame in the hand. */
  private draught = 0;
  /** Minutes that flames have burned and that are not counted yet. */
  private waxed = 0;
  /** An open flame would not last there: out in the wind, the rain or the snow. */
  blows(at: Vec3): boolean { const { wind, rain, snow } = this.sky; return isOpen(districtAt(at)) && (wind > FLAME.wind || rain > FLAME.rain || snow > FLAME.snow); }

  /** A fire of boards would not last there. */
  douses(at: Vec3): boolean { const { wind, rain, snow } = this.sky; return isOpen(districtAt(at)) && (wind > DOUSE.wind || rain > DOUSE.rain || snow > DOUSE.snow); }

  /** Lights a candle: what is in the hand or packed away, or one that stands somewhere. */
  kindle(uid: number): Stack | FlameRefusal { const loose = this.belongings.loose.get(uid); return this.belongings.kindle(uid, loose && ITEMS[loose.stack.kind].heats ? !this.douses(loose.at) : !this.blows(loose?.at ?? this.at)); }

  /** The candle that is looked at, or else the one in the hand. */
  get candle(): Stack | null {
    const { focus, belongings } = this, seen = focus instanceof ItemThing ? belongings.find(focus.uid) : null;
    if (seen && ITEMS[seen.stack.kind].burns) return seen.stack;
    const { inHand } = belongings;
    return inHand && ITEMS[inHand.kind].burns ? inHand : null;
  }

  /** The small stove or the fire that the player looks at, or whose pot. */
  get hearth(): Stack | null {
    const { focus, belongings } = this;
    if (!(focus instanceof ItemThing)) return null;
    const own = belongings.find(focus.uid)?.stack, under = focus.storage ? bagOf(focus.storage) : null, stack = own && ITEMS[own.kind].heats ? own : under === null ? null : belongings.find(under)?.stack;
    return stack && ITEMS[stack.kind].heats ? stack : null;
  }

  /** Where the work for a meal is done, so that the pot is on this heat: the first side near the player with room for the board and the body. Null when there is none. */
  mealSpot({ kind, stack, at: [x, y, z] }: Heat): { at: Vec3; turn: number } | null {
    if (kind === 'stove') return MEAL_SPOT;
    const { physics, at: [px, py, pz], belongings } = this, [ox, oy, oz] = APARTMENT_ORIGIN, { top, left, right, back, front, eye } = MEAL_ROOM;
    const others = [...belongings.loose.values()].filter((one) => one.stack !== stack && Math.abs(one.at[1] - y) < 0.3);
    const from = Math.atan2(px - x, pz - z), spots = Array.from({ length: 24 }, (_, i) => from + (i * Math.PI) / 12).map((turn) => {
      const c = Math.cos(turn), s = Math.sin(turn), place = (a: number, b: number): [number, number] => [x + a * c + b * s, z - a * s + b * c], [ex, ez] = place(eye[0], eye[1]);
      return { turn, place, c, s, ex, ez, far: Math.hypot(ex - px, ez - pz) };
    }).sort((a, b) => a.far - b.far);
    for (const { turn, place, c, s, ex, ez } of spots) {
      if (!physics.isOpen([px + ox, py + oy + 1.2, pz + oz], [ex + ox, py + oy + 1.2, ez + oz])) continue;
      const flat = [[left, back], [right, back], [left, front], [right, front], [(left + right) / 2, (back + front) / 2]].every(([a, b]) => {
        const [u, v] = place(a!, b!), floor = physics.floorBelow([u + ox, y + oy + 0.25, v + oz], 0.4);
        return floor !== null && Math.abs(floor - oy - y) < 0.03;
      });
      const [u, v] = place((left + right) / 2, (back + front) / 2), [bu, bv] = place(eye[0], eye[1] + 0.12);
      if (!flat || !physics.isClear([u + ox, y + oy + 0.17, v + oz], [right - left, 0.24, front - back], turn) || !physics.isClear([bu + ox, y + oy + 0.5, bv + oz], [0.4, 0.5, 0.26], turn)) continue;
      if (others.some(({ at: [a, , b] }) => { const dx = a - x, dz = b - z, across = dx * c - dz * s, along = dx * s + dz * c; return across > -0.12 && across < right + 0.05 && along > back - 0.05 && along < front + 0.05; })) continue;
      const [rx, rz] = place(-MEAL_POT[0], -MEAL_POT[1]);
      return { at: [rx, y - top, rz], turn };
    }
    return null;
  }

  /** Candles burn down, and go out where they cannot last. */
  private burnCandles(minutes: number, step = 0, running = false): void {
    const { belongings, bus } = this;
    if (!belongings.burning.length) { this.draught = 0; return; }
    const whole = Math.floor(this.waxed += minutes);
    this.waxed -= whole;
    if (whole) for (const { uid, kind } of belongings.burnDown(whole)) {
      const { heats } = ITEMS[kind];
      if (!heats) bus.emit('flame:out', { why: 'burned' }); else bus.emit('heat:out', { kind: heats, why: 'burned', at: belongings.loose.get(uid)!.at });
    }
    this.draught = running && belongings.inHand?.lit ? this.draught + step : 0;
    for (const { uid, kind } of belongings.burning) {
      const { heats } = ITEMS[kind];
      if (heats) {
        // Gas burns in any weather.
        const { at } = belongings.loose.get(uid)!;
        if (heats === 'fire' && this.douses(at) && belongings.snuff(uid)) bus.emit('heat:out', { kind: heats, why: 'weather', at });
        continue;
      }
      const at = belongings.loose.get(uid)?.at, why = this.blows(at ?? this.at) ? 'weather' : !at && this.draught > FLAME.running ? 'running' : null;
      if (why && belongings.snuff(uid)) bus.emit('flame:out', { why });
    }
  }

  private shine(minutes: number): void {
    if (!this.belongings.light) return;
    if ((this.burned += minutes) < 1) return;
    const whole = Math.floor(this.burned);
    this.burned -= whole;
    this.belongings.burn(whole);
    if (!this.belongings.light) this.bus.emit('torch:empty', {});
  }
  /** Minutes in which the air has not been moved yet. */
  private airing = 0;
  private moveAir(): void { this.contagion.pass(this.airing, this.around); this.airing = 0; }
  /** People close by who breathe it out. */
  get sources(): readonly Source[] { return this.people.sources; }

  /** Coughing, falling, and the smell of a room: what can be noticed without knowing what it means. */
  private feelIll(step: number, minutes: number): void {
    const { illness, bus, here, contagion, clock, difficulty: { values } } = this;
    if ((this.untilCough -= step) <= 0) {
      const every = illness.coughEvery;
      // Looks again soon, so a new cough does not wait for the end of a long pause.
      this.untilCough = Number.isFinite(every) ? every * (0.6 + 0.8 * Math.random()) : 15;
      if (illness.signs.includes('cough')) bus.emit('player:cough', { force: Math.min(1, 0.25 + illness.felt * 0.25) });
    }
    if (Math.random() < illness.falling(minutes / 60)) this.fell = true;
    const room = airRoom(here);
    if (room === 'street' || room === 'home') return;
    const last = this.staleTold.get(here) ?? -Infinity;
    if (clock.totalMinutes - last < 5 * 60) return;
    // Now and then a nose is wrong, in both directions.
    if (contagion.air[room] > AIR.stale) { this.staleTold.set(here, clock.totalMinutes); if (Math.random() > 0.15 + values.symptomNoise * 0.5) bus.emit('air:stale', { place: here }); }
  }

  /** Lightning, and what the player notices about the sky. */
  private watchSky(step: number): void {
    const { sky, weather, clock, bus, noticed } = this, now = clock.totalMinutes, spell = weather.spellAt(now);
    if (sky.thunder > 0.3 && (this.untilFlash -= step) <= 0) {
      this.untilFlash = (LIGHTNING[0] + (LIGHTNING[1] - LIGHTNING[0]) * Math.random()) / sky.thunder;
      bus.emit('weather:lightning', { near: Math.random(), side: Math.random() * 2 * Math.PI });
    }
    if (!this.seesSky) return;
    // The first spell is simply the weather the player finds.
    if (spell.index !== noticed.seen && now - spell.from > 20) {
      const first = noticed.seen < 0;
      noticed.seen = spell.index;
      if (!first) return bus.emit('weather:turn', { name: sky.name });
    }
    const coming = this.outlook;
    if (!coming || coming.hours < 0 || !(coming.name === 'storm' || coming.name === 'snowstorm' || coming.name === 'heat')) return;
    const { index } = weather.spellAt(now + coming.hours * 60 + 1);
    if (index === noticed.told) return;
    noticed.told = index;
    bus.emit('weather:signs', coming);
  }

  /** Deep snow and a storm slow the player down outside. */
  private get going(): number { return isOpen(this.here) ? (1 - TRAVEL.snow * this.sky.cover) * (1 - TRAVEL.storm * this.sky.storm) : 1; }

  /** Free floor for someone lying down, as close as possible to where they fell. */
  private restingPlace(): { at: Vec3; turn: number } {
    // Nobody can lie on a flight of stairs, so there it is the nearest landing.
    const [ox, oy, oz] = APARTMENT_ORIGIN, start = this.district.levelNear(this.at);
    const x = start[0] + ox, z = start[2] + oz, below = this.physics.look([x, start[1] + oy + 0.5, z], [0, -1, 0], 1.5);
    const floor = this.district.siteAt(start) ? start[1] + oy + 0.5 - (below?.distance ?? 0.5) : oy;
    for (const far of [0, 0.25, 0.5, 0.8, 1.1, 1.5, 2]) for (let way = 0; way < (far ? 12 : 1); way++) {
      const a = (way * Math.PI) / 6;
      const spot: Vec3 = [x + Math.cos(a) * far, floor + 0.3, z + Math.sin(a) * far];
      if (!this.physics.isOpen([x, floor + 0.3, z], spot)) continue;
      for (let i = 0; i < 8; i++) {
        const turn = (i * Math.PI) / 8;
        if (this.physics.isClear(spot, [0.72, 0.4, 1.86], turn)) return { at: [spot[0] - ox, floor - oy, spot[2] - oz], turn };
      }
    }
    return { at: [x - ox, floor - oy, z - oz], turn: 0 };
  }

  update(step: number, input: MoveInput, yaw: number, pitch: number): void {
    if (this.needs.died || this.sleeping) return;
    const { needs, clock, player } = this;
    const before = clock.totalMinutes;
    clock.advanceSeconds(step);
    // Faster than walking on their own feet, not merely holding the key against a wall.
    const running = player.running && player.speed > MOVEMENT.walk * Math.min(1, this.belongings.pace);
    this.feelWeather();
    const passed = clock.totalMinutes - before, activity = running ? 'running' : player.speed > 0.5 ? 'walking' : 'awake';
    this.breathe(passed, activity);
    this.shine(passed);
    this.burnCandles(passed, step, running);
    this.kitchen.pass(passed);
    needs.pass(passed, activity);
    needs.breathe(step, running, this.belongings.effort);
    this.cut(step, input);
    this.physics.step(step);
    this.apartment.update(step, player);
    this.district.update(step, player);
    const { overloaded, pace } = this.belongings;
    const weak = needs.winded || !this.illness.canRun;
    // Somebody with too much on their back still runs and gets over things, only more slowly, not as high, and soon out of breath.
    player.update(overloaded || weak ? { ...input, run: input.run && !weak, jump: input.jump && !weak, spring: MOVEMENT.loadedJump } : input, yaw, step, pace * needs.pace * this.going);
    if (player.leapt) needs.strain(MOVEMENT.jump.breath);
    if (player.climbed) needs.strain(player.climbed * MOVEMENT.climb.breath * (overloaded ? 1.6 : 1) * this.belongings.climbing);
    this.footsteps(step, yaw);
    this.people.update(step);
    this.watch(step);
    this.watchSky(step);
    this.feelIll(step, passed);
    this.focus = this.lookingAt(yaw, pitch);
  }

  private footsteps(step: number, yaw: number): void {
    const { player, needs } = this;
    const { x: vx, z: vz } = player.moving;
    const landed = this.gait.update({
      speed: player.speed, side: vx * Math.cos(yaw) - vz * Math.sin(yaw), forward: -vx * Math.sin(yaw) - vz * Math.cos(yaw), yaw, crouching: player.crouching,
      strain: Math.max(needs.winded ? 1 : Math.max(0, 1 - needs.stamina / 0.6), this.belongings.overloaded ? 0.5 : 0),
      load: this.belongings.burden,
      airborne: player.airborne || player.climbing !== null,
    }, step);
    const { at } = this, floor = () => (isOpen(this.here) && this.sky.cover > 0.35 ? 'stepSoft' : this.district.floorAt(at) ?? this.apartment.floorAt(at[0], at[2]));
    // Pushing off, and both feet coming down.
    if (player.leapt) this.bus.emit('step', { floor: floor(), fall: { foot: 1, force: 0.45 } });
    else if (player.climbed) for (const foot of [-1, 1] as const) this.bus.emit('step', { floor: floor(), fall: { foot, force: 0.4 } });
    else if (player.landed) for (const foot of [-1, 1] as const) this.bus.emit('step', { floor: floor(), fall: { foot, force: Math.min(1, 0.35 + player.landed * 0.2) } });
    else if (landed) this.bus.emit('step', { floor: floor(), fall: landed });
  }

  /** In the same space as a running broadcast. */
  get hearsTelevision(): boolean {
    const { here } = this;
    return this.apartment.tv.on && (here === 'living' || here === 'kitchen');
  }

  /** Television, phone and messages. */
  private watch(step: number): void {
    const { apartment, story, clock } = this;
    // Nobody is sent to a television they have walked away from, or one without electricity.
    if (!this.utilities.power || districtAt(this.at)) story.reach('broadcast');
    apartment.tv.play(step, clock.day);
    story.update(step, this.hearsTelevision && apartment.tv.speaking !== null);
    this.call.update(step);
  }

  /** Goes to sleep. Call `sleepOn` until it reports how the player woke up. */
  sleep(hours: number, quality = 1): void {
    // Nobody falls asleep with a flame in the hand.
    const { inHand } = this.belongings;
    if (inHand?.lit) this.belongings.snuff(inHand.uid);
    this.sleeping = { hours, until: this.clock.totalMinutes + hours * 60, quality };
  }

  /** Lets part of the night pass. Returns how the player woke, or null while they sleep or if they died. */
  sleepOn(minutes: number): Waking | null {
    const { sleeping, clock, needs } = this;
    if (!sleeping || needs.died) return null;
    const onFloor = sleeping.quality < 1;
    // Minute by minute, so thirst wakes the player at the right time.
    for (let left = Math.min(minutes, sleeping.until - clock.totalMinutes); left > 0; left -= 1) {
      const step = Math.min(left, 1);
      const had = needs.water > 0 && needs.food > 0 && needs.warmth > 0;
      clock.advanceMinutes(step);
      this.feelWeather();
      this.breathe(step, 'asleep');
      needs.pass(step, 'asleep', sleeping.quality);
      this.burnCandles(step);
      this.kitchen.pass(step);
      if (needs.died) { this.sleeping = null; return null; }
      if (had && (needs.water <= 0 || needs.food <= 0 || needs.warmth <= 0)) return this.wake('woken');
    }
    return clock.totalMinutes >= sleeping.until - 1e-6 ? this.wake(onFloor ? 'floor' : 'rested') : null;
  }

  wake(how: Waking = 'rested'): Waking {
    const onFloor = (this.sleeping?.quality ?? 1) < 1;
    this.sleeping = null;
    if (!onFloor) this.story.reach('sleep');
    this.needs.stamina = this.needs.mostStamina;
    this.player.rise(onFloor ? 0.3 : 0.85);
    return how;
  }

  /** Too tired to stay up any longer. */
  get exhausted(): boolean { return (this.needs.rest <= 0 || this.fell) && !this.needs.died && !this.sleeping; }
  collapse(): void {
    this.sleep(this.needs.rest <= 0 ? SLEEP.collapse.hours : ILLNESS.fallen, SLEEP.collapse.quality);
    this.fell = false;
  }

  /** Uses what is in view, or what a hand has just reached although the eyes have moved on. */
  use(thing = this.focus): UseResult {
    if (thing?.id === 'front-door') this.story.reach('door');
    return thing?.use(this.player) ?? null;
  }

  /** The tool in the hand lands on what it was aimed at. */
  hit(thing: Interactable | null): UseResult {
    const tool = this.belongings.inHand, target = thing?.strikes;
    if (!tool) return null;
    this.needs.strain(WEAPONS[tool.kind]?.tires ?? 0);
    if (!thing || !target) return null;
    // What is worn out still hits, but does little.
    const damage = damageOf(tool.kind, target) * (tool.left === 0 ? WORN_OUT : 1), result = thing.struck(damage, this.player);
    this.wearHand(WEAR.blow);
    return result;
  }
  private wearHand(uses: number): void { const tool = this.belongings.inHand; if (tool && this.belongings.wearOut(tool.uid, uses)) this.bus.emit('tool:worn', { kind: tool.kind }); }

  /** Lets time pass with work in the hands, minute by minute. Returns how it ended, or null while it goes on. */
  workOn(minutes: number): WorkEnd | null {
    const { workshop } = this;
    return this.busyFor(minutes, () => (workshop.current ? workshop.toGo : 0), (step) => workshop.work(step), () => workshop.stop());
  }
  /** The same at the stove: preparing a meal, or only waiting beside it until it is done. */
  cookOn(minutes: number): CookEnd | WorkEnd | null {
    const { kitchen } = this;
    return this.busyFor(minutes, () => (kitchen.current ? kitchen.toGo : kitchen.waiting ? 1 : 0), (step) => {
      if (kitchen.current) return kitchen.work(step);
      return kitchen.untilDone === null ? 'done' : null;
    }, () => kitchen.stop());
  }

  private busyFor(minutes: number, toGo: () => number, work: (step: number) => WorkEnd | null, stop: () => void): WorkEnd | null {
    const { clock, needs } = this;
    for (let left = minutes; left > 1e-9 && toGo() > 0; left -= 1) {
      const step = Math.min(left, 1, toGo()), had = needs.water > 0 && needs.food > 0 && needs.warmth > 0;
      clock.advanceMinutes(step);
      this.feelWeather();
      this.breathe(step, 'awake');
      this.shine(step);
      this.burnCandles(step);
      this.kitchen.pass(step);
      needs.pass(step, 'awake');
      if (needs.died) { stop(); return 'died'; }
      const how = work(step);
      if (how) return how;
      // The body comes first. What has been done stays done.
      if (this.exhausted || (had && (needs.water <= 0 || needs.food <= 0 || needs.warmth <= 0))) { stop(); return 'needs'; }
    }
    return null;
  }

  /** Free places on the floor around the feet, for what does not fit in any bag. */
  spotBeside(i: number): { at: Vec3; turn: number } { const turn = i * 1.3; return { at: this.dropSpot(turn, 0), turn }; }

  /** Where a workbench would stand when the player looks there: as far as the look falls on the floor, and pulled back when something is in the way. */
  aimBench(yaw: number, pitch: number, turn: number): { at: Vec3; no: NoSpot | null } {
    const [px, , pz] = this.at, high = this.eye[1] - APARTMENT_ORIGIN[1], { near, far, step } = BENCH_SPOT;
    const at = (away: number): Vec3 => [px - Math.sin(yaw) * away, 0, pz - Math.cos(yaw) * away];
    const aimed = Math.max(near, Math.min(far, pitch < -0.05 ? high / Math.tan(-pitch) : far));
    // Never into the feet: turned, it reaches further.
    let least = aimed;
    while (least < far && this.standsIn(at(least), turn)) least += step;
    const first = this.benchFits(at(least), turn);
    if (first !== 'noRoom') return { at: at(least), no: first };
    for (let away = least - step; away >= near && !this.standsIn(at(away), turn); away -= step) {
      const no = this.benchFits(at(away), turn);
      if (no !== 'noRoom') return { at: at(away), no };
    }
    return { at: at(least), no: first };
  }

  /** Where a fire would be when the player looks there. */
  aimFire(yaw: number, pitch: number): { at: Vec3; no: NoFire | null } {
    const [px, py, pz] = this.at, { near, far } = FIRE, away = Math.max(near, Math.min(far, pitch < -0.05 ? this.player.eyeHeight / Math.tan(-pitch) : far));
    const [ox, oy, oz] = APARTMENT_ORIGIN, x = px - Math.sin(yaw) * away, z = pz - Math.cos(yaw) * away, floor = this.physics.floorBelow([x + ox, py + oy + 0.6, z + oz], 1.2);
    const at: Vec3 = [x, floor === null ? py : floor - oy, z];
    return { at, no: !isOpen(this.here) ? 'notOutside' : floor === null ? 'noRoom' : this.fireFits(at) };
  }
  /** What keeps a fire from burning there, or null. */
  fireFits(at: Vec3): NoFire | null {
    const { at: [px, py, pz], belongings } = this, [ox, oy, oz] = APARTMENT_ORIGIN, { wide, near, far } = FIRE, away = Math.hypot(px - at[0], pz - at[2]);
    if (!isOpen(this.here) || !isOpen(districtAt(at))) return 'notOutside';
    if (this.douses(at)) return 'weather';
    if (away < near - 0.1 || away > far + 0.2 || Math.abs(py - at[1]) > 0.35) return 'noRoom';
    if (!this.physics.isClear([at[0] + ox, at[1] + oy + 0.35, at[2] + oz], [wide, 0.5, wide], 0) || !this.inTheOpen(at)) return 'noRoom';
    for (const { at: other } of belongings.loose.values()) if (Math.hypot(other[0] - at[0], other[2] - at[2]) < wide && Math.abs(other[1] - at[1]) < 0.4) return 'noRoom';
    return null;
  }

  /** Whether the player's own body is in the way of a bench. */
  private standsIn([x, , z]: Vec3, turn: number): boolean {
    const [px, , pz] = this.at, [w, , d] = LOOKS.workbench.size, s = Math.sin(turn), c = Math.cos(turn), dx = px - x, dz = pz - z;
    const across = Math.max(0, Math.abs(dx * c - dz * s) - w / 2), deep = Math.max(0, Math.abs(dx * s + dz * c) - d / 2);
    return Math.hypot(across, deep) < BENCH_SPOT.body;
  }

  /** Whether no wall or closed door is between the player and this place on the floor. */
  inTheOpen([x, y, z]: Vec3): boolean {
    const [px, py, pz] = this.at, [ox, oy, oz] = APARTMENT_ORIGIN;
    return this.physics.isOpen([px + ox, py + oy + 1, pz + oz], [x + ox, y + oy + 1, z + oz]);
  }

  /** What keeps a workbench from standing there, or null. */
  benchFits(at: Vec3, turn: number): NoSpot | null {
    const { physics } = this, [px, , pz] = this.at, [ox, oy, oz] = APARTMENT_ORIGIN, [w, h, d] = LOOKS.workbench.size, [x, y, z] = [at[0] + ox, at[1] + oy, at[2] + oz];
    if (!this.benchRoom || !BENCH_ROOMS.has(this.placeAt(at))) return 'notHere';
    if (this.standsIn(at, turn) || Math.hypot(px - at[0], pz - at[2]) > BENCH_SPOT.far + 0.1) return 'noRoom';
    if (!physics.isClear([x, y + 0.06 + h / 2, z], [w + 0.02, h, d + 0.02], turn) || !this.inTheOpen(at)) return 'noRoom';
    // It must not stand where a door, a drawer or the bed needs room.
    const space = 2 * BENCH_SPOT.doors;
    for (const owner of physics.touching([x, y + 0.95, z], [w + space, 1.8, d + space], turn)) {
      const { thing } = owner as { thing?: Interactable };
      if ((thing instanceof Openable && !(thing instanceof Curtains)) || thing instanceof Bed) return 'inTheWay';
    }
    return null;
  }
  /** Whether the player is in a room of the flat that has a floor for it. */
  get benchRoom(): boolean { return BENCH_ROOMS.has(this.here) && Math.abs(this.at[1]) < 0.3; }

  /** Opens the container in view, if there is one, and returns its name. */
  search(): string | null {
    const { focus } = this;
    if (!focus?.storage) return null;
    if (focus instanceof Openable && !focus.open) focus.use(this.player);
    return focus.storage;
  }

  /** Eats or drinks this many portions of it, one after the other, and stops when nothing is left. */
  consume(uid: number, portions = 1): Meal | MealRefusal {
    let first: Meal | MealRefusal | null = null;
    for (let i = 0; i < portions && (!i || this.belongings.find(uid)); i++) {
      const meal = this.belongings.consume(uid);
      first ??= meal;
      if (typeof meal === 'string') break;
      this.swallow(meal);
    }
    return first!;
  }

  /** Portions of it that are there, and how many of them fill the player up. The last one may be a little too much, never more than half. */
  helpings(uid: number): { there: number; full: number } {
    const stack = this.belongings.find(uid)?.stack, info = stack && infoOf(stack);
    if (!stack || !info || stack.left === 0) return { there: 0, full: 0 };
    const gives = stack.dish ? portionOf(stack.dish) : { kcal: 0, ml: 0, ...(info.drink ?? info.food) }, there = stack.dish ? Math.floor(stack.dish.left) : portionsIn(stack);
    const drink = stack.dish ? !gives.kcal : !!info.drink;
    return { there, full: Math.min(there, this.untilFull(drink, drink ? gives.ml : gives.kcal)) };
  }
  private untilFull(drink: boolean, each: number): number {
    const lacks = drink ? (1 - this.needs.water) * NEEDS.reserve.water : (1 - this.needs.food) * NEEDS.reserve.food;
    return each > 0 ? Math.max(1, Math.round(lacks / each)) : 1;
  }

  /** Glasses that are drunk at the tap in one go. Cloudy water is a risk each time, so that stays a decision. */
  get glasses(): number { return this.utilities.cloudy ? 1 : this.untilFull(true, 250); }
  sip(glasses = 1): void { for (let i = 0; i < glasses; i++) this.swallow({ kind: 'water', drink: true, kcal: 0, ml: 250, cloudy: this.utilities.cloudy }); }

  /** True when looking at running water with something to fill. */
  get canFill(): boolean { return this.focus instanceof Tap && !this.focus.dry && this.belongings.canRefill; }

  /** Fills everything carried at the tap in view, or only one thing. Returns millilitres. */
  fill(only?: number): number {
    if (!this.canFill) return 0;
    const ml = this.belongings.refill(only, Infinity, this.utilities.cloudy);
    if (ml) (this.focus as Tap).run(1 + ml / 2500);
    return ml;
  }

  /** Carried bottles and jugs that still take water, in the order in which they are held under the tap. */
  toFill(only?: number): Stack[] { return this.belongings.along.flatMap((store) => store.stacks).filter((stack) => (only === undefined || stack.uid === only) && this.belongings.roomIn(stack) > 0); }

  private swallow(meal: Meal): void {
    this.today.kcal += meal.kcal;
    this.today.ml += meal.ml;
    this.needs.take(meal);
    if (meal.cloudy && this.illness.roll() < CLOUDY.chance) this.needs.sicken();
    this.bus.emit('player:meal', meal);
  }

  /** Puts something down where the player looks: on a table, or on the floor nearby. */
  drop(uid: number, yaw: number, pitch: number): boolean { return this.belongings.drop(uid, this.dropSpot(yaw, pitch), yaw + 0.35); }

  /** Puts one of what is in the hand down there, still burning if it burns. */
  setDown(yaw: number, pitch: number): boolean { return this.belongings.setDown(this.dropSpot(yaw, pitch), yaw + 0.35); }

  private dropSpot(yaw: number, pitch: number): Vec3 {
    const { eye, physics } = this;
    const reach = MOVEMENT.reach - 0.1;
    const taken = [...this.belongings.loose.values()].map(({ at }) => at);
    const inApartment = (p: Vec3): Vec3 => [p[0] - APARTMENT_ORIGIN[0], p[1] - APARTMENT_ORIGIN[1], p[2] - APARTMENT_ORIGIN[2]];
    const offsets: [number, number][] = [[0, 0]];
    for (const r of [0.17, 0.32]) for (let i = 0; i < 8; i++) offsets.push([r * Math.cos((i * Math.PI) / 4), r * Math.sin((i * Math.PI) / 4)]);
    // First exactly where the player looks, then just in front of the feet.
    for (const [tilt, far] of [[pitch, reach], [0, 0.55]] as const) {
      const direction = this.direction(yaw, tilt);
      const hit = physics.look(eye, direction, far);
      const distance = Math.max(0, (hit?.distance ?? far) - 0.12);
      const over: Vec3 = [eye[0] + direction[0] * distance, eye[1] + direction[1] * distance, eye[2] + direction[2] * distance];
      for (const [dx, dz] of offsets) {
        const length = Math.hypot(dx, dz);
        if (length && physics.look(over, [dx / length, 0, dz / length], length + 0.08)) continue;
        const start: Vec3 = [over[0] + dx, over[1], over[2] + dz];
        const below = physics.look(start, [0, -1, 0], 3);
        // Things that can be used are not a surface, and a drawer might close again.
        const under = (below?.owner as { thing?: Interactable } | undefined)?.thing;
        if (!below || (below.owner && !(under instanceof Bed) && !(under instanceof ItemThing && ITEMS[under.kind].stands && !ITEMS[under.kind].heats))) continue;
        const spot: Vec3 = [start[0], start[1] - below.distance, start[2]];
        if (Math.hypot(spot[0] - eye[0], spot[1] - eye[1], spot[2] - eye[2]) > reach) continue;
        const at = inApartment(spot);
        if (taken.every((other) => Math.hypot(other[0] - at[0], other[2] - at[2]) > 0.15 || Math.abs(other[1] - at[1]) > 0.3)) return at;
      }
    }
    const { x, y, z } = this.player.position;
    return inApartment([x, y - 0.02, z]);
  }

  get eye(): Vec3 {
    const { x, y, z } = this.player.position;
    return [x, y + this.player.eyeHeight, z];
  }

  private direction(yaw: number, pitch: number): Vec3 { return [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]; }

  private lookingAt(yaw: number, pitch: number): Interactable | null {
    const hit = this.physics.look(this.eye, this.direction(yaw, pitch), MOVEMENT.reach);
    this.focusDistance = hit?.distance ?? MOVEMENT.reach;
    return (hit?.owner as { thing?: Interactable } | undefined)?.thing ?? null;
  }

  dispose(): void {
    this.apartment.dispose();
    this.district.dispose();
    this.physics.dispose();
  }
}

