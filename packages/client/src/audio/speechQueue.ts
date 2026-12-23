import { estimateCaptionSeconds, speechSafetyCap } from './captionTime';

/**
 * Pure scheduling for spoken lines (no audio here, so it can be tested). Each lane plays one line
 * at a time. "radio" lines wait their turn. "voice" lines (people at the scene) keep a short gap
 * between speakers, a speaker's newer line replaces their own queued one, and lines that waited
 * too long are dropped. Only an urgent line may cut in on the line that is playing.
 */
export type Channel = 'radio' | 'voice';

/** What the player reports at the moment a line starts (same shape `say` hands to captions). */
export type Spoken = { seconds: number | null; ended: Promise<void> | null };

export type Job = {
  channel: Channel;
  /** Own lane when the audio can't overlap anyway (the browser voice has one global queue). */
  lane?: string;
  who: string;
  text: string;
  urgent: boolean;
  /** Starts the sound. */
  play: () => Spoken;
  /** Cuts the sound short (only called while it plays). */
  stop?: () => void;
  /** Called once when the line has finished, was cut off or was dropped after starting. */
  done?: () => void;
  /** How long the scene has to have been quiet before this line starts (seconds); longer each time it is said again. */
  quiet?: number;
  /**
   * Given for a line worth hearing whole (dispatch): if people at the scene start talking before most of it
   * was heard, it waits for the next quiet moment and is said again from the top. Called at each new start.
   */
  again?: (s: Spoken) => void;
};

/** A line cut off with less than this share of it heard is said again. */
export const HEARD_ENOUGH = 0.6;
/** Old news stays cut off: a line is not started again this long after it was first due (seconds). */
export const AGAIN_WITHIN = 30;
/** How many times one line may be started over. */
export const AGAIN_MAX = 2;

export const VOICE_GAP = 0.25;
export const STALE_AFTER = 6;

export type Clock = { now: () => number; after: (seconds: number, fn: () => void) => void };

type Item = { job: Job; at: number; resolve: (s: Spoken | null) => void; tries: number };
type Lane = {
  reservedUntil: number;
  queue: Item[];
  cur: { item: Item; gen: number; from: number; len: number } | null;
  freeAt: number;
  wake: number;
};

export class SpeechQueue {
  private lanes = new Map<string, Lane>();
  private gen = 0;
  constructor(
    private clock: Clock,
    private serial = false,
  ) {}

  /** A timed exchange supersedes a queued announcement. Keep waiting jobs behind it. */
  reserve(seconds: number): void {
    const lane = this.lane({ channel: 'voice' });
    lane.reservedUntil = this.clock.now() + seconds;
    if (lane.cur) this.finish(lane, lane.cur.gen, true, true);
    else this.pump(lane);
  }

  /** Cuts off the line playing on a channel for good; what waits behind it stays. */
  cut(channel: Channel): void {
    for (const lane of this.lanes.values())
      if (lane.cur?.item.job.channel === channel) this.finish(lane, lane.cur.gen, true);
  }

  /** Resolves with what started playing, or null when the line was replaced, stale or cleared. */
  enqueue(job: Job): Promise<Spoken | null> {
    return new Promise((resolve) => {
      const lane = this.lane(job);
      const item: Item = { job, at: this.clock.now(), resolve, tries: 0 };
      if (job.channel === 'voice') {
        lane.queue = lane.queue.filter((q) => {
          if (q.job.who !== job.who || q.job.channel !== 'voice') return true;
          q.resolve(null);
          return false;
        });
      }
      if (job.urgent) {
        lane.queue.unshift(item);
        if (lane.cur) this.finish(lane, lane.cur.gen, true);
      } else lane.queue.push(item);
      this.pump(lane);
    });
  }

  /** Drops everything queued and cuts off whatever is playing (only the given channel's lines when one is named). */
  clear(channel?: Channel): void {
    const mine = (job: Job) => !channel || job.channel === channel;
    for (const lane of this.lanes.values()) {
      for (const q of lane.queue) if (mine(q.job)) q.resolve(null);
      lane.queue = lane.queue.filter((q) => !mine(q.job));
      if (lane.cur && mine(lane.cur.item.job)) this.finish(lane, lane.cur.gen, true);
      if (!channel) {
        lane.freeAt = 0;
        lane.reservedUntil = 0;
      }
    }
  }

  /**
   * Keeps a channel's waiting lines back for `seconds`: something outside the queue (a line the
   * game itself timed) is speaking there.
   */
  hold(channel: Channel, seconds: number): void {
    const lane = this.lane({ channel });
    lane.freeAt = Math.max(lane.freeAt, this.clock.now() + seconds);
  }

  /** True while a line on this channel is playing in any lane. */
  busy(channel?: Channel): boolean {
    if (!channel) {
      for (const lane of this.lanes.values())
        if (lane.cur || lane.reservedUntil > this.clock.now()) return true;
      return false;
    }
    for (const lane of this.lanes.values())
      if (lane.cur && lane.cur.item.job.channel === channel) return true;
    return false;
  }

  private lane(job: Pick<Job, 'channel' | 'lane'>): Lane {
    const key = this.serial ? 'foreground' : (job.lane ?? job.channel);
    let l = this.lanes.get(key);
    if (!l) this.lanes.set(key, (l = { reservedUntil: 0, queue: [], cur: null, freeAt: 0, wake: 0 }));
    return l;
  }

  private pump(lane: Lane): void {
    if (lane.cur) return;
    const t = this.clock.now();
    lane.queue = lane.queue.filter((q) => {
      if (q.tries) return t - q.at <= AGAIN_WITHIN;
      if (q.job.channel !== 'voice' || q.job.urgent || t - q.at <= STALE_AFTER) return true;
      q.resolve(null);
      return false;
    });
    const next = lane.queue[0];
    if (!next) return;
    const quiet = lane.reservedUntil > 0 && !next.job.urgent ? (next.job.quiet ?? 0) * (1 + next.tries) : 0;
    const ready = Math.max(lane.reservedUntil + quiet, next.job.urgent ? 0 : lane.freeAt);
    if (t < ready) {
      if (!lane.wake || lane.wake > ready) {
        lane.wake = ready;
        this.clock.after(ready - t, () => {
          if (lane.wake !== ready) return;
          lane.wake = 0;
          this.pump(lane);
        });
      }
      return;
    }
    lane.queue.shift();
    const gen = ++this.gen;
    const cur = { item: next, gen, from: t, len: 0 };
    lane.cur = cur;
    const spoken = next.job.play();
    if (next.tries) next.job.again?.(spoken);
    else next.resolve(spoken);
    const text = next.job.text;
    let len = estimateCaptionSeconds(text);
    if (spoken.seconds !== null) len = spoken.seconds;
    else if (spoken.ended) {
      len = speechSafetyCap(text) + 1;
      void spoken.ended.then(() => this.finish(lane, gen, false));
    }
    cur.len = len;
    this.clock.after(len, () => this.finish(lane, gen, !!spoken.ended));
  }

  /** `talk`: people at the scene started talking, so a line that is worth it is said again later. */
  private finish(lane: Lane, gen: number, cut: boolean, talk = false): void {
    const c = lane.cur;
    if (!c || c.gen !== gen) return;
    lane.cur = null;
    if (cut) c.item.job.stop?.();
    c.item.job.done?.();
    const now = this.clock.now();
    if (
      talk &&
      c.item.job.again &&
      c.item.tries < AGAIN_MAX &&
      now - c.from < c.len * HEARD_ENOUGH &&
      now - c.item.at < AGAIN_WITHIN
    ) {
      c.item.tries++;
      lane.queue.unshift(c.item);
    }
    lane.freeAt = now + (c.item.job.channel === 'voice' ? VOICE_GAP : 0.1);
    this.pump(lane);
  }
}
