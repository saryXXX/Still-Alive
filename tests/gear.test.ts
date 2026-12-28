import { describe, expect, it } from 'vitest';
import { CARRY, ITEMS, ITEM_KINDS, WEAR_SLOTS } from '../src/balance/items';
import { choicesFor, createProfile, LEVELS } from '../src/balance/difficulty';
import { inside, Belongings, wearing } from '../src/inventory/Belongings';
import { Store, portionsIn, roomOnStack, weightOf, type Stack } from '../src/inventory/Store';
import { PRY, pryAt } from '../src/world/meals/pry';
import { carMaterials, lipOf, makeCar, type CarBody } from '../src/world/district/cars';
import { createPlaceLight } from '../src/world/district/light';
import { readState, type RunState } from '../src/save/RunState';
import { stockDistrict, stockGear, stockLuggage } from '../src/world/district/loot';
import { supply } from '../src/world/apartment/supplies';
import { Boot } from '../src/world/apartment/interactables';
import { Run } from '../src/core/Run';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import * as THREE from 'three';
import { run, thing, wait } from './apartmentHelpers';

const uidOf = (all: Belongings, kind: string) => [...all.all()].find((stack) => stack.kind === kind)!.uid;
const kinds = (store: Store | null) => (store?.stacks ?? []).map(({ kind }) => kind).sort();
function fresh(...inBox: (keyof typeof ITEMS)[]): Belongings {
  const mine = new Belongings();
  mine.addStore(new Store('box', 12, 12));
  for (const kind of inBox) if (!mine.stock('box', kind)) throw new Error(kind);
  return mine;
}

describe('wearing things', () => {
  it('puts everything that can be worn in its own place, and only there', () => {
    for (const kind of ITEM_KINDS) {
      const { worn } = ITEMS[kind], mine = fresh(kind), uid = uidOf(mine, kind);
      if (!worn) { expect(mine.wear(uid), kind).toBe('wrongPlace'); continue; }
      const wrong = WEAR_SLOTS.find((slot) => slot !== worn)!;
      expect(mine.place(uid, wearing(wrong), { x: 0, y: 0, turned: false }), kind).toBe('wrongPlace');
      expect(mine.wear(uid), kind).toBe(1);
      expect(mine.wears(worn)?.kind).toBe(kind);
      expect(mine.takeOff(uid), kind).toBe(new Store('', ...CARRY.pockets).findFree(kind) ? 1 : 'noRoom');
    }
  });

  it('changes one jacket for another in one go', () => {
    const mine = fresh('raincoat', 'winterJacket');
    mine.wear(uidOf(mine, 'raincoat'));
    mine.wear(uidOf(mine, 'winterJacket'));
    expect(mine.wears('body')!.kind).toBe('winterJacket');
    expect(kinds(mine.store('box'))).toEqual(['raincoat']);
  });

  it('gives and takes room with a bag, which takes along what is in it', () => {
    const mine = fresh('backpack', 'satchel', 'apple');
    mine.wear(uidOf(mine, 'backpack')); mine.wear(uidOf(mine, 'satchel'));
    expect(mine.bags.map(({ id, width, height }) => [id, width * height])).toEqual([['pack', 56], ['satchel', 15], ['pockets', 8]]);
    const apple = uidOf(mine, 'apple'), pack = uidOf(mine, 'backpack');
    mine.place(apple, 'pack', { x: 7, y: 6, turned: false });
    // Never into itself.
    expect(mine.place(pack, 'pack', { x: 0, y: 0, turned: false })).toBe('noRoom');
    const free = mine.store('box').findFree('backpack')!;
    expect(mine.canPlace(pack, 'box', free)).toBe(true);
    expect(mine.place(pack, 'box', free)).toBe(1);
    expect(mine.pack).toBeNull();
    expect(mine.contents(pack).map(({ uid }) => uid)).toEqual([apple]);
    // On the ground as well, and all of it is there again when it is put on.
    expect(mine.drop(pack, [0, 0, 0], 0)).toBe(true);
    expect(mine.wear(pack)).toBe(1);
    expect(mine.find(apple)).toMatchObject({ place: 'pack', stack: { x: 7, y: 6 } });
  });

  it('keeps what is in the backpack when a larger one takes its place, and leaves it in there when a smaller one comes', () => {
    const mine = fresh('backpack', 'hikingPack', 'apple');
    mine.wear(uidOf(mine, 'backpack'));
    mine.place(uidOf(mine, 'apple'), 'pack', { x: 2, y: 3, turned: false });
    expect(mine.wear(uidOf(mine, 'hikingPack'))).toBe(1);
    expect([mine.pack!.width, mine.pack!.height, ...kinds(mine.pack)]).toEqual([9, 8, 'apple']);
    expect(mine.comfortable).toBe(CARRY.comfortable + ITEMS.hikingPack.eases!);
    mine.place(uidOf(mine, 'apple'), 'pack', { x: 8, y: 7, turned: false });
    expect(mine.wear(uidOf(mine, 'backpack'))).toBe(1);
    expect(kinds(mine.pack)).toEqual([]);
    expect(mine.contents(uidOf(mine, 'hikingPack')).map(({ kind }) => kind)).toEqual(['apple']);
    expect([...mine.all()].length).toBe(3);
  });

  it('warms, keeps the rain off and filters the air, but never all of it', () => {
    const mine = fresh('winterJacket', 'respirator', 'goggles', 'woolHat', 'gloves');
    expect([mine.warmth, mine.wetThrough, mine.airThrough, mine.climbing]).toEqual([0, 1, 1, 1]);
    for (const { uid } of [...mine.store('box').stacks]) mine.wear(uid);
    expect(mine.warmth).toBeCloseTo(8.5);
    expect(mine.wetThrough).toBeCloseTo(0.65);
    expect(mine.airThrough).toBeCloseTo(0.225);
    expect(mine.climbing).toBeCloseTo(0.6);
  });
});

describe('moving things', () => {
  it('lets two things of the same size change places, also across containers and on their side', () => {
    const mine = fresh('water', 'milk');
    const water = uidOf(mine, 'water'), milk = uidOf(mine, 'milk');
    mine.place(water, 'pockets', { x: 0, y: 0, turned: true });
    const at = mine.find(milk)!.stack, spot = { x: at.x, y: at.y, turned: false };
    expect(mine.canPlace(water, 'box', spot)).toBe(true);
    // Asking changes nothing.
    expect(mine.find(water)!.place).toBe('pockets');
    expect(mine.place(water, 'box', spot)).toBe(1);
    expect(mine.find(milk)).toMatchObject({ place: 'pockets', stack: { x: 0, y: 0, turned: true } });
  });

  it('refuses a change when the other thing would not fit, or would be too heavy, and leaves both alone', () => {
    const mine = fresh('canister', 'apple');
    const apple = uidOf(mine, 'apple'), canister = uidOf(mine, 'canister');
    mine.place(apple, 'pockets', { x: 3, y: 1, turned: false });
    const { x, y } = mine.find(canister)!.stack;
    expect(mine.place(apple, 'box', { x, y, turned: false })).toBe('noRoom');
    expect([mine.find(apple)!.place, mine.find(canister)!.place]).toEqual(['pockets', 'box']);
  });

  it('never loses or doubles anything, whatever is dragged wherever', () => {
    const mine = fresh('backpack', 'hikingPack', 'satchel', 'utilityVest', 'toolBelt', 'torch', 'crowbar', 'knife', 'pan', 'apple', 'water', 'milk', 'mask', 'scarf', 'beans');
    const ids = [...mine.all()].map(({ uid }) => uid).sort();
    let dice = 7;
    const roll = (n: number) => { dice = (dice * 48271) % 2147483647; return dice % n; };
    for (let i = 0; i < 6000; i++) {
      const before = JSON.stringify(mine.save().stores);
      const uid = ids[roll(ids.length)]!, places = ['box', ...mine.along.map(({ id }) => id), ...ids.filter((one) => mine.opens(one)).map(inside)], to = places[roll(places.length)]!, act = roll(9);
      const spot = { x: roll(9), y: roll(8), turned: roll(2) === 1 };
      if (act === 0) mine.wear(uid); else if (act === 1) mine.takeOff(uid); else if (act === 2) mine.sling(uid); else if (act === 3) mine.take(uid);
      else if (act === 4) mine.hold(roll(6)); else if (act === 8) mine.packInto(uid, ids[roll(ids.length)]!); else {
        const can = mine.canPlace(uid, to, spot), did = mine.place(uid, to, spot);
        expect(typeof did === 'number', `${mine.find(uid)!.stack.kind} to ${to} ${JSON.stringify(spot)} ${did}`).toBe(can);
      }
      expect([...mine.all()].map((stack) => stack.uid).sort(), `${act} ${uid} ${to} ${JSON.stringify(spot)} ${before}`).toEqual(ids);
    }
    // And all of it lies where a save would accept it.
    const state = mine.save(), other = new Belongings();
    other.addStore(new Store('box', 12, 12));
    other.restore(structuredClone(state));
    expect(other.save()).toEqual(state);
  });

  it('packs things into a bag that nobody wears: they weigh as much as ever and take no room', () => {
    const mine = fresh('backpack', 'satchel', 'pouch', 'canister', 'apple', 'matches');
    mine.wear(uidOf(mine, 'backpack'));
    const satchel = uidOf(mine, 'satchel'), pouch = uidOf(mine, 'pouch'), apple = uidOf(mine, 'apple');
    mine.take(satchel);
    const weight = mine.weight, cells = mine.pack!.stacks.length;
    expect(mine.opens(satchel)).toBe(true);
    expect(mine.packInto(apple, satchel)).toBe(1);
    expect(mine.pack!.stacks.length).toBe(cells);
    expect(mine.weight).toBeCloseTo(weight + ITEMS.apple.weight, 9);
    expect(mine.isCarried(mine.find(apple)!.place)).toBe(true);
    expect(mine.heft(mine.find(satchel)!.stack)).toBeCloseTo(ITEMS.satchel.weight + ITEMS.apple.weight, 9);
    // It can be eaten out of there.
    expect(mine.mealRefusal(apple)).toBeNull();
    // Not into itself, and a bag with something in it into no other bag. An empty one may go in.
    expect(mine.packInto(satchel, satchel)).toBe('noRoom');
    mine.take(pouch);
    mine.packInto(uidOf(mine, 'matches'), pouch);
    expect(mine.packInto(pouch, satchel)).toBe('fullBag');
    mine.take(uidOf(mine, 'matches'));
    expect(mine.packInto(pouch, satchel)).toBe(1);
    // Now it is one deep already.
    expect(mine.opens(pouch)).toBe(false);
    expect(mine.packInto(uidOf(mine, 'matches'), pouch)).toBe('wrongPlace');
    // Everything goes along with the bag.
    mine.send(satchel, [mine.store('box')]);
    expect(mine.weight).toBeCloseTo(weight - ITEMS.satchel.weight + ITEMS.matches.weight, 9);
    expect(mine.isCarried(mine.find(apple)!.place)).toBe(false);
  });

  it('what is worn weighs nothing, only what is in it', () => {
    const mine = fresh('winterJacket', 'boots', 'hikingPack', 'canister', 'apple');
    for (const kind of ['winterJacket', 'boots', 'hikingPack'] as const) expect(mine.wear(uidOf(mine, kind))).toBe(1);
    expect(mine.weight).toBe(0);
    mine.take(uidOf(mine, 'canister'));
    expect(mine.weight).toBeCloseTo(ITEMS.canister.weight, 9);
    // Carried in the bag instead, it counts like everything else, and putting it on again makes it light.
    const jacket = uidOf(mine, 'winterJacket');
    expect(mine.takeOff(jacket)).toBe(1);
    expect(mine.weight).toBeCloseTo(ITEMS.canister.weight + ITEMS.winterJacket.weight, 9);
    expect(mine.wear(jacket)).toBe(1);
    expect(mine.weight).toBeCloseTo(ITEMS.canister.weight, 9);
  });

  it('clothes can be put on with as much on the back as possible, and taken off again', () => {
    const mine = fresh('armyPack', 'guardVest');
    mine.wear(uidOf(mine, 'armyPack'));
    while (mine.weight + ITEMS.canister.weight <= mine.most && mine.stock('pack', 'canister'));
    while (mine.weight + ITEMS.apple.weight <= mine.most && mine.stock('pack', 'apple'));
    const before = mine.weight, vest = uidOf(mine, 'guardVest');
    expect(mine.wear(vest)).toBe(1);
    expect(mine.weight).toBeCloseTo(before, 9);
    expect(mine.send(vest, [mine.store('box')])).toBe(1);
    expect(mine.weight).toBeCloseTo(before, 9);
  });

  it('counts what is in a bag before it is lifted', () => {
    const mine = fresh('hikingPack', 'canister', 'canister', 'canister', 'canister');
    const pack = uidOf(mine, 'hikingPack');
    for (const { uid, kind } of [...mine.store('box').stacks]) if (kind === 'canister') mine.packInto(uid, pack);
    const inIt = mine.contents(pack).length, kg = mine.heft(mine.find(pack)!.stack);
    expect(inIt).toBeGreaterThan(0);
    expect(mine.wear(pack)).toBe(kg > CARRY.most ? 'tooHeavy' : 1);
  });

  it('takes everything that fits at once, light things first, and says what stays', () => {
    const mine = fresh('beans', 'apple', 'canister', 'winterJacket');
    expect(mine.takeAll('box')).toEqual({ taken: 2, left: 2, refusal: 'noRoom' });
    mine.wearPack();
    expect(mine.takeAll('box')).toEqual({ taken: 2, left: 0, refusal: null });
  });
});

describe('the belt', () => {
  it('has three places for tools, and six with a tool belt', () => {
    const mine = fresh('torch', 'crowbar', 'knife', 'pan', 'toolBelt', 'apple');
    expect(mine.sling(uidOf(mine, 'apple'))).toBe('wrongPlace');
    for (const kind of ['torch', 'crowbar', 'knife']) expect(mine.sling(uidOf(mine, kind))).toBe(1);
    expect(mine.sling(uidOf(mine, 'pan'))).toBe('noRoom');
    mine.wear(uidOf(mine, 'toolBelt'));
    expect(mine.sling(uidOf(mine, 'pan'))).toBe(1);
    expect(mine.takeOff(uidOf(mine, 'toolBelt'))).toBe('notEmpty');
  });

  it('brings a tool to hand and puts it back with the same key', () => {
    const mine = fresh('torch', 'crowbar');
    mine.sling(uidOf(mine, 'torch')); mine.sling(uidOf(mine, 'crowbar'));
    expect(mine.hold(1)?.kind).toBe('crowbar');
    expect(mine.hold(1)).toBeNull();
    expect(mine.hold(2)).toBeNull();
    expect([mine.holdNext(1)?.kind, mine.holdNext(1)?.kind, mine.holdNext(1)?.kind, mine.holdNext(-1)?.kind]).toEqual(['torch', 'crowbar', undefined, 'crowbar']);
    mine.takeOff(uidOf(mine, 'crowbar'));
    expect(mine.inHand).toBeNull();
  });

  it('burns the batteries of the torch only in the hand, until new ones are put in', () => {
    const mine = fresh('torch', 'batteries');
    const torch = uidOf(mine, 'torch');
    mine.sling(torch);
    mine.burn(10);
    expect(mine.find(torch)!.stack.left).toBe(720);
    expect(mine.torchFor(uidOf(mine, 'batteries'))).toBeNull();
    mine.hold(0);
    mine.burn(800);
    expect(mine.light).toBe(0);
    expect(mine.reload(uidOf(mine, 'batteries'))).toBe(true);
    expect([mine.light, [...mine.all()].length]).toEqual([720, 1]);
  });
});

describe('in the city', () => {
  it('finds room for every piece of gear on every level', () => {
    for (const level of LEVELS) {
      const profile = createProfile(choicesFor(level)), mine = new Run(profile, plainMaterials(), createRoomLight(new THREE.Vector3()), 3);
      const all = [...mine.belongings.all()].map(({ kind }) => kind);
      for (const kind of ['torch', 'winterJacket', 'crowbar', 'mask', 'hikingPack', 'respirator', 'raincoat', 'pouch'] as const) expect(all, `${level} ${kind}`).toContain(kind);
      mine.dispose();
    }
    void [supply, stockDistrict, stockLuggage, stockGear];
  });

  it('opens the locked boot and the door of 9B only with a crowbar in the hand', () => {
    const boot = run.thing('boot-estate') as Boot, door = run.district.stairs.teoDoor, { belongings } = run;
    boot.use();
    expect([boot.state, boot.storage]).toEqual([0, null]);
    belongings.stock('belt', 'crowbar');
    boot.use();
    expect(boot.state).toBe(0);
    belongings.hold(0);
    boot.use();
    expect([boot.state, boot.storage]).toEqual([1, 'boot-estate']);
    door.use(run.player);
    expect(door.open).toBe(true);
    const saved = readState(JSON.parse(JSON.stringify(run.save({ yaw: 0, pitch: 0, crouch: false }))));
    expect([saved.things['letterbox-9a'], saved.things['boot-estate'], saved.belongings.held]).toEqual([3, 1, 0]);
  });

  it('keeps the body warmer and drier in a jacket, and lets in less through a mask', () => {
    const { belongings } = run;
    belongings.stock(wearing('body'), 'winterJacket'); belongings.stock(wearing('face'), 'mask');
    wait(0.2);
    expect(run.needs.dressed).toEqual({ warm: 6, wet: 0.65 });
    expect(belongings.airThrough).toBeCloseTo(0.6);
  });

  it('brings a game from before there were clothes up to date', () => {
    thing('backpack').use(run.player);
    run.belongings.stock('pack', 'apple');
    const now = JSON.parse(JSON.stringify(run.save({ yaw: 0, pitch: 0, crouch: false }))) as RunState & Record<string, any>;
    const { 'wear-back': _, ...stores } = now.belongings.stores;
    const { held, ...belongings } = now.belongings, { known, standing, ...people } = now.people as any, { gear, jugs, ...rest } = now;
    for (const [id, stacks] of Object.entries(stores)) stores[id] = stacks.filter(({ kind }) => !(ITEMS[kind].worn || kind === 'torch' || kind === 'crowbar'));
    stores['body-1'] = [{ uid: belongings.nextUid, kind: 'beans', count: 1, x: 5, y: 8, turned: false }];
    const old = { ...rest, version: 8, people, belongings: { ...belongings, nextUid: belongings.nextUid + 1, stores, pack: true }, bodies: [{ id: 'body-1', at: [3, 0, 3], turn: 0, pack: true }] };
    const again = Run.from(old, plainMaterials(), createRoomLight(new THREE.Vector3()));
    expect(kinds(again.belongings.pack)).toContain('apple');
    expect(again.belongings.wears('back')!.kind).toBe('backpack');
    expect(kinds(again.belongings.store('body-1'))).toEqual(['backpack', 'beans']);
    expect([...again.belongings.all()].some(({ kind }) => kind === 'crowbar')).toBe(true);
    again.dispose();
  });
});

describe('stacks and water', () => {
  it('piles up small things and tins to ten, but nothing fresh and nothing with portions', () => {
    for (const kind of ['painkillers', 'soap', 'bandage', 'batteries', 'beans', 'tomatoes', 'sardines'] as const) {
      const mine = fresh(kind);
      for (let i = 0; i < 9; i++) mine.stock('box', kind);
      for (const { uid } of [...mine.store('box').stacks]) mine.send(uid, [mine.pockets]);
      expect(mine.pockets.stacks.map(({ count }) => count), kind).toEqual([10]);
    }
    for (const kind of ['milk', 'water', 'jug', 'apple', 'tomato', 'bread', 'cheese'] as const) expect(ITEMS[kind].stack ?? 1, kind).toBe(1);
  });

  it('puts out empty jugs and bottles, and fills one or all of them at a tap', () => {
    const { belongings } = run, empties = belongings.store('sink-cupboard').stacks.filter(({ left }) => left === 0);
    expect(empties.map(({ kind }) => kind).sort()).toEqual(['jug', 'water']);
    for (const { uid } of empties) expect(belongings.take(uid)).toBe(1);
    const [jug, bottle] = ['jug', 'water'].map((kind) => empties.find((one) => one.kind === kind)!);
    expect(belongings.refill(jug!.uid)).toBe(1500);
    expect([jug!.left, bottle!.left]).toEqual([6, 0]);
    expect(belongings.refill()).toBe(1000);
    expect(belongings.canRefill).toBe(false);
  });

  it('has a tap at the bath', () => { expect(thing('bathtub-tap')).toBeDefined(); });

  it('swaps a thing of mine for one in storage, and both are still there', () => {
    const mine = fresh('water', 'beans');
    mine.stock('pockets', 'milk'); mine.stock('pockets', 'apple');
    for (const [a, b] of [['milk', 'water'], ['apple', 'beans']] as const) {
      const to = mine.find(uidOf(mine, b))!.stack, spot = { x: to.x, y: to.y, turned: false };
      expect(mine.canPlace(uidOf(mine, a), 'box', spot)).toBe(true);
      expect(mine.place(uidOf(mine, a), 'box', spot)).toBe(1);
    }
    expect([kinds(mine.store('box')), kinds(mine.pockets)]).toEqual([['apple', 'milk'], ['beans', 'water']]);
  });
});

describe('packets in piles', () => {
  const only = (mine: Belongings, place = 'pockets') => mine.store(place).stacks[0]!;

  it('piles up chocolate, crackers and cereal to ten, with one open among them', () => {
    for (const kind of ['chocolate', 'crackers', 'cereal'] as const) {
      const mine = fresh();
      const { portions, weight } = ITEMS[kind];
      mine.addStore(new Store('room', 9, 9));
      mine.stock('room', kind, 3);
      const pile = only(mine, 'room');
      expect(typeof mine.consume(pile.uid)).toBe('object');
      expect([pile.count, pile.left, portionsIn(pile)]).toEqual([3, portions! - 1, 3 * portions! - 1]);
      expect(weightOf(pile)).toBeCloseTo(weight * (3 - 1 / portions!), 9);
      // One taken away is a full one, and the open one stays.
      expect(mine.split(pile.uid)).toBe(1);
      const other = mine.store('room').stacks[1]!;
      expect([pile.count, pile.left, other.count, other.left]).toEqual([2, portions! - 1, 1, portions]);
      // The open ones go along when all are moved, and nothing is made or lost.
      expect(mine.place(pile.uid, 'room', other)).toBe(2);
      expect([other.count, other.left]).toEqual([3, portions! - 1]);
      // Eating on: the next one is full again.
      for (let i = 1; i < portions!; i++) mine.consume(other.uid);
      expect([other.count, other.left]).toEqual([2, portions]);
      for (let i = 0; i < 2 * portions!; i++) mine.consume(other.uid);
      expect(mine.find(other.uid)).toBeNull();
    }
  });

  it('never makes one out of two open packets, and a pile is as old as its oldest', () => {
    const mine = fresh();
    mine.addStore(new Store('room', 9, 9));
    mine.stock('room', 'crackers'); mine.stock('room', 'crackers', 2);
    const [a, b] = mine.store('room').stacks as [Stack, Stack], before = 3 * ITEMS.crackers.portions! - 2;
    mine.consume(a.uid); mine.consume(b.uid);
    b.age = 50;
    expect(roomOnStack(a, b)).toBe(0);
    expect(mine.place(b.uid, 'room', a)).toBe(1);
    expect([a.count, b.count, portionsIn(a) + portionsIn(b), a.age]).toEqual([2, 1, before, 50]);
  });

  it('makes a load lighter with a backpack, and much lighter with a better one', () => {
    const mine = fresh('backpack', 'hikingPack'), bare = mine.comfortable;
    expect(mine.wear(uidOf(mine, 'backpack'))).toBe(1);
    const plain = mine.comfortable;
    expect(mine.wear(uidOf(mine, 'hikingPack'))).toBe(1);
    expect([bare, plain, mine.comfortable, mine.most]).toEqual([14, 19, 26, 40]);
  });
});

describe('forcing a boot', () => {
  it('takes two knocks and three heaves, and the lid gives only at the end', () => {
    let last = pryAt(0);
    expect([last.bar, last.lid, last.lean]).toEqual([0, 0, 0]);
    for (let t = 0; t <= PRY.seconds; t += 1 / 60) {
      const now = pryAt(t);
      for (const value of Object.values(now)) expect(Number.isFinite(value)).toBe(true);
      // Nothing jumps, except the jolt and what follows it.
      if (t < PRY.burst) { expect(Math.abs(now.push - last.push)).toBeLessThan(0.05); expect(Math.abs(now.out - last.out)).toBeLessThan(0.03); expect(now.jolt).toBe(0); }
      last = now;
    }
    const heaves = [0.9, 1.45, 1.97].map((t) => pryAt(t).effort), pulls = [1.2, 1.75, 2.3].map((t) => pryAt(t).effort);
    heaves.forEach((rest, i) => expect(pulls[i]).toBeGreaterThan(rest + 0.3));
    expect(pryAt(PRY.seconds)).toMatchObject({ bar: 0, lean: 0, effort: 0 });
  });

  it('works only from right behind the car, and the lid stays open in a save', () => {
    const boot = run.thing('boot-estate') as Boot, { at, turn, lip } = boot.place;
    const from = (x: number, z: number) => !!boot.grip({ y: 0, x: at[0] + x * Math.cos(turn) + z * Math.sin(turn), z: at[2] - x * Math.sin(turn) + z * Math.cos(turn) });
    expect([from(0, lip[2] - 0.6), from(0.7, lip[2] - 0.5), from(1.4, -2), from(0, 3), from(1.6, lip[2] - 0.5)]).toEqual([true, true, false, false, false]);
    expect(lipOf('estate')![1]).toBeGreaterThan(0.4);
    const car = makeCar('estate', { colour: '#fff' }, carMaterials(createPlaceLight([-1, 0, -1], [1, 1, 1]))).userData.body as CarBody;
    let lid = 0;
    const one = new Boot('boot-x', (angle) => { lid = angle; car.turn('boot', angle); });
    one.bend(0.05);
    expect(lid).toBe(0.05);
    one.state = 1;
    expect(lid).toBeGreaterThan(1.2);
    one.state = 0;
    expect(lid).toBe(0);
  });
});
