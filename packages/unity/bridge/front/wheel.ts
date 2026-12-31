import { availableOrders, commandEnabled, isAsk, lineLabel, lineSaid, lineText, radioFor, RESTRAIN, storyLines, talkFor, type LineId, type World } from '@ci/sim'; // prettier-ignore

/** What the order wheel can hold right now (Hud/Wheel.cs): every page of it, so that nothing has to be asked while it is open. */
export function wheelFacts(w: World) {
  const line = (id: LineId) => ({
    id,
    label: lineLabel(w, id),
    text: lineText(w, id),
    on: isAsk(id) || commandEnabled(w, id),
    said: lineSaid(w, id),
  });
  const radio = radioFor(w).map(line);
  // Between calls the radio is the whole wheel.
  if (w.opts.patrol) return { patrol: true, orders: [], story: [], talk: [], restrain: [], radio };
  return {
    patrol: false,
    orders: availableOrders(w).map(line),
    story: storyLines(w).map(line),
    talk: talkFor(w).map(line),
    restrain: RESTRAIN.map(line),
    radio,
  };
}
