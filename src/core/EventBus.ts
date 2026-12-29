import type { Alert } from '../world/apartment/interactables';
import type { Place } from '../audio/hearing';
import type { Footfall } from '../player/Gait';
import type { DishId } from '../balance/cooking';
import type { ItemKind } from '../balance/items';
import type { SoundName } from '../audio/synth';
import type { Vec3 } from '../physics/Physics';
import type { Meal } from '../inventory/Belongings';
import type { Cause, Need, NeedState } from '../player/Needs';
import type { Sign } from '../player/Illness';
import type { Person } from '../people/Person';
import type { TrustReason } from '../balance/trust';
import type { Outlook, WeatherName } from './Weather';

/** Every event in the game and its payload. Add new events here so listeners stay typed. */
export interface GameEvents {
  'clock:hour': { day: number; hour: number };
  'clock:day': { day: number };
  /** City power or running water stopped for good. */
  'city:cut': { what: 'power' | 'water' };
  /** One portion was eaten or drunk. */
  'player:meal': Meal;
  /** A need fell to a worse state. */
  'player:need': { need: Need; state: Exclude<NeedState, 'fine'> };
  'player:died': { cause: Cause };
  /** The body makes itself felt. Never why. */
  'player:sign': { sign: Sign };
  /** The player coughs, 0 lightly to 1 hard. */
  'player:cough': { force: number };
  /** Somebody else coughs, in apartment coordinates. */
  'person:cough': { at: Vec3 };
  /** The air of this place smells of people. */
  'air:stale': { place: Place };
  /** Something made a noise. `at` is in apartment coordinates, null for the player's own body. */
  'sound': { name: SoundName; at: Vec3 | null; gain?: number; seconds?: number };
  /** A foot of the player comes down on this kind of floor. */
  'step': { floor: 'stepWood' | 'stepStone' | 'stepSoft'; fall: Footfall };
  /** The player notices that the weather has turned, or what is coming. */
  'weather:turn': { name: WeatherName };
  'weather:signs': Outlook;
  /** Lightning, 0 far to 1 close. `side` is where it strikes, in radians. */
  'weather:lightning': { near: number; side: number };
  /** The phone received something. */
  'phone:message': { count: number };
  'phone:call': Record<string, never>;
  /** The batteries of the torch in the hand are used up. */
  'torch:empty': Record<string, never>;
  /** A flame went out: burned down, by the weather, or by running with it. */
  'flame:out': { why: 'burned' | 'weather' | 'running' };
  /** A small stove or a fire went out. */
  'heat:out': { kind: 'camp' | 'fire'; why: 'burned' | 'weather'; at: Vec3 };
  /** What comes out of the tap is not safe any more. */
  'water:cloudy': Record<string, never>;
  /** Cloudy water upsets the stomach. */
  'player:upset': Record<string, never>;
  /** Something in a pot is done, burns, or is lost. */
  'dish': { id: DishId; state: 'done' | 'burnt' | 'ruined'; /** The heat it is on. */ on: string };
  /** The player knows a new dish: from a card, or by trying. */
  'recipe:learned': { id: DishId; how: 'card' | 'tried' };
  /** The tool in the hand is worn out now. */
  'tool:worn': { kind: ItemKind };
  /** The player broke something open, in world coordinates. */
  'broken': { at: Vec3; how: Alert };
  /** Somebody thinks differently of the player now, and why. */
  'person:trust': { person: Person; change: number; why: TrustReason };
}

type Listener<T> = (payload: T) => void;

export class EventBus<E extends object = GameEvents> {
  private listeners = new Map<keyof E, Set<Listener<never>>>();

  /** Returns a function that removes the listener. */
  on<K extends keyof E>(event: K, listener: Listener<E[K]>): () => void {
    const set = this.listeners.get(event) ?? new Set<Listener<never>>();
    set.add(listener);
    this.listeners.set(event, set);
    return () => set.delete(listener);
  }

  emit<K extends keyof E>(event: K, payload: E[K]): void {
    // Copied so a listener may remove itself while the event is being sent.
    for (const listener of [...(this.listeners.get(event) ?? [])]) {
      (listener as Listener<E[K]>)(payload);
    }
  }
}
