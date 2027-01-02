// Where crash reports and the videos of bug reports go (Sentry). The address is not in this repository, so a build has to be told: with
// SENTRY_DSN, or once and for all on each computer that builds, in the file `.paid-leave-sentry` in the home folder (only the address).
// Without either the game sends no video, which is easy to overlook: Eric's Mac build of Jan 2 was made that way.
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const file = join(homedir(), '.paid-leave-sentry');
const from = (process.env.SENTRY_DSN ?? (existsSync(file) ? readFileSync(file, 'utf8') : '')).trim();
if (from && !/^https?:\/\/\w+@[\w.:-]+\/\d+$/.test(from))
  throw new Error(
    `The address for bug videos does not look like https://key@host/number (SENTRY_DSN or ${file})`,
  );
/** '' when nobody said one. */
export const SENTRY = from;
if (!from)
  console.warn(
    `NO ADDRESS for bug videos and crashes: this build will not send any. Put it in ${file} or SENTRY_DSN.`,
  );
