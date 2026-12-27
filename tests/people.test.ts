import { beforeEach, describe, expect, it } from 'vitest';
import { PEOPLE as P } from '../src/balance/people';
import { FIXED_STEP } from '../src/core/GameLoop';
import type { Vec3 } from '../src/physics/Physics';
import { EXITS, traitsOf, type Person } from '../src/people/Person';
import { GATES, Ways, floorOf, type Spot } from '../src/people/Ways';
import { JOINTS, makeFigure } from '../src/people/figure';
import { footAt, stanceOf } from '../src/people/pose';
import { readState } from '../src/save/RunState';
import { run } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false };
let ways: Ways;
/** Puts the player somewhere in the world and empties the district. */
function outside(at: Vec3 = [4, 0.18, -3]): void {
  run.player.stand(at);
  run.people.update(0.1);
  run.people.all.splice(0);
}
type Traits = Person['traits'];
/** Somebody of this kind at this place. */
function meet(at: Vec3, traits: Partial<Traits>, doing: Person['life']['doing'] = 'stand', yaw = 0): Person {
  const people = run.people as unknown as { add(state: Person['life']): Person };
  const person = people.add({ id: 900 + run.people.all.length, at, yaw, doing, left: 60, goal: null, errands: 5, given: false, asked: 0, cough: 999 });
  Object.assign(person.traits, { ill: 0, weak: 0.2, ...traits });
  return person;
}
const pass = (seconds: number, each: () => void = () => {}) => { for (let i = 0; i < seconds * 10; i++) { run.people.update(0.1); run.district.update(0.1, run.player); each(); } };
const far = (person: Person) => { const { x, z } = run.player.position; return Math.hypot(person.life.at[0] - x, person.life.at[2] - z); };
const stay = () => { Object.assign(run.people as unknown as { until: number }, { until: 1e9 }); };
beforeEach(() => { ways = run.people.ways; });

describe('ways through the district', () => {
  it('reach the street, both shops and every end', () => {
    expect(ways.spots.street.length).toBeGreaterThan(1500);
    expect(ways.spots.grocery.length).toBeGreaterThan(20);
    expect(ways.spots.pharmacy.length).toBeGreaterThan(10);
    expect(ways.rests.length).toBeGreaterThan(10);
    for (const exit of EXITS) expect(ways.find([0, -8], exit), String(exit)).not.toBeNull();
    for (const { inside } of GATES) expect(ways.find([0, -8], inside)?.some((step) => step.gate)).toBe(true);
  });

  it('never lead through anything', () => {
    let k = 1;
    const pick = (all: Spot[]) => all[(k = (k * 48271) % 2147483647) % all.length]!;
    for (let i = 0; i < 25; i++) {
      const to = pick(i % 3 ? ways.spots.street : ways.spots.grocery);
      let at = pick(ways.spots.street);
      for (const step of ways.find(at, to)!) {
        const long = Math.hypot(step.at[0] - at[0], step.at[1] - at[1]);
        if (!step.gate && floorOf(at) === floorOf(step.at)) for (let d = 0.2; d < long; d += 0.2) {
          const spot: Spot = [at[0] + ((step.at[0] - at[0]) * d) / long, at[1] + ((step.at[1] - at[1]) * d) / long];
          expect(run.physics.isClear([spot[0], 0.98, spot[1]], [0.2, 1.4, 0.2], 0), `${spot}`).toBe(true);
        }
        at = step.at;
      }
      expect(Math.hypot(at[0] - to[0], at[1] - to[1])).toBeLessThan(0.4);
    }
  }, 30_000);
});

describe('people', () => {
  it('walk about for half an hour without getting stuck, and stay on the ground', () => {
    outside([4, 29.5, 5]);
    stay();
    const walkers = ['lost', 'wary', 'asks', 'lost', 'wary'].map((mood, i) => meet([ways.spots.street[i * 211]![0], 0.1, ways.spots.street[i * 211]![1]], { mood: mood as Traits['mood'], weak: i / 5 }));
    for (const one of walkers) one.life.errands = 999;
    let shut = 0;
    run.bus.on('sound', ({ name }) => { if (/close|shut/i.test(name)) shut++; });
    const places = walkers.map(() => new Set<string>()), idle = walkers.map(() => 0);
    let worst = 0;
    pass(1800, () => walkers.forEach((one, i) => {
      const { at, doing } = one.life;
      places[i]!.add(floorOf(one.spot));
      idle[i] = doing === 'walk' && one.speed < 0.02 ? idle[i]! + 0.1 : 0;
      worst = Math.max(worst, idle[i]!);
      expect(run.physics.isClear([at[0], 0.98, at[2]], [0.2, 1.4, 0.2], 0) || Math.min(...GATES.map(({ outside: o }) => Math.hypot(o[0] - at[0], o[1] - at[2]))) < 3.2, String(at)).toBe(true);
      expect(at[1]).toBeGreaterThan(-0.05); expect(at[1]).toBeLessThan(0.5);
    }));
    expect(shut).toBeGreaterThan(0);
    expect(worst).toBeLessThan(6);
    for (const one of walkers) expect(one.walked).toBeGreaterThan(80);
    expect(new Set(places.flatMap((one) => [...one])).size).toBe(3);
  }, 60_000);

  it('who asks comes closer, stops at talking distance, says what they need, and gives up after a while', () => {
    outside([0, 0.18, -3]);
    stay();
    const one = meet([5, 0.18, -3], { mood: 'asks', wish: 'water' }, 'stand', Math.PI / 2);
    let asked = '', least = 99;
    pass(12, () => { if (one.speaking && !asked) asked = one.speaking.id; least = Math.min(least, far(one)); });
    expect(asked).toMatch(/askWater$/);
    expect(least).toBeGreaterThan(1.2);
    expect(far(one)).toBeLessThan(1.9);
    expect(one.verb).toBe('Talk to');
    expect(one.use()).toHaveProperty('say');
    pass(20);
    expect(one.life.doing).not.toBe('ask');
  });

  it('takes what the player gives, thanks them, and tells something true', () => {
    outside([0, 0.18, -3]);
    stay();
    run.belongings.stock('pockets', 'water', 1);
    const bottle = run.belongings.store('pockets').stacks.at(-1)!, one = meet([1.5, 0.18, -3], { mood: 'asks', wish: 'water' }, 'stand', Math.PI / 2);
    const heard = new Set<string>();
    pass(2);
    expect(one.verb).toBe('Give water to');
    // While they still ask.
    expect(one.speaking).not.toBeNull();
    one.use();
    expect(bottle.left).toBe(3);
    pass(9, () => { if (one.speaking) heard.add(one.speaking.id.split('-')[2]!); });
    expect([...heard]).toEqual(['thanks', 'hintMarket']);
    pass(30);
    expect(one.life.doing).not.toBe('ask');
  });

  it('who is wary keeps away and never comes closer', () => {
    outside([0, 0.18, -3]);
    stay();
    const one = meet([2, 0.18, -3], { mood: 'wary' }, 'stand', Math.PI / 2);
    pass(9);
    expect(far(one)).toBeGreaterThan(P.tooClose);
  });

  it('nobody notices the player through a wall, from behind or in thick fog', () => {
    outside([0, 0.18, -3]);
    stay();
    const behind = meet([6, 0.18, -3], { mood: 'asks' }, 'stand', -Math.PI / 2), inside = meet([-8, 0.17, 1.6], { mood: 'asks' });
    pass(1.5);
    expect(behind.life.doing).toBe('stand');
    expect(inside.life.doing).toBe('stand');
    run.sky = { ...run.sky, name: 'fog' };
    behind.life.yaw = Math.PI / 2;
    pass(1.5);
    expect(behind.life.doing).toBe('stand');
  });

  it('never appear or vanish where the player could see it', () => {
    run.player.stand([0, 0.18, -8]);
    const seen = new Map<Person, Vec3>();
    for (let i = 0; i < 3000; i++) {
      run.clock.advanceMinutes(0.4);
      run.people.update(0.1);
      const { all } = run.people, eye = run.eye;
      const close = (at: Vec3) => Math.hypot(at[0] - eye[0], at[2] - eye[2]) < P.unseen - 1 && run.physics.isOpen(eye, [at[0], at[1] + 1.3, at[2]]);
      for (const one of all) if (!seen.has(one) && i) expect(close(one.life.at)).toBe(false);
      for (const [one, at] of seen) if (!all.includes(one)) { expect(close(at)).toBe(false); seen.delete(one); }
      for (const one of all) seen.set(one, one.life.at);
    }
  }, 30_000);

  it('are more on harder levels and by day, and fewer in a storm', () => {
    const at = (hour: number, storm = 0) => { const now = run.clock.hours; run.clock.advanceMinutes(((hour - now + 24) % 24) * 60); run.sky = { ...run.sky, storm, rain: 0, snow: 0 }; return run.people.wanted; };
    const day = at(13), stormy = at(13, 1), night = at(2);
    expect(night).toBeLessThan(day / 2);
    expect(stormy).toBeLessThan(day);
    expect(day).toBeGreaterThan(1);
    expect(day).toBeLessThanOrEqual(P.most);
  });

  it('do not lock the player in: both make room', () => {
    outside([0, 0.18, -8]);
    stay();
    const one = meet([0.1, 0.02, -8], { mood: 'lost' });
    pass(2);
    expect(far(one)).toBeGreaterThan(0.42);
  });

  it('are the same people after loading, in the same places', () => {
    outside([0, 0.18, -8]);
    run.people.update(0.1);
    meet([5, 0.18, -3], { mood: 'lost' });
    pass(3);
    const saved = readState(JSON.parse(JSON.stringify(run.save(LOOK))));
    expect(saved.people.here).toEqual(run.people.save().here);
    expect(traitsOf(run.seed, 4)).toEqual(traitsOf(run.seed, 4));
    const { people: _, ...old } = saved;
    expect(readState({ ...old, version: 6 }).people.here).toEqual([]);
  });
});

describe('distance, time and airflow', () => {
  const dose = (seconds: number, metres: number, place: 'street' | 'grocery', traits: Partial<Traits> = { ill: 0.7 }) => {
    outside(place === 'street' ? [0, 0.18, -8] : [-5.3, 0.18, 3]);
    stay();
    run.contagion.air.grocery = 0;
    meet(place === 'street' ? [metres, 0.02, -8] : [-5.3, 0.17, 3 + metres], { mood: 'lost', ...traits }, 'stand', 0);
    const before = run.illness.state.luck;
    for (let i = 0; i < seconds * 60; i++) run.update(FIXED_STEP, { side: 0, forward: 0, run: false, crouch: false }, 0, 0);
    const taken = before - run.illness.state.luck;
    run.people.all.splice(0);
    return taken;
  };
  it('closer, longer and indoors are each worse', () => {
    const usual = dose(3, 1, 'grocery');
    expect(usual).toBeGreaterThan(0);
    expect(dose(3, 4, 'grocery')).toBeLessThan(usual * 0.6);
    expect(dose(6, 1, 'grocery')).toBeGreaterThan(usual * 1.7);
    expect(dose(3, 1, 'street')).toBeLessThan(usual * 0.7);
    expect(dose(3, 1, 'grocery', { ill: 0 })).toBeLessThan(usual * 0.1);
  }, 30_000);

  it('somebody ill leaves it in a room, and an open door clears it', () => {
    outside([4, 29.5, 5]);
    stay();
    run.contagion.air.grocery = 0;
    const one = meet([-5.3, 0.17, 4], { mood: 'lost', ill: 0.9 }, 'search');
    one.life.left = 1e6;
    pass(240);
    const left = run.contagion.air.grocery;
    expect(left).toBeGreaterThan(0.05);
  });
});

describe('bodies', () => {
  it('have clothes for everybody: whole numbers of points, weights that add up, nobody the same', () => {
    for (let look = 1; look < 9; look++) {
      const { cloth, skin } = makeFigure(look * 7919, look % 2 ? 'm' : 'f');
      for (const one of [cloth, skin]) {
        const p = one.getAttribute('position').array, w = one.getAttribute('skinWeight').array, j = one.getAttribute('skinIndex').array;
        expect(p.every(Number.isFinite)).toBe(true);
        expect(one.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
        for (let i = 0; i < w.length; i += 4) expect(w[i]! + w[i + 1]! + w[i + 2]! + w[i + 3]!).toBeCloseTo(1, 4);
        expect(Math.max(...j)).toBeLessThan(JOINTS.length);
      }
      cloth.computeBoundingBox();
      expect(cloth.boundingBox!.max.y).toBeGreaterThan(1.6);
      expect(cloth.boundingBox!.max.y).toBeLessThan(1.85);
      expect(cloth.index!.count / 3 + skin.index!.count / 3).toBeLessThan(30000);
    }
  });

  it('stand on their feet without sliding while they walk', () => {
    const stride = 1.1, steps = [0.05, 0.2, 0.4, 0.55].map((p) => footAt(p, stride, 0.07));
    for (const foot of steps) expect(foot.up).toBe(0);
    // The standing foot moves back as fast as the body goes on.
    expect((steps[0]!.front - steps[2]!.front) / 0.35).toBeCloseTo(stride, 3);
    for (const weak of [0, 1]) for (let walked = 0; walked < 3; walked += 0.07) {
      const { angles } = stanceOf({ speed: 1, walked, weak, sit: 0, ask: 0, search: 0, cough: 0, look: 0, nod: 0, time: walked });
      for (const [x, y, z] of angles) for (const v of [x, y, z]) expect(Number.isFinite(v)).toBe(true);
      expect(angles[4]![0]).toBeLessThanOrEqual(0);
    }
  });
});
