/** What compare.mjs runs in Unity's JavaScript engine. Program.cs calls `page.*`, turns the clock and looks at what arrives. */
import '../../../packages/unity/bridge/ui/around';
import { ring } from '../../../packages/unity/bridge/web';
import * as beta from '../../../packages/client/src/beta';
import * as report from '../../../packages/client/src/report';
import * as bugs from '../../../packages/unity/bridge/bugs';
import { films } from '../../../packages/unity/bridge/record';
import { sendClipToSentry } from '../../../packages/unity/bridge/sentry';

const g = globalThis as unknown as Record<string, unknown>;
const canvas = {} as HTMLCanvasElement;
const sound = () => ({}) as MediaStream;
const said: string[] = [];
const say = (what: string, v: unknown) => void said.push(`${what} ${JSON.stringify(v)}`);
const url = () => g.server as string;

/** Every report there is, and every answer a server can give. */
const REPORTS: Parameters<typeof report.sendReport>[0][] = [
  { kind: 'bug', text: 'The dog is “inside” the car 🐕\nand barks', context: { build: 'x 2026', call: 'traffic-stop', seed: 7, coop: undefined, fps: 60 } },
  { kind: 'rating', text: '(no comment)', context: { score: 8, favorite: true, film: 'none' } },
  { kind: 'scene', text: 'ok', context: {} },
  { kind: 'crash', text: 'a is undefined', stack: 'at b (c.js:1:2)' },
  { kind: 'bug', text: 'nothing with it' },
]; // prettier-ignore
const EVENTS: beta.BetaEvent[] = [
  { type: 'session' },
  { type: 'start', what: 'daily' },
  { type: 'callDone', grade: 'B' },
  { type: 'shiftDone', n: 3 },
  { type: 'fun', score: 9 },
];

let clip: ReturnType<typeof bugs.createBugClipRecorder>;
let call: ReturnType<typeof bugs.createCallRecorder>;
let on = true;
let numbers: ReturnType<typeof bugs.createBeta>;
g.page = {
  tick(now: number) {
    ring(now);
    films();
  },
  said: () => said.splice(0).join('\n'),
  /** The bodies the browser's own code sends: reports, then numbers. */
  theirs: () => {
    const all: string[] = [];
    const fetcher = (_: string, how: { body: string }) => (all.push(how.body), Promise.reject(new Error('')));
    for (const r of REPORTS) void report.sendReport(r, url(), fetcher as unknown as typeof fetch);
    const store = { getItem: () => 'abcdefgh1234', setItem() {} } as unknown as Storage;
    const b = beta.createBeta({ enabled: () => true, url: 'u', store, send: (_u, body) => all.push(body) });
    for (const e of EVENTS) b.track(e);
    b.close('menu');
    for (let i = 0; i < 41; i++) b.track({ type: 'session' });
    return all.join('\n');
  },
  async ours() {
    for (const r of REPORTS) await bugs.sendReport(r);
    numbers = bugs.createBeta({ enabled: () => on, url: url().replace('report', 'stats') });
    for (const e of EVENTS) numbers.track(e);
    numbers.close('menu');
    for (let i = 0; i < 41; i++) numbers.track({ type: 'session' });
    say('waiting', numbers.pending);
    // Turned off: what waits is dropped, and nothing is counted.
    on = false;
    numbers.flush();
    numbers.track({ type: 'session' });
    numbers.close('menu');
    say('waiting', numbers.pending);
  },
  ask: async (n: number) => say(`answer ${n}`, await bugs.sendReport({ kind: 'bug', text: `answer ${n}` })),
  /** What the browser's code makes of the same answers. */
  asked: async (n: number, status: number, body: string) => {
    const back = { ok: status < 300, status, json: async () => JSON.parse(body) as unknown };
    const fetcher = async () => (status ? back : Promise.reject(new Error('')));
    say(`answer ${n}`, await report.sendReport({ kind: 'bug', text: 'x' }, 'u', fetcher as unknown as typeof fetch)); // prettier-ignore
  },
  begin() {
    clip = bugs.createBugClipRecorder(canvas, sound);
    call = bugs.createCallRecorder(canvas, sound);
  },
  play: (playing: boolean, paused: boolean) => clip.tick(16, playing, paused),
  rate: (paused: boolean) => call.tick(16, paused),
  recording: () => clip.recording,
  take: async () => say('clip', await clip.take()),
  takeCall: async () => say('call', await call.take()),
  stopCall: () => call.stop(),
  async film() {
    const c = await clip.take();
    const more = [{ filename: 'replay.json.gz', data: (await bugs.zipJson({ a: 'é', b: [1, 2] }))! }];
    say('film', !!(await sendClipToSentry('words', c!, 'a.mp4', { seed: 7, call: undefined }, more)));
  },
  watch: () => bugs.installCrashReporter(() => ({ build: 'x', mode: 'play', call: 'traffic-stop', seed: 7, coop: 'room ABCD', fps: 60 })),
  hosted: () => bugs.isHostedGame(),
}; // prettier-ignore
