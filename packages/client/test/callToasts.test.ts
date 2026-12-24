import { afterEach, expect, test, vi } from 'vitest';
import { clearCallToasts } from '../src/ui/code4Toast';

afterEach(() => vi.unstubAllGlobals());

test('the toasts of a call are gone when its report comes up', () => {
  const up = new Set(['code4Toast', 'searchToast', 'secretToast', 'review']);
  vi.stubGlobal('document', {
    getElementById: (id: string) => (up.has(id) ? { remove: () => up.delete(id) } : null),
  });
  clearCallToasts();
  expect([...up]).toEqual(['review']);
});
