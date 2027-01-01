/**
 * The browser makes the bodies of people who may turn up (medics, the fire crew) and the finest raccoon fur in workers, so
 * that the game never stands still for them. Here they are made in a second engine beside the game (Side.cs, sideWork.ts).
 * build/said.mjs gives the files that hire one this `Worker`. Without `hosts.side` there is none, and as in a browser
 * without workers everything is made at the moment it is needed.
 */
import { unpack } from './parcel';

type Host = {
  Ask(id: number, kind: string, job: string): void;
  Stop(id: number): void;
  Next(): string;
  readonly Size: number;
  Fill(to: Uint8Array): void;
};
const host = (globalThis as { hosts?: { side?: Host } }).hosts?.side;
const hired = new Map<number, Side>();
let last = 0;
let made = 0;
/** For the checks: how many still work at something, and how many things came. */
export const ahead = () => ({ working: hired.size, made });

class Side {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  private readonly id = ++last;
  constructor(private readonly kind: string) {
    hired.set(this.id, this);
  }
  postMessage(job: unknown): void {
    host!.Ask(this.id, this.kind, JSON.stringify(job));
  }
  terminate(): void {
    host!.Stop(this.id);
    hired.delete(this.id);
  }
}
export const Worker = host ? Side : undefined;

/** Once a picture: hands on one thing that is ready. One, since taking in a body part takes a moment as well. */
export function deliver(): void {
  if (!host || !hired.size) return;
  const next = host.Next();
  if (!next) return;
  const cut = next.indexOf('\t');
  const who = hired.get(Number(next.slice(0, cut)));
  const bytes = new Uint8Array(host.Size);
  host.Fill(bytes);
  if (cut + 1 === next.length) who?.onerror?.(new Error('the side engine could not do it'));
  else {
    made++;
    who?.onmessage?.({ data: unpack(next.slice(cut + 1), bytes) });
  }
}
