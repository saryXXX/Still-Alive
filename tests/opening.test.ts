import { SAVE_VERSION } from '../src/save/RunState';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { BEDSIDE, OPENING_SECONDS, eyelids, openingPose } from '../src/core/Opening';
import { Run } from '../src/core/Run';
import { en } from '../src/i18n/en';
import { APARTMENT_ORIGIN as O } from '../src/world/apartment/Apartment';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { lineAt, lineSeconds, programmeOn } from '../src/story/broadcast';
import { CALL, CALL_SECONDS } from '../src/story/Call';
import { NETWORK_ENDS } from '../src/story/messages';
import { lookAt, run, thing, wait, walkTo } from './apartmentHelpers';

const LOOK = { yaw: 0, pitch: 0, crouch: false };
const made: Run[] = [];
afterEach(() => { for (const one of made.splice(0)) one.dispose(); });
const load = (state: unknown) => { const one = Run.from(JSON.parse(JSON.stringify(state)), plainMaterials(), createRoomLight(new THREE.Vector3(...O))); made.push(one); return one; };
const stand = (x: number, z: number) => run.player.stand([x + O[0], O[1] + 0.02, z + O[2]]);
const minutes = (day: number, hour: number) => (day - 1) * 1440 + hour * 60;
const until = (day: number, hour: number) => { run.clock.advanceMinutes(minutes(day, hour) - run.clock.totalMinutes); Object.assign(run.needs, { food: 1, water: 1, rest: 1, health: 1 }); wait(0.05); };

describe('waking up', () => {
  it('starts on the pillow, never jumps, and ends where the player stands', () => {
    let before = openingPose(0);
    expect(before.at[1]).toBeLessThan(0.9);
    for (let t = 0; t <= OPENING_SECONDS; t += 1 / 60) {
      const now = openingPose(t);
      expect(Math.hypot(...now.at.map((v, i) => v - before.at[i]!))).toBeLessThan(0.03);
      expect(Math.abs(now.yaw - before.yaw)).toBeLessThan(0.05);
      expect(Math.abs(now.pitch - before.pitch)).toBeLessThan(0.05);
      before = now;
    }
    stand(BEDSIDE.at[0], BEDSIDE.at[2]);
    wait(0.3);
    const eye = run.eye.map((v, i) => v - O[i]!);
    openingPose(OPENING_SECONDS).at.forEach((v, i) => expect(Math.abs(v - eye[i]!)).toBeLessThan(0.04));
    expect(eyelids(0)).toBe(0);
    expect(eyelids(OPENING_SECONDS)).toBe(1);
  });

  it('leaves room to stand and to walk away', () => {
    stand(BEDSIDE.at[0], BEDSIDE.at[2]);
    run.update(1 / 60, { side: 0, forward: 0, run: false, crouch: false }, BEDSIDE.yaw, BEDSIDE.pitch);
    expect(lookAt(0.3, 0.503, 1.22)).toBe('postcard');
    expect(walkTo(2.62, 1.2)).toBe(true);
  });
});

describe('the phone', () => {
  it('has four messages at the start and asks for a decision after reading', () => {
    expect(run.story.unread).toBe(4);
    expect(run.story.mayAnswer).toBe(false);
    run.story.readPhone();
    expect(run.story.unread).toBe(0);
    expect(run.story.mayAnswer).toBe(true);
  });

  for (const [plan, other] of [['stay', 'leave'], ['leave', 'stay']] as const) it(`answers differently to "${plan}", and only once`, () => {
    let rang = 0;
    run.bus.on('phone:message', () => rang++);
    run.story.readPhone();
    run.story.answer(plan);
    run.story.answer(other);
    expect(run.story.state.plan).toBe(plan);
    // Coming means that she calls first, and writes the list afterwards.
    if (plan === 'leave') { run.clock.advanceMinutes(60); wait(0.05); expect(run.story.unread).toBe(0); run.story.called(); }
    run.clock.advanceMinutes(5); wait(0.05);
    expect(run.story.inbox.at(-1)!.id).toBe(`${plan}Reply`);
    expect([rang, run.story.unread]).toEqual([1, 1]);
    until(1, 21);
    expect(run.story.inbox.at(-1)!.id).toBe(`${plan}Evening`);
    until(8, 12);
    const ids = run.story.inbox.map((m) => m.id);
    expect(ids).toContain('goodbye');
    expect(ids.some((id) => id.startsWith(other))).toBe(false);
    expect(run.story.network).toBe(false);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('can be answered on the last evening without losing the order', () => {
    run.story.readPhone();
    run.clock.advanceMinutes(NETWORK_ENDS - 2 - run.clock.totalMinutes);
    run.story.answer('stay');
    const times = run.story.inbox.map((m) => m.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('has words for everything it can show', () => {
    for (const text of [...Object.values(en.phone.messages), ...Object.values(en.goals)]) expect(text.length).toBeGreaterThan(10);
  });
});

describe('the goals', () => {
  it('lead a new player through the first morning', () => {
    const { story } = run;
    expect(story.goal).toBe('phone');
    story.readPhone();
    expect(story.goal).toBe('broadcast');
    stand(6.2, 3.2);
    wait(20);
    expect(story.goal).toBe('drink');
    run.sip();
    expect(story.goal).toBe('pack');
    thing('backpack').use(run.player);
    wait(0.05);
    expect(story.goal).toBe('answer');
    story.answer('stay');
    expect(story.goal).toBe('eat');
    run.bus.emit('player:meal', { kind: 'apple', drink: false, kcal: 90, ml: 0 });
    expect(story.goal).toBe('sleep');
    run.sleep(2);
    while (run.sleeping) run.sleepOn(30);
    wait(0.05);
    expect(story.goal).toBeNull();
    expect(story.state.guided).toBe(false);
  }, 15_000);

  it('for leaving, wait until two litres and a day of food are really packed', () => {
    const { story, belongings } = run;
    thing('backpack').use(run.player);
    story.readPhone(); story.reach('broadcast'); story.reach('drink');
    story.answer('leave');
    wait(0.05);
    expect(story.goal).toBe('supplies');
    belongings.stock('pack', 'water', 1); belongings.stock('pack', 'water', 1);
    wait(0.05);
    expect(story.goal).toBe('supplies');
    belongings.stock('pack', 'cereal', 1);
    wait(0.05);
    expect(story.goal).toBe('door');
    stand(9.6, 5.08);
    expect(lookAt(10.42, 1, 5.08)).toBe('front-door');
    run.use();
    wait(0.05);
    expect(story.goal).toBeNull();
  });

  it('do not mind the order, and hearing nothing does not count as listening', () => {
    run.sip();
    run.story.readPhone();
    expect(run.story.goal).toBe('broadcast');
    wait(20); // In the bedroom.
    expect(run.story.goal).toBe('broadcast');
    thing('tv').use(run.player);
    stand(6.2, 3.2);
    wait(20);
    expect(run.story.goal).toBe('broadcast');
  }, 15_000);
});

describe('the television', () => {
  it('runs from the start, changes with the days and ends', () => {
    expect(run.apartment.tv.on).toBe(true);
    expect([1, 2, 4, 8, 12].map(programmeOn)).toEqual(['first', 'second', 'third', 'recording', null]);
    expect(run.apartment.tv.text).toBe(en.broadcast.programmes.first[0]);
    until(12, 12);
    expect(run.apartment.tv.text).toBeNull();
  });

  it('shows every line long enough to read, then starts again', () => {
    for (const [name, lines] of Object.entries(en.broadcast.programmes) as [keyof typeof en.broadcast.programmes, string[]][]) {
      const seen = new Map<string, number>();
      for (let t = 0; t < 200; t += 0.1) { const line = lineAt(name, t); if (line) seen.set(line.id, (seen.get(line.id) ?? 0) + 0.1); }
      expect(seen.size).toBe(lines.length);
      // At most 21 letters a second can still be read as a caption.
      lines.forEach((line, i) => expect(line.length / lineSeconds(`${name}-${i}`), line).toBeLessThan(21));
    }
  });

  it('goes dark with the power', () => {
    const states: string[] = [];
    run.apartment.tv.onScreen = (_text, state) => states.push(state);
    wait(0.1);
    run.apartment.cutPower();
    wait(0.1);
    expect(states).toEqual(['on', 'off']);
    expect(run.apartment.tv.use()).toEqual({ say: en.noPower });
  });
});

describe("Nadia's call", () => {
  const choose = () => { run.story.readPhone(); run.story.answer('leave'); };

  it('comes only after saying that you are coming', () => {
    run.story.readPhone(); run.story.answer('stay');
    wait(12);
    expect(run.call.phase).toBe('none');
  }, 15_000);

  it('rings, is answered, says every line once in order, then the list arrives', () => {
    choose();
    wait(CALL.afterAnswer + 0.2);
    expect(run.call.phase).toBe('ringing');
    expect(run.call.speaking).toBeNull();
    run.call.answer();
    wait(CALL.toEar + 0.1);
    const heard: string[] = [];
    for (let t = 0; t < CALL_SECONDS + 1 && run.call.active; t += 0.1) { run.call.update(0.1); const text = run.call.speaking?.text; if (text && text !== heard.at(-1)) heard.push(text); }
    expect(heard).toEqual(en.call.lines);
    expect(run.call.phase).toBe('ended');
    expect(run.story.state.calledAt).not.toBeNull();
    run.clock.advanceMinutes(4); wait(0.05);
    expect(run.story.inbox.at(-1)!.id).toBe('leaveReply');
    wait(3);
    expect(run.call.phase).toBe('none');
    expect(run.call.expected).toBe(false);
  }, 20_000);

  it('tries again when nobody answers, and after loading a save', () => {
    choose();
    const ring = () => { for (let t = 0; t < 120 && run.call.phase !== 'ringing'; t++) run.call.update(1); return run.call.phase; };
    expect(ring()).toBe('ringing');
    run.call.update(CALL.rings + 1);
    expect(run.call.phase).toBe('none');
    expect(ring()).toBe('ringing');
    const back = load(run.save(LOOK));
    back.call.update(CALL.afterAnswer + 1);
    expect(back.call.phase).toBe('ringing');
  });

  it('can be ended early, and stops for good with the network', () => {
    choose();
    run.call.update(9); run.call.answer(); run.call.update(3); run.call.update(0.1);
    run.call.hangUp();
    expect(run.call.phase).toBe('ended');
    run.story.state.calledAt = null;
    until(7, 12);
    run.call.update(5); run.call.update(60);
    expect(run.call.phase).toBe('none');
  });
});

describe('saving the story', () => {
  /** There were no shops yet, so nothing lay in them. */
  const beforeShops = <T extends { belongings: { stores: Record<string, unknown[]> } }>(save: T): T => ({ ...save, belongings: { ...save.belongings, stores: Object.fromEntries(Object.entries(save.belongings.stores).filter(([id]) => !/^(grocery|pharmacy|teo|car|boot|luggage|lobby)-/.test(id))) } });
  it('keeps messages, answer, goals and television', () => {
    run.story.readPhone(); run.story.answer('leave'); run.sip();
    thing('tv').use(run.player);
    run.clock.advanceMinutes(5); wait(0.05);
    const back = load(run.save(LOOK));
    expect(back.save(LOOK)).toEqual(run.save(LOOK));
    expect(back.story.goal).toBe(run.story.goal);
    expect(back.apartment.tv.on).toBe(false);
    let rang = 0;
    back.bus.on('phone:message', () => rang++);
    back.update(1 / 60, { side: 0, forward: 0, run: false, crouch: false }, 0, 0);
    expect(rang).toBe(0);
  });

  it('opens saves from version 0.7, without starting the introduction over', () => {
    const { story: _story, ...old } = run.save(LOOK);
    const back = load({ ...beforeShops(old), version: 1 });
    expect(back.story.goal).toBeNull();
    expect(back.story.unread).toBe(4);
    expect(back.save(LOOK).version).toBe(SAVE_VERSION);
  });

  it('opens saves from the first version of the opening', () => {
    run.story.readPhone(); run.story.answer('stay');
    const now = run.save(LOOK), { calledAt: _c, phone: _p, ...story } = now.story;
    const back = load({ ...beforeShops(now), version: 2, story, things: { ...now.things, phone: 0 } });
    expect(back.story.state).toEqual({ ...now.story, calledAt: null, phone: true });
  });

  it('someone new gets no introduction', () => {
    run.succeed();
    wait(0.05);
    expect(run.story.goal).toBeNull();
    expect(run.story.state.phone).toBe(false);
    expect(run.story.unread).toBe(0);
  });
});
