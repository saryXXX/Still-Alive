import { TIME } from '../balance/time';
import { createProfile, type DifficultyProfile } from '../balance/difficulty';
import { MOVEMENT } from '../balance/movement';
import { SLEEP, SUCCESSOR } from '../balance/needs';
import { Belongings, type Meal, type MealRefusal } from '../inventory/Belongings';
import { Physics, type Vec3 } from '../physics/Physics';
import { Needs } from '../player/Needs';
import { Gait } from '../player/Gait';
import { PlayerController, type MoveInput } from '../player/PlayerController';
import { SAVE_VERSION, SaveError, readState, type RunState } from '../save/RunState';
import { APARTMENT_ORIGIN, ARRIVAL, Apartment, START } from '../world/apartment/Apartment';
import { Bed, Openable, Tap, type Interactable, type UseResult } from '../world/apartment/interactables';
import type { Materials, RoomLight } from '../world/apartment/materials';
import { supply } from '../world/apartment/supplies';
import { Call } from '../story/Call';
import { Story } from '../story/Story';
import { EventBus } from './EventBus';
import { GameClock, MINUTES_PER_DAY } from './GameClock';
import { Utilities } from './Utilities';

/** Ends of a sleep. `woken` means the body would not let the player sleep on. */
export type Waking = 'rested' | 'woken' | 'floor';

/** One playthrough: its rules and everything that changes while playing. */
export class Run {
  readonly bus = new EventBus();
  readonly clock = new GameClock(TIME, this.bus);
  readonly physics = new Physics();
  readonly belongings = new Belongings();
  readonly apartment: Apartment;
  readonly player: PlayerController;
  readonly utilities: Utilities;
  readonly needs: Needs;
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

  /** Names this run among the saves. */
  readonly id: string;
  /** 1 for the first person, one more for each who came after. */
  survivor = 1;

  /** `seed` decides which supplies are found. The same seed gives the same home. */
  constructor(readonly difficulty: DifficultyProfile, materials: Materials, light: RoomLight, readonly seed = 1, saved?: RunState) {
    this.id = saved?.run ?? crypto.randomUUID();
    this.needs = new Needs(difficulty.values.needsRate, this.bus);
    this.apartment = new Apartment(this.physics, materials, light, this.belongings);
    if (!saved) supply(this.belongings, difficulty.values, seed);
    this.story = new Story(this.clock, this.bus, this.belongings);
    this.call = new Call(this.story, this.bus);
    this.apartment.onNoise = (name, at, seconds) => this.bus.emit('sound', { name, at, ...(seconds ? { seconds } : {}) });
    // Before food ages, so the hour after a cut already counts as warm.
    this.utilities = new Utilities(this.clock, this.bus, difficulty.values);
    this.bus.on('city:cut', ({ what }) => {
      if (what === 'water') return this.apartment.cutWater();
      this.apartment.cutPower();
      this.belongings.cutPower();
    });
    this.bus.on('clock:hour', () => this.belongings.pass(1));
    this.bus.on('clock:day', () => { this.today = { kcal: 0, ml: 0 }; });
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
    const { health, food, water, rest, stamina, winded } = this.needs;
    const { x, y, z } = this.player.position;
    return structuredClone({
      version: SAVE_VERSION, run: this.id, choices: this.difficulty.choices, seed: this.seed,
      minutes: this.clock.totalMinutes, startedAt: this.startedAt, survivor: this.survivor, today: this.today,
      needs: { health, food, water, rest, stamina, winded }, sleeping: this.sleeping,
      player: { at: [x, y, z], yaw: look.yaw, pitch: look.pitch, crouch: look.crouch },
      city: { power: this.utilities.power, water: this.utilities.water },
      belongings: this.belongings.save(), things: this.apartment.save(),
      story: this.story.state,
      bodies: this.apartment.bodies.map(({ thing, at, turn }) => ({ id: thing.id, pack: thing.pack, at, turn })),
    } satisfies RunState);
  }

  private restore(saved: RunState): void {
    this.clock.restore(saved.minutes);
    Object.assign(this, { startedAt: saved.startedAt, survivor: saved.survivor, today: { ...saved.today }, sleeping: saved.sleeping });
    Object.assign(this.needs, saved.needs);
    for (const body of saved.bodies) this.apartment.addBody(body);
    this.belongings.restore(saved.belongings);
    this.apartment.restore(saved.things);
    Object.assign(this.utilities, saved.city);
    if (!saved.city.power) this.apartment.cutPower();
    if (!saved.city.water) this.apartment.cutWater();
    this.story.restore(saved.story);
    this.player.stand(saved.player.at, saved.player.crouch);
  }

  /**
   * The person is gone, the world stays. Their body and everything they carried remain where they fell,
   * and someone new comes in through the front door on a later morning.
   */
  succeed(): void {
    const { clock, needs, apartment, belongings, player } = this;
    const store = apartment.addBody({ id: `body-${apartment.bodies.length + 1}`, pack: belongings.pack !== null, ...this.restingPlace() });
    belongings.layDown(store);
    this.sleeping = null;
    this.survivor++;
    const earliest = clock.totalMinutes + SUCCESSOR.afterHours * 60;
    const morning = (Math.ceil((earliest - SUCCESSOR.atHour * 60) / MINUTES_PER_DAY) * 24 + SUCCESSOR.atHour) * 60;
    clock.advanceMinutes(morning - clock.totalMinutes);
    this.story.passOn();
    needs.renew();
    this.today = { kcal: 0, ml: 0 };
    this.startedAt = clock.totalMinutes;
    const [x, y, z] = ARRIVAL.at;
    player.stand([x + APARTMENT_ORIGIN[0], y + APARTMENT_ORIGIN[1] + 0.02, z + APARTMENT_ORIGIN[2]]);
  }

  /** Free floor for someone lying down, as close as possible to where they fell. */
  private restingPlace(): { at: Vec3; turn: number } {
    const { x, z } = this.player.position;
    const floor = APARTMENT_ORIGIN[1];
    for (const far of [0, 0.25, 0.5, 0.8, 1.1, 1.5, 2]) for (let way = 0; way < (far ? 12 : 1); way++) {
      const a = (way * Math.PI) / 6;
      const spot: Vec3 = [x + Math.cos(a) * far, floor + 0.3, z + Math.sin(a) * far];
      if (!this.physics.isOpen([x, floor + 0.3, z], spot)) continue;
      for (let i = 0; i < 8; i++) {
        const turn = (i * Math.PI) / 8;
        if (this.physics.isClear(spot, [0.72, 0.4, 1.86], turn)) return { at: [spot[0] - APARTMENT_ORIGIN[0], 0, spot[2] - APARTMENT_ORIGIN[2]], turn };
      }
    }
    return { at: [x - APARTMENT_ORIGIN[0], 0, z - APARTMENT_ORIGIN[2]], turn: 0 };
  }

  update(step: number, input: MoveInput, yaw: number, pitch: number): void {
    if (this.needs.died || this.sleeping) return;
    const { needs, clock, player } = this;
    const before = clock.totalMinutes;
    clock.advanceSeconds(step);
    // Faster than walking on their own feet, not merely holding the key against a wall.
    const running = player.running && player.speed > MOVEMENT.walk;
    needs.pass(clock.totalMinutes - before, running ? 'running' : 'awake');
    needs.breathe(step, running);
    this.physics.step(step);
    this.apartment.update(step, player);
    const { overloaded, pace } = this.belongings;
    player.update(overloaded || needs.winded ? { ...input, run: false } : input, yaw, step, pace * needs.pace);
    this.footsteps(step, yaw);
    this.watch(step);
    this.focus = this.lookingAt(yaw, pitch);
  }

  private footsteps(step: number, yaw: number): void {
    const { player, apartment, needs } = this;
    const { x: vx, z: vz } = player.moving;
    const landed = this.gait.update({
      speed: player.speed, side: vx * Math.cos(yaw) - vz * Math.sin(yaw), forward: -vx * Math.sin(yaw) - vz * Math.cos(yaw), yaw, crouching: player.crouching,
      strain: Math.max(needs.winded ? 1 : Math.max(0, 1 - needs.stamina / 0.6), this.belongings.overloaded ? 0.5 : 0),
    }, step);
    if (!landed) return;
    const { x, z } = player.position;
    const gain = player.crouching ? 0.1 : 0.2 + 0.16 * Math.min(1, player.speed / MOVEMENT.run);
    this.bus.emit('sound', { name: apartment.floorAt(x - APARTMENT_ORIGIN[0], z - APARTMENT_ORIGIN[2]), at: null, gain });
  }

  /** In the same space as a running broadcast. */
  get hearsTelevision(): boolean {
    const { x, z } = this.player.position;
    const room = this.apartment.roomAt(x - APARTMENT_ORIGIN[0], z - APARTMENT_ORIGIN[2]);
    return this.apartment.tv.on && (room === 'living' || room === 'kitchen');
  }

  /** Television, phone and messages. */
  private watch(step: number): void {
    const { apartment, story, clock } = this;
    apartment.tv.play(step, clock.day);
    story.update(step, this.hearsTelevision && apartment.tv.speaking !== null);
    this.call.update(step);
  }

  /** Goes to sleep. Call `sleepOn` until it reports how the player woke up. */
  sleep(hours: number, quality = 1): void {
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
      const had = needs.water > 0 && needs.food > 0;
      clock.advanceMinutes(step);
      needs.pass(step, 'asleep', sleeping.quality);
      if (needs.died) { this.sleeping = null; return null; }
      if (had && (needs.water <= 0 || needs.food <= 0)) return this.wake('woken');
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
  get exhausted(): boolean { return this.needs.rest <= 0 && !this.needs.died && !this.sleeping; }
  collapse(): void { this.sleep(SLEEP.collapse.hours, SLEEP.collapse.quality); }

  /** Uses what is in view, or what a hand has just reached although the eyes have moved on. */
  use(thing = this.focus): UseResult {
    if (thing?.id === 'front-door') this.story.reach('door');
    return thing?.use(this.player) ?? null;
  }

  /** Opens the container in view, if there is one, and returns its name. */
  search(): string | null {
    const { focus } = this;
    if (!focus?.storage) return null;
    if (focus instanceof Openable && !focus.open) focus.use(this.player);
    return focus.storage;
  }

  consume(uid: number): Meal | MealRefusal {
    const meal = this.belongings.consume(uid);
    if (typeof meal !== 'string') this.swallow(meal);
    return meal;
  }

  /** One glass from the tap. */
  sip(): void { this.swallow({ kind: 'water', drink: true, kcal: 0, ml: 250 }); }

  /** True when looking at running water with something to fill. */
  get canFill(): boolean { return this.focus instanceof Tap && !this.focus.dry && this.belongings.canRefill; }

  /** Fills everything carried at the tap in view. Returns millilitres. */
  fill(): number {
    if (!this.canFill) return 0;
    const ml = this.belongings.refill();
    if (ml) (this.focus as Tap).run(1 + ml / 2500);
    return ml;
  }

  private swallow(meal: Meal): void {
    this.today.kcal += meal.kcal;
    this.today.ml += meal.ml;
    this.needs.take(meal);
    this.bus.emit('player:meal', meal);
  }

  /** Puts something down where the player looks: on a table, or on the floor nearby. */
  drop(uid: number, yaw: number, pitch: number): boolean { return this.belongings.drop(uid, this.dropSpot(yaw, pitch), yaw + 0.35); }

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
        if (!below || (below.owner && !((below.owner as { thing?: Interactable }).thing instanceof Bed))) continue;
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
    this.physics.dispose();
  }
}

