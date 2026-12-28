import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** The kinds of houses in the city. */
export const HOUSE = { brick: 0, stone: 1, deco: 2, concrete: 3, works: 4, flats: 5, attic: 6 } as const;
export const HOUSE_KINDS = 6;

/** Windows, frames and walls of every kind of house except the plain brick one, whose windows are pictures. Lengths are metres in a piece of wall 3 metres wide and high. */
export const FACADES = /* glsl */ `
  struct Front { vec3 wall; float glass; vec2 pane; float shade; vec2 tilt; float part; };

  /** How much of this point lies in a rectangle, soft by the size of a pixel. */
  float inside(vec2 m, vec4 r, vec2 w) {
    vec2 a = smoothstep(r.xy - w, r.xy + w, m) * (1.0 - smoothstep(r.zw - w, r.zw + w, m));
    return a.x * a.y;
  }
  /** Lines of this width, "every" metres apart. */
  float lines(float v, float every, float wide, float w) {
    float d = abs(fract(v / every + 0.5) - 0.5) * every;
    return (1.0 - smoothstep(wide * 0.5 - w, wide * 0.5 + w, d)) * min(1.0, wide / max(w, wide));
  }

  vec3 bricks(vec3 colour, vec2 face, vec2 w) {
    float row = floor(face.y / 0.077), far = clamp(1.0 - max(w.x / 0.05, w.y / 0.022), 0.0, 1.0);
    if (far <= 0.0) return colour;
    vec2 at = vec2(face.x + 0.115 * mod(row, 2.0), face.y);
    float joint = max(lines(at.x, 0.23, 0.012, w.x), lines(at.y, 0.077, 0.012, w.y));
    float one = hash(vec2(floor(at.x / 0.23 + 0.5), row));
    return mix(colour, mix(colour * (0.72 + 0.56 * one), colour * 0.5 + 0.055, joint), far);
  }

  Front front(float house, float seed, vec2 cell, vec2 m, vec2 face, vec2 size, vec2 w, vec3 view, vec3 paint) {
    Front f; f.wall = paint; f.glass = 0.0; f.pane = vec2(0.5); f.shade = 1.0; f.tilt = vec2(0.0); f.part = 0.0;
    float tone = hash(vec2(seed, 21.0)), columns = floor(size.x / 3.0), last = floor(size.y / 3.0) - 1.0, deep = 0.17;
    vec3 trim = paint * 1.25, metal = vec3(0.03), leaf = vec3(0.34, 0.32, 0.28);
    vec4 r = vec4(0.75, 0.7, 2.25, 2.4);
    vec2 grid = vec2(0.75, 0.6);
    float bar = 0.045, attic = 0.0;
    vec2 u = m;
    bool ground = cell.y < 0.5;

    if (house == 1.0) {
      // Limestone: tall windows in moulded frames, joints between the blocks, railings in front of the panes.
      f.part = floor(m.x / 1.5); u.x = m.x - f.part * 1.5;
      r = vec4(0.36, 0.22, 1.14, 2.42); grid = vec2(0.39, 0.55); bar = 0.05;
      if (cell.y > last - 0.5) r.w = 2.05;
      float joints = max(lines(face.y, 0.5, 0.02, w.y), cell.y < 1.5 ? lines(face.x + 0.45 * mod(floor(face.y / 0.5), 2.0), 0.9, 0.018, w.x) : 0.0);
      f.wall *= 1.0 - (cell.y < 1.5 ? 0.45 : 0.16) * joints;
      f.wall *= 0.92 + 0.16 * hash(floor(vec2(face.x / 0.9 + 0.5 * mod(floor(face.y / 0.5), 2.0), face.y / 0.5)) + seed);
      // Stones at the corners of the house.
      float edge = min(face.x, size.x - face.x), stone = step(edge, mod(floor(face.y / 0.5), 2.0) < 0.5 ? 0.62 : 0.42);
      f.wall *= 1.0 + 0.14 * stone;
      leaf = tone < 0.5 ? vec3(0.42, 0.42, 0.39) : vec3(0.1, 0.16, 0.15);
    } else if (house == 2.0) {
      // Between the wars: piers that run up the whole house, dark ornament between the storeys.
      f.part = floor(m.x / 1.5); u.x = m.x - f.part * 1.5;
      r = vec4(0.22, 0.95, 1.28, 2.72); grid = vec2(0.53, 0.59); bar = 0.04; deep = 0.24; leaf = vec3(0.05, 0.08, 0.08);
      f.wall = bricks(paint, face, w);
      float between = inside(u, vec4(0.2, -0.3, 1.3, 0.95), w) + inside(u, vec4(0.2, 2.72, 1.3, 3.3), w);
      float zig = abs(fract((u.x - 0.75) * 2.0) - 0.5) + u.y * 1.3, fan = lines(zig, 0.17, 0.05, max(w.x, w.y) * 1.6);
      f.wall = mix(f.wall, mix(paint * vec3(0.3, 0.36, 0.36), vec3(0.42, 0.31, 0.14), 0.65 * fan * step(0.15, u.y) * step(u.y, 0.8)), min(1.0, between) * (ground ? 0.0 : 1.0));
      // Light from the side catches the edges of the piers.
      f.tilt.x += 0.7 * (inside(u, vec4(0.13, -1.0, 0.21, 4.0), w) - inside(u, vec4(1.29, -1.0, 1.37, 4.0), w));
      if (cell.y > last - 0.5) f.wall = mix(f.wall, paint * 1.3, step(2.8, m.y));
    } else if (house == 3.0) {
      // Offices of raw concrete with bands of glass.
      r = vec4(-1.0, 0.95, 4.0, 2.45); grid = vec2(0.75, 9.0); bar = 0.06; leaf = vec3(0.13, 0.13, 0.13); deep = 0.3; f.part = floor(m.x / 0.75);
      f.wall *= 1.0 - 0.4 * max(lines(face.x, 1.5, 0.02, w.x), lines(face.y - 0.7, 3.0, 0.03, w.y));
      vec2 hole = abs(fract(face / vec2(0.75, 0.42)) - 0.5) * vec2(0.75, 0.42);
      f.wall *= 1.0 - 0.35 * (1.0 - smoothstep(0.016 - w.x, 0.016 + w.x, length(hole))) * step(w.x, 0.03);
    } else if (house == 4.0) {
      // A former factory: steel windows as wide as the piers allow, under flat arches of brick.
      float rise = 0.24 * (1.0 - pow((m.x - 1.5) / 1.18, 2.0));
      r = vec4(0.32, 0.55, 2.68, 2.3 + max(0.0, rise)); grid = vec2(0.393, 0.33); bar = 0.026; leaf = vec3(0.03, 0.045, 0.045); deep = 0.27;
      f.wall = bricks(paint, face, w);
      float arch = inside(m, vec4(0.2, 2.3, 2.8, r.w + 0.24), w);
      f.wall = mix(f.wall, paint * (0.65 + 0.5 * step(0.5, fract(atan(m.x - 1.5, m.y + 0.6) * 11.0))), arch);
      f.tilt.x += 0.6 * (inside(m, vec4(0.0, -1.0, 0.07, 4.0), w) - inside(m, vec4(2.93, -1.0, 3.0, 4.0), w));
      f.wall *= 1.0 - 0.3 * lines(face.y + 0.1, 3.0, 0.16, w.y);
    } else if (house == 5.0) {
      // Flats of the sixties: pale render, and coloured panels beside wide windows.
      r = mod(cell.x, 3.0) == 1.0 ? vec4(0.35, 0.12, 2.65, 2.35) : vec4(0.5, 0.95, 2.1, 2.35); grid = vec2(mod(cell.x, 3.0) == 1.0 ? 1.15 : 0.8, 9.0); bar = 0.07; leaf = vec3(0.5, 0.5, 0.47); deep = 0.13;
      vec3 bright = tone < 0.34 ? vec3(0.42, 0.17, 0.06) : tone < 0.67 ? vec3(0.09, 0.24, 0.3) : vec3(0.36, 0.3, 0.08);
      float panel = mod(cell.x, 3.0) == 1.0 ? 0.0 : inside(m, vec4(2.1, 0.95, 2.72, 2.35), w) + inside(m, vec4(0.5, 0.2, 2.72, 0.88), w) * step(0.4, hash(vec2(cell.x, seed)));
      f.wall = mix(f.wall, bright * (0.85 + 0.3 * hash(cell + seed)), min(1.0, panel));
      f.wall *= 1.0 - 0.3 * lines(face.y, 3.0, 0.05, w.y);
    } else if (house == 6.0) {
      // Zinc roof with small windows that stand out of it.
      attic = 1.0; r = vec4(1.05, 0.55, 1.95, 2.05); grid = vec2(0.45, 0.75); bar = 0.05; leaf = vec3(0.4, 0.4, 0.38);
      f.wall = vec3(0.13, 0.15, 0.17) * (0.9 + 0.2 * hash(vec2(floor(face.x / 0.5), seed)));
      f.tilt.x += 0.5 * lines(face.x, 0.5, 0.05, w.x); f.wall *= 1.0 - 0.3 * lines(face.x, 0.5, 0.03, w.x);
      trim = vec3(0.42, 0.39, 0.33);
    }

    // Shops along the pavement, each with its own colour above the glass.
    if (ground && attic < 0.5) {
      bool door = mod(cell.x, 3.0) == 1.0;
      u = m; f.part = 0.0;
      r = door ? vec4(0.9, 0.05, 2.1, 2.35) : vec4(0.18, 0.55, 2.82, 2.35); grid = vec2(door ? 0.6 : 1.32, 1.4); bar = 0.06; leaf = vec3(0.05, 0.05, 0.05); deep = 0.2;
      float h = hash(vec2(floor(cell.x / 3.0), seed + 4.0));
      vec3 shop = h < 0.2 ? vec3(0.05, 0.13, 0.1) : h < 0.4 ? vec3(0.2, 0.05, 0.04) : h < 0.6 ? vec3(0.05, 0.08, 0.15) : h < 0.8 ? vec3(0.25, 0.2, 0.12) : vec3(0.05);
      f.wall = mix(shop, shop * 1.7, inside(m, vec4(-1.0, 2.42, 4.0, 2.92), w));
    }

    // A house too narrow for a whole piece has no windows there, as at the sides of a bay.
    if (size.x < 2.0 || cell.x > columns - 0.5) return f;
    float open = inside(u, r, w);
    // What is deeper is seen shifted, as through a real hole in the wall.
    vec2 q = u - view.xy / max(view.z, 0.12) * deep;
    float pane = inside(q, r, w);
    // Frame around the hole, a sill that throws a shadow, and a lintel.
    if (house != 3.0 && !(ground && attic < 0.5)) {
      float wide = house == 1.0 || attic > 0.5 ? 0.12 : 0.05;
      float around = inside(u, vec4(r.x - wide, r.y - 0.02, r.z + wide, r.w + wide), w) * (1.0 - open);
      if (house != 4.0) { f.wall = mix(f.wall, trim, around); f.tilt.x += 0.5 * (inside(u, vec4(r.x - wide, r.y, r.x - wide * 0.6, r.w), w) * -1.0 + inside(u, vec4(r.z + wide * 0.6, r.y, r.z + wide, r.w), w)); }
      float sill = inside(u, vec4(r.x - wide - 0.05, r.y - 0.11, r.z + wide + 0.05, r.y), w), under = inside(u, vec4(r.x - wide - 0.05, r.y - 0.34, r.z + wide + 0.05, r.y - 0.11), w);
      f.shade *= 1.0 - 0.38 * under * smoothstep(r.y - 0.34, r.y - 0.11, u.y);
      f.wall = mix(f.wall, trim * 1.12, sill); f.tilt.y += 0.5 * sill;
      if (house == 1.0) {
        // A small roof over every window of the finest storeys, and a stone in the middle.
        float top = inside(u, vec4(r.x - 0.2, r.w + 0.12, r.z + 0.2, r.w + 0.22), w);
        f.wall = mix(f.wall, trim * 1.2, top); f.tilt.y += 0.55 * top;
        f.shade *= 1.0 - 0.35 * inside(u, vec4(r.x - 0.2, r.w - 0.02, r.z + 0.2, r.w + 0.12), w);
      }
    }
    float frame = max(max(lines(q.x - r.x, grid.x, bar, w.x), lines(q.y - r.y, grid.y, bar, w.y)), 1.0 - inside(q, vec4(r.xy + bar, r.zw - bar), w));
    vec3 hollow = mix(f.wall * 0.5, f.wall * 0.24, step(r.w, q.y));
    f.wall = mix(f.wall, mix(hollow, leaf, pane), open);
    f.glass = open * pane * (1.0 - frame);
    f.shade *= mix(1.0, mix(1.0, 0.62 + 0.38 * clamp((r.w - q.y) / 0.5, 0.0, 1.0), pane), open);
    f.pane = clamp((q - r.xy) / (r.zw - r.xy), 0.0, 1.0);
    if (house == 3.0) f.pane.x = fract(q.x / 0.75);
    if (house == 1.0 && !ground && cell.y < last - 0.5) {
      // Wrought iron in front of the lower part.
      float rail = inside(u, vec4(r.x - 0.03, r.y + 0.04, r.z + 0.03, r.y + 0.86), w) * max(max(lines(u.x - r.x, 0.098, 0.02, w.x), lines(u.y - r.y - 0.05, 0.78, 0.045, w.y)), lines(length(u - vec2((r.x + r.z) * 0.5, r.y + 0.45)) - 0.06, 0.15, 0.024, w.x));
      f.wall = mix(f.wall, metal, rail); f.glass *= 1.0 - rail;
      // Shutters: some half closed.
      if (tone > 0.45) {
        float h = hash(cell * 1.31 + vec2(f.part * 0.7, seed)), much = h < 0.12 ? 0.39 : 0.0;
        vec3 wood = tone < 0.65 ? vec3(0.09, 0.15, 0.13) : tone < 0.85 ? vec3(0.16, 0.2, 0.24) : vec3(0.3, 0.29, 0.26);
        float left = inside(u, vec4(r.x - 0.35 + much, r.y, r.x - 0.0 + much, r.w), w), right = inside(u, vec4(r.z - much, r.y, r.z + 0.35 - much, r.w), w), both = min(1.0, left + right);
        f.wall = mix(f.wall, wood * (0.75 + 0.5 * lines(u.y, 0.07, 0.035, w.y)), both); f.glass *= 1.0 - both; f.shade = mix(f.shade, 1.0, both); f.tilt.y += 0.25 * both * lines(u.y, 0.07, 0.03, w.y);
      }
    }
    return f;
  }
`;

/** A house near enough to walk past: where its middle stands, its size, and what kind it is. `out` is 1 when its front looks south. */
export interface House { x: number; z: number; w: number; h: number; d: number; house: number; seed: number; out: 1 | -1; }

const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, colour: string): THREE.BufferGeometry => {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), c = new THREE.Color(colour), n = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
};
const tube = (r0: number, r1: number, h: number, at: readonly [number, number, number], colour: string, sides = 14): THREE.BufferGeometry => {
  const g = new THREE.CylinderGeometry(r0, r1, h, sides).translate(...at), c = new THREE.Color(colour), n = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
};
const join = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts.map((g) => { g.deleteAttribute('uv'); return g; }));

/** Things that stick out of walls and stand on roofs. Each stands at the wall, looking along +Z. */
export const ORNAMENTS: Record<'gallery' | 'balcony' | 'bracket' | 'tank' | 'chimney', () => THREE.BufferGeometry> = {
  /** Three metres of a balcony that runs along the whole front. */
  gallery: () => {
    const iron = '#1c1c1d', stone = '#b9ae98', parts = [box(-1.5, -0.14, 0, 1.5, 0, 0.82, stone), box(-1.5, -0.2, 0, 1.5, -0.14, 0.72, stone), box(-1.5, 0.93, 0.74, 1.5, 0.98, 0.79, iron), box(-1.5, 0.1, 0.75, 1.5, 0.13, 0.78, iron), box(-1.5, 0.78, 0.755, 1.5, 0.8, 0.775, iron)];
    for (let i = 0; i < 20; i++) parts.push(box(-1.44 + i * 0.15, 0, 0.757, -1.42 + i * 0.15, 0.93, 0.773, iron));
    for (const x of [-1.12, -0.37, 0.37, 1.12]) { parts.push(new THREE.TorusGeometry(0.16, 0.014, 5, 14).translate(x, 0.46, 0.765)); const g = parts.at(-1)!, c = new THREE.Color(iron); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3)); }
    for (const x of [-0.75, 0.75]) parts.push(box(x - 0.09, -0.56, 0, x + 0.09, -0.2, 0.24, stone), box(x - 0.08, -0.38, 0.24, x + 0.08, -0.2, 0.52, stone));
    return join(parts);
  },
  /** Concrete slab with a painted front and glass at the sides, for one flat. */
  balcony: () => join([box(-1.45, -0.16, 0, 1.45, 0, 1.25, '#a7a398'), box(-1.45, 0.08, 1.17, 1.45, 0.86, 1.21, '#d2cbb9'), box(-1.45, 0.98, 1.16, 1.45, 1.02, 1.22, '#54565a'),
    ...[-1.44, -0.48, 0.48, 1.4].map((x) => box(x, 0, 1.17, x + 0.04, 1, 1.2, '#54565a')), ...[-1.45, 1.41].flatMap((x) => [box(x, 0.98, 0, x + 0.04, 1.02, 1.2, '#54565a'), box(x + 0.01, 0.08, 0.04, x + 0.03, 0.86, 1.17, '#8f9a98')]), box(-0.9, 0, 0.7, -0.45, 0.42, 1.05, '#7a4f33'), box(0.7, 0, 0.3, 1.2, 0.75, 0.55, '#6d7468')]),
  /** Under a cornice. */
  bracket: () => join([box(-0.13, -0.75, 0, 0.13, 0, 0.3, '#93897a'), box(-0.11, -0.45, 0.3, 0.11, 0, 0.55, '#93897a'), box(-0.75, -0.95, 0, 0.75, -0.8, 0.12, '#93897a')]),
  /** A water tank of timber on steel legs. */
  tank: () => join([tube(1.35, 1.35, 2.9, [0, 3.6, 0], '#5a4532', 18), tube(0.05, 1.5, 0.9, [0, 5.5, 0], '#3a3631', 18), ...[2.4, 3.2, 4.0, 4.8].map((y) => tube(1.375, 1.375, 0.06, [0, y, 0], '#2b2a29', 18)), box(-1.3, 2.0, -1.3, 1.3, 2.14, 1.3, '#35332f'),
    ...[-1.1, 1.1].flatMap((x) => [-1.1, 1.1].map((z) => box(x - 0.07, 0, z - 0.07, x + 0.07, 2.05, z + 0.07, '#35332f')))]),
  chimney: () => join([box(-1.1, 0, -0.35, 1.1, 2.3, 0.35, '#7a4a38'), box(-1.18, 2.3, -0.42, 1.18, 2.48, 0.42, '#8f8778'), ...[-0.75, -0.25, 0.25, 0.75].map((x) => tube(0.11, 0.14, 0.55, [x, 2.72, 0], '#9a5a3c', 10))]),
};

/** Where they go on these houses. */
export function ornamentsOf(houses: readonly House[], random: () => number): Record<keyof typeof ORNAMENTS, THREE.Matrix4[]> {
  const places: Record<keyof typeof ORNAMENTS, THREE.Matrix4[]> = { gallery: [], balcony: [], bracket: [], tank: [], chimney: [] };
  for (const b of houses) {
    const fronts = [{ wide: b.w, at: (u: number, y: number) => new THREE.Matrix4().makeRotationY(b.out > 0 ? 0 : Math.PI).setPosition(b.x + u, y, b.z + (b.out * b.d) / 2) }];
    // Across the street the side along the avenue can be seen as well.
    if (b.out > 0) { const inward = -Math.sign(b.x); fronts.push({ wide: b.d, at: (u, y) => new THREE.Matrix4().makeRotationY((inward * Math.PI) / 2).setPosition(b.x + (inward * b.w) / 2, y, b.z + u) }); }
    const floors = Math.round(b.h / 3);
    for (const { wide, at } of fronts) {
      const columns = Math.round(wide / 3), middle = (column: number) => (column + 0.5 - columns / 2) * 3;
      for (let column = 0; column < columns; column++) {
        if (b.house === HOUSE.stone) for (const floor of [2, floors - 2]) if (floor < 9 || b.out > 0) places.gallery.push(at(middle(column), floor * 3 + 0.12));
        if (b.house === HOUSE.flats && column % 3 === 1) for (let floor = 1 + (b.out > 0 ? 0 : 1); floor < floors; floor++) places.balcony.push(at(middle(column), floor * 3 + 0.08));
        if (b.house === HOUSE.brick || b.house === HOUSE.works) places.bracket.push(at(middle(column) - 0.75, b.h), at(middle(column) + 0.75, b.h));
      }
    }
    const roof = (y: number) => new THREE.Matrix4().makeRotationY(random() * 0.3).setPosition(b.x + (random() - 0.5) * (b.w - 5), y, b.z + (random() - 0.5) * (b.d - 5));
    if (b.house === HOUSE.brick || b.house === HOUSE.works) places.tank.push(roof(b.h + 0.5));
    if (b.house === HOUSE.stone) { places.chimney.push(roof(b.h + 3.2), roof(b.h + 3.2)); }
  }
  return places;
}
