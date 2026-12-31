/** Bytes of every file the game downloads by itself, counted when the game is built. See vite.config.ts. */
declare const __FILES__: Record<string, number>;
export const FILES: Readonly<Record<string, number>> = __FILES__;
/** Changes whenever the content of the file does, so that a browser never answers with the file of an older version. */
declare const __MARKS__: Record<string, string>;
const MARKS: Readonly<Record<string, string>> = __MARKS__;

const received = new Map<string, number>();
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** How much of these files has really arrived. */
export function progressOf(files: readonly string[]): { done: number; total: number } {
  let done = 0, total = 0;
  for (const file of files) { total += FILES[file] ?? 0; done += received.get(file) ?? 0; }
  return { done, total };
}

async function attempt(file: string, root: string): Promise<Uint8Array<ArrayBuffer>> {
  received.set(file, 0);
  const answer = await fetch(`${root}${file}?v=${MARKS[file] ?? 0}`);
  if (!answer.ok) throw new Error(`${file}: status ${answer.status}`);
  const size = FILES[file];
  if (size === undefined) throw new Error(`${file} is not part of the game`);
  const bytes = new Uint8Array(size), stream = answer.body?.getReader();
  let at = 0;
  for (let part = await stream?.read(); part && !part.done; part = await stream!.read()) {
    if (at + part.value.length <= size) bytes.set(part.value, at);
    at += part.value.length;
    received.set(file, Math.min(at, size));
  }
  // Extensions and download managers can empty or cut a file.
  if (at !== size) throw new Error(`${file}: ${at} of ${size} bytes arrived`);
  return bytes;
}

/** Fetches one file completely. A connection that breaks gets two more chances. */
export async function download(file: string, wait = 800, root: string = import.meta.env.BASE_URL): Promise<Uint8Array<ArrayBuffer>> {
  for (let left = 2; ; left--) {
    try { return await attempt(file, root); } catch (error) {
      received.set(file, 0);
      if (left === 0) throw error;
      await pause(wait);
    }
  }
}

export async function unzip(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
