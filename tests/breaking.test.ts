import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { choicesFor, createProfile } from '../src/balance/difficulty';
import { BITE, STRENGTH, SWINGS, WEAPONS, blowsFor, damageOf } from '../src/balance/weapons';
import { ITEMS, type ItemKind } from '../src/balance/items';
import { Run } from '../src/core/Run';
import { readState } from '../src/save/RunState';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { CarDoor, Locked, type Alert } from '../src/world/apartment/interactables';
import { CARS, type CarName } from '../src/world/district/cars';
import { districtAt } from '../src/world/district/layout';
import { run } from './apartmentHelpers';
import { canCarry } from '../src/world/meals/MealView';
import { strikeAt } from '../src/world/meals/strike';

const LOOK = { yaw: 0, pitch: 0, crouch: false }, NAMES = Object.keys(CARS) as CarName[], ROOMS = ['grocery-store-door', 'pharmacy-store-door', 'caretaker-door'];
const start = (seed = 5) => new Run(createProfile(choicesFor('survivor')), plainMaterials(), createRoomLight(new THREE.Vector3()), seed);

describe('breaking things open', () => {
  const door = (id: string) => run.thing(id) as CarDoor;

  it('every parked car has a boot, two front doors and seats with room for things', () => {
    for (const name of NAMES) {
      for (const id of [`boot-${name}`, `car-${name}-left`, `car-${name}-right`]) expect(run.thing(id), id).toBeDefined();
      expect(run.belongings.store(`car-${name}`).width).toBe(6);
      expect(run.belongings.store(`boot-${name}`).height).toBeGreaterThan(3);
    }
  });

  it('locks most cars, the same ones for the same seed, and never those that could always be searched', () => {
    let locked = 0;
    for (let seed = 1; seed < 40; seed++) {
      run.district.lockCars(seed);
      const state = NAMES.map((name) => { const one = door(`car-${name}-left`); return one.verb; });
      run.district.lockCars(seed);
      expect(NAMES.map((name) => door(`car-${name}-left`).verb)).toEqual(state);
      expect([run.thing('car-hatch-left')!.strikes, run.thing('boot-estate')]).toBeTruthy();
      for (const name of ['hatch', 'van', 'saloon']) { const one = door(`car-${name}-left`) as unknown as { lock: { held: boolean } }; expect(one.lock.held).toBe(false); }
      locked += NAMES.filter((name) => (door(`car-${name}-left`) as unknown as { lock: { held: boolean } }).lock.held).length;
    }
    expect(locked / 39).toBeGreaterThan(2);
    run.district.lockCars(5);
  });

  it('a locked door gives way to the crowbar, or opens through its broken window', () => {
    const { belongings } = run, heard: Alert[] = [], stop = run.bus.on('broken', ({ how }) => heard.push(how));
    const lock = (name: string, armed = false) => { const one = (door(`car-${name}-left`) as unknown as { lock: { held: boolean; armed: boolean; alarm: number } }).lock; Object.assign(one, { held: true, armed, alarm: 0 }); };
    lock('coupe'); lock('sport', true);
    const coupe = door('car-coupe-left'), sport = door('car-sport-left');
    coupe.use();
    expect([coupe.state, coupe.storage]).toEqual([0, null]);
    belongings.stock('belt', 'pan'); belongings.stock('belt', 'crowbar'); belongings.stock('belt', 'knife');
    belongings.hold(2);
    for (let i = 0; i < 4; i++) run.hit(coupe);
    expect(coupe.broken, 'a knife').toBe(false);
    belongings.hold(1);
    coupe.use();
    expect([coupe.state, coupe.storage, heard]).toEqual([1, 'car-coupe', ['force']]);
    // The other door can be opened from inside.
    expect(run.thing('car-coupe-right')!.use(run.player)).toBeNull();
    belongings.hold(0);
    run.hit(sport);
    expect([sport.broken, sport.state]).toEqual([false, 0]);
    run.hit(sport);
    expect([sport.broken, sport.state, heard.slice(1)]).toEqual([true, 2, ['glass', 'alarm']]);
    sport.use();
    expect([sport.state, sport.storage]).toEqual([3, 'car-sport']);
    const horns: string[] = [], quiet = run.bus.on('sound', ({ name }) => { if (name === 'horn') horns.push(name); });
    for (let i = 0; i < 60 * 20; i++) run.district.update(1 / 60, run.player);
    expect(horns.length).toBeGreaterThan(12);
    for (let i = 0; i < 300; i++) run.district.update(1 / 60, run.player);
    expect(horns.length).toBeLessThan(24);
    stop(); quiet();
  });

  it('steel doors open by force, by many blows, and stay unlocked in a save', () => {
    const [grocery, pharmacy, keeper] = ROOMS.map((id) => run.thing(id) as Locked) as [Locked, Locked, Locked], { belongings } = run;
    belongings.stock('belt', 'pan'); belongings.stock('belt', 'crowbar');
    expect(belongings.hold(0)?.kind).toBe('pan');
    run.thing('car-sport-left')!.state = 3; run.thing('car-coupe-left')!.state = 1;
    // With a tool that cannot force it.
    expect(run.thing('grocery-store-door')!.strikes).toBe('wood');
    for (const one of [grocery, pharmacy, keeper]) { one.use(run.player); expect([one.open, one.state]).toEqual([false, 0]); }
    let blows = 0;
    while (!keeper.open && blows < 60) { run.hit(keeper); blows++; }
    expect(blows).toBeGreaterThan(10); expect(blows).toBeLessThan(40);
    belongings.hold(1);
    grocery.use(run.player);
    expect([grocery.state, grocery.strikes]).toEqual([1, null]);
    grocery.use(run.player);
    expect(grocery.state).toBe(2);
    const saved = readState(JSON.parse(JSON.stringify(run.save(LOOK)))), again = new Run(createProfile(saved.choices), plainMaterials(), createRoomLight(new THREE.Vector3()), saved.seed, saved);
    expect(ROOMS.map((id) => again.thing(id)!.state)).toEqual([2, 0, 1]);
    expect([again.thing('car-sport-left')!.state, again.thing('car-coupe-left')!.state, again.thing('car-coupe-left')!.storage]).toEqual([3, 1, 'car-coupe']);
    again.dispose();
  });

  it('can be reached from in front of the lock, and the rooms belong to their place', () => {
    for (const id of ROOMS) {
      const one = run.thing(id) as Locked, grip = one.grip({ x: 0, y: 0, z: 0 });
      expect(grip, id).toBeNull();
    }
    const [x, z] = [-7.6, 8.7], grip = (run.thing('grocery-store-door') as Locked).grip({ x, y: 0.2, z })!;
    // It faces the door, away from the player.
    expect(Math.cos(grip.turn)).toBeCloseTo(1);
    const flat = (at: [number, number, number]) => districtAt([at[0] + 5.2, at[1] - 29.4, at[2]]);
    expect([flat([-8, 1, 11]), flat([20, 1, -36.5]), flat([4.2, 1, 1.5])]).toEqual(['grocery', 'pharmacy', 'stairs']);
  });

  it('there is something in all of them, and an older run gets it as well', () => {
    const fresh = start(9), places = [...NAMES.map((name) => `boot-${name}`), 'grocery-store-1', 'pharmacy-store-1', 'lobby-store-1'];
    const full = (one: Run) => places.filter((id) => one.belongings.store(id).stacks.length);
    expect(full(fresh).length).toBeGreaterThan(7);
    const old = JSON.parse(JSON.stringify(fresh.save(LOOK)));
    old.version = 10; delete old.cars;
    for (const id of places) if (id !== 'boot-estate') delete old.belongings.stores[id];
    for (const id of Object.keys(old.things)) if (/^car-|store-door|caretaker|^boot-(?!estate)/.test(id)) delete old.things[id];
    const saved = readState(old), again = new Run(createProfile(saved.choices), plainMaterials(), createRoomLight(new THREE.Vector3()), saved.seed, saved);
    expect(full(again).length).toBeGreaterThan(6);
    fresh.dispose(); again.dispose();
  });

  it('people who are near remember a broken window', () => {
    const { people, player } = run;
    player.stand([0, 0.2, -10]);
    for (let i = 0; i < 40; i++) run.people.update(0.1);
    const one = people.all[0]!;
    expect(one).toBeDefined();
    const before = one.trust;
    run.bus.emit('broken', { at: [one.life.at[0] + 6, 1, one.life.at[2]], how: 'glass' });
    expect(one.trust).toBeLessThan(before);
    const after = one.trust;
    run.bus.emit('broken', { at: [one.life.at[0] + 90, 1, one.life.at[2]], how: 'force' });
    expect(one.trust).toBe(after);
  });
});

describe('weapons', () => {
  it('each belongs to a class and does what its class can', () => {
    for (const [kind, weapon] of Object.entries(WEAPONS)) {
      expect((ITEMS as Record<string, { tool?: boolean }>)[kind]!.tool, kind).toBe(true);
      expect(weapon.tires).toBeGreaterThan(0);
      for (const target of ['glass', 'wood', 'steel'] as const) expect(damageOf(kind as ItemKind, target)).toBeCloseTo(weapon.damage * BITE[weapon.class][target]);
    }
    expect(damageOf('beans', 'glass')).toBe(0);
    expect(damageOf('crowbar', 'glass')).toBeGreaterThan(STRENGTH.window);
  });

  it('a blow starts and ends where the tool is carried, and never jumps', () => {
    for (const kind of ['blade', 'blunt', 'heavy'] as const) for (const way of [0, 1] as const) for (const solid of [false, true]) {
      const { seconds } = SWINGS[kind], at = (time: number) => strikeAt(kind, time, way, solid);
      expect(at(0)).toEqual([0, 0, 0, 0, 0, 0]);
      at(seconds).forEach((v) => expect(v).toBeCloseTo(0));
      let last = at(0);
      for (let t = 0; t <= seconds; t += 1 / 240) { const now = at(t); now.forEach((v, i) => expect(Math.abs(v - last[i]!), `${kind} ${way} ${t}`).toBeLessThan(i < 3 ? 0.04 : 0.17)); last = now; }
    }
  });
});

describe('more to find', () => {
  it('better things of a kind do more', () => {
    const packs = (['gymBag', 'backpack', 'cityPack', 'hikingPack', 'armyPack'] as const).map((kind) => ITEMS[kind]), room = packs.map(({ holds }) => holds![0] * holds![1]);
    for (let i = 1; i < packs.length; i++) { expect(room[i]!).toBeGreaterThan(room[i - 1]!); expect(packs[i]!.eases!).toBeGreaterThan(packs[i - 1]!.eases!); }
    expect(new Set(packs.map(({ quality }) => quality)).size).toBeGreaterThan(3);
    for (const row of [['hoodie', 'leatherJacket', 'winterJacket', 'parka'], ['jeans', 'workTrousers', 'linedTrousers', 'snowTrousers'], ['trainers', 'boots', 'hikingBoots']] as const)
      row.slice(1).forEach((kind, i) => expect(ITEMS[kind].warm!, kind).toBeGreaterThan(ITEMS[row[i]!].warm!));
  });

  it('everything that is a weapon has numbers and can be held', () => {
    for (const kind of Object.keys(ITEMS) as ItemKind[]) if ((ITEMS[kind] as { weapon?: boolean }).weapon) { expect(WEAPONS[kind], kind).toBeDefined(); expect(canCarry(kind), kind).toBe(true); }
    expect([blowsFor('axe', 'door'), blowsFor('huntingKnife', 'door'), blowsFor('hammer', 'window'), blowsFor('pan', 'window')]).toEqual([3, 23, 1, 2]);
  });

  it('is really in the world, and a run from version 11 gets it once', () => {
    const fresh = start(21), kinds = (one: Run) => [...one.belongings.all()].map(({ kind }) => kind), news = ['axe', 'hammer', 'bat', 'gymBag', 'cityPack', 'parka', 'armyPack'] as const;
    for (const kind of news) expect(kinds(fresh), kind).toContain(kind);
    const now = JSON.parse(JSON.stringify(fresh.save(LOOK)));
    const same = new Run(createProfile(readState(now).choices), plainMaterials(), createRoomLight(new THREE.Vector3()), 21, readState(now));
    expect(kinds(same).filter((kind) => kind === 'axe')).toHaveLength(1);
    const old = JSON.parse(JSON.stringify(now)); old.version = 11; delete old.arms;
    for (const store of Object.values(old.belongings.stores) as { kind: string }[][]) for (let i = store.length; i--;) if ((news as readonly string[]).includes(store[i]!.kind)) store.splice(i, 1);
    const saved = readState(old), again = new Run(createProfile(saved.choices), plainMaterials(), createRoomLight(new THREE.Vector3()), saved.seed, saved);
    expect(kinds(again).filter((kind) => kind === 'axe')).toHaveLength(1);
    fresh.dispose(); same.dispose(); again.dispose();
  });
});
