import type { Vec3 } from '../../physics/Physics';
import type { CarName } from './cars';

/** One thing that somebody packed. `at` is the middle of its underside in metres of the car, whose front points to positive Z. */
export interface Packed { name: 'box' | 'crate' | 'suitcase' | 'suitcase-stickers'; at: Vec3; turn?: number; scale?: number; /** A suitcase on its side. */ flat?: boolean }

const ACROSS = Math.PI / 2;
/** What stands in a boot and on the seats while there is something to find. The first piece shows for a single find, the others as there is more. On the seats two show at once: one in front, where whoever opens a door sees it, and one behind. */
export const CARGO: Record<CarName, { boot: readonly Packed[]; seats: readonly Packed[] }> = {
  saloon: {
    boot: [{ name: 'box', at: [0.3, 0.63, -1.71], scale: 0.78, turn: 0.08 }, { name: 'suitcase', at: [-0.25, 0.63, -1.75], scale: 0.84, flat: true, turn: -0.05 }],
    seats: [{ name: 'box', at: [-0.36, 0.505, 0.13], scale: 0.72, turn: ACROSS + 0.12 }, { name: 'box', at: [0.34, 0.37, -0.6], scale: 0.85, turn: ACROSS + 0.1 }, { name: 'suitcase-stickers', at: [-0.32, 0.37, -0.66], scale: 0.8, turn: 0.06 }],
  },
  limousine: {
    boot: [{ name: 'box', at: [0.32, 0.44, -1.98], scale: 0.95, turn: 0.12 }, { name: 'suitcase', at: [-0.24, 0.44, -1.95], scale: 0.92, flat: true }, { name: 'crate', at: [-0.24, 0.665, -1.93], scale: 0.85, turn: 0.15 }],
    seats: [{ name: 'box', at: [-0.36, 0.63, 0.08], scale: 0.72, turn: ACROSS - 0.13 }, { name: 'box', at: [0.34, 0.645, -0.7], scale: 0.8, turn: ACROSS - 0.08 }, { name: 'crate', at: [-0.34, 0.645, -0.7], scale: 0.85, turn: 0.1 }],
  },
  coupe: {
    boot: [{ name: 'crate', at: [-0.3, 0.53, -2.07], scale: 0.95, turn: 0.08 }, { name: 'box', at: [0.3, 0.53, -2.07], scale: 0.85, turn: ACROSS - 0.1 }],
    seats: [{ name: 'box', at: [-0.36, 0.615, 0.24], scale: 0.72, turn: ACROSS + 0.14 }, { name: 'box', at: [0.36, 0.615, -0.72], scale: 0.75, turn: ACROSS + 0.1 }, { name: 'crate', at: [-0.36, 0.615, -0.72], scale: 0.8, turn: -0.08 }],
  },
  hatch: {
    boot: [{ name: 'box', at: [-0.27, 0.42, -1.55], scale: 0.85, turn: ACROSS + 0.08 }, { name: 'crate', at: [0.27, 0.42, -1.55], scale: 0.85, turn: 0.06 }],
    seats: [{ name: 'box', at: [-0.36, 0.585, 0.06], scale: 0.66, turn: ACROSS - 0.15 }, { name: 'box', at: [0.34, 0.6, -0.82], scale: 0.75, turn: ACROSS - 0.1 }, { name: 'crate', at: [-0.34, 0.6, -0.82], scale: 0.8, turn: 0.08 }],
  },
  sport: {
    boot: [{ name: 'box', at: [0.25, 0.46, -1.74], scale: 0.8, turn: ACROSS + 0.06 }, { name: 'crate', at: [-0.25, 0.46, -1.74], scale: 0.85, turn: -0.06 }],
    seats: [{ name: 'box', at: [-0.36, 0.6, 0.15], scale: 0.72, turn: ACROSS + 0.16 }, { name: 'suitcase', at: [0.34, 0.51, -0.68], scale: 0.75, turn: 0.08 }, { name: 'box', at: [-0.34, 0.51, -0.66], scale: 0.75, turn: ACROSS + 0.12 }],
  },
  van: {
    boot: [{ name: 'box', at: [-0.28, 0.56, -1.9], turn: 0.15 }, { name: 'crate', at: [0.28, 0.56, -1.95], turn: 0.1 }, { name: 'suitcase', at: [0.12, 0.56, -1.4], turn: -0.12 }, { name: 'box', at: [-0.28, 0.9, -1.9], scale: 0.75, turn: -0.2 }],
    seats: [{ name: 'box', at: [-0.36, 0.855, 1.17], scale: 0.72, turn: ACROSS - 0.17 }, { name: 'box', at: [0.35, 0.56, 0.35], turn: 0.1 }, { name: 'crate', at: [-0.35, 0.56, 0.4], turn: 0.2 }],
  },
  estate: {
    boot: [{ name: 'box', at: [0.33, 0.56, -1.95], turn: 0.1 }, { name: 'suitcase', at: [-0.24, 0.56, -1.9], flat: true, turn: 0.06 }, { name: 'crate', at: [0.3, 0.55, -1.45], turn: -0.1, scale: 0.9 }],
    seats: [{ name: 'box', at: [-0.36, 0.615, 0.16], scale: 0.72, turn: ACROSS + 0.18 }, { name: 'box', at: [0.34, 0.595, -0.64], scale: 0.8, turn: ACROSS + 0.08 }, { name: 'suitcase-stickers', at: [-0.32, 0.6, -0.68], scale: 0.75, turn: -0.06 }],
  },
};

/** How many pieces stand there for so many finds: none for nothing, and `first` as soon as there is anything. */
export const piecesFor = (finds: number, most: number, first = 1): number => finds ? Math.min(most, first - 1 + Math.ceil(finds / 2)) : 0;
