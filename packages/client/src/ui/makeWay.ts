/** A co-op call starts under whatever is still on this player's screen: a video, a report, a card. */
export function makeWay(d: {
  watching: boolean;
  exitVideo(): void;
  hideReview(): void;
  hideCard(): void;
}): void {
  // The video first: closing it puts the report back.
  if (d.watching) d.exitVideo();
  d.hideReview();
  d.hideCard();
}
