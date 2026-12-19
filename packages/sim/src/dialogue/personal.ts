import { dist2d } from '@ci/shared';
import answers from '../../../../content/dialogue/personalAnswers.json' with { type: 'json' };
import voices from '../../../../content/dialogue/speakingStyles.json' with { type: 'json' };
import { TRAITS, hashId, remembers, type Trait } from '../brain';
import type { World } from '../types';

export const inquiries = ['worry', 'need', 'truth', 'reset'] as const;
export type Inquiry = (typeof inquiries)[number];
export const questions = {
  worry: ['What worries you?', 'What are you worried about?'],
  need: ['What would help?', 'What would help right now?'],
  truth: ['Missing detail', 'What did you leave out?'],
  reset: ['Start over', 'Can we start over?'],
  promise: ['Hear them out', "I'll hear you out."],
  resume: ['Pick up again', 'Where were we?'],
} as const;
export const isInquiry = (s: string): s is Inquiry => inquiries.some((q) => q === s);
export const bodies: Record<string, Record<Inquiry, string[]>> = answers;
export const styles: Record<Inquiry, Record<Trait, string[]>> = voices;

// One stable leaning per NPC, with situational changes. No saved personality or RNG draw.
export function manner(w: World): Trait {
  const d = w.driver;
  const t = d.brain?.traits;
  if (!t) return 'bold';
  if (d.mood.panic > 58 || d.mood.fear > 65) return 'nervous';
  if (d.mood.anger > 68) return 'rude';
  let pick: Trait = 'bold',
    max = -1;
  for (const k of TRAITS) {
    const score = t[k] + (hashId(w.seed + '|' + k) % 101) / 1000;
    if (score > max) {
      pick = k;
      max = score;
    }
  }
  return pick;
}
// Keep the game and offline recording list on the same set of speakable pairs.
export function fitsReply(lead: string, text: string, brief = false): boolean {
  if (lead.includes('?') && text.includes('?')) return false;
  const firstPair = (line: string) =>
    line
      .toLowerCase()
      .replace(/[.,?!]/g, '')
      .split(/\s+/)
      .slice(0, 2)
      .join(' ');
  if (firstPair(lead) === firstPair(text)) return false;
  return !brief || (lead + ' ' + text).split(/\s+/).length <= 11;
}
export function personalAnswer(w: World, label: string, q: Inquiry): string {
  const choices = bodies[label]![q];
  const style = manner(w);
  const list = styles[q][style];
  const seed = hashId([w.seed, label, q, w.floor.exchange?.listened ? 'heard' : 'detail'].join('|'));
  const text = choices[seed % choices.length]!;
  const t = w.driver.brain?.traits;
  // Keep most quick answers short. Extra detail is more likely after listening.
  const threshold = 0.12 + 0.42 * (t?.chatty ?? 0.5) + (w.floor.exchange?.listened ? 0.14 : 0);
  if (!canLead(label, style)) return text;
  if (!w.floor.exchange?.extended && (Math.floor(seed / 100) % 100) / 100 >= threshold) return text;
  // Try other lines in this same voice before falling back to the bare answer.
  const offset = Math.floor(seed / choices.length);
  for (let i = 0; i < list.length; i++) {
    const lead = list[(offset + i) % list.length]!;
    if (fitsReply(lead, text, !w.floor.exchange?.extended)) return lead + ' ' + text;
  }
  return text;
}
// Only optional conversation is suspended. Ordinary gameplay orders keep their own priority.
export function distraction(w: World, oi: number): 'end' | 'pause' | undefined {
  const d = w.driver,
    o = w.officers[oi];
  if (
    !o ||
    !o.alive ||
    o.down ||
    o.away ||
    w.mission.ended ||
    d.hp <= 0 ||
    d.slump ||
    !['standing', 'in_car', 'hands_up'].includes(d.state) ||
    d.gunOut ||
    d.knifeOut
  )
    return 'end';
  if (
    dist2d(o.pos, d.pos) > 6 ||
    d.mood.panic >= 85 ||
    (d.brain && ['shot', 'taser', 'spray'].some((k) => remembers(d.brain!, k, 2, w.t)))
  )
    return 'pause';
}

export const repair = {
  promise: ["You said you'd hear me out.", 'I was getting to the point.', "I didn't get to finish."],
  accuse: [
    'You just called me a liar.',
    'Can we go back to what I actually said?',
    'You already made up your mind.',
  ],
  insult: [
    'That was a cheap shot.',
    'I heard what you called me.',
    'We were doing fine till that last part.',
  ],
  sorry: ['Okay. I appreciate that.', "We're good. Give me a second.", 'Thanks for saying that.'],
};
// A short callback only if this officer has just done something the driver heard.
export function callback(w: World, chat: string): string | undefined {
  const events = w.driver.brain?.memory.events;
  if (!events || !['sorry', 'small', 'thanks'].includes(chat)) return;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (w.t - e.t > 25) break;
    if (e.who !== String(w.oiTag) || !e.kind.startsWith('dialogue:')) continue;
    const kind = e.kind.slice(9);
    if (!Object.hasOwn(repair, kind)) return;
    const pool = repair[kind as keyof typeof repair];
    if (chat === 'sorry' && kind === 'sorry') return;
    return (chat === 'sorry' && kind !== 'promise' ? repair.sorry : pool)[
      hashId(w.seed + '|' + kind + '|' + chat) % 3
    ];
  }
}

// Keep grief, a missing family member and other vulnerable moments free of throwaway jokes.
const tender = new Set([
  'The empty chair',
  'The first receipt',
  'Room two',
  'The folder',
  'The difference',
  'The comment',
  'The blue sedan',
]);
export function canLead(label: string, style: Trait) {
  return !tender.has(label) || (style !== 'weird' && style !== 'rude' && style !== 'dumb');
}
export const smallTalk: Record<Trait, Record<'small' | 'thanks' | 'sorry' | 'insult', string[]>> = {
  bold: {
    small: [
      "I'll be honest. I've had better mornings.",
      "I've got a question when you're done.",
      "We can talk. What's on your mind?",
    ],
    thanks: ['Anytime. Are we square?', "I said I'd help. I meant it.", "You're welcome. What's next?"],
    sorry: [
      'I appreciate you saying it to my face.',
      "We're good. Let's finish this.",
      "I'll take that. Shake on it later.",
    ],
    insult: [
      'Say that again without the audience.',
      'You can talk to me straight.',
      'You got a point in there somewhere?',
    ],
  },
  rude: {
    small: ['Oh, good. The social part.', 'Is the weather on the test?', 'I was enjoying the quiet.'],
    thanks: ['Print it on a little certificate.', 'Try leading with that next time.', 'Do I get a sticker?'],
    sorry: ['Wow. Did that hurt?', "That's a start, I guess.", 'Hang on, I want to remember this.'],
    insult: [
      'You practice that in the mirror?',
      'Little early for the comedy routine.',
      'Wow. Your mother must be proud.',
    ],
  },
  nervous: {
    small: [
      'Sorry, was I supposed to say something?',
      "Can you tell I'm doing the knee thing?",
      "I'm trying to remember how to stand normally.",
    ],
    thanks: ['Oh, good. I thought I messed up.', 'I did that right, then?', "Sorry. I mean, you're welcome."],
    sorry: [
      'I thought it was something I said.',
      "It's okay. I can breathe now.",
      'Thanks. My stomach just unclenched.',
    ],
    insult: [
      'I was already having a hard time.',
      "Sorry. I don't know what to say to that.",
      'Could we skip that part, please?',
    ],
  },
  chatty: {
    small: [
      'Did you grow up around here too?',
      'Do you ever get recognized off duty?',
      'Has anybody ever pulled you over?',
    ],
    thanks: [
      "You're welcome. My kid says I help too much.",
      "Tell my sister. She'll want proof.",
      'I like being useful. Runs in the family.',
    ],
    sorry: [
      'My dad never said that once. Thanks.',
      'I can go on a bit myself.',
      'Thanks. I was still working out what to say.',
    ],
    insult: [
      "That's exactly how my last job interview ended.",
      'My brother used to say that. Past tense.',
      "I have a whole answer. You won't like it.",
    ],
  },
  dumb: {
    small: [
      'Is this still part of the questions?',
      'Wait, did I miss my turn?',
      'Am I supposed to ask you one back?',
    ],
    thanks: ['For which part?', 'Should I keep doing it?', 'Does that mean I got it right?'],
    sorry: ['Wait, which thing was the mistake?', 'Oh. I thought I was in trouble.', 'Do I say sorry back?'],
    insult: ['Was that aimed at me?', "I don't think that's a compliment.", 'Hang on, I just got it.'],
  },
  weird: {
    small: [
      'Do the dogs get employee pictures?',
      'Do you name the cars or just number them?',
      'Can I ask how you wash that vest?',
    ],
    thanks: [
      "I'm putting this on my résumé.",
      'My good deed. Back to being difficult.',
      'Somewhere, my guidance counselor just smiled.',
    ],
    sorry: [
      'Apology accepted. No paperwork necessary.',
      "Let's blame the moon and move on.",
      "I'm going to pretend we just met.",
    ],
    insult: [
      'There goes our matching tattoo idea.',
      "That's coming out of your birthday card.",
      "We're definitely taking separate vacation photos.",
    ],
  },
};
export function chatVariant(w: World, k: keyof typeof smallTalk.bold) {
  const b = w.driver.brain;
  if (!b || w.incident.id.startsWith('case-')) return;
  const style = manner(w);
  // Leave room for the incident and personality's own authored lines.
  if (b.traits[style] < 0.6 || hashId(w.seed + '|' + k) % 3 === 0) return;
  const pool = smallTalk[style][k];
  const used = w.events
    .slice(-64)
    .filter((e) => e.type === 'speak' && e.who === 'driver' && (e.si ?? 0) === w.si);
  const offset = hashId(k + '|' + w.seed) % pool.length;
  return [...pool.slice(offset), ...pool.slice(0, offset)].find(
    (line) => !used.some((e) => 'text' in e && e.text === line),
  );
}
