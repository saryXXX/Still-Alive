import { synthesize, type SoundName } from './synth';

/** Runs in a background thread and generates one sound after another. */
const thread = self as unknown as { onmessage: (event: MessageEvent<[SoundName, number][]>) => void; postMessage(data: unknown, transfer: Transferable[]): void };
thread.onmessage = ({ data }) => {
  for (const [name, variant] of data) {
    const samples = synthesize(name, variant);
    thread.postMessage({ key: `${name}${variant}`, samples }, [samples.buffer as ArrayBuffer]);
  }
};
