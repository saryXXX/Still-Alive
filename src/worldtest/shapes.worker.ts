import { Sectors } from '../geo/sectors';
import type { Detail } from '../stream/Streaming';
import { farShape, shapeOf, type Piece } from './shapes';

/** Works out shapes in a second thread, so the picture never waits for them. */
export type Question = { id: number; seed: number; size: number; at?: { ix: number; iz: number; detail: Detail } };
let sectors: Sectors | null = null;
const buffers = ({ position, normal, colour, index }: Piece) => [position.buffer, normal.buffer, colour.buffer, index.buffer];
self.onmessage = ({ data }: MessageEvent<Question | { used: unknown }>) => {
  // Nothing to do with them. They only have to be tidied up here, where no picture waits.
  if ('used' in data) return;
  const { id, seed, size, at } = data;
  if (sectors?.seed !== seed || sectors.size !== size) sectors = new Sectors(seed, size);
  if (!at) { const far = farShape(sectors); return postMessage({ id, far }, { transfer: [...buffers(far.ground), far.blocks.buffer] }); }
  const sector = sectors.get(at.ix, at.iz)!, shape = shapeOf(sector, sectors.lines(sector), at.detail);
  postMessage({ id, shape }, { transfer: [...shape.pieces.flatMap(buffers), shape.solids.buffer, ...(shape.heights ? [shape.heights.buffer] : [])] });
};
