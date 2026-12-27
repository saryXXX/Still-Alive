import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdaptiveResolution } from '../src/core/AdaptiveResolution';
import { below, chipName, isBuiltIn, levelFor, LEVELS_OF_QUALITY, QUALITY } from '../src/core/quality';
import { loadSettings, storeSettings } from '../src/ui/settings';
import { gradeFor } from '../src/world/finish';
import { Copies, simplified } from '../src/world/simplify';
import { drawWorld, markSolid } from '../src/world/solid';
import { beamAt } from '../src/world/sun';

const INTEL = 'ANGLE (Intel, Intel(R) UHD Graphics (0x0000A788) Direct3D11 vs_5_0 ps_5_0, D3D11)';
const RTX = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU (0x000028E0) Direct3D11 vs_5_0 ps_5_0, D3D11)';

describe('picture quality', () => {
  it('finds the name of the graphics chip', () => {
    expect(chipName(INTEL)).toBe('Intel UHD Graphics');
    expect(chipName(RTX)).toBe('NVIDIA GeForce RTX 4060 Laptop GPU');
    expect(chipName('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)')).toBe('Apple M2');
    expect(chipName('')).toBe('');
  });
  it('begins gently on simple chips', () => {
    expect(levelFor(chipName(INTEL))).toBe('low');
    expect(levelFor(chipName(RTX))).toBe('high');
    expect(levelFor('NVIDIA GeForce GTX 1060')).toBe('medium');
    expect(levelFor('')).toBe('medium');
    expect(levelFor('AMD Radeon Graphics')).toBe('low');
    expect(isBuiltIn('Intel Arc A770 Graphics')).toBe(false);
  });
  it('asks for more on each level and stops at the lowest', () => {
    const maps = LEVELS_OF_QUALITY.map((level) => QUALITY[level].sunMap);
    expect(maps).toEqual([...maps].sort((a, b) => a - b));
    expect(below('high')).toBe('medium');
    expect(below('low')).toBe('low');
  });
  it('notices when even the smallest picture is too slow', () => {
    const play = (r: AdaptiveResolution, fps: number, seconds: number) => { for (let i = 0; i < fps * seconds; i++) r.frame(1 / fps); };
    const slow = new AdaptiveResolution(), quick = new AdaptiveResolution();
    play(slow, 25, 15);
    play(quick, 60, 15);
    expect(slow.struggling).toBeGreaterThan(6);
    expect(quick.struggling).toBe(0);
    slow.reset();
    expect([slow.struggling, slow.scale]).toEqual([0, 1]);
  });

  describe('as a setting', () => {
    beforeEach(() => {
      const kept = new Map<string, string>();
      vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
      return () => vi.unstubAllGlobals();
    });
    it('is kept, and automatic for anything unknown', () => {
      expect(loadSettings().quality).toBe('auto');
      storeSettings({ ...loadSettings(), quality: 'high' });
      expect(loadSettings().quality).toBe('high');
      localStorage.setItem('still-alive.settings', '{"quality":"ultra"}');
      expect(loadSettings().quality).toBe('auto');
    });
  });
});

describe('sun and moon', () => {
  const day = { rise: 6.5, set: 19.5 };
  it('comes up in the east, stands highest at midday and goes down in the west', () => {
    const at = (h: number) => beamAt(h, day).to;
    expect(at(8)[0]).toBeGreaterThan(0.5);
    expect(at(18)[0]).toBeLessThan(-0.5);
    expect(at(13)[1]).toBeGreaterThan(at(9)[1]);
    expect(at(13)[1]).toBeGreaterThan(at(17)[1]);
  });
  it('is always one metre long, above the ground, and never jumps while it shines', () => {
    let before = beamAt(0, day);
    for (let h = 0.05; h < 24; h += 0.05) {
      const now = beamAt(h, day);
      expect(Math.hypot(...now.to)).toBeCloseTo(1, 6);
      expect(now.to[1]).toBeGreaterThanOrEqual(-1e-9);
      const jump = Math.hypot(...now.to.map((v, i) => v - before.to[i]!));
      if (now.moon === before.moon) expect(jump).toBeLessThan(0.05);
      else expect(Math.max(now.strength, before.strength)).toBeLessThan(0.1); // Changes places while neither shines.
      before = now;
    }
  });
  it('stands lower on short days', () => {
    expect(beamAt(12, { rise: 8, set: 16 }).to[1]).toBeLessThan(beamAt(12.5, { rise: 5, set: 20 }).to[1]);
  });
});

describe('fewer triangles', () => {
  const ball = new THREE.SphereGeometry(1, 48, 32);
  it('keeps the size of a shape and its other data', () => {
    const less = simplified(ball, 0.3), count = (g: THREE.BufferGeometry) => g.index!.count / 3;
    expect(count(less)).toBeLessThan(count(ball) / 3);
    expect(Object.keys(less.attributes)).toEqual(Object.keys(ball.attributes));
    less.computeBoundingSphere();
    expect(less.boundingSphere!.radius).toBeCloseTo(1, 1);
    expect(Math.max(...less.index!.array)).toBeLessThan(less.getAttribute('position').count);
  });
  it('draws only copies in view, far ones in the simpler shape', () => {
    const place = (x: number, z: number) => new THREE.Matrix4().makeTranslation(x, 0, z);
    const copies = new Copies(ball, new THREE.MeshBasicMaterial(), [place(0, -5), place(2, -60), place(0, 20)], 0.3, 20);
    const eyes = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
    copies.look(eyes);
    expect(copies.meshes.map((mesh) => mesh.count)).toEqual([1, 1]);
    eyes.rotation.y = Math.PI;
    copies.look(eyes);
    expect(copies.meshes.map((mesh) => mesh.count)).toEqual([1, 0]);
  });
});

describe('drawing what hides things first', () => {
  const mesh = (options: THREE.MeshStandardMaterialParameters) => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(options));
  it('leaves out glass, cut-outs and stickers', () => {
    const wall = mesh({}), sheet = mesh({ side: THREE.DoubleSide }), left = [mesh({ transparent: true }), mesh({ alphaTest: 0.5 }), mesh({ polygonOffset: true }), mesh({ depthWrite: false })];
    markSolid(new THREE.Group().add(wall, sheet, ...left));
    expect([wall, sheet, ...left].map((m) => m.layers.mask !== 1)).toEqual([true, true, false, false, false, false]);
  });
  it('gives everything back as it was', () => {
    const scene = new THREE.Scene(), eyes = new THREE.PerspectiveCamera(), background = scene.background = new THREE.Color('#123456'), clears: boolean[] = [];
    const renderer = { autoClear: true, render: () => clears.push(renderer.autoClear) };
    drawWorld(renderer as unknown as THREE.WebGLRenderer, scene, eyes);
    expect(clears).toEqual([true, false, false]);
    expect([renderer.autoClear, scene.background, scene.overrideMaterial, eyes.layers.mask]).toEqual([true, background, null, 1]);
  });
});

describe('mood of the picture', () => {
  const clear = { cloud: 0, storm: 0, cover: 0, name: 'clear' as const };
  const light = (sun: [number, number, number], ambient: [number, number, number] = [0.3, 0.3, 0.3]) => ({ sun, ambient, zenith: ambient, horizon: ambient }) as Parameters<typeof gradeFor>[0];
  it('is warm at sunset and pale in a storm, and never strong', () => {
    const noon = gradeFor(light([1, 0.95, 0.9]), clear, false), evening = gradeFor(light([1, 0.5, 0.25]), clear, false), storm = gradeFor(light([0.2, 0.2, 0.2]), { ...clear, cloud: 1, storm: 1 }, false);
    expect(evening.tint[0]).toBeGreaterThan(noon.tint[0]);
    expect(evening.tint[2]).toBeLessThan(noon.tint[2]);
    expect(storm.colour).toBeLessThan(noon.colour);
    for (const mood of [noon, evening, storm]) for (const v of [...mood.tint, mood.contrast]) expect(Math.abs(v - 1)).toBeLessThan(0.12);
  });
});
