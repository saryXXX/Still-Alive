import { expect, it } from 'vitest';
import { size } from '../src/world/apartment/models.json';
import { readModels } from '../src/world/apartment/models';

const file = new Uint8Array(size);

it('accepts the complete model file', async () => {
  expect((await readModels(new Response(file))).byteLength).toBe(file.length);
});

it('reports a model file that arrives empty, cut or missing', async () => {
  // Download managers answer 204 with nothing in it.
  await expect(readModels(new Response(null, { status: 204 }))).rejects.toThrow('0 of');
  await expect(readModels(new Response(file.slice(0, 5000)))).rejects.toThrow('5000 of');
  await expect(readModels(new Response('', { status: 404 }))).rejects.toThrow('404');
});
