import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';

const PHYSICS = 'world/physics.mesh';
/** The physics engine carries its program as text inside its code, a third larger than it is and always loaded before the title. */
const EMBEDDED = /\w+\.toByteArray\("(AGFzbQ[^"]+)"\)/;

/**
 * Tells the game how large every file is, so that progress is real and incomplete files are noticed.
 * A mark made from its content goes into its address: browsers keep files for a while, and an older one would not fit a new version.
 * In a build it also takes the physics program out of the code and makes it a file of its own.
 */
export function files() {
  let program;
  return {
    name: 'files', enforce: 'pre',
    config(_, { command }) {
      const marks = {}, mark = (name, bytes) => { marks[name] = createHash('sha256').update(bytes).digest('hex').slice(0, 10); return bytes.length; };
      const sizes = Object.fromEntries(['world', 'voice', 'sound'].flatMap((folder) => readdirSync(`public/${folder}`).filter((file) => !file.endsWith('.txt')).map((file) => [`${folder}/${file}`, mark(`${folder}/${file}`, readFileSync(`public/${folder}/${file}`))])));
      if (command === 'build') {
        const code = readFileSync(createRequire(import.meta.url).resolve('@dimforge/rapier3d-compat').replace(/\.cjs$/, '.mjs'), 'utf8');
        const found = EMBEDDED.exec(code);
        if (!found) throw new Error('The physics program was not found. See tools/files.js.');
        program = gzipSync(Buffer.from(found[1], 'base64'), { level: 9 });
        sizes[PHYSICS] = mark(PHYSICS, program);
      }
      return { define: { __FILES__: JSON.stringify(sizes), __MARKS__: JSON.stringify(marks) } };
    },
    transform(code, id) {
      if (program && /rapier\.mjs/.test(id)) return { code: code.replace(EMBEDDED, 'globalThis.physicsProgram'), map: null };
    },
    generateBundle() { if (program) this.emitFile({ type: 'asset', fileName: PHYSICS, source: program }); },
  };
}
