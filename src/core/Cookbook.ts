import { DISH_IDS, KNOWN, LEARNED, recipeOf, type DishId } from '../balance/cooking';
import type { ItemKind } from '../balance/items';
import type { EventBus } from './EventBus';

/** Which dishes this survivor knows. */
export class Cookbook {
  private readonly learned = new Set<DishId>();

  constructor(private readonly bus: EventBus) {}

  knows(id: DishId): boolean { return KNOWN.includes(id) || this.learned.has(id); }
  /** In the order of the book. */
  get dishes(): DishId[] { return DISH_IDS.filter((id) => this.knows(id)); }
  get unknown(): DishId[] { return LEARNED.filter((id) => !this.knows(id)); }

  /** False when it was known already. */
  learn(id: DishId, how: 'card' | 'tried'): boolean {
    if (this.knows(id)) return false;
    this.learned.add(id);
    this.bus.emit('recipe:learned', { id, how });
    return true;
  }
  /** Whoever puts exactly the right things into a pot has found out how it is done. */
  tried(used: readonly ItemKind[]): void {
    for (const id of this.unknown) {
      const { takes, fries } = recipeOf(id), all = takes.reduce((sum, { need }) => sum + need, 0), times = used.length / all;
      if (!fries && (times === 1 || times === 2) && takes.every(({ any, need }) => used.filter((kind) => any.includes(kind)).length === need * times)) this.learn(id, 'tried');
    }
  }

  save(): DishId[] { return [...this.learned]; }
  restore(saved: readonly DishId[]): void { this.learned.clear(); for (const id of saved) this.learned.add(id); }
  /** Somebody else begins with an empty book. */
  forget(): void { this.learned.clear(); }
}
