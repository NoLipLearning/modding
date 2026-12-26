import { describe, expect, test } from 'vitest';
import {
  applyShiftTick,
  applyTick,
  restoreShift,
  shiftHash,
  shiftWorld,
  type Shift,
  emptyInput,
  InputQueue,
  NET_VERSION,
  restore,
  stateHash,
  toWire,
  type ServerMsg,
  type World,
} from '@ci/sim';
import { officerHit } from '../../sim/src/combat';
import { EMPTY_TICKS, QUIET_TICKS, Lobby, loadContent, TickMeter, type Session } from '../src/index';

const content = loadContent();

/** A fake player: everything the server sends them, and the world they step from it. */
class Player {
  inbox: ServerMsg[] = [];
  world: World | null = null;
  shift: Shift | null = null;
  you = -1;
  code = '';
  session: Session;
  mismatches = 0;
  /** The server hung up on this line. */
  dropped = false;

  constructor(lobby: Lobby) {
    this.session = lobby.connect(
      (m) => this.onMsg(m),
      () => (this.dropped = true),
    );
  }

  send(msg: object): void {
    this.session.receive(JSON.stringify(msg));
  }

  private onMsg(m: ServerMsg): void {
    this.inbox.push(m);
    if (m.t === 'room') this.code = m.code;
    if (m.t === 'start' && m.snap) {
      const incident = content.catalog.incidents.find((i) => i.id === m.snap!.incidentId)!;
      this.world = restore(content.catalog.levels[m.snap.levelId]!, incident, m.snap);
      this.shift = null;
      this.you = m.you;
    }
    if (m.t === 'start' && m.shift) {
      const { catalog } = content;
      this.shift = restoreShift(catalog.levels[m.shift.levelId]!, catalog.incidents, m.shift);
      this.world = null;
      this.you = m.you;
    }
    if (m.t === 'tick' && this.shift && !applyShiftTick(this.shift, m)) this.mismatches++;
    if (m.t === 'tick' && this.world && !applyTick(this.world, m)) this.mismatches++;
  }

  last<T extends ServerMsg['t']>(t: T): Extract<ServerMsg, { t: T }> | undefined {
    return this.inbox.filter((m) => m.t === t).pop() as Extract<ServerMsg, { t: T }> | undefined;
  }
}

const mission = { incidentId: 'traffic-stop', seed: 5, driverMode: 'comply' as const };
function room(n: number, lobby = new Lobby(content, seq())): { lobby: Lobby; players: Player[] } {
  const host = new Player(lobby);
  host.send({ t: 'host', v: NET_VERSION, name: 'Eric', mission });
  const players = [host];
  for (let i = 1; i < n; i++) {
    const p = new Player(lobby);
    p.send({ t: 'join', v: NET_VERSION, code: host.code, name: `P${i + 1}` });
    players.push(p);
  }
  return { lobby, players };
}
/** A repeatable stand-in for Math.random. */
function seq(): () => number {
  let x = 0.1234;
  return () => (x = (x * 9301 + 0.49297) % 1);
}

describe('co-op server: rooms', () => {
  test('a host gets a four-letter code and others join with it', () => {
    const { players } = room(3);
    expect(players[0]!.code).toMatch(/^[A-HJ-NP-Z]{4}$/);
    const r = players[2]!.last('room')!;
    expect(r.players.map((p) => [p.name, p.host])).toEqual([
      ['Eric', true],
      ['P2', false],
      ['P3', false],
    ]);
    expect(r.playing).toBe(false);
  });

  test('wrong codes, full rooms, old versions and junk are refused', () => {
    const { lobby, players } = room(5);
    const late = new Player(lobby);
    late.send({ t: 'join', v: NET_VERSION, code: players[0]!.code, name: 'Six' });
    expect(late.last('error')?.code).toBe('full');
    late.send({ t: 'join', v: NET_VERSION, code: 'ZZZZ', name: 'Six' });
    expect(late.last('error')?.code).toBe('noRoom');
    late.send({ t: 'join', v: NET_VERSION + 1, code: players[0]!.code, name: 'Six' });
    expect(late.last('error')?.code).toBe('version');
    late.session.receive('{nope');
    expect(late.last('error')?.code).toBe('bad');
    late.send({ t: 'input', input: { y: 0, p: 0, cmd: 'rm -rf' } });
    expect(late.last('error')?.code).toBe('bad');
  });

  test('only the host starts the call', () => {
    const { players } = room(2);
    players[1]!.send({ t: 'start' });
    expect(players[1]!.last('error')?.code).toBe('notHost');
    players[0]!.send({ t: 'start' });
    expect(players.map((p) => p.you)).toEqual([0, 1]);
    expect(players[1]!.last('start')!.names).toEqual(['Eric', 'P2']);
  });

  test('the host can end the call early: everyone goes back to the lobby, still in the room', () => {
    const { lobby, players } = room(2);
    players[0]!.send({ t: 'start' });
    lobby.tickAll();
    players[1]!.send({ t: 'stop' });
    expect(players[1]!.last('end')).toBeUndefined();
    players[0]!.send({ t: 'stop' });
    for (const p of players) {
      expect(p.last('end')).toBeDefined();
      expect(p.last('room')!.playing).toBe(false);
      expect(p.last('room')!.players.length).toBe(2);
    }
    players[0]!.send({ t: 'start' });
    expect(players[1]!.last('start')!.names).toEqual(['Eric', 'P2']);
  });

  test("the host's video place goes to the others (watching together); a guest's goes nowhere", () => {
    const { players } = room(3);
    const state = { on: true, t: 12.5, paused: false, n: 2, phase: 'play' as const };
    players[1]!.send({ t: 'watch', state: { ...state, t: 99 } });
    expect(players[0]!.last('watch')).toBeUndefined();
    expect(players[2]!.last('watch')).toBeUndefined();
    players[0]!.send({ t: 'watch', state });
    expect(players[0]!.last('watch')).toBeUndefined();
    expect(players[1]!.last('watch')!.state).toEqual(state);
    expect(players[2]!.last('watch')!.state).toEqual(state);
  });

  test('every player steps the same world as the server, tick for tick', () => {
    const { lobby, players } = room(3);
    players[0]!.send({ t: 'start' });
    const server = lobby.rooms.get(players[0]!.code)!.world!;
    for (let k = 0; k < 240; k++) {
      players.forEach((p, i) => {
        const w = p.world!;
        const input = { ...emptyInput(w, p.you), move: { x: 0, z: k < 60 ? -1 : 0 } };
        if (i === 1 && k === 70) input.command = 'out';
        if (i === 2) input.yaw = w.officers[p.you]!.yaw + 0.01;
        p.send({ t: 'input', input: toWire(input) });
      });
      lobby.tickAll();
    }
    for (const p of players) {
      expect(p.world!.tick).toBe(server.tick);
      expect(stateHash(p.world!)).toBe(stateHash(server));
      expect(p.mismatches).toBe(0);
    }
    expect(server.events.find((e) => e.type === 'cmd')?.oi).toBe(1);
    expect(players[0]!.inbox.filter((m) => m.t === 'tick' && m.hash).length).toBe(8);
  });

  test('co-op horde: the host starts Mandatory Overtime and both players stay in sync', () => {
    const { lobby, players } = room(2);
    players[0]!.send({ t: 'start', mission: { ...mission, horde: true, driverMode: 'comply' } });
    const server = lobby.rooms.get(players[0]!.code)!.world!;
    expect(server.horde).toBeTruthy();
    expect(server.officers.length).toBe(2);
    for (let k = 0; k < 30 * 12; k++) {
      players.forEach((p) => {
        const w = p.world!;
        p.send({ t: 'input', input: toWire({ ...emptyInput(w, p.you), yaw: k * 0.01 }) });
      });
      lobby.tickAll();
    }
    expect(server.horde!.wave).toBeGreaterThan(0);
    for (const p of players) {
      expect(stateHash(p.world!)).toBe(stateHash(server));
      expect(p.mismatches).toBe(0);
    }
  });

  test('a player who joins mid-call gets the world as it is and their own officer', () => {
    const { lobby, players } = room(2);
    players[0]!.send({ t: 'start' });
    for (let k = 0; k < 45; k++) lobby.tickAll();
    const late = new Player(lobby);
    late.send({ t: 'join', v: NET_VERSION, code: players[0]!.code, name: 'Late' });
    expect(late.world).toBeNull();
    lobby.tickAll();
    expect(late.you).toBe(2);
    expect(players[0]!.last('tick')!.joins).toEqual(['Late']);
    for (let k = 0; k < 40; k++) lobby.tickAll();
    const server = lobby.rooms.get(players[0]!.code)!.world!;
    for (const p of [...players, late]) expect(stateHash(p.world!)).toBe(stateHash(server));
    expect(server.officers.map((o) => o.name)).toEqual(['Eric', 'P2', 'Late']);
  });

  test('a player who drifts asks for a resync and is put right', () => {
    const { lobby, players } = room(2);
    players[0]!.send({ t: 'start' });
    for (let k = 0; k < 10; k++) lobby.tickAll();
    const p = players[1]!;
    p.world!.officers[0]!.pos.x += 0.5; // as if their maths came out differently
    for (let k = 0; k < 30; k++) lobby.tickAll();
    expect(p.mismatches).toBe(1);
    p.send({ t: 'resync' });
    const snap = p.last('snap')!;
    const incident = content.catalog.incidents.find((i) => i.id === snap.snap!.incidentId)!;
    p.world = restore(content.catalog.levels[snap.snap!.levelId]!, incident, snap.snap!);
    for (let k = 0; k < 30; k++) lobby.tickAll();
    expect(p.mismatches).toBe(1);
    expect(stateHash(p.world)).toBe(stateHash(lobby.rooms.get(players[0]!.code)!.world!));
  });

  test('a player who leaves mid-call leaves their officer standing; an empty room closes after a minute', () => {
    const { lobby, players } = room(2);
    players[0]!.send({ t: 'start' });
    players[1]!.send({
      t: 'input',
      input: toWire({ ...emptyInput(players[1]!.world!, 1), move: { x: 0, z: -1 } }),
    });
    for (let k = 0; k < 5; k++) lobby.tickAll();
    players[1]!.session.close();
    const world = lobby.rooms.get(players[0]!.code)!.world!;
    const at = { ...world.officers[1]!.pos };
    for (let k = 0; k < 60; k++) lobby.tickAll();
    expect(world.officers).toHaveLength(2);
    expect(Math.hypot(world.officers[1]!.pos.x - at.x, world.officers[1]!.pos.z - at.z)).toBeLessThan(0.2);
    expect(players[0]!.last('room')!.players).toHaveLength(1);
    players[0]!.session.close();
    for (let k = 0; k < EMPTY_TICKS; k++) lobby.tickAll();
    expect(lobby.rooms.size).toBe(1);
    lobby.tickAll();
    expect(lobby.rooms.size).toBe(0);
  });

  test('a player who drops and joins again under the same name gets their own officer back', () => {
    const { lobby, players } = room(3);
    players[0]!.send({ t: 'start' });
    for (let k = 0; k < 20; k++) lobby.tickAll();
    const r = lobby.rooms.get(players[0]!.code)!;
    players[1]!.session.close();
    lobby.tickAll();
    expect(players[0]!.last('tick')!.away).toEqual([1]);
    expect(r.world!.officers[1]!.away).toBe(true);
    // Shots do nothing to an officer with nobody at the controls.
    const hp = r.world!.officers[1]!.hp;
    const me = r.world!.officer;
    r.world!.officer = r.world!.officers[1]!;
    officerHit(r.world!);
    r.world!.officer = me;
    expect(r.world!.officers[1]!.hp).toBe(hp);
    for (let k = 0; k < 30; k++) lobby.tickAll();
    const again = new Player(lobby);
    again.send({ t: 'join', v: NET_VERSION, code: players[0]!.code, name: 'P2' });
    lobby.tickAll();
    expect(again.you).toBe(1);
    expect(players[0]!.last('tick')!.back).toEqual([1]);
    expect(r.world!.officers).toHaveLength(3);
    expect(r.world!.officers[1]!.away).toBeUndefined();
    // They drive their old officer again.
    const at = { ...r.world!.officers[1]!.pos };
    for (let k = 0; k < 30; k++) {
      again.send({ t: 'input', input: toWire({ ...emptyInput(again.world!, 1), move: { x: 0, z: -1 } }) });
      lobby.tickAll();
    }
    const o = r.world!.officers[1]!;
    expect(Math.hypot(o.pos.x - at.x, o.pos.z - at.z)).toBeGreaterThan(1);
    for (const p of [players[0]!, players[2]!, again]) {
      expect(stateHash(p.world!)).toBe(stateHash(r.world!));
      expect(p.mismatches).toBe(0);
    }
  });

  test('a dead line: joining again with the same key takes the old seat over at once', () => {
    const lobby = new Lobby(content, seq());
    const host = new Player(lobby);
    host.send({ t: 'host', v: NET_VERSION, name: 'Eric', mission, key: 'host-key-1' });
    const guest = new Player(lobby);
    guest.send({ t: 'join', v: NET_VERSION, code: host.code, name: 'Sam', key: 'guest-key-1' });
    host.send({ t: 'start' });
    for (let k = 0; k < 20; k++) lobby.tickAll();
    const r = lobby.rooms.get(host.code)!;
    // The guest's wifi died: the server has not noticed, so the old line still holds the seat.
    const again = new Player(lobby);
    again.send({ t: 'join', v: NET_VERSION, code: host.code, name: 'Sam', key: 'guest-key-1' });
    for (let k = 0; k < 5; k++) lobby.tickAll();
    expect(again.you).toBe(1);
    expect(guest.dropped).toBe(true);
    expect(r.players.map((p) => p.name)).toEqual(['Eric', 'Sam']);
    expect(r.world!.officers).toHaveLength(2);
    expect(r.world!.officers[1]!.away).toBeUndefined();
    // The host, too, and is still the host.
    const hostAgain = new Player(lobby);
    hostAgain.send({ t: 'join', v: NET_VERSION, code: host.code, name: 'Eric', key: 'host-key-1' });
    for (let k = 0; k < 5; k++) lobby.tickAll();
    expect(hostAgain.you).toBe(0);
    expect(hostAgain.last('room')!.players[0]!.name).toBe('Eric');
    // The old line closing later changes nothing.
    host.session.close();
    guest.session.close();
    lobby.tickAll();
    expect(r.players).toHaveLength(2);
    expect(r.world!.officers.some((o) => o.away)).toBe(false);
    for (const p of [again, hostAgain]) {
      expect(stateHash(p.world!)).toBe(stateHash(r.world!));
      expect(p.mismatches).toBe(0);
    }
    // A stranger who only knows the name gets an officer of their own.
    const other = new Player(lobby);
    other.send({ t: 'join', v: NET_VERSION, code: host.code, name: 'Sam', key: 'other-key-1' });
    expect(other.last('room')!.players.map((p) => p.name)).toEqual(['Eric', 'Sam', 'Sam 2']);
  });

  test('a host who reloads the page is the host again, on a call and in the lobby', () => {
    for (const playing of [true, false]) {
      const lobby = new Lobby(content, seq());
      const host = new Player(lobby);
      host.send({ t: 'host', v: NET_VERSION, name: 'Eric', mission, key: 'host-key-1' });
      const guest = new Player(lobby);
      guest.send({ t: 'join', v: NET_VERSION, code: host.code, name: 'Sam', key: 'guest-key-1' });
      if (playing) host.send({ t: 'start' });
      for (let k = 0; k < 20; k++) lobby.tickAll();
      host.session.close();
      for (let k = 0; k < 60; k++) lobby.tickAll();
      expect(guest.last('room')!.players[0]!.name).toBe('Sam');
      const back = new Player(lobby);
      back.send({ t: 'join', v: NET_VERSION, code: host.code, name: 'Eric', key: 'host-key-1' });
      for (let k = 0; k < 5; k++) lobby.tickAll();
      for (const p of [back, guest])
        expect(p.last('room')!.players.map((x) => [x.name, x.host])).toEqual([
          ['Eric', true],
          ['Sam', false],
        ]);
      if (playing) expect(back.you).toBe(0);
      // Somebody new with the host's name is not the host.
      back.session.close();
      const other = new Player(lobby);
      other.send({ t: 'join', v: NET_VERSION, code: host.code, name: 'Eric', key: 'other-key-1' });
      expect(guest.last('room')!.players[0]!.name).toBe('Sam');
    }
  });

  test('a call that breaks ends that call, not the server and the other rooms', () => {
    const faults: unknown[] = [];
    const lobby = new Lobby(content, seq(), (e) => faults.push(e));
    const [a, b] = [new Player(lobby), new Player(lobby)];
    for (const p of [a, b]) {
      p.send({ t: 'host', v: NET_VERSION, name: 'Eric', mission });
      p.send({ t: 'start' });
    }
    lobby.tickAll();
    (lobby.rooms.get(a.code)!.world as unknown as { officers: null }).officers = null;
    const was = lobby.rooms.get(b.code)!.world!.tick;
    for (let k = 0; k < 10; k++) lobby.tickAll();
    expect(faults).toHaveLength(1);
    expect(a.last('end')).toBeTruthy();
    expect(a.last('room')!.playing).toBe(false);
    expect(lobby.rooms.get(b.code)!.world!.tick).toBe(was + 10);
    a.send({ t: 'start' });
    lobby.tickAll();
    expect(a.last('room')!.playing).toBe(true);
  });

  test('the server restarted: the first one back opens the room again, and the host is still the host', () => {
    const lobby = new Lobby(content, seq());
    const again = { code: 'ABCD', names: ['Eric', 'Sam'] };
    const come = (name: string, key: string) => {
      const p = new Player(lobby);
      p.send({ t: 'host', v: NET_VERSION, name, mission, key, again });
      return p;
    };
    const guest = come('Sam', 'guest-key-1');
    expect(guest.code).toBe('ABCD');
    const host = come('Eric', 'host-key-1');
    expect(lobby.rooms.size).toBe(1);
    expect(guest.last('room')!.players.map((p) => p.name)).toEqual(['Eric', 'Sam']);
    host.send({ t: 'start' });
    lobby.tickAll();
    expect([host.you, guest.you]).toEqual([0, 1]);
  });

  test('a second person who types the same name does not get the seat of someone who dropped', () => {
    const lobby = new Lobby(content, seq());
    const come = (msg: object) => {
      const p = new Player(lobby);
      p.send({ v: NET_VERSION, ...msg });
      for (let k = 0; k < 5; k++) lobby.tickAll();
      return p;
    };
    // Nobody typed a name, so all of them are "Officer".
    const host = come({ t: 'host', name: 'Officer', mission, key: 'host-key-1' });
    const { code } = host;
    const guest = come({ t: 'join', code, name: 'Officer', key: 'guest-key-1' });
    host.send({ t: 'start' });
    for (let k = 0; k < 20; k++) lobby.tickAll();
    host.session.close();
    for (let k = 0; k < 20; k++) lobby.tickAll();
    const other = come({ t: 'join', code, name: 'Officer', key: 'other-key-1' });
    expect(other.you).toBe(2);
    const w = lobby.rooms.get(code)!.world!;
    expect(w.officers[0]!.away).toBe(true);
    const back = come({ t: 'join', code, name: 'Officer', key: 'host-key-1' });
    expect(back.you).toBe(0);
    expect(w.officers.map((o) => o.name)).toEqual(['Officer', 'Officer 2', 'Officer 3']);
    expect(w.officers.some((o) => o.away)).toBe(false);
    for (const p of [guest, other, back]) {
      expect(stateHash(p.world!)).toBe(stateHash(w));
      expect(p.mismatches).toBe(0);
    }
  });

  test('nine minutes away: the seat is still there', () => {
    const { lobby, players } = room(1);
    const [host] = players as [Player];
    host.send({ t: 'start', mission: { ...mission, shift: {} } });
    for (let k = 0; k < 20; k++) lobby.tickAll();
    const { code } = host;
    host.session.close();
    for (let k = 0; k < 30 * 60 * 9; k++) lobby.tickAll();
    const again = new Player(lobby);
    again.send({ t: 'join', v: NET_VERSION, code, name: 'Eric' });
    lobby.tickAll();
    expect(again.you).toBe(0);
    expect(again.shift).not.toBeNull();
  });

  test('knows whether anybody is playing: someone at the keys, or just dropped; not an idle tab', () => {
    const { lobby, players } = room(1);
    const [host] = players as [Player];
    expect(new Lobby(content).busy()).toBe(0);
    host.send({ t: 'start' });
    lobby.tickAll();
    expect(lobby.busy()).toBe(1);
    const still = toWire(emptyInput(host.world!, 1));
    // Left alone: the game keeps sending the same input, and the call goes on (or ends) without them.
    for (let k = 0; k < QUIET_TICKS + 2; k++) {
      if (k % 30 === 0) host.send({ t: 'input', input: { ...still, q: k } });
      lobby.tickAll();
    }
    expect(lobby.busy()).toBe(0);
    host.send({ t: 'input', input: { ...still, y: 1, q: 99999 } });
    expect(lobby.busy()).toBe(1);
    host.session.close();
    for (let k = 0; k < 30 * 60; k++) lobby.tickAll();
    expect(lobby.busy()).toBe(1);
  });

  test('when everybody drops, the room and the call wait for them', () => {
    const { lobby, players } = room(2);
    players[0]!.send({ t: 'start' });
    for (let k = 0; k < 20; k++) lobby.tickAll();
    const { code } = players[0]!;
    const r = lobby.rooms.get(code)!;
    for (const p of players) p.session.close();
    const at = r.world!.tick;
    for (let k = 0; k < 30 * 40; k++) lobby.tickAll();
    // Nobody misses anything: the call stands still.
    expect(r.world!.tick).toBe(at);
    expect(lobby.load().rooms).toBe(0);
    const back = ['P2', 'Eric'].map((name) => {
      const p = new Player(lobby);
      p.send({ t: 'join', v: NET_VERSION, code, name });
      for (let k = 0; k < 30; k++) lobby.tickAll();
      return p;
    });
    expect(back.map((p) => p.you)).toEqual([1, 0]);
    expect(r.world!.officers).toHaveLength(2);
    expect(r.world!.officers.some((o) => o.away)).toBe(false);
    for (const p of back) {
      expect(stateHash(p.world!)).toBe(stateHash(r.world!));
      expect(p.mismatches).toBe(0);
    }
    // The wait starts over each time.
    for (const p of back) p.session.close();
    for (let k = 0; k < 30 * 40; k++) lobby.tickAll();
    expect(lobby.rooms.size).toBe(1);
  });

  test.each([false, true])(
    'a guest steps out to the lobby and back in to the same officer (shift %s)',
    (onShift) => {
      const { lobby, players } = room(3);
      const [host, guest] = players as [Player, Player];
      host.send({ t: 'start', mission: onShift ? { ...mission, shift: {} } : mission });
      for (let k = 0; k < 20; k++) lobby.tickAll();
      const r = lobby.rooms.get(host.code)!;
      guest.send({ t: 'seat', on: false });
      lobby.tickAll();
      const o = r.world!.officers[1]!;
      expect(o.away).toBe(true);
      const hp = o.hp;
      const me = r.world!.officer;
      r.world!.officer = o;
      officerHit(r.world!);
      r.world!.officer = me;
      expect(o.hp).toBe(hp);
      const seen = guest.inbox.filter((m) => m.t === 'tick').length;
      for (let k = 0; k < 30; k++) lobby.tickAll();
      expect(guest.inbox.filter((m) => m.t === 'tick').length).toBe(seen);
      expect(guest.last('room')!.playing).toBe(true);
      // Twice, as from a double click: still one officer.
      guest.send({ t: 'seat', on: true });
      guest.send({ t: 'seat', on: true });
      for (let k = 0; k < 60; k++) lobby.tickAll();
      expect(guest.you).toBe(1);
      expect(r.world!.officers).toHaveLength(3);
      expect(r.world!.officers[1]!.away).toBeUndefined();
      for (const p of players) expect(p.mismatches).toBe(0);
      // Out again as the call is stopped, then along on the next one.
      guest.send({ t: 'seat', on: false });
      host.send({ t: 'stop' });
      guest.send({ t: 'seat', on: true });
      host.send({ t: 'start', mission });
      for (let k = 0; k < 30; k++) lobby.tickAll();
      expect(guest.you).toBe(1);
      expect(r.world!.officers).toHaveLength(3);
      for (const p of players) expect(p.mismatches).toBe(0);
    },
  );

  test('the host drops while the guest is in the lobby: the call waits, and the guest can go on with it', () => {
    const { lobby, players } = room(2);
    players[0]!.send({ t: 'start' });
    for (let k = 0; k < 20; k++) lobby.tickAll();
    const r = lobby.rooms.get(players[0]!.code)!;
    players[1]!.send({ t: 'seat', on: false });
    lobby.tickAll();
    players[0]!.session.close();
    const at = r.world!.tick;
    for (let k = 0; k < 90; k++) lobby.tickAll();
    expect(r.world!.tick).toBe(at);
    players[1]!.send({ t: 'seat', on: true });
    for (let k = 0; k < 30; k++) lobby.tickAll();
    expect(r.world!.tick).toBeGreaterThan(at);
    expect(r.world!.officers.map((x) => !!x.away)).toEqual([true, false]);
    expect(players[1]!.mismatches).toBe(0);
  });

  test('two players with the same name get their own seats, and two drops keep their own officers', () => {
    const lobby = new Lobby(content, seq());
    const host = new Player(lobby);
    host.send({ t: 'host', v: NET_VERSION, name: 'Officer', mission });
    const b = new Player(lobby);
    b.send({ t: 'join', v: NET_VERSION, code: host.code, name: 'Officer' });
    const c = new Player(lobby);
    c.send({ t: 'join', v: NET_VERSION, code: host.code, name: 'Officer' });
    const names = host.last('room')!.players.map((p) => p.name);
    expect(new Set(names).size).toBe(3);
    host.send({ t: 'start' });
    for (let k = 0; k < 20; k++) lobby.tickAll();
    const r = lobby.rooms.get(host.code)!;
    b.session.close();
    c.session.close();
    lobby.tickAll();
    // Both stay on the call, both idle and safe until someone takes their seat.
    expect(r.world!.officers[1]!.away).toBe(true);
    expect(r.world!.officers[2]!.away).toBe(true);
  });

  test('a full call still lets a dropped player back in, but not a stranger', () => {
    const { lobby, players } = room(5);
    players[0]!.send({ t: 'start' });
    lobby.tickAll();
    players[3]!.session.close();
    lobby.tickAll();
    const stranger = new Player(lobby);
    stranger.send({ t: 'join', v: NET_VERSION, code: players[0]!.code, name: 'Six' });
    expect(stranger.last('error')?.code).toBe('full');
    const again = new Player(lobby);
    again.send({ t: 'join', v: NET_VERSION, code: players[0]!.code, name: 'P4' });
    lobby.tickAll();
    expect(again.you).toBe(3);
    expect(lobby.rooms.get(players[0]!.code)!.world!.officers).toHaveLength(5);
  });

  test('when the host leaves mid-shift the next player becomes host and the shift carries on', () => {
    const { lobby, players } = room(3);
    players[0]!.send({ t: 'start', mission: { ...mission, shift: { length: 180 } } });
    for (let k = 0; k < 30; k++) lobby.tickAll();
    const r = lobby.rooms.get(players[1]!.code)!;
    players[0]!.session.close();
    for (let k = 0; k < 30; k++) lobby.tickAll();
    expect(r.isPlaying).toBe(true);
    expect(players[1]!.last('room')!.players[0]).toMatchObject({ name: 'P2', host: true });
    expect(shiftWorld(r.shift!).officers[0]!.away).toBe(true);
    // The old host comes back as a guest, on their old officer.
    const again = new Player(lobby);
    again.send({ t: 'join', v: NET_VERSION, code: players[1]!.code, name: 'Eric' });
    for (let k = 0; k < 30; k++) lobby.tickAll();
    expect(again.you).toBe(0);
    // (A host who reloads is the host again: Dec 26.)
    expect(r.host!.name).toBe('Eric');
    for (const p of [players[1]!, players[2]!, again]) {
      expect(shiftHash(p.shift!)).toBe(shiftHash(r.shift!));
      expect(p.mismatches).toBe(0);
    }
  });

  test('when the call ends everyone is told, and the host can run it again', () => {
    const { lobby, players } = room(2);
    players[0]!.send({ t: 'start' });
    const r = lobby.rooms.get(players[0]!.code)!;
    r.world!.mission.ended = true;
    r.world!.mission.endAt = r.world!.t;
    lobby.tickAll();
    expect(players[1]!.last('end')).toBeDefined();
    expect(r.isPlaying).toBe(false);
    players[0]!.send({ t: 'start', mission: { ...mission, incidentId: 'domestic-3b' } });
    expect(players[1]!.world!.incident.id).toBe('domestic-3b');
    expect(players[1]!.world!.officers).toHaveLength(2);
  });

  test('voice set-up messages reach only the player they are for', () => {
    const { players } = room(3);
    const to = players[2]!.last('room')!.you;
    players[0]!.send({ t: 'signal', to, data: { sdp: 'offer' } });
    expect(players[2]!.last('signal')).toMatchObject({ data: { sdp: 'offer' } });
    expect(players[1]!.last('signal')).toBeUndefined();
  });
});

describe('co-op server: inputs between ticks', () => {
  test('a gap holds movement but never repeats a shot', () => {
    const q = new InputQueue();
    q.push({ y: 1, p: 0, mz: -1, f: 1 });
    expect(q.take()).toEqual({ y: 1, p: 0, mz: -1, f: 1 });
    expect(q.take()).toEqual({ y: 1, p: 0, mz: -1 });
  });

  test('a burst is squashed without losing a press', () => {
    const q = new InputQueue();
    q.push({ y: 0, p: 0, cmd: 'hands' });
    const n = InputQueue.MAX + 2;
    for (let i = 1; i <= n; i++) q.push({ y: i, p: 0, ...(i === 2 ? { f: 1 as const } : {}) });
    expect(q.size).toBe(InputQueue.MAX);
    const all = Array.from({ length: InputQueue.MAX }, () => q.take());
    expect(all.some((w) => w.cmd === 'hands')).toBe(true);
    expect(all.filter((w) => w.f).length).toBe(1);
    expect(all.at(-1)!.y).toBe(n);
  });

  test('a short burst after a hiccup is kept whole, so no movement is lost (rubberbanding)', () => {
    const q = new InputQueue();
    for (let i = 1; i <= 8; i++) q.push({ y: i, p: 0, mz: -1 });
    expect(q.size).toBe(8);
    expect(Array.from({ length: 8 }, () => q.take().y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  test('a co-op Patrol Shift: everyone steps the same shift, into a call and out again', () => {
    const { lobby, players } = room(2);
    const [host, guest] = players as [Player, Player];
    host.send({ t: 'start', mission: { ...mission, shift: { length: 600 } } });
    const server = () => lobby.rooms.get(host.code)!.shift!;
    expect(guest.shift).not.toBeNull();
    expect(shiftWorld(guest.shift!).officers.map((o) => o.name)).toEqual(['Eric', 'P2']);
    // Dispatch calls right away (on every copy, as a scripted test must).
    for (const s of [server(), host.shift!, guest.shift!]) s.nextCallAt = s.t + 0.2;
    for (let k = 0; k < 20; k++) lobby.tickAll();
    // The guest answers the radio.
    guest.send({ t: 'input', input: { ...toWire(emptyInput(shiftWorld(guest.shift!), 1)), ans: 1, q: 1 } });
    for (let k = 0; k < 5; k++) lobby.tickAll();
    const c = server().calls[0]!;
    expect(c.state).toBe('enRoute');
    // Both copies move the host to the scene, as if he drove there.
    for (const s of [server(), host.shift!, guest.shift!]) s.patrol.officers[0]!.pos = { ...c.at };
    for (let k = 0; k < 35; k++) lobby.tickAll();
    expect(server().call).not.toBeNull();
    expect(lobby.rooms.get(host.code)!.world).toBe(server().call);
    // A third player joins mid-call and gets the shift as it stands.
    const late = new Player(lobby);
    late.send({ t: 'join', v: NET_VERSION, code: host.code, name: 'P3' });
    for (let k = 0; k < 35; k++) lobby.tickAll();
    expect(late.shift!.call!.officers.length).toBe(3);
    const w = server().call!;
    w.mission.ended = true;
    w.mission.endAt = w.t;
    for (const p of [host, guest, late]) {
      p.shift!.call!.mission.ended = true;
      p.shift!.call!.mission.endAt = p.shift!.call!.t;
    }
    for (let k = 0; k < 35; k++) lobby.tickAll();
    expect(server().call).toBeNull();
    for (const p of [host, guest, late]) {
      expect(p.mismatches).toBe(0);
      expect(shiftHash(p.shift!)).toBe(shiftHash(server()));
      expect(p.shift!.calls[0]!.state).toBe('done');
    }
  });
});

describe('co-op server: lag readout', () => {
  test('a ping is answered with how hard the server is working', () => {
    const { lobby, players } = room(2);
    players[0]!.send({ t: 'start' });
    for (let i = 0; i < 30; i++) lobby.tickAll();
    players[1]!.send({ t: 'ping', at: 123 });
    const pong = players[1]!.last('pong')!;
    expect(pong.at).toBe(123);
    expect(pong.load).toBeDefined();
    expect(pong.load!.rooms).toBe(1);
    expect(pong.load!.tickMs).toBeGreaterThan(0);
    expect(pong.load!.tickMaxMs).toBeGreaterThanOrEqual(pong.load!.tickMs);
    expect(pong.load!.skipped).toBe(0);
  });

  test("each pong carries the room's own pings, for the lobby (plan O8)", () => {
    const { players } = room(2);
    players[0]!.send({ t: 'ping', at: 1, ms: 48.6 });
    players[1]!.send({ t: 'ping', at: 2, ms: 210 });
    const pong = players[1]!.last('pong')!;
    expect(pong.mates?.map((m) => m.ms).sort((a, b) => a - b)).toEqual([49, 210]);
    expect(() => players[0]!.send({ t: 'ping', at: 3, ms: -5 } as never)).not.toThrow();
  });

  test('the meter keeps only the last few seconds', () => {
    const m = new TickMeter();
    m.tick(10, 0);
    m.skip(2, 0);
    expect(m.read(1000)).toEqual({ tickMs: 10, tickMaxMs: 10, busy: 0.3, skipped: 2 });
    m.tick(2, 6000);
    expect(m.read(6000)).toMatchObject({ tickMs: 2, tickMaxMs: 2, skipped: 0 });
  });
});
