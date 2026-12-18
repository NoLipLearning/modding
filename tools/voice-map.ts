/** Produce reproducible actor/line assignments without touching the game's installed recordings. */
import { writeFileSync } from 'node:fs';
import { lineKey, type VoiceId } from '../packages/shared/src';
import { DOZER_LINES, FIRST_SHIFT_LINE, QUIPS } from '../packages/sim/src';
import { loadContent } from '../packages/server/src/content';
import cast from '../packages/client/src/audio/cast.json' with { type: 'json' };
import dialogue from '../content/dialogue/afterCall.json' with { type: 'json' };
import { callKind } from '../packages/sim/src/pacing';
import { matchingSites } from '../packages/sim/src/world';
import { EN_ROUTE_LINES } from '../packages/sim/src/drives';
const { incidents, levels } = loadContent().catalog;
const catalog = new Map<
  string,
  { actor: string; bank: VoiceId; key: string; text: string; source: string }
>();
function add(actor: string, bank: VoiceId, text: string, source: string) {
  if (!text || /[{}]/.test(text) || !/[a-z]/i.test(text)) return;
  const key = lineKey(text);
  catalog.set([actor, bank, key].join('/'), { actor, bank, key, text, source });
}
for (const [desk, dale] of Object.values(dialogue)) {
  add('dispatch', 'dispatch', desk!, 'context');
  add('Dale', 'civilian', dale!, 'context');
}
for (const t of QUIPS) add('Dale', 'civilian', t, 'partner');
for (const t of [FIRST_SHIFT_LINE, ...DOZER_LINES]) add('Dozer', 'dispatch', t, 'supervisor');
const seen = new Set<string>(['Student', 'Manager', 'Clerk', 'Patron']);
const actors: Record<string, { driver: string; civilian: Record<string, string> }> = cast;
for (const inc of incidents) {
  const group = actors[inc.id];
  if (!group) continue;
  const d = group.driver;
  seen.add(d);
  for (const lines of Object.values(inc.lines ?? {}))
    for (const t of lines ?? []) add(d, 'driver', t, inc.id);
  for (const t of ['Aah!', 'Aah! My leg!', 'Get back!', 'Stop!', 'Okay!', 'No!'])
    add(d, 'driver', t, 'shared');
  for (const c of inc.civilians ?? []) {
    const a = group.civilian[c.id] ?? 'civilian';
    seen.add(a);
    for (const t of c.say ?? []) add(a, 'civilian', t, inc.id);
  }
  if (!inc.site || inc.site.kind === 'crashSite') continue;
  for (const site of matchingSites(levels.neighborhood!, inc)) {
    const addr = site.address;
    if (!addr) continue;
    const kind = callKind(inc).toLowerCase();
    const place = site.id
      .split(/[-:]/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    const name = kind.replace(/^the /, '');
    for (const t of EN_ROUTE_LINES) add('dispatch', 'dispatch', t.replace('{address}', addr), 'drive');
    for (const t of inc.dispatch) add('dispatch', 'dispatch', t.text.replace('{address}', addr), 'incident');
    for (const t of [
      'Unit 12, ' + kind + ' at ' + addr + '. Can you take it?',
      'Unit 14, take the ' + name + ' at ' + addr + '.',
      'Copy your stop. Unit 14, take the ' + name + ' at ' + addr + '.',
      "Unit 12, we'll reassign. Unit 14, take the " + name + ' at ' + place + '.',
      'Unit 12, your ' + name + ' at ' + addr + ' is still open. Head back, or call Code 4 to close it out.',
    ])
      add('dispatch', 'dispatch', t, 'route');
    add('officer', 'officer', 'Unit 12, copy. En route to ' + addr + '.', 'route');
    add('officer', 'officer', 'Unit 12, clear from ' + place + '.', 'route');
  }
}
for (const a of seen) for (const t of ['Ow!', 'Aaaah!', 'Ugh!']) add(a, 'driver', t, 'reaction');
writeFileSync(process.argv[2] ?? 'voice-map.json', JSON.stringify([...catalog.values()], null, 1));
console.log(catalog.size, 'actor-specific and routing entries');
