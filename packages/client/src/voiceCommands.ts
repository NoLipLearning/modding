import type { CommandId } from '@ci/shared';

/**
 * Voice control (playtest round 2: "maybe voice control in this game would be better"). Say an
 * order out loud ("show me your hands", "get on the ground") and the officer gives it, exactly as
 * if it were picked off the wheel. Off by default: it needs the microphone, and in Chrome the
 * browser sends the audio to its speech service to turn it into text.
 */

/** What a heard phrase means: an order or line, or answering the radio. */
export type VoiceAction = CommandId | 'answer' | `ask:${string}`;

/**
 * Phrases for each action, most specific first: the first match wins ("run his license" before
 * "license", "hands behind your back" before "hands", "get out of here" before "get out").
 */
const PHRASES: readonly [VoiceAction, RegExp][] = [
  ['shotsFired', /\bshots? fired\b/],
  ['runLicense', /\brun (his |her |their |the |a |that )?licen[cs]e\b/],
  ['plate', /\brun (the |that |this )?(plate|tag)s?\b/],
  ['ems', /\b(e ?m ?s|ambulance|medics?|paramedics?)\b/],
  [
    'ammo',
    /\b(low on|out of|need|more|get me|bring me|send)( me)?( some| more)* (ammo|ammunition|bullets|mags|magazines)\b/,
  ],
  [
    'repair',
    /\b(fix|repair) (my |the |our |this )?(car|cruiser|vehicle|unit|tyres?|tires?)\b|\bfleet services?\b|\bneed (a )?(repairs?|mechanic|tow)\b/,
  ],
  ['k9', /\b(k ?9|k nine|canine)\b|\b(send|get|call|bring)( me| in| for)? (the |a )?dog\b/],
  ['backup', /\b(request(ing)?|need|send|call( for)?|get me) (some )?back ?up\b|\bbackup\b/],
  ['behind', /\bhands behind (your |ur )?back\b/],
  ['wheel', /\bhands on (the )?(steering )?wheel\b/],
  ['engine', /\b(turn|shut|switch) (off )?(the )?(engine|car|vehicle)\b|\bengine off\b|\bkill the engine\b/],
  ['leave', /\bleave the area\b|\bget out of here\b|\bgo home\b|\bmove along\b/],
  ['out', /\b(step|get) out\b|\bexit the (car|vehicle)\b|\bout of the (car|vehicle)\b/],
  ['drop', /\bdrop (it|the (gun|weapon|knife)|your (gun|weapon|knife))\b/],
  ['knees', /\b(on|onto|down on) (your|ur) knees\b|\bkneel\b/],
  ['ground', /\b(on|onto|down on) the (ground|floor)\b|\bget down\b|\b(lie|lay) down\b/],
  ['turn', /\bturn around\b|\bface away\b/],
  ['walkback', /\bwalk back(wards)?\b|\bback(wards)? towards? (me|my voice)\b/],
  ['getBack', /\bget back\b|\bstay back\b|\bback up\b|\bback off\b/],
  ['comeHere', /\bcome (here|to me|over here)\b/],
  ['hands', /\b(show|let me see) (me )?(your |ur )?hands\b|\bhands up\b|\bput (your |ur )?hands up\b/],
  ['stop', /\b(don'?t|do not) move\b|\bfreeze\b|\bstop right there\b|^stop$|\bstop\b/],
  ['cuff', /\b(hand)?cuff(s|ing)?\b/],
  ['search', /\bpat (you )?down\b|\bsearch (you|him|her)\b|\bfrisk\b/],
  ['arrest', /\bunder arrest\b|\byou'?re arrested\b/],
  ['sobriety', /\bsobriety\b|\bfield (sobriety )?test\b|\bbeen drinking\b/],
  ['ticket', /\b(write|writing|give|giving) (you )?(a )?(ticket|citation)\b|\bticket\b|\bcitation\b/],
  ['warn', /\bwarning\b|\blet(ting)? you (off|go)\b/],
  [
    'weapons',
    /\b(any|got any|have any) (weapons|guns|knives)\b|\bare you armed\b|\banything (sharp|on you)\b/,
  ],
  ['whose', /\bwhose (car|vehicle)\b|\bis this your (car|vehicle)\b/],
  ['license', /\blicen[cs]e\b|\bregistration\b|\binsurance\b/],
  ['calm', /\bcalm down\b|\brelax\b|\btake it easy\b|\bit'?s (ok|okay|alright|all right)\b/],
  ['explain', /\bjust (want|need) to talk\b|\bmake sure (every ?one|everybody) is (ok|okay|alright)\b/],
  ['answer', /^(copy|copy that|10-?4|ten-? ?four|en route|on my way|show me en route|responding)\b/],
  // Questions for the person (the call's story questions) and small talk. Last, so an order wins a tie.
  ['ask:license', /\blicen[cs]e\b|\bregistration\b|\bpapers\b|\bid\b/],
  [
    'ask:name',
    /\b(what'?s|what is|state|tell me|give me) (your|ur) (full |first |last )?name\b|\bwho are you\b|\byour name\b/,
  ],
  [
    'ask:car',
    /\bwhose (car|vehicle|truck|ride)\b|\bis this your (car|vehicle|truck)\b|\bthis (car|truck) yours\b/,
  ],
  [
    'ask:from',
    /\bwhere (are|were|have) you (coming|come|been|going) from\b|\bcoming from\b|\bwhere have you been\b|\bwhere (were|did) you (you )?(come|go) from\b/,
  ],
  [
    'ask:going',
    /\bwhere (are you|you) (going|headed|heading|off to)\b|\bwhere to\b|\bwhat(?:'s| is) your destination\b|\bheaded (home|to)\b|\bwhere'?s this (trip|drive) going\b/,
  ],
  [
    'ask:drinking',
    /\b(been|you) drinking\b|\banything to drink\b|\bhave you had a?n?y? ?(drinks?|beers?|alcohol)\b/,
  ],
  [
    'ask:stash',
    /\banything (illegal|in the (car|vehicle|trunk)|on you|i should know)\b|\bgot anything (on you|in there)\b|\bdrugs\b/,
  ],
  ['ask:accuse', /\b(are you|you'?re|you are) lying\b|\bstop lying\b|\bi think you'?re lying\b/],
  [
    'ask:chat:thanks',
    /\bthank(s| you)\b|\bappreciate (it|that|your)\b|\bthat'?s (very )?kind\b|\bgood (job|man|boy)\b/,
  ],
  ['ask:chat:sorry', /\b(i'?m|i am|so) sorry\b|\bmy (bad|apologies)\b|\bapologi[sz]e\b|\bforgive me\b/],
  [
    'ask:chat:insult',
    /\b(idiot|moron|stupid|dumb( ?ass)?|jerk|loser|clown|scumbag|bozo|creep|pig|a-?hole|ass ?hole|dick( ?head)?|shut up|shut your (mouth|face)|piece of (shit|crap|garbage|trash)|fuck(ing)?( you| off)?|shit ?head|bitch)\b/,
  ],
  [
    'ask:chat:small',
    /\bhow'?s (it going|your (night|day|evening|morning))\b|\bhow are (you|ya)\b|\bnice (car|ride|night|evening|weather|truck|jacket|dog)\b|\bcool (car|ride|truck)\b|\bgood (evening|morning|afternoon|night)\b|\b(hello|hi there|howdy|hey there)\b|\bnice to meet you\b/,
  ],
];

/** Lower case, no punctuation but apostrophes, single spaces. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9' -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every action a heard phrase could mean, most specific first ("license" is an order and a question). */
export function matchVoiceAll(text: string): VoiceAction[] {
  const t = normalize(text);
  if (!t) return [];
  return PHRASES.filter(([, re]) => re.test(t)).map(([id]) => id);
}

/** The action a heard phrase asks for, or null when it isn't one the game knows. */
export function matchVoice(text: string): VoiceAction | null {
  const t = normalize(text);
  if (!t) return null;
  for (const [id, re] of PHRASES) if (re.test(t)) return id;
  return null;
}

export type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
  abort?(): void;
};
export type RecognitionCtor = new () => Recognition;

export function speechCtor(): RecognitionCtor | null {
  return recognitionCtor();
}

function recognitionCtor(): RecognitionCtor | null {
  const g = globalThis as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return g.SpeechRecognition ?? g.webkitSpeechRecognition ?? null;
}

/** True when this browser can turn speech into text (Chrome and Edge can; Firefox can't). */
export const voiceSupported = (): boolean => recognitionCtor() !== null;

export type Heard = { text: string; action: VoiceAction | null; at: number };

/**
 * Listens while `want(true)` is called, and hands each finished phrase to `onHeard` with what it
 * means. Restarts itself when the browser ends a listening session (it does, after silence).
 */
export function createVoiceCommands(onHeard: (h: Heard) => void) {
  const Ctor = recognitionCtor();
  let rec: Recognition | null = null;
  let on = false;
  let blocked = false;

  const begin = () => {
    if (!Ctor || blocked || rec) return;
    const r = new Ctor();
    r.lang = 'en-US';
    r.continuous = true;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        if (!res.isFinal) continue;
        const text = res[0]?.transcript ?? '';
        if (text.trim()) onHeard({ text: text.trim(), action: matchVoice(text), at: performance.now() });
      }
    };
    r.onerror = (e) => {
      // The player said no to the microphone: stop asking until the page is reloaded.
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') blocked = true;
    };
    r.onend = () => {
      if (rec === r) rec = null;
      if (on && !blocked) setTimeout(begin, 250);
    };
    rec = r;
    try {
      r.start();
    } catch {
      rec = null;
    }
  };

  return {
    /** Call every frame: listen while `yes`, stop otherwise. Cheap when nothing changes. */
    want(yes: boolean): void {
      if (yes === on) return;
      on = yes;
      if (on) begin();
      else {
        const r = rec;
        rec = null;
        r?.stop();
      }
    },
    get listening(): boolean {
      return on && !!rec;
    },
    /** The microphone was refused. */
    get blocked(): boolean {
      return blocked;
    },
  };
}
export type VoiceCommands = ReturnType<typeof createVoiceCommands>;
