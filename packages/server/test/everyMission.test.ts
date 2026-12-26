import { describe, expect, test } from 'vitest';
import {
  applyShiftTick,
  applyTick,
  NET_VERSION,
  restore,
  restoreShift,
  shiftHash,
  stateHash,
  type MissionPick,
  type ServerMsg,
  type Shift,
  type World,
} from '@ci/sim';
import { Lobby, loadContent, type Session } from '../src/index';

/**
 * Eric (Dec 26): "make sure that coop can work in every mission". A Real Call or the Spike Strip chase
 * picked by the host has to start for everybody in the room, and stay the same on every computer.
 */
const content = loadContent();
const { catalog, real } = content;

class Player {
  code = '';
  world: World | null = null;
  shift: Shift | null = null;
  errors: string[] = [];
  mismatches = 0;
  session: Session;
  constructor(lobby: Lobby) {
    this.session = lobby.connect((m) => this.on(m));
  }
  send(msg: object): void {
    this.session.receive(JSON.stringify(msg));
  }
  private on(m: ServerMsg): void {
    if (m.t === 'room') this.code = m.code;
    if (m.t === 'error') this.errors.push(m.code);
    if (m.t === 'start' && m.snap) {
      const incident = [...catalog.incidents, ...real].find((i) => i.id === m.snap!.incidentId)!;
      this.world = restore(catalog.levels[m.snap.levelId]!, incident, m.snap);
    }
    if (m.t === 'start' && m.shift)
      this.shift = restoreShift(catalog.levels[m.shift.levelId]!, catalog.incidents, m.shift);
    if (m.t === 'tick' && this.shift && !applyShiftTick(this.shift, m)) this.mismatches++;
    if (m.t === 'tick' && this.world && !applyTick(this.world, m)) this.mismatches++;
  }
}

function start(mission: MissionPick) {
  const lobby = new Lobby(content, () => 0.4321);
  const [host, guest] = [new Player(lobby), new Player(lobby)];
  host.send({ t: 'host', v: NET_VERSION, name: 'Eric', mission });
  guest.send({ t: 'join', v: NET_VERSION, code: host.code, name: 'Sam' });
  host.send({ t: 'start', mission });
  for (let k = 0; k < 90; k++) lobby.tickAll();
  return { room: lobby.rooms.get(host.code)!, players: [host, guest] };
}

describe('every mission starts in a co-op room', () => {
  test('there are Real Calls on the server', () => expect(real.length).toBeGreaterThan(5));

  const ids = [...catalog.incidents.filter((i) => !i.tutorial), ...real].map((i) => i.id);
  test.each(ids)('%s', (incidentId) => {
    const { room, players } = start({ incidentId, seed: 5, driverMode: 'random' });
    expect(room.world!.incident.id).toBe(incidentId);
    if (incidentId.startsWith('real-')) expect(room.world!.opts.driverMode).toBe('asHappened');
    for (const p of players) {
      expect([p.errors, p.mismatches]).toEqual([[], 0]);
      expect(p.world!.officers.length).toBe(2);
      expect(stateHash(p.world!)).toBe(stateHash(room.world!));
    }
  });

  test('Spike Strip: a shift with only the chase in it, the same for both', () => {
    const { room, players } = start({
      incidentId: 'traffic-stop',
      seed: 5,
      driverMode: 'comply',
      shift: { pursuitRun: true },
    });
    expect(room.shift!.opts.pursuitRun).toBe(true);
    for (const p of players) {
      expect([p.errors, p.mismatches]).toEqual([[], 0]);
      expect(p.shift!.opts.pursuitRun).toBe(true);
      expect(shiftHash(p.shift!)).toBe(shiftHash(room.shift!));
    }
  });
});
