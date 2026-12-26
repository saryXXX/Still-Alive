import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';

const PHYSICS = 'world/physics.mesh';
/** The physics engine carries its program as text inside its code, a third larger than it is and always loaded before the title. */
const EMBEDDED = /\w+\.toByteArray\("(AGFzbQ[^"]+)"\)/;

/**
 * Tells the game how large every file is, so that progress is real and incomplete files are noticed.
 * In a build it also takes the physics program out of the code and makes it a file of its own.
 */
export function files() {
  let program;
  return {
    name: 'files', enforce: 'pre',
    config(_, { command }) {
      const sizes = Object.fromEntries(['world', 'voice', 'sound'].flatMap((folder) => readdirSync(`public/${folder}`).filter((file) => !file.endsWith('.txt')).map((file) => [`${folder}/${file}`, statSync(`public/${folder}/${file}`).size])));
      if (command === 'build') {
        const code = readFileSync(createRequire(import.meta.url).resolve('@dimforge/rapier3d-compat').replace(/\.cjs$/, '.mjs'), 'utf8');
        const found = EMBEDDED.exec(code);
        if (!found) throw new Error('The physics program was not found. See tools/files.js.');
        program = gzipSync(Buffer.from(found[1], 'base64'), { level: 9 });
        sizes[PHYSICS] = program.length;
      }
      return { define: { __FILES__: JSON.stringify(sizes) } };
    },
    transform(code, id) {
      if (program && /rapier\.mjs/.test(id)) return { code: code.replace(EMBEDDED, 'globalThis.physicsProgram'), map: null };
    },
    generateBundle() { if (program) this.emitFile({ type: 'asset', fileName: PHYSICS, source: program }); },
  };
}
