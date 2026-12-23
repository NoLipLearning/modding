# Beat sheet template

Copy this file to `docs/beats/<call-id>.md`, fill it in from the public video you picked,
then run `npm run beats -- docs/beats/<call-id>.md`. It prints what is missing or wrong and
what it filled in for you. When it says the draft is valid, run it again with `--write` and
it saves `content/incidents/<call-id>.json`, which the game picks up on its own.

Keep it anonymous: change every name, the agency, the town and the street. Keep the
situation and the order things happened in. Never copy lines word for word.

Everything after `>` below is an explanation; delete those lines in your copy.

---

# Armed man at the gas station

> The title on the mission menu.

id: gas-station-armed

> Lower case with dashes. Also the file name.
> mission: 3
> Its number on the menu.
> kind: gasStation
> Which kind of map site it needs: roadside, domestic, store, gasStation, bar, alley, park.
> level: neighborhood
> The map it plays on as a story mission.
> clock: 23:52:40
> suspect: Suspect
> What captions and the review call him.
> suspect start: suspectStart
> on foot: yes
> on sight: yes
> yes: nothing happens until he first sees you.
> flees to: backYard
> escape radio: "Unit 12, copy, suspect ran out behind the station. Units are checking the lot."
> weapon: gun
> What he reaches for when he means to fight: gun or knife.
> odds: fight 35, comply 40, flee 25
> How often each way the call can go, in percent.
> as happened: fight
> Which way it went in the real video.
> twists: fakeSurrender 30 fight; stall 25 all
> Optional surprises: name, percent, and which ways of the call they fit.
> caption: An armed man inside the station, the clerk still behind the counter.
> intro: "Paid Leave Police Department. Critical incident briefing. ..."
> The narration that opens the incident video.

## Briefing

- Time: 23:52 · Night shift
- Location: Quik Fuel on Alder St
- Caller: Clerk reports a man showing a handgun at the counter
- Units: You, Unit 12. Backup is six minutes out.

## Timeline

> One row per moment. who is: dispatch, radio (dispatch later in the call), reach (he goes
> for his weapon around then), suspect <moment> (a line he says; moments: agit, reach, stall,
> refuse, yelled, gunOut, calmOk, calmMeh, explainOk, explainNo, recording), or anything else
> (kept as a note for the hand-made parts).

| t    | who          | what                                                                                |
| ---- | ------------ | ----------------------------------------------------------------------------------- |
| 0:01 | dispatch     | "Unit 12, armed subject at the Quik Fuel on Alder. Clerk says he showed a handgun." |
| 0:09 | suspect agit | "Back up! I'm not doing this!"                                                      |
| 0:14 | reach        | goes for his waistband                                                              |
| 0:20 | clerk        | ducks behind the counter                                                            |
| 1:30 | radio        | "Unit 14 is two minutes out."                                                       |

## People

> Bystanders: id | name | start point | exit point | odds of each behavior | what they did.
> Behaviors: calm, freeze, panic, film, argue, flee.

- clerk | Clerk | clerkStart | storeExit | calm 40 freeze 40 panic 20 | freeze

## Objectives

> One per line, each starting with a keyword: contact, custody, search, home,
> victim <person id>, clear <rooms>.

- contact: Make contact with the suspect
- victim clerk: Get the clerk out of the store
- custody: Take the suspect into custody
- search: Pat him down for weapons
- home: Go home safe

## Grading

> Optional. Leave it out and the call is graded like a traffic stop. One line per setting:
> skip: items that don't apply, so they are neither rewarded nor penalised (explain, weapons, search).
> endings: what counts as a good resolution for the no-force bonus (cuffed, aided, ems, talked).
> wording: replace a review line (explained, notExplained, weapons, searched, notSearched, resolved).
> bonus / penalty: event, optional field=value, the review line, points. Add "absent" to count it when the event never happened.

- skip: search
- endings: cuffed, aided
- wording: explained = Explained why you were there
- bonus: cmd id=ems | Called E.M.S. | 4
