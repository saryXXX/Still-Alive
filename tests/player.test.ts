import { beforeAll, describe, expect, it } from 'vitest';
import { MOVEMENT } from '../src/balance/movement';
import { FIXED_STEP, GameLoop } from '../src/core/GameLoop';
import { LAYER, Physics, type Vec3 } from '../src/physics/Physics';
import { NO_INPUT, PlayerController, type MoveInput } from '../src/player/PlayerController';

beforeAll(() => Physics.load());

const FORWARD: MoveInput = { ...NO_INPUT, forward: 1 };

/** An open floor plus any extra boxes. Forward is negative Z. */
function room(boxes: [Vec3, Vec3][] = [], start: Vec3 = [0, 0, 0]) {
  const physics = new Physics();
  physics.addBox([-20, -1, -20], [20, 0, 20], LAYER.walk);
  for (const [min, max] of boxes) physics.addBox(min, max, LAYER.walk);
  const player = new PlayerController(physics, start);
  const walk = (seconds: number, input: MoveInput = FORWARD, yaw = 0) => {
    for (let i = 0; i < Math.round(seconds / FIXED_STEP); i++) {
      physics.step(FIXED_STEP);
      player.update(input, yaw, FIXED_STEP);
    }
  };
  return { physics, player, walk };
}

describe('PlayerController', () => {
  it('stands still on the floor without input', () => {
    const { player, walk } = room();
    walk(3, NO_INPUT);
    expect(Math.hypot(player.position.x, player.position.z)).toBeLessThan(0.001);
    expect(Math.abs(player.position.y)).toBeLessThan(0.05);
  });

  it('reaches walking, running and crouching speed, and diagonals are not faster', () => {
    const speedOf = (input: MoveInput) => { const r = room(); r.walk(1, input); return r.player.speed; };
    expect(speedOf(FORWARD)).toBeCloseTo(MOVEMENT.walk, 1);
    expect(speedOf({ ...FORWARD, run: true })).toBeCloseTo(MOVEMENT.run, 1);
    expect(speedOf({ ...FORWARD, crouch: true })).toBeCloseTo(MOVEMENT.crouch, 1);
    expect(speedOf({ ...FORWARD, side: 1 })).toBeCloseTo(MOVEMENT.walk, 1);
  });

  it('never stutters on an empty floor, and the eyes stay level', () => {
    let frames = 0, dropped = 0, shake = 0;
    for (const run of [false, true]) for (let yaw = 0; yaw < 6.2; yaw += 0.6) {
      const { player, walk } = room(), wanted = run ? MOVEMENT.run : MOVEMENT.walk, input = { ...FORWARD, run };
      walk(0.8, input, yaw);
      let last = player.position.y + player.eyeHeight;
      for (let i = 0; i < 200; i++) {
        walk(FIXED_STEP, input, yaw);
        const eyes = player.position.y + player.eyeHeight;
        shake = Math.max(shake, Math.abs(eyes - last));
        last = eyes;
        frames++;
        if (player.speed < wanted * 0.95) dropped++;
      }
    }
    expect(dropped / frames).toBeLessThan(0.002);
    expect(shake).toBeLessThan(0.004);
  });

  it('changes direction with the eyes, without sliding on', () => {
    const { player, walk } = room();
    walk(1);
    walk(FIXED_STEP, FORWARD, Math.PI / 2);
    expect(player.moving.x).toBeLessThan(-MOVEMENT.walk * 0.95);
    expect(Math.abs(player.moving.z)).toBeLessThan(0.02);
  });

  it('turns with yaw', () => {
    const { player, walk } = room();
    walk(1, FORWARD, Math.PI / 2);
    expect(player.position.x).toBeLessThan(-1.5);
    expect(Math.abs(player.position.z)).toBeLessThan(0.01);
  });

  it('covers the same distance at 30, 60 and 144 FPS', () => {
    const distance = (fps: number) => {
      const { physics, player } = room();
      const loop = new GameLoop((step) => { physics.step(step); player.update(FORWARD, 0, step); }, () => {});
      for (let i = 0; i < fps * 2; i++) loop.advance(1 / fps);
      return -player.position.z;
    };
    const [a, b, c] = [30, 60, 144].map(distance) as [number, number, number];
    expect(Math.max(a, b, c) - Math.min(a, b, c)).toBeLessThan(0.07);
  });

  it('cannot run through a thin wall, straight on or at any angle', () => {
    for (let angle = -1.2; angle <= 1.2; angle += 0.2) {
      const { player, walk } = room([[[-20, 0, -2.05], [20, 3, -2]]]);
      walk(4, { ...FORWARD, run: true }, angle);
      expect(player.position.z).toBeGreaterThan(-2 + MOVEMENT.radius - 0.01);
    }
  });

  it('slides past a rounded edge instead of getting caught on it', () => {
    // A door that stands a little open, met from many sides.
    let caught = 0;
    for (let i = 0; i < 24; i++) {
      const { player, walk } = room([[[-0.02, 0, -2.5], [0.02, 2, -1.6]]], [-1 + i * 0.01, 0, -1.45 + i * 0.012]);
      walk(3, FORWARD, -Math.PI / 2);
      if (player.position.x < 0.5) caught++;
    }
    expect(caught).toBe(0);
  });

  it('slides along walls and gets back out of a corner', () => {
    const { player, walk } = room([[[-20, 0, -2.1], [20, 3, -2]], [[2, 0, -20], [2.1, 3, 20]]]);
    walk(4, { ...FORWARD, run: true }, -Math.PI / 4);
    expect(player.position.x).toBeGreaterThan(1.6);
    walk(1, FORWARD, Math.PI * 0.75);
    expect(player.position.x).toBeLessThan(1);
  });

  it('climbs and descends stairs, with the camera staying smooth', () => {
    const steps = Array.from({ length: 8 }, (_, i): [Vec3, Vec3] => [[-1, 0, -1.3 - i * 0.28], [1, 0.18 * (i + 1), -1 - i * 0.28]]);
    const { physics, player } = room([...steps, [[-1, 0, -8], [1, 1.44, -3.2]]]);
    let eye = player.position.y + player.eyeHeight;
    let jump = 0;
    const go = (yaw: number, seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) {
        physics.step(FIXED_STEP);
        player.update(FORWARD, yaw, FIXED_STEP);
        const now = player.position.y + player.eyeHeight;
        jump = Math.max(jump, Math.abs(now - eye));
        eye = now;
      }
    };
    go(0, 3);
    expect(player.position.y).toBeGreaterThan(1.4);
    go(Math.PI, 3.5);
    expect(player.position.y).toBeLessThan(0.05);
    expect(jump).toBeLessThan(0.06);
  });

  it('does not climb a table', () => {
    const { player, walk } = room([[[-1, 0, -3], [1, 0.75, -1]]]);
    walk(3);
    expect(player.position.y).toBeLessThan(0.05);
    expect(player.position.z).toBeGreaterThan(-0.8);
  });

  it('crouches under a low ceiling and cannot stand up there', () => {
    const { player, walk } = room([[[-2, 1.2, -4], [2, 3, -1]]]);
    walk(2);
    expect(player.position.z).toBeGreaterThan(-0.8);
    walk(3, { ...FORWARD, crouch: true });
    expect(player.position.z).toBeLessThan(-1.5);
    walk(0.2, NO_INPUT);
    expect(player.crouching).toBe(true);
    walk(4, FORWARD);
    expect(player.crouching).toBe(false);
    expect(player.position.z).toBeLessThan(-4);
  });

  describe('jumping', () => {
    const JUMP: MoveInput = { ...NO_INPUT, jump: true };
    /** Highest point of the feet, and seconds in the air. */
    const leap = (one: ReturnType<typeof room>, input: MoveInput, seconds = 1.2, yaw = 0) => {
      let top = -9, air = 0;
      for (let i = 0; i < seconds * 60; i++) { one.walk(FIXED_STEP, input, yaw); top = Math.max(top, one.player.position.y); if (one.player.airborne) air += FIXED_STEP; }
      return { top, air };
    };

    it('lifts the feet as high as intended, once for each press', () => {
      const one = room();
      one.walk(0.3, NO_INPUT);
      const from = one.player.position.y, { top, air } = leap(one, JUMP, 3);
      expect(top - from).toBeGreaterThan(MOVEMENT.jump.height * 0.9);
      expect(top - from).toBeLessThan(MOVEMENT.jump.height * 1.08);
      expect(air).toBeGreaterThan(0.55);
      expect(air).toBeLessThan(0.75);
      expect(one.player.airborne).toBe(false);
      one.walk(0.1, NO_INPUT);
      expect(leap(one, JUMP).air).toBeGreaterThan(0.5);
    });

    it('moves the eyes along, without any jolt', () => {
      const one = room();
      one.walk(0.3, NO_INPUT);
      let last = one.player.position.y + one.player.eyeHeight, jolt = 0, high = 0, speed = 0;
      const from = last;
      for (let i = 0; i < 90; i++) {
        one.walk(FIXED_STEP, JUMP);
        const eyes = one.player.position.y + one.player.eyeHeight, now = eyes - last;
        if (i) jolt = Math.max(jolt, Math.abs(now - speed));
        speed = now; last = eyes; high = Math.max(high, eyes - from);
      }
      expect(high).toBeGreaterThan(0.35);
      expect(jolt).toBeLessThan(0.07);
      one.walk(1, NO_INPUT);
      expect(one.player.position.y + one.player.eyeHeight).toBeCloseTo(from, 2);
    });

    /** Tries for a while to get onto a wide block in front, then stands still. */
    const onto = (high: number, deep = 18, extra: [Vec3, Vec3][] = []) => {
      const one = room([[[-3, 0, -1.5 - deep], [3, high, -1.5]], ...extra]);
      one.walk(0.2, NO_INPUT);
      for (let i = 0; i < 6 && one.player.position.y < high - 0.03; i++) { one.walk(0.3, { ...FORWARD, jump: true }); one.walk(0.12, NO_INPUT); one.walk(0.9, NO_INPUT); }
      return one;
    };

    it('climbs onto a suitcase, a counter and the roof of a car, but not onto a van or a wall', () => {
      for (const high of [0.36, 0.5, 0.65, 0.75, 0.9, 1.15, 1.42]) expect(onto(high).player.position.y, String(high)).toBeCloseTo(high, 1);
      for (const high of [1.62, 1.9, 2.4]) expect(onto(high).player.position.y, String(high)).toBeLessThan(0.05);
    });

    it('needs room to stand on top: no railing, and nothing under a low ceiling', () => {
      expect(onto(1.05, 0.06).player.position.y).toBeLessThan(0.05);
      expect(onto(0.7, 0.24).player.position.y).toBeCloseTo(0.7, 1);
      expect(onto(0.9, 18, [[[-3, 2, -20], [3, 2.4, -1.5]]]).player.position.y).toBeLessThan(0.05);
    });

    it('takes a moment to climb, moves the eyes without a jolt, and a jump from a high place does not make the arms longer', () => {
      const one = room([[[-3, 0, -20], [3, 1.4, -1.2]]]);
      one.walk(0.6);
      let last = one.player.position.y + one.player.eyeHeight, jolt = 0, busy = 0;
      for (let i = 0; i < 120; i++) {
        one.walk(FIXED_STEP, i < 4 ? { ...FORWARD, jump: true } : NO_INPUT);
        const eyes = one.player.position.y + one.player.eyeHeight;
        jolt = Math.max(jolt, Math.abs(eyes - last)); last = eyes;
        if (one.player.climbing) busy += FIXED_STEP;
      }
      expect(one.player.position.y).toBeCloseTo(1.4, 1);
      expect(busy).toBeGreaterThan(0.6);
      expect(busy).toBeLessThan(1.4);
      expect(jolt).toBeLessThan(0.09);
      // Jumping first and grabbing in the air reaches no higher.
      const high = room([[[-3, 0, -20], [3, 1.7, -1.2]]]);
      for (let i = 0; i < 6; i++) { high.walk(0.5, { ...FORWARD, run: true, jump: true }); high.walk(0.5, NO_INPUT); }
      expect(high.player.position.y).toBeLessThan(0.05);
    });

    it('stops at a ceiling, and not while crouching', () => {
      const low = room([[[-2, 1.9, -2], [2, 2.2, 2]]]);
      low.walk(0.3, NO_INPUT);
      expect(leap(low, JUMP).top).toBeLessThan(0.17);
      const down = room();
      down.walk(0.3, { ...NO_INPUT, crouch: true });
      expect(leap(down, { ...JUMP, crouch: true }).air).toBe(0);
    });

    it('carries on in the direction of the run', () => {
      const one = room();
      one.walk(1, { ...FORWARD, run: true });
      const from = one.player.position.z;
      one.walk(FIXED_STEP, { ...FORWARD, run: true, jump: true });
      while (one.player.airborne) one.walk(FIXED_STEP, NO_INPUT);
      expect(from - one.player.position.z).toBeGreaterThan(1);
    });
  });
});
