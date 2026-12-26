import { expect, it } from 'vitest';
import { KINDS, type GraspName, type Surface } from '../src/world/meals/grasps';
import { MORSELS } from '../src/world/meals/bites';
import { grasp } from '../src/world/meals/Hand';
import { LIMITS, Skeleton, readHand, times, type Pose } from '../src/world/meals/skeleton';
import { handFile } from './handFile';

const data = readHand(handFile()), skeleton = new Skeleton(data), count = data.position.length / 3;
/** Outer joints of the four fingers and the thumb. */
const ENDS = [8, 13, 18, 23, 3];

/** Every point of the skin in this pose: how far it is from the held thing, in millimetres. */
function touch({ at, turn, bend }: Pose, surface: Surface) {
  const [x, y, z, w] = turn as [number, number, number, number];
  const place = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, ...at, 1];
  const moved = skeleton.joints(bend).map((joint, i) => times(times(place, joint), skeleton.undone[i]!));
  let deepest = 0;
  const gaps = ENDS.map(() => Infinity);
  for (let i = 0; i < count; i++) {
    if (data.position[i * 3 + 1]! > 0.08) continue;
    const p = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const share = data.weight[i * 4 + k]! / 255, m = moved[data.joint[i * 4 + k]!]!;
      for (let c = 0; c < 3; c++) p[c]! += share * (m[c]! * data.position[i * 3]! + m[4 + c]! * data.position[i * 3 + 1]! + m[8 + c]! * data.position[i * 3 + 2]! + m[12 + c]!);
    }
    const away = surface(p[0]!, p[1]!, p[2]!) * 1000, end = ENDS.indexOf(data.joint[i * 4]!);
    deepest = Math.min(deepest, away);
    if (end >= 0) gaps[end] = Math.min(gaps[end]!, away);
  }
  return { deepest, gaps };
}

it('the packed hand is whole: every point follows its joints completely', () => {
  expect(data.parents).toHaveLength(26);
  for (let i = 0; i < count; i++) expect(data.weight.subarray(i * 4, i * 4 + 4).reduce((a, b) => a + b, 0)).toBe(255);
  expect(Math.max(...data.index)).toBeLessThan(count);
});

it('no joint bends further than a hand can', () => {
  for (const name of Object.keys(KINDS) as GraspName[]) for (const size of KINDS[name].sizes) grasp(name, size).bend.forEach((angle, i) => {
    expect(angle, `${name} ${size}, angle ${i}`).toBeGreaterThan(LIMITS[i]![0] - 0.06);
    expect(angle, `${name} ${size}, angle ${i}`).toBeLessThan(LIMITS[i]![1] + 0.06);
  });
});

it('every food that is pinched has a grip of its own size', () => {
  for (const [food, { hold }] of Object.entries(MORSELS)) if ('pinch' in hold) expect(KINDS.pinch.sizes, food).toContain(hold.pinch);
});

it('fingers touch what they hold and do not sink into it, for the sizes in between too', () => {
  const report: string[] = [];
  for (const name of Object.keys(KINDS) as GraspName[]) {
    const kind = KINDS[name], { sizes } = kind;
    if (kind(sizes[0]!).free) continue;
    for (const size of [...sizes, ...(name === 'phone' || name === 'pinch' ? [] : sizes.slice(1).map((s, i) => (s + sizes[i]!) / 2))]) {
      const { surface, touch: wanted } = kind(size) as ReturnType<typeof kind> & { touch: { pads: readonly number[] } };
      const { deepest, gaps } = touch(grasp(name, size), surface);
      if (deepest < -2.6) report.push(`${name} ${size}: ${deepest.toFixed(1)} mm inside`);
      gaps.forEach((gap, f) => { if (wanted.pads[f] && gap > 1) report.push(`${name} ${size}: finger ${f} ${gap.toFixed(1)} mm away`); });
    }
  }
  expect(report).toEqual([]);
});
