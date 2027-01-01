// From packages/sim/src/shiftSnapshot.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// A JSON-safe copy of a whole Patrol Shift, for a player joining a co-op shift under way or one
    /// who has drifted: the patrol world, the call on scene (if any) and the shift's own state. Earlier
    /// calls keep their grades but not their recordings (too big to send; their videos stay with the
    /// players who were there).
    /// </summary>
    public sealed partial class ShiftSnapshot
    {
        public double version;
        public string levelId;
        public List<string> incidentIds;
        public double rng;
        public string state;
        public Snapshot patrol;
        public Snapshot call;
    }

    public sealed partial class Shape18
    {
        /// <summary>1, 2, 3… in the order dispatch offered them.</summary>
        public double n;
        public string incidentId;
        public string siteId;
        /// <summary>An on-view stop's scene, made where the car pulled over (the map doesn't list it).</summary>
        public Site site;
        /// <summary>"Domestic disturbance" (the incident title without its story place).</summary>
        public string kind;
        /// <summary>The K9 turned up on this one (he comes to one call a shift at most).</summary>
        public bool? k9;
        /// <summary>An officer radioed for him on this one (once a shift, whatever dispatch said).</summary>
        public bool? k9Asked;
        /// <summary>"Alder Court" (from the site id).</summary>
        public string place;
        /// <summary>Where dispatch sends you: the site's street address or landmark (else its place name).</summary>
        public string address;
        /// <summary>Dispatch has repeated an unanswered offer once.</summary>
        public bool? repeated;
        public double seed;
        /// <summary>Story vars pinned for this call (an on-view stop is for speeding).</summary>
        public Table<string> storyVars;
        public string state;
        public double offeredAt;
        public double? acceptedAt;
        /// <summary>En-route updates dispatch has passed on during the drive.</summary>
        public double? updates;
        public ShiftCallExchange exchange;
        /// <summary>The call's details, for dispatch to give on the drive (then `briefed`: the scene skips them).</summary>
        public string brief;
        public bool? briefed;
        public double? startedAt;
        public double? endedAt;
        /// <summary>When everyone was first (or last told they were) far from the open call, and whether dispatch has said so.</summary>
        public double? awaySince;
        public bool? awayTold;
        /// <summary>Where to go: the site's start point.</summary>
        public Vec3 at;
        /// <summary>The shift's big one, its finale (see shiftShape.ts).</summary>
        public bool? big;
        /// <summary>Fog of Paperwork: what dispatch said, when it was not quite the truth (`kind` and `address` are real).</summary>
        public ITold told;
        /// <summary>
        /// How it went. `ia`: Internal Affairs' verdict and the department's cover story, shown the moment
        /// the call ends on patrol (Dec 20, Eric: the payoff used to wait for the shift report).
        /// </summary>
        public ShiftCallResult result;
        /// <summary>
        /// What happened on the call, kept apart from `recording` because a co-op snapshot drops
        /// recordings: a player who joins later must still hear the same after-call radio.
        /// </summary>
        public List<string> happened;
        /// <summary>What people will have heard about it, and whether somebody has brought it up (dialogue/heardOf.ts).</summary>
        public string deed;
        public bool? broughtUp;
        /// <summary>The first-shift call is set up to be easy and funny: a pinned driver, always compliant.</summary>
        public ShiftCallPinned pinned;
        /// <summary>A pursuit to stop with a spike strip: it plays out on the patrol map (see `pursuit.ts`).</summary>
        public bool? pursuit;
        /// <summary>A car on the patrol map this call is staged around: it leaves the map when the call starts.</summary>
        public string carId;
    }

    public sealed partial class Shape19
    {
        public double seed;
        /// <summary>Shift length in seconds (default 30 minutes, 15 on a first shift).</summary>
        public double? length;
        /// <summary>
        /// A new player's first Patrol Shift (solo, never a Daily): the first call comes within seconds,
        /// is always an easy and funny traffic stop, and the shift is 15 minutes long.
        /// </summary>
        public bool? firstShift;
        /// <summary>One of a new player's first three shifts: shorter gaps between calls (plan W6).</summary>
        public bool? early;
        /// <summary>Officer names, host first (default one officer, "Unit 12").</summary>
        public List<string> names;
        public string driverMode;
        public object twists;
        public Equipment equipment;
        public RagdollStyle ragdoll;
        /// <summary>Modifiers in force for the whole shift (see `modifiers.ts`).</summary>
        public List<string> mods;
        /// <summary>The UTC date ("YYYY-MM-DD") when this is a Daily Shift; only a label for the sim.</summary>
        public string daily;
        /// <summary>The time of day, when the player picked one; otherwise it is rolled from the seed.</summary>
        public string time;
        /// <summary>
        /// The ride-along: this incident's tutorial steps run the shift (see rideAlong.ts). Dispatch sends
        /// only its one call, nothing else happens on the radio, and the shift ends when that call does.
        /// </summary>
        public IIncident tutorial;
        /// <summary>The spike-strip pursuit: `always` asks for it as the first call, `never` leaves it out (default: now and then).</summary>
        public string spike;
        /// <summary>
        /// The Spike Strip mission: the pursuit comes out within seconds, nothing else is sent, and the
        /// shift ends once the chase (and the driver after it) is dealt with, with a named ending.
        /// </summary>
        public bool? pursuitRun;
        /// <summary>No clock and nothing you have to do (see freeRoam.ts). Always in the evening for now.</summary>
        public bool? freeRoam;
    }

    public static class ShiftSnapshotRules
    {
        internal static readonly JsSet<string> SKIP = new JsSet<string>(new List<string> {
            "level",
            "rng",
            "patrol",
            "call",
            "opts",
        });

        public static ShiftSnapshot ShiftSnapshot(Shift shift)
        {
            var rest = new Table<object>();
            foreach (var (k, v) in Js.Entries<object>(shift)) if (!SKIP.Has(k)) rest[k] = v;
            rest["calls"] = shift.calls.ConvertAll(
                arg =>
                {
                    var c = new Shape18(arg);
                    return c;
                }
            );
            var incidents = shift.opts.incidents;
            var opts = new Shape19(shift.opts);
            rest["opts"] = opts;
            return new ShiftSnapshot {
                version = 1,
                levelId = shift.level.id,
                incidentIds = incidents.ConvertAll(i => i.id),
                rng = shift.rng.State(),
                state = Json.Write(rest),
                patrol = SnapshotRules.Snapshot(shift.patrol),
                call = shift.call != null ? SnapshotRules.Snapshot(shift.call) : null,
            };
        }

        /// <summary>Rebuilds a shift from a snapshot; stepping it with the same inputs gives the same results.</summary>
        public static Shift RestoreShift(Level level, List<IIncident> incidents, ShiftSnapshot snap)
        {
            if (snap.version != 1) throw new Exception($"unknown shift snapshot version {Js.Str(snap.version)}");
            if (snap.levelId != level.id) throw new Exception($"shift snapshot is for {snap.levelId}");
            IIncident ById(string id)
            {
                var inc = incidents.Find(i => i.id == id);
                if (inc == null) throw new Exception($"this build has no call \"{id}\"");
                return inc;
            }
            var rest = Json.Read<Rest>(snap.state);
            var rng = RngRules.CreateRng(0);
            rng.SetState(snap.rng);
            return new Shift(rest) {
                opts = new ShiftOpts(rest.opts) { incidents = snap.incidentIds.ConvertAll(ById) },
                level = level,
                rng = rng,
                patrol = SnapshotRules.Restore(level, ById(snap.patrol.incidentId), snap.patrol),
                call = snap.call != null ? SnapshotRules.Restore(level, ById(snap.call.incidentId), snap.call) : null,
            };
        }

        /// <summary>
        /// A short hash of the shift's state, for co-op drift checks. It covers the shift radio too: two
        /// players hearing different dispatch lines is drift (ChatGPT found it passing the check, Dec 19).
        /// </summary>
        public static string ShiftHash(Shift shift)
        {
            var last = shift.radio.FromEnd(1);
            var h = 2166136261d;
            foreach (var ch in Js.Chars(last != null ? $"{last.who}:{last.text}" : ""))
            {
                h = Js.Xor32(h, ch.CodeAt(0));
                h = Js.Ushr(Js.Imul(h, 0x01000193), 0);
            }
            return $"{WorldRules.StateHash(ShiftRules.ShiftWorld(shift))}.{Js.Str(shift.calls.Count)}.{Js.Str(shift.call != null ? 1 : 0)}.{Js.Str(shift.radio.Count)}.{Js.ToRadix(h, 16)}";
        }

        /// <summary>A player joins a shift under way: an officer of their own on patrol, and on the call if one is on.</summary>
        public static double AddShiftOfficer(Shift shift, string name)
        {
            var oi = WorldRules.AddOfficer(shift.patrol, name);
            if (shift.call != null) WorldRules.AddOfficer(shift.call, name);
            // The third officer brings a second cruiser. On a call it parks there and comes back with the unit.
            ShiftRules.SecondCar(shift.call ?? shift.patrol);
            return oi;
        }

        /// <summary>
        /// A co-op player dropped out (`away`) or came back: their officer, on patrol and on the call if one
        /// is on, stands idle and cannot be hurt while they are gone.
        /// </summary>
        public static void SetShiftOfficerAway(Shift shift, double oi, bool away)
        {
            WorldRules.SetOfficerAway(shift.patrol, oi, away);
            if (shift.call != null) WorldRules.SetOfficerAway(shift.call, oi, away);
        }
    }
}
