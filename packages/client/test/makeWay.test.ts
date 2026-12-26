import { expect, test } from 'vitest';
import { makeWay } from '../src/ui/makeWay';

test('the host starts the next call: nothing of the last one stays over it', () => {
  // Closing a video, or the shift's best moments, puts the report back on the screen.
  const on = { video: true, report: false, card: true };
  makeWay({
    watching: on.video,
    exitVideo: () => Object.assign(on, { video: false, report: true }),
    hideReview: () => (on.report = false),
    hideCard: () => (on.card = false),
  });
  expect(on).toEqual({ video: false, report: false, card: false });
});
