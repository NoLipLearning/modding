import { describe, expect, test } from 'vitest';
import { healthUrl } from '../src/ui/coopOnline';

describe('co-op server health check address', () => {
  test('sits next to the WebSocket address', () => {
    expect(healthUrl('wss://critical-incident.onrender.com/ws')).toBe(
      'https://critical-incident.onrender.com/health',
    );
    expect(healthUrl('ws://localhost:8787/ws')).toBe('http://localhost:8787/health');
    expect(healthUrl('wss://x.example/game/ws?x=1')).toBe('https://x.example/game/health');
  });
});
