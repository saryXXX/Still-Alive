import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import recordings from '../src/story/recordings.json';

describe('recordings', () => {
  it('exist for every spoken line, with exactly the words of the caption', () => {
    const lines = Object.entries(en.broadcast.programmes).flatMap(([name, all]) => all.map((text, i) => [`${name}-${i}`, text]));
    lines.push(...en.call.lines.map((text, i) => [`call-${i}`, text]));
    lines.push(['warning-0', en.news.warning.spoken], ...en.news.lines.map((text, i) => [`news-${i}`, text]));
    for (const voice of ['m', 'f']) lines.push(...Object.entries(en.people.lines).map(([name, text]) => [`street-${voice}-${name}`, text]));
    const book = recordings;
    expect(Object.keys(book).sort()).toEqual(lines.map(([id]) => id).sort());
    for (const [id, text] of lines) {
      expect(book[id].text).toBe(text);
      // 48 kilobits a second: the size of the file has to fit the length it is supposed to have.
      expect(Math.abs(statSync(`public/voice/${id}.sound`).size / 6000 - book[id].seconds), id).toBeLessThan(0.35);
    }
  });
});
