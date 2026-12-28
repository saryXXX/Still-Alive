/**
 * The inside of the cars. The models bring one black shape for all of it and leave gaps to the road, so tools/pack-cars.mjs builds here:
 * cushioned seats, instruments, radio, vents, belts, sills, a floor without gaps and the housings around the wheels.
 * All sizes come from the shape of each car. A look with a negative metal value means: inside, away from rain and road dirt (see dirty() in cars.ts).
 */
import * as THREE from 'three';

const IN = -1, CLOTH = 0.97, LEATHER = 0.52, PLASTIC = 0.7, CARPET = 0.99;
const look = (r, g, b, rough) => [r, g, b, IN, rough];
/** One world of colours for each car: seats and their middle field, carpet, dashboard above and below, roof, and a strip across the dashboard. */
const THEMES = {
  estate: { seat: look(0.19, 0.105, 0.055, LEATHER), field: look(0.24, 0.14, 0.078, LEATHER), carpet: look(0.085, 0.052, 0.034, CARPET), dash: look(0.05, 0.034, 0.025, PLASTIC), low: look(0.17, 0.105, 0.064, PLASTIC), roof: look(0.42, 0.36, 0.28, CLOTH), strip: look(0.15, 0.062, 0.022, 0.35) },
  saloon: { seat: look(0.14, 0.145, 0.16, CLOTH), field: look(0.2, 0.215, 0.25, CLOTH), carpet: look(0.05, 0.053, 0.06, CARPET), dash: look(0.03, 0.032, 0.037, PLASTIC), low: look(0.13, 0.135, 0.15, PLASTIC), roof: look(0.4, 0.4, 0.4, CLOTH), strip: look(0.075, 0.08, 0.09, 0.4) },
  limousine: { seat: look(0.42, 0.315, 0.2, LEATHER), field: look(0.46, 0.355, 0.235, LEATHER), carpet: look(0.12, 0.09, 0.062, CARPET), dash: look(0.032, 0.028, 0.025, PLASTIC), low: look(0.33, 0.25, 0.165, PLASTIC), roof: look(0.5, 0.45, 0.37, CLOTH), strip: look(0.13, 0.042, 0.014, 0.2) },
  coupe: { seat: look(0.045, 0.045, 0.05, CLOTH), field: look(0.2, 0.028, 0.03, CLOTH), carpet: look(0.035, 0.035, 0.038, CARPET), dash: look(0.026, 0.026, 0.029, PLASTIC), low: look(0.06, 0.06, 0.066, PLASTIC), roof: look(0.3, 0.3, 0.31, CLOTH), strip: look(0.13, 0.018, 0.018, 0.4) },
  hatch: { seat: look(0.035, 0.037, 0.042, CLOTH), field: look(0.055, 0.14, 0.22, CLOTH), carpet: look(0.03, 0.031, 0.034, CARPET), dash: look(0.028, 0.03, 0.034, PLASTIC), low: look(0.1, 0.105, 0.115, PLASTIC), roof: look(0.44, 0.44, 0.43, CLOTH), strip: look(0.15, 0.16, 0.17, 0.35) },
  sport: { seat: look(0.028, 0.028, 0.03, LEATHER), field: look(0.115, 0.115, 0.12, CLOTH), carpet: look(0.028, 0.028, 0.03, CARPET), dash: look(0.024, 0.024, 0.027, PLASTIC), low: look(0.055, 0.056, 0.06, PLASTIC), roof: look(0.2, 0.2, 0.21, CLOTH), strip: look(0.17, 0.17, 0.18, 0.35) },
  van: { seat: look(0.075, 0.08, 0.088, LEATHER), field: look(0.13, 0.135, 0.145, CLOTH), carpet: look(0.045, 0.046, 0.05, 0.8), dash: look(0.034, 0.036, 0.04, PLASTIC), low: look(0.1, 0.105, 0.115, PLASTIC), roof: look(0.34, 0.33, 0.31, CLOTH), strip: look(0.06, 0.063, 0.07, 0.4) },
};
const BLACK = look(0.012, 0.012, 0.014, 0.32), SCREEN = look(0.012, 0.06, 0.052, 0.12), WHITE = look(0.62, 0.62, 0.58, 0.6), RED = look(0.5, 0.02, 0.012, 0.4), METAL = look(0.42, 0.43, 0.45, 0.25), WEB = look(0.035, 0.035, 0.038, CLOTH), PAPER = look(0.58, 0.55, 0.47, 0.9), GREEN = look(0.02, 0.17, 0.055, 0.9), CUP = look(0.5, 0.47, 0.4, 0.75), SHADE = look(0.012, 0.012, 0.013, 0.98);

export const empty = () => ({ position: [], normal: [], kind: [], index: [] });
const V = (...p) => new THREE.Vector3(...p);
const frame = (at, x, y, z) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(at);

export function cabin(name, { room, wheel, wheels, tyres, body, doors, lookOf }) {
  const theme = Object.fromEntries(Object.entries(THEMES[name]).map(([key, value]) => [key, lookOf(value)])), k = Object.fromEntries(Object.entries({ BLACK, SCREEN, WHITE, RED, METAL, WEB, PAPER, GREEN, CUP, SHADE }).map(([key, value]) => [key, lookOf(value)]));
  const out = empty();
  const put = (kind, a, b, c, na, nb = na, nc = na) => [[a, na], [b, nb], [c, nc]].forEach(([p, n]) => { out.index.push(out.kind.length); out.position.push(p.x, p.y, p.z); out.normal.push(n.x, n.y, n.z); out.kind.push(kind); });
  const quad = (kind, a, b, c, d, way) => { const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize(); if (n.dot(way) < 0) { n.negate(); put(kind, a, d, c, n); put(kind, a, c, b, n); } else { put(kind, a, b, c, n); put(kind, a, c, d, n); } };
  /** A box in a frame of its own, with its middle at the origin. */
  const slab = (kind, M, w, h, d) => {
    const p = (x, y, z) => V(x * w / 2, y * h / 2, z * d / 2).applyMatrix4(M), turn = (x, y, z) => V(x, y, z).transformDirection(M);
    quad(kind, p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), turn(0, 0, 1)); quad(kind, p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1), turn(0, 0, -1));
    quad(kind, p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1), turn(1, 0, 0)); quad(kind, p(-1, -1, -1), p(-1, 1, -1), p(-1, 1, 1), p(-1, -1, 1), turn(-1, 0, 0));
    quad(kind, p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1), turn(0, 1, 0)); quad(kind, p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), turn(0, -1, 0));
  };
  /** A round piece along the Z of its frame, which starts at the origin. */
  const drum = (kind, M, r, long, r2 = r, seg = 14, face = kind) => {
    const p = (a, q, z) => V(Math.cos(a) * q, Math.sin(a) * q, z).applyMatrix4(M), up = V(0, 0, 1).transformDirection(M);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2, na = V(Math.cos(a), Math.sin(a), 0).transformDirection(M), nb = V(Math.cos(b), Math.sin(b), 0).transformDirection(M);
      put(kind, p(a, r, 0), p(b, r, 0), p(b, r2, long), na, nb, nb); put(kind, p(a, r, 0), p(b, r2, long), p(a, r2, long), na, nb, na);
      put(face, p(0, 0, long), p(a, r2, long), p(b, r2, long), up);
    }
  };
  /** Shares normals between the triangles from `start` on that meet in a corner. */
  const soften = (start) => {
    const sums = new Map(), id = (i) => out.position.slice(i * 3, i * 3 + 3).map((v) => v.toFixed(4)).join();
    for (let i = start; i < out.kind.length; i++) { const n = V(...out.normal.slice(i * 3, i * 3 + 3)), s = sums.get(id(i)); if (s) s.add(n); else sums.set(id(i), n); }
    for (let i = start; i < out.kind.length; i++) sums.get(id(i)).clone().normalize().toArray().forEach((v, a) => { out.normal[i * 3 + a] = v; });
  };
  /** Upholstery: a rounded box whose top (its Y) has raised sides, seams, and a field sewn in ribs across its Z. */
  const cushion = (M, w, h, d, { ribs = 0, side = 0, n = 10, field = theme.field, seat = theme.seat, r = Math.min(w, h, d) * 0.42, puff = 0.012, parts = 1, closed = false } = {}) => {
    const half = [w / 2, h / 2, d / 2], inner = half.map((v) => Math.max(0, v - r)), start = out.kind.length;
    const faces = [[0, 2, 1, 1], [0, 1, 2, 1], [0, 1, 2, -1], [2, 1, 0, 1], [2, 1, 0, -1]];
    if (closed) faces.push([0, 2, 1, -1]);
    // Enough lines for every rib, and lines close to the seams.
    const lines = (count) => Array.from({ length: count + 1 }, (_, i) => (i / count) * 2 - 1);
    const shape = (p) => {
      const at = p.map((v, a) => v * half[a]), q = at.map((v, a) => Math.max(-inner[a], Math.min(inner[a], v))), away = V(at[0] - q[0], at[1] - q[1], at[2] - q[2]);
      if (away.lengthSq() > 0) away.normalize();
      const s = V(...q).addScaledVector(away, r), top = Math.max(0, away.y || (p[1] === 1 ? 1 : 0));
      if (top > 0) {
        const cell = ((p[0] + 1) / 2 * parts) % 1 || (p[0] > 0.999 ? 1 : 0), u = Math.abs(cell * 2 - 1), edge = 0.66;
        s.y += top * (puff * (1 - p[2] * p[2]) + side * Math.min(1, Math.max(0, (u - edge) / 0.2)) - 0.007 * Math.exp(-(((u - edge) / 0.05) ** 2)));
        if (ribs && u < edge) s.y -= top * 0.009 * (1 - Math.sqrt(Math.abs(Math.sin((p[2] + 1) / 2 * Math.PI * ribs))));
      }
      return s.applyMatrix4(M);
    };
    for (const [a, b, c, sign] of faces) {
      const along = c === 1 && ribs ? lines(ribs * 4) : lines(n), across = a === 0 && parts > 1 ? lines(n * parts) : lines(n);
      const at = (i, j) => { const p = [0, 0, 0]; p[a] = across[i]; p[b] = (c === 1 ? along : lines(n))[j]; p[c] = sign; return p; }, rows = c === 1 ? along.length - 1 : n, way = V(0, 0, 0).setComponent(c, sign).transformDirection(M);
      for (let i = 0; i < across.length - 1; i++) for (let j = 0; j < rows; j++) {
        const middle = Math.abs((((across[i] + across[i + 1]) / 2 + 1) / 2 * parts) % 1 * 2 - 1), kind = c === 1 && sign > 0 && middle < 0.66 && Math.abs((along[j] + along[j + 1]) / 2) < 0.94 ? field : seat;
        const [A, B, C, D] = [shape(at(i, j)), shape(at(i + 1, j)), shape(at(i + 1, j + 1)), shape(at(i, j + 1))];
        const N = C.clone().sub(A).cross(D.clone().sub(B)).normalize(), turned = N.dot(way) < 0; if (turned) N.negate();
        const three = turned ? [[A, C, B], [A, D, C]] : [[A, B, C], [A, C, D]];
        for (const t of three) put(kind, ...t, N);
      }
    }
    soften(start);
  };
  const upright = (at, tilt = 0) => new THREE.Matrix4().makeRotationX(tilt).setPosition(at);

  // ---------------------------------------------------------------- what the model brings, piece by piece
  const parent = new Map(), find = (a) => { while (parent.get(a) !== a) a = parent.get(a); return a; }, P = (i) => V(...room.position.slice(i * 3, i * 3 + 3)), id = (i) => P(i).toArray().map((c) => Math.round(c * 500)).join();
  for (let t = 0; t < room.index.length; t += 3) { const three = [0, 1, 2].map((c) => id(room.index[t + c])); for (const a of three) if (!parent.has(a)) parent.set(a, a); parent.set(find(three[1]), find(three[0])); parent.set(find(three[2]), find(three[0])); }
  const pieces = new Map();
  for (let t = 0; t < room.index.length; t += 3) { const key = find(id(room.index[t])); let one = pieces.get(key); if (!one) pieces.set(key, one = { box: new THREE.Box3(), from: [] }); one.from.push(t); for (let c = 0; c < 3; c++) one.box.expandByPoint(P(room.index[t + c])); }
  const all = [...pieces.values()].map((one) => ({ ...one, size: one.box.getSize(V()), mid: one.box.getCenter(V()) }));
  const seats = all.filter(({ size, mid, from }) => from.length > 70 && size.y > 0.5 && size.x > 0.35 && size.x < 0.75 && Math.abs(mid.x) > 0.2);
  const rests = all.filter(({ size, mid, box }) => size.x > 0.15 && size.x < 0.4 && size.y > 0.08 && size.y < 0.25 && Math.abs(mid.x) > 0.2 && box.min.y > 0.8 && size.z < 0.16 && mid.z < 0.8);
  const bench = all.find(({ size, mid, from }) => from.length > 80 && size.x > 1.1 && size.y > 0.5 && size.y < 0.95 && size.z < 1 && mid.z < -0.3);
  const gone = new Set([...seats, ...rests, ...(bench ? [bench] : [])]), rest = all.filter((one) => !gone.has(one));
  const ground = Math.min(...seats.map(({ box }) => box.min.y)), top = Math.max(...rest.map(({ box }) => box.max.y));

  // ---------------------------------------------------------------- colours for what stays
  const wheelBox = new THREE.Box3(); for (let i = 0; i < wheel.position.length; i += 3) wheelBox.expandByPoint(V(...wheel.position.slice(i, i + 3)));
  const steer = wheelBox.getCenter(V()), shell = empty();
  // Large triangles are cut where the colour changes, so that the border is straight.
  const corner = (i) => ({ p: P(i), n: V(...room.normal.slice(i * 3, i * 3 + 3)) }), mix = (a, b, t) => ({ p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize() });
  const cut = (list, axis, at) => list.flatMap((t) => {
    const off = t.map(({ p }) => p[axis] - at), sides = off.map((v) => (v > 1e-3 ? 1 : v < -1e-3 ? -1 : 0));
    if (!sides.includes(1) || !sides.includes(-1)) return [t];
    const above = [], below = [];
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (sides[i] >= 0) above.push(t[i]); if (sides[i] <= 0) below.push(t[i]); if (sides[i] * sides[j] < 0) { const v = mix(t[i], t[j], off[i] / (off[i] - off[j])); above.push(v); below.push(v); } }
    return [above, below].flatMap((poly) => poly.slice(2).map((_, i) => [poly[0], poly[i + 1], poly[i + 2]]));
  });
  const BORDERS = [['z', steer.z - 0.12], ['y', steer.y - 0.09], ['y', ground + 0.24], ['y', ground + 0.16], ['y', top - 0.45], ['y', top - 0.33]];
  for (const { from, box, size } of rest) for (const three of from.flatMap((t) => { let list = [[0, 1, 2].map((c) => corner(room.index[t + c]))]; if (from.length > 130 || size.x > 1) for (const [axis, at] of BORDERS) list = cut(list, axis, at); return list; })) {
    const [a, b, c] = three.map(({ p }) => p), n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(), m = a.clone().add(b).add(c).divideScalar(3);
    let kind = theme.low;
    if (size.y < 0.3 && size.x < 0.3 && from.length < 130) kind = box.min.y > ground + 0.65 && m.z < 0.5 ? k.BLACK : m.z > steer.z + 0.1 ? k.BLACK : theme.dash;
    // The boot is one piece of felt.
    else if (name !== 'van' && m.y < top - 0.45 && (m.z < -1.35 || (m.z < -0.95 && n.z < -0.2))) kind = theme.carpet;
    else if (m.y > top - 0.16 && n.y < -0.25) kind = theme.roof;
    else if (m.y < ground + 0.16 && n.y > 0.35) kind = theme.carpet;
    else if (m.z > steer.z - 0.12) kind = m.y > steer.y - 0.09 ? theme.dash : m.y < ground + 0.24 ? theme.carpet : theme.low;
    else if (!bench && name !== 'van' && m.z < -0.3 && m.y < top - 0.33 && Math.abs(m.x) < 0.62) kind = m.y < ground + 0.12 ? theme.carpet : Math.abs(Math.abs(m.x) - 0.33) < 0.2 ? theme.field : theme.seat;
    else if (m.y > top - 0.45) kind = theme.roof;
    else if (m.y < ground + 0.3) kind = theme.low;
    for (const { p, n: way } of three) { shell.index.push(shell.kind.length); shell.position.push(p.x, p.y, p.z); shell.normal.push(way.x, way.y, way.z); shell.kind.push(kind); }
  }
  // The rim in leather, the rest of the steering wheel in plastic.
  const rim = lookOf(look(0.022, 0.021, 0.021, LEATHER)); for (let i = 0; i < wheel.kind.length; i++) wheel.kind[i] = rim;

  // ---------------------------------------------------------------- seats
  const headOver = ({ mid }) => rests.filter((one) => Math.abs(one.mid.x - mid.x) < 0.15 && Math.abs(one.mid.z - mid.z) < 0.6)[0];
  const place = (box, parts, heads) => {
    const w = box.max.x - box.min.x, x = (box.max.x + box.min.x) / 2, deep = box.max.z - box.min.z, floor = box.min.y, high = heads.length ? box.max.y : box.max.y - 0.19, pan = floor + Math.min(0.3, (high - floor) * 0.42);
    const lean = 0.24, thick = 0.13, foot = V(x, pan - 0.05, box.min.z + 0.12 + (high - pan) * Math.sin(lean) * 0.8), tall = (high - pan + 0.05) / Math.cos(lean);
    // The seat rises a little towards the knees.
    const long = box.max.z - foot.z + 0.04;
    cushion(upright(V(x, pan - 0.075, foot.z + long / 2 - 0.05), -0.07), w * 0.97, 0.15, long, { ribs: 4, side: 0.028, parts });
    // Its back: the top of the cushion looks forward.
    const back = new THREE.Matrix4().makeRotationX(Math.PI / 2 - lean).multiply(new THREE.Matrix4().makeRotationY(Math.PI)), up = V(0, Math.cos(lean), -Math.sin(lean));
    cushion(back.clone().setPosition(foot.clone().addScaledVector(up, tall / 2)), w * 0.95, thick, tall, { ribs: 6, side: 0.03, parts, closed: true });
    // Frame and rails.
    slab(k.BLACK, upright(V(x, (floor + pan - 0.13) / 2, foot.z + long / 2 - 0.05)), w * 0.8, Math.max(0.04, pan - 0.13 - floor), long * 0.82);
    if (parts === 1) for (const s of [-1, 1]) slab(k.METAL, upright(V(x + s * w * 0.32, floor + 0.012, foot.z + long / 2 - 0.02)), 0.035, 0.02, long * 1.05);
    for (const hx of heads.length ? heads : [x]) {
      const at = foot.clone().addScaledVector(up, tall + 0.115).setX(hx);
      cushion(back.clone().setPosition(at), 0.25, 0.085, 0.15, { n: 6, puff: 0.012, field: theme.seat, closed: true });
      for (const s of [-1, 1]) slab(k.METAL, back.clone().setPosition(at.clone().addScaledVector(up, -0.09).setX(hx + s * 0.055)), 0.011, 0.011, 0.09);
    }
    // A lever at the side, for leaning back.
    if (parts === 1) slab(k.BLACK, upright(V(x + Math.sign(x) * (w * 0.49 + 0.008), pan - 0.05, foot.z + 0.05), 0.3), 0.02, 0.035, 0.13);
    return { x, w, pan, foot, floor, high, tall, up, long };
  };
  const placed = seats.map((one) => place(one.box, 1, headOver(one) ? [headOver(one).mid.x] : []));
  if (bench) {
    const heads = rests.filter((one) => Math.abs(one.mid.z - bench.box.min.z) < 0.3).map((one) => one.mid.x), narrow = bench.box.clone();
    place(narrow, 2, heads.length ? heads : [-0.35, 0.35]);
  } else for (const one of rests.filter(({ mid }) => mid.z < -0.7)) cushion(upright(one.mid.clone(), Math.PI / 2 - 0.2), 0.25, 0.08, 0.15, { n: 6, field: theme.seat, closed: true });

  // ---------------------------------------------------------------- rays against the shell and the body
  const caster = (...sets) => {
    const position = sets.flatMap((b) => b.index.flatMap((i) => b.position.slice(i * 3, i * 3 + 3))), shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)), mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
    return (from, way, far = 2) => { ray.set(V(...from), V(...way)); ray.far = far; return ray.intersectObject(mesh)[0]?.distance ?? null; };
  };
  const inside = caster(shell), skin = caster(body), whole = caster(body, ...doors);

  // ---------------------------------------------------------------- belts of the front seats
  for (const one of placed) {
    const s = Math.sign(one.x), z = one.foot.z - 0.13, wide = (y) => { const d = whole([0, y, z], [s, 0, 0], 1.2) ?? 0.72, e = inside([s * 0.35, y, z], [s, 0, 0], 0.8); return Math.min(d - 0.05, e === null ? 9 : 0.35 + e - 0.012); };
    const high = V(s * wide(top - 0.3), top - 0.3, z), low = V(s * wide(one.floor + 0.2), one.floor + 0.12, z + 0.02), way = low.clone().sub(high);
    slab(k.WEB, frame(high.clone().add(low).multiplyScalar(0.5), V(0, 0, 1), way.clone().normalize().negate(), V(-1, 0, 0)), 0.045, way.length(), 0.003);
    slab(k.BLACK, upright(high), 0.02, 0.07, 0.055); slab(k.METAL, upright(high.clone().lerp(low, 0.42).add(V(-s * 0.006, 0, 0))), 0.004, 0.05, 0.05);
    const buckle = V(one.x - s * (one.w / 2 + 0.012), one.pan + 0.01, one.foot.z + 0.12);
    slab(k.BLACK, upright(buckle, 0.25), 0.024, 0.09, 0.045); slab(k.RED, upright(buckle.clone().add(V(0, 0.046, 0.012)), 0.25), 0.016, 0.006, 0.026);
  }

  // ---------------------------------------------------------------- dashboard
  const face = (x, y, w, h, tilt = 0.22) => {
    let z = 9; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const d = inside([x + a * w / 2, y + b * h / 2, steer.z - 0.02], [0, 0, 1], 0.9); if (d !== null) z = Math.min(z, steer.z - 0.02 + d - Math.sin(tilt) * b * h / 2); }
    if (z > 5) return null;
    // X to the left of somebody who sits there, Y up, Z towards them.
    return frame(V(x, y, z - 0.004), V(-1, 0, 0), V(0, Math.cos(tilt), Math.sin(tilt)), V(0, Math.sin(tilt), -Math.cos(tilt)));
  };
  const on = (M, x, y, z = 0) => M.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
  const vent = (x, y, w = 0.1, h = 0.055) => { const M = face(x, y, w, h); if (!M) return; slab(k.BLACK, M, w, h, 0.012); for (let i = 0; i < 4; i++) slab(theme.low, on(M, 0, h * (i / 3 - 0.5) * 0.7, 0.009).multiply(new THREE.Matrix4().makeRotationX(0.5)), w * 0.88, 0.004, 0.01); };
  const dial = (M, x, r, needle) => {
    drum(k.METAL, on(M, x, 0, 0.004), r * 1.06, 0.004, r * 1.02, 24); drum(k.BLACK, on(M, x, 0, 0.005), r, 0.0045, r, 24);
    for (let i = 0; i <= 8; i++) { const a = -0.7 + (i / 8) * (Math.PI + 1.4); slab(k.WHITE, on(M, x + Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82, 0.0104).multiply(new THREE.Matrix4().makeRotationZ(a)), r * 0.2, r * 0.05, 0.001); }
    slab(k.RED, on(M, x, 0, 0.0116).multiply(new THREE.Matrix4().makeRotationZ(needle)).multiply(new THREE.Matrix4().makeTranslation(r * 0.36, 0, 0)), r * 0.8, r * 0.05, 0.001); drum(k.BLACK, on(M, x, 0, 0.011), r * 0.13, 0.004);
  };
  const cluster = face(steer.x, Math.min(steer.y + 0.06, wheelBox.max.y - 0.05), 0.3, 0.1, 0.3);
  if (cluster) { slab(k.BLACK, cluster, 0.33, 0.115, 0.01); dial(cluster, 0.075, 0.043, Math.PI + 0.7); dial(cluster, -0.075, 0.043, Math.PI + 0.7); dial(cluster, 0, 0.022, 2.4); slab(theme.dash, on(cluster, 0, 0.066, 0.03), 0.36, 0.014, 0.075); }
  const middle = steer.y - 0.02, radio = face(0, middle - 0.06, 0.19, 0.055);
  vent(0.055, middle + 0.03, 0.095); vent(-0.055, middle + 0.03, 0.095); vent(-0.6, middle + 0.03, 0.09); if (name !== 'van') vent(0.62, middle + 0.03, 0.08);
  if (radio) {
    slab(k.BLACK, radio, 0.19, 0.056, 0.014); slab(k.SCREEN, on(radio, 0, 0.008, 0.0075), 0.095, 0.022, 0.002);
    for (const s of [-1, 1]) drum(k.METAL, on(radio, s * 0.075, 0, 0.007), 0.0125, 0.014, 0.011);
    for (let i = 0; i < 6; i++) slab(theme.low, on(radio, (i - 2.5) * 0.0165, -0.017, 0.0085), 0.013, 0.009, 0.004);
  }
  const heat = face(0, middle - 0.135, 0.19, 0.05);
  if (heat) { slab(theme.dash, heat, 0.19, 0.055, 0.01); for (const x of [-0.06, 0, 0.06]) { drum(k.BLACK, on(heat, x, 0, 0.005), 0.019, 0.016, 0.016); slab(k.WHITE, on(heat, x, 0.008, 0.0215), 0.0025, 0.012, 0.001); } }
  // A strip across the side of whoever rides along, and the lid of the glove box under it.
  for (const [y, w, h, kind] of [[middle - 0.03, 0.42, 0.022, theme.strip], [middle - 0.13, 0.36, 0.12, theme.low]]) { const M = face(-0.36, y, w, h); if (M) { slab(kind, M, w, h, 0.012); if (h > 0.1) slab(k.BLACK, on(M, 0, h * 0.32, 0.009), 0.07, 0.016, 0.008); } }

  // ---------------------------------------------------------------- floor and sills, so that no road shows
  const left = doors[0], reach = new THREE.Box3(); for (let i = 0; i < left.position.length; i += 3) if (left.position[i + 1] < 1) reach.expandByPoint(V(...left.position.slice(i, i + 3)));
  const sill = Math.min(ground - 0.012, reach.min.y + 0.02), front = Math.min(wheels[0][2], wheels[1][2]) - tyres.r - 0.05, rear = Math.max(wheels.at(-1)[2], wheels.at(-2)[2]) + tyres.r + 0.05;
  const edge = (z) => { let d = 9; for (let y = sill - 0.12; y < sill; y += 0.02) d = Math.min(d, skin([0, y, z], [1, 0, 0], 1.2) ?? 9); if (d > 2) d = whole([0, sill + 0.05, z], [1, 0, 0], 1.2) ?? 0.75; return d - 0.012; };
  const steps = 16, zs = Array.from({ length: steps + 1 }, (_, i) => rear + ((front - rear) * i) / steps), xs = zs.map(edge), UP = V(0, 1, 0);
  for (let i = 0; i < steps; i++) {
    const [z0, z1, a, b] = [zs[i], zs[i + 1], xs[i], xs[i + 1]];
    quad(theme.carpet, V(-a, sill, z0), V(a, sill, z0), V(b, sill, z1), V(-b, sill, z1), UP);
    for (const s of [-1, 1]) {
      // From the carpet down to the sill, and a plate of brushed metal where feet get in.
      quad(theme.low, V(s * (a - 0.13), ground + 0.012, z0), V(s * (b - 0.13), ground + 0.012, z1), V(s * (b - 0.03), sill + 0.012, z1), V(s * (a - 0.03), sill + 0.012, z0), V(s * 0.3, 1, 0));
      if (z0 > reach.min.z + 0.1 && z1 < reach.max.z - 0.12) slab(k.METAL, upright(V(s * ((a + b) / 2 - 0.055), sill + 0.018, (z0 + z1) / 2)), 0.05, 0.006, z1 - z0);
    }
  }

  // ---------------------------------------------------------------- housings around the wheels
  for (const [x, y, z] of wheels) {
    const s = Math.sign(x), r = tyres.r + 0.055, start = tyres.inner - 0.025, seg = 14, end = (py, pz) => { const d = skin([0, py, pz], [1, 0, 0], 1.2); return Math.max(start + 0.05, Math.min(d === null ? tyres.outer - 0.05 : d - 0.015, tyres.outer + 0.02)); };
    const at = (i) => { const a = -0.25 + (i / seg) * (Math.PI + 0.5); return [y + Math.sin(a) * r, z + Math.cos(a) * r]; };
    for (let i = 0; i < seg; i++) {
      const [y0, z0] = at(i), [y1, z1] = at(i + 1), e0 = end(y0, z0), e1 = end(y1, z1), to = V(0, y - (y0 + y1) / 2, z - (z0 + z1) / 2);
      for (const way of [to, to.clone().negate()]) quad(k.SHADE, V(s * start, y0, z0), V(s * e0, y0, z0), V(s * e1, y1, z1), V(s * start, y1, z1), way);
      for (const way of [1, -1]) quad(k.SHADE, V(s * start, y0, z0), V(s * start, y1, z1), V(s * start, y - 0.05, z), V(s * start, y - 0.05, z + 0.0001), V(way, 0, 0));
    }
  }

  // ---------------------------------------------------------------- left behind by whoever drove it
  const rider = placed.find(({ x }) => x < 0) ?? placed[0];
  if (name === 'estate' || name === 'van') { // a road map, half open
    const y = rider.pan + 0.026, z = rider.foot.z + 0.27;
    for (const [dx, lift] of [[-0.06, 0.14], [0.055, -0.1]]) slab(k.PAPER, frame(V(rider.x + dx, y, z), V(Math.cos(lift), Math.sin(lift), 0), V(-Math.sin(lift), Math.cos(lift), 0), V(0, 0, 1)), 0.115, 0.003, 0.21);
  }
  if (name === 'saloon' || name === 'coupe' || name === 'estate') { // a paper tree under the mirror
    const x = 0.03, z = wheelBox.min.z - 0.1; const y = top - 0.24;
    slab(k.WHITE, upright(V(x, y + 0.075, z)), 0.0015, 0.09, 0.0015);
    for (const [i, w] of [[0, 0.028], [1, 0.042], [2, 0.056]].values()) for (const way of [1, -1]) { const h = y + 0.03 - i * 0.021; const n = V(0, 0, way), t = [V(x, h + 0.03, z + way * 0.001), V(x - w / 2, h, z + way * 0.001), V(x + w / 2, h, z + way * 0.001)]; put(k.GREEN, ...(way > 0 ? t : [t[0], t[2], t[1]]), n); }
  }
  if (name === 'limousine' || name === 'hatch' || name === 'sport') { // a paper cup in the middle
    const d = inside([0.0, ground + 0.6, steer.z - 0.12], [0, -1, 0], 0.7), M = frame(V(0, ground + 0.6 - (d ?? 0.4), steer.z - 0.12), V(1, 0, 0), V(0, 0, -1), V(0, 1, 0));
    drum(k.CUP, M, 0.027, 0.09, 0.037, 18); drum(k.BLACK, on(M, 0, 0, 0.088), 0.039, 0.011, 0.034, 18);
  }
  // What was made, the steering wheel and the shell in one.
  for (const more of [out, wheel]) { const base = shell.kind.length; for (const key of ['position', 'normal', 'kind']) for (const v of more[key]) shell[key].push(v); for (const i of more.index) shell.index.push(i + base); }
  return { set: shell, theme, seats: placed.length, bench: !!bench, triangles: shell.index.length / 3 };
}
