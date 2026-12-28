import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { ITEMS } from '../src/balance/items';
import { choicesFor, createProfile, withChoice } from '../src/balance/difficulty';
import { cutAt } from '../src/core/Utilities';
import { FIXED_STEP } from '../src/core/GameLoop';
import { Run } from '../src/core/Run';
import { Belongings } from '../src/inventory/Belongings';
import { Store, portionsIn } from '../src/inventory/Store';
import { NO_INPUT } from '../src/player/PlayerController';
import { SaveBook, type SaveRecord } from '../src/save/SaveBook';
import { readState, type RunState } from '../src/save/RunState';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { Flames, roomAround, waysOut } from '../src/world/flames';
import { ItemThing } from '../src/world/items/ItemViews';
import { TORCH } from '../src/world/torch';
import { run, thing, wait } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false };
const made: Run[] = [];
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const load = (state: unknown): Run => { const one = Run.from(state, plainMaterials(), createRoomLight(new THREE.Vector3(...O))); made.push(one); return one; };

function pockets(candles: number, boxes = 1): Belongings {
  const mine = new Belongings();
  mine.addStore(new Store('box', 6, 6));
  if (candles) mine.stock('pockets', 'candle', candles);
  if (boxes) mine.stock('pockets', 'matches', boxes);
  return mine;
}
const candleOf = (all: Belongings) => [...all.all()].find(({ kind }) => kind === 'candle')!;
const wax = (all: Belongings) => [...all.all()].filter(({ kind }) => kind === 'candle').reduce((sum, one) => sum + portionsIn(one), 0);

describe('candles and matches', () => {
  it('takes one match for one flame, and one candle into the hand', () => {
    const mine = pockets(3, 2), all = mine.matches;
    const lit = mine.kindle(candleOf(mine).uid);
    expect(typeof lit).toBe('object');
    expect(mine.inHand).toMatchObject({ kind: 'candle', count: 1, lit: true });
    expect(mine.matches).toBe(all - 1);
    expect(wax(mine)).toBe(3 * ITEMS.candle.portions!);
    // Lighting what burns already costs nothing.
    mine.kindle(mine.inHand!.uid);
    expect(mine.matches).toBe(all - 1);
  });

  it('uses up every match of every box, and then nothing can be lit', () => {
    const mine = pockets(1, 2), { uid } = candleOf(mine), all = 2 * ITEMS.matches.portions!;
    for (let i = 0; i < all; i++) { const one = mine.kindle(mine.inHand?.uid ?? uid); expect(typeof one, `match ${i}`).toBe('object'); mine.snuff(mine.inHand!.uid); }
    expect(mine.matches).toBe(0);
    expect([...mine.all()].some(({ kind }) => kind === 'matches')).toBe(false);
    expect(mine.kindle(mine.inHand!.uid)).toBe('noMatches');
    expect(mine.burning).toEqual([]);
  });

  it('burns down to nothing and goes on with none of the others', () => {
    const mine = pockets(3);
    mine.kindle(mine.sling(candleOf(mine).uid) ? candleOf(mine).uid : 0);
    expect(mine.inHand!.count).toBe(3);
    expect(mine.burnDown(200)).toEqual([]);
    expect(mine.inHand!.left).toBe(ITEMS.candle.portions! - 200);
    expect(mine.burnDown(400)).toHaveLength(1);
    expect(mine.inHand).toMatchObject({ count: 2, left: ITEMS.candle.portions });
    expect(mine.inHand!.lit).toBeUndefined();
    expect(mine.burning).toEqual([]);
  });

  it('goes out when it is packed away or another tool comes to the hand, but not where it is put down', () => {
    const mine = pockets(2);
    mine.stock('box', 'torch');
    const flame = () => mine.burning.length;
    mine.kindle(candleOf(mine).uid);
    mine.hold(null);
    expect(flame()).toBe(0);
    mine.kindle(mine.belt.stacks[0]!.uid);
    mine.takeOff(mine.inHand!.uid);
    expect(flame()).toBe(0);
    mine.kindle(candleOf(mine).uid);
    expect(mine.setDown([1, 0, 1], 0)).toBe(true);
    expect(flame()).toBe(1);
    const [{ uid }] = mine.burning as unknown as [{ uid: number }];
    // Back into the hand it burns on, into a bag it does not.
    expect(mine.pickUp(uid)?.lit).toBe(true);
    mine.setDown([1, 0, 1], 0);
    mine.take(mine.burning[0]!.uid);
    expect(flame()).toBe(0);
    expect([...mine.all()].some(({ lit }) => lit)).toBe(false);
    expect(wax(mine)).toBe(2 * ITEMS.candle.portions!);
  });

  it('puts down one of several, with the flame on that one', () => {
    const mine = pockets(4), uid = candleOf(mine).uid;
    mine.sling(uid); mine.kindle(uid); mine.burnDown(30);
    const before = wax(mine);
    mine.setDown([0, 0, 0], 0);
    expect(mine.inHand).toMatchObject({ count: 3, left: ITEMS.candle.portions });
    expect(mine.inHand!.lit).toBeUndefined();
    expect(mine.burning).toMatchObject([{ count: 1, left: ITEMS.candle.portions! - 30 }]);
    expect(wax(mine)).toBe(before);
  });

  it('burns while the player walks and sleeps, and is taken in hand with E', () => {
    const { belongings } = run;
    belongings.stock('pockets', 'candle', 2); belongings.stock('pockets', 'matches');
    run.kindle([...belongings.store('pockets').stacks].find(({ kind }) => kind === 'candle')!.uid);
    run.setDown(0, -0.8);
    const [flame] = belongings.burning as unknown as [{ uid: number; left: number }];
    wait(10.2);
    expect(flame.left).toBe(ITEMS.candle.portions! - 4);
    run.sleep(1);
    while (run.sleeping) run.sleepOn(7);
    expect(flame.left).toBeLessThanOrEqual(ITEMS.candle.portions! - 63);
    const thing = new ItemThing(belongings.find(flame.uid)!.stack, 'ground', belongings);
    thing.use();
    expect(belongings.inHand).toMatchObject({ uid: flame.uid, lit: true });
  });

  it('is put out by running, by falling asleep and by the weather, which also takes the match', () => {
    const { belongings } = run, why: string[] = [];
    run.bus.on('flame:out', (event) => why.push(event.why));
    belongings.stock('pockets', 'candle'); belongings.stock('pockets', 'matches');
    const relight = () => run.kindle([...belongings.all()].find((one) => one.kind === 'candle' && belongings.isCarried(belongings.find(one.uid)!.place))!.uid);
    relight();
    thing('bedroom-door').use(run.player);
    run.player.stand([4.2 + O[0], O[1] + 0.02, 5.4 + O[2]]);
    for (let i = 0; i < 80; i++) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1, run: true }, -Math.PI / 2, 0);
    expect(why).toEqual(['running']);
    relight(); run.sleep(0.2); expect(belongings.burning).toEqual([]);
    run.sleeping = null;
    const at = run.weather.at.bind(run.weather);
    run.weather.at = (minutes) => ({ ...at(minutes), wind: 0.7, rain: 0 });
    run.player.stand([2, 0.1, -8]);
    run.clock.advanceMinutes(1); wait(0.1);
    expect(run.here).toBe('street');
    const { matches } = belongings;
    expect(relight()).toBe('blownOut');
    expect(belongings.matches).toBe(matches - 1);
    expect(belongings.burning).toEqual([]);
  });

  it('survives saving, and candles from version 13 are whole', () => {
    const { belongings } = run;
    belongings.stock('pockets', 'candle', 2); belongings.stock('pockets', 'matches');
    run.kindle([...belongings.store('pockets').stacks].find(({ kind }) => kind === 'candle')!.uid);
    run.setDown(0, -0.8);
    const state = JSON.parse(JSON.stringify(run.save(LOOK))) as RunState, back = load(state);
    expect(back.belongings.burning).toHaveLength(1);
    expect(back.save(LOOK).belongings).toEqual(state.belongings);
    const old = JSON.parse(JSON.stringify(state)) as { version: number; city: { since?: unknown }; belongings: RunState['belongings'] };
    old.version = 13; delete old.city.since;
    for (const stack of [...Object.values(old.belongings.stores).flat(), ...old.belongings.loose.map((one) => one.stack)]) if (stack.kind === 'candle' || stack.kind === 'matches') { delete stack.left; delete stack.lit; }
    const now = load(old);
    for (const stack of now.belongings.all()) if (stack.kind === 'candle' || stack.kind === 'matches') expect(stack.left).toBe(ITEMS[stack.kind].portions);
    const wrong = JSON.parse(JSON.stringify(state)) as RunState;
    (Object.values(wrong.belongings.stores).flat().find(({ kind }) => kind !== 'candle') as { lit?: true }).lit = true;
    expect(() => readState(wrong)).toThrow();
  });
});

describe('the light of a flame', () => {
  it('stays between its walls, and leaves through open doors only', () => {
    const living = roomAround(run, [6, 0, 2])!, hall = roomAround(run, [6, 0, 5.3])!;
    expect(living.max[2]).toBeCloseTo(4.25 + O[2], 5);
    expect(hall.min[2]).toBeCloseTo(4.25 + O[2], 5);
    expect(waysOut(living, run.ways)).toEqual([]);
    thing('living-door').use(run.player); wait(2);
    expect(waysOut(living, run.ways)).toHaveLength(1);
    expect(waysOut(hall, run.ways)).toHaveLength(1);
    // Nothing keeps it in under the sky.
    expect(roomAround(run, [2 - O[0], 0.1 - O[1], -8])).toBeNull();
  });

  it('gives the nearest flames their light, the one in the hand first, and none when all are out', () => {
    const flames = new Flames(), { belongings } = run, eyes = new THREE.Vector3(6 + O[0], O[1] + 1.6, 2);
    belongings.stock('pockets', 'matches');
    for (let i = 0; i < 9; i++) { belongings.lay('candle', [4 + i * 0.4, 0, 2]); belongings.kindle([...belongings.loose.keys()].at(-1)!); }
    const on = () => TORCH.uFlameAt.value.filter(({ w }) => w > 0).length;
    flames.update(run, eyes, 1, true, { at: eyes.clone(), glow: 1 });
    expect(on()).toBe(TORCH.uFlameAt.value.length);
    expect(TORCH.uFlameAt.value[0]!.x).toBe(eyes.x);
    expect(flames.root.children.filter(({ visible }) => visible)).toHaveLength(9);
    for (const { uid } of belongings.burning) belongings.snuff(uid);
    flames.update(run, eyes, 1, true, null);
    expect(on()).toBe(0);
    flames.dispose();
  });
});

describe('an easier difficulty during a run', () => {
  const files = () => { const all = new Map<string, SaveRecord>(); return { all: async () => [...all.values()], change: async (put: readonly SaveRecord[], gone: readonly string[]) => { for (const one of put) all.set(one.id, one); for (const id of gone) all.delete(id); } }; };

  it('changes every save of that run and no other, and leaves what has happened', async () => {
    const saves = new SaveBook(files(), () => 5), harsh = createProfile(choicesFor('harsh')), { powerOff } = harsh.values;
    const state: RunState = { ...run.save(LOOK), run: 'a', choices: choicesFor('harsh'), minutes: cutAt(powerOff) + 3000, city: { power: false, water: true, since: cutAt(powerOff) } };
    await saves.keep(state, 'current', 'sleep');
    await saves.keep({ ...state, run: 'b' }, 'current');
    await saves.lower('a', withChoice(choicesFor('survivor'), 'needsRate', 0));
    for (const id of ['a:current', 'a:sleep']) expect((await saves.load(id)).choices.needsRate).toBe(0);
    expect((await saves.load('b:current')).choices).toEqual(choicesFor('harsh'));
    const before = load(state), after = load(await saves.load('a:current'));
    // The power is still gone, and the rooms are as cold as they were.
    expect(after.utilities).toMatchObject({ power: false, since: before.utilities.since });
    expect(after.belongings.save()).toEqual(before.belongings.save());
    expect(after.difficulty.values.needsRate).toBeLessThan(before.difficulty.values.needsRate);
  });
});
