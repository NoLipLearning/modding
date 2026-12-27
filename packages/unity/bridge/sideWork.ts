/** What runs in the second engine (Side.cs): the browser game's own worker files, unchanged. */
import './sums';
import { pack } from './parcel';

type Hears = ((e: { data: unknown }) => void) | null;
type Me = { onmessage: Hears; postMessage: (what: unknown) => void; side: unknown };
type Back = { Wanted(id: number): boolean; Done(id: number, json: string, numbers: Uint8Array): void };
const me = globalThis as unknown as Me & { back: Back };
declare function require(path: string): void;

/** A worker file says what it does by setting `onmessage`. */
const load = (file: () => void): Hears => {
  me.onmessage = null;
  file();
  return me.onmessage;
};
const files: Record<string, Hears> = {
  shapes: load(() => require('../../client/src/render/sculpt/shapeWorker')),
  raccoon: load(() => require('../../client/src/render/raccoonWorker')),
};
const STOP = 'nobody waits for it any more';
me.side = {
  work(id: number, kind: string, job: string): void {
    me.postMessage = (what) => {
      if (!me.back.Wanted(id)) throw new Error(STOP);
      const [json, numbers] = pack(what);
      me.back.Done(id, json, numbers);
    };
    try {
      files[kind]!({ data: JSON.parse(job) });
    } catch (e) {
      if ((e as Error).message !== STOP) throw e;
    }
  },
};
