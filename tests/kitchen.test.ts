import { expect, it } from 'vitest';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { ITEMS } from '../src/balance/items';
import { NEEDS } from '../src/balance/needs';
import { Belongings } from '../src/inventory/Belongings';
import { Store } from '../src/inventory/Store';
import { supply } from '../src/world/apartment/supplies';
import { run } from './apartmentHelpers';

it('the kitchen lasts long enough to learn the game, and less on harder levels', () => {
  // The real cupboards, copied empty, so one apartment is enough for many different homes.
  const cupboards = [...new Set(run.apartment.things.map((t) => t.storage).filter((id) => id !== null))].map((id) => run.belongings.store(id));
  const SEEDS = 40;
  const days = LEVELS.map((level) => {
    const { values } = createProfile(choicesFor(level));
    let kcal = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const home = new Belongings();
      for (const { id, width, height, shelfRows, climate } of cupboards) home.addStore(new Store(id, width, height, { shelfRows, climate }));
      supply(home, values, seed);
      for (const { kind, left, count } of home.all()) {
        const { portions = 1, food, drink } = ITEMS[kind] as { portions?: number; food?: { kcal: number }; drink?: { kcal?: number } };
        kcal += (food?.kcal ?? drink?.kcal ?? 0) * (left ?? portions) * count;
      }
    }
    return kcal / SEEDS / (NEEDS.perDay.food * values.needsRate);
  });
  console.log(`Days of food at home: ${days.map((d) => d.toFixed(1)).join(', ')}`);
  for (let i = 1; i < 4; i++) expect(days[i]).toBeLessThan(days[i - 1]!);
  expect(days[3]).toBeGreaterThan(1.5);
  expect(days[0]).toBeLessThan(20);
});
