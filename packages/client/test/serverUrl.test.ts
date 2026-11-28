import { describe, expect, test } from 'vitest';
import { joinLink, serverUrl } from '../src/net/coop';

const at = (href: string) => {
  const u = new URL(href);
  return {
    href: u.href,
    search: u.search,
    protocol: u.protocol,
    host: u.host,
    hostname: u.hostname,
  } as Location;
};
const withMeta = (content: string | null) =>
  ({
    querySelector: () => (content === null ? null : { getAttribute: () => content }),
  }) as unknown as Document;

describe('where co-op connects', () => {
  test('locally it looks for the server on port 8787', () => {
    expect(serverUrl(at('http://localhost:5173/'), withMeta(null))).toBe('ws://localhost:8787/ws');
  });

  test('a page served by the hosted game server connects back to the same address', () => {
    expect(serverUrl(at('https://critical-incident.onrender.com/?room=ABCD'), withMeta('same-origin'))).toBe(
      'wss://critical-incident.onrender.com/ws',
    );
    expect(serverUrl(at('http://localhost:8787/'), withMeta('same-origin'))).toBe('ws://localhost:8787/ws');
  });

  test('?server= in the link wins', () => {
    expect(serverUrl(at('https://x.example/?server=wss://y.example/ws'), withMeta('same-origin'))).toBe(
      'wss://y.example/ws',
    );
  });

  test('the join link on the hosted game is that address with the room code', () => {
    expect(joinLink('ABCD', at('https://critical-incident.onrender.com/'))).toBe(
      'https://critical-incident.onrender.com/?room=ABCD',
    );
  });
});
