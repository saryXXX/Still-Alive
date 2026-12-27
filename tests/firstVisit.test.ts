import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { run } from './apartmentHelpers';
import { FILES } from '../src/core/download';
import { emptyShape } from '../src/world/apartment/models';
import { LAYERS } from '../src/world/layers';
import { Warmer } from '../src/world/warm';

// What only a player sees who was never here before: found while playing on the RTX 4060 with an empty browser.

it('keeps every lamp when the flat is out of sight', () => {
  const lamps = () => { let n = 0; run.apartment.root.traverseVisible((object) => { if (object instanceof THREE.Light) n++; }); return n; };
  const all = lamps();
  expect(all).toBeGreaterThan(5);
  run.apartment.visible = false;
  expect(lamps()).toBe(all);
});

it('stands in for late shapes with one that has normals', () => {
  expect(emptyShape().getAttribute('normal')).toBeDefined();
  expect(emptyShape().getAttribute('position').count).toBe(0);
});

it('gives no sound a name that download managers look for', () => {
  expect(Object.keys(FILES).filter((file) => /\.(mp3|wav|ogg|m4a|zip|mp4)$/.test(file))).toEqual([]);
  expect(Object.keys(FILES).filter((file) => file.endsWith('.sound')).length).toBeGreaterThan(50);
});

it('draws a new place only after its surfaces were built beside the game', async () => {
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  scene.add(mesh);
  let built!: () => void;
  const render = vi.fn(), compileAsync = vi.fn(() => new Promise<void>((done) => { built = done; }));
  const renderer = { render, compileAsync, shadowMap: {}, getViewport: (v: THREE.Vector4) => v, getRenderTarget: () => null, setRenderTarget: () => {}, setViewport: () => {} } as unknown as THREE.WebGLRenderer;
  const warmer = new Warmer([mesh]);
  for (let i = 0; i < 3; i++) warmer.step(renderer, scene, null);
  expect([compileAsync.mock.calls.length, render.mock.calls.length, warmer.done]).toEqual([1, 0, false]);
  expect(mesh.layers.isEnabled(LAYERS.warm)).toBe(false);
  built();
  await vi.waitFor(() => { warmer.step(renderer, scene, null); expect(render).toHaveBeenCalledTimes(1); });
  expect(warmer.done).toBe(true);
});
