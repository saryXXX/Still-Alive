// Finds how the hand holds each kind of thing, and writes src/world/meals/poses.json.
// For every pose the hand is moved and its joints are bent until the fingertips touch the thing and nothing sinks into it.
// Usage: node tools/solve-hands.mjs [names of some kinds, with commas]
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { runnerImport } from 'vite';

const { module: { Skeleton, readHand, LIMITS, THUMB, times } } = await runnerImport('./src/world/meals/skeleton.ts');
const { module: { KINDS } } = await runnerImport('./src/world/meals/grasps.ts');
const file = fs.readFileSync('public/world/hand.mesh');
const data = readHand(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)), skeleton = new Skeleton(data);
const OUT = 'src/world/meals/poses.json';

// ---------------------------------------------------------------- the surface of the hand
const count = data.position.length / 3;
const normals = (() => {
  const n = new Float32Array(count * 3), p = data.position, ix = data.index;
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const at of [a, b, c]) for (let k = 0; k < 3; k++) n[at + k] += f[k];
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
})();
const main = (i) => data.joint[i * 4];
const local = (i, j) => { const u = skeleton.undone[j], p = data.position; return [0, 1, 2].map((k) => u[k] * p[i * 3] + u[4 + k] * p[i * 3 + 1] + u[8 + k] * p[i * 3 + 2] + u[12 + k]); };
const palmar = (i, j) => { const m = data.rest[j]; return -(normals[i * 3] * m[4] + normals[i * 3 + 1] * m[5] + normals[i * 3 + 2] * m[6]); };
/** Soft places that touch things. */
const distal = [8, 13, 18, 23, 3], length = (j) => Math.hypot(...[12, 13, 14].map((k) => data.rest[j + 1][k] - data.rest[j][k]));
const patch = (j, from, until, wide) => { const list = []; for (let i = 0; i < count; i++) if (main(i) === j) { const [x, , z] = local(i, j), along = -z / length(j); if (palmar(i, j) > 0.55 && along > from && along < until && Math.abs(x) < wide) list.push(i); } return list; };
const pads = distal.map((j) => patch(j, 0.35, 1.15, 0.006)), middles = [7, 12, 17, 22, 2].map((j) => patch(j, 0.25, 0.8, 0.006)), roots = [6, 11, 16, 21].map((j) => patch(j, 0.2, 0.8, 0.007));
const palm = Array.from({ length: count }, (_, i) => i).filter((i) => { const [x, y, z] = data.position.subarray(i * 3, i * 3 + 3); return normals[i * 3] < -0.6 && y > -0.03 && y < 0.035 && z > -0.02 && z < 0.045; });
const samples = [...new Set([...Array.from({ length: Math.floor(count / 2) }, (_, i) => i * 2), ...pads.flat(), ...middles.flat(), ...roots.flat(), ...palm.filter((_, i) => i % 2 === 0)])].filter((i) => data.position[i * 3 + 1] < 0.08);
const slot = new Map(samples.map((v, i) => [v, i])), at = (list) => list.filter((v) => slot.has(v)).map((v) => slot.get(v));
const PADS = pads.map(at), MIDDLES = middles.map(at), ROOTS = roots.map(at), PALM = at(palm);
if ([...PADS, ...MIDDLES].some((list) => list.length < 4)) throw new Error(`Too few places to touch with: ${[...PADS, ...MIDDLES].map((l) => l.length)}`);

const placed = new Float32Array(samples.length * 3), facing = new Float32Array(samples.length * 3);
function rootOf(v) {
  const [x, y, z] = v.slice(3, 6), a = Math.hypot(x, y, z) || 1e-9, s = Math.sin(a / 2) / a, q = [x * s, y * s, z * s, Math.cos(a / 2)];
  return { q, m: matrix(q, v.slice(0, 3)) };
}
function matrix([x, y, z, w], [a, b, c]) {
  return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, a, b, c, 1];
}
function deform(m, bend) {
  const joints = skeleton.joints(bend).map((j) => times(m, j)), bones = joints.map((j, i) => times(j, skeleton.undone[i]));
  const p = data.position, w = data.weight, jt = data.joint;
  samples.forEach((v, i) => {
    let X = 0, Y = 0, Z = 0, A = 0, B = 0, C = 0;
    const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2], a = normals[v * 3], b = normals[v * 3 + 1], c = normals[v * 3 + 2];
    for (let k = 0; k < 4; k++) {
      const s = w[v * 4 + k] / 255;
      if (!s) continue;
      const o = bones[jt[v * 4 + k]];
      X += s * (o[0] * x + o[4] * y + o[8] * z + o[12]); Y += s * (o[1] * x + o[5] * y + o[9] * z + o[13]); Z += s * (o[2] * x + o[6] * y + o[10] * z + o[14]);
      A += s * (o[0] * a + o[4] * b + o[8] * c); B += s * (o[1] * a + o[5] * b + o[9] * c); C += s * (o[2] * a + o[6] * b + o[10] * c);
    }
    placed[i * 3] = X; placed[i * 3 + 1] = Y; placed[i * 3 + 2] = Z;
    facing[i * 3] = A; facing[i * 3 + 1] = B; facing[i * 3 + 2] = C;
  });
  return joints;
}

// ---------------------------------------------------------------- how good a pose is, in square millimetres
const MM = 1000, sq = (x) => x * x, over = (x) => (x > 0 ? x * x : 0);
const point = (j) => [j[12], j[13], j[14]];
/** Distance between two pieces of finger. */
function between(p1, q1, p2, q2) {
  const d1 = q1.map((v, k) => v - p1[k]), d2 = q2.map((v, k) => v - p2[k]), r = p1.map((v, k) => v - p2[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), n = a * e - b * b, cl = (x) => Math.max(0, Math.min(1, x));
  let s = n > 1e-12 ? cl((b * f - c * e) / n) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = cl(-c / a); } else if (t > 1) { t = 1; s = cl((b - c) / a); }
  return Math.hypot(...[0, 1, 2].map((k) => p1[k] + d1[k] * s - p2[k] - d2[k] * t));
}
const BONES = [[1, 2], [2, 3], [3, 4], ...[6, 11, 16, 21].flatMap((j) => [[j, j + 1], [j + 1, j + 2], [j + 2, j + 3]])], RADIUS = [0.011, 0.0095, 0.008, ...[1, 1.02, 0.96, 0.84].flatMap((s) => [0.0088 * s, 0.0078 * s, 0.0068 * s])];

function judge(v, kind, start, report) {
  const { m } = rootOf(v), bend = v.slice(6), joints = deform(m, bend), { surface, touch, aims } = kind;
  let cost = 0, deepest = 0;
  const away = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const d = (away[i] = surface(placed[i * 3], placed[i * 3 + 1], placed[i * 3 + 2]) * MM);
    // Skin gives way by about half a millimetre.
    cost += 0.6 * over(-d - 0.5);
    deepest = Math.min(deepest, d);
  }
  const gap = (list) => list.reduce((min, i) => Math.min(min, away[i]), Infinity);
  const gaps = PADS.map(gap);
  const flat = (list) => {
    // The soft side faces the surface.
    let sum = 0;
    for (const i of list) {
      const [x, y, z] = placed.subarray(i * 3, i * 3 + 3), e = 0.0005, g = [surface(x + e, y, z) - surface(x - e, y, z), surface(x, y + e, z) - surface(x, y - e, z), surface(x, y, z + e) - surface(x, y, z - e)], l = Math.hypot(...g) || 1;
      sum += 1 + (g[0] * facing[i * 3] + g[1] * facing[i * 3 + 1] + g[2] * facing[i * 3 + 2]) / l;
    }
    return sum / list.length;
  };
  PADS.forEach((list, f) => { const w = touch.pads[f]; if (w) cost += w * (3 * sq(gaps[f] + 0.2) + 6 * flat(list)); });
  MIDDLES.forEach((list, f) => { const w = touch.middles?.[f]; if (w) cost += w * over(gap(list)); });
  ROOTS.forEach((list, f) => { const w = touch.roots?.[f]; if (w) cost += w * over(gap(list)); });
  if (touch.palm) cost += touch.palm * over(gap(PALM));
  PADS.forEach((list, f) => {
    if (!aims?.[f]) return;
    const c = [0, 1, 2].map((k) => list.reduce((s, i) => s + placed[i * 3 + k], 0) / list.length);
    cost += (aims[f][3] ?? 0.02) * [0, 1, 2].reduce((s, k) => s + sq((c[k] - aims[f][k]) * MM), 0);
  });
  // Fingers do not pass through each other.
  let crossing = 0;
  for (let a = 0; a < BONES.length; a++) for (let b = a + 1; b < BONES.length; b++) {
    const fa = a < 3 ? -1 : Math.floor((a - 3) / 3), fb = b < 3 ? -1 : Math.floor((b - 3) / 3);
    if (fa === fb || (a < 1)) continue;
    const least = (RADIUS[a] + RADIUS[b]) * (fa === -1 ? 0.96 : 0.9), d = between(point(joints[BONES[a][0]]), point(joints[BONES[a][1]]), point(joints[BONES[b][0]]), point(joints[BONES[b][1]]));
    // Neighbours are joined at their base.
    if (fa !== -1 && (a % 3 === 0 && b % 3 === 0)) continue;
    cost += 3 * over((least - d) * MM);
    crossing = Math.max(crossing, (least - d) * MM);
  }
  if (kind.free) {
    // Closed fingers lie on the palm, not in it.
    for (const j of [5, 10, 15, 20]) for (let b = 3; b < BONES.length; b++) {
      if ((b - 3) % 3 === 0) continue;
      const d = between(point(joints[j]), point(joints[j + 1]), point(joints[BONES[b][0]]), point(joints[BONES[b][1]])), least = 0.0085 + RADIUS[b];
      cost += 3 * over((least - d) * MM);
      crossing = Math.max(crossing, (least - d) * MM);
    }
  }
  // What a hand likes to do.
  const loose = kind.free ? 0 : 1;
  if (kind.free) kind.bend.forEach((x, k) => { cost += 25 * sq(bend[k] - x); });
  for (let f = 0; f < 4; f++) {
    const [side, base, mid, tip] = bend.slice(f * 4, f * 4 + 4);
    cost += loose * (14 * sq(side - (kind.side?.[f] ?? 0)) + 9 * sq(tip - (0.12 + 0.55 * mid)) + 1.2 * sq(base - 0.5) + 0.8 * sq(mid - 0.6));
    if (f) { const before = bend.slice(f * 4 - 4, f * 4); cost += loose * (5 * sq(base - before[1] - 0.05) + 5 * sq(mid - before[2] - 0.03)); }
  }
  const t = bend.slice(THUMB), like = kind.thumb ?? [0.1, 0, 0, 0.25, 0.25];
  cost += loose * (5 * sq(t[0] - like[0]) + 5 * sq(t[1] - like[1]) + 12 * sq(t[2] - like[2]) + 4 * sq(t[3] - like[3]) + 3 * sq(t[4] - like[4]));
  LIMITS.forEach(([low, high], k) => { cost += 900 * (over(low - bend[k]) + over(bend[k] - high)); });
  for (let k = 0; k < 3; k++) cost += (kind.free ? 50 : kind.follow ? 0.1 : 0.004) * sq((v[k] - start[k]) * MM) + (kind.free ? 5000 : kind.follow ? 60 : 10) * sq(v[3 + k] - start[3 + k]);
  if (report) return { cost, deepest, gaps, crossing };
  return cost;
}

function solve(kind, begin) {
  const start = begin, v = [...begin], size = [...Array(3).fill(0.0012), ...Array(3).fill(0.012), ...Array(21).fill(0.02)], n = v.length;
  let m = new Float64Array(n), s = new Float64Array(n), best = { cost: Infinity };
  const STEPS = 700;
  for (let step = 1; step <= STEPS; step++) {
    const rate = 0.5 * (1 + Math.cos((step / STEPS) * Math.PI)) * 1.1 + 0.015;
    for (let k = 0; k < n; k++) {
      const h = size[k] * 0.05, was = v[k];
      v[k] = was + h; const up = judge(v, kind, start); v[k] = was - h; const down = judge(v, kind, start); v[k] = was;
      const g = ((up - down) / (2 * h)) * size[k];
      m[k] = 0.9 * m[k] + 0.1 * g; s[k] = 0.98 * s[k] + 0.02 * g * g;
    }
    for (let k = 0; k < n; k++) v[k] -= (rate * size[k] * (m[k] / (1 - 0.9 ** step))) / (Math.sqrt(s[k] / (1 - 0.98 ** step)) + 1e-6);
    if (step > STEPS * 0.6) { const cost = judge(v, kind, start); if (cost < best.cost) best = { cost, v: [...v] }; }
  }
  return best.v;
}

/** Turn and place of the hand from the directions of its fingers and palm. */
function begin({ fingers: f, palm: p, knuckle }) {
  const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); }, dot = (a, b) => a.reduce((s, x, k) => s + x * b[k], 0);
  const F = norm(f), P = norm(p.map((x, k) => x - F[k] * dot(p, F))), U = [F[1] * P[2] - F[2] * P[1], F[2] * P[0] - F[0] * P[2], F[0] * P[1] - F[1] * P[0]];
  const c = [P.map((x) => -x), F.map((x) => -x), U.map((x) => -x)], trace = c[0][0] + c[1][1] + c[2][2];
  let q;
  if (trace > 0) { const s = Math.sqrt(trace + 1) * 2; q = [(c[1][2] - c[2][1]) / s, (c[2][0] - c[0][2]) / s, (c[0][1] - c[1][0]) / s, s / 4]; }
  else { const i = [0, 1, 2].reduce((a, b) => (c[b][b] > c[a][a] ? b : a)), j = (i + 1) % 3, k = (i + 2) % 3, s = Math.sqrt(1 + c[i][i] - c[j][j] - c[k][k]) * 2; q = [0, 0, 0, (c[j][k] - c[k][j]) / s]; q[i] = s / 4; q[j] = (c[i][j] + c[j][i]) / s; q[k] = (c[i][k] + c[k][i]) / s; }
  if (q[3] < 0) q = q.map((x) => -x);
  const a = 2 * Math.acos(Math.min(1, q[3])), l = Math.hypot(q[0], q[1], q[2]) || 1, m = matrix(q, [0, 0, 0]), k = point(times(m, data.rest[11]));
  return [...knuckle.map((x, i) => x - k[i]), ...q.slice(0, 3).map((x) => (x / l) * a)];
}

/** Every size of one kind, one after the other. */
function solveKind(name) {
  // Begins with a size in the middle. Every other one starts from its solved neighbour, so that sizes in between look right too.
  const make = KINDS[name], { sizes } = make, list = [], solved = new Map(), first = sizes[Math.floor(sizes.length / 2)];
  for (const size of make(sizes.at(-1)).follow ? sizes : [...sizes].sort((a, b) => Math.abs(a - first) - Math.abs(b - first))) {
    const near = [...solved.keys()].sort((a, b) => Math.abs(a - size) - Math.abs(b - size))[0], from = solved.get(near);
    const kind = make(size), v0 = [...begin(kind.hand), ...(kind.bend ?? [0, 1, 2, 3].flatMap((f) => [0, 0.45, 0.5 + f * 0.03, 0.35]).concat(kind.thumb ?? [0.1, 0, 0, 0.25, 0.25]))];
    const v = solve(kind, kind.follow ? from : from ? [...from.slice(0, 3).map((x, k) => x + kind.hand.knuckle[k] - make(near).hand.knuckle[k]), ...from.slice(3)] : v0);
    solved.set(size, v);
    const { q } = rootOf(v), r = judge(v, kind, kind.follow ? v : v0, true);
    list.push({ size, at: v.slice(0, 3).map((x) => +x.toFixed(5)), turn: q.map((x) => +x.toFixed(5)), bend: v.slice(6).map((x) => +x.toFixed(4)) });
    console.error(`${name} ${size}: cost ${r.cost.toFixed(1)}, deepest ${r.deepest.toFixed(1)} mm, gaps ${r.gaps.map((g) => g.toFixed(1)).join(' ')} mm, fingers crossing ${r.crossing.toFixed(1)} mm`);
  }
  return list.sort((a, b) => a.size - b.size);
}

if (process.argv[2] === '--part') console.log(JSON.stringify(solveKind(process.argv[3])));
else {
  // Kinds do not depend on each other, so a few are worked on at a time.
  const wanted = process.argv[2]?.split(',') ?? Object.keys(KINDS), old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {}, found = {}, queue = [...wanted];
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let name; (name = queue.shift());) found[name] = JSON.parse((await promisify(execFile)(process.execPath, ['tools/solve-hands.mjs', '--part', name]).then(({ stdout, stderr }) => { process.stdout.write(stderr); return stdout; })));
  }));
  const out = Object.keys(KINDS).map((name) => [name, found[name] ?? old[name] ?? []]);
  fs.writeFileSync(OUT, `{\n${out.map(([name, list]) => ` "${name}": [\n${list.map((p) => `  ${JSON.stringify(p)}`).join(',\n')}\n ]`).join(',\n')}\n}\n`);
}
