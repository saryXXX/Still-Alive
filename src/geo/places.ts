import { BLOCK, DEPOT, FOUR, FRONT, GARAGE, GROCERY, NORTH, NORTH_HOUSES, PARK, HOME, HOUSES, KERB, LAUNDRY, PHARMACY, SEVENTEEN, SHED, STAIRS, STREET, TEO, TILIA, YARD } from '../world/district/layout';
import type { Vec3 } from '../physics/Physics';

/** World coordinates. */
interface Room { readonly min: Vec3; readonly max: Vec3; }
export interface PlaceInfo {
  /** World, region, district, neighbourhood, building. Never changes once it was published. */
  readonly id: string;
  /** Under the open sky: weather, sun and wind reach it. */
  readonly open?: true;
  /** Nobody ever heats it. */
  readonly cold?: true;
  /** The sky can be seen from inside. */
  readonly sky?: true;
  /** Whoever stands here overlooks the street, so nothing disappears there. */
  readonly overlooks?: true;
  /** How well it hears the city, 0 to 1. Without this only through its doors. */
  readonly city?: number;
  readonly rooms: readonly Room[];
}

const [hx, hy, hz] = HOME, UP = hy - 1, LOW = -50, room = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Room => ({ min: [x0, y0, z0], max: [x1, y1, z1] });
/** The flat is a place of its own, with rooms that the apartment knows. */
const FLAT = room(-14.2, UP, -4, 10.55 + hx, 40, 12);

const { stairs: S17, storey } = SEVENTEEN, WEST17 = S17.x[0] - 0.075, EAST17 = S17.x[1] + 0.075, floor17 = (n: number) => KERB + n * storey;
const { stairs: S4 } = FOUR, WEST4 = S4.x[0] - 0.075, EAST4 = S4.x[1] + 0.075, BACK4 = FOUR.front - S4.back - 0.05, H4 = NORTH_HOUSES.park;
/** Everything outside the flat that can be entered. The first one that holds a spot counts, and the open street is what is left. */
const DATA = {
  stairs: { id: 'city.linden.house-19.stairs', cold: true, city: 0.05, rooms: [
    room(STAIRS.x[0] - 0.1 + hx, LOW, 4.35 + hz, STAIRS.x[1] + hx, 40, 12),
    room(STAIRS.x[0] - 0.1 + hx, LOW, FRONT, STAIRS.landing + 0.1 + hx, 5, 4.35 + hz),
    // The room of the caretaker, behind the west wall of the entrance.
    room(STAIRS.x[0] - 2.75 + hx, LOW, FRONT + 0.15, STAIRS.x[0] + hx, 5, 12),
  ] },
  teo: { id: 'city.linden.house-19.flat-9b', sky: true, city: 0.2, rooms: [room(10.55 + hx, UP, -4, TEO.x[1] + 1 + hx, 40, 4.35 + hz)] },
  grocery: { id: 'city.linden.corner-market', cold: true, sky: true, overlooks: true, rooms: [room(GROCERY.x[0], LOW, FRONT + 0.1, GROCERY.x[1], 5, 12)] },
  pharmacy: { id: 'city.linden.pharmacy', cold: true, sky: true, overlooks: true, rooms: [room(PHARMACY.x[0], LOW, PHARMACY.z[0] - 6, PHARMACY.x[1], 5, PHARMACY.z[1])] },
  stairs17: { id: 'city.linden.house-17.stairs', cold: true, sky: true, overlooks: true, city: 0.08, rooms: [room(WEST17, LOW, FRONT, EAST17, 12, 7)] },
  flat1a: { id: 'city.linden.house-17.flat-1a', cold: true, sky: true, overlooks: true, city: 0.2, rooms: [room(HOUSES[17].x[0], floor17(1) - 0.4, FRONT, WEST17, floor17(2) - 0.4, 7)] },
  // Its bay hangs over the pavement.
  flat2b: { id: 'city.linden.house-17.flat-2b', cold: true, sky: true, overlooks: true, city: 0.2, rooms: [room(EAST17, floor17(2) - 0.4, FRONT, HOUSES[17].x[1], floor17(3) - 0.4, 7), room(EAST17, floor17(2) - 0.4, FRONT - 0.72, -20.1, floor17(3) - 0.4, FRONT)] },
  laundry: { id: 'city.linden.house-15.launderette', cold: true, sky: true, overlooks: true, rooms: [room(LAUNDRY.x[0], LOW, FRONT + 0.1, LAUNDRY.x[1], 5, LAUNDRY.z[1] + 0.2 + LAUNDRY.back.deep)] },
  shed: { id: 'city.linden.courtyard.shed', cold: true, sky: true, overlooks: true, city: 0.5, rooms: [room(SHED.x[0] - 0.1, LOW, SHED.z[0] - 0.1, SHED.x[1] + 0.1, 3, SHED.z[1] + 0.1)] },
  tilia: { id: 'city.linden.supermarket', cold: true, sky: true, overlooks: true, rooms: [room(TILIA.x[0] - 0.16, LOW, TILIA.z[0] - 0.3, TILIA.x[1] + 0.075, 5, TILIA.z[1] + 0.16)] },
  depot: { id: 'city.linden.supermarket.store', cold: true, sky: true, overlooks: true, rooms: [room(TILIA.x[1] + 0.075, LOW, DEPOT.z[0] - 0.3, DEPOT.x[1] + 0.3, 5, DEPOT.z[1] + 0.25)] },
  garage: { id: 'city.linden.workshop', cold: true, sky: true, overlooks: true, rooms: [room(GARAGE.x[0] - 0.3, LOW, GARAGE.z[0] - 0.2, GARAGE.x[1] + 0.22, 3.6, GARAGE.z[1] + 0.28)] },
  // The second flat reaches around the stairs.
  stairs4: { id: 'city.linden.house-4.stairs', cold: true, sky: true, overlooks: true, city: 0.08, rooms: [room(WEST4, LOW, BACK4, EAST4, 12, FOUR.face)] },
  flat11: { id: 'city.linden.house-4.flat-11', cold: true, sky: true, overlooks: true, city: 0.2, rooms: [room(H4.x[0], floor17(1) - 0.4, H4.z[0], WEST4, floor17(2) - 0.4, H4.z[1])] },
  flat22: { id: 'city.linden.house-4.flat-22', cold: true, sky: true, overlooks: true, city: 0.2, rooms: [room(EAST4, floor17(2) - 0.4, H4.z[0], H4.x[1], floor17(3) - 0.4, H4.z[1]), room(WEST4, floor17(2) - 0.4, H4.z[0], EAST4, floor17(3) - 0.4, BACK4)] },
  street: { id: 'city.linden.street', open: true, sky: true, overlooks: true, city: 1, rooms: [room(STREET.west, KERB - 1, STREET.north - 9, STREET.east + 9, 40, FRONT)] },
  block: { id: 'city.linden.west-street', open: true, sky: true, overlooks: true, city: 1, rooms: [room(BLOCK.west, LOW, STREET.north - 9, STREET.west, 40, FRONT), room(YARD.x[0], LOW, YARD.z[0], YARD.x[1], 40, STREET.north - 9)] },
  avenue: { id: 'city.linden.avenue', open: true, sky: true, overlooks: true, city: 1, rooms: [room(NORTH.west, LOW, NORTH.back, 48, 40, NORTH.seam)] },
  park: { id: 'city.linden.park', open: true, sky: true, overlooks: true, city: 1, rooms: [room(PARK.x[0] - 0.3, LOW, PARK.z[0], NORTH.west, 40, YARD.z[0]), room(PARK.square.x[0], LOW, YARD.z[0], NORTH.west, 40, NORTH.seam)] },
} as const satisfies Record<string, PlaceInfo>;
export type Outside = keyof typeof DATA;
export const PLACES: Readonly<Record<Outside, PlaceInfo>> = DATA;
export const OUTSIDE = Object.keys(DATA) as Outside[];
export type Closed = { [K in Outside]: (typeof DATA)[K] extends { open: true } ? never : K }[Outside];
export const CLOSED = OUTSIDE.filter((name): name is Closed => !PLACES[name].open);

/** What is known of a place. Rooms of the flat are not listed here. */
export const about = (place: string): PlaceInfo | null => (Object.hasOwn(PLACES, place) ? PLACES[place as Outside] : null);
export const isOpen = (place: string | null): boolean => !!place && about(place)?.open === true;

const holds = ({ min, max }: Room, x: number, y: number, z: number): boolean => x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1] && z >= min[2] && z <= max[2];
/** Under the sky barriers and walls divide the streets, and everything is one of them. */
export function streetAt(X: number, Z: number): Outside {
  // The wall of the courtyard stands between it and the park.
  const north = X > PARK.square.x[0] + 0.1 || X < YARD.x[0] - 0.3 ? Z < NORTH.seam : Z < YARD.z[0] - 0.12;
  return north ? (X < NORTH.west ? 'park' : 'avenue') : X < STREET.west ? 'block' : 'street';
}
/** Which place outside the flat this is, in apartment coordinates. Null inside the flat. */
export function districtAt([x, y, z]: Vec3): Outside | null {
  const X = x + hx, Y = y + hy, Z = z + hz;
  if (holds(FLAT, X, Y, Z)) return null;
  return OUTSIDE.find((name) => !PLACES[name].open && PLACES[name].rooms.some((one) => holds(one, X, Y, Z))) ?? streetAt(X, Z);
}
