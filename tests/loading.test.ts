import { existsSync, readFileSync } from './handFile';
import { afterEach, expect, it, vi } from 'vitest';
import { FILES, download, progressOf, unzip } from '../src/core/download';
import { DISTRICT_FILES, boundsOf, reader } from '../src/world/apartment/models';
import data from '../src/world/apartment/models.json';

const HAND = 'world/hand.mesh', size = FILES[HAND]!;
const answers = (...list: (() => Response)[]) => {
  const fetch = vi.fn(async () => (list.length > 1 ? list.shift()! : list[0]!)());
  vi.stubGlobal('fetch', fetch);
  return fetch;
};
afterEach(() => vi.unstubAllGlobals());

it('accepts a complete file and counts what arrived', async () => {
  answers(() => new Response(new Uint8Array(size).fill(7)));
  const loading = download(HAND, 0);
  expect(progressOf([HAND]).done).toBe(0);
  expect((await loading).every((byte) => byte === 7)).toBe(true);
  expect(progressOf([HAND])).toEqual({ done: size, total: size });
});

it('asks for the file of this very version, not for whatever the browser kept', async () => {
  const fetch = answers(() => new Response(new Uint8Array(size)));
  await download(HAND, 0);
  const mark = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(readFileSync(`public/${HAND}`))))].map((byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 10);
  expect((fetch.mock.calls as unknown as string[][])[0]![0]).toMatch(new RegExp(`${HAND}\\?v=${mark}$`));
});

it('counts a file while it is still arriving', async () => {
  let send!: ReadableStreamDefaultController<Uint8Array>;
  answers(() => new Response(new ReadableStream({ start: (controller) => { send = controller; } })));
  const loading = download(HAND, 0);
  send.enqueue(new Uint8Array(1000));
  await vi.waitFor(() => expect(progressOf([HAND]).done).toBe(1000));
  send.enqueue(new Uint8Array(size - 1000));
  send.close();
  expect((await loading).length).toBe(size);
});

it('tries again when the connection breaks', async () => {
  const fetch = answers(() => new Response(new Uint8Array(5000)), () => { throw new TypeError('Failed to fetch'); }, () => new Response(new Uint8Array(size)));
  expect((await download(HAND, 0)).length).toBe(size);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('reports a file that arrives empty, cut, too long or missing', async () => {
  // Download managers answer 204 with nothing in it.
  answers(() => new Response(null, { status: 204 }));
  await expect(download(HAND, 0)).rejects.toThrow('0 of');
  answers(() => new Response(new Uint8Array(5000)));
  await expect(download(HAND, 0)).rejects.toThrow('5000 of');
  answers(() => new Response(new Uint8Array(size + 1)));
  await expect(download(HAND, 0)).rejects.toThrow(`${size + 1} of`);
  answers(() => new Response('', { status: 404 }));
  await expect(download(HAND, 0)).rejects.toThrow('404');
  expect(progressOf([HAND]).done).toBe(0);
});

it('looks for the street where the game lies, also from the second thread', async () => {
  // Online that thread lies in a folder of its own, so a path without a beginning led nowhere.
  const second: { onmessage?: (event: unknown) => Promise<void> } = {}, told = vi.fn();
  vi.stubGlobal('self', second); vi.stubGlobal('postMessage', told);
  await import('../src/stream/packed.worker');
  const fetch = answers(() => new Response(new Uint8Array(readFileSync('public/world/blocks_0_0.mesh'))));
  await second.onmessage!({ data: { id: 1, sector: 's:0:0', root: 'https://somewhere.test/Still-Alive/' } });
  expect((fetch.mock.calls as unknown as string[][])[0]![0]).toMatch(/^https:\/\/somewhere\.test\/Still-Alive\/world\/blocks_0_0\.mesh\?v=/);
  expect(told.mock.calls[0]![0].shapes.length).toBeGreaterThan(0);
});

it.each(['models', 'district'])('unpacks every model completely: %s', async (file) => {
  const bytes = await unzip(new Uint8Array(readFileSync(`public/world/${file}.mesh`)));
  const read = reader(bytes);
  let used = 0;
  for (const [name, model] of Object.entries(data.models)) if ('district' in model === (file === 'district')) for (const { vertices, count } of model.meshes) {
    const position = read(new Int16Array(vertices * 3), 3), normal = read(new Int8Array(vertices * 4), 3, 4);
    read(new Uint16Array(vertices * 2), 2);
    const index = read(new Uint16Array(count), 1);
    used += vertices * 13 + count * 2;
    let highest = 0;
    for (const i of index) highest = Math.max(highest, i);
    expect(highest, name).toBe(vertices - 1);
    expect(boundsOf(name as keyof typeof data.models).max[1]).toBeGreaterThan(0);
    expect(position.some((v) => v !== 0)).toBe(true);
    // Directions are one long, whatever way they point.
    let off = 0;
    for (let i = 0; i < normal.length; i += 4) off = Math.max(off, Math.abs(Math.hypot(normal[i]!, normal[i + 1]!, normal[i + 2]!) - 127));
    expect(off, name).toBeLessThan(3);
  }
  expect(used).toBe(bytes.length);
});

it('finds every picture the models name, and packs none that is not used', () => {
  const named = new Set(Object.values(data.materials).flatMap((m) => ['colour', 'normal', 'rough'].flatMap((key) => (m as Record<string, unknown>)[key] as string ?? [])));
  for (const file of named) expect(existsSync(`public/world/${file}.webp`), file).toBe(true);
  const other = /^world\/(boards|wall|slate|wood|cloth|wool|carpet|city|asphalt|pavement|terrazzo|brick|concrete|oldBrick|plaster|cobbles|parquet|oldBoards|wallpaper|grass|leaves|workFloor)_[cnmr]\.webp$|^world\/skies\.webp$/;
  const spare = Object.keys(FILES).filter((file) => file.endsWith('.webp') && file.startsWith('world/') && !other.test(file) && !/^world\/people_[fm]\d_[cnh]\.webp$/.test(file) && !named.has(file.slice(6, -5)));
  expect(spare).toEqual([]);
});

it('keeps what the street needs out of the wait before playing', () => {
  expect(DISTRICT_FILES).toContain('world/district.mesh');
  expect(DISTRICT_FILES).toContain('world/asphalt_c.webp');
  for (const file of ['world/models.mesh', 'world/boards_c.webp', 'world/city_c.webp', 'world/hand.mesh', 'world/cardboard_box_01_c.webp', 'world/modular_fire_escape_01_c.webp']) expect(DISTRICT_FILES).not.toContain(file);
  const size = (files: readonly string[]) => files.reduce((sum, file) => sum + FILES[file]!, 0);
  expect(size(DISTRICT_FILES)).toBeGreaterThan(1e6);
});
