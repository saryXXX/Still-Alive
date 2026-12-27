import type { EventBus } from './EventBus';

export const MINUTES_PER_DAY = 24 * 60;

export interface ClockOptions {
  /** Real minutes that one game day lasts. */
  dayLengthMinutes: number;
  /** Minutes after midnight on day 1. */
  startMinute: number;
}

/** Game time. Everything that changes over time reads this, never the system clock. */
export class GameClock {
  private total: number;
  private readonly rate: number;

  constructor(options: ClockOptions, private readonly bus?: EventBus) {
    if (!(options.dayLengthMinutes > 0)) throw new RangeError('dayLengthMinutes must be above 0');
    this.total = options.startMinute;
    this.rate = MINUTES_PER_DAY / (options.dayLengthMinutes * 60);
  }

  /** Game minutes in one real second. */
  get minutesPerSecond(): number { return this.rate; }

  /** Sets the time of a loaded run. Reports nothing, because nothing passes. */
  restore(minutes: number): void { this.total = minutes; }

  /** Game minutes since midnight on day 1. */
  get totalMinutes(): number { return this.total; }
  /** First day is 1. */
  get day(): number { return Math.floor(this.total / MINUTES_PER_DAY) + 1; }
  /** Time of day in hours, 0 up to 24, with fractions. */
  get hours(): number { return (this.total % MINUTES_PER_DAY) / 60; }

  get label(): string {
    const minute = Math.floor(this.total % MINUTES_PER_DAY);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;
  }

  advanceSeconds(realSeconds: number): void { this.advanceMinutes(realSeconds * this.rate); }

  /** Moves time forward and reports every hour and day passed, so sleeping never skips events. */
  advanceMinutes(minutes: number): void {
    if (minutes < 0) throw new RangeError('Time cannot run backwards');
    const target = this.total + minutes;
    let nextHour = (Math.floor(this.total / 60) + 1) * 60;
    while (nextHour <= target) {
      this.total = nextHour;
      const hour = (nextHour % MINUTES_PER_DAY) / 60;
      if (hour === 0) this.bus?.emit('clock:day', { day: this.day });
      this.bus?.emit('clock:hour', { day: this.day, hour });
      nextHour += 60;
    }
    this.total = target;
  }
}
