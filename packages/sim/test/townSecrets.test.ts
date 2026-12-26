import { describe, expect, test } from 'vitest';
import { buildCatalog, TOWN_SECRETS } from '@ci/shared';
import hoodJson from '../../../content/levels/neighborhood.json';
import route9Json from '../../../content/levels/route9.json';
import apartmentJson from '../../../content/levels/apartment.json';
import houseJson from '../../../content/levels/house.json';
import donutJson from '../../../content/levels/donut-shop.json';
import motelJson from '../../../content/levels/motel-room.json';
import lobbyJson from '../../../content/levels/station-lobby.json';
import bankJson from '../../../content/levels/bank.json';
import courthouseJson from '../../../content/levels/courthouse.json';
import jailJson from '../../../content/levels/jail.json';
import cartelJson from '../../../content/levels/cartel-yard.json';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { makeWorld } from './helpers';

const cat = buildCatalog(
  [
    route9Json,
    apartmentJson,
    houseJson,
    donutJson,
    motelJson,
    lobbyJson,
    bankJson,
    courthouseJson,
    jailJson,
    cartelJson,
    hoodJson,
  ],
  [trafficJson],
);
const hood = cat.levels.neighborhood!;
const traffic = cat.incidents[0]!;

const town = () => createWorld(hood, traffic, { seed: 1, driverMode: 'comply', patrol: true });
const spot = (id: string) => TOWN_SECRETS.find((s) => s.id === id)!;

/** Stands the officer `back` m from the secret, facing it. */
function standAt(w: World, id: string, back = 0.4): void {
  const at = spot(id).at!;
  const o = w.officer;
  // Yaw 0 looks toward -z: stand on the +z side and face -z.
  o.pos.x = at.x;
  o.pos.z = at.z + back;
  o.yaw = 0;
  o.vel.x = 0;
  o.vel.z = 0;
}

const secrets = (w: World) => w.events.filter((e) => e.type === 'secret') as { id: string; text: string }[];

function press(w: World): void {
  step(w, { ...emptyInput(w), interact: true });
  step(w, emptyInput(w));
}

describe('do-something town secrets (town step 15b)', () => {
  test('every built do-secret has a trigger and lines', () => {
    const doIt = TOWN_SECRETS.filter((s) => s.built && s.how === 'do');
    expect(doIt.length).toBeGreaterThanOrEqual(6);
    for (const s of doIt) {
      expect(s.trigger, s.id).toBeDefined();
      expect(s.lines?.length, s.id).toBeGreaterThan(0);
    }
  });

  test('the use key on the porta-potty says it is occupied', () => {
    const w = town();
    standAt(w, 'occupied');
    press(w);
    expect(secrets(w).map((e) => e.text)).toEqual(['Occupied!']);
  });

  test('the drive-thru needs three presses and cycles its lines', () => {
    const w = town();
    standAt(w, 'crime-scene');
    for (let i = 0; i < 4; i++) press(w);
    const lines = spot('crime-scene').lines!;
    expect(secrets(w).map((e) => e.text)).toEqual([lines[0], lines[1], lines[2], lines[0]]);
  });

  test('standing on the tracks for a minute brings the horn, once', () => {
    const w = town();
    standAt(w, 'train', 0);
    for (let i = 0; i < 30 * 59; i++) {
      standAt(w, 'train', 0);
      step(w, emptyInput(w));
    }
    expect(secrets(w)).toHaveLength(0);
    for (let i = 0; i < 30 * 5; i++) {
      standAt(w, 'train', 0);
      step(w, emptyInput(w));
    }
    expect(secrets(w).map((e) => e.id)).toEqual(['train']);
  });

  test('the founder snores under the flashlight, not in the dark', () => {
    const w = town();
    const hold = (on: boolean, secs: number) => {
      for (let i = 0; i < secs * 30; i++) {
        standAt(w, 'founders-rest', 2);
        w.officer.fl = on;
        step(w, emptyInput(w));
      }
    };
    hold(false, 4);
    expect(secrets(w)).toHaveLength(0);
    hold(true, 4);
    expect(secrets(w).map((e) => e.id)).toEqual(['founders-rest']);
  });

  test('nothing happens away from the town, or facing away', () => {
    const w = town();
    standAt(w, 'occupied', 1.2);
    w.officer.yaw = Math.PI; // looking north, away from it
    press(w);
    expect(secrets(w)).toHaveLength(0);
    const r9 = makeWorld();
    r9.officer.pos.x = spot('occupied').at!.x;
    r9.officer.pos.z = spot('occupied').at!.z;
    press(r9);
    expect(secrets(r9)).toHaveLength(0);
  });
});
