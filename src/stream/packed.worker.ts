import { download, unzip } from '../core/download';
import { fileOf, readShapes } from './packed';

/** Fetches and unpacks shapes in a second thread, so the picture never waits for them. */
export interface Asked { id: number; sector: string; }
self.onmessage = async ({ data: { id, sector } }: MessageEvent<Asked>) => {
  try {
    const shapes = readShapes(await unzip(await download(fileOf(sector))));
    postMessage({ id, shapes }, { transfer: shapes.flatMap(({ position, normal, uv, colour, index }) => [position.buffer, normal.buffer, uv.buffer, colour.buffer, index.buffer]) as Transferable[] });
  } catch (error) { postMessage({ id, error: String(error) }); }
};
