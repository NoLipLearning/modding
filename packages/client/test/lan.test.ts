import { describe, expect, it } from 'vitest';
import { decodeLan, encodeLan, lanCode, lanPage, lanWs, readJoinCode, LAN_PORT } from '../src/net/lan';

describe('network codes (plan D5)', () => {
  it('a host address and port survive the trip through a code', () => {
    for (const ip of [
      '192.168.1.23',
      '10.0.0.5',
      '172.16.254.1',
      '192.168.255.255',
      '0.0.0.0',
      '255.255.255.255',
    ])
      for (const port of [LAN_PORT, LAN_PORT + 3]) {
        const net = encodeLan({ ip, port });
        expect(net).toMatch(/^[A-HJ-NP-Z2-9]{7}$/);
        expect(decodeLan(net)).toEqual({ ip, port });
      }
  });

  it('refuses what cannot be a code', () => {
    expect(encodeLan({ ip: '192.168.1', port: LAN_PORT })).toBe('');
    expect(encodeLan({ ip: '192.168.1.300', port: LAN_PORT })).toBe('');
    expect(encodeLan({ ip: '192.168.1.2', port: 9000 })).toBe('');
    expect(decodeLan('ABC')).toBeNull();
    expect(decodeLan('ABCDEF1')).toBeNull(); // 1 is not a code letter
    expect(decodeLan('9999999')).toBeNull(); // past the last address
  });

  it('Join reads a room code or a network code, however it is typed', () => {
    expect(readJoinCode(' wxyz ')).toEqual({ room: 'WXYZ', host: null });
    const host = { ip: '192.168.1.23', port: LAN_PORT + 1 };
    const code = lanCode(host, 'wxyz');
    expect(code).toMatch(/^.{4}-.{3}-WXYZ$/);
    expect(readJoinCode(code)).toEqual({ room: 'WXYZ', host });
    expect(readJoinCode(code.toLowerCase().replace(/-/g, ' '))).toEqual({ room: 'WXYZ', host });
    expect(readJoinCode('WXY')).toBeNull();
    expect(readJoinCode('WX1Z')).toBeNull();
    expect(readJoinCode(code.slice(0, -1))).toBeNull();
  });

  it('gives the addresses for the app and for a browser', () => {
    const host = { ip: '10.0.0.5', port: LAN_PORT };
    expect(lanWs(host)).toBe('ws://10.0.0.5:8787/ws');
    expect(lanPage(host, 'WXYZ')).toBe('http://10.0.0.5:8787/?room=WXYZ');
  });
});
