import type { Vec3 } from '../../physics/Physics';
import type { Place } from '../../audio/hearing';

/** Where the places of the district are. World coordinates: the street is at Y = 0, north is negative Z. */

/** Origin of the player's flat, on the ninth floor. Saves and sounds count from here everywhere. */
export const HOME: Vec3 = [-5.2, 29.4, 0];
/** The house front, and the height of the pavement and the ground floors. */
export const FRONT = -0.25;
export const KERB = 0.16;
export const FLOORS = 9;
/** Height from one floor of the house to the next. */
export const STOREY = (HOME[1] - KERB) / FLOORS;
/** What the player can walk between: barriers at both ends of the street and across the avenue. */
export const STREET = { west: -20, east: 22, north: -31, road: [-4.6, -24.4] } as const;
/** The corner house north of the street, whose ground floor is the pharmacy. Its front is at `front`. */
export const CORNER = { x: [12.1, 30.1], front: -27 } as const;
export const WEST_HOUSE = { x: [-26.6, -14.6], front: -28.8 } as const;
export const GROCERY = { x: [-13.4, -2.2], z: [0, 9.4], top: 3.5, door: [-6.4, -4.8] } as const;
export const PHARMACY = { x: [13, 21.4], z: [-35.2, -27.2], top: 3.4, door: [16.4, 17.6] } as const;

/** In apartment coordinates, like the flat itself. */
export const STAIRS = { x: [10.6, 16.7], z: [4.4, 7.8], landing: 12.6, turn: 15.12, well: [5.9, 6.3] } as const;
export const TEO = { x: [10.7, 18], z: [0, 4.3] } as const;

/** Boxes in which the painted city makes way for what is built here. */
export const HOLES: readonly (readonly [Vec3, Vec3])[] = [
  [[STREET.west - 9, -1, STREET.north - 9], [STREET.east + 9, 0.12, FRONT + 0.1]],
  [[-14.1, -1, FRONT - 0.1], [13.1, 3.55, FRONT + 0.1]],
  [[CORNER.x[0] - 0.1, -1, CORNER.front - 0.1], [CORNER.x[1] + 0.1, 3.55, CORNER.front + 0.1]],
  [[STREET.west - 9, 0.1, STREET.north - 9], [STREET.east + 12, 0.3, CORNER.front + 3]],
];

const within = (v: number, [a, b]: readonly [number, number]): boolean => v >= a && v <= b;

export type Outside = Extract<Place, 'stairs' | 'street' | 'grocery' | 'pharmacy' | 'teo'>;
/** Which place outside the flat this is, in apartment coordinates. Null inside the flat. */
export function districtAt([x, y, z]: Vec3): Outside | null {
  const up = y > -1;
  if (up && x < 10.55) return null;
  const X = x + HOME[0], Y = y + HOME[1], Z = z + HOME[2];
  if (up && z < 4.35) return 'teo';
  if (within(x, [STAIRS.x[0] - 0.1, STAIRS.x[1]]) && z >= 4.35) return 'stairs';
  if (Y < 5 && within(x, [STAIRS.x[0] - 0.1, STAIRS.landing + 0.1]) && Z > FRONT) return 'stairs';
  // The room of the caretaker, behind the west wall of the entrance.
  if (Y < 5 && within(x, [STAIRS.x[0] - 2.75, STAIRS.x[0]]) && Z > FRONT + 0.15) return 'stairs';
  if (Y < 5 && within(X, GROCERY.x) && Z > FRONT + 0.1) return 'grocery';
  if (Y < 5 && within(X, PHARMACY.x) && Z < PHARMACY.z[1]) return 'pharmacy';
  return 'street';
}
