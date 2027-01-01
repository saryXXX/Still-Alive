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

/** The part of the avenue's barrier that is pushed aside on the same day, also between two posts. X from and to. */
export const NORTH_GAP = { x: [2.391, 4.818] } as const;

/** Boxes in which the painted city makes way for what is built here. */
export const HOLES: readonly (readonly [Vec3, Vec3])[] = [
  [[STREET.west - 9, -1, STREET.north - 9], [STREET.east + 9, 0.12, FRONT + 0.1]],
  [[STREET.west - 9, -1, FRONT - 0.1], [13.1, 3.55, FRONT + 0.1]],
  [[CORNER.x[0] - 0.1, -1, CORNER.front - 0.1], [CORNER.x[1] + 0.1, 3.55, CORNER.front + 0.1]],
  [[STREET.west - 9, 0.1, STREET.north - 9], [STREET.east + 12, 0.3, CORNER.front + 3]],
];
/** The same for what is loaded later, by sector. */
export const LATER_HOLES: Readonly<Record<string, readonly (readonly [Vec3, Vec3])[]>> = {
  's:0:0': [[[-64, -1, STREET.north - 9], [BLOCK.seam, 3.55, FRONT + 0.1]], [[HOUSES[22].x[1] + 0.01, -1, -51.75], [WEST_HOUSE.x[0] - 0.03, 4.9, STREET.north - 9]],
    // The avenue, the first side street and the near half of the park.
    // West and east of the side wall of the corner house, which is seen from the courtyard and stays painted.
    [[-39.6, -1, -64], [WEST_HOUSE.x[0] - 0.03, 3.55, -38.9]], [[WEST_HOUSE.x[0] + 0.05, -1, -64], [30.2, 3.55, -38.9]], [[30.2, -1, -64], [39.66, 3.55, STREET.north - 9]], [[39.66, -1, -49.85], [48, 0.3, STREET.north - 9]]],
  's:-1:0': [[[BLOCK.west, -1, STREET.north - 9], [-64, 3.55, FRONT + 0.1]]],
  's:0:-1': [[[-39.6, -1, -107.1], [39.66, 3.55, -64]], [[39.66, -1, -79.5], [48, 0.3, -67]]],
};
export type BlockSector = 's:0:0' | 's:-1:0';
export const BLOCK_SECTORS: readonly BlockSector[] = ['s:0:0', 's:-1:0'];
/** Files with plain shapes, and the sectors that bring them. */
export type NorthPart = 'n:0' | 'n:1' | 'p:0' | 'p:1';
export type Part = BlockSector | NorthPart;
export const PARTS: Readonly<Record<string, readonly Part[]>> = { 's:0:0': ['s:0:0', 'n:0', 'p:0'], 's:-1:0': ['s:-1:0'], 's:0:-1': ['n:1', 'p:1'] };
export const ALL_PARTS: readonly Part[] = Object.values(PARTS).flat();
/** Where one of the two ends and the other begins. */
export const BLOCK_EDGE = -64;

/**
 * The north side of Linden: 72 metres of avenue behind its barrier, two side streets to the east, and a park to the west. Its houses stand where the painted ones always stood.
 * `seam` is where its own ground begins, `end` the last barrier, `west` what divides the avenue from the squares and the park.
 */
export const NORTH = {
  seam: STREET.north - 9, end: -103, back: -107, west: -13.8, edge: -64, road: [-12.1, 9.6], east: 39.6,
  /** Side streets: the houses on both sides, and the road between the pavements. */
  first: { z: [-52.7, -40], road: [-50.2, -42.6] }, second: { z: [-79.5, -67.7], road: [-77, -70.2] },
  /** The planted strip in the middle of the avenue. */
  strip: { x: [-2.75, 0.25], z: [[-66.4, -53.6], [-100.6, -81]] },
} as const;
/** Its houses: X and Z from and to. The front looks south unless it says otherwise. */
export const NORTH_HOUSES = {
  park: { x: [-25.8, -13.8], z: [-66.8, -54.8] }, tower: { x: [-28.8, -13.8], z: [-93, -78] },
  market: { x: [14.5, 29.5], z: [-67.7, -52.7] }, annexe: { x: [29.5, 39.6], z: [-67.7, -56] },
  garage: { x: [14.9, 26.9], z: [-91.5, -79.5] }, garageYard: { x: [26.9, 39.6], z: [-91.5, -79.5] },
} as const;
/** The park, from its iron gate to the wall in the north, and the lane that leads out of it to the avenue. */
export const PARK = { x: [-39.4, -28.8], z: [-92.6, -51.84], gate: -26.2, lane: [-78, -66.8], square: { x: [-26.4, -13.8], z: [-54.8, -40.8] } } as const;
/** The back gate of the courtyard, in its north wall. */
export const BACK_GATE = { x: [-31.75, -30.75], z: -51.72, high: 2.06 } as const;

/** The launderette in the east end of number 15, and the room behind it. */
export const LAUNDRY = { x: [-45.1, -37.3], z: [0, 6.4], top: 3.5, door: [-40.5, -39.1], windows: [[-44.6, -41.4], [-38.8, -37.6]], back: { door: [-39.6, -38.7], x: [-41.6, -37.4], deep: 3.1 } } as const;
/**
 * Inside the supermarket: the sales room, and the store behind it with its ramp. `gap` is where somebody pushed the glass doors apart, `papers` and `southPapers` the windows behind newspaper,
 * `inner` the door between both rooms, and `ramp` the steel door that stopped halfway, `under` metres above the pavement.
 */
export const TILIA = { x: [14.8, 29.4], z: [-67.4, -53], high: 3.25, gap: [-59.42, -58.2], papers: [[-66.85, -63.95], [-63.65, -60.75], [-57.55, -54.65]], southPapers: [[15.85, 18.75], [19.05, 21.95]], glass: [0.4, 2.7], inner: [-59.7, -58.6] } as const;
export const DEPOT = { x: [29.55, 39.3], z: [-67.4, -56.35], high: 3.15, ramp: [30.85, 34.15], under: 1.38, cage: { x: 36.2, z: -64.1, door: [36.45, 37.45] } } as const;
/**
 * Inside the workshop: `roller` is the door that still runs, `jammed` the one that does not, `door` the way from the yard in the east wall. The windows in the west have panes that nobody can see through.
 * `gate` leads from the side street into the yard; its leaf goes from `split` to the east.
 */
export const GARAGE = { x: [15.2, 26.65], z: [-91.3, -79.82], high: 3.3, roller: [19.85, 23.15], jammed: [15.85, 19.15], tall: 2.85, door: [-83.6, -82.6], windows: [[-90.25, -87.55], [-86.85, -84.15]], sill: [0.8, 2.95], gate: [31.1, 34.4], split: 32.7, bench: [18.4, 22.5] } as const;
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

/**
 * Inside number 4, the house between the square and the park. Its upper floors are bands of glass all the way round, so every room at the edge of it has a long window.
 * The stairs begin at `front` and count inwards, towards the north. Flat 11 lies to the west, flat 22 to the east and behind the stairs. `walls` are the middles of the inner walls.
 */
export const FOUR = {
  storey: 3, high: 2.7, front: -55, face: NORTH_HOUSES.park.z[1],
  stairs: { x: [-19.9, -16.9], landing: 2.4, turn: 4.7, back: 6.1, well: [-18.5, -18.3] },
  door: [-18.57, -17.55], flatDoors: [-57.2, -56.3],
  a: { floor: 1, x: [-25.6, -20.05], z: [-66.6, -55], walls: { living: -60.3, bedroom: -63.3, bath: -22.8 } },
  b: { floor: 2, x: [-16.75, -14], back: -19.85, z: [-66.6, -55], walls: { living: [-61.22, -61], bedroom: -64.05, bath: -17.3 } },
} as const;
/** The band of glass above each floor of number 4, and how far its bars stand apart, counted from the corner of the house. */
export const BAND = { high: [0.95 - KERB, 2.45 - KERB], every: 0.75, first: 0.5, x: NORTH_HOUSES.park.x[0], z: NORTH_HOUSES.park.z[0] } as const;

/** The bus stop. */
export const SHELTER = { x: [-52.6, -48.8], z: [-2.9, -4.3] } as const;
/** Under its roof, at a point of the world. */
export const underShelter = (x: number, z: number): boolean => x > SHELTER.x[0] && x < SHELTER.x[1] && z > SHELTER.z[1] - 0.1 && z < SHELTER.z[0];
