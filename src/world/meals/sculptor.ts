import { pack, sculptAll, type Part } from './shapes';

/** Runs in a background thread. */
const thread = self as unknown as { onmessage: (event: MessageEvent<Part>) => void; postMessage(data: unknown, transfer: Transferable[]): void };
thread.onmessage = ({ data }) => {
  const shapes = [...sculptAll(data)].map(([name, shape]) => pack(name, shape));
  thread.postMessage(shapes, shapes.flatMap(({ position, normal, color, index }) => [position.buffer, normal.buffer, color.buffer, index.buffer] as Transferable[]));
};
