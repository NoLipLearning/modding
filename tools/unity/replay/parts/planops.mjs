// The edits: thousands of them on every level of the game, by dice, also with picks that are no longer there.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { URL } from 'node:url';
import { FURNITURE_KINDS, loadLevel, saveLevel } from '@ci/shared';
import * as ops from '../../../../packages/client/src/editor/ops.ts';
import { pinned, put } from '../kit.mjs';
pinned('client/src/editor/ops.ts');

const EDITS = 2000;
const sha = (s) => createHash('sha256').update(s).digest('hex');
const flat = (p) => p && { x: p.x, z: p.z };
let n = 0;
for (const file of readdirSync(new URL('../../../../content/levels/', import.meta.url)).sort()) {
  let seed = 77 + n++;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), (seed >>> 5) / 2 ** 27);
  const int = (k) => Math.floor(rnd() * k);
  const of = (l) => l[int(l.length)];
  const level = loadLevel(
    JSON.parse(readFileSync(new URL('../../../../content/levels/' + file, import.meta.url), 'utf8')),
  );
  const s = ops.editState(level);
  const [todo, out] = [[], []];
  let pick = null;
  const lists = () => ({
    furniture: s.level.interior?.furniture,
    prop: s.level.props,
    wall: s.level.interior?.walls,
    place: s.level.place,
  });
  /** Somewhere on the map, mostly right by something. */
  const spot = () => {
    const b = s.level.bounds;
    const near = rnd() < 0.85 && of([
      ...ops.allPoints(s.level).slice(0, 40).map((p) => p.at), ...(s.level.place ?? []).map((p) => p.at),
      ...Array.from({ length: 30 }, () => of(s.level.props)?.pos), ...Array.from({ length: 30 }, () => of(s.level.interior?.furniture ?? [])?.pos),
      ...Array.from({ length: 30 }, () => of(s.level.interior?.walls ?? [])?.from),
    ].filter(Boolean)); // prettier-ignore
    if (near)
      return [near.x + (rnd() < 0.4 ? 0 : (rnd() - 0.5) * 2), near.z + (rnd() < 0.4 ? 0 : (rnd() - 0.5) * 2)];
    return [b.minX + rnd() * (b.maxX - b.minX), b.minZ + rnd() * (b.maxZ - b.minZ)];
  };
  const step = () => rnd() < 0.1 ? 0 : rnd() < 0.8 ? Math.round((rnd() - 0.5) * 60) * 0.1 : (rnd() - 0.5) * 9; // prettier-ignore
  for (let i = 0; i < EDITS; i++) {
    // What to do, with everything that goes into it; then done here, and by the C#.
    const dice = rnd();
    let t;
    if (dice < 0.4) t = ['pick', ...spot(), of([0.5, 0.2 + 10 / (2 + rnd() * 40)])];
    else if (dice < 0.62) t = ['move', step(), step()];
    else if (dice < 0.72) t = ['rotate'];
    else if (dice < 0.77) t = ['remove'];
    else if (dice < 0.8) t = ['furniture', of(FURNITURE_KINDS), ...spot()];
    else if (dice < 0.82) t = ['wall', ...spot()];
    else if (dice < 0.85) t = ['block', ...spot()];
    else if (dice < 0.95) t = ['undo'];
    else if (dice < 0.98) t = ['take', of(['furniture', 'prop', 'wall', 'place']), int(20)];
    else
      t = ['takePoint', of(['playerStart', 'nowhere']), of([undefined, 'no-site', s.level.sites?.[0]?.id])];
    todo.push(t);
    let said;
    try {
      if (t[0] === 'pick') pick = ops.pickAt(s.level, t[1], t[2], t[3]);
      else if (t[0] === 'take') pick = { t: t[1], i: t[2] };
      else if (t[0] === 'takePoint') pick = { t: 'point', name: t[1], ...(t[2] ? { site: t[2] } : {}) };
      else if (t[0] === 'undo') said = ops.undo(s);
      else if (t[0] === 'furniture') pick = ops.addFurniture(s, t[1], { x: t[2], z: t[3] });
      else if (t[0] === 'wall') pick = ops.addWall(s, { x: t[1], z: t[2] });
      else if (t[0] === 'block') pick = ops.addBlock(s, { x: t[1], z: t[2] });
      else if (pick && t[0] === 'move') ops.movePick(s, pick, t[1], t[2]);
      else if (pick && t[0] === 'rotate') ops.rotatePick(s, pick);
      else if (pick && t[0] === 'remove') said = ops.removePick(s, pick);
    } catch {
      said = 'broke';
    }
    out.push({
      ...(said === undefined ? {} : { said }), pick, undo: s.undo.length, size: Object.values(lists()).map((l) => l?.length ?? -1),
      ...(pick ? { label: ops.pickLabel(s.level, pick), at: flat(ops.pickPos(s.level, pick)), it: sha(JSON.stringify((lists()[pick.t] ?? [])[pick.i] ?? null)) } : {}),
      ...(i % 40 === 39 ? { all: sha(JSON.stringify(s.level)) } : {}),
    }); // prettier-ignore
  }
  const end = sha(saveLevel(s.level));
  let undos = 0;
  while (ops.undo(s)) undos++;
  put(file, { file, todo }, { out, end, undos, first: sha(JSON.stringify(s.level)) });
  const kinds = {};
  for (const o of out)
    for (const k of [o.pick?.t ?? 'none', ...(o.said === 'broke' ? ['broke'] : [])])
      kinds[k] = (kinds[k] ?? 0) + 1;
  console.log(`${file}: ${EDITS} edits, picks ${JSON.stringify(kinds)}`);
}
