// Works out the shapes of the streets behind the barriers and writes public/world/blocks_*.mesh.
// Run after every change of src/world/district/blockShell.ts, northShell.ts, turned.ts, fronts.ts or barrier.ts: node tools/pack-block.mjs
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', cacheDir: 'node_modules/.vite-tool' });
const { packShell, markOf } = await vite.ssrLoadModule('/src/stream/pack.ts'), { fileOf, readShapes } = await vite.ssrLoadModule('/src/stream/packed.ts'), { ALL_PARTS } = await vite.ssrLoadModule('/src/world/district/layout.ts');
const marks = {};
for (const sector of ALL_PARTS) {
  const bytes = packShell(sector), small = gzipSync(bytes, { level: 9 }), shapes = readShapes(bytes);
  writeFileSync(`public/${fileOf(sector)}`, small);
  marks[sector] = markOf(bytes);
  console.log(sector, `${(small.length / 1024).toFixed(0)} KB`, `${shapes.reduce((n, s) => n + s.index.length / 3, 0)} triangles`, shapes.map((s) => `${s.material} ${s.index.length / 3}`).join(', '));
}
writeFileSync('src/world/district/block.json', `${JSON.stringify(marks, null, 2)}\n`);
await vite.close();
