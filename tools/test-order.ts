import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * Longest test files first, and an even split when the tests run in parts (`--shard=1/8`).
 * A machine runs four files at once, so one long file left for last used to keep three cores idle.
 * The seconds come from tools/test-times.json (`npm run test:times` writes it again). They only
 * decide the order and the split: a file that is not in the list still runs.
 */
const TIMES = JSON.parse(readFileSync(new URL('./test-times.json', import.meta.url), 'utf8')) as Record<
  string,
  number
>;
const CORES = 4;
const GUESS = 8;

export default class LongestFirst extends BaseSequencer {
  private seconds(f: TestSpecification): number {
    // One more second for loading the file.
    return 1 + (TIMES[this.name(f)] ?? GUESS);
  }

  private name(f: TestSpecification): string {
    return relative(this.ctx.config.root, f.moduleId).replaceAll('\\', '/');
  }

  /** The same order on every machine, or two parts could both skip a file. */
  private ordered(files: TestSpecification[]): TestSpecification[] {
    return [...files].sort(
      (a, b) => this.seconds(b) - this.seconds(a) || (this.name(a) < this.name(b) ? -1 : 1),
    );
  }

  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return this.ordered(files);
  }

  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!;
    // Each core of each machine takes the next longest file when it has the least to do.
    const cores = Array.from({ length: count * CORES }, (_, i) => ({ part: (i % count) + 1, busy: 0 }));
    return this.ordered(files).filter((f) => {
      const next = cores.reduce((a, b) => (b.busy < a.busy ? b : a));
      next.busy += this.seconds(f);
      return next.part === index;
    });
  }
}
