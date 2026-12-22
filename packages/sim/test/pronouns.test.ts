import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aboutPerson, type Incident } from '@ci/shared';
import { SHARED_HEADLINES } from '../src/headline';
import { SIGHTS } from '../src/sights';
import { ALL_INCIDENTS } from './content';

const MALE = /\b(he|he's|he'd|he'll|him|his|himself|sir|male|man|guy)\b/i;
const call = (id: string): Incident => ALL_INCIDENTS.find((i) => i.id === id)!;

/** Every string in a value, with where it sits. */
function strings(v: unknown, at = ''): [string, string][] {
  if (typeof v === 'string') return [[at, v]];
  if (!v || typeof v !== 'object') return [];
  return Object.entries(v).flatMap(([k, x]) => strings(x, `${at}/${k}`));
}

/** Passers-by's conspiracy talk about somebody who is not on the call: Epstein, the man with the bunker. */
const OWN_MAN = [
  'They murdered Epstein. They murdered him and then they went and got lunch!',
  "Bigfoot's no monster. He's a deserter. Korea, I think.",
  "Had a fella follow me for a week. Turned out he lived there. That's what he SAID.",
  "Elvis is in Michigan. He's fat, he's happy, leave him alone.",
  "A guy made me hold up today's newspaper before he'd take his noodles.",
  'One guy opens the door an inch and goes, who killed Epstein. Every time. Good tipper.',
  "My last guest thinks the Earth is flat. He's also my only guest.",
  "Okay, so there's bones broken in Epstein's neck. In his neck! Are you hearing this?",
  "I asked an ex-guard about Epstein and he cried for an hour. Best numbers we've had.",
  "There's a whole thread on who killed Epstein. My dentist is in there. He's very angry.",
  'Somebody posted that the streetlights are listening. And then his account was gone. Gone!',
  "A man at my town hall screamed that I was a clone. He's voting for me, though.",
  'My husband says that is not the real moon. He is upset. We have come very far.',
  'The man in the cul-de-sac painted WHO KILLED EPSTEIN on his garage. In a glossy!',
  "I know a guy who's been to the ice wall. He's selling pieces of it.",
  "I can't say his name or I get banned. You know. The jail guy. The neck guy.",
  "Somebody let that man die in his cell and nobody got fired! I'd have fired everyone!",
  "The man at forty-two has foil on his windows. I've been in. It's nice.",
  'Nobody killed Epstein, and if somebody did, he was off the clock.',
];

describe('nobody is called the wrong he or she', () => {
  it('rewords a shared line for a woman, and leaves a man alone', () => {
    const line = "Sir, he's down. Get him his bag. HE did it himself.";
    expect(aboutPerson(line, 'f')).toBe("Ma'am, she's down. Get her her bag. SHE did it herself.");
    expect(aboutPerson(line, 'm')).toBe(line);
    expect(aboutPerson(line, undefined)).toBe(line);
  });

  it('never calls a woman suspect a man, not even in text taken from the call hers was built on', () => {
    const women = ALL_INCIDENTS.filter((i) => i.roles.driver.look?.sex === 'f');
    expect(women.map((i) => i.id)).toContain('case-bake-sale-cartel');
    for (const inc of women) {
      const { civilians: _c, ...own } = inc as Incident & Record<string, unknown>;
      // Her own lines may say "young man" to the officer.
      const wrong = strings(own).filter(([, t]) => t.includes(' ') && MALE.test(t.replace('young man', '')));
      expect(wrong, inc.id).toEqual([]);
    }
  });

  it("calls the Mailbox Bandit's lookout his mom, and the grandpa a he", () => {
    const mom = strings(call('case-mailbox-bandit').civilians)
      .concat(strings(call('case-mailbox-bandit').lines))
      .map(([, t]) => t)
      .filter((t) => /lookout|lawn chair/i.test(t));
    for (const t of mom) expect(t).not.toMatch(MALE);
    const grandson = call('welfare-check').civilians!.find((c) => c.id === 'grandson');
    expect(
      strings(grandson)
        .map(([, t]) => t)
        .join(' '),
    ).not.toMatch(/\b(grandma|she|her)\b/i);
  });

  it('gives every written voice direction the sex of the person it is for', () => {
    const dirs = JSON.parse(readFileSync('tools/voice-studio/voices.json', 'utf8')) as Record<string, string>;
    const sheet = JSON.parse(readFileSync('packages/client/public/cast/cast.json', 'utf8')) as {
      characters: { id: string; group: string; sex: string }[];
    };
    // The officer, dispatch and the shared yelps are not people the studio casts.
    const notCast = ['officer', 'dispatch', 'dozer', 'radio-units'];
    for (const c of sheet.characters.filter((x) => x.group !== 'shared' && !notCast.includes(x.id))) {
      const d = dirs[c.id];
      expect(d, `${c.id} has no voice direction`).toBeTruthy();
      const she = /\b(woman|girl|grandmother|lady|her|she)\b/i.test(d!);
      const he = /\b(man|boy|grandfather|guy|his|he)\b/i.test(d!);
      expect(c.sex === 'f' ? she && !he : he && !she, `${c.id} (${c.sex}): ${d}`).toBe(true);
    }
  });

  it('has no man or woman in text that can be about anybody: the paper, the patrol sights', () => {
    const GENDERED = /\b(he|he's|him|his|she|she's|her|sir|ma.am|man|woman)\b/i;
    // The cat is a he, and so is Gary Pruitt, Attorney at Law.
    const sights = SIGHTS.map((x) => ({
      ...x,
      lines: x.id === 'cat-walker' ? x.lines.slice(0, 1) : x.lines,
    }));
    const wrong = [...strings(SHARED_HEADLINES), ...strings(sights)].filter(([, t]) => GENDERED.test(t));
    expect(wrong).toEqual([]);
  });

  it('never has a bystander at her own call speak of a woman suspect as a man', () => {
    const cartel = call('case-bake-sale-cartel');
    const wrong = strings(cartel.civilians!.map((c) => [c.say, c.gag]))
      .map(([, t]) => t)
      .filter((t) => /\b(he|him|his|boy|guy)\b/i.test(t));
    // Some name a man of their own (a son-in-law, Epstein, a man in a bunker), the others are about themselves.
    expect(wrong.sort()).toEqual(
      [
        'A bystander announces he does not consent to the sidewalk.',
        'A man in a puffer vest tries to pitch everyone on his coin.',
        "My son-in-law is a deputy. In a different state. He'll hear about this.",
        ...OWN_MAN,
      ].sort(),
    );
  });
});
