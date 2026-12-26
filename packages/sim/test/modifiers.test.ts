import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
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
import {
  DEFAULT_EQUIPMENT,
  FOG_CORRECTION,
  MODIFIERS,
  cleanMods,
  createShift,
  createWorld,
  dailyMods,
  dailySeed,
  emptyInput,
  fogTold,
  hasMod,
  modCallXp,
  modEquipment,
  modIntentOdds,
  modMood,
  modStamina,
  moonLine,
  modReachItem,
  weatherLine,
  partnerQuip,
  pendingCall,
  shiftHash,
  shiftWorld,
  stateHash,
  step,
  stepShift,
  MOOD_START,
  type ModId,
  type PlayerInput,
  type Shift,
} from '../src/index';
import { hasGun } from '../src/driver/personality';
import { heard, incident, level, makeWorld, run } from './helpers';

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
const shiftWith = (mods: ModId[], seed = 5): Shift =>
  createShift(hood, { seed, incidents: cat.incidents, length: 900, mods });
const idle = (s: Shift): PlayerInput[] => shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i));
function runShift(s: Shift, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 30); i++) stepShift(s, idle(s));
}

describe('daily seed and modifiers', () => {
  test('a date maps to the same seed every time, and different dates to different seeds', () => {
    expect(dailySeed('2026-11-30')).toBe(dailySeed('2026-11-30'));
    expect(dailySeed('2026-11-30')).not.toBe(dailySeed('2026-12-01'));
    const seed = dailySeed('2026-11-30');
    expect(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 31).toBe(true);
    // Pinned: the seed and mods are the game's shared daily, so changing the hash changes everyone's day.
    expect(seed).toBe(391843099);
    expect(dailyMods('2026-11-30')).toEqual(['rookie', 'donut']);
    expect(dailyMods('2026-12-01')).toEqual(['fullMoon', 'fog']);
  });

  test("the day's modifiers are rolled from the date alone: two, from different groups, repeatable", () => {
    const seen = new Set<ModId>();
    for (let d = 0; d < 400; d++) {
      const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
      const mods = dailyMods(date);
      expect(dailyMods(date)).toEqual(mods);
      expect(mods).toHaveLength(2);
      const groups = mods.map((m) => MODIFIERS.find((x) => x.id === m)!.group);
      expect(new Set(groups).size).toBe(2);
      mods.forEach((m) => seen.add(m));
    }
    // Over a year every modifier comes up.
    expect(seen.size).toBe(MODIFIERS.length);
    expect(dailyMods('2026-11-30')).toEqual(dailyMods('2026-11-30'));
  });

  test('every modifier has a name and a one-line description; cleanMods keeps only known ids', () => {
    for (const m of MODIFIERS) {
      expect(m.name.length).toBeGreaterThan(3);
      expect(m.blurb).not.toContain('\n');
    }
    expect(MODIFIERS.length).toBeGreaterThanOrEqual(6);
    expect(cleanMods(['rookie', 'nope', 'rookie', 'fullMoon', 7])).toEqual(['fullMoon', 'rookie']);
    expect(cleanMods('x')).toEqual([]);
  });
});

describe('modifier effects', () => {
  test('Taser at 5%: one taser shot and no spare cartridge, on patrol and on a call', () => {
    expect(modEquipment(DEFAULT_EQUIPMENT, ['taser5']).taser.spareCartridges).toBe(0);
    expect(modEquipment(DEFAULT_EQUIPMENT, []).taser.spareCartridges).toBe(
      DEFAULT_EQUIPMENT.taser.spareCartridges,
    );
    const s = shiftWith(['taser5']);
    expect(s.patrol.officer.taser).toBe(1);
    expect(s.patrol.officer.taserSpares).toBe(0);
    const w = makeWorld({ equipment: modEquipment(DEFAULT_EQUIPMENT, ['taser5']), mods: ['taser5'] });
    expect(w.officer.taserSpares).toBe(0);
  });

  test('Budget Cuts: one spare magazine, and the backup call goes nowhere', () => {
    expect(modEquipment(DEFAULT_EQUIPMENT, ['budget']).pistol.mags).toBe(1);
    const s = shiftWith(['budget']);
    expect(s.patrol.officer.mags).toBe(1);
    const w = makeWorld({ mods: ['budget'] });
    step(w, { ...emptyInput(w), command: 'backup' });
    const radios = w.events.flatMap((e) => (e.type === 'radio' ? [e.text] : []));
    expect(radios.at(-1)).toMatch(/Budget cuts/);
    run(w, 30);
    expect(w.backup).toBeUndefined();
    expect(w.officers).toHaveLength(1);
    // Without it, backup comes as ever.
    const plain = makeWorld();
    step(plain, { ...emptyInput(plain), command: 'backup' });
    expect(plain.backup).toBeDefined();
  });

  test('Budget Cuts and Taser at 5% reach the calls of a shift (equipment is carried in)', () => {
    const s = shiftWith(['taser5', 'budget'], 9);
    for (let i = 0; i < 30 * 120 && !pendingCall(s); i++) stepShift(s, idle(s));
    const c = pendingCall(s)!;
    stepShift(
      s,
      idle(s).map((x) => ({ ...x, answer: true })),
    );
    s.patrol.officers[0]!.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
    stepShift(s, idle(s));
    const w = shiftWorld(s);
    expect(w).not.toBe(s.patrol);
    expect(w.opts.mods).toEqual(['taser5', 'budget']);
    expect(w.officer.taserSpares).toBe(0);
    expect(w.officer.mags).toBe(1);
  });

  test('Full Moon: fewer people comply, more fight or run; the same seed always rolls the same', () => {
    const odds = { fight: 0.2, comply: 0.5 };
    expect(modIntentOdds(odds, [])).toEqual(odds);
    const moon = modIntentOdds(odds, ['fullMoon']);
    expect(moon.comply).toBeLessThan(odds.comply);
    expect(moon.fight).toBeGreaterThan(odds.fight);
    expect(1 - moon.fight - moon.comply).toBeGreaterThan(1 - odds.fight - odds.comply);
    const count = (mods: ModId[]) => {
      let comply = 0;
      for (let seed = 1; seed <= 300; seed++)
        if (
          createWorld(level, incident, { seed, driverMode: 'random', twists: 'none', mods }).intent0 ===
          'comply'
        )
          comply++;
      return comply;
    };
    expect(count(['fullMoon'])).toBeLessThan(count([]));
    expect(count(['fullMoon'])).toBe(count(['fullMoon']));
  });

  test('Full Moon and Heatwave make suspects grumpier; Heatwave tires them out', () => {
    const base = MOOD_START.comply;
    expect(modMood(base, [])).toEqual(base);
    expect(modMood(base, ['fullMoon']).anger).toBeGreaterThan(base.anger);
    expect(modMood(base, ['heatwave']).anger).toBeGreaterThan(modMood(base, ['fullMoon']).anger);
    expect(modMood(base, ['heatwave', 'fullMoon']).anger).toBeLessThanOrEqual(100);
    expect(modStamina(60, [])).toBe(1);
    expect(modStamina(0, ['heatwave'])).toBe(1);
    expect(modStamina(40, ['heatwave'])).toBeLessThan(1);
    expect(modStamina(500, ['heatwave'])).toBe(0.5);
    const w = createWorld(level, incident, { seed: 4, driverMode: 'comply', mods: ['heatwave'] });
    const plain = createWorld(level, incident, { seed: 4, driverMode: 'comply' });
    expect(w.driver.mood.anger).toBeGreaterThan(plain.driver.mood.anger);
  });

  test('Rookie Partner: remarks come on a clock, the same ones for the same seed, never without the mod', () => {
    expect(partnerQuip([], 3, 41, 1 / 30, 41)).toBeNull();
    let said = 0;
    const lines: string[] = [];
    for (let i = 1; i <= 30 * 200; i++) {
      const q = partnerQuip(['rookie'], 3, i / 30, 1 / 30, 41);
      if (q) {
        said++;
        lines.push(q);
      }
    }
    expect(said).toBe(Math.floor(200 / 41));
    const again: string[] = [];
    for (let i = 1; i <= 30 * 200; i++) {
      const q = partnerQuip(['rookie'], 3, i / 30, 1 / 30, 41);
      if (q) again.push(q);
    }
    expect(again).toEqual(lines);
    // On a shift they land on the radio as the partner's.
    const s = shiftWith(['rookie']);
    runShift(s, 130);
    expect(s.radio.some((l) => l.who === 'partner')).toBe(true);
    const none = shiftWith([]);
    runShift(none, 130);
    expect(none.radio.some((l) => l.who === 'partner')).toBe(false);
    // And on a call.
    const w = makeWorld({ mods: ['rookie'] });
    run(w, 90);
    const fromDale = w.events.filter((e) => e.type === 'radio' && e.from === 'DALE');
    expect(fromDale).toHaveLength(2);
  });

  test('Full Moon: dispatch warns about it once, early in a call', () => {
    expect(moonLine([], 1, 2.5, 1 / 30)).toBeNull();
    const w = makeWorld({ mods: ['fullMoon'] });
    heard(w, 10, true);
    const warns = w.events.filter((e) => e.type === 'radio' && /moon/i.test(e.text));
    expect(warns).toHaveLength(1);
  });

  test('Fog of Paperwork: dispatch sometimes gets the call wrong, and corrects itself on scene', () => {
    expect(fogTold('Traffic stop', '12 Main St', 0.1, 0.5)).toBeNull();
    const vague = fogTold('Traffic stop', '12 Main St', 0.4, 0.5)!;
    expect(vague.kind).not.toBe('Traffic stop');
    expect(vague.address).toBe('12 Main St');
    const wrong = fogTold('Traffic stop', '12 Main St', 0.9, 0.5)!;
    expect(wrong.kind).toBe('Traffic stop');
    expect(wrong.address).not.toBe('12 Main St');
    expect(wrong.address.endsWith(' Main St')).toBe(true);
    const s = shiftWith(['fog'], 11);
    let wrongOnes = 0;
    for (let seed = 1; seed <= 12 && wrongOnes === 0; seed++) {
      const f = shiftWith(['fog'], seed);
      for (let i = 0; i < 30 * 400; i++) stepShift(f, idle(f));
      for (const c of f.calls) if (c.told) wrongOnes++;
    }
    expect(wrongOnes).toBeGreaterThan(0);
    expect(s.opts.mods).toEqual(['fog']);
    expect(FOG_CORRECTION('Traffic stop', '12 Main St')).toMatch(/Correction/);
  });

  test('Donut Run and the manual pay bonus XP', () => {
    expect(modCallXp([], 60, 100)).toEqual([]);
    expect(modCallXp(['donut'], 60, 150)).toEqual([['Donut Run: quick clear', 20]]);
    expect(modCallXp(['donut'], 60, 250)).toEqual([['Donut Run: quick clear', 10]]);
    expect(modCallXp(['donut'], 60, 400)).toEqual([]);
    expect(modCallXp(['manual'], 60, null)).toEqual([['Never read the manual', 30]]);
    expect(modCallXp(['donut', 'manual'], 50, 100)).toHaveLength(2);
    expect(hasMod(['donut'], 'manual')).toBe(false);
  });

  test('a shift with modifiers is deterministic and its hash matches a twin run', () => {
    const a = shiftWith(['fullMoon', 'rookie', 'fog'], 21);
    const b = shiftWith(['fullMoon', 'rookie', 'fog'], 21);
    runShift(a, 150);
    runShift(b, 150);
    expect(shiftHash(a)).toBe(shiftHash(b));
    expect(stateHash(shiftWorld(a))).toBe(stateHash(shiftWorld(b)));
    expect(a.radio).toEqual(b.radio);
  });
});

describe('second batch of modifiers (Dec 2026)', () => {
  test('days already played keep their modifiers; the new ones join the roll from 2026-12-02', () => {
    const NEW: ModId[] = ['rain', 'viral', 'surplus', 'audit'];
    for (let d = 0; d < 335; d++) {
      const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
      expect(dailyMods(date).some((m) => NEW.includes(m))).toBe(false);
    }
    const seen = new Set<ModId>();
    for (let d = 0; d < 120; d++)
      dailyMods(new Date(Date.UTC(2026, 11, 2 + d)).toISOString().slice(0, 10)).forEach((m) => seen.add(m));
    for (const m of NEW) expect(seen.has(m)).toBe(true);
  });

  test('Taser Surplus: three more cartridges, one spare magazine', () => {
    const eq = modEquipment(DEFAULT_EQUIPMENT, ['surplus']);
    expect(eq.taser.spareCartridges).toBe(DEFAULT_EQUIPMENT.taser.spareCartridges + 3);
    expect(eq.pistol.mags).toBe(1);
  });

  test('Rain Night: fewer suspects fight, the same number comply', () => {
    const odds = { fight: 0.25, comply: 0.55 };
    const wet = modIntentOdds(odds, ['rain']);
    expect(wet.fight).toBeCloseTo(0.15);
    expect(wet.comply).toBe(0.55);
    expect(modIntentOdds(odds, [])).toBe(odds);
  });

  test('Going Viral: on about half the seeds the gun is a phone; knives and phones stay', () => {
    let phones = 0;
    for (let seed = 1; seed <= 200; seed++) if (modReachItem(['viral'], seed, 'gun') === 'phone') phones++;
    expect(phones).toBeGreaterThan(70);
    expect(phones).toBeLessThan(130);
    expect(modReachItem(['viral'], 3, 'knife')).toBe('knife');
    expect(modReachItem([], 3, 'gun')).toBe('gun');
  });

  test('Going Viral: a fighting driver with a phone gives no gun tells; one with a gun still does', () => {
    const seeds = [...Array(40).keys()].map((s) => s + 1);
    const phone = seeds.find((s) => modReachItem(['viral'], s, 'gun') === 'phone')!;
    const gun = seeds.find((s) => modReachItem(['viral'], s, 'gun') === 'gun')!;
    const armed = (seed: number) => hasGun(makeWorld({ seed, driverMode: 'fight', mods: ['viral'] }));
    const w = makeWorld({ seed: phone, driverMode: 'fight', mods: ['viral'] });
    if (!w.driver.waistGun) expect(armed(phone)).toBe(false);
    expect(armed(gun)).toBe(true);
  });

  test('Rain Night and Going Viral: dispatch says so once, early in the call', () => {
    expect(weatherLine(['rain'], 1, 4.5, 1 / 30)).toMatch(/rain/i);
    expect(weatherLine(['rain'], 1, 10, 1 / 30)).toBeNull();
    expect(weatherLine(['viral'], 1, 7, 1 / 30)).toBeTruthy();
    expect(weatherLine([], 1, 4.5, 1 / 30)).toBeNull();
  });

  test('Audit Week: S and A grades pay extra, the rest nothing', () => {
    expect(modCallXp(['audit'], 100, null, 'S')).toEqual([['Audit Week: survived', 60]]);
    expect(modCallXp(['audit'], 100, null, 'A')).toEqual([['Audit Week: survived', 30]]);
    expect(modCallXp(['audit'], 100, null, 'C')).toEqual([]);
    expect(modCallXp(['audit'], 100, null)).toEqual([]);
  });
});
