// PREVIEW ONLY: Eric's picks for the town: the unplaced objects, and new insides.
import { NEW, look, openSet, q, run, tag } from './kit';
import { PLACED } from './townProps';
import { rooms } from './rooms';

export const town = {
  ...rooms,
  /** Any corner of town, as it is or with the unplaced objects standing there. */
  view() {
    const s = openSet('drunk-disorderly', q.get('time') ?? 'day', (l) => {
      if (NEW)
        for (const [model, x, z, rotY, y] of PLACED)
          l.props.push({
            kind: 'prop',
            pos: { x, y: y ?? 0, z },
            rotY,
            params: { model },
          } as (typeof l.props)[number]);
      return l;
    });
    const c = JSON.parse(q.get('cam') ?? '[0,8,20,0,0,0]') as number[];
    if (!q.has('bare')) tag(() => ({ left: NEW ? 'NEW' : 'NOW' }));
    run(s, [], (_t, cam) => look(cam, [c[0]!, c[1]!, c[2]!], [c[3]!, c[4]!, c[5]!], c[6] ?? 50));
  },
};
