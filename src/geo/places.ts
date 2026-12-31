import { BLOCK, FRONT, GROCERY, HOME, KERB, PHARMACY, STAIRS, STREET, TEO } from '../world/district/layout';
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
  street: { id: 'city.linden.street', open: true, sky: true, overlooks: true, city: 1, rooms: [room(STREET.west, KERB - 1, STREET.north - 9, STREET.east + 9, 40, FRONT)] },
  block: { id: 'city.linden.west-street', open: true, sky: true, overlooks: true, city: 1, rooms: [room(BLOCK.west, LOW, STREET.north - 9, STREET.west, 40, FRONT)] },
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
/** Which place outside the flat this is, in apartment coordinates. Null inside the flat. */
export function districtAt([x, y, z]: Vec3): Outside | null {
  const X = x + hx, Y = y + hy, Z = z + hz;
  if (holds(FLAT, X, Y, Z)) return null;
  // Under the sky the barrier divides the two streets, and there are no others yet.
  return OUTSIDE.find((name) => !PLACES[name].open && PLACES[name].rooms.some((one) => holds(one, X, Y, Z))) ?? (X < STREET.west ? 'block' : 'street');
}
