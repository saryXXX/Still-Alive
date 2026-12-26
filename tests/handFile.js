import { readFileSync } from 'node:fs';
export { existsSync, readFileSync } from 'node:fs';

/** The packed hand, as the game downloads it. */
export function handFile() {
  const file = readFileSync('public/world/hand.mesh');
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
}
