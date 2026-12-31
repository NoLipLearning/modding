// From packages/shared/src/community.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CommunityCall
    {
        public string file;
        public bool ok;
        public IIncident incident;
        public string reason;
    }

    public sealed partial class Shape6
    {
        public string id;
        public string title;
        /// <summary>Order on the mission select (Mission 01, 02...).</summary>
        public double mission;
        /// <summary>The kind of place the call needs; any level site tagged with it can host the call.</summary>
        public IncidentSite site;
        /// <summary>The hand-built level the story mission plays in.</summary>
        public string level;
        /// <summary>The briefing card: call details rows, and the one-line caption on the incident video's title card.</summary>
        public IncidentBriefing briefing;
        public IncidentRoles roles;
        public IncidentRolesExtrasIntents intents;
        public IncidentAsHappened asHappened;
        public List<IncidentBeats> beats;
        public IncidentReachItem reachItem;
        public List<IncidentDispatch> dispatch;
        public string intro;
        /// <summary>Set by the call generator: the call this one was built from (see generator.ts).</summary>
        public string from;
        /// <summary>false keeps the shared walk-on bystanders off this call.</summary>
        public bool? walkOns;
        /// <summary>Scripted steps that teach the controls (the ride-along). Such a call is kept out of the call list and patrol shifts.</summary>
        public List<TutorialStep> tutorial;
        /// <summary>
        /// Named endings of an everyday call, found the same way as a case's: the first that fits. The
        /// review shows the one found and how many of them the player has found, so a call played again
        /// has something new to chase. Not inherited by calls built on this one.
        /// </summary>
        public List<Ending> endings;
        /// <summary>
        /// The shift times this call fits (its narration names a time, its lines say "tonight"). A patrol
        /// shift only sends it then; left out, any time.
        /// </summary>
        public List<string> when;
        /// <summary>
        /// Whether a long gun from the trunk fits this call (plan 08, step L6): `warranted` for a reported
        /// gun, shots fired or a barricade. On an `unwarranted` call, bringing one costs points and spooks people.
        /// </summary>
        public string longGun;
        /// <summary>
        /// Plan 13 step 7: armed suspects with guns fight from cover (see `driver/shootout.ts`). `later`: nobody
        /// starts it, but the first gun drawn or fired sets off everyone who came to fight.
        /// </summary>
        public object shootout;
        /// <summary>How the scene is dressed and what people are doing in it (see stage.ts). Not inherited by calls built on this one.</summary>
        public Stage stage;
        /// <summary>Jobs for a third and a fourth officer. Not inherited.</summary>
        public IncidentCrew crew;
        /// <summary>
        /// The stopped car can leave (see sim `stopCar.ts`): it and the patrol car behind it are real cars on
        /// this call. `routes`: the ways a scene can send it (`{ "drive": "name" }`), as points along the road
        /// from where it is parked, or `ahead`: straight on for that many metres at up to `top` m/s, wherever it
        /// was stopped (with `away` he is gone after 45 m, and so is the call). With only `ahead` routes the
        /// cars stay part of the scenery until it moves. `half`: half its width and length, if it isn't a sedan.
        /// </summary>
        public IncidentStopCar stopCar;
        /// <summary>
        /// Something that comes through once when a scene says so (`{ "pass": true }`): the rail truck. It goes
        /// in a straight line at `top` m/s and stops for anyone in its way. Flag `passed` after `clear` metres.
        /// </summary>
        public IncidentPassing passing;
        /// <summary>
        /// The officer's patrol car is a real car at the level's `patrolCar` point, standing at `yaw` with its
        /// lights on: somebody in cuffs can be put in the back of it (`{ "do": "load" }`).
        /// </summary>
        public IncidentUnitCar unitCar;
        /// <summary>
        /// Raccoons (see sim `critters.ts`): `count` in the whole call, `up` at most at once. They sit round the
        /// `spots` until the call raises the flag `flood` or one is hurt, then more run in at `from`. The flag
        /// `kibble` drops food by the main person; `goHome` sends them off for good. `raccoonsDone` is raised
        /// when the last one is dead. `big`: how many are old males with no tail. `carYaw`: how the patrol car
        /// stands at the level's `patrolCar` point.
        /// </summary>
        public IncidentCritters critters;
        /// <summary>
        /// Waves of drones after a building (see sim `swarm.ts`). `targets` are what they fly into, `from` where they
        /// come from, `waves` how many of each kind and how many are up at once. The camera flies in for `open` seconds,
        /// then the flag `arrived` goes up. The flag `ready` starts the next wave (it comes by itself after a while).
        /// Raised: `swarmOn` while a wave is up, `clear1`, `clear2`..., `swarmDone` after the last, `dataDown` when the
        /// building has had enough. Listened to: `giveRifle`, `giveShotgun`, `gens`, `townPower`, `deluge`, `unplug`.
        /// </summary>
        public IncidentSwarm swarm;
        /// <summary>
        /// The officer starts at his car and puts the drone goggles on (see sim `fpv.ts`; `open`: the words on the screen
        /// and what is said meanwhile): a set flight round two runners, then the
        /// player flies it (in co-op every officer has one, and it gets harder). The runners are the main suspect and the first extra, both on foot and unarmed.
        /// `tour`: lines at set seconds of the first flight. The rest are said when their moment comes, in any
        /// order. `loot`: what each has in the bag, a piece falls out at every close pass. Flags raised:
        /// `fpvFly` (your turn), `fpvDone` (goggles off), `droneLost`, `drones3`, `allDropped`, `bothNetted`, `batteryDead`.
        /// </summary>
        public IncidentFpv fpv;
        /// <summary>Where the call is, as the officer says it on the radio ("Route 9", "Alder Court 3B").</summary>
        public string place;
        /// <summary>Local time the call starts, "HH:MM:SS", for the camera clock and narration (default 02:14:07).</summary>
        public string clock;
        /// <summary>
        /// Sky, fog and light for the story mission when it isn't the level's own (a daytime call on a
        /// night map). Patrol Shift calls keep the shift's sky.
        /// </summary>
        public LevelEnv env;
        /// <summary>Ways the call can go sideways; up to `maxTwists` are rolled secretly at the start.</summary>
        public List<IncidentTwists> twists;
        public double? maxTwists;
        /// <summary>Doors (by id, building prefix not needed) that start locked while this call runs.</summary>
        public List<string> lockedDoors;
        /// <summary>Doors that swing shut again unless somebody holds them or puts a wedge under them.</summary>
        public List<string> stickyDoors;
        /// <summary>The doors he can run out of: he takes the one the officer he knows about is not at (`headedOff.ts`).</summary>
        public List<string> waysOut;
        /// <summary>Questions and radio calls offered on the wheel for this call (default: all).</summary>
        /// <summary>What the officer says for a wheel command on this call, by command id (others keep their usual words).</summary>
        public Table<string> commandText;
        /// <summary>What dispatch says back for a radio call, where this call has its own answer (plate, plateLie).</summary>
        public Table<string> radioText;
        /// <summary>The suspect's lines for this call, by moment (any left out use the traffic-stop lines on the traffic stop, plain ones elsewhere).</summary>
        public Table<List<string>> lines;
        /// <summary>
        /// What each person yells when force is used on them, by their id in the call ('driver', 'extra1' or a
        /// bystander's), or 'type:nervous' for a driver of that personality. Anyone or anything left out uses
        /// the shared yelps. Not inherited.
        /// </summary>
        public Table<Table<List<string>>> pain;
        public List<string> talk;
        public List<string> radio;
        /// <summary>Other people at the call.</summary>
        public List<CivilianDef> civilians;
        /// <summary>What the officer is asked to do; shown on the HUD and graded on the review.</summary>
        public List<Objective> objectives;
        /// <summary>Scripted reactions: when the condition first holds, run the actions once.</summary>
        public List<Trigger> triggers;
        /// <summary>How the review grades this call (default: the traffic-stop rubric).</summary>
        public Grading grading;
        /// <summary>The suspect's story and this call's own questions (see docs/dialogue.md).</summary>
        public StoryDef story;
        /// <summary>The driver gets a rolled personality (content/dialogue/personalities.json), a traffic stop for now.</summary>
        public bool? personalities;
        /// <summary>
        /// Conversations that play in order, with choices (see scene.ts and docs/scenes.md). Each plays once,
        /// one at a time, the first in the list whose moment has come. Not inherited by calls built on this one.
        /// </summary>
        public List<SceneScript> scenes;
        /// <summary>
        /// The suspect throws a fistful of powder in the officer's face and the rest of the call is a trip:
        /// warped colours, everyone with a big head (sim/src/trip.ts). He does it to an officer within `range`
        /// metres and in plain view for `after_s` seconds, saying one of `throw`; `after` is what gets said
        /// once it has landed, `at` seconds later. Not inherited by calls built on this one.
        /// </summary>
        public IncidentTrip trip;
        /// <summary>Real Calls only (content/real): the card on their own screen.</summary>
        public IncidentReal real;
        /// <summary>
        /// A call that is not a comedy: what the review, the video and the paper say in place of the stock
        /// jokes, by how the main suspect ended up (dead, hurt, in custody, or none of those).
        /// </summary>
        public IncidentSerious serious;
    }

    public sealed partial class CheckCallFilesFiles
    {
        public string file;
        public string text;
    }

    public static class SharedCommunity
    {
        /// <summary>Biggest call file read, and most files listed.</summary>
        public static readonly double CALL_FILE_MAX = 256 * 1024;

        public const double CALL_FILES_MAX = 50;

        /// <summary>Community calls are numbered from here, after every built-in mission.</summary>
        public const double COMMUNITY_MISSION_BASE = 9000;

        public const string COMMUNITY_PREFIX = "community:";

        public static bool IsCommunity(string id) => id.Starts(COMMUNITY_PREFIX);

        /// <summary>Checks one file's text against the catalog. `n` numbers it among the community calls.</summary>
        public static CommunityCall CheckCallFile(string file, string text, Catalog catalog, double n = 0)
        {
            CommunityCall Bad(string reason) => new CommunityCall { file = file, ok = false, reason = reason };
            if (text.Length > CALL_FILE_MAX) return Bad("The file is too big (over 256 KB).");
            object raw = null;
            try
            {
                raw = Json.Read(text);
            }
            catch (Exception e)
            {
                return Bad($"It is not valid JSON: {Js.Str(e.Message).Slice(0, 120)}");
            }
            var parsed = Schemas.SafeParse<IIncident>(Schemas.IncidentSchema, raw);
            if (!parsed.success)
            {
                var i = ((Unfit)parsed.error).issues[0];
                return Bad($"\"{(Js.Truthy(i.path) ? i.path : "the file")}\": {i.message}");
            }
            var inc = parsed.data;
            if (inc.tutorial != null) return Bad("Community calls cannot be tutorials.");
            var level = catalog.levels[inc.level];
            if (level == null) return Bad($"It needs the place \"{inc.level}\", which the game doesn't have.");
            if (Js.Truthy(level.sites?.Count) && !level.sites.Exists(s => s.kinds.Contains(inc.site.kind)))
                return Bad($"The place \"{inc.level}\" has no site of kind \"{inc.site.kind}\".");
            var missing = SharedCatalog.MissingPoints(level, inc);
            if (missing.Count != 0) return Bad($"It uses points the place doesn't have: {missing.Join(", ")}.");
            var rest = new Shape6(inc);
            return new CommunityCall {
                file = file,
                ok = true,
                incident = new Incident(rest) {
                    id = $"{COMMUNITY_PREFIX}{inc.id}",
                    mission = COMMUNITY_MISSION_BASE + n,
                    title = inc.title.Slice(0, 80),
                },
            };
        }

        /// <summary>Every file in the folder, checked; ids made unique; at most CALL_FILES_MAX.</summary>
        public static List<CommunityCall> CheckCallFiles(List<CheckCallFilesFiles> files, Catalog catalog)
        {
            var @out = new List<CommunityCall>();
            var ids = new JsSet<string>();
            foreach (var f in files.Slice(0, CALL_FILES_MAX))
            {
                var c = CheckCallFile(f.file, f.text, catalog, @out.Count + 1);
                if (c.ok && ids.Has(c.incident.id))
                {
                    @out.Add(
                        new CommunityCall {
                            file = f.file,
                            ok = false,
                            reason = $"Another file already has the id \"{c.incident.id.Slice(COMMUNITY_PREFIX.Length)}\".",
                        }
                    );
                    continue;
                }
                if (c.ok) ids.Add(c.incident.id);
                @out.Add(c);
            }
            return @out;
        }
    }
}
