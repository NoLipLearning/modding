// Separate limits keep optional actor packs from evicting every standard voice.
export class VoiceCache<T extends { length: number; numberOfChannels: number }> {
  private entries = new Map<string, T>();
  private bytes = [0, 0];
  constructor(private limits = [48 * 1024 * 1024, 24 * 1024 * 1024]) {}
  get size() {
    return this.entries.size;
  }
  get used() {
    return this.bytes[0]! + this.bytes[1]!;
  }
  has(id: string) {
    return this.entries.has(id);
  }
  get(id: string) {
    const t = this.entries.get(id);
    if (t) {
      this.entries.delete(id);
      this.entries.set(id, t);
    }
    return t;
  }
  set(id: string, value: T) {
    const group = Number(id.startsWith('cast/'));
    const size = (b: T) => b.length * b.numberOfChannels * 4;
    const old = this.entries.get(id);
    if (old) {
      this.bytes[group]! -= size(old);
      this.entries.delete(id);
    }
    if (size(value) > this.limits[group]!) return;
    this.bytes[group]! += size(value);
    for (const [k, v] of this.entries) {
      if (this.bytes[group]! <= this.limits[group]!) break;
      if (Number(k.startsWith('cast/')) === group) {
        this.entries.delete(k);
        this.bytes[group]! -= size(v);
      }
    }
    this.entries.set(id, value);
  }
}
export function startupIds(index: Record<string, string>, limit = 24) {
  const ids: string[] = [];
  for (const id in index) {
    if (ids.length >= limit) break;
    if (Object.hasOwn(index, id)) ids.push(id);
  }
  return ids;
}
