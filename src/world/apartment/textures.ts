import * as THREE from 'three';

/** Surfaces painted by code. Every texture tiles, and also carries a height map for small relief. */
const lattice = new Float32Array(4096).map((_, i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
});
const mod = (n: number, m: number) => ((n % m) + m) % m;
const cell = (x: number, y: number, seed: number) => lattice[(x * 73 + y * 1259 + seed * 397) & 4095]!;

/** Smooth noise that repeats after `px` by `py` cells. */
function noise(x: number, y: number, px: number, py: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const x0 = mod(ix, px), x1 = mod(ix + 1, px), y0 = mod(iy, py), y1 = mod(iy + 1, py);
  const a = cell(x0, y0, seed), b = cell(x1, y0, seed), c = cell(x0, y1, seed), d = cell(x1, y1, seed);
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}

function fbm(u: number, v: number, px: number, py: number, seed: number, octaves = 4): number {
  let sum = 0, scale = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += noise(u * px, v * py, px, py, seed + i * 7) * scale;
    px *= 2; py *= 2; scale /= 2;
  }
  return sum / (1 - scale * 2 + 1e-9);
}

export interface Surface { map: THREE.Texture; bump: THREE.Texture; }
/** Returns red, green, blue and height, each 0 to 1, for a point on the tile. */
type Paint = (u: number, v: number) => [number, number, number, number];

function surface(width: number, size: number, metresU: number, metresV: number, paint: Paint): Surface {
  const canvases = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width, height: size }));
  const contexts = canvases.map((canvas) => canvas.getContext('2d')!);
  const images = contexts.map((context) => context.createImageData(width, size));
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const [r, g, b, h] = paint((x + 0.5) / width, (y + 0.5) / size);
      images[0]!.data.set([r * 255, g * 255, b * 255, 255], i);
      images[1]!.data.set([h * 255, h * 255, h * 255, 255], i);
    }
  }
  const [map, bump] = canvases.map((canvas, i) => {
    contexts[i]!.putImageData(images[i]!, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1 / metresU, 1 / metresV);
    texture.anisotropy = 8;
    if (i === 0) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  });
  return { map: map!, bump: bump! };
}

const grey = (value: number, height = value): [number, number, number, number] => [value, value, value, height];

/** Oak boards, 14 cm wide, joints staggered. */
export const floorBoards = () => surface(512, 1024, 1.12, 2.24, (u, v) => {
  const board = Math.floor(u * 8);
  const across = u * 8 - board;
  const shift = cell(board, 3, 1);
  const along = mod(v + shift, 1) * 2;
  const half = Math.floor(along);
  const end = along - half;
  const id = board * 2 + half;
  const grain = fbm(u + cell(id, 1, 5), v, 64, 3, id, 4);
  const line = Math.pow(fbm(u + cell(id, 2, 5), v, 128, 2, id + 40, 2), 3);
  const tone = 0.7 + 0.28 * cell(id, 9, 2) + (grain - 0.5) * 0.32 - line * 0.22;
  const gap = Math.min(across, 1 - across) < 0.013 || Math.min(end, 1 - end) < 0.0014 ? 0.35 : 1;
  const t = tone * gap;
  return [0.66 * t, 0.475 * t, 0.315 * t, gap < 1 ? 0 : 0.6 + grain * 0.2];
});

/** Neutral wood grain, coloured per piece. Grain runs along V. */
export const woodGrain = () => surface(512, 512, 0.6, 1.2, (u, v) => {
  const bend = fbm(u, v, 3, 2, 11, 3);
  const grain = fbm(u + bend * 0.09, v, 48, 2, 21, 4);
  const pores = Math.pow(fbm(u, v, 128, 6, 31, 2), 4);
  return grey(0.86 + (grain - 0.5) * 0.42 - pores * 0.3, 0.6 + grain * 0.25 - pores * 0.5);
});

/** Painted plaster: almost flat, with roller texture and faint marks. */
export const plaster = () => surface(512, 512, 1.6, 1.6, (u, v) => {
  const broad = fbm(u, v, 3, 3, 3, 4);
  const fine = fbm(u, v, 90, 90, 9, 2);
  return grey(0.95 + (broad - 0.5) * 0.09, 0.5 + (fine - 0.5) * 0.7);
});

/** Square tiles of 15 cm with grout. */
export const tiles = () => surface(512, 512, 0.6, 0.6, (u, v) => {
  const x = u * 4 % 1, y = v * 4 % 1;
  const edge = Math.min(x, 1 - x, y, 1 - y);
  const tone = 0.93 + 0.06 * cell(Math.floor(u * 4), Math.floor(v * 4), 8) + (fbm(u, v, 5, 5, 2, 3) - 0.5) * 0.04;
  const grout = edge < 0.016;
  return grout ? grey(0.6, 0) : grey(tone, Math.min(1, 0.55 + edge * 6));
});

/** Woven cloth, coloured per piece. */
export const cloth = () => surface(512, 512, 0.32, 0.32, (u, v) => {
  const x = u * 48, y = v * 48;
  const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
  const thread = over ? Math.sin((x % 1) * Math.PI) : Math.sin((y % 1) * Math.PI);
  const worn = fbm(u, v, 4, 4, 5, 4);
  return grey(0.79 + thread * 0.09 + (worn - 0.5) * 0.24, thread);
});

/** One picture drawn on a canvas, for paper, prints and rugs. */
export function picture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
