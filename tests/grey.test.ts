import { beforeAll, describe, expect, it } from 'vitest';
import { groundAt } from '../src/geo/ground';
import { WAYS, isRoad, nearest } from '../src/geo/lines';
import { Sectors, type Sector } from '../src/geo/sectors';
import { LAYER, Physics } from '../src/physics/Physics';
import { PlayerController } from '../src/player/PlayerController';
import { planOf } from '../src/worldtest/plan';
import { shapeOf } from '../src/worldtest/shapes';

/** The grey world of the loading test. */
beforeAll(() => Physics.load());
const sectors = new Sectors(1), some = [...sectors.all()].filter((_, i) => i % 23 === 0);

describe('grey sectors', () => {
  it('are the same each time they are made, and others with another seed', () => {
    const again = new Sectors(1), other = new Sectors(2);
    expect(some.map((one) => planOf(again.get(one.ix, one.iz)!))).toEqual(some.map(planOf));
    expect(some.map((one) => planOf(other.get(one.ix, one.iz)!))).not.toEqual(some.map(planOf));
  });

  it('have no house in a road, in the river or across an edge', () => {
    let houses = 0;
    for (const sector of sectors.all()) for (const { x, z, w, d } of planOf(sector).blocks) {
      houses++;
      expect(x - w / 2 >= sector.x && x + w / 2 <= sector.x + sector.size && z - d / 2 >= sector.z && z + d / 2 <= sector.z + sector.size).toBe(true);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) { const line = nearest(x + (a! * w) / 2, z + (b! * d) / 2, () => true); if (line) expect(line.off).toBeGreaterThan(line.point.line.width / 2); }
    }
    expect(houses).toBeGreaterThan(800);
  });

  it('share the height of the ground along every edge', () => {
    const heights = (sector: Sector) => shapeOf(sector, sectors.lines(sector), 'near');
    for (const [ix, iz] of [[0, 0], [-6, 0], [-12, -1], [-16, -5], [-23, 0]] as const) {
      const one = heights(sectors.get(ix, iz)!), west = heights(sectors.get(ix - 1, iz)!), south = heights(sectors.get(ix, iz + 1)!), n = one.points;
      for (let i = 0; i < n; i++) {
        expect(west.heights![(n - 1) * n + i]).toBe(one.heights![i]);
        expect(south.heights![i * n]).toBe(one.heights![i * n + n - 1]);
      }
    }
  });

  it('let the river pass below the bridge', () => {
    const sector = sectors.at(-1480, -58)!, { pieces } = shapeOf(sector, sectors.lines(sector), 'mid'), { position, colour } = pieces[0]!, road = groundAt(-1480, -58);
    const water: number[] = [];
    for (let i = 0; i < position.length / 3; i++) if (colour[i * 4] === 70 && colour[i * 4 + 2] === 112) water.push(position[i * 3 + 1]!);
    expect(water.length).toBeGreaterThan(20);
    expect(Math.max(...water)).toBeLessThan(road);
  });

  it('carry a body from one sector into the next, on level ground and in the hills', () => {
    for (const [line, from, to] of [['west-road', -40, -100], ['ranger-road', -1700, -1900]] as const) {
      const physics = new Physics(), way = WAYS.get(line)!.filter(({ x }) => x <= from && x >= to).sort((a, b) => b.x - a.x), crossed = new Set<string>();
      for (const id of new Set(way.flatMap(({ x, z }) => [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40]].map(([a, b]) => sectors.idAt(x + a!, z + b!))))) {
        const [, ix, iz] = id.split(':').map(Number), sector = sectors.get(ix!, iz!)!, shape = shapeOf(sector, sectors.lines(sector), 'near');
        physics.addGround(shape.heights!, shape.points, [sector.x, sector.z], sector.size, LAYER.walk | LAYER.touch);
      }
      const start = way[0]!, body = new PlayerController(physics, [start.x, groundAt(start.x, start.z) + 0.05, start.z]);
      let next = 1, off = 0;
      for (let i = 0; i < 60 * 220 && next < way.length; i++) {
        const { x, z } = body.position, goal = way[next]!;
        if (Math.hypot(goal.x - x, goal.z - z) < 1.5) { next++; continue; }
        physics.step(1 / 60);
        body.update({ side: 0, forward: 1, run: true, crouch: false }, Math.atan2(x - goal.x, z - goal.z), 1 / 60);
        crossed.add(sectors.idAt(body.position.x, body.position.z));
        if (i > 30) off = Math.max(off, Math.abs(body.position.y - groundAt(body.position.x, body.position.z)));
      }
      expect(next, line).toBe(way.length);
      expect(crossed.size, line).toBeGreaterThan(1);
      expect(off, line).toBeLessThan(0.35);
      physics.dispose();
    }
  });

  it('have roads as wide as they say, level from side to side', () => {
    for (const [id, points] of WAYS) if (isRoad(points[0]!.line)) for (const { x, z, rx, rz, line: { width } } of points.filter((_, i) => i % 9 === 4)) {
      const other = nearest(x, z, (line) => isRoad(line) && line.id !== id);
      if (other && other.off < 50) continue;
      expect(Math.abs(groundAt(x + (rx * width) / 2, z + (rz * width) / 2) - groundAt(x - (rx * width) / 2, z - (rz * width) / 2)), `${id} ${x} ${z}`).toBeLessThan(0.25);
    }
  });

  it('stop a body at grouped walls where single ones do', () => {
    const boxes = new Float32Array([0, -0.1, 0, 20, 0.1, 20, 4, 1.5, 0, 0.1, 1.5, 6, -4, 1.5, 0, 0.1, 1.5, 6, 0, 1.5, 4, 6, 1.5, 0.1, 0, 1.5, -4, 6, 1.5, 0.1, 1.5, 0.4, 1.5, 0.5, 0.4, 0.5]);
    const walk = (grouped: boolean) => {
      const physics = new Physics(), ends: number[][] = [];
      if (grouped) physics.addBoxes(boxes, LAYER.walk);
      else for (let i = 0; i < boxes.length; i += 6) { const [x, y, z, a, b, c] = [...boxes.subarray(i, i + 6)] as [number, number, number, number, number, number]; physics.addBox([x - a, y - b, z - c], [x + a, y + b, z + c], LAYER.walk); }
      const body = new PlayerController(physics, [0, 0.05, 0]);
      for (let turn = 0; turn < 12; turn++) {
        body.stand([0, 0.05, 0]);
        for (let i = 0; i < 150; i++) { physics.step(1 / 60); body.update({ side: 0, forward: 1, run: true, crouch: false }, (turn * Math.PI) / 6 + 0.1, 1 / 60); }
        ends.push([body.position.x, body.position.y, body.position.z]);
      }
      physics.dispose();
      return ends;
    };
    const single = walk(false), grouped = walk(true);
    for (const [i, end] of grouped.entries()) {
      expect(Math.hypot(end[0]!, end[2]!), `way ${i}`).toBeGreaterThan(0.8);
      expect(Math.max(Math.abs(end[0]!), Math.abs(end[2]!)), `way ${i}`).toBeLessThan(3.9);
      // The same distance to the wall and the same height. How fast somebody slides along a wall may differ a little.
      const other = single[i]!, wall = Math.abs(other[0]!) > Math.abs(other[2]!) ? 0 : 2;
      expect(Math.abs(end[wall]! - other[wall]!), `way ${i}, wall`).toBeLessThan(0.03);
      expect(Math.abs(end[1]! - other[1]!), `way ${i}, height`).toBeLessThan(0.01);
      expect(Math.abs(end[2 - wall]! - other[2 - wall]!), `way ${i}, along`).toBeLessThan(0.6);
    }
  });
});
