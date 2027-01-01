import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { unzip } from '../src/core/download';
import { JOINTS, readMoves, restOf } from '../src/people/bodies';
import { bendLegs, bow, groundOf, makePose, poseOf, stand, undoOf, type Motion } from '../src/people/pose';
import type { Boot } from '../src/world/apartment/interactables';
import { LATER_HOLES, WEST_HOUSE } from '../src/world/district/layout';
import { PRY, pryAt } from '../src/world/meals/pry';
import { run } from './apartmentHelpers';
import { readFileSync } from './handFile';

const still: Motion = { speed: 0, walked: 0, weak: 0.05, sit: 0, ask: 0, search: 0, cough: 0, speak: 0, sinceCough: 99, look: 0, nod: 0, time: 0 };
beforeAll(async () => { readMoves(await unzip(readFileSync('public/world/people.moves'))); });

describe('a crouching body', () => {
  it('bends the back, so that both legs keep a thigh and a calf', () => {
    const rest = restOf('m3'), world = stand(poseOf(still, 'm', makePose()), rest, still, groundOf(undoOf(rest)));
    const at = (name: string) => new THREE.Vector3().setFromMatrixPosition(world[JOINTS.indexOf(name)]!);
    const head = at('Head'), low = 0.71, bent = bow(world, 0.95);
    expect(bent.down).toBeGreaterThan(0.15);
    expect(bent.ahead).toBeGreaterThan(0.25);
    bendLegs(world, low - bent.down, 1, 0, undefined, bent.ahead * 0.62);
    // The eyes come down exactly as far as the player does.
    expect(head.y - at('Head').y).toBeCloseTo(low, 1);
    for (const side of ['L', 'R']) {
      const hip = at(`${side}_Thigh`), knee = at(`${side}_Calf`), foot = at(`${side}_Foot`);
      expect(THREE.MathUtils.radToDeg(hip.clone().sub(knee).angleTo(foot.clone().sub(knee)))).toBeGreaterThan(45);
      expect(knee.z).toBeLessThan(hip.z);
    }
  });
});

describe('the boots of parked cars', () => {
  interface Parked { boot: Boot }
  const parked = () => Object.values(run.district).flatMap((site) => (site as { parked?: Parked[] } | null)?.parked ?? []);
  const look = (boot: Boot, aside: number, back: number, pitch: number) => {
    const { at, turn, lip } = boot.place, z = lip[2] - back, yaw = turn;
    const from = [at[0] + Math.sin(turn) * z + Math.cos(turn) * aside, at[1] + 1.64, at[2] + Math.cos(turn) * z - Math.sin(turn) * aside] as const;
    return (run.physics.look([...from], [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], 1.9)?.owner as { thing?: unknown } | undefined)?.thing;
  };
  it('are found from behind, shut and open, over their whole width', () => {
    const all = parked();
    expect(all.length).toBeGreaterThan(5);
    for (const { boot } of all) {
      const before = boot.state;
      for (const open of [0, 1]) {
        boot.state = open;
        run.physics.step(1 / 60);
        for (const aside of [-0.4, 0, 0.4]) for (const pitch of [-1, -0.8]) expect(look(boot, aside, 0.6, pitch), `${boot.id} ${open} ${aside} ${pitch}`).toBe(boot);
      }
      boot.state = before;
      run.physics.step(1 / 60);
      // From beside the rear wheel there is only the body of the car.
      const { at, turn, lip } = boot.place, z = lip[2] + 0.45;
      for (const side of [-1, 1]) for (const up of [0.5, 0.75]) {
        const from = [at[0] + Math.sin(turn) * z + Math.cos(turn) * side * 1.6, at[1] + up, at[2] + Math.cos(turn) * z - Math.sin(turn) * side * 1.6] as [number, number, number];
        expect((run.physics.look(from, [-Math.cos(turn) * side, 0, Math.sin(turn) * side], 1.9)?.owner as { thing?: unknown } | undefined)?.thing, `${boot.id} side ${side} ${up}`).not.toBe(boot);
      }
    }
    run.physics.step(1 / 60);
  });
});

describe('tearing a boot open', () => {
  it('presses the car down and lets it jump when the lock gives', () => {
    expect(pryAt(2.3).rock).toBeLessThan(-0.01);
    const after = Array.from({ length: 40 }, (_, i) => pryAt(PRY.burst + i / 60).rock);
    expect(Math.max(...after)).toBeGreaterThan(0.002);
    expect(Math.abs(pryAt(PRY.seconds).rock)).toBeLessThan(0.002);
  });
});

it('keeps the side wall of the corner house by the courtyard', () => {
  const x = WEST_HOUSE.x[0];
  for (const [from, to] of LATER_HOLES['s:0:0']!) for (const z of [-39.2, -40]) expect(x > from[0] && x < to[0] && 2 > from[1] && 2 < to[1] && z > from[2] && z < to[2]).toBe(false);
});
