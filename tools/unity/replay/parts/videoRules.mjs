// The incident video on the C# rules and director (Replay/Player/VideoRules.cs): the call a recording is of, the plan the
// director makes, the paper's headline, the dirt on the lens, and what a camera can see of a suspect.
import { siteLevel } from '@ci/shared';
import { cameraSees, headlineFor, muckAt } from '@ci/sim';
import { buildAdaptivePlan } from '@ci/director';
import { CALLS, CATALOG, SEEDS, pinned, put, tape } from '../kit.mjs';
pinned(
  'sim/src/headline.ts',
  'sim/src/muck.ts',
  'sim/src/sight.ts',
  'director/src/adaptive.ts',
  'director/src/plan.ts',
  'client/src/video/fixedCams.ts',
);

/** `securityTag` in client/src/video/fixedCams.ts, which pulls three.js in when it is loaded whole. */
const tagOf = (site, levelId) => {
  const s = `${levelId} ${site?.id ?? ''} ${site?.address ?? ''}`.toLowerCase();
  if (s.includes('quik') || s.includes('gas-station')) return 'QUIK FUEL';
  if (s.includes('donut')) return 'PROBABLE CAUSE DONUTS';
  if (s.includes('alibi') || s.includes('motel')) return 'ALIBI INN OFFICE';
  return null;
};
/** In C# nothing and not there are the same. */
const full = (x) => JSON.parse(JSON.stringify(x, (_, v) => v ?? undefined));
const paper = (rv) => { const h = headlineFor(rv); return [h.paper, h.headline, h.sub]; }; // prettier-ignore

for (const id of CALLS)
  for (const seed of SEEDS) {
    const { rec, review } = tape(id, seed, { officers: seed === 7 ? 2 : 1 });
    const incident = CATALOG.incidents.find((x) => x.id === id);
    const base = CATALOG.levels[rec.levelId];
    const site = rec.site ?? base.sites?.find((s) => s.id === rec.siteId) ?? null;
    const level = siteLevel(base, site);

    // Without the level: the paper, for this call and as other endings would have it, and the lens with somebody's lunch on it.
    const reviews = [
      review,
      ...Array.from({ length: 30 }, (_, i) => ({ ...review, seed: i * 7919, score: (i * 37) % 101 })),
    ];
    const at = rec.events[Math.floor(rec.events.length / 2)].t;
    const events = [
      ...rec.events,
      { t: at, type: 'splat', oi: 0, what: 'sugar', for: 6 },
      { t: at + 3, type: 'wiped', oi: 1, who: 0 },
      { t: at + 4, type: 'splat', what: 'sugar', for: 2 },
    ].sort((a, b) => a.t - b.t);
    const times = Array.from({ length: 200 }, (_, i) => (i / 200) * rec.duration);
    put(
      `words ${id} ${seed}`,
      { do: 'words', reviews, events, times },
      { papers: reviews.map(paper), muck: times.map((t) => muckAt(events, 0, t) ?? null) },
    );

    // With it.
    const avoid = seed === 11 ? tape(id, seed).plan.voiceovers.map((v) => v.text) : [];
    const looks = [];
    const sees = [];
    for (let i = 0; i < rec.frames.length; i += 12) {
      const f = rec.frames[i];
      const bodies = [f.driver, ...(f.extras ?? [])];
      const o = f.officer.pos;
      for (const [si, body] of bodies.entries())
        for (const from of [
          { x: o.x, y: 1.35, z: o.z },
          { x: o.x + 6, y: 3.1, z: o.z - 4 },
        ])
          for (const part of ['hand', 'chest', 'head']) {
            looks.push([i, si, from, part]);
            sees.push(cameraSees(level, f, from, body, part));
          }
    }
    const spots = Array.from({ length: 200 }, (_, i) => [
      rec.frames[0].officer.pos.x + ((i * 37) % 80) - 40,
      rec.frames[0].officer.pos.z + ((i * 53) % 80) - 40,
    ]);
    const { surfaceAt } = await import('@ci/shared');
    put(`call ${id} ${seed}`, { do: 'call', rec, review, avoid, looks, spots }, {
      call: {
        title: incident.title, intro: incident.intro, caption: incident.briefing.caption, tag: tagOf(site, rec.levelId ?? ''), targets: incident.swarm?.targets ?? null,
        props: level.props.map((p) => [p.id ?? null, p.params?.model ?? null, p.pos.x, p.pos.y, p.pos.z, p.rotY ?? null]),
        doors: (level.doors ?? []).map((d) => [d.id, d.kind ?? null, d.hinge.x, d.hinge.y ?? 0, d.hinge.z]),
      },
      plan: full(buildAdaptivePlan(rec, review, incident.intro, { avoid, level })),
      sees, ground: spots.map(([x, z]) => surfaceAt(level, x, z)),
    }); // prettier-ignore
  }
