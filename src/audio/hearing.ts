import { OUTSIDE, PLACES, type Outside } from '../geo/places';
import type { RoomName } from '../world/apartment/materials';

/** `outside` is the city heard through glass, `neighbour` the flat behind the hall wall, and `teo` flat 9B. `stairs17`, `flat1a` and `flat2b` are in number 17, `laundry` in number 15 and `shed` in the courtyard. `tilia` is the supermarket and `depot` its store. `garage` is the workshop. `stairs4`, `flat11` and `flat22` are in number 4, by the park. */
export type Place = RoomName | 'outside' | 'neighbour' | Outside;
export interface Passage { rooms: readonly [Place, Place]; /** 0 closed to 1 open. */ open: number; }

/** How much of a sound gets through a closed and an open door. The living room and kitchen are one space. */
const THROUGH = { closed: 0.16, open: 0.8, window: 0.2, wall: 0.1 } as const;
const CITY = OUTSIDE.flatMap((name): [Place, Place, number][] => { const heard = PLACES[name].city; return heard === undefined ? [] : [['outside', name, heard]]; });
export const doorway = (openness: number): number => THROUGH.closed + (THROUGH.open - THROUGH.closed) * openness;

/** The clearest way from one room to another, 1 for the same room. */
export function clarity(from: Place, to: Place, passages: readonly Passage[]): number {
  const links: [Place, Place, number][] = passages.map(({ rooms: [a, b], open }) => [a, b, doorway(open)]);
  links.push(['living', 'kitchen', 0.95], ...CITY, ['neighbour', 'stairs', 0.22]);
  for (const room of ['bedroom', 'living', 'kitchen'] as const) links.push(['outside', room, THROUGH.window]);
  for (const room of ['hall', 'bathroom'] as const) links.push(['neighbour', room, THROUGH.wall]);
  const best = new Map<Place, number>([[from, 1]]);
  // As many rounds as there are rooms is always enough.
  for (let i = 0, better = true; i < 17 && better; i++) {
    better = false;
    for (const [a, b, k] of links) for (let side = 0; side < 2; side++) {
      const x = side ? b : a, y = side ? a : b;
      // Sound does not travel through the flat by going outside or next door.
      if ((x === 'outside' || x === 'neighbour') && x !== from) continue;
      const via = (best.get(x) ?? 0) * k;
      if (via > (best.get(y) ?? 0)) { best.set(y, via); better = true; }
    }
  }
  return best.get(to) ?? 0.03;
}

/** Walls take the high notes first, then the loudness. */
export const muffle = (clear: number): { gain: number; hz: number } => ({ gain: 0.22 + 0.78 * clear, hz: Math.min(16000, 330 * 48 ** clear) });
