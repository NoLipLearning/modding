// Stands in for the game's audio/clips.ts in old.ts: writes down which lines are asked for instead of reading them in.
export const asked: string[] = [];
export function clipSoon(text: string, voice: string, slot?: string, how?: { take?: number }): null {
  if (text) asked.push(`${text}|${voice}|${slot ?? ''}|${how?.take ?? 1}`);
  return null;
}
