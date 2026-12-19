import { backAnswers, conversationTurns, lineLabel, lineText, micLineEnabled, type World } from '@ci/sim';
import { normalize, type VoiceAction } from '../voiceCommands';

// Match only the words that make sense for this speaker at this point in the exchange.
// No raw microphone audio, network access, or model dependency.
const key = (s: string) =>
  normalize(s.replaceAll('’', "'"))
    .replace(/['-]/g, '')
    .replace(/^(hey |okay |ok |please )/, '')
    .replace(/ (buddy|please|sir|maam)$/, '');
const aliases: Record<string, string[]> = {
  worry: ['what worries you', 'what are you afraid of', 'whats bothering you', 'what are you scared of'],
  need: ['what do you need', 'what do you need from me', 'what would help'],
  truth: ['what are you leaving out', 'anything else', 'what else happened', 'anything youre not telling me'],
  reset: ['lets start over', 'can we try again', 'lets try again'],
  promise: ['ill hear you out', 'i promise ill listen', 'i wont interrupt'],
  resume: ['where were we', 'you were saying', 'please continue', 'finish what you were saying'],
  open: [
    'you okay',
    'are you okay',
    'you alright',
    'are you alright',
    'everything okay',
    'everything all right',
    'whats going on',
    'how are you doing',
    'is everything alright',
    'whats wrong',
  ],
  story: ['tell me the whole story', 'start from the beginning', 'give me the long version'],
  detail: [
    'what do you mean',
    'what do you mean by that',
    'what about that',
    'tell me about that',
    'can you explain that',
  ],
  listen: [
    'go ahead',
    'keep going',
    'go on',
    'tell me more',
    'im listening',
    'and then',
    'what happened next',
    'finish your thought',
  ],
  close: ['lets move on', 'move on', 'never mind', 'thats enough', 'okay then', 'back to it'],
  heard: ['i understand', 'i hear you', 'i get it', 'that makes sense', 'i see', 'fair enough'],
  help: [
    'need a hand',
    'do you need help',
    'anything i can do',
    'how can i help',
    'want some help',
    'can i help',
  ],
};
const fixed = new Map(
  Object.entries(aliases).flatMap(([turn, phrases]) => phrases.map((p) => [key(p), turn] as const)),
);
export function contextualAction(w: World, words: string): VoiceAction | null {
  const text = key(words);
  if (!text) return null;
  const valid = (id: `ask:${string}`) => (micLineEnabled(w, id) ? id : null);
  for (const [i, a] of backAnswers(w).entries()) {
    if (text === key(a.say) || text === key(a.label)) return valid(`ask:back:${i}`);
  }
  const allowed = conversationTurns(w);
  const alias = fixed.get(text);
  if (allowed.includes('resume') && (alias === 'listen' || alias === 'resume'))
    return valid('ask:check:resume');
  if (alias && allowed.some((t) => t === (alias === 'story' ? 'open' : alias)))
    return valid(`ask:check:${alias}`);
  for (const turn of allowed) {
    const action = `ask:check:${turn}` as const;
    const label = key(lineLabel(w, action));
    if (text === key(lineText(w, action)) || text === label) return valid(action);
    if (turn === 'detail') {
      const topic = label.replace(/^the /, '');
      const subject = text
        .replace(/^(what about |tell me about |what |which |whats with |whats |explain )/, '')
        .replace(/^the /, '');
      if (subject === topic) return valid(action);
    }
  }
  return null;
}
