import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { IncidentSchema } from '@ci/shared';
import type { World } from '../src/index';
import { LINES, linesOf, type LineSet } from '../src/driver/lines';

const dir = new URL('../../../content/incidents/', import.meta.url);
const incidents = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => IncidentSchema.parse(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))))
  // The ride-along tutorial is a scripted copy of the traffic stop with an honest driver.
  .filter((i) => !i.tutorial);
const others = incidents.filter((i) => i.id !== 'traffic-stop');
const keys = Object.keys(LINES) as LineSet[];
const trafficLines = new Set<string>(Object.values(LINES).flat());

describe('calls other than the traffic stop', () => {
  test('there are calls to check', () => {
    expect(others.length).toBeGreaterThan(5);
  });

  test.each(others.map((i) => [i.id, i] as const))(
    '%s: no suspect line comes from the traffic stop',
    (_id, incident) => {
      const world = { incident } as World;
      for (const k of keys) {
        for (const line of linesOf(world, k)) {
          // A line the call wrote itself may match a roadside one; only the fallback is off limits.
          if (!incident.lines?.[k]) expect(trafficLines.has(line), `${k}: "${line}"`).toBe(false);
          expect(line).not.toMatch(/Route 9/i);
        }
      }
    },
  );

  test.each(others.map((i) => [i.id, i] as const))(
    '%s: officer and radio text does not name Route 9',
    (_id, incident) => {
      const said = [
        incident.place ?? '',
        ...Object.values(incident.commandText ?? {}),
        ...Object.values(incident.radioText ?? {}),
        ...incident.dispatch.map((d) => d.text),
      ];
      for (const text of said) expect(text).not.toMatch(/Route 9|Marcus Hale|stopped you/i);
    },
  );

  test('the gas station man has his own lines for what he can be asked', () => {
    const gas = others.find((i) => i.id === 'gas-station-armed')!;
    for (const k of ['gunOut', 'yelled', 'calmOk', 'calmMeh', 'explainOk', 'explainNo'] as const) {
      expect(gas.lines?.[k]?.length, k).toBeGreaterThan(0);
    }
    expect(gas.commandText?.explain).toBeDefined();
  });
});

describe('the traffic stop', () => {
  test('still uses the roadside lines', () => {
    const t = incidents.find((i) => i.id === 'traffic-stop')!;
    expect(linesOf({ incident: t } as World, 'explainOk')).toBe(LINES.explainOk);
    expect(t.place).toBe('Route 9');
  });
});
