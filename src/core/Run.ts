import { TIME } from '../balance/time';
import type { DifficultyProfile } from '../balance/difficulty';
import { MOVEMENT } from '../balance/movement';
import { SLEEP } from '../balance/needs';
import { Belongings, type Meal, type MealRefusal } from '../inventory/Belongings';
import { Physics, type Vec3 } from '../physics/Physics';
import { Needs } from '../player/Needs';
import { PlayerController, type MoveInput } from '../player/PlayerController';
import { APARTMENT_ORIGIN, Apartment, START } from '../world/apartment/Apartment';
import { Bed, Openable, Tap, type Interactable, type UseResult } from '../world/apartment/interactables';
import type { Materials, RoomLight } from '../world/apartment/materials';
import { supply } from '../world/apartment/supplies';
import { EventBus } from './EventBus';
import { GameClock } from './GameClock';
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
  /** Set while the player sleeps. */
  sleeping: { readonly hours: number; readonly until: number; readonly quality: number } | null = null;
  /** Clock minutes when this run began, for telling how long it lasted. */
  startedAt = this.clock.totalMinutes;
  /** What the player is looking at and can use. */
  focus: Interactable | null = null;

  /** What was eaten and drunk since midnight. Only for the inventory; `needs` holds the body. */
  today = { kcal: 0, ml: 0 };

  /** `seed` decides which supplies are found. The same seed gives the same home. */
  constructor(readonly difficulty: DifficultyProfile, materials: Materials, light: RoomLight, readonly seed = 1) {
    this.needs = new Needs(difficulty.values.needsRate, this.bus);
    this.apartment = new Apartment(this.physics, materials, light, this.belongings);
    supply(this.belongings, difficulty.values, seed);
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
    this.focus = this.lookingAt(yaw, pitch);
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
    this.needs.stamina = this.needs.mostStamina;
    this.player.rise(onFloor ? 0.3 : 0.85);
    return how;
  }

  /** Too tired to stay up any longer. */
  get exhausted(): boolean { return this.needs.rest <= 0 && !this.needs.died && !this.sleeping; }
  collapse(): void { this.sleep(SLEEP.collapse.hours, SLEEP.collapse.quality); }

  use(): UseResult { return this.focus?.use(this.player) ?? null; }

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
    return (hit?.owner as { thing?: Interactable } | undefined)?.thing ?? null;
  }

  dispose(): void {
    this.apartment.dispose();
    this.physics.dispose();
  }
}

