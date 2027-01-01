import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { ITEMS } from '../src/balance/items';
import { ROOMS_NEAR } from '../src/balance/world';
import { FIXED_STEP } from '../src/core/GameLoop';
import { Run } from '../src/core/Run';
import { en } from '../src/i18n/en';
import { NO_INPUT } from '../src/player/PlayerController';
import { SAVE_VERSION } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import type { DistrictPlace } from '../src/world/district/Place';
import { HOME, KERB, SEVENTEEN, WINDOW_HIGH, windowOf } from '../src/world/district/layout';
import { sideways, through, type Gap, type View } from '../src/world/district/glimpse';
import { LateRooms } from '../src/world/rooms';
import type { Warmer } from '../src/world/warm';
import { run as shared } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false }, light = () => createRoomLight(new THREE.Vector3(...O)), OURS = /^(flat1a|flat2b|luggage-17)-/;
const made: Run[] = [];
type State = ReturnType<Run['save']>;
const load = (state: State): Run => { const one = Run.from(JSON.parse(JSON.stringify(state)), plainMaterials(), light()); made.push(one); return one; };
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const F1 = KERB + 3, F2 = KERB + 6, stand = (run: Run, x: number, y: number, z: number) => { run.player.stand([x, y + 0.02, z]); run.update(FIXED_STEP, NO_INPUT, 0, 0); };
const places = (run: Run) => (run.district as unknown as { places: Record<'stairs17' | 'flat1a' | 'flat2b', DistrictPlace> }).places;
const door = (run: Run, id: string) => run.district.thing(id)!;
const openAll = (run: Run) => { for (const { things } of Object.values(places(run)).filter((one) => /17|1a|2b/.test(one.constructor.name.toLowerCase()))) for (const t of things) if (/^house-door|-door$/.test(t.id)) { t.state = 1; t.update?.(5, run.player as never); } };
/** Walks through points of the world and says where it got stuck. */
function route(run: Run, points: readonly (readonly [number, number])[]): string {
  for (const [x, z] of points) {
    let there = false;
    for (let i = 0; i < 60 * 9 && !there; i++) { const { x: px, z: pz } = run.player.position; there = Math.hypot(x - px, z - pz) < 0.14; if (!there) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1 }, Math.atan2(-(x - px), -(z - pz)), 0); }
    if (!there) { const { x: px, y, z: pz } = run.player.position; return `not at ${x} ${z}, but at ${px.toFixed(2)} ${y.toFixed(2)} ${pz.toFixed(2)}`; }
  }
  return '';
}
const empty = (run: Run) => { while (amount(run)) for (const [place, stacks] of [...run.belongings.byPlace()]) if (OURS.test(place)) for (const { uid } of [...stacks]) run.belongings.lose(uid); };
const amount = (run: Run, where = OURS) => [...run.belongings.byPlace()].filter(([id]) => where.test(id)).flatMap(([, stacks]) => stacks).reduce((n, { count }) => n + count, 0);

describe('number 17', () => {
  it('can be walked from the street through every room of 1A, up to the boards and back', () => {
    openAll(shared);
    stand(shared, -24.95, 0, -2.2);
    expect(route(shared, [[-24.95, -0.6], [-24.95, 0.9]])).toBe('');
    expect(shared.here).toBe('stairs17');
    // Up the eastern flight, round the turn, and back over the western one to the first floor.
    expect(route(shared, [[-24.0, 1.9], [-24.0, 5.05], [-25.4, 5.05], [-25.4, 1.8]])).toBe('');
    expect(shared.player.position.y).toBeCloseTo(F1, 1);
    expect(route(shared, [[-25.6, 1.75], [-27.2, 1.75]])).toBe('');
    expect(shared.here).toBe('flat1a');
    expect(route(shared, [[-28.0, 3.1]])).toBe('');
    stand(shared, -25.6, F1, 1.75);
    expect(route(shared, [[-24.0, 1.9], [-24.0, 5.05], [-25.4, 5.05], [-25.4, 1.8]])).toBe('');
    expect(shared.player.position.y).toBeCloseTo(F2, 1);
    // Nobody gets past the boards.
    expect(route(shared, [[-24.0, 1.5], [-24.0, 4.5]])).toContain('not at -24 4.5');
    expect(shared.player.position.y).toBeLessThan(F2 + 0.4);
  });

  it.each([
    [F1, [[-28.0, 3.3], [-29.05, 3.1], [-30.6, 3.6]]], [F1, [[-27.15, 3.2], [-27.2, 4.45], [-28.0, 4.6]]], [F1, [[-30.6, 4.4], [-31.2, 4.9], [-33.0, 4.6]]],
    [F2, [[-21.0, 4.7], [-20.2, 3.1], [-18.4, 3.1]]], [F2, [[-20.6, 4.95], [-19.0, 4.95]]], [F2, [[-18.2, 3.1], [-16.2, 3.1]]],
  ] as [number, [number, number][]][])('leads from room to room, %#', (floor, [start, ...way]) => {
    openAll(shared);
    stand(shared, start![0], floor, start![1]);
    expect(route(shared, way)).toBe('');
  });

  it('keeps 2B shut until a crowbar breaks it open, and that is heard', () => {
    const lock = door(shared, 'flat2b-door'), heard: string[] = [];
    stand(shared, -23.95, F2, 1.75);
    shared.bus.on('sound', ({ name }) => { heard.push(name); });
    expect(lock.verb).toBe(en.verbs.try);
    expect(lock.use(shared.player)).toEqual({ say: en.seventeen.oldLocked });
    expect(shared.district.opened).toEqual([]);
    shared.belongings.stock('belt', 'crowbar');
    shared.belongings.hold(shared.belongings.store('belt').stacks.find(({ kind }) => kind === 'crowbar')!.x);
    expect(lock.verb).toBe(en.verbs.pry);
    lock.use(shared.player);
    expect(shared.district.opened).toEqual(['flat2b']);
    expect(heard).toContain('burst');
    expect(load(shared.save(LOOK)).district.opened).toEqual(['flat2b']);
  });

  it('is honest about the doors that stay shut', () => {
    for (const id of ['stairs17-cellar', 'stairs17-boards', 'door-17-0a', 'door-17-0b', 'door-17-1b', 'door-17-2a']) {
      const say = (door(shared, id).use(shared.player) as { say?: string }).say;
      expect(say?.length, id).toBeGreaterThan(10);
      expect(door(shared, id).state, id).toBeFalsy();
    }
  });

  it('shows rooms only to those who could see them', () => {
    const { district } = shared, { stairs17, flat1a, flat2b } = places(shared);
    const seen = (x: number, y: number, z: number) => { stand(shared, x, y, z); district.look([x - HOME[0], y - HOME[1], z - HOME[2]], 0); return [stairs17.visible, flat1a.visible, flat2b.visible]; };
    const set = (id: string, open: number) => { const one = door(shared, id); one.state = open; one.update?.(5, shared.player as never); };
    expect(seen(-24.95, 0, -4)).toEqual([false, false, false]);
    set('house-door-17', 1);
    expect(seen(-24.95, 0, -4)).toEqual([true, false, false]);
    expect(seen(20, 0, -4)).toEqual([false, false, false]);
    expect(seen(-24, F1, 1.7)).toEqual([true, false, false]);
    set('flat1a-door', 1);
    expect(seen(-24, F1, 1.7)).toEqual([true, true, false]);
    expect(seen(-27.5, F1, 1.7)).toEqual([true, true, false]);
    set('flat1a-door', 0);
    expect(seen(-27.5, F1, 1.7)).toEqual([false, true, false]);
  });

  it('has its windows where the front shows them', () => {
    for (const [place, columns, floor] of [['flat1a', [0, 1, 2], 1], ['flat2b', [4, 5, 6], 2]] as const) {
      const { root } = places(shared)[place], v = new THREE.Vector3(), glass: THREE.Vector3[] = [];
      root.updateMatrixWorld(true);
      root.traverse((o) => { if (o instanceof THREE.Mesh && o.userData.surface === 'glass') { const p = o.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.z < -0.1) glass.push(v.clone()); } } });
      const inside = columns.map((c) => { const [from, to] = windowOf(c); return glass.filter(({ x }) => x > from && x < to); });
      expect(inside.reduce((n, one) => n + one.length, 0)).toBe(glass.length);
      inside.forEach((one, i) => {
        const [from, to] = windowOf(columns[i]!), box = new THREE.Box3().setFromPoints(one), up = KERB + floor * SEVENTEEN.storey;
        [[box.min.x, from + 0.05], [box.max.x, to - 0.05], [box.min.y, up + WINDOW_HIGH[0] + 0.05], [box.max.y, up + WINDOW_HIGH[1] - 0.05]].forEach(([a, b]) => expect(a).toBeCloseTo(b!, 2));
      });
    }
  });
});

describe('what lies in number 17', () => {
  it.each(LEVELS)('has a place for everything on %s, and less to eat than the market held', (level) => {
    const kcal = (run: Run, where: RegExp) => [...run.belongings.byPlace()].filter(([id]) => where.test(id)).flatMap(([, stacks]) => stacks).reduce((n, { kind, count }) => n + (ITEMS[kind].food?.kcal ?? 0) * count, 0);
    const run = new Run(createProfile(choicesFor(level)), plainMaterials(), light(), 5); made.push(run);
    const known = new Set(run.district.sites.flatMap((s) => s.things).map((t) => t.storage).filter(Boolean));
    for (const [id] of run.belongings.byPlace()) if (OURS.test(id)) expect(known.has(id), id).toBe(true);
    expect(amount(run)).toBeGreaterThan(8);
    expect(kcal(run, OURS)).toBeLessThan(kcal(run, /^grocery-/));
  });

  it('stays taken after leaving, saving and loading, also twice', () => {
    empty(shared);
    expect(amount(shared)).toBe(0);
    const once = load(shared.save(LOOK)), twice = load(once.save(LOOK));
    expect([amount(once), amount(twice)]).toEqual([0, 0]);
  });

  it.each([[2, false], [40, true]] as const)('reaches a run from version 20 as it is on day %i', (day, less) => {
    const old = JSON.parse(JSON.stringify(shared.save(LOOK))) as Record<string, unknown> & { belongings: unknown }, fresh = amount(shared);
    const bare = load(shared.save(LOOK));
    empty(bare);
    Object.assign(old, { version: 20, belongings: bare.belongings.save(), minutes: (day - 1) * 1440 + 700 });
    delete old.seventeen;
    const run = load(old as never), got = amount(run), saved = run.save(LOOK);
    expect([saved.version, saved.seventeen]).toEqual([SAVE_VERSION, true]);
    expect(got).toBeGreaterThan(0);
    if (less) expect(got).toBeLessThan(fresh);
    // It only comes once.
    expect(amount(load(saved))).toBe(got);
  });
});

describe('rooms that load', () => {
  it('come at forty metres and leave at fifty, without losing anything', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), lent = new THREE.Mesh(new THREE.BoxGeometry(), mesh.material), root = new THREE.Group().add(mesh, lent), log: string[] = [];
    lent.userData.shared = true;
    mesh.geometry.addEventListener('dispose', () => { log.push('freed'); }); lent.geometry.addEventListener('dispose', () => { log.push('lent'); });
    const rooms = new LateRooms([root], [0, 0, 0]), warmer = { add: () => { log.push('sent'); }, forget: () => { log.push('forgotten'); } } as unknown as Warmer;
    for (const x of [80, ROOMS_NEAR.load - 1, 10, ROOMS_NEAR.leave - 1, ROOMS_NEAR.leave + 1, 90, ROOMS_NEAR.load + 5, 20]) rooms.approach({ x, y: 0, z: 0 }, warmer);
    expect(log).toEqual(['sent', 'forgotten', 'freed', 'sent']);
    expect([rooms.loaded, root.children.length, mesh.geometry.attributes.position!.count]).toEqual([true, 2, 24]);
  });
});

describe('what can be seen of the street', () => {
  const view = (x: number, z: number, middle: number, half = 0.6): View => ({ x, z, middle, half });
  it('is worked out from above, through one opening after another', () => {
    const window: Gap = [-1, 0, 1, 0], door: Gap = [3, 2, 3, 3];
    expect(through(view(0, 3, Math.PI), window)?.half).toBeCloseTo(Math.atan(1 / 3));
    expect(through(view(0, 3, 0), window)).toBeNull();
    expect(through(view(0, 0.2, 0), window)).toBeTruthy();
    // Through the door only what lies behind it is left.
    const left = through(view(5, 2.5, -Math.PI / 2), door)!;
    expect(left.half).toBeLessThan(0.3);
    expect([through(left, [0, 2.4, 0, 2.6]), through(left, window)].map(Boolean)).toEqual([true, false]);
    expect(sideways(70, 1.8, 0)).toBeCloseTo(Math.atan(Math.tan((35 * Math.PI) / 180) * 1.8) + 0.08);
    expect(sideways(70, 1.8, -1.2)).toBe(Math.PI);
  });

  it('is drawn from the rooms when a window is in view, and not otherwise', () => {
    const { district } = shared, eyes = new THREE.PerspectiveCamera(65, 16 / 9), { street } = (district as unknown as { places: { street: DistrictPlace } }).places;
    eyes.rotation.order = 'YXZ';
    const seen = (x: number, y: number, z: number, yaw: number) => { stand(shared, x, y, z); district.look(shared.at, 0); eyes.position.set(x, y + 1.6, z); eyes.rotation.set(0, yaw, 0); return [district.glimpse(eyes, shared.here), street.visible]; };
    expect(seen(-31, F1, 3, 0)).toEqual([true, true]);
    expect(seen(-31, F1, 3, Math.PI)).toEqual([false, false]);
    expect(seen(-24.9, KERB, 2, 0)).toEqual([true, true]);
    expect(seen(-24, F1, 1.75, Math.PI / 2)).toEqual([false, false]);
    expect(seen(-24, 0, -4, Math.PI)).toEqual([true, true]);
  });
});
