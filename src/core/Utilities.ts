import { CLOUDY } from '../balance/cooking';
import { CUT_HOUR } from '../balance/time';
import type { EventBus } from './EventBus';
import type { GameClock } from './GameClock';

/** Clock minutes at which the power stops when it does so on this day. */
export const cutAt = (day: number): number => ((day - 1) * 24 + CUT_HOUR.power) * 60;

/** City power and running water. Each stops for good on a day set by the difficulty. */
export class Utilities {
  power = true;
  water = true;
  /** Clock minutes at which the power stopped. Kept, because an easier difficulty would name another day. */
  since: number | null = null;

  /** Whether the player has been told that the tap runs cloudy. */
  private told = false;

  constructor(private readonly clock: GameClock, private readonly bus: EventBus, private readonly days: { powerOff: number; waterOff: number }) {
    bus.on('clock:hour', () => this.check());
  }

  /** The last days before the water stops. What comes out of the tap is not safe any more. */
  get cloudy(): boolean { return this.water && this.reached(this.days.waterOff - CLOUDY.days, CUT_HOUR.water); }

  private check(): void {
    const { powerOff, waterOff } = this.days;
    if (this.cloudy && !this.told) { this.told = true; this.bus.emit('water:cloudy', {}); }
    if (this.power && this.reached(powerOff, CUT_HOUR.power)) {
      this.power = false;
      this.since = cutAt(powerOff);
      this.bus.emit('city:cut', { what: 'power' });
    }
    if (this.water && this.reached(waterOff, CUT_HOUR.water)) {
      this.water = false;
      this.bus.emit('city:cut', { what: 'water' });
    }
  }

  private reached(day: number, hour: number): boolean { return this.clock.totalMinutes >= ((day - 1) * 24 + hour) * 60; }
}
