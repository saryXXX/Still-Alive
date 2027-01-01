// Follows light through the finished rooms and saves what comes back from walls, floors and furniture.
// Run it again when `tests/bounce.test.ts` says that rooms changed:
//   1. node tools/keep.mjs             (takes the files from the browser)
//   2. npm run dev, start a run, wait until the street has its pictures
//   3. in the browser console:  (await import('/tools/bake-light.js')).bake(window.game)
import * as THREE from 'three';
import { BAKED, KEPT, ROOM_BOXES, SOURCES, WAY, pointsIn, printOf } from '/src/world/bounce.ts';
import { WINDOWS } from '/src/world/apartment/materials.ts';
import { HOME, STOREY } from '/src/world/district/layout.ts';

const VOXEL = 0.05, RAYS = 1500, BOUNCES = 5, MARGIN = 0.45, SUN_SHARE = 3.4 / 11;
const breathe = () => new Promise((done) => setTimeout(done));
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

const seen = new Map();
/** Average colour of a picture, as light. */
function average(map) {
  if (!map?.image) return [1, 1, 1];
  if (seen.has(map)) return seen.get(map);
  const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(map.image, 0, 0, 32, 32);
  const d = x.getImageData(0, 0, 32, 32).data, sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 127) { n++; for (let k = 0; k < 3; k++) sum[k] += linear(d[i + k] / 255); }
  const out = sum.map((v) => (n ? v / n : 1));
  seen.set(map, out);
  return out;
}

/** The rooms as small cubes, each with a colour. */
class Cubes {
  constructor(min, max, wrap) {
    this.min = min; this.wrap = wrap;
    this.n = min.map((v, i) => Math.ceil((max[i] - v) / VOXEL - 1e-6));
    // One storey of stairs ends exactly where the next begins.
    this.size = [VOXEL, wrap ? wrap / this.n[1] : VOXEL, VOXEL];
    this.count = this.n[0] * this.n[1] * this.n[2];
    this.full = new Uint8Array(this.count); this.sum = new Float32Array(this.count * 4);
  }
  put(x, y, z, r, g, b) {
    const [nx, ny, nz] = this.n, i = Math.floor((x - this.min[0]) / this.size[0]), k = Math.floor((z - this.min[2]) / this.size[2]);
    let j = Math.floor((y - this.min[1]) / this.size[1]);
    if (this.wrap) j = ((j % ny) + ny) % ny;
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return;
    const at = (k * ny + j) * nx + i;
    this.full[at] = 1; this.sum[at * 4] += r; this.sum[at * 4 + 1] += g; this.sum[at * 4 + 2] += b; this.sum[at * 4 + 3]++;
  }
  /** Cube hit by a ray, or -1. Leaves the way it went and the side that was hit in `side` and `far`. */
  cast(x, y, z, dx, dy, dz, limit = 60) {
    const [nx, ny, nz] = this.n, [sx, sy, sz] = this.size, { full, wrap } = this;
    const px = (x - this.min[0]) / sx, py = (y - this.min[1]) / sy, pz = (z - this.min[2]) / sz;
    let i = Math.floor(px), j = Math.floor(py), k = Math.floor(pz);
    const ix = dx > 0 ? 1 : -1, iy = dy > 0 ? 1 : -1, iz = dz > 0 ? 1 : -1;
    const ex = Math.abs(sx / (dx || 1e-9)), ey = Math.abs(sy / (dy || 1e-9)), ez = Math.abs(sz / (dz || 1e-9));
    let tx = (dx > 0 ? i + 1 - px : px - i) * ex, ty = (dy > 0 ? j + 1 - py : py - j) * ey, tz = (dz > 0 ? k + 1 - pz : pz - k) * ez;
    for (;;) {
      let t;
      if (tx < ty && tx < tz) { t = tx; tx += ex; i += ix; this.side = 0; if (i < 0 || i >= nx) return -1; }
      else if (ty < tz) { t = ty; ty += ey; j += iy; this.side = 1; if (!wrap && (j < 0 || j >= ny)) return -1; }
      else { t = tz; tz += ez; k += iz; this.side = 2; if (k < 0 || k >= nz) return -1; }
      if (t > limit) return -1;
      const at = (k * ny + (wrap ? ((j % ny) + ny) % ny : j)) * nx + i;
      if (full[at]) { this.far = t; return at; }
    }
  }
}

function build(cubes, root, skip) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Matrix4();
  root.updateMatrixWorld(true);
  const mesh = (object, matrix) => {
    const { geometry, material } = object, p = geometry.getAttribute('position'), colour = material.vertexColors ? geometry.getAttribute('color') : null, index = geometry.index;
    if (!p) return;
    const base = average(material.map).map((v, i) => v * material.color.toArray()[i]), n = index ? index.count : p.count;
    for (let t = 0; t < n; t += 3) {
      const [i, j, k] = [0, 1, 2].map((v) => (index ? index.getX(t + v) : t + v));
      a.fromBufferAttribute(p, i).applyMatrix4(matrix); b.fromBufferAttribute(p, j).applyMatrix4(matrix); c.fromBufferAttribute(p, k).applyMatrix4(matrix);
      const rgb = base.map((v, x) => Math.min(0.85, v * (colour ? colour.getComponent(i, x) : 1)));
      const u = b.clone().sub(a), w = c.clone().sub(a), steps = Math.max(1, Math.ceil(Math.max(u.length(), w.length(), b.distanceTo(c)) / (VOXEL * 0.6)));
      // Pushed a little inwards, so that a wall never grows into the room.
      const inward = u.clone().cross(w).normalize().multiplyScalar(-VOXEL * 0.02);
      for (let q = 0; q <= steps; q++) for (let r = 0; r <= steps - q; r++) {
        const s = Math.min(0.999, Math.max(0.001, q / steps)), v = Math.min(0.999 - s, Math.max(0.001, r / steps));
        cubes.put(a.x + u.x * s + w.x * v + inward.x, a.y + u.y * s + w.y * v + inward.y, a.z + u.z * s + w.z * v + inward.z, ...rgb);
      }
    }
  };
  const walk = (object) => {
    if (skip.has(object)) return;
    if (object.isMesh && !object.material.transparent) {
      if (object.isInstancedMesh) for (let i = 0; i < object.count; i++) { object.getMatrixAt(i, m); mesh(object, m.clone().premultiply(object.matrixWorld)); }
      else mesh(object, object.matrixWorld);
    }
    object.children.forEach(walk);
  };
  walk(root);
}

/** Windows as { at, half, to, share } and lamps as { at }, for each name in SOURCES. */
function sourcesOf(place, site, game) {
  const { light } = site, // A little inside, clear of the pane.
    window = (i) => ({ at: light.uOpenAt.value[i].clone().addScaledVector(light.uOpenTo.value[i], 0.12).toArray(), half: light.uOpenHalf.value[i].toArray(), to: light.uOpenTo.value[i].toArray() }), lamp = (i) => ({ lamp: light.uLampAt.value[i].toArray() });
  const lit = (list) => list.filter((one) => !one.half || Math.max(...one.half) > 0);
  if (place === 'teo') return [[window(0)], [window(1)], [lamp(0)]];
  if (place.startsWith('flat')) return [[window(0)], [window(1)], [window(2)], [lamp(0)], [lamp(1)], [lamp(2)], [lamp(3)]];
  if (place === 'stairs17' || place === 'stairs4') return [[window(0)], [window(1)], [window(2)], [lamp(0)], [lamp(1)], [lamp(2)]];
  if (place === 'shed') return [[window(0)], [window(1)], [lamp(0)]];
  if (place === 'tilia') return [[window(0), window(2)], [window(1)], [0, 1, 2, 3].map(lamp)];
  if (place === 'garage') return [[window(0)], [window(1)], [window(2)], [0, 1, 2, 3].map(lamp)];
  if (place === 'stairs') return [[window(0)], [lamp(0)], [lamp(1)]];
  if (place !== 'home') return [lit([0, 1, 2].map(window)), [0, 1, 2, 3].map(lamp).filter((l) => l.lamp.some((v) => v))];
  const flat = game.run.apartment;
  return SOURCES.home.map((name) => {
    const w = name.endsWith('-window') && WINDOWS[name.split('-')[0]];
    if (w) return [{ at: [HOME[0] + (w.x[0] + w.x[1]) / 2, HOME[1] + (w.y[0] + w.y[1]) / 2, 0.02], half: [(w.x[1] - w.x[0]) / 2, (w.y[1] - w.y[0]) / 2, 0], to: [0, 0, 1], sun: true }];
    if (name === 'tv') { const [x, y, z] = flat.tv.at; return [{ lamp: [x + HOME[0], y + HOME[1], z + HOME[2] - 0.15] }]; }
    const { x, y, z } = flat.lamps.find((l) => l.lamp.id === name).lamp.light.getWorldPosition(new THREE.Vector3());
    return [{ lamp: [x, y, z] }];
  });
}

async function follow(place, site, game) {
  const boxes = ROOM_BOXES[place], repeat = place === 'stairs', sources = sourcesOf(place, site, game), S = sources.length;
  const skip = new Set(site.doors.filter(({ rooms }) => !(place === 'home' && rooms.includes('stairs'))).map(({ door }) => door.leaf));
  if (place === 'home') for (const curtain of Object.values(site.curtains)) curtain.panels.forEach((p) => skip.add(p));
  for (const known of site.items.views.values()) for (const view of known.values()) skip.add(view.group);
  const make = (list, wrap, deeper = 0, own = sources) => {
    const min = [0, 1, 2].map((i) => Math.min(...list.map((b) => b.min[i])) - MARGIN), max = [0, 1, 2].map((i) => Math.max(...list.map((b) => b.max[i])) + MARGIN);
    if (wrap) { min[1] = HOME[1] - STOREY - 0.1; max[1] = HOME[1] - 0.1; }
    min[1] -= deeper;
    const cubes = new Cubes(min, max, wrap);
    if (wrap) {
      // The highest storey that is like all others.
      const root = new THREE.Group(), copy = site.root.children.find((o) => Math.abs(o.position.y + STOREY) < 0.01);
      root.position.copy(site.root.position); root.add(copy.clone()); build(cubes, root, skip);
    } else build(cubes, site.root, skip);
    return { cubes, list, own };
  };
  // The same window or lamp one storey further down.
  const below = (part) => { const down = ([x, y, z]) => [x, y - STOREY, z]; return part.lamp ? { lamp: down(part.lamp) } : { ...part, at: down(part.at) }; };
  const groups = repeat ? [make([boxes[0]], STOREY), make([boxes[1]], 0), make([boxes[2]], 0, STOREY, sources.map((parts) => parts.flatMap((part) => [part, below(part)])))] : [make(boxes, 0)];
  const out = [], peaks = [], report = [];
  let seed = 7;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  for (const { cubes, list, own } of groups) {
    const direct = new Map(), [nx, ny] = cubes.n;
    const wrapY = (from, y) => (cubes.wrap ? y - STOREY * Math.round((y - from) / STOREY) : y);
    const clear = (x, y, z, tx, ty, tz, near) => {
      const dx = tx - x, dy = ty - y, dz = tz - z, d = Math.hypot(dx, dy, dz);
      return d <= near || cubes.cast(x, y, z, dx / d, dy / d, dz / d, d - near) < 0;
    };
    /** What each source throws straight at one side of one cube. */
    const straight = (cube, side, sign) => {
      const key = cube * 6 + side * 2 + (sign > 0 ? 1 : 0);
      let light = direct.get(key);
      if (light) return light;
      direct.set(key, light = new Float32Array(S));
      const at = [cube % nx, Math.floor(cube / nx) % ny, Math.floor(cube / nx / ny)].map((v, i) => cubes.min[i] + (v + 0.5) * cubes.size[i]);
      at[side] += sign * cubes.size[side] * 0.52;
      const [x, y, z] = at;
      own.forEach((parts, s) => {
        for (const part of parts) {
          if (part.lamp) {
            const [a, , c] = part.lamp, b = wrapY(y, part.lamp[1]), to = [a - x, b - y, c - z], d2 = to[0] ** 2 + to[1] ** 2 + to[2] ** 2, facing = (to[side] * sign) / Math.sqrt(d2);
            // The shade around a bulb lets its light through.
            if (facing > 0 && clear(x, y, z, a, b, c, 0.3)) light[s] += facing / (d2 + 0.05);
            continue;
          }
          const { half, to: face } = part, [A, , C] = part.at, B = wrapY(y, part.at[1]), N = 8, area = 4 * Math.max(half[0], half[2]) * half[1];
          for (let i = 0; i < N; i++) {
            const u = ((i % 4) + random()) / 2 - 1, v = Math.floor(i / 4) + random() - 1, a = A + half[0] * u, b = B + half[1] * v, c = C + half[2] * u;
            const way = [a - x, b - y, c - z], d2 = way[0] ** 2 + way[1] ** 2 + way[2] ** 2, d = Math.sqrt(d2), facing = (way[side] * sign) / d, leaving = -(way[0] * face[0] + way[1] * face[1] + way[2] * face[2]) / d;
            if (facing > 0 && leaving > 0 && clear(x, y, z, a, b, c, 0.02)) light[s] += (area * facing * leaving) / (d2 + 0.02) / N;
          }
          if (part.sun) {
            // The part of the sky that throws the soft shadows from the windows.
            const l = Math.hypot(2, 6.2, 10), way = [-2 / l, 6.2 / l, -10 / l], facing = way[side] * sign, t = (0.02 - z) / way[2], a = x + way[0] * t, b = y + way[1] * t;
            if (facing > 0 && t > 0 && Math.abs(a - A) < half[0] && Math.abs(b - B) < half[1] && clear(x, y, z, a, b, 0.02, 0.02)) light[s] += SUN_SHARE * facing;
          }
        }
      });
      return light;
    };

    // Air that can be reached from the middle of the rooms. Everything else is inside of furniture or walls.
    const air = new Uint8Array(cubes.count), queue = [];
    for (const { min, max } of list) for (const h of [0.45, 0.7]) for (const u of [0.35, 0.5, 0.65]) {
      const p = [min[0] + (max[0] - min[0]) * u, min[1] + (max[1] - min[1]) * h, min[2] + (max[2] - min[2]) * 0.5].map((v, i) => Math.floor((v - cubes.min[i]) / cubes.size[i]));
      const at = (p[2] * ny + p[1]) * nx + p[0];
      if (!cubes.full[at] && !air[at]) { air[at] = 1; queue.push(at); }
    }
    const nz = cubes.n[2];
    while (queue.length) {
      const at = queue.pop(), i = at % nx, j = Math.floor(at / nx) % ny, k = Math.floor(at / nx / ny);
      for (const [a, b0, c] of [[i - 1, j, k], [i + 1, j, k], [i, j - 1, k], [i, j + 1, k], [i, j, k - 1], [i, j, k + 1]]) {
        const b = cubes.wrap ? (b0 + ny) % ny : b0;
        if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
        const next = (c * ny + b) * nx + a;
        if (!cubes.full[next] && !air[next]) { air[next] = 1; queue.push(next); }
      }
    }

    for (const one of list) {
      const n = pointsIn(one), count = n[0] * n[1] * n[2], light = new Float32Array(count * S * 6), good = new Uint8Array(count);
      let lost = 0, casts = 0, since = performance.now();
      for (let p = 0; p < count; p++) {
        const cell = [p % n[0], Math.floor(p / n[0]) % n[1], Math.floor(p / n[0] / n[1])], at = cell.map((v, i) => one.min[i] + ((v + 0.5) * (one.max[i] - one.min[i])) / n[i]);
        // The nearest open air, at most half a cell away.
        const home = at.map((v, i) => Math.floor((v - cubes.min[i]) / cubes.size[i]));
        let best = null, near = 17;
        for (let k = -4; k <= 4; k++) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
          const d = i * i + j * j + k * k, b = cubes.wrap ? (home[1] + j + ny * 2) % ny : home[1] + j;
          if (d < near && air[((home[2] + k) * ny + b) * nx + home[0] + i]) { near = d; best = [i, j, k]; }
        }
        if (!best) continue;
        good[p] = 1;
        const from = near ? home.map((v, i) => cubes.min[i] + (v + best[i] + 0.5) * cubes.size[i]) : at, spin = random();
        for (let r = 0; r < RAYS; r++) {
          const up = 1 - (2 * (r + random())) / RAYS, round = 2 * Math.PI * ((r * 0.6180339887 + spin) % 1), flat = Math.sqrt(1 - up * up), first = [flat * Math.cos(round), up, flat * Math.sin(round)];
          let [x, y, z] = from, [dx, dy, dz] = first, R = 1, G = 1, B = 1;
          for (let bounce = 0; bounce < BOUNCES; bounce++) {
            const hit = cubes.cast(x, y, z, dx, dy, dz);
            if (!bounce) { casts++; if (hit < 0) lost++; }
            if (hit < 0) break;
            const { side, far } = cubes, sign = [dx, dy, dz][side] > 0 ? -1 : 1, e = straight(hit, side, sign), k = hit * 4, w = cubes.sum[k + 3];
            R *= cubes.sum[k] / w; G *= cubes.sum[k + 1] / w; B *= cubes.sum[k + 2] / w;
            for (let s = 0; s < S; s++) if (e[s] > 0) {
              const o = (p * S + s) * 6, v = e[s] / Math.PI, l = (0.24 * R + 0.62 * G + 0.14 * B) * v;
              light[o] += R * v; light[o + 1] += G * v; light[o + 2] += B * v; light[o + 3] += l * first[0]; light[o + 4] += l * first[1]; light[o + 5] += l * first[2];
            }
            x += dx * far; y += dy * far; z += dz * far;
            // On from there in any direction, more often straight away from the surface.
            const a = 2 * Math.PI * random(), q = random(), t = Math.sqrt(q), h = Math.sqrt(1 - q) * sign, g = [t * Math.cos(a), t * Math.sin(a)];
            [dx, dy, dz] = side === 0 ? [h, g[0], g[1]] : side === 1 ? [g[0], h, g[1]] : [g[0], g[1], h];
            const off = 0.002 * sign;
            if (side === 0) x += off; else if (side === 1) y += off; else z += off;
          }
        }
        if (performance.now() - since > 200) { document.title = `${place} ${one.room} ${Math.round((p / count) * 100)} %`; await breathe(); since = performance.now(); }
      }
      // Points inside of things take over what is around them.
      const open = good.reduce((a, b) => a + b, 0);
      for (let left = count - open, turn = 0; left > 0 && turn < 40; turn++) {
        const add = [];
        for (let p = 0; p < count; p++) if (!good[p]) {
          const c = [p % n[0], Math.floor(p / n[0]) % n[1], Math.floor(p / n[0] / n[1])], around = [];
          for (let i = 0; i < 3; i++) for (const d of [-1, 1]) { const q = [...c]; q[i] += d; const o = (q[2] * n[1] + q[1]) * n[0] + q[0]; if (q[i] >= 0 && q[i] < n[i] && good[o]) around.push(o); }
          if (around.length) add.push([p, around]);
        }
        for (const [p, around] of add) { for (let i = 0; i < S * 6; i++) light[p * S * 6 + i] = around.reduce((sum, o) => sum + light[o * S * 6 + i], 0) / around.length; good[p] = 1; left--; }
      }
      const rows = [], bytes = new Uint8Array(count * S * KEPT);
      for (let s = 0; s < S; s++) {
        let peak = 0;
        const value = (p, i) => (light[(p * S + s) * 6 + i] / RAYS) * Math.PI;
        for (let p = 0; p < count; p++) for (let i = 0; i < 3; i++) peak = Math.max(peak, value(p, i));
        if (peak < 1e-5) peak = 0;
        rows.push(+peak.toPrecision(5));
        for (let p = 0; p < count && peak; p++) {
          const o = (s * count + p) * KEPT, l = 0.24 * value(p, 0) + 0.62 * value(p, 1) + 0.14 * value(p, 2);
          for (let i = 0; i < 3; i++) { bytes[o + i] = Math.round(255 * Math.sqrt(value(p, i) / peak)); bytes[o + 3 + i] = 128 + Math.max(-127, Math.min(127, Math.round(((2 * value(p, 3 + i)) / Math.max(l, 1e-9) / WAY) * 127))); }
        }
      }
      peaks.push(rows); out.push(bytes);
      report.push(`${place}/${one.room}: ${count} points, ${count - open} inside things, ${((100 * lost) / casts).toFixed(1)} % of the views leave the room`);
    }
  }
  return { peaks, bytes: out, report, print: printOf(site.b.footprints) };
}

/** `only` names the places that changed. The others keep what they have. */
export async function bake(game, only = Object.keys(ROOM_BOXES), keep = 'http://127.0.0.1:5199/') {
  const { apartment, district } = game.run, info = {}, parts = [], report = [], old = only.length < Object.keys(ROOM_BOXES).length && new Uint8Array(await (await fetch('/world/bounce.light', { cache: 'no-store' })).arrayBuffer());
  let at = 0;
  for (const place of Object.keys(ROOM_BOXES)) {
    if (!only.includes(place)) {
      const size = ROOM_BOXES[place].reduce((sum, one) => sum + pointsIn(one).reduce((a, b) => a * b, 1), 0) * SOURCES[place].length * KEPT;
      info[place] = { ...BAKED[place], at }; parts.push(old.subarray(BAKED[place].at, BAKED[place].at + size)); at += size;
      continue;
    }
    const site = place === 'home' ? apartment : district.places[place], done = await follow(place, site, game);
    info[place] = { print: done.print, at, peaks: done.peaks };
    for (const bytes of done.bytes) { parts.push(bytes); at += bytes.length; }
    report.push(...done.report);
  }
  const send = (name, body) => fetch(keep + name, { method: 'POST', body: new Blob([body], { type: 'text/plain' }) });
  await send('report.txt', report.join('\n'));
  await send('bounce.light', new Blob(parts));
  await send('bounce.json', `${JSON.stringify(info)}\n`);
  return { size: at, report };
}
