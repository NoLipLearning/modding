import { it, expect, vi, afterEach } from 'vitest';
const look = { skin: 1, hair: 2, top: 3, bottom: 4 };
const jobs: WorkerDouble[] = [];
class WorkerDouble {
  onmessage?: (e: { data: null }) => void;
  onerror?: () => void;
  terminate() {}
  postMessage = vi.fn();
  constructor() {
    jobs.push(this);
  }
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  jobs.length = 0;
});
it('drops requests without a worker', async () => {
  vi.stubGlobal('Worker', undefined);
  const { sculptAhead } = await import('../src/render/sculpt/ahead');
  for (let i = 0; i < 100; i++) sculptAhead([{ ...look, skin: i }]);
  vi.stubGlobal('Worker', WorkerDouble);
  sculptAhead([look]);
  expect(jobs[0]!.postMessage.mock.calls[0]![0].looks.length).toBe(1);
});
it('coalesces repeated requests', async () => {
  const { sculptAhead } = await import('../src/render/sculpt/ahead');
  vi.stubGlobal('Worker', WorkerDouble);
  for (let i = 0; i < 60; i++) sculptAhead([{ ...look }]);
  jobs[0]!.onmessage!({ data: null });
  expect(jobs).toHaveLength(1);
});
it('bounds pending work and drops failed jobs', async () => {
  const { sculptAhead } = await import('../src/render/sculpt/ahead');
  vi.stubGlobal('Worker', WorkerDouble);
  for (let i = 0; i < 1000; i++) sculptAhead([{ ...look, skin: i }]);
  jobs[0]!.onmessage!({ data: null });
  const pending = jobs[1]!.postMessage.mock.calls[0]![0].looks;
  expect(pending).toHaveLength(64);
  expect(pending[0].skin).toBe(999);
  jobs[1]!.onerror!();
  expect(jobs[1]!.onmessage).toBeNull();
  for (let i = 0; i < 30; i++) sculptAhead([{ ...look, skin: i }]);
  expect(jobs.length).toBe(2);
});
it('falls back if worker construction fails', async () => {
  const { sculptAhead } = await import('../src/render/sculpt/ahead');
  vi.stubGlobal(
    'Worker',
    class {
      constructor() {
        throw Error('blocked');
      }
    },
  );
  expect(() => sculptAhead([look])).not.toThrow();
});
