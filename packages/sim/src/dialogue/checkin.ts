import { dist2d } from '@ci/shared';
import remarks from '../../../../content/dialogue/continuations.json' with { type: 'json' };
import compact from '../../../../content/dialogue/quickReplies.json' with { type: 'json' };
import data from '../../../../content/dialogue/checkins.json' with { type: 'json' };
import type { World } from '../types';
import { bump } from '../driver/mood';
import { commandTarget } from '../civilians/target';
import { replyBeat } from './beats';
import {
  inquiries,
  questions,
  personalAnswer,
  isInquiry,
  distraction,
  bodies,
  type Inquiry,
} from './personal';
import { say } from './floor';

type Topic = (typeof data)['case-union-party'][number];
/** Follow-ups to a thing a driver brought up by himself (none today: the drivers talk in scenes now). */
export const continuations: (Topic & { personality: string })[] = remarks;
export const fullTopics: Record<string, Topic[]> = data;
export const topics: Record<string, Topic[]> = Object.fromEntries(
  Object.entries(fullTopics).map(([id, rows]) => [
    id,
    rows.map((row) => ({ ...row, ...compact[row.label as keyof typeof compact] })),
  ]),
);
// Keep the same script and facts. Talkative drivers give longer details only when asked.
const talkative = new Map<Topic, Topic>();
for (const [key, rows] of Object.entries(topics)) {
  rows.forEach((row, i) => {
    const detail = fullTopics[key]![i]!.detail;
    if (detail.length > row.detail.length) talkative.set(row, { ...row, detail });
  });
}
export const FOLLOW_WINDOW = 18;
export const prompts = {
  open: 'Everything alright?',
  listen: 'Go on.',
  close: 'Okay then.',
  help: 'Can I help you?',
};
const labels = {
  open: 'Check in',
  listen: 'Let them talk',
  close: 'Move on',
  help: 'Offer help',
  heard: 'Respond',
};
export type Turn = keyof typeof prompts | 'detail' | 'heard';
type Choice = Turn | Inquiry | 'promise' | 'resume';
export type Exchange = {
  owner?: number;
  promised?: boolean;
  pausedUntil?: number;
  resumed?: boolean;
  inquiry?: Inquiry;
  previous?: Inquiry;
  step: 'opening' | 'follow' | 'done';
  reply: string;
  until?: number;
  listened?: boolean;
  source?: number;
  extended?: boolean;
};

function source(w: World) {
  const r = w.floor.remark;
  if (r && w.t <= r.end + FOLLOW_WINDOW) return r.index;
  const x = w.floor.exchange;
  return x && (x.step !== 'done' || x.inquiry) ? x.source : undefined;
}
export function topicFor(w: World) {
  const indexOfRemark = source(w);
  if (indexOfRemark !== undefined) {
    const topic = continuations[indexOfRemark];
    return topic?.personality === w.driver.personality?.id ? topic : undefined;
  }
  const key = Object.hasOwn(topics, w.incident.id) ? w.incident.id : w.driver.personality?.id;
  if (!key || !Object.hasOwn(topics, key)) return;
  const pool = (w.floor.exchange?.extended ? fullTopics : topics)[key]!;
  // Do not advance story dice merely by opening the wheel.
  const index = (Math.imul(w.seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0) % pool.length;
  const row = pool[index]!;
  return (w.driver.brain?.traits.chatty ?? 0.5) >= 0.75 ? (talkative.get(row) ?? row) : row;
}
export function options(w: World): Turn[] {
  const d = w.driver;
  if (
    w.si ||
    distraction(w, w.oiTag) ||
    !w.officer.alive ||
    w.officer.down ||
    d.hp <= 0 ||
    d.slump ||
    w.mission.ended ||
    !['standing', 'in_car', 'hands_up'].includes(d.state) ||
    d.gunOut ||
    d.knifeOut ||
    w.floor.unasked.back ||
    dist2d(w.officer.pos, d.pos) > 4 ||
    !topicFor(w) ||
    commandTarget(w).kind === 'civilian'
  )
    return [];
  const r = w.floor.remark;
  if (r && w.t <= r.end + FOLLOW_WINDOW) return w.t < r.end ? [] : ['detail', 'listen', 'close'];
  const x = w.floor.exchange;
  if (!x) return ['open'];
  if (x.pausedUntil !== undefined) return [];
  // The reply must have actually played. A cancelled answer cannot unlock a question about it.
  if (x.step === 'done' || x.until === undefined || w.t < x.until || w.t > x.until + FOLLOW_WINDOW) return [];
  return x.step === 'opening' ? ['detail', 'listen', 'close'] : ['help', 'heard'];
}
// The short path is unchanged. Extra branches live on the full Talk page and in mic mode.
export function choices(w: World): Choice[] {
  const basic = options(w),
    x = w.floor.exchange;
  if (
    x?.pausedUntil !== undefined &&
    x.owner === w.oiTag &&
    x.pausedUntil >= w.t &&
    !w.si &&
    !distraction(w, w.oiTag) &&
    dist2d(w.officer.pos, w.driver.pos) <= 4 &&
    !w.floor.unasked.back &&
    commandTarget(w).kind !== 'civilian'
  )
    return ['resume'];
  if (basic.includes('listen')) return [...basic, 'promise'];
  if (basic.includes('heard') && Object.hasOwn(bodies, topicFor(w)?.label ?? ''))
    return [...basic, ...inquiries];
  if (
    x?.inquiry &&
    !x.pausedUntil &&
    !w.floor.remark &&
    x.until !== undefined &&
    x.until <= w.t &&
    w.t <= x.until + FOLLOW_WINDOW &&
    !x.previous &&
    !w.si &&
    !distraction(w, w.oiTag) &&
    !w.floor.unasked.back &&
    dist2d(w.officer.pos, w.driver.pos) <= 4 &&
    commandTarget(w).kind !== 'civilian'
  )
    return inquiries.filter((q) => q !== x.inquiry);
  return basic;
}
export function checkinLines(w: World): `ask:${string}`[] {
  return choices(w).map((t) => `ask:check:${t}` as const);
}
export function prompt(w: World, turn: string, hint: boolean) {
  if (Object.hasOwn(questions, turn)) return questions[turn as keyof typeof questions][hint ? 1 : 0];
  if (turn === 'story') return hint ? 'Tell me the whole story.' : 'Full story';
  if (turn === 'detail') return topicFor(w)?.[hint ? 'question' : 'label'] ?? '';
  if (turn === 'heard')
    return hint
      ? (topicFor(w)?.[w.floor.exchange?.listened ? 'afterListen' : 'afterDetail'] ?? '')
      : labels.heard;
  if (!Object.hasOwn(labels, turn)) return '';
  return (hint ? prompts : labels)[turn as keyof typeof prompts];
}
export function checkin(w: World, choice: Choice | 'story') {
  const turn = choice === 'story' ? 'open' : choice;
  if (!choices(w).includes(turn) || w.t < w.mission.cmdReadyAt) return;
  const f = w.floor;

  if (turn === 'resume') {
    const saved = f.exchange!;
    f.exchange = { ...saved, resumed: true };
    delete f.exchange.pausedUntil;
    delete f.exchange.until;
    w.mission.cmdReadyAt = w.t + 1.1;
    w.mission.cmdTotal++;
    w.driver.lastCmd = w.t;
    say(w, { type: 'ask', id: 'check:resume', text: questions.resume[1] }, { how: 'listen' });
    say(w, { type: 'speak', who: 'driver', text: saved.reply, checkin: true }, { beat: 0.3 });
    return;
  }
  const extended = choice === 'story' || !!f.exchange?.extended;
  const selectedTopic = topicFor(w)!;
  const topic =
    choice === 'story'
      ? (fullTopics[w.incident.id] ?? fullTopics[w.driver.personality?.id ?? ''])?.find(
          (t) => t.label === selectedTopic.label,
        )
      : selectedTopic;
  if (!topic) return;
  const reply = isInquiry(turn)
    ? personalAnswer(w, topic.label, turn)
    : topic[turn === 'promise' ? 'listen' : turn];
  const step =
    turn === 'open'
      ? 'opening'
      : turn === 'detail' || turn === 'listen' || turn === 'promise'
        ? 'follow'
        : 'done';
  w.mission.cmdReadyAt = w.t + 1.1;
  w.mission.cmdTotal++;
  w.driver.lastCmd = w.t;
  const text = prompt(w, choice, true);
  const selected = source(w);
  delete f.remark;
  f.exchange = {
    step,
    reply,
    owner: w.oiTag,
    ...(turn === 'promise' ? { promised: true } : {}),
    ...(isInquiry(turn)
      ? { inquiry: turn, ...(f.exchange?.inquiry ? { previous: f.exchange.inquiry } : {}) }
      : {}),
    ...(extended ? { extended: true } : {}),
    ...(selected !== undefined ? { source: selected } : {}),
    ...(turn === 'listen' || turn === 'promise' ? { listened: true } : {}),
  };
  say(w, { type: 'ask', id: 'check:' + choice, text }, { how: 'listen' });
  say(
    w,
    { type: 'speak', who: 'driver', text: reply, checkin: true },
    { beat: extended || turn === 'listen' ? replyBeat(w) : Math.min(0.36, replyBeat(w)) },
  );
  if (turn === 'listen' || turn === 'promise') bump(w, 'anger', -3);
  if (turn === 'worry') bump(w, 'panic', -2);
  if (turn === 'need' || turn === 'reset') {
    const t = w.driver.brain?.traits;
    const reassurance = turn === 'need' ? (t?.nervous ?? 0.5) : 1 - (t?.rude ?? 0.5);
    if (turn === 'need') bump(w, 'fear', -2 - 2 * reassurance);
    w.driver.compliance = Math.min(100, w.driver.compliance + 1 + Math.round(2 * reassurance));
  }
  if (turn === 'reset') bump(w, 'anger', -3);
  if (turn === 'truth' && (w.driver.brain?.traits.rude ?? 0) > 0.68) bump(w, 'anger', 2);
  if (turn === 'help') bump(w, 'fear', -4);
  if (turn === 'detail') bump(w, 'panic', -2);
}
