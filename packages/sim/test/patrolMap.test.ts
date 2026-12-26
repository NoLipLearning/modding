import { describe, expect, test } from 'vitest';
import { buildCatalog, dressSite, levelGeometry, roomAt, siteLevel } from '@ci/shared';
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
import hoodJson from '../../../content/levels/neighborhood.json';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import domesticJson from '../../../content/incidents/domestic-3b.json';
import { createWorld, matchingSites, restore, snapshot, step, emptyInput } from '../src/index';
import { run, runUntil } from './helpers';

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
  [trafficJson, domesticJson],
);
const hood = cat.levels.neighborhood!;
const [traffic, domestic] = cat.incidents as [(typeof cat.incidents)[0], (typeof cat.incidents)[0]];
const apt = cat.levels.apartment!;

describe('the patrol map', () => {
  test('has sites for both missions: three apartment buildings and seven roadside stops', () => {
    expect(matchingSites(hood, domestic).map((s) => s.id)).toEqual([
      'alder-court',
      'main-st-apts',
      'birch-flats',
    ]);
    expect(matchingSites(hood, traffic).map((s) => s.id)).toEqual([
      'main-st-south',
      'main-st-north',
      'birch-ave',
      'elm-harbor',
      'elm-motel',
      'dales-lot',
      'pine-court',
    ]);
    for (const kind of ['store', 'park', 'alley'])
      expect(hood.sites!.some((s) => s.kinds.includes(kind))).toBe(true);
  });

  test('placed buildings are moved copies of the apartment, with their own door ids', () => {
    const at = hood.place;
    expect(at).toBeUndefined(); // expanded by the catalog
    const front = hood.doors!.filter((d) => d.id.endsWith(':frontDoor'));
    expect(front.map((d) => d.id)).toEqual([
      'alder-court:frontDoor',
      'main-st-apts:frontDoor',
      'birch-flats:frontDoor',
      'park-lane:frontDoor',
      'donut-shop:frontDoor',
      'petty-cash:frontDoor',
      'courthouse:frontDoor',
      'jail:frontDoor',
    ]);
    const orig = apt.doors!.find((d) => d.id === 'frontDoor')!;
    expect(front[0]!.hinge).toEqual({ ...orig.hinge, x: orig.hinge.x + 13, z: orig.hinge.z + 12 });
    // The living room of Alder Court sits where the apartment's does, moved.
    expect(roomAt(hood, 2 + 13, 2 + 12)).toBe('living');
    const site = hood.sites!.find((s) => s.id === 'alder-court')!;
    expect(site.points!.suspectStart).toEqual({ x: 4.4 + 13, y: 0, z: 2.9 + 12 });
    expect(site.points!.menuCam).toBeUndefined();
  });

  test('a call only clears the rooms of its own building and lights its own lamps', () => {
    const w = createWorld(hood, domestic, { seed: 4, driverMode: 'asHappened', site: 'main-st-apts' });
    expect(w.rooms.map((r) => r.id).sort()).toEqual(['backroom', 'bathroom', 'bedroom', 'kitchen', 'living']);
    expect(w.level.lights!.filter((l) => l.id.startsWith('main-st-apts:')).length).toBe(5);
    expect(w.level.lights!.some((l) => l.id.startsWith('alder-court:'))).toBe(false);
    // Where the script stands him: that far from his usual spot, in this building.
    const { x = 0, z = 0 } = domestic.stage!.people!.driver!.off!;
    expect(w.driver.pos.x).toBeCloseTo(4.4 + 13 + x);
    expect(w.driver.pos.z).toBeCloseTo(2.9 + 32 + z);
    // Same derived level every time, so its collision is built once.
    const site = hood.sites!.find((s) => s.id === 'main-st-apts')!;
    expect(siteLevel(hood, dressSite(hood, site, domestic))).toBe(w.level);
  });

  test('you can walk into a placed apartment from the street through its west door', () => {
    const w = createWorld(hood, domestic, { seed: 4, driverMode: 'asHappened', site: 'alder-court' });
    w.officer.pos = { x: 8.6, y: 0, z: 10.9 };
    w.officer.yaw = -Math.PI / 2; // facing +x
    const reached = runUntil(
      w,
      () => w.officer.pos.x > 11,
      4,
      () => ({ move: { x: 0, z: 1 }, yaw: -Math.PI / 2 }),
    );
    expect(reached).toBe(true);
  });

  test('a traffic stop at a roadside site brings its cars, and the driver steps out there', () => {
    const w = createWorld(hood, traffic, { seed: 1, driverMode: 'comply', site: 'main-st-south' });
    const solids = levelGeometry(w.level).solids;
    const carAt = (x: number, z: number) =>
      solids.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ);
    expect(carAt(-4.6, 7 - 40)).toBe(true);
    expect(carAt(-4.4, -3 - 40)).toBe(true);
    expect(
      levelGeometry(hood).solids.some((s) => -4.6 > s.minX && -4.6 < s.maxX && -33 > s.minZ && -33 < s.maxZ),
    ).toBe(false);
    expect(w.level.props.filter((p) => p.id === 'sedan')).toHaveLength(1);
    w.driver.exitAt = 0.5;
    run(w, 3);
    expect(w.driver.state).not.toBe('in_car');
    expect(w.driver.pos.z).toBeCloseTo(7.45 - 40, 0);
  });

  test('snapshots of a patrol-map call restore with the site cars and rooms', () => {
    const w = createWorld(hood, domestic, { seed: 2, driverMode: 'random', site: 'birch-flats' });
    for (let i = 0; i < 60; i++) step(w, emptyInput(w));
    const back = restore(hood, domestic, snapshot(w));
    expect(back.level).toBe(w.level);
    expect(back.rooms.length).toBe(5);
  });
});
