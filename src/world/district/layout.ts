import type { Vec3 } from '../../physics/Physics';

/** Where the places of the district are. World coordinates: the street is at Y = 0, north is negative Z. */

/** Origin of the player's flat, on the ninth floor. Saves and sounds count from here everywhere. */
export const HOME: Vec3 = [-5.2, 29.4, 0];
/** The house front, and the height of the pavement and the ground floors. */
export const FRONT = -0.25;
export const KERB = 0.16;
export const FLOORS = 9;
/** Height from one floor of the house to the next. */
export const STOREY = (HOME[1] - KERB) / FLOORS;
/** The first street: barriers at both ends and across the avenue. */
export const STREET = { west: -20, east: 22, north: -31, road: [-4.6, -24.4] } as const;
/** The corner house north of the street, whose ground floor is the pharmacy. Its front is at `front`. */
export const CORNER = { x: [12.1, 30.1], front: -27 } as const;
export const WEST_HOUSE = { x: [-26.6, -14.6], front: -28.8 } as const;
export const GROCERY = { x: [-13.4, -2.2], z: [0, 9.4], top: 3.5, door: [-6.4, -4.8] } as const;
export const PHARMACY = { x: [13, 21.4], z: [-35.2, -27.2], top: 3.4, door: [16.4, 17.6] } as const;

/** In apartment coordinates, like the flat itself. */
export const STAIRS = { x: [10.6, 16.7], z: [4.4, 7.8], landing: 12.6, turn: 15.12, well: [5.9, 6.3] } as const;
export const TEO = { x: [10.7, 18], z: [0, 4.3] } as const;

/** The street behind the west barrier. `seam` is where its own ground begins, `end` its last barrier, and beyond `west` the painted city goes on. */
export const BLOCK = { seam: STREET.west - 9, end: -87.5, west: -97 } as const;
/** Its houses stand where the painted ones always stood. X from and to, and the front in Z. */
export const HOUSES = {
  17: { x: [-35.1, -14.1], front: FRONT }, 15: { x: [-61, -37], front: FRONT }, 13: { x: [-86, -62], front: FRONT },
  22: { x: [-53.51, -41.51], front: -28.85 }, 24: { x: [-81.36, -63.36], front: -25.32 },
} as const;
/** The pavement before number 24 reaches further into the road, because the house does. */
export const BULGE = { x: [-84.4, -60.3], z: -22.3 } as const;
/** The part of the west barrier whose wire can be cut, between two of its posts. Its last solid part is the row of concrete below. */
export const GAP = { z: [-9.767, -7.388], high: 0.83, wire: STREET.west + 0.343 } as const;

/** Boxes in which the painted city makes way for what is built here. */
export const HOLES: readonly (readonly [Vec3, Vec3])[] = [
  [[STREET.west - 9, -1, STREET.north - 9], [STREET.east + 9, 0.12, FRONT + 0.1]],
  [[STREET.west - 9, -1, FRONT - 0.1], [13.1, 3.55, FRONT + 0.1]],
  [[CORNER.x[0] - 0.1, -1, CORNER.front - 0.1], [CORNER.x[1] + 0.1, 3.55, CORNER.front + 0.1]],
  [[STREET.west - 9, 0.1, STREET.north - 9], [STREET.east + 12, 0.3, CORNER.front + 3]],
];
/** The same for what is loaded later, by sector. */
export const LATER_HOLES: Readonly<Record<string, readonly (readonly [Vec3, Vec3])[]>> = {
  's:0:0': [[[-64, -1, STREET.north - 9], [BLOCK.seam, 3.55, FRONT + 0.1]], [[HOUSES[22].x[1] + 0.01, -1, -51.75], [WEST_HOUSE.x[0] - 0.03, 4.9, STREET.north - 9]]],
  's:-1:0': [[[BLOCK.west, -1, STREET.north - 9], [-64, 3.55, FRONT + 0.1]]],
};
export type BlockSector = 's:0:0' | 's:-1:0';
export const BLOCK_SECTORS: readonly BlockSector[] = ['s:0:0', 's:-1:0'];
/** Where one of the two ends and the other begins. */
export const BLOCK_EDGE = -64;

/** The launderette in the east end of number 15, and the room behind it. */
export const LAUNDRY = { x: [-45.1, -37.3], z: [0, 6.4], top: 3.5, door: [-40.5, -39.1], windows: [[-44.6, -41.4], [-38.8, -37.6]], back: { door: [-39.6, -38.7], x: [-41.6, -37.4], deep: 3.1 } } as const;
/** The courtyard between two houses on the north side: its walls, the wire in front of it, and the gate in that. */
export const YARD = { x: [-41.44, -26.64], z: [-51.6, -28.6], gate: [-34.98, -34.06] } as const;
/** The shed at its far end, from inside. */
export const SHED = { x: [-36.5, -32.7], z: [-51.4, -47.9], high: 2.3, door: [-35.35, -34.4], window: [-33.9, -33.1], sill: [1.0, 1.66] } as const;

/** Inside number 17, in world coordinates. Its painted front has a window every three metres and a storey every three metres, and the rooms behind follow both. */
export const SEVENTEEN = {
  storey: 3, high: 2.7,
  stairs: { x: [-26.3, -23.3], z: [0, 6.1], landing: 2.4, turn: 4.7, well: [-24.9, -24.7] },
  /** The way in from the street, and the two flats that open. */
  door: [-25.44, -24.46], flatDoors: [1.3, 2.2],
  a: { floor: 1, x: [-34.9, -26.45], z: [0, 6.1], walls: [-32.35, -29.05], bath: 3.95 },
  b: { floor: 2, x: [-23.15, -14.3], z: [0, 6.1], walls: [-19.55, -16.85], bath: 3.95, bay: [-22.95, -20.25], deep: -0.82 },
} as const;
/** Where the painted front of number 17 has its windows: from and to in X for one, and the heights above the floor behind it. */
export const windowOf = (column: number): readonly [number, number] => { const from = HOUSES[17].x[0] + column * 3, wide = column % 3 === 1; return [from + (wide ? 0.68 : 1.18), from + (wide ? 2.32 : 1.82)]; };
export const WINDOW_HIGH = [0.97 - KERB, 2.44 - KERB] as const;

/** The bus stop. */
export const SHELTER = { x: [-52.6, -48.8], z: [-2.9, -4.3] } as const;
/** Under its roof, at a point of the world. */
export const underShelter = (x: number, z: number): boolean => x > SHELTER.x[0] && x < SHELTER.x[1] && z > SHELTER.z[1] - 0.1 && z < SHELTER.z[0];
