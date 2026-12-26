import { FACES } from '@ci/shared';
import compact from '../../../../content/dialogue/quickReplies.json' with { type: 'json' };
import checkins from '../../../../content/dialogue/checkins.json' with { type: 'json' };
import followups from '../../../../content/dialogue/continuations.json' with { type: 'json' };
export const expressionNames = FACES;
export type Expression = (typeof expressionNames)[number];
export type ExpressionBeat = {
  name: Expression;
  from: number;
  until: number;
  release?: number;
  level?: 1 | 2 | 3 | 4 | 5;
  finish?: Expression;
  challenged?: boolean;
  /** Asked for by the script: shows whatever else is going on, on the ground too. */
  held?: true;
  /** The whole body answers with it (takes.ts). */
  take?: import('./takes').Take;
};
export type ExpressionCue = ExpressionBeat & { previous?: ExpressionBeat };
const turns = ['open', 'detail', 'listen', 'close', 'help', 'heard'] as const;
type Row = readonly [Expression, Expression, Expression, Expression, Expression, Expression];
const byTopic: Record<string, Row> = {
  'The envelope': ['sideeye', 'sheepish', 'sheepish', 'pleading', 'pleading', 'sheepish'],
  'The recording': ['confused', 'sheepish', 'sheepish', 'sheepish', 'relieved', 'amused'],
  'The photograph': ['disbelief', 'smug', 'sheepish', 'deadpan', 'sheepish', 'pleading'],
  'The number': ['smug', 'sheepish', 'sheepish', 'deadpan', 'sheepish', 'pleading'],
  'The tabs': ['sideeye', 'deadpan', 'deadpan', 'sheepish', 'pleading', 'amused'],
  'The receipt': ['deadpan', 'pleading', 'deadpan', 'deadpan', 'sideeye', 'relieved'],
  'The passenger': ['confused', 'sheepish', 'alarmed', 'sheepish', 'pleading', 'amused'],
  'The cricket': ['confused', 'confused', 'sideeye', 'sideeye', 'pleading', 'relieved'],
  'The viewers': ['smug', 'sheepish', 'sheepish', 'amused', 'pleading', 'alarmed'],
  'The apology': ['sheepish', 'sheepish', 'amused', 'sheepish', 'sideeye', 'smug'],
  'The clock': ['alarmed', 'confused', 'sheepish', 'exhausted', 'pleading', 'amused'],
  'The missed call': ['alarmed', 'sideeye', 'exhausted', 'relieved', 'pleading', 'amused'],
  'The short version': ['smug', 'sheepish', 'amused', 'deadpan', 'sheepish', 'amused'],
  'The notes': ['smug', 'sheepish', 'sheepish', 'sheepish', 'pleading', 'relieved'],
  'The group chat': ['alarmed', 'sideeye', 'amused', 'deadpan', 'pleading', 'alarmed'],
  'The difference': ['sideeye', 'sheepish', 'sheepish', 'exhausted', 'relieved', 'relieved'],
  'The voice': ['sheepish', 'sheepish', 'amused', 'sheepish', 'pleading', 'amused'],
  'The light': ['smug', 'amused', 'amused', 'sheepish', 'confused', 'smug'],
  'The empty chair': ['sideeye', 'exhausted', 'exhausted', 'deadpan', 'pleading', 'relieved'],
  'The blue sedan': ['confused', 'amused', 'sheepish', 'sheepish', 'pleading', 'relieved'],
  'The painted sign': ['smug', 'deadpan', 'disgusted', 'deadpan', 'sideeye', 'sheepish'],
  'The coffee': ['sideeye', 'sideeye', 'exhausted', 'deadpan', 'pleading', 'relieved'],
  'Room two': ['exhausted', 'pleading', 'exhausted', 'sideeye', 'pleading', 'sideeye'],
  'The little ramp': ['smug', 'relieved', 'alarmed', 'deadpan', 'pleading', 'relieved'],
  'The faded bird': ['sideeye', 'relieved', 'relieved', 'sideeye', 'pleading', 'amused'],
  'The comment': ['alarmed', 'sheepish', 'sheepish', 'exhausted', 'relieved', 'sheepish'],
  'The empty booth': ['confused', 'exhausted', 'exhausted', 'sheepish', 'pleading', 'exhausted'],
  'The paper bag': ['deadpan', 'sheepish', 'amused', 'deadpan', 'pleading', 'exhausted'],
  'The birthday card': ['sheepish', 'sheepish', 'exhausted', 'sheepish', 'pleading', 'exhausted'],
  'The first receipt': ['smug', 'relieved', 'exhausted', 'deadpan', 'pleading', 'sideeye'],
  'The folder': ['sideeye', 'sideeye', 'exhausted', 'exhausted', 'deadpan', 'smug'],
  'The quiet minute': ['deadpan', 'amused', 'amused', 'deadpan', 'pleading', 'relieved'],
  'Nine holes': ['smug', 'amused', 'relieved', 'deadpan', 'sheepish', 'amused'],
  'Team sponsor': ['smug', 'deadpan', 'smug', 'deadpan', 'smug', 'relieved'],
  'On the record': ['sideeye', 'amused', 'sheepish', 'deadpan', 'pleading', 'sheepish'],
  'Tab four': ['smug', 'sheepish', 'sideeye', 'sideeye', 'pleading', 'exhausted'],
  'Wavy chips': ['amused', 'deadpan', 'relieved', 'smug', 'amused', 'relieved'],
  'The nap': ['confused', 'exhausted', 'exhausted', 'relieved', 'sheepish', 'exhausted'],
  'The comments': ['smug', 'amused', 'sheepish', 'sideeye', 'pleading', 'sheepish'],
  'The plug': ['amused', 'amused', 'sheepish', 'sheepish', 'amused', 'relieved'],
  'The meeting': ['alarmed', 'alarmed', 'sheepish', 'sheepish', 'pleading', 'exhausted'],
  'Your boss': ['exhausted', 'sheepish', 'amused', 'sheepish', 'pleading', 'exhausted'],
  'Eleven options': ['smug', 'deadpan', 'sheepish', 'deadpan', 'confused', 'amused'],
  'The coupon': ['sheepish', 'deadpan', 'amused', 'sheepish', 'sideeye', 'sheepish'],
  'The thing': ['deadpan', 'sheepish', 'exhausted', 'deadpan', 'pleading', 'exhausted'],
  'The phone': ['confused', 'sheepish', 'relieved', 'relieved', 'pleading', 'relieved'],
  'School play': ['smug', 'amused', 'sheepish', 'sheepish', 'pleading', 'relieved'],
  Casting: ['smug', 'amused', 'sheepish', 'deadpan', 'pleading', 'sheepish'],
};
const performances = new Map<string, Expression>(
  Object.entries<Expression>({
    'For a sandwich?! Are you serious?': 'disbelief',
    'Sorry, I talk too much.': 'sheepish',
    "Put it on the internet. I'm famous here.": 'smug',
    "Oh no. Oh no, there's more of you coming?": 'alarmed',
    "Other people's mail. And a chicken.": 'deadpan',
    'That is not funny. That was a little funny.': 'amused',
    'Mine. Basically mine. Obviously.': 'sideeye',
    'Please just tell me what to do.': 'pleading',
    'Yeah. Here. It smells of bait. Everything does.': 'disgusted',
    "Huh? Wha... what's going on?": 'confused',
    "I'm just tired, man.": 'exhausted',
    'Thank you. Thank you for coming.': 'relieved',
    'Over a late checkout?! Seriously?!': 'disbelief',
    'Excuse me?!': 'disbelief',
    'You calling me a liar? Huh?': 'disbelief',
    "Here. Sorry, it's sweaty. Singing is cardio.": 'sheepish',
    'I was showing it to him. A joke. A really dumb joke.': 'sheepish',
    'I was showing it to her. A joke. A really dumb joke.': 'sheepish',
    "I'm a very honest person, officer. Like, famously.": 'smug',
    "Enjoy yourself? Find anything? Didn't think so.": 'smug',
    'Say hi to my followers. All forty.': 'smug',
    "Hey! Hey, whoa! I'm just sitting here!": 'alarmed',
    'Oh no.': 'alarmed',
    "That's not a prop, is it? That's not a prop.": 'alarmed',
    'A baguette. From Tuesday.': 'deadpan',
    'Unbelievable.': 'deadpan',
    "I don't consent to the receipt being searched.": 'deadpan',
    'Not until you say please. In writing.': 'deadpan',
    "How many cops does it take? That's a joke. I forget the end.": 'amused',
    "That's not funny. I'm laughing because I'm late.": 'amused',
    "Good cop, bad cop. Which one's got the snacks?": 'amused',
    "I'm fine. Really.": 'sideeye',
    "I'm fine to drive. Really.": 'sideeye',
    'Nobody touches the aux cord. House rules.': 'sideeye',
    "You're not searching my flip-flops.": 'sideeye',
    'Give me a second. Please.': 'pleading',
    'Just leave me alone. Please.': 'pleading',
    "Don't film me. Please.": 'pleading',
    "Don't rush me, please.": 'pleading',
    "Nothing. Smell my breath. Actually, don't.": 'disgusted',
    "A couple beers. Smell my breath. Actually, don't.": 'disgusted',
    'Stay back! You smell like a land person!': 'disgusted',
    'Huh?': 'confused',
    "She's worried? ...She really said that?": 'confused',
    'This is a misunderstanding with my feet.': 'confused',
    "I'm so tired.": 'exhausted',
    "I'm not drunk. I'm just tired.": 'exhausted',
    "I'm not upset. I'm just tired.": 'exhausted',
    "Fine. I'm tired anyway.": 'exhausted',
    'Again? Okay. Same as last time. Whatever I said.': 'exhausted',
    "Alright. Thank you. It's been a long three days.": 'relieved',
    'Alright. Thank you. My mum said I had to bring it back.': 'relieved',
    'Fine. Thank you. Can you watch me cross? Just in case.': 'relieved',
    "Okay. Okay. Thank you. I'm going to cry a little, ignore it.": 'relieved',
  }),
);
for (const topic of [...Object.values(checkins).flat(), ...followups]) {
  const row = byTopic[topic.label];
  if (row) turns.forEach((turn, i) => performances.set(topic[turn], row[i]!));
}
// The short reply and its extended version carry the same performance.
for (const [label, lines] of Object.entries(compact)) {
  const row = byTopic[label];
  if (!row) continue;
  for (const field of ['open', 'detail', 'help', 'heard'] as const) {
    const text = lines[field];
    if (text) performances.set(text, row[turns.indexOf(field)]!);
  }
}
// Exact performances for existing recorded lines. These also apply to the compact script.
for (const [line, name] of Object.entries<Expression>({
  "Okay! Don't shoot! Don't shoot!": 'terrified',
  'Okay! Okay! My hands are up!': 'panicked',
  "I'm alright. Just a bit shaky.": 'trembling',
  "Alright, I ain't moving!": 'frozen',
  "I'm not playing!": 'furious',
  "I told you, I'm busy. I'm being angry.": 'irritated',
  'They let me go. Twelve years. Nobody even said thanks.': 'resentful',
  'He insulted my fantasy football team. Publicly.': 'offended',
  'I, uh... left it at home.': 'guilty',
  "It's mine. Basically mine.": 'evasive',
  'Nothing at all.': 'innocent',
  "I'm fine. I'm fine, officer.": 'forcedSmile',
  "Cute act. One barks, one begs. Paid Leave PD's finest.": 'sarcastic',
  "That's not funny. I'm laughing because I'm late.": 'laughing',
  "I'm live. All forty-one of my followers can see this.": 'goofy',
  'I said. I already said. Should I say it again?': 'eyeRoll',
  "Okay. Okay. Thank you. I'm going to cry a little, ignore it.": 'tearful',
  "Fine. it's my birthday. Nobody else remembered.": 'devastated',
  "I thought the lights meant I'd won the car.": 'disappointed',
  "We were just yelling. Loud. That's it. I'm not proud.": 'ashamed',
  'I forgot what we were... hi.': 'flirty',
  "Oh. She can hear it in her teeth? That's actually impressive.": 'impressed',
  'We use our indoor voices on the lawn too, dear.': 'judgmental',
  "It's a terrible photo. Don't judge me.": 'embarrassed',
  "My dog ate it. I know how that sounds. He's a big dog.": 'innocent',
  "It's in my other pants. These are my driving pants.": 'innocent',
  "Mine. I'm buying it. Spiritually. Obviously.": 'goofy',
  "It's mine. I'm buying it. Spiritually.": 'goofy',
  'Mine. Basically mine. Why?': 'evasive',
  'Did I say something wrong?': 'trembling',
  "Alright. It's borrowed. I'm giving it back.": 'evasive',
  // About what the officers did at an earlier call (heardOf.ts).
  "Okay. Okay. I'm gonna keep my hands right here.": 'dreading',
  'Huh. You looked taller in the video.': 'judgmental',
  'My cousin sent it to me. I watched it like nine times.': 'starstruck',
  'Huh. Looked like you.': 'suspicious',
  "There's a video, man.": 'deadpan',
  "Okay. That's what I'd say, too.": 'sideeye',
  "He didn't look fine.": 'skeptical',
  "Okay. I'm just asking.": 'innocent',
  'Is he? Okay. Good.': 'relieved',
  "I'm a very honest person, officer. Like, famously.": 'innocent',
  "My hands are sweating. That's not guilt. That's just me. I sweat at weddings.": 'embarrassed',
  "Don't yell at me, I didn't do nothing!": 'panicked',
  "Don't yell! You'll scare the dough!": 'offended',
  "Alright. I'll find my pants.": 'embarrassed',
  "I'm fine. I'm just... horizontal.": 'sarcastic',
  "Are we doing a staring thing? I'm great at this.": 'frozen',
}))
  performances.set(line, name);
export const expressionFor = (text: string) => performances.get(text);
