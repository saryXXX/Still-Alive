/** The world as data: where things are, and what kind of place it is. Nothing here draws, moves or remembers anything. X is east, Z is south, in metres from the player's house. */
export type Spot = readonly [x: number, z: number];

export type RegionId = 'city' | 'industry' | 'suburbs' | 'countryside' | 'wilderness' | 'quarantine' | 'coast';

/** What can be found in a region, compared with each other: 0 nothing, 1 the most. */
export interface Resources { food: number; medicine: number; tools: number; fuel: number; clothes: number; nature: number; }

export interface Region {
  readonly id: RegionId;
  /** The border. Countryside has none: it is all land that belongs to nobody else. */
  readonly border: readonly Spot[] | null;
  /** People for each square kilometre before the outbreak, and how hard it hit them, 0 to 1. */
  readonly people: number; readonly outbreak: number;
  readonly resources: Resources;
}
export interface District { readonly id: string; readonly region: RegionId; }
export interface Neighbourhood { readonly id: string; readonly district: string; readonly at: Spot; /** Built up as far as this. */ readonly radius: number; }

export type LineKind = 'highway' | 'main' | 'street' | 'lane' | 'rail' | 'river';
/** Something long that belongs to the world and not to a sector. */
export interface Line { readonly id: string; readonly kind: LineKind; /** From edge to edge. */ readonly width: number; readonly through: readonly Spot[]; }
