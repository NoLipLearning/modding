import { getVolumes } from './sfx';

export type Voice = 'dispatch' | 'officer' | 'driver' | 'civilian' | 'narrator';
const VOICE: Record<Voice, { i: number; rate: number; pitch: number }> = {
  dispatch: { i: 0, rate: 1.12, pitch: 1.05 },
  officer: { i: 1, rate: 1.18, pitch: 0.85 },
  driver: { i: 2, rate: 1.08, pitch: 0.75 },
  civilian: { i: 4, rate: 1.14, pitch: 1.2 },
  narrator: { i: 3, rate: 0.98, pitch: 0.92 },
};

let voices: SpeechSynthesisVoice[] = [];
const synth: SpeechSynthesis | null = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
const loadVoices = () => {
  if (synth) voices = synth.getVoices().filter((v) => /^en/i.test(v.lang));
};
if (synth) {
  loadVoices();
  synth.addEventListener?.('voiceschanged', loadVoices);
}

/**
 * Fire-and-forget speech. Never awaited and never used for timing: some browsers (especially inside
 * embedded pages) never report that speech finished, which used to freeze the incident video.
 */
/** `volume` (0-1) scales with the voice setting, e.g. to quieten a driver who is far away. */
export function say(text: string, voice: Voice, interrupt = false, volume = 1): void {
  if (!synth) return;
  try {
    if (interrupt) synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = VOICE[voice];
    const pick = voices.length ? voices[v.i % voices.length] : undefined;
    if (pick) u.voice = pick;
    u.rate = v.rate;
    u.pitch = v.pitch;
    u.volume = Math.max(0, Math.min(1, volume * getVolumes().voice));
    synth.speak(u);
  } catch {
    /* speech unavailable: captions still show */
  }
}

export function stopSpeech(): void {
  try {
    synth?.cancel();
  } catch {
    /* ignore */
  }
}
