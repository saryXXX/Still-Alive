import type { Moment } from '../story/news';
import type { Playing, Speaker } from './AudioManager';

/** Voice, music and interference of the broadcast. The words carry it; everything else stays below them. */
export class NewsSound {
  private readonly bed: Playing;
  private readonly noise: Playing;
  private voice: { id: string; playing: Playing } | null = null;
  private index = -1;
  private glitch = 3;

  constructor(private readonly speaker: Speaker, private readonly random: () => number = Math.random) {
    this.bed = speaker.loop('bed', { gain: 0 });
    this.noise = speaker.loop('static', { gain: 0, hz: 5000 });
  }

  update(seconds: number, { beat, index, spoken }: Moment): void {
    const { speaker } = this, { shot, damage } = beat;
    if (index !== this.index) {
      this.index = index;
      if (shot === 'warning') speaker.play('notes', { gain: 0.5 });
      if (shot === 'opener') speaker.play('sting', { gain: 0.55 - 0.2 * damage, hz: 9000 - 6500 * damage, version: 0 });
      if (shot === 'lost') speaker.play('glitch', { gain: 0.6 });
    }
    const news = !['warning', 'opener', 'lost', 'dark'].includes(shot);
    this.bed.set(news ? 0.2 * (1 - damage) : 0, 6000 - 4500 * damage, 1.2);
    // A trace of hiss under everything, as on any old set.
    this.noise.set(shot === 'dark' ? 0 : shot === 'lost' ? 0.26 : 0.006 + 0.05 * damage ** 2, shot === 'lost' ? 5000 : 3000, shot === 'lost' ? 0.05 : 0.5);
    if (damage > 0.05 && news && (this.glitch -= seconds) <= 0) {
      this.glitch = (0.5 + this.random()) * (4.2 - 3.6 * damage);
      speaker.play('glitch', { gain: 0.1 + 0.25 * damage });
    }
    if ((spoken?.id ?? null) === (this.voice?.id ?? null)) return;
    this.voice?.playing.stop(shot === 'lost' ? 0.02 : 0.1);
    this.voice = spoken ? { id: spoken.id, playing: speaker.voice(spoken.id, spoken.into, { gain: 1, hz: 12000 - 7000 * damage }) } : null;
  }

  /** The line goes on where it was after `update` is called again. */
  pause(): void { this.voice?.playing.stop(0.05); this.voice = null; this.bed.set(0); this.noise.set(0); }

  stop(): void { this.pause(); this.bed.stop(0.6); this.noise.stop(0.4); }
}
