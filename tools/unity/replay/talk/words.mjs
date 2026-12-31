// Things people say: every phrase of the old code (also each way its patterns can be said), and what goes wrong with them on the way.
import { readFileSync } from 'node:fs';
import { COMMANDS } from '@ci/sim';

const src = (f) =>
  readFileSync(new globalThis.URL('../../../../packages/client/src/' + f, import.meta.url), 'utf8');

/** A dice of our own, so a run is the same every time. */
export function dice(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.int = (n) => Math.floor(r() * n);
  r.of = (a) => a[r.int(a.length)];
  return r;
}

/** Every text a pattern stands for, at most `most` of them (`*` is none, one or two). Knows only what the old patterns use. */
export function ways(re, most = 600) {
  let i = 0;
  const cross = (a, b) => a.flatMap((x) => b.map((y) => x + y)).slice(0, most);
  function either() {
    let all = [];
    for (;;) {
      let one = [''];
      while (i < re.length && re[i] !== '|' && re[i] !== ')') {
        let part;
        if (re[i] === '(') {
          i += re.startsWith('(?:', i) ? 3 : 1;
          part = either();
          i++;
        } else if (re[i] === '[') {
          const end = re.indexOf(']', i);
          part = [...re.slice(i + 1, end)];
          i = end + 1;
        } else if (re[i] === '\\') {
          if (re[i + 1] !== 'b') throw Error('new in a pattern: ' + re);
          part = [''];
          i += 2;
        } else if (re[i] === '^' || re[i] === '$') {
          part = [''];
          i++;
        } else part = [re[i++]];
        if (re[i] === '?') {
          part = ['', ...part];
          i++;
        } else if (re[i] === '*') {
          part = ['', ...part, ...cross(part, part)];
          i++;
        }
        one = cross(one, part);
      }
      all = all.concat(one);
      if (re[i] !== '|') return all;
      i++;
    }
  }
  return either();
}

const table = src('voiceCommands.ts').split('const PHRASES')[1].split('\n];')[0];
export const PATTERNS = [...table.matchAll(/\[\s*'([^']+)',\s*\/((?:\\.|[^/\\\n])+)\/,?\s*\]/g)].map((m) => [
  m[1],
  m[2],
]);
if (PATTERNS.length !== [...table.matchAll(/\[\s*'/g)].length) throw Error('not every pattern was read');
export const ACTIONS = [...new Set(PATTERNS.map((p) => p[0]))];
const texts = (s) => [...s.matchAll(/'((?:[^'\\\n]|\\.)*)'|"([^"\n]*)"/g)].map((m) => m[1] ?? m[2]);
export const EXAMPLES = texts(src('mic/intent.ts').split('const EXAMPLES')[1].split('\n];')[0]);
export const ALIASES = texts(src('mic/conversation.ts').split('const aliases')[1].split('\n};')[0]);
export const SAID = PATTERNS.flatMap(([, re]) => ways(re));
/** What the officer says by himself: the words of every order on the wheel. */
const strings = (o) =>
  typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : [];
export const ORDERS = [...new Set(strings(COMMANDS))];
const tests = ['voiceCommands', 'micIntent', 'arcadeDialogue', 'localTranscript'].flatMap((f) =>
  texts(
    readFileSync(
      new globalThis.URL(`../../../../packages/client/test/${f}.test.ts`, import.meta.url),
      'utf8',
    ),
  ),
);
const NONSENSE = [
  '', ' ', "'", '-', "' '", '- -', '...', '10-4', '10 4', 'ten four', '٣', 'uh', 'the', 'the a an', 'stop stop', 'non-stop', 'stop-start', "stop's", 'stopped',
  'the sky is purple', 'uh the cars purple', 'hands uh please', 'under a rest', 'show me your hens', 'e m s', 'k 9', 'K-9', 'ids', 'id', "it's", 'bus stop ahead',
]; // prettier-ignore
export const ALL = [...new Set([...SAID, ...EXAMPLES, ...ALIASES, ...ORDERS, ...tests, ...NONSENSE])];

const FILL = [
  'uh',
  'um',
  'sir',
  'please',
  'hey',
  'okay',
  'ok',
  "ma'am",
  'buddy',
  'you',
  'now',
  'like',
  'the',
  'police',
  'I said',
  'right now',
  'er -',
];
// Letters that look like ours, that become ours in small, or that some pattern somewhere takes for a letter or a blank.
const ODD = [
  '’',
  '‘',
  'é',
  'İ',
  'ı',
  'K',
  'ſ',
  'ß',
  'Σ',
  'ａ',
  '٣',
  '\u0301',
  '\u00a0',
  '\u200b',
  '\u200d',
  '\ufeff',
  '\u0085',
  '\u2028',
  '\u3000',
  '\u180e',
  '\u001f',
  '😀',
  '\ud83d',
  '\0',
  '_',
  '—',
  '\r\n',
  '\n',
  '\t',
  '$',
  '`',
  '"',
];
const kinds = [
  (s) => s.toUpperCase(),
  (s) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase()),
  (s) => s + '.',
  (s) => s[0]?.toUpperCase() + s.slice(1) + '!',
  (s, r) =>
    s.replaceAll(
      ' ',
      r.of([', ', '  ', '. ', '... ', '-', ' - ', '\t', '\n', '\u00a0', '\u2009', '', '_', "' "]),
    ),
  (s, r) => `${r.of(FILL)} ${s}`,
  (s, r) => `${s} ${r.of(FILL)}`,
  (s, r) => `${r.of(FILL)}, ${s}, ${r.of(FILL)}?`,
  (s, r) => {
    const w = s.split(' ');
    w.splice(r.int(w.length + 1), 0, r.of(FILL));
    return w.join(' ');
  },
  (s, r) => {
    const w = s.split(' ');
    w.splice(r.int(w.length), 1);
    return w.join(' ');
  },
  // One letter gone, twice, another one, or changed places.
  (s, r) => ((i) => s.slice(0, i) + s.slice(i + 1))(r.int(s.length)),
  (s, r) => ((i) => s.slice(0, i + 1) + s.slice(i))(r.int(s.length)),
  (s, r) =>
    ((i) => s.slice(0, i) + r.of([..."abcdefghijklmnopqrstuvwxyz0123456789' -"]) + s.slice(i + 1))(
      r.int(s.length),
    ),
  (s, r) => ((i) => s.slice(0, i) + (s[i + 1] ?? '') + (s[i] ?? '') + s.slice(i + 2))(r.int(s.length)),
  (s, r) => ((i) => s.slice(0, i) + r.of(ODD) + s.slice(i))(r.int(s.length + 1)),
  (s, r) => ((i) => s.slice(0, i) + r.of(ODD) + s.slice(i + 1))(r.int(s.length)),
  (s, r) => r.of(ODD) + s + r.of(ODD),
  (s) => s.replaceAll("'", '’'),
  (s) => s.replaceAll('k', '\u212a').replaceAll('i', 'İ'),
  (s) => s.replace(/[a-z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)),
  (s, r) => `${s} ${r.of(ALL)}`,
  (s, r) => `${r.of(ALL)}. ${s}`,
];
export const KINDS = kinds.length;
/** `s` as something else might have heard it. */
export const slip = (s, r, kind = r.int(kinds.length)) => kinds[kind](s, r);
