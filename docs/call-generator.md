# The call generator: new calls from parts

A new kind of call doesn't need a whole 600-line incident file. It can **build on an existing call**
and give only what's different: its premise. The base call brings the working parts (the place and its
points, how the suspect moves, the beats and the objectives' checks); the new file brings the story
(title, dispatch, briefing, the suspect's lines and story, who else is there and what they say).

Files live in `content/incidents/` next to ordinary calls. A file with a `"base"` is a built call:

```json
{
  "id": "drunk-disorderly",
  "base": "bar-fight",
  "mission": 11,
  "title": "Drunk and disorderly, The Anchor",
  "roles": { "driver": { "label": "The Regular", "brawlWith": null, "temper": "drunk" } },
  "civilians": {
    "otherMan": { "name": "Groom", "say": ["He married me to a woman I met eleven minutes ago."] }
  },
  "objectives": { "ems": null }
}
```

How the new file is laid over its base (`packages/shared/src/generator.ts`):

- Objects merge key by key: `roles.driver.label` changes only the label.
- `null` removes a key: `"brawlWith": null` makes the bar call a call with no fight.
- Arrays are replaced whole (dispatch, twists, briefing rows). So are `story`, `lines`, `commandText`
  and `radioText` (a premise's words never mix with the base call's), and any `odds`, `intents` or
  `look` (odds must add up to 1 on their own).
- `civilians`, `objectives` and `triggers` can be given as `{ "id": change }`: a partial object is
  merged into the one with that id, `null` removes it, and a new id adds one.
- A built call can build on another built call (the case files 07 to 10 build on the new calls).
- `"case": { ... }` makes it a story case on the case board, exactly as in an ordinary case file.

The catalog checks every call when the game loads: the base exists, the result is a valid call, and
every point it names (where people start, run to and leave by) exists at every place it can run.

## Walk-ons

`content/incidents/walk-ons.json` lists bystanders who can turn up on **any** call (a delivery
driver, a true crime podcaster, a council candidate...). Each has a small `chance` per run, decided
by the seed (so co-op players see the same one). They come in where the call's first regular
bystander leaves. Calls with nobody else there (a traffic stop) and the tutorial get none; a call can
opt out with `"walkOns": false`.

## Adding a call, step by step

1. Pick the base call whose place and shape fit (a suspect plus one bystander at a store: the gas
   station; a man locked in a house: the barricade; a talk-down in the park: the person in crisis).
2. Copy one of the built calls (for example `pump-dispute.json`) and change the id, mission number
   and premise. Give the suspect at least three lines for every mood (`agit`, `refuse`, ...).
3. Add a headline pair for it in `packages/sim/src/headline.ts` (`CALL_POOLS`) if you like.
4. Run `npm test` and `npm run chaos -- --only <id> --runs 20`.
