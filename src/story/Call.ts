import type { EventBus } from '../core/EventBus';
import { en } from '../i18n/en';
import { lineSeconds, type Spoken } from './broadcast';
import type { Story } from './Story';

/** Real seconds. */
export const CALL = { afterAnswer: 5, rings: 28, again: 40, toEar: 2, pause: 0.55, ended: 1.8 } as const;
type Phase = 'none' | 'ringing' | 'answering' | 'talking' | 'ended';

/** Nadia calls once the player has said they are coming. She keeps trying until somebody answers. */
export class Call {
  phase: Phase = 'none';
  /** Seconds in this phase. */
  time = 0;
  private wait: number = CALL.afterAnswer;

  constructor(private readonly story: Story, private readonly bus: EventBus) {}

  get expected(): boolean {
    const { state, network } = this.story;
    return state.phone && network && state.plan === 'leave' && state.calledAt === null;
  }
  /** The phone is in the hand or at the ear. */
  get active(): boolean { return this.phase === 'answering' || this.phase === 'talking'; }

  answer(): void { if (this.phase === 'ringing') this.go('answering'); }

  hangUp(): void { if (this.active) this.finish(); }

  /** The line being spoken, and how far into it she is. Null in the pauses. */
  get speaking(): Spoken | null {
    if (this.phase !== 'talking') return null;
    let left = this.time;
    for (let i = 0; i < en.call.lines.length; i++) {
      const id = `call-${i}`, long = lineSeconds(id);
      if (left < long) return { id, into: left, text: en.call.lines[i]! };
      if ((left -= long + CALL.pause) < 0) return null;
    }
    return null;
  }

  update(seconds: number): void {
    this.time += seconds;
    switch (this.phase) {
      case 'none':
        if (!this.expected) this.wait = CALL.afterAnswer;
        else if ((this.wait -= seconds) <= 0) this.go('ringing');
        break;
      case 'ringing':
        if (!this.expected) this.go('none');
        else if (this.time > CALL.rings) { this.wait = CALL.again; this.go('none'); }
        break;
      case 'answering': if (this.time >= CALL.toEar) this.go('talking'); break;
      case 'talking': if (this.time >= CALL_SECONDS) this.finish(); break;
      case 'ended': if (this.time >= CALL.ended) this.go('none'); break;
    }
  }

  private finish(): void {
    this.story.called();
    this.go('ended');
  }

  private go(phase: Phase): void {
    this.phase = phase;
    this.time = 0;
    if (phase === 'ringing') this.bus.emit('phone:call', {});
  }
}

export const CALL_SECONDS = en.call.lines.reduce((sum, _, i) => sum + lineSeconds(`call-${i}`) + CALL.pause, 0);
