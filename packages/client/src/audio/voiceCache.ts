/** Decoded PCM only. A playing Web Audio source holds its own buffer until it ends. */
export class VoiceCache {
  private items = new Map<string, AudioBuffer>();
  bytes = 0;
  constructor(readonly limit = 48 * 1024 * 1024) {}
  get size() {
    return this.items.size;
  }
  has(id: string) {
    return this.items.has(id);
  }
  get(id: string) {
    const b = this.items.get(id);
    if (b) {
      this.items.delete(id);
      this.items.set(id, b);
    }
    return b;
  }
  private drop(id: string) {
    const b = this.items.get(id);
    if (b) {
      this.bytes -= b.length * b.numberOfChannels * 4;
      this.items.delete(id);
    }
  }
  set(id: string, b: AudioBuffer) {
    const bytes = b.length * b.numberOfChannels * 4;
    if (bytes > this.limit) return;
    this.drop(id);
    while (this.bytes + bytes > this.limit && this.items.size) this.drop(this.items.keys().next().value!);
    this.items.set(id, b);
    this.bytes += bytes;
  }
}
export function voiceKey(index: Record<string, string> | null, base: string, actor?: string) {
  const k = 'cast/' + actor + '/' + base;
  return actor && index?.[k] ? k : base;
}
export function warmList(keys: string[]) {
  return keys.filter((k) => !k.startsWith('cast/')).slice(0, 12);
}
