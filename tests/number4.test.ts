import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { LEVELS, choicesFor, createProfile } from '../src/balance/difficulty';
import { ITEMS } from '../src/balance/items';
import { FIXED_STEP } from '../src/core/GameLoop';
import { Run } from '../src/core/Run';
import { en } from '../src/i18n/en';
import { NO_INPUT } from '../src/player/PlayerController';
import { SAVE_VERSION } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import type { DistrictPlace } from '../src/world/district/Place';
import { BAND, FOUR, HOME, KERB } from '../src/world/district/layout';
import { run as shared } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false }, light = () => createRoomLight(new THREE.Vector3(...O)), OURS = /^(flat11|flat22|luggage-s4)-/;
const made: Run[] = [];
type State = ReturnType<Run['save']>;
const load = (state: State): Run => { const one = Run.from(JSON.parse(JSON.stringify(state)), plainMaterials(), light()); made.push(one); return one; };
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const F1 = KERB + 3, F2 = KERB + 6, stand = (run: Run, x: number, y: number, z: number) => { run.player.stand([x, y + 0.02, z]); run.update(FIXED_STEP, NO_INPUT, 0, 0); };
const places = (run: Run) => (run.district as unknown as { places: Record<'stairs4' | 'flat11' | 'flat22', DistrictPlace> }).places;
const door = (run: Run, id: string) => run.district.thing(id)!;
const openAll = (run: Run) => { for (const { things } of Object.values(places(run)).filter((one) => /stairs4|flat11|flat22/.test(one.constructor.name.toLowerCase()))) for (const t of things) if (/^house-door|-door$/.test(t.id)) { t.state = 1; t.update?.(5, run.player as never); } };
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

describe('number 4', () => {
  it('can be walked from the square through the door of flat 11, up to the steel and into the hall again', () => {
    openAll(shared);
    stand(shared, -18.06, 0.16, -53.2);
    expect(shared.here).toBe('park');
    expect(route(shared, [[-18.06, -54.4], [-18.06, -56.0]])).toBe('');
    expect(shared.here).toBe('stairs4');
    // Up the eastern flight, round the turn, and back over the western one to the first floor.
    expect(route(shared, UP)).toBe('');
    expect(shared.player.position.y).toBeCloseTo(F1, 1);
    expect(route(shared, [[-19.3, -56.75], [-20.9, -56.75]])).toBe('');
    expect(shared.here).toBe('flat11');
    stand(shared, -19.2, F1, -56.7);
    expect(route(shared, UP)).toBe('');
    expect(shared.player.position.y).toBeCloseTo(F2, 1);
    // The offices are shut.
    expect(route(shared, [[-17.6, -56.9], [-17.6, -58.2]])).toContain('not at -17.6 -58.2');
    // Down again, and out.
    stand(shared, -19.2, F1, -56.7);
    expect(route(shared, [[-19.2, -60.05], [-17.6, -60.05], [-17.6, -56.6], [-18.06, -56.0], [-18.06, -53.4]])).toBe('');
    expect([shared.here, shared.player.position.y < 0.3]).toEqual(['park', true]);
  });

  it.each([
    ['living to kitchen to bedroom', F1, [[-20.9, -56.9], [-23.4, -57.9], [-23.925, -59.6], [-23.925, -62.6], [-23.925, -64.3], [-22.2, -65.9]]],
    ['living to darkroom', F1, [[-20.95, -57.2], [-20.95, -59.4], [-20.555, -59.9], [-20.6, -61.0], [-21.6, -61.7]]],
    ['stairs to study to kitchen to bedroom', F2, [[-17.5, -56.75], [-15.9, -56.8], [-15.6, -60.4], [-15.625, -61.9], [-16.675, -63.3], [-16.675, -64.9], [-17.8, -65.3]]],
    ['kitchen to bath', F2, [[-15.8, -62.3], [-16.7, -62.675], [-18.3, -62.7]]],
  ] as [string, number, [number, number][]][])('leads from %s', (_, floor, [start, ...way]) => {
    openAll(shared);
    stand(shared, start![0], floor, start![1]);
    expect(route(shared, way)).toBe('');
  });

  it.each([
    ['flat11', F1, [[-21.3, -58.6], [-22.6, -56.3], [-21.0, -57.6], [-24.2, -61.2], [-24.2, -62.4], [-23.9, -64.4], [-22.9, -65.6], [-21.3, -65.3], [-21.5, -61.6], [-20.9, -61.2], [-22.6, -62.8]]],
    ['flat22', F2, [[-15.5, -58.2], [-15.5, -59.9], [-14.6, -56.2], [-15.5, -62.3], [-16.3, -62.6], [-18.2, -62.6], [-19.0, -61.8], [-18.6, -64.9], [-16.2, -64.4]]],
    ['stairs4', 0, [[-18.4, -56.4]]],
  ] as [string, number, [number, number][]][])('has everything in reach of somebody who stands there: %s', (place, floor, spots) => {
    openAll(shared);
    const all = new Set(places(shared)[place as 'flat11'].things.filter((t) => !/^(luggage-s4|flat..-.*door$|house-door-4)/.test(t.id)).map((t) => t.id));
    for (const [x, z] of spots) {
      stand(shared, x, floor, z);
      expect(Math.hypot(shared.player.position.x - x, shared.player.position.z - z), `${x} ${z}`).toBeLessThan(0.1);
      for (let pitch = -1.35; pitch < 0.5; pitch += 0.13) for (let i = 0; i < 60; i++) { shared.update(FIXED_STEP, NO_INPUT, (i * Math.PI) / 30, pitch); if (shared.focus) all.delete(shared.focus.id); }
    }
    // What hangs further up is beside another landing.
    expect([...all].filter((id) => place !== 'stairs4' || !/offices|12|21|flat/.test(id))).toEqual([]);
  });

  it('keeps nobody from looking through its glass, and nobody falls out', () => {
    for (const [x, y, z, tx, tz] of [[-24.5, F1, -57.3, -27.5, -57.3], [-21.5, F1, -55.9, -21.5, -53], [-21.5, F1, -66, -21.5, -68.5], [-14.6, F2, -57.0, -12, -57.0], [-17.2, F2, -66, -17.2, -68.5], [-18.4, F1, -55.6, -18.4, -53]] as const) {
      stand(shared, x, y, z);
      expect(route(shared, [[tx, tz]]), `${x} ${z}`).toContain('not at');
      expect(shared.player.position.y, `${x} ${z}`).toBeGreaterThan(y - 0.1);
    }
  });

  it('keeps flat 22 shut until a crowbar breaks it open, and that is heard', () => {
    const lock = door(shared, 'flat22-door'), heard: string[] = [];
    stand(shared, -17.4, F2, -56.75);
    shared.bus.on('sound', ({ name }) => { heard.push(name); });
    expect(lock.use(shared.player)).toEqual({ say: en.four.doctorLocked });
    expect(shared.district.opened).toEqual([]);
    shared.belongings.stock('belt', 'crowbar');
    shared.belongings.hold(shared.belongings.store('belt').stacks.find(({ kind }) => kind === 'crowbar')!.x);
    expect(lock.verb).toBe(en.verbs.pry);
    lock.use(shared.player);
    expect(shared.district.opened).toEqual(['flat22']);
    expect(heard).toContain('burst');
    expect(load(shared.save(LOOK)).district.opened).toEqual(['flat22']);
  });

  it('is honest about the doors that stay shut', () => {
    for (const id of ['stairs4-offices', 'door-4-01', 'door-4-02', 'door-4-12', 'door-4-21']) {
      expect((door(shared, id).use(shared.player) as { say?: string }).say?.length, id).toBeGreaterThan(10);
      expect(door(shared, id).state, id).toBeFalsy();
    }
  });

  it('shows rooms only to those who could see them', () => {
    const { district } = shared, { stairs4, flat11, flat22 } = places(shared);
    const seen = (x: number, y: number, z: number) => { stand(shared, x, y, z); district.look([x - HOME[0], y - HOME[1], z - HOME[2]], 0); return [stairs4.visible, flat11.visible, flat22.visible]; };
    const set = (id: string, open: number) => { const one = door(shared, id); one.state = open; one.update?.(5, shared.player as never); };
    expect(seen(-18, 0.16, -50)).toEqual([false, false, false]);
    set('house-door-4', 1);
    expect(seen(-18, 0.16, -50)).toEqual([true, false, false]);
    expect(seen(-18, 0.16, -72)).toEqual([false, false, false]);
    set('flat11-door', 1);
    expect(seen(-18, F1, -56.5)).toEqual([true, true, false]);
    expect(seen(-22, F1, -57)).toEqual([true, true, false]);
    set('flat11-door', 0);
    expect(seen(-22, F1, -57)).toEqual([false, true, false]);
  });

  it('has its glass where the front shows it', () => {
    for (const [place, floor] of [['flat11', 1], ['flat22', 2]] as const) {
      const { root } = places(shared)[place], v = new THREE.Vector3(), up = KERB + floor * FOUR.storey, sides = new Set<string>();
      root.updateMatrixWorld(true);
      root.traverse((o) => { if (o instanceof THREE.Mesh && o.userData.surface === 'glass') { const p = o.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        const side = v.z > -55 ? 's' : v.z < -66.6 ? 'n' : v.x < -25.6 ? 'w' : v.x > -14 ? 'e' : '?';
        // A mirror or a lamp is not a window.
        if (side === '?') continue;
        sides.add(side);
        expect(v.y > up + BAND.high[0] && v.y < up + BAND.high[1], `${place} ${v.toArray()}`).toBe(true);
      } } });
      expect([...sides].sort().join('')).toBe(place === 'flat11' ? 'nsw' : 'ens');
    }
  });
});

const UP = [[-17.6, -56.9], [-17.6, -60.05], [-19.2, -60.05], [-19.2, -56.8]] as const;

describe('what lies in number 4', () => {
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

  it.each([[2, false], [40, true]] as const)('reaches a run from version 25 as it is on day %i', (day, less) => {
    const old = JSON.parse(JSON.stringify(shared.save(LOOK))) as Record<string, unknown> & { belongings: unknown }, fresh = amount(shared);
    const bare = load(shared.save(LOOK));
    empty(bare);
    Object.assign(old, { version: 25, belongings: bare.belongings.save(), minutes: (day - 1) * 1440 + 700 });
    delete old.four;
    const run = load(old as never), got = amount(run), saved = run.save(LOOK);
    expect([saved.version, saved.four]).toEqual([SAVE_VERSION, true]);
    expect(got).toBeGreaterThan(0);
    if (less) expect(got).toBeLessThan(fresh);
    // It only comes once.
    expect(amount(load(saved))).toBe(got);
  });
});

describe('what can be seen of the streets', () => {
  it('is drawn from the rooms when a window to that side is in view, and not otherwise', () => {
    const { district } = shared, eyes = new THREE.PerspectiveCamera(65, 16 / 9), { street, block, avenue, park } = (district as unknown as { places: Record<'street' | 'block' | 'avenue' | 'park', DistrictPlace> }).places;
    eyes.rotation.order = 'YXZ';
    const seen = (x: number, y: number, z: number, yaw: number) => { stand(shared, x, y, z); district.look(shared.at, 0); eyes.position.set(x, y + 1.6, z); eyes.rotation.set(0, yaw, 0); district.glimpse(eyes, shared.here); return [street, block, avenue, park].map(({ visible }) => visible); };
    openAll(shared);
    // Out of the living room to the south, then to the north out of the bedroom, then at the wall of the darkroom.
    expect(seen(-22, F1, -58, Math.PI)).toEqual([true, true, true, true]);
    expect(seen(-22, F1, -64.5, 0)).toEqual([false, false, true, true]);
    for (const t of [...places(shared).flat11.things, ...places(shared).stairs4.things]) if (/-door$/.test(t.id)) { t.state = 0; t.update?.(5, shared.player as never); }
    expect(seen(-21, F1, -61, -Math.PI / 2)).toEqual([false, false, false, false]);
    expect(seen(-17.4, F1, -56.7, 0)).toEqual([false, false, false, false]);
  });
});
