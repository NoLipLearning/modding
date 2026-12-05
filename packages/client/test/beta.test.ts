import { describe, expect, test } from 'vitest';
import { createBeta, quitWhere } from '../src/beta';

const memStore = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  } as unknown as Storage;
};

describe('beta numbers in the game (B2)', () => {
  test('sends counted events with a random id, and nothing else', () => {
    const sent: { url: string; body: string }[] = [];
    const b = createBeta({
      enabled: () => true,
      url: 'http://x/stats',
      store: memStore(),
      send: (url, body) => sent.push({ url, body }),
    });
    b.track({ type: 'session' });
    b.track({ type: 'callDone', grade: 'B' });
    b.flush();
    expect(sent).toHaveLength(1);
    const j = JSON.parse(sent[0]!.body) as { id: string; events: unknown[] };
    expect(j.id).toMatch(/^[a-z0-9]{12}$/);
    expect(j.events).toEqual([{ type: 'session' }, { type: 'callDone', grade: 'B' }]);
    expect(Object.keys(j).sort()).toEqual(['events', 'id']);
  });

  test('with the switch off, nothing is sent', () => {
    let on = false;
    const sent: string[] = [];
    const b = createBeta({
      enabled: () => on,
      url: 'u',
      store: memStore(),
      send: (_u, body) => sent.push(body),
    });
    b.track({ type: 'session' });
    b.close('menu');
    b.flush();
    expect(sent).toEqual([]);
    // Turned off after counting: what was waiting is dropped, not sent.
    on = true;
    b.track({ type: 'session' });
    on = false;
    b.flush();
    expect(sent).toEqual([]);
  });

  test('the quit point is said in plain words', () => {
    expect(quitWhere('menu', false, false, false)).toBe('menu');
    expect(quitWhere('play', true, true, false)).toBe('ride');
    expect(quitWhere('play', true, false, true)).toBe('call');
    expect(quitWhere('review', false, false, false)).toBe('review');
  });
});
