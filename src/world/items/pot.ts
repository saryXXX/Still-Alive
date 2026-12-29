import * as THREE from 'three';
import { GLASS, recipeOf, type DishId } from '../../balance/cooking';
import type { ItemKind } from '../../balance/items';
import { dishState, type Dish, type DishState } from '../../inventory/Store';
import type { Vec3 } from '../../physics/Physics';
import { vessel, type Builder } from '../apartment/Builder';

/** Metres. */
export const POT = { radius: 0.1, height: 0.11, inside: 0.094, floor: 0.008, rises: 0.088, litres: 2 } as const;

/** The bowl of the pan. Its middle is ahead of the middle of the whole thing, and the handle points back. */
export const PAN = { radius: 0.096, inside: 0.077, floor: 0.005, rises: 0.03, litres: 0.8, ahead: 0.128, grip: [0.04, 0.15] } as const;
/** A food box, inside. */
export const BOX = { wide: 0.168, deep: 0.104, height: 0.066, floor: 0.004, rises: 0.05, litres: 0.9 } as const;
/** How high something stands in one of them. */
export const levelIn = (kind: ItemKind, ml: number): number => { const { floor, rises, litres } = kind === 'pan' ? PAN : kind === 'foodBox' ? BOX : POT; return floor + rises * Math.min(1, ml / 1000 / litres); };
/** Millilitres in it now. What is poured away in the end is still there before that. */
export const volumeOf = ({ id, left, ml, heated, needs }: Dish): number => { const { drains, water, portions } = recipeOf(id); return left * ((ml || 200) + (drains && heated < needs ? (water * GLASS) / portions : 0)); };

/** What a meal looks like: what it is, what is in it, and what has become of it. */
export interface Fare { id: DishId; of: readonly ItemKind[]; state: DishState }
export const fareOf = (dish: Dish): Fare => ({ id: dish.id, of: dish.of, state: dishState(dish) });
export const fareKey = ({ id, of, state }: Fare): string => `${id} ${state} ${of.join('+')}`;

/** The inside of what is cut up. */
export const PIECE: Partial<Record<ItemKind, string>> = {
  carrot: '#cf6c22', potato: '#dcc67f', onion: '#e6dfcc', tomato: '#b5301c', pepper: '#cda52a', peas: '#5f8f3c', beans: '#c08a55', tomatoes: '#b5301c', oats: '#d9c59c',
  rice: '#ece6d2', pasta: '#e2c073', lentils: '#80603a', cheese: '#dcb75a', jerky: '#5f2c1d',
};
const LIQUID: Record<DishId, string> = { water: '#a3bcc0', tin: '#a4481d', soup: '#b0752c', porridge: '#d3c19b', tomatoSoup: '#b23a1a', beanStew: '#a04a26', riceBeans: '#c9b48c', lentilStew: '#80602f', pasta: '#bb3f20', fried: '#7d5a24', leftovers: '#a5713a' };
/** Before they have cooked, all of these are hardly more than water. */
const THIN: Partial<Record<DishId, string>> = { soup: '#b3a987', tomatoSoup: '#b0563a', riceBeans: '#b9b39c', lentilStew: '#a19a7e', pasta: '#b07a62', leftovers: '#aba285' };
const BLACK = new THREE.Color('#17110d');
/** Food goes brown, then black. Water stays water. */
export function cooked(colour: string, { id, state }: Fare): string {
  const share = id === 'water' ? 0 : state === 'burnt' ? 0.6 : state === 'ruined' ? 0.93 : 0;
  return `#${new THREE.Color(colour).lerp(BLACK, share).getHexString()}`;
}
/** What the liquid looks like. Before it has cooked, soup is hardly more than water. */
export function liquid(fare: Fare): string {
  const own = fare.id === 'tin' && fare.of.includes('tomatoes') ? '#a02a16' : fare.state === 'raw' ? THIN[fare.id] ?? LIQUID[fare.id] : LIQUID[fare.id];
  return cooked(own, fare);
}

/** So many pieces are seen for each of them. Small ones lie close together. */
const MANY: Partial<Record<ItemKind, number>> = { rice: 5, lentils: 3, peas: 1.5 };
/** Mixed well: which one of `n` comes next, without any order that can be seen. */
const mixed = (i: number, n: number): number => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return Math.floor((x - Math.floor(x)) * n); };
/** What lies at the surface, one after the other. */
function kindsIn(fare: Fare): ItemKind[] { return fare.of.filter((kind) => PIECE[kind]).flatMap((kind) => Array.from({ length: Math.ceil(MANY[kind] ?? 1) }, () => kind)); }

/** The surface of a meal in something round, with its middle at `y`. As long as nothing wet is in it, there are only the pieces on the bottom. */
export function surface(b: Builder, fare: Fare, radius: number, y = 0, wet = true): void {
  const dry = fare.id === 'fried';
  if (wet) b.tube(fare.id === 'porridge' ? 'matte' : 'gloss', liquid(fare), [0, y - 0.002, 0], 0.004, radius, radius, { touch: false, segments: 40 });
  if (fare.id === 'water') return;
  const kinds = kindsIn(fare);
  if (!kinds.length) return;
  const small = kinds.some((kind) => kind === 'rice' || kind === 'lentils'), count = Math.round((radius / 0.094) ** 2 * (small ? 230 : dry ? 92 : 60)) + 4;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, r = radius * 0.9 * Math.sqrt((i + 0.4) / count), kind = kinds[mixed(i, kinds.length)]!;
    pieceOf(b, fare, kind, [Math.cos(a) * r, y + 0.0005 + (i % 3) * (dry ? 0.0026 : 0.0008), Math.sin(a) * r], a * 1.7);
  }
}
/** The same in a food box. */
export function filling(b: Builder, fare: Fare): void {
  const x = BOX.wide / 2 - 0.006, z = BOX.deep / 2 - 0.006, kinds = kindsIn(fare), small = kinds.some((kind) => kind === 'rice' || kind === 'lentils'), count = small ? 190 : 64;
  b.box(fare.id === 'porridge' ? 'matte' : 'gloss', liquid(fare), [-x, -BOX.rises * 0.3, -z], [x, 0, z], { touch: false, round: 0.004 });
  // Spread evenly, and never in rows.
  for (let i = 0; i < count && kinds.length; i++) pieceOf(b, fare, kinds[mixed(i, kinds.length)]!, [((i * 0.7549 + 0.3) % 1 - 0.5) * 1.86 * x, 0.0005 + (i % 3) * 0.0009, ((i * 0.5698 + 0.3) % 1 - 0.5) * 1.82 * z], i * 1.7);
}
function pieceOf(b: Builder, fare: Fare, kind: ItemKind, at: Vec3, turn: number): void {
  // In the pan it goes golden, some of it darker.
  const own = fare.id === 'fried' && fare.state !== 'raw' ? (kind === 'onion' ? '#a8752f' : ['#c98f35', '#d6a548', '#a96a24'][Math.round(Math.abs(turn) * 10) % 3]!) : PIECE[kind]!, colour = cooked(own, fare);
  // Cooked oats fall apart, and are hardly more than lumps in the porridge.
  if (kind === 'oats') return b.ball('matte', fare.state === 'raw' ? colour : `#${new THREE.Color(colour).lerp(new THREE.Color(liquid(fare)), 0.55).getHexString()}`, at, fare.state === 'raw' ? [0.0062, 0.0014, 0.005] : [0.011, 0.0016, 0.009], [0, turn, 0]);
  if (kind === 'peas') return b.ball('gloss', colour, at, [0.0042, 0.0036, 0.0042]);
  if (kind === 'beans') return b.ball('gloss', colour, at, [0.0066, 0.0034, 0.0042], [0, turn, 0]);
  if (kind === 'rice') return b.ball('gloss', colour, at, fare.state === 'raw' ? [0.0034, 0.0011, 0.0011] : [0.0046, 0.0017, 0.0017], [0, turn, 0]);
  if (kind === 'lentils') return b.ball('gloss', colour, at, [0.0034, 0.0016, 0.0034], [0, turn, 0]);
  if (kind === 'pasta') return b.tube('gloss', colour, at, 0.023, 0.0036, 0.0036, { touch: false, segments: 9, turn: [Math.PI / 2, 0, turn] });
  if (kind === 'jerky') return b.box('matte', colour, [at[0] - 0.006, at[1] - 0.001, at[2] - 0.003], [at[0] + 0.006, at[1] + 0.002, at[2] + 0.003], { touch: false });
  // Cut in the pan or of cheese, it keeps its edges.
  if ((fare.id === 'fried' && kind === 'potato') || kind === 'cheese') return b.box('gloss', colour, [at[0] - 0.0075, at[1] - 0.003, at[2] - 0.0062], [at[0] + 0.0075, at[1] + 0.0048, at[2] + 0.0062], { touch: false, turn: [0.12 * Math.sin(turn * 3), turn, 0.12 * Math.cos(turn * 5)] });
  b.ball('gloss', colour, at, kind === 'onion' ? [0.0095, 0.0018, 0.0045] : [0.0085, 0.0036, 0.0072], [0, turn, 0]);
}
/** What lies on a spoon. */
export function spoonful(b: Builder, fare: Fare, radius: number, [x, y, z]: Vec3): void {
  b.ball('gloss', liquid(fare), [x, y, z], [radius * 1.25, radius * 0.36, radius]);
  const kinds = [...new Set(kindsIn(fare))], n = kinds.some((kind) => kind === 'rice' || kind === 'lentils') ? 11 : 5;
  for (let i = 0; i < n; i++) { const a = i * 2.4, r = radius * 0.6 * Math.sqrt((i + 0.3) / n); pieceOf(b, fare, kinds[i % kinds.length]!, [x + Math.cos(a) * r, y + radius * 0.24 + (i % 2) * 0.001, z + Math.sin(a) * r], a); }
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
/** A plastic box with a clear lid that is held by a blue rim. */
export function boxShape(b: Builder): void {
  const x = BOX.wide / 2, z = BOX.deep / 2, h = BOX.height, wall = 0.0022, side = { touch: false, round: 0.001 } as const, shell = '#d5dcdc';
  b.box('gloss', shell, [-x, 0, -z], [x, BOX.floor - 0.001, z], side);
  for (const s of [-1, 1]) {
    b.box('gloss', shell, [s * x - wall / 2, 0, -z], [s * x + wall / 2, h, z], side);
    b.box('gloss', shell, [-x, 0, s * z - wall / 2], [x, h, s * z + wall / 2], side);
    b.box('gloss', '#3a6f8f', [s * x - 0.006, h - 0.004, -z - 0.006], [s * x + 0.006, h + 0.006, z + 0.006], { touch: false, round: 0.002 });
    b.box('gloss', '#3a6f8f', [-x - 0.006, h - 0.004, s * z - 0.006], [x + 0.006, h + 0.006, s * z + 0.006], { touch: false, round: 0.002 });
    // The two catches.
    b.box('gloss', '#2f5d79', [s * (x + 0.005) - 0.002, h * 0.55, -0.018], [s * (x + 0.005) + 0.002, h + 0.004, 0.018], { touch: false, round: 0.001 });
  }
  b.box('glass', '#e4eef0', [-x, h + 0.001, -z], [x, h + 0.003, z], { touch: false });
}
/** An enamel mug. A portion out of the pot fits into it. */
export const MUG = { radius: 0.043, height: 0.085, full: 0.074 } as const;
export function mugShape(b: Builder): void {
  b.shape('gloss', '#e3e4de', vessel(MUG.radius, MUG.radius - 0.003, MUG.height, false, 0.0016), [0, 0, 0]);
  b.shape('gloss', '#2d3f63', new THREE.TorusGeometry(MUG.radius - 0.0005, 0.0015, 8, 40), [0, MUG.height, 0], [Math.PI / 2, 0, 0]);
  const loop = new THREE.CatmullRomCurve3([[-0.04, 0.07, 0], [-0.066, 0.068, 0], [-0.07, 0.044, 0], [-0.06, 0.024, 0], [-0.039, 0.018, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  b.shape('gloss', '#e3e4de', new THREE.TubeGeometry(loop, 24, 0.0042, 8), [0, 0, 0]);
}
