// What words mean: every phrase of the old code, and thousands of ways to say or mishear it.
import { pinned, put } from '../kit.mjs';
import { ACTIONS, ALL, EXAMPLES, KINDS, SAID, dice, slip } from '../talk/words.mjs';
import { matchVoice, matchVoiceAll, normalize } from '../../../../packages/client/src/voiceCommands.ts';
import { SCARY, guesses, interpret, phraseScore } from '../../../../packages/client/src/mic/intent.ts';
pinned('client/src/voiceCommands.ts', 'client/src/mic/intent.ts');

put('scary', {}, [...SCARY]);

const r = dice(1);
const list = [...ALL];
for (const s of ALL) for (let k = 0; k < KINDS; k++) list.push(slip(s, r, k));
// And two things wrong at once.
for (let i = 0; i < 20000; i++) list.push(slip(slip(r.of(ALL), r), r));
const met = new Set();
const bunch = (all, n) =>
  Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, i * n + n));
for (const [i, some] of bunch(list, 500).entries())
  put('match ' + i, some, some.map((s) => {
    const all = matchVoiceAll(s);
    for (const a of all) met.add(a);
    return [normalize(s), matchVoice(s), all.join(' ')];
  })); // prettier-ignore

// Every letter there is, between two of ours.
const letters = [];
for (let c = 0; c < 65536; c += 64)
  letters.push(Array.from({ length: 64 }, (_, i) => 'x' + String.fromCharCode(c + i)).join('') + 'x');
for (let c = 0x10000; c < 0x20000; c += 64)
  letters.push(Array.from({ length: 64 }, (_, i) => 'x' + String.fromCodePoint(c + i)).join('') + 'x');
put(
  'letters',
  letters,
  letters.map((s) => [normalize(s), null, matchVoiceAll(s).join(' ')]),
);

// The ladder. What the game allows: all, nothing, only the scary ones, or some.
const kinds = {};
const allowed = [
  ACTIONS,
  [],
  [...SCARY],
  ...Array.from({ length: 30 }, () => ACTIONS.filter(() => r() < 0.5)),
];
const near = [...EXAMPLES, ...SAID.filter((_, i) => i % 7 === 0), ...ALL.slice(-120)];
const heard = [];
for (const s of near) for (let k = 0; k < 5; k++) heard.push(k ? slip(s, r) : s);
for (let i = 0; i < 6000; i++) heard.push(slip(slip(r.of(EXAMPLES), r), r));
for (const [i, some] of bunch(heard, 250).entries()) {
  const ok = allowed[i % allowed.length];
  const may = (a) => ok.includes(a);
  put('ladder ' + i, { some, ok }, some.map((s, k) => {
    const v = interpret(s, may, k % 3);
    kinds[v.kind + (v.guess ? ' guess' : '')] = (kinds[v.kind + (v.guess ? ' guess' : '')] ?? 0) + 1;
    return { v, g: guesses(s, may, 1 + (k % 4)), p: phraseScore(s, EXAMPLES[k % EXAMPLES.length]) };
  })); // prettier-ignore
}
put('examples', EXAMPLES, {});
console.log(
  `${ALL.length} phrases, ${list.length} ways to hear them, ${heard.length} on the ladder; actions met ${met.size} of ${ACTIONS.length}; ${JSON.stringify(kinds)}`,
);
