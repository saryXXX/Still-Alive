import { en } from '../i18n/en';
import recordings from './recordings.json';

export type Programme = keyof typeof en.broadcast.programmes;

/** What is on that day, or null once nobody is sending any more. */
export function programmeOn(day: number): Programme | null {
  return day <= 1 ? 'first' : day === 2 ? 'second' : day <= 5 ? 'third' : day <= 9 ? 'recording' : null;
}

export interface Spoken { id: string; /** Seconds since the line began. */ into: number; text: string; }
/** Every spoken line is a recording. Its length sets how long the words stay. */
export const lineSeconds = (id: string): number => (recordings as Record<string, { seconds: number }>)[id]!.seconds;
const PAUSE = 0.9;

/** What is being said after this many seconds. Null in the pause between two lines. The programme repeats. */
export function lineAt(programme: Programme, seconds: number): Spoken | null {
  const lines = en.broadcast.programmes[programme], long = lines.map((_, i) => lineSeconds(`${programme}-${i}`));
  let left = seconds % long.reduce((sum, one) => sum + one + PAUSE, 0);
  for (let i = 0; i < lines.length; i++) {
    if (left < long[i]!) return { id: `${programme}-${i}`, into: left, text: lines[i]! };
    if ((left -= long[i]! + PAUSE) < 0) return null;
  }
  return null;
}
