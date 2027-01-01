import { describe, expect, it } from 'vitest';
import { FIXED_STEP } from '../src/core/GameLoop';
import { NO_INPUT } from '../src/player/PlayerController';
import { districtAt } from '../src/geo/places';
import { HOME, STOREY } from '../src/world/district/layout';
import { lookAt, run, wait, walkTo } from './apartmentHelpers';

const open = (id: string) => { const one = run.thing(id)! as unknown as { open: boolean }; if (!one.open) run.thing(id)!.use(run.player); wait(1.2); };
/** Ways in apartment coordinates. */
const go = (...points: [number, number][]) => { for (const [x, z] of points) expect(walkTo(x, z, false, 30), `${x}, ${z} from ${run.at.map((v) => v.toFixed(2)).join(' ')}`).toBe(true); };
const outside = (x: number, z: number): [number, number] => [x - HOME[0], z - HOME[2]];
const DOWN: [number, number][] = [[12.3, 5.15], [15.9, 5.15], [15.9, 7.05], [12.3, 7.05]];
const place = (x: number, y: number, z: number) => run.player.stand([x + HOME[0], y + HOME[1] + 0.02, z + HOME[2]]);
const floor = () => Math.round(run.at[1] / STOREY);

function toLanding(): void { place(9.6, 0, 5.02); open('front-door'); go([10.0, 4.95], [11.5, 5.05]); }
function toLobby(): void { toLanding(); for (let i = 0; i < 9; i++) { go(...DOWN); if (i < 8) go([12.15, 6.6], [12.15, 5.3]); } }

describe('the way out', () => {
  it('leads from the bed to the street on foot, down nine floors, and back up', () => {
    toLobby();
    go([11.6, 6.6]);
    expect(run.at[1]).toBeCloseTo(-9 * STOREY, 1);
    go([11.5, 6.5], [11.5, 1.2]);
    open('house-door');
    go([11.55, 0.3], [11.55, -1.5]);
    expect(run.here).toBe('street');
    go([11.55, 1.2], [11.5, 5.6]);
    expect(run.here).toBe('stairs');
    for (let i = 0; i < 9; i++) { go([12.15, 7.05], ...[...DOWN].reverse().slice(1)); if (i < 8) go([12.15, 5.3]); }
    expect(floor()).toBe(0);
    go([11.4, 5.05], [9.6, 5.05]);
    expect(run.here).toBe('hall');
  }, 120_000);

  it('lets the player back in after shutting the front door from outside', () => {
    toLanding();
    const door = run.thing('front-door') as unknown as { open: boolean };
    run.use(run.thing('front-door')!);
    wait(1.2);
    expect(door.open).toBe(false);
    for (const [x, z] of [[11.4, 5.08], [11.8, 5.6], [11.5, 4.75]] as const) for (const [y, at] of [[1.0, 4.76], [1.5, 5.1], [0.5, 5.2]] as const) {
      place(x, 0, z); wait(0.2);
      expect(lookAt(10.49, y, at), `${x} ${z} ${y}`).toBe('front-door');
    }
    run.use();
    wait(1.2);
    expect(door.open).toBe(true);
    go([11.4, 5.05], [9.6, 5.05]);
    expect(run.here).toBe('hall');
  });

  it('cannot be left by jumping, neither the stairs nor the street', () => {
    const hop = (seconds: number, yaw: number, check: () => void) => { for (let i = 0; i < seconds * 60; i++) { run.needs.stamina = 1; run.needs.winded = false; run.update(FIXED_STEP, { ...NO_INPUT, forward: 1, run: true, jump: i % 8 < 4 }, yaw + Math.sin(i / 40) * 0.7, 0); if (i % 10 === 0) check(); } };
    toLanding();
    run.use(run.thing('front-door')!); wait(1);
    for (let i = 0; i < 24; i++) hop(2.5, i * 1.9, () => expect(run.here, run.at.join(' ')).toBe('stairs'));
    for (const [x, z] of [[-19, -2], [-19, -13], [-19, -26], [21, -2], [21, -13], [21, -25], [-3, -30], [4, -30], [0, -30]] as const) for (let i = 0; i < 6; i++) {
      run.player.stand([x, 0.3, z]);
      hop(3, i * 1.05, () => {
        const { x: X, y, z: Z } = run.player.position;
        expect(X, `${X} ${y} ${Z}`).toBeGreaterThan(-20.6); expect(X, `${X} ${y} ${Z}`).toBeLessThan(22.6); expect(Z, `${X} ${y} ${Z}`).toBeGreaterThan(-32); expect(y, `${X} ${y} ${Z}`).toBeGreaterThan(-0.1); expect(y).toBeLessThan(2.6);
      });
    }
  }, 120_000);

  it('lets the player climb onto luggage and every car within the barriers, and nobody gets over the barriers from there', () => {
    run.needs.renew();
    /** Walks at a point from one side, jumping again and again, and says how high the feet got. */
    const climb = (x: number, z: number, from: number, far: number, seconds: number) => {
      run.player.stand([x + Math.sin(from) * far, 0.2, z + Math.cos(from) * far]);
      let top = 0;
      for (let i = 0; i < seconds * 60; i++) {
        run.needs.stamina = 1; run.needs.winded = false;
        const { x: X, z: Z } = run.player.position, away = Math.hypot(x - X, z - Z);
        run.update(FIXED_STEP, { ...NO_INPUT, forward: away > 0.25 ? 1 : 0, jump: i % 40 < 6 }, Math.atan2(X - x, Z - z), 0);
        if (!run.player.airborne && !run.player.climbing) top = Math.max(top, run.player.position.y);
      }
      return top;
    };
    for (const [name, x, z, high] of [
      ['estate', -14.2, -5.9, 1.34], ['hatch', -6.9, -6.6, 1.4], ['saloon', -3.4, -16.6, 1.27], ['sport', 0.4, -19.3, 1.35], ['limousine', 15.6, -22.7, 1.39], ['coupe', 5.6, -26.1, 1.39], ['covered car', 17.4, -6, 1.38],
      ['suitcase', 1.9, -13.2, 0.4], ['crate', -7.9, -0.9, 0.3],
    ] as const) expect(Math.max(...[0.4, 2.2].map((a) => climb(x, z, a, 2.6, 5))), name).toBeGreaterThan(high - 0.06);
    // A van is too high from the ground, but its bonnet leads up there.
    expect(Math.max(...[0.2, 3.3, -1.3].map((a) => climb(4.1, -6.9, a, 1.9, 4)))).toBeGreaterThan(1.15);
    // From the roofs next to the barriers, in all directions.
    for (const [x, y, z] of [[17.4, 1.5, -6], [-16.6, 1.5, -22.9], [15.6, 1.5, -22.7], [5.6, 1.5, -26.1], [-14.2, 1.5, -5.9], [6.2, 2.1, -7.4]] as const) for (let i = 0; i < 6; i++) {
      run.player.stand([x, y, z]);
      for (let k = 0; k < 200; k++) {
        run.needs.stamina = 1; run.needs.winded = false;
        run.update(FIXED_STEP, { ...NO_INPUT, forward: 1, run: true, jump: k % 12 < 8 }, i * 1.05, 0);
        const { x: X, y: Y, z: Z } = run.player.position;
        expect(X > -20.6 && X < 22.6 && Z > -32 && Z < 0.2 && Y > -0.1 && Y < 3.3, `${X} ${Y} ${Z}`).toBe(true);
      }
    }
  }, 90_000);

  it('never lets anyone fall or climb out of the stairwell', () => {
    toLanding();
    for (let i = 0; i < 40; i++) {
      const yaw = i * 1.9;
      for (let k = 0; k < 90; k++) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1, run: true, jump: i % 2 === 1 && k % 20 < 10 }, yaw + k * 0.01, 0);
      expect(['stairs', 'hall', 'living', 'kitchen'], run.at.join(' ')).toContain(run.here);
      expect(run.at[1]).toBeGreaterThan(-9 * STOREY - 0.1);
    }
  }, 60_000);

  it('lets somebody stand still on the stairs, at any step and after walking', () => {
    toLanding();
    go([12.4, 5.15]);
    for (const seconds of [0.5, 0.4, 0.3]) {
      for (let i = 0; i < seconds * 60; i++) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1 }, -Math.PI / 2, 0);
      for (let i = 0; i < 40; i++) run.update(FIXED_STEP, NO_INPUT, 0, 0);
      const { x, y, z } = run.player.position;
      expect(run.at[1]).toBeLessThan(-0.05);
      for (let i = 0; i < 600; i++) run.update(FIXED_STEP, NO_INPUT, 0, 0);
      expect(Math.hypot(run.player.position.x - x, run.player.position.y - y, run.player.position.z - z)).toBeLessThan(0.001);
    }
  }, 60_000);

  it('opens Teo\u2019s flat only for someone with the key behind the letterbox', () => {
    toLanding();
    go([11.6, 5.2]);
    expect(run.errand).toBeNull();
    const door = run.thing('teo-door')!;
    expect(door.use(run.player)).toEqual({ say: expect.stringContaining('key') });
    expect(run.errand).toBe('key');
    go([11.4, 6.9]);
    expect(lookAt(10.63, 1.01, 7.06)).toBe('letterbox-9a');
    expect(run.use()).toEqual({ say: expect.stringContaining('9B') });
    expect(run.errand).toBe('door');
    go([11.6, 5.4]);
    open('teo-door');
    expect(run.errand).toBeNull();
    go([11.65, 3.4]);
    expect(run.here).toBe('teo');
    open('teo-bedroom-door');
    go([12.4, 3.4], [14.0, 3.3], [15.8, 3.3]);
    expect(run.focus?.id).not.toBe('teo-door');
  }, 60_000);
});

describe('the street', () => {
  const inStreet = () => { place(...([11.55, -HOME[1] + 0.16, -1.8] as const)); wait(0.3); };

  it('reaches both shops', () => {
    inStreet();
    go(outside(1, -2.6), outside(-5.3, -2.4));
    open('grocery-door');
    go(outside(-5.3, 0.9));
    expect(run.here).toBe('grocery');
    go(outside(-6.6, 1.4), outside(-6.7, 7.5), outside(-9.7, 7.5), outside(-9.7, 7.0), outside(-9.7, 7.5), outside(-6.7, 7.5), outside(-6.6, 1.4), outside(-5.3, 0.9), outside(-5.3, -2.4));
    go(outside(1.2, -2.6), outside(11, -3.0), outside(11, -10), outside(17.1, -19), outside(12.4, -23), outside(17.1, -25.8));
    open('pharmacy-door');
    go(outside(17.1, -28));
    expect(run.here).toBe('pharmacy');
    go(outside(17.2, -30.8), outside(20.4, -31), outside(20.4, -32.6), outside(16, -33.1));
  }, 60_000);

  it('ends at the barriers, whichever way anyone runs', () => {
    inStreet();
    for (let i = 0; i < 60; i++) {
      const yaw = (i * 2.399) % 6.283;
      for (let k = 0; k < 420; k++) run.update(FIXED_STEP, { ...NO_INPUT, forward: 1 }, yaw, 0);
      const x = run.at[0] + HOME[0], z = run.at[2] + HOME[2];
      expect(run.at[1] + HOME[1], `fell at ${x} ${z}`).toBeGreaterThan(-0.05);
      expect(x > -20.5 && x < 22.5 && z > -36 && z < 10, `${x} ${z}`).toBe(true);
      expect(run.at[1] + HOME[1]).toBeLessThan(1.2);
    }
  }, 180_000);

  it('has shelves within reach, and a drop lands on the ground outside', () => {
    inStreet();
    run.belongings.stock('pockets', 'soap', 1);
    run.belongings.drop(run.belongings.pockets.stacks[0]!.uid, [0, 0, 0], 0);
    run.belongings.stock('pockets', 'soap', 1);
    const { uid } = run.belongings.pockets.stacks[0]!;
    run.drop(uid, 0, -0.9);
    const { at } = run.belongings.loose.get(uid)!;
    expect(at[1] + HOME[1]).toBeCloseTo(0.16, 1);
    expect(districtAt(at)).toBe('street');
    expect(run.district.sites.some((site) => site.things.length > 0)).toBe(true);
  });
});

