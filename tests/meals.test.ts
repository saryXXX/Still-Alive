import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { ItemViews } from '../src/world/items/ItemViews';
import { EDIBLE, MealView, TOUCHED, canPlay } from '../src/world/meals/MealView';
import { HandShape } from '../src/world/meals/Hand';
import { readHand } from '../src/world/meals/skeleton';
import type { Shape, Shapes } from '../src/world/meals/shapes';
import { MORSELS, buildMorsel, type Morsel } from '../src/world/meals/bites';
import { run } from './apartmentHelpers';
import { handFile } from './handFile';

// The screen of the phone is drawn on a canvas, which only a browser has.
vi.mock('../src/world/meals/phone', async (original) => ({ ...(await original<object>()), PhoneModel: class { object = new THREE.Group(); show() {} dispose() {} } }));

/** Stand-ins, because the shapes themselves take seconds to sculpt. */
const shapes: Shapes = new Map<string, Shape>([
  'sleeve',
  ...Object.entries(MORSELS).flatMap(([kind, { bites }]) => Array.from({ length: bites.length + 1 }, (_, i) => `${kind} ${i}`)),
].map((name) => [name, { geometry: new THREE.BufferGeometry() }]));
const hand = new HandShape(readHand(handFile()));

it('every food and drink has a movement that ends, and uses the portion exactly once', () => {
  expect(EDIBLE.length).toBeGreaterThan(18);
  const material = new THREE.MeshBasicMaterial();
  const view = new MealView(new THREE.Scene(), run.apartment.items as ItemViews, shapes, { skins: [material, material], food: material }, hand, () => false);
  for (const meal of [...EDIBLE, 'tap'] as const) {
    if (meal !== 'tap') expect(canPlay(meal), meal).toBe(true);
    let done = 0, seconds = 0, tilt = 0;
    expect(view.play(meal, () => done++)).toBe(true);
    // A second press while eating does nothing.
    expect(view.play(meal, () => done++)).toBe(false);
    while (view.busy && seconds < 10) { view.update(1 / 60); seconds += 1 / 60; tilt = Math.max(tilt, Math.abs(view.headTilt)); }
    expect(done, meal).toBe(1);
    expect(seconds, meal).toBeGreaterThan(2);
    expect(seconds, meal).toBeLessThan(5);
    expect(tilt, meal).toBeLessThan(0.15);
  }
});

it('what is in the hand is not on the shelf at the same time', () => {
  // Built in code. Downloaded models such as the milk are not loaded in tests.
  const tomato = [...run.belongings.all()].find((stack) => stack.kind === 'tomato')!;
  const seen = () => { let n = 0; run.apartment.root.traverseVisible((o) => { if (o instanceof THREE.Mesh) n++; }); return n; };
  const all = seen();
  const putBack = run.apartment.items.hold(tomato.uid);
  expect(seen()).toBeLessThan(all);
  putBack();
  expect(seen()).toBe(all);
});

/** Number of separate pieces in a mesh. */
function pieces(geometry: THREE.BufferGeometry): number {
  const parent = Array.from({ length: geometry.getAttribute('position').count }, (_, i) => i);
  const root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!; return i; };
  const { array } = geometry.index!;
  for (let i = 0; i < array.length; i += 3) { parent[root(array[i]!)] = root(array[i + 1]!); parent[root(array[i + 1]!)] = root(array[i + 2]!); }
  return new Set(Array.from(new Set(array), (i) => root(i))).size;
}

it('every bite removes food, and what is left stays in one piece', () => {
  const report: string[] = [];
  for (const [kind, morsel] of Object.entries(MORSELS) as [string, Morsel][]) {
    let before = Infinity;
    for (let bites = 0; bites <= morsel.bites.length; bites++) {
      const geometry = buildMorsel(morsel, bites);
      const parts = pieces(geometry), size = volume(geometry);
      if (parts !== 1) report.push(`${kind} after ${bites}: ${parts} pieces`);
      if (!(size > 0 && size < before)) report.push(`${kind} after ${bites}: ${before} to ${size}`);
      before = size;
    }
  }
  expect(report).toEqual([]);
}, 30_000);

function volume(geometry: THREE.BufferGeometry): number {
  const p = geometry.getAttribute('position'), { array } = geometry.index!;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let sum = 0;
  for (let i = 0; i < array.length; i += 3) sum += a.fromBufferAttribute(p, array[i]!).dot(b.fromBufferAttribute(p, array[i + 1]!).cross(c.fromBufferAttribute(p, array[i + 2]!))) / 6;
  return sum * 1e6;
}

it('the phone waits in the hand until it is put away, for reading and for a call', () => {
  const material = new THREE.MeshBasicMaterial();
  const view = new MealView(new THREE.Scene(), run.apartment.items as ItemViews, shapes, { skins: [material, material], food: material }, hand, () => false);
  for (const [use, holds, ends] of [['look', 0.62, 1.15], ['call', 2, 3.7]] as const) {
    expect(view.takePhone(use)).toBe(true);
    expect(view.play('apple', () => {})).toBe(false);
    for (let t = 0; t < 30; t += 0.1) view.update(0.1);
    expect(view.phoneUse).toBe(use);
    view.putAway();
    for (let t = 0; t < ends - holds + 0.2; t += 0.1) view.update(0.1);
    expect([view.phoneUse, view.busy]).toEqual([null, false]);
  }
});

it('a reaching hand touches once, brings along what was taken, and gives way to anything else', () => {
  const material = new THREE.MeshBasicMaterial();
  const view = new MealView(new THREE.Scene(), run.apartment.items as ItemViews, shapes, { skins: [material, material], food: material }, hand, () => false);
  let touched = 0;
  expect(view.reach('pick', 1.2, () => { touched++; return 'tomato'; })).toBe(true);
  // It is only passing, so eating or the phone may begin. A second thing has to wait until this one is touched.
  expect(view.busy).toBe(false);
  expect(view.reach('hold', 1, () => { touched += 100; return null; })).toBe(false);
  view.update(TOUCHED - 0.02);
  expect(touched).toBe(0);
  view.update(0.04);
  expect(touched).toBe(1);
  expect(view.reach('press', 0.5, () => { touched++; return null; })).toBe(true);
  for (let t = 0; t < 1; t += 1 / 60) view.update(1 / 60);
  expect(touched).toBe(2);
  // Opening the inventory or eating right at the touch must not be cut short by the hand.
  expect(view.reach('hold', 1, () => { view.takePhone('look'); return null; })).toBe(true);
  for (let t = 0; t < 1; t += 1 / 60) view.update(1 / 60);
  expect(view.phoneUse).toBe('look');
});

it('the phone is held where its screen fits the page, with room for the button below', () => {
  const material = new THREE.MeshBasicMaterial();
  for (const [width, height] of [[1920, 1080], [1344, 756], [1366, 600], [420, 800]] as const) {
    const view = new MealView(new THREE.Scene(), run.apartment.items as ItemViews, shapes, { skins: [material, material], food: material }, hand, () => false);
    view.fit(width, height);
    view.takePhone('look');
    for (let t = 0; t < 1; t += 1 / 60) view.update(1 / 60);
    const set: Record<string, string> = {};
    const eyes = new THREE.PerspectiveCamera(70, width / height, 0.04, 900);
    view.dress({ style: { setProperty: (key: string, value: string) => { set[key] = value; }, set transform(value: string) { set.transform = value; } } } as unknown as HTMLElement, eyes);
    const [left, top, w, h] = ['left', 'top', 'width', 'height'].map((key) => parseFloat(set[key]!)) as [number, number, number, number];
    expect(set.transform).toBe('none');
    expect(Math.abs(left + w / 2 - width / 2)).toBeLessThanOrEqual(1);
    expect(top).toBeGreaterThan(5);
    expect(height - top - h).toBeGreaterThan(50);
    expect(w).toBeGreaterThan(240);
  }
});
