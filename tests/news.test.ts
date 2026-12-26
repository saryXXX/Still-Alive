import { expect, it } from 'vitest';
import type { Playing, Speaker } from '../src/audio/AudioManager';
import { NewsSound } from '../src/audio/NewsSound';
import { COUNTRY, REPORTS } from '../src/balance/outbreak';
import { en } from '../src/i18n/en';
import { BEATS, NEWS_SECONDS, newsAt } from '../src/story/news';
import { lineSeconds } from '../src/story/broadcast';

const { lines, headlines } = en.news;
const n = (value: number) => value.toLocaleString('en-US');

it('every number that is spoken is the one on the map, and the numbers only rise', () => {
  const [evening, night, morning] = REPORTS;
  for (const [line, parts] of [
    [1, [n(evening!.infected), 'five cities', String(evening!.deaths)]], [2, [n(night!.infected), String(night!.deaths)]], [3, [String(COUNTRY.hospitals), String(night!.fullHospitals)]],
    [4, ['Four regions', `${night!.cities} cities`]], [5, ['2:36', n(morning!.infected), n(morning!.deaths), `${morning!.cities} cities`]],
  ] as const) for (const part of parts) expect(lines[line]).toContain(part);
  expect([evening!.cities, night!.regions]).toEqual([5, 4]);
  // "Every hospital in the country is full."
  expect(morning!.fullHospitals).toBe(COUNTRY.hospitals);
  for (let i = 1; i < REPORTS.length; i++) for (const key of ['infected', 'deaths', 'hospitalised', 'cities', 'regions', 'fullHospitals'] as const) expect(REPORTS[i]![key], key).toBeGreaterThan(REPORTS[i - 1]![key]);
  for (const r of REPORTS) { expect(r.deaths + r.hospitalised).toBeLessThan(r.infected); expect(r.regions).toBeLessThanOrEqual(COUNTRY.regions); }
});

it('shows every report in order, speaks every line in full, and ends', () => {
  expect(NEWS_SECONDS).toBeGreaterThan(60);
  expect(NEWS_SECONDS).toBeLessThan(90);
  const heard = new Map<string, number>();
  let index = 0;
  for (let t = 0; t <= NEWS_SECONDS; t += 0.05) {
    const moment = newsAt(t);
    expect(moment.index - index === 0 || moment.index - index === 1).toBe(true);
    index = moment.index;
    if (moment.spoken) heard.set(moment.spoken.id, moment.spoken.into);
  }
  expect(index).toBe(BEATS.length - 1);
  expect([...heard.keys()]).toEqual(['warning-0', ...lines.map((_, i) => `news-${i}`)]);
  for (const [id, into] of heard) expect(lineSeconds(id) - into, id).toBeLessThan(0.2);
  expect(headlines.length).toBe(lines.length);
});

it('starts each voice once, stays silent when skipped, and goes on in the middle of a line after a pause', () => {
  const said: { id: string; into: number; stopped: boolean }[] = [], loops: { gain: number; stopped: boolean }[] = [];
  const speaker: Speaker = {
    voice: (id, into): Playing => { const one = { id, into, stopped: false }; said.push(one); return { set() {}, move() {}, stop: () => { one.stopped = true; } }; },
    play() {},
    loop: (): Playing => { const one = { gain: 0, stopped: false }; loops.push(one); return { set: (gain) => { one.gain = gain; }, move() {}, stop: () => { one.stopped = true; } }; },
  };
  const sound = new NewsSound(speaker, () => 0.5);
  let t = 0;
  const go = (until: number) => { for (; t < until; t += 0.05) sound.update(0.05, newsAt(t)); };
  go(14);
  expect(said.map((one) => one.id)).toEqual(['warning-0', 'news-0']);
  sound.pause();
  expect(said.every((one) => one.stopped) && loops.every((one) => one.gain === 0)).toBe(true);
  go(NEWS_SECONDS);
  expect(said[2]!.id).toBe('news-0');
  expect(said[2]!.into).toBeGreaterThan(1);
  expect(said.length).toBe(3 + lines.length - 1);
  sound.stop();
  expect(said.every((one) => one.stopped) && loops.every((one) => one.stopped)).toBe(true);
});
