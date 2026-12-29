import * as THREE from 'three';
import type { DishId } from '../../balance/cooking';
import type { ItemKind } from '../../balance/items';
import { dishState, type Dish, type DishState } from '../../inventory/Store';
import type { Vec3 } from '../../physics/Physics';
import { vessel, type Builder } from '../apartment/Builder';

/** Metres. */
export const POT = { radius: 0.1, height: 0.11, inside: 0.094, floor: 0.008, rises: 0.088, litres: 2 } as const;

/** What a meal looks like: what it is, what is in it, and what has become of it. */
export interface Fare { id: DishId; of: readonly ItemKind[]; state: DishState }
export const fareOf = (dish: Dish): Fare => ({ id: dish.id, of: dish.of, state: dishState(dish) });
export const fareKey = ({ id, of, state }: Fare): string => `${id} ${state} ${of.join('+')}`;
/** How high it stands in the pot. */
export const levelOf = (ml: number): number => POT.floor + POT.rises * Math.min(1, ml / 1000 / POT.litres);

/** The inside of what is cut up. */
export const PIECE: Partial<Record<ItemKind, string>> = {
  carrot: '#cf6c22', potato: '#dcc67f', onion: '#e6dfcc', tomato: '#b5301c', pepper: '#cda52a', peas: '#5f8f3c', beans: '#c08a55', tomatoes: '#b5301c', oats: '#d9c59c',
};
const LIQUID: Record<DishId, string> = { water: '#a3bcc0', tin: '#a4481d', soup: '#b0752c', porridge: '#d3c19b' };
const BLACK = new THREE.Color('#17110d');
/** Food goes brown, then black. Water stays water. */
export function cooked(colour: string, { id, state }: Fare): string {
  const share = id === 'water' ? 0 : state === 'burnt' ? 0.6 : state === 'ruined' ? 0.93 : 0;
  return `#${new THREE.Color(colour).lerp(BLACK, share).getHexString()}`;
}
/** What the liquid looks like. Before it has cooked, soup is hardly more than water. */
export function liquid(fare: Fare): string {
  const own = fare.id === 'tin' && fare.of.includes('tomatoes') ? '#a02a16' : fare.id === 'soup' && fare.state === 'raw' ? '#b3a987' : LIQUID[fare.id];
  return cooked(own, fare);
}

/** The surface of a meal in something round, with its middle at `y`. */
export function surface(b: Builder, fare: Fare, radius: number, y = 0): void {
  b.tube(fare.id === 'porridge' ? 'matte' : 'gloss', liquid(fare), [0, y - 0.002, 0], 0.004, radius, radius, { touch: false, segments: 40 });
  if (fare.id === 'water') return;
  const kinds = fare.of.filter((kind) => PIECE[kind]), count = Math.round((radius / 0.094) ** 2 * (fare.id === 'porridge' ? 60 : 52)) + 4;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, r = radius * 0.9 * Math.sqrt((i + 0.4) / count), kind = kinds[i % kinds.length]!;
    pieceOf(b, fare, kind, [Math.cos(a) * r, y + 0.0005 + (i % 3) * 0.0008, Math.sin(a) * r], a * 1.7);
  }
}
function pieceOf(b: Builder, fare: Fare, kind: ItemKind, at: Vec3, turn: number): void {
  const colour = cooked(PIECE[kind]!, fare);
  // Cooked oats fall apart, and are hardly more than lumps in the porridge.
  if (kind === 'oats') return b.ball('matte', fare.state === 'raw' ? colour : `#${new THREE.Color(colour).lerp(new THREE.Color(liquid(fare)), 0.55).getHexString()}`, at, fare.state === 'raw' ? [0.0062, 0.0014, 0.005] : [0.011, 0.0016, 0.009], [0, turn, 0]);
  if (kind === 'peas') return b.ball('gloss', colour, at, [0.0042, 0.0036, 0.0042]);
  if (kind === 'beans') return b.ball('gloss', colour, at, [0.0066, 0.0034, 0.0042], [0, turn, 0]);
  b.ball('gloss', colour, at, kind === 'onion' ? [0.0095, 0.0018, 0.0045] : [0.0085, 0.0036, 0.0072], [0, turn, 0]);
}
/** What lies on a spoon. */
export function spoonful(b: Builder, fare: Fare, radius: number, [x, y, z]: Vec3): void {
  b.ball('gloss', liquid(fare), [x, y, z], [radius * 1.25, radius * 0.36, radius]);
  const kinds = fare.of.filter((kind) => PIECE[kind]);
  for (let i = 0; i < 5; i++) { const a = i * 2.4, r = radius * 0.6 * Math.sqrt((i + 0.3) / 5); pieceOf(b, fare, kinds[i % kinds.length]!, [x + Math.cos(a) * r, y + radius * 0.24 + (i % 2) * 0.001, z + Math.sin(a) * r], a); }
}

/** A steel pot with a handle on each side, and no lid. */
export function potShape(b: Builder): void {
  b.shape('metal', '#8f9294', vessel(POT.radius, POT.radius - 0.003, POT.height, false, 0.003), [0, 0, 0]);
  b.shape('metal', '#a9acad', new THREE.TorusGeometry(POT.radius - 0.001, 0.0022, 8, 48), [0, POT.height, 0], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) {
    const loop = new THREE.CatmullRomCurve3([[0.097, 0.086, -0.032], [0.122, 0.09, -0.03], [0.129, 0.091, 0], [0.122, 0.09, 0.03], [0.097, 0.086, 0.032]].map(([x, y, z]) => new THREE.Vector3(s * x!, y, z)));
    b.shape('matte', '#23252a', new THREE.TubeGeometry(loop, 26, 0.0052, 10), [0, 0, 0]);
    for (const z of [-0.032, 0.032]) b.ball('metal', '#a9acad', [s * 0.0985, 0.086, z], [0.004, 0.009, 0.008]);
  }
}
/** An enamel mug. A portion out of the pot fits into it. */
export const MUG = { radius: 0.043, height: 0.085, full: 0.074 } as const;
export function mugShape(b: Builder): void {
  b.shape('gloss', '#e3e4de', vessel(MUG.radius, MUG.radius - 0.003, MUG.height, false, 0.0016), [0, 0, 0]);
  b.shape('gloss', '#2d3f63', new THREE.TorusGeometry(MUG.radius - 0.0005, 0.0015, 8, 40), [0, MUG.height, 0], [Math.PI / 2, 0, 0]);
  const loop = new THREE.CatmullRomCurve3([[-0.04, 0.07, 0], [-0.066, 0.068, 0], [-0.07, 0.044, 0], [-0.06, 0.024, 0], [-0.039, 0.018, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  b.shape('gloss', '#e3e4de', new THREE.TubeGeometry(loop, 24, 0.0042, 8), [0, 0, 0]);
}
