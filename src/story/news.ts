import { REPORTS } from '../balance/outbreak';
import { en } from '../i18n/en';
import { lineSeconds } from './broadcast';

export type Shot = 'warning' | 'opener' | 'city' | 'map' | 'hospital' | 'road' | 'studio' | 'lost' | 'dark';
export interface Beat {
  shot: Shot;
  /** Which of the three reports is on air. */
  report: number;
  /** Recording that is heard, and how long the picture waits before and after it. */
  line?: string; lead: number; rest: number;
  /** How badly the picture and the sound are disturbed, 0 to 1. */
  damage: number;
}

const news = (n: number, shot: Shot, report: number, damage: number, lead = 0.15, rest = 0.55): Beat => ({ shot, report, line: `news-${n}`, lead, rest, damage });
const opener = (report: number, damage: number, lead: number): Beat => ({ shot: 'opener', report, lead, rest: 0, damage });

/** The night before the first morning. It begins calm and ends in the middle of a sentence. */
export const BEATS: readonly Beat[] = [
  { shot: 'warning', report: 0, line: 'warning-0', lead: 1.7, rest: 0.6, damage: 0 },
  opener(0, 0.02, 2.1),
  news(0, 'city', 0, 0.02), news(1, 'map', 0, 0.03),
  opener(1, 0.35, 1.9),
  news(2, 'map', 1, 0.08), news(3, 'hospital', 1, 0.14), news(4, 'road', 1, 0.2),
  opener(2, 0.75, 1.5),
  news(5, 'map', 2, 0.3), news(6, 'city', 2, 0.45), news(7, 'studio', 2, 0.6, 0.6, -0.12),
  { shot: 'lost', report: 2, lead: 2.6, rest: 0, damage: 1 },
  { shot: 'dark', report: 2, lead: 1.1, rest: 0, damage: 0 },
];

export const captionOf = (line: string): string => (line === 'warning-0' ? en.news.warning.spoken : en.news.lines[Number(line.slice(5))]!);
const long = (beat: Beat) => beat.lead + (beat.line ? lineSeconds(beat.line) : 0) + beat.rest;
const STARTS = BEATS.map((_, i) => BEATS.slice(0, i).reduce((sum, beat) => sum + long(beat), 0));
export const NEWS_SECONDS = STARTS.at(-1)! + long(BEATS.at(-1)!);

export interface Moment { beat: Beat; index: number; /** Seconds since this picture appeared. */ into: number; seconds: number; spoken: { id: string; into: number; text: string } | null; clock: string; }

/** Everything about one moment of the broadcast. */
export function newsAt(seconds: number): Moment {
  const t = Math.max(0, Math.min(NEWS_SECONDS, seconds));
  let index = STARTS.length - 1;
  while (STARTS[index]! > t) index--;
  const beat = BEATS[index]!, into = t - STARTS[index]!, said = into - beat.lead;
  const spoken = beat.line && said >= 0 && said < lineSeconds(beat.line) ? { id: beat.line, into: said, text: captionOf(beat.line) } : null;
  return { beat, index, into, seconds: t, spoken, clock: REPORTS[beat.report]!.time };
}
