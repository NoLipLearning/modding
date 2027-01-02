// From packages/sim/src/stage.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// What the call's stage has people doing (content: `stage` in an incident, and `act` in triggers and
    /// conversations; names in docs/staging.md). It only fills the time when nothing stronger is going on:
    /// a suspect who is standing or sitting in the car, a bystander who is idle. Orders that work, frights
    /// and force take over at once and end it. It never touches the shared dice, so a call without a
    /// stage plays exactly as before.
    /// </summary>
    public sealed partial class StageBody
    {
        public string body;
        public string arms;
        /// <summary>Still at it. Cleared when something stronger ends it (what they wear stays on).</summary>
        public bool busy;
        /// <summary>What their body did until when, while it is on its way to what it does now.</summary>
        public StageBodyWas was;
        /// <summary>Seat height (m).</summary>
        public double? h;
        /// <summary>Who or what they are turned to.</summary>
        public string to;
        public StageBodyOnce once;
        public StageBodyWalk walk;
        public StageBodyLook look;
        /// <summary>A whole-body move (acting.ts), since when, and the heading they had then.</summary>
        public StageBodyMove move;
        /// <summary>The face the script asked for.</summary>
        public IExpressionCue face;
        /// <summary>That face came with a line and fades after it; `base` is the one the script had set before it.</summary>
        public StageBodyPassing passing;
        /// <summary>Watching whoever is talking (dialogue/attention.ts), not something the stage has them look at.</summary>
        public bool? attends;
        /// <summary>And it is a noise they look for (`jolts.ts`).</summary>
        public bool? bang;
        /// <summary>Where that is, for the shoulders (`turnToTalk`); `says`: they are the one talking, and to whom.</summary>
        public StageBodyHears hears;
        /// <summary>Small gestures on the words being said, and since when (beats.ts).</summary>
        public List<Doing> beats;
        /// <summary>The gesture each hand is making right now (left, right), for the fingers.</summary>
        public List<string> fingers;
        public bool? shy;
        public bool? hidesBack;
        /// <summary>How much they twitch (unsteady.ts), until told otherwise.</summary>
        public double? twitch;
        public string hold;
        public List<string> wear;
        /// <summary>Where the eyes go this tick instead of the officer (null: straight ahead).</summary>
        public XZ gaze;
    }

    public sealed partial class StageBodyWas
    {
        public string body;
        public double at;
    }

    public sealed partial class StageBodyOnce
    {
        public string @do;
        public double until;
        public string to;
    }

    public sealed partial class StageBodyWalk
    {
        public string to;
        public double stop;
        public List<Vec3> path;
        public double pathAt;
        public string then;
        public bool? wary;
        public double? pace;
        public bool? limp;
        public double? stagger;
        /// <summary>When they set off.</summary>
        public double? from;
    }

    public sealed partial class StageBodyLook
    {
        public string to;
        public double until;
    }

    public sealed partial class StageBodyMove
    {
        public string name;
        public double from;
        public double yaw;
        public Vec3 at;
    }

    public sealed partial class StageBodyPassing
    {
        public string @base;
    }

    public sealed partial class StageBodyHears
    {
        public bool? says;
    }

    /// <summary>The part of it a recorded frame carries.</summary>
    public sealed partial class StageFrame
    {
        public string hold;
        public List<string> wear;
        public XZ gaze;
        /// <summary>The gaze is only somebody listening, not one the scene asked for: they may glance away.</summary>
        public bool? attends;
        public IExpressionCue expression;
        public List<string> fingers;
        /// <summary>Arms crossed, wrapped round themselves, signing something or a phone at the ear: drawn with a turn of the shoulder that a pose can't hold.</summary>
        public string folded;
    }

    public sealed partial class PieceState
    {
        public string set;
        public double t;
    }

    /// <summary>Something put down or dropped: which, where, and which way it lies.</summary>
    public sealed partial class Litter
    {
        public string item;
        public Vec3 pos;
        public double ry;
    }

    public sealed partial class ActBeatB
    {
        public string @do;
        public string face;
        public string hand;
        public double? hold;
    }

    public sealed partial class Acted
    {
        public List<double> pose;
        public double yaw;
        public double rate;
    }

    /// <summary>What the body does on the way, added to where it is going, and where free arms go meanwhile.</summary>
    public sealed partial class Between
    {
        public Table<double?> add;
        public List<double> arms;
    }

    public static class StageRules
    {
        internal static readonly Table<double?> TURNED = new Table<double?> {
            ["shove"] = 0.55,
            ["tryHandle"] = 1.2,
            ["pat"] = 1.6,
        };

        internal const double GESTURE_S = 1.5;

        /// <summary>
        /// How far out through the window a body is in `climbOut` and `tumbleOut`: [seconds into it, share of the way]
        /// (moreMoves.ts has the pose that goes with each). The wall is a bit under halfway.
        /// </summary>
        internal static readonly Table<List<List<double>>> CLIMB = new Table<List<List<double>>> {
            ["climbOut"] = new List<List<double>> {
                new List<double> { 0.5, 0 },
                new List<double> { 1.2, 0.5 },
                new List<double> { 1.9, 1 },
            },
            ["tumbleOut"] = new List<List<double>> {
                new List<double> { 0, 0 },
                new List<double> { 0.3, 0.17 },
                new List<double> { 0.65, 0.33 },
                new List<double> { 0.95, 0.5 },
                new List<double> { 1.2, 0.66 },
                new List<double> { 1.42, 0.8 },
                new List<double> { 1.65, 0.9 },
                new List<double> { 2.35, 1 },
            },
        };

        /// <summary>Down in a heap until here (seconds into `tumbleOut`); then he looks for whoever is out there.</summary>
        internal const double FALLEN = 1.95;

        /// <summary>The share of the way out at `t`.</summary>
        internal static double Climbed(string name, double t)
        {
            var keys = CLIMB[name];
            double i = keys.FindIndex(k => t < k[0]);
            if (i < 0) return 1;
            if (!Js.Truthy(i)) return 0;
            var a = keys[(int)(i - 1)];
            var b = keys[(int)i];
            return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);
        }

        /// <summary>How long a look lasts unless told otherwise (seconds).</summary>
        internal const double LOOK_S = 3;

        /// <summary>They turn to the officer inside this distance (metres), as bystanders always have.</summary>
        internal const double NOTICE_M = 9;

        /// <summary>Within this angle (radians) of the middle of the officer's view, they feel looked at.</summary>
        internal const double STARE = 0.24;

        internal static readonly List<string> DRINKS = new List<string> { "glass", "bottle", "can", "cup" };

        /// <summary>Held low beside the leg, pointing down, or hanging from the hand. Anything else is held up in front, forearm level.</summary>
        internal static readonly List<string> AT_SIDE = new List<string> {
            "knife",
            "flashlight",
            "foodBag",
            "laundryBag",
            "jumpBag",
        };

        internal static readonly List<string> TWO_HANDED = new List<string> { "controller", "box", "tray" };

        /// <summary>A long gun across the body, one hand on the grip and one under the barrel.</summary>
        internal static readonly List<string> LONG_GUNS = SharedSchemas.BIG_GUNS;

        /// <summary>Worn by someone locked to a thing that doesn't move.</summary>
        internal const string TIE = "bikeLock";

        /// <summary>They can't walk, run or kneel until an act takes the lock off (`unwear`).</summary>
        public static bool Tied(ICivilianOrDriver p) => p.stage?.wear?.Contains(TIE) == true;

        /// <summary>Everyone on the call, whoever's turn it is (extras swap places with the main suspect in theirs).</summary>
        public static ICivilianOrDriver PersonOf(World world, string who)
        {
            if (who == "driver")
                return Js.Truthy(world.si) ? (ICivilianOrDriver)world.extras.At(world.si - 1) : world.driver;
            var n = Js.Exec(Js.Re(@"^extra(\d+)$", ""), who);
            if (n != null)
                return world.si == Js.Num(n.At(1))
                    ? (ICivilianOrDriver)world.driver
                    : world.extras.At(Js.Num(n.At(1)) - 1);
            return world.civilians.Find(c => c.id == who);
        }

        /// <summary>Where a person, piece, prop or named point is now.</summary>
        public static Vec3 PlaceOf(World world, string name)
        {
            if (name == "officer") return world.officer.pos;
            return (PersonOf(world, name)?.pos ?? world.site?.adds?.props?.Find(
                p => p.id == name
            )?.pos) ?? Points.PointAt(world, name);
        }

        internal static IStageBody BodyOf(ICivilianOrDriver p) =>
            p.stage ??= new StageBody { body = "stand", arms = "free", busy = false };

        /// <summary>What anybody at all acts with: a suspect, a bystander, a medic, somebody walking by. Undefined for the dead.</summary>
        internal static IStageBody ActorOf(World world, string who)
        {
            var p = PersonOf(world, who);
            return p != null ? (IStageBody)(p.hp > 0 ? (IStageBody)BodyOf(p) : null) : Others.OtherBody(world, who);
        }

        /// <summary>The same, only looking.</summary>
        internal static IStageBody FaceOf(World world, string who) =>
            (IStageBody)PersonOf(world, who)?.stage ?? world.acting?[who];

        internal static bool IsArms(string d) => SharedStage.ARMS.Contains(d);

        internal static bool IsMove(string d) => SharedStage.MOVES.Contains(d);

        internal static bool IsGesture(string d) => SharedStage.GESTURES.Contains(d);

        /// <summary>Sets everyone up as the call's stage has them when the officer arrives.</summary>
        public static void StartStage(World world)
        {
            var version = Suspects.MainSuspect(world).story?.cast;
            (world.incident.stage?.pieces ?? new List<StagePiece>()).ForAll(
                (p, i) =>
                {
                    if (Js.Truthy(p.version) && p.version != version)
                        RunAct(world, new Act { piece = p.id ?? $"piece{Js.Str(i)}", set = "gone" });
                }
            );
            foreach (var (who, @base) in (world.incident.stage?.people ?? new Table<StagePerson>()).Entries())
            {
                var def = Js.Make(new StagePerson(@base), o1 =>
                {
                    o1.Assign(Js.Truthy(version) ? @base.versions?[version] : null);
                });
                var p = PersonOf(world, who);
                // A bystander who isn't there this time, or a place this one doesn't apply to.
                if (p == null || def.sites != null && !def.sites.Contains(world.site?.id ?? "")) continue;
                var s = BodyOf(p);
                s.busy = Js.Truthy(def.@do)
                || Js.Truthy(def.arms)
                || Js.Truthy(def.to)
                || def.shy == true
                || def.hidesBack == true;
                if (Js.Truthy(def.@do)) DoIt(s, def.@do);
                if (Js.Truthy(def.arms)) s.arms = def.arms;
                if (def.h != null) s.h = def.h;
                if (Js.Truthy(def.to)) s.to = def.to;
                if (Js.Truthy(def.hold)) s.hold = def.hold;
                if (def.wear != null) s.wear = new List<string>(def.wear);
                if (def.shy == true) s.shy = true;
                if (def.hidesBack == true) s.hidesBack = true;
                if (Js.Truthy(def.limp)) p.sore = def.limp;
                var to = Js.Truthy(def.to) ? PlaceOf(world, def.to) : null;
                if (to != null) p.yaw = V8.Atan2(to.x - p.pos.x, to.z - p.pos.z);
                if (s.busy && !(p is Driver && p.state != "standing"))
                {
                    var at = BodyPose(world, p, s);
                    p.pose = at.Slice();
                    p.blend = at.Slice();
                }
            }
        }

        internal static void DoIt(IStageBody s, string d)
        {
            if (IsArms(d)) s.arms = d;
            else
            {
                s.body = d;
                s.arms = "free";
            }
        }

        /// <summary>Changes what the body does, and remembers what it did, so they get there by way of something (`between`).</summary>
        internal static void ByWay(World world, IStageBody s, Action change)
        {
            var was = s.body;
            change();
            if (s.body != was) s.was = new StageBodyWas { body = was, at = world.t };
        }

        /// <summary>Does one act. Someone who isn't on this run (a bystander who didn't turn up) just doesn't.</summary>
        public static void RunAct(World world, IActOrPersonAct act)
        {
            if (act is Act)
            {
                world.pieces = new Table<PieceState>(world.pieces) {
                    [((Act)act).piece] = new PieceState { set = ((Act)act).set, t = world.t },
                };
                return;
            }
            var p = PersonOf(world, ((PersonAct)act).who);
            if (p == null) return;
            var s = BodyOf(p);
            if (((PersonAct)act).put == true) PutDown(world, p, ((PersonAct)act).to);
            if (((PersonAct)act).hold != null)
            {
                if (Js.Truthy(((PersonAct)act).hold)) s.hold = ((PersonAct)act).hold;
                else s.hold = null;
            }
            if (Js.Truthy(((PersonAct)act).wear) && s.wear?.Contains(((PersonAct)act).wear) != true)
                s.wear = new List<string>(s.wear ?? new List<string>()) { ((PersonAct)act).wear };
            if (Js.Truthy(((PersonAct)act).unwear))
                s.wear = (s.wear ?? new List<string>()).FindAll(w => w != ((PersonAct)act).unwear);
            if (Js.Truthy(((PersonAct)act).arms)) s.arms = ((PersonAct)act).arms;
            if (Js.Truthy(((PersonAct)act).twitch)) s.twitch = ((PersonAct)act).twitch;
            else if (((PersonAct)act).twitch == 0) s.twitch = null;
            if (((PersonAct)act).face != null) PullFace(world, s, ((PersonAct)act).face);
            if (Js.Truthy(((PersonAct)act).@do) || Js.Truthy(((PersonAct)act).arms)) Move(world, p, s, (PersonAct)act);
        }

        /// <summary>How long a held face takes to play out before it settles, and how long it then stays (seconds).</summary>
        internal const double FACE_S = 3;

        internal const double FACE_STAYS = 100000;

        /// <summary>Eases from the face they have into the next one. The old cue stays as it was: recorded frames share it.</summary>
        internal static void PullFace(World world, IStageBody s, string name)
        {
            var t = world.t;
            var old = s.face;
            s.passing = null;
            if (!Js.Truthy(name))
            {
                if (old != null) s.face = new ExpressionCue(old) { release = t + 0.6 };
                return;
            }
            if (old?.name == name && (old.release ?? 0) > t + 1) return;
            var part1 = (IExpressionCue)old ?? new ExpressionCue { previous = null };
            var last = new Shape22(part1);
            s.face = new ExpressionCue {
                name = name,
                from = t,
                until = t + FACE_S,
                release = t + FACE_STAYS,
                held = true,
                previous = old != null && (old.release ?? 0) > t ? (IExpressionBeat)last : null,
            };
        }

        /// <summary>
        /// A face that goes with a line: it stays until `until` and then melts back into the mood underneath, or
        /// into the face the script had set. The same face again only stays longer.
        /// </summary>
        public static void FaceUntil(World world, string who, string name, double until)
        {
            var s = ActorOf(world, who);
            if (s == null) return;
            // A second thought in the same instant: the first was never seen, so don't ease out of it.
            if (s.passing != null && s.face?.from == world.t && s.face.name != name)
            {
                if (s.face.previous != null) s.face = new ExpressionCue(s.face.previous);
                else
                {
                    s.face = null;
                    s.passing = null;
                }
            }
            var old = s.face;
            var @base = s.passing != null
                ? s.passing.@base
                : old != null && (old.release ?? 0) > world.t ? old.name : null;
            if (old?.name == name && (old.release ?? 0) > world.t + FADE)
            {
                if (s.passing != null)
                    s.face = new ExpressionCue(old) { release = Math.Max(old.release ?? 0, until + FADE) };
                return;
            }
            PullFace(world, s, name);
            s.face = new ExpressionCue(s.face) { until = Math.Max(until, world.t + 0.6), release = until + FADE };
            s.passing = Js.Truthy(@base) ? new StageBodyPassing { @base = @base } : new StageBodyPassing();
        }

        /// <summary>How long a face takes to leave (the client's fade, expression.ts).</summary>
        internal const double FADE = 0.85;

        /// <summary>They only just pulled a face: another on top would be a flicker.</summary>
        public static bool FaceFresh(World world, string who)
        {
            var from = FaceOf(world, who)?.face?.from ?? -1;
            return from < world.t && world.t - from < 0.35;
        }

        /// <summary>The line's own face is still on them.</summary>
        public static IExpressionCue FacePassing(World world, string who)
        {
            var s = FaceOf(world, who);
            return s?.passing != null
            && s.face != null
            && (s.face.release ?? 0) > world.t
                ? (IExpressionCue)s.face
                : null;
        }

        /// <summary>Once a tick: back to the face the script had set, when a line's own has had its time.</summary>
        public static void SettleFaces(World world)
        {
            var people = new List<ICivilianOrDriver> {
                world.driver,
                Js.Spread(world.extras.ConvertAll<ICivilianOrDriver>(x1 => x1)),
                Js.Spread(world.civilians.ConvertAll<ICivilianOrDriver>(x2 => x2)),
            }.ConvertAll(p => p.stage);
            foreach (var s in new List<IStageBody>(people) {
                Js.Spread((world.acting ?? new Table<OtherBody>()).Values().ConvertAll<IStageBody>(x3 => x3)),
            })
            {
                if (s?.passing == null || s.face == null || world.t < (s.face.release ?? 0) - FADE) continue;
                if (Js.Truthy(s.passing.@base)) PullFace(world, s, s.passing.@base);
                else if (world.t >= (s.face.release ?? 0))
                {
                    s.face = null;
                    s.passing = null;
                }
            }
        }

        /// <summary>Someone does a small thing, or changes face, on a word.</summary>
        public static void ActBeat(World world, string who, IActBeatB b)
        {
            var p = PersonOf(world, who);
            var s = p != null ? (IStageBody)BodyOf(p) : Others.OtherBody(world, who);
            if (s == null) return;
            if (b.face != null) PullFace(world, s, b.face);
            if (Js.Truthy(b.@do))
                s.beats = new List<Doing>(s.beats ?? new List<Doing>()) {
                    new Doing {
                        @do = b.@do,
                        from = world.t,
                        hand = Js.Truthy(b.hand) ? b.hand : null,
                        hold = Js.Truthy(b.hold) ? b.hold : (double?)null,
                    },
                };
        }

        /// <summary>Moves where somebody has hold of them, or both arms are busy.</summary>
        internal static readonly List<string> GRIPPED = new List<string> {
            "pulledOut",
            "wristHeld",
            "pullFree",
            "zapped",
            "rollOver",
            "lifted",
            "lift",
            "sitDown",
            "getUp",
            "fallBack",
            "cuffedKneel",
            "cuffedSulk",
        };

        /// <summary>Moves held up on the right arm.</summary>
        internal static readonly List<string> PROPPED = new List<string> { "elbow", "kick" };

        internal static string FreeArms(IStageBody s, List<double> pose)
        {
            // Both upper arms behind the body: cuffed, or hands behind the back.
            if (pose[(int)Ix("shLx")] > 0.42 && pose[(int)Ix("shRx")] > 0.42) return "none";
            // Hands up, or behind the head: they stay there, whatever is being said.
            if (pose[(int)Ix("elL")] < -1.45 && pose[(int)Ix("elR")] < -1.45 && pose[(int)Ix("shLz")] > 0.8)
                return "none";
            if (s.move != null && GRIPPED.Contains(s.move.name)) return "none";
            if (s.move != null && PROPPED.Contains(s.move.name)) return "left";
            return Js.Truthy(s.hold) ? "left" : "both";
        }

        /// <summary>The gestures going on now, laid over the pose about to be drawn.</summary>
        public static void LayBeats(World world, ICivilianOrDriver p, List<double> @out)
        {
            var s = p.stage;
            if (s != null) s.fingers = null;
            if (s?.beats == null) return;
            var suspect = p is Driver ? (Driver)p : null;
            // Someone about to draw, swing or bolt has to be seen doing it: the talking hands stop at once.
            if (suspect != null && Tells.WindingUp(suspect))
            {
                s.beats = null;
                return;
            }
            s.beats = s.beats.FindAll(b => world.t < b.from + Beats.BeatSecs(b.@do, b.hold ?? 0));
            if (s.beats.Count == 0)
            {
                s.beats = null;
                return;
            }
            // Hands told to go up keep going up, whatever is being said.
            var told = suspect != null ? new List<string> {
                "hands_up",
                "kneeling",
            }.Contains(suspect.state) : (bool?)null;
            var arms = told == true || (p is Driver || p is Civilian) && p.phoneOut ? "none" : FreeArms(s, @out);
            var fingers = Beats.LayGestures(
                @out,
                s.beats,
                world.t,
                new LayGesturesHow { arms = arms, seed = Phase(p), temper = suspect?.temper.kind }
            );
            if (fingers != null) s.fingers = fingers;
        }

        internal static void Move(World world, ICivilianOrDriver p, IStageBody s, PersonAct act)
        {
            var d = act.@do;
            // Nobody walks off while still sitting in the car, or lying hurt on the floor.
            if (d == "walk" && (p is Driver || p is Civilian) && (p.state == "in_car" || p.state == "down")) return;
            // Hands told to go up are up: nobody points at anybody with them, and it would never have ended.
            if (Js.Truthy(d)
                && IsGesture(d)
                && p is Driver
                && new List<string> { "hands_up", "kneeling" }.Contains(p.state))
                return;
            s.busy = true;
            if (act.h != null) s.h = act.h;
            if (!Js.Truthy(d)) return;
            // Anything but a glance ends the move they were in the middle of.
            if (d != "look") s.move = null;
            if (IsMove(d))
            {
                s.move = new StageBodyMove {
                    name = d,
                    from = world.t,
                    yaw = p.yaw,
                    at = d == "climbOut" || d == "tumbleOut" ? new Vec3(p.pos) : null,
                };
                s.body = "stand";
                s.arms = "free";
                foreach (var k in new List<string> { "walk", "once" }) s[k] = null;
                if (Js.Truthy(act.to)) s.to = act.to;
                else s.to = null;
            }
            else if (d == "look") s.look = new StageBodyLook { to = act.to, until = world.t + (act.secs ?? LOOK_S) };
            else if (d == "walk")
            {
                ByWay(world, s, () => s.body = "stand");
                s.once = null;
                s.to = null;
                s.walk = new StageBodyWalk {
                    to = act.to,
                    stop = act.stop ?? 0.3,
                    path = new List<Vec3>(),
                    pathAt = 0,
                    then = Js.Truthy(act.then) ? act.then : null,
                    wary = act.wary == true ? true : (bool?)null,
                    pace = Js.Truthy(act.pace) ? act.pace : (double?)null,
                    limp = act.limp == true ? true : (bool?)null,
                    stagger = Js.Let(Js.Truthy(act.stagger), out var when1) ? act.stagger : (double?)null,
                    from = when1 ? s.walk?.from ?? world.t : (double?)null,
                };
            }
            else if (IsGesture(d))
                s.once = new StageBodyOnce {
                    @do = d,
                    until = world.t + ((act.secs ?? TURNED[d]) ?? GESTURE_S),
                    to = Js.Truthy(act.to) ? act.to : null,
                };
            else
            {
                ByWay(world, s, () => DoIt(s, d));
                s.walk = null;
                if (Js.Truthy(act.arms)) s.arms = act.arms;
                if (Js.Truthy(act.to)) s.to = act.to;
            }
        }

        /// <summary>Puts what they hold on the ground in front of them, or on the spot named.</summary>
        internal static void PutDown(World world, ICivilianOrDriver p, string to = null)
        {
            var item = p.stage?.hold;
            if (!Js.Truthy(item)) return;
            p.stage.hold = null;
            var at = Js.Truthy(to) ? PlaceOf(world, to) : null;
            var pos = at != null
                ? new Vec3(at)
                : new Vec3 { x = p.pos.x + V8.Sin(p.yaw) * 0.45, y = 0.01, z = p.pos.z + V8.Cos(p.yaw) * 0.45 };
            world.litter = new List<Litter>(world.litter ?? new List<Litter>()) {
                new Litter { item = item, pos = pos, ry = p.yaw + 0.6 },
            };
        }

        /// <summary>Something stronger took over: they stop what they were doing and, with `drop`, let go of what they held.</summary>
        public static void EndDoing(World world, ICivilianOrDriver p, bool drop)
        {
            var s = p.stage;
            if (s == null) return;
            s.busy = false;
            s.body = "stand";
            s.arms = "free";
            foreach (var k in new List<string> {
                "once",
                "walk",
                "look",
                "move",
                "to",
                "shy",
                "hidesBack",
                "gaze",
                "beats",
                "was",
            })
                s[k] = null;
            if (drop) PutDown(world, p);
        }

        /// <summary>Bodies that don't turn on the spot to face whoever walks up.</summary>
        public static readonly List<string> SETTLED = new List<string> {
            "sit",
            "sitFloor",
            "lie",
            "crouch",
            "squat",
            "kneelOne",
            "sitCross",
            "slouch",
            "sitForward",
            "leanOver",
        };

        internal static double AngleTo(XZ from, XZ to) => V8.Atan2(to.x - from.x, to.z - from.z);

        internal static double Turn(double a) => V8.Atan2(V8.Sin(a), V8.Cos(a));

        /// <summary>Is the officer looking straight at them?</summary>
        internal static bool StaredAt(World world, ICivilianOrDriver p)
        {
            var o = world.officer;
            if (!o.alive || SharedMath.Dist2d(o.pos, p.pos) > 14) return false;
            // The officer's yaw 0 looks along -z.
            return Math.Abs(Turn(AngleTo(o.pos, p.pos) - (o.yaw + Math.PI))) < STARE;
        }

        /// <summary>
        /// One tick of what they are doing: the pose and heading to ease into, or null when the stage has
        /// nothing for them and they should behave as anyone would.
        /// </summary>
        public static IEmsCallLiftWas StageTick(World world, ICivilianOrDriver p, double speed, double radius)
        {
            var s = p.stage;
            if (s?.busy != true) return null;
            if (s.move != null) return ActedPose(world, p);
            s.gaze = null;
            if (s.once != null && world.t >= s.once.until) s.once = null;
            if (s.look != null && world.t >= s.look.until) s.look = null;
            var officer = world.officer.pos;
            var near = SharedMath.Dist2d(officer, p.pos) < NOTICE_M && world.officer.alive;
            var yaw = p.yaw;
            var facing = PlaceOf(world, (s.once?.to ?? s.to) ?? "");
            var settled = SETTLED.Contains(s.body);
            if (facing != null) yaw = AngleTo(p.pos, facing);
            else if (!settled && near) yaw = AngleTo(p.pos, officer);
            if (s.hidesBack == true && world.officer.alive && SharedMath.Dist2d(officer, p.pos) < 16)
                yaw = AngleTo(p.pos, officer);
            var frozen = s.walk?.wary == true && StaredAt(world, p);
            if (s.walk != null && !frozen) yaw = Walking(world, p, s, s.walk.pace ?? speed, radius) ?? yaw;
            if (s.shy == true && near && StaredAt(world, p))
            {
                // Suddenly very interested in something over there.
                var a = AngleTo(p.pos, officer) + 1.5;
                s.gaze = new XZ { x = p.pos.x + V8.Sin(a) * 3, z = p.pos.z + V8.Cos(a) * 3 };
                if (!settled && !Js.Truthy(s.to) && s.walk == null) yaw = p.yaw + Turn(a - p.yaw) * 0.6;
            }
            if (s.look != null)
            {
                var at = PlaceOf(world, s.look.to);
                if (at != null)
                {
                    s.gaze = new XZ { x = at.x, z = at.z };
                    // Farther round than a neck goes: the shoulders come too.
                    var off = Turn(AngleTo(p.pos, at) - yaw);
                    if (!settled && s.walk == null && Math.Abs(off) > 1) yaw += off - Js.Sign(off) * 0.8;
                }
            }
            return new EmsCallLiftWas { pose = BodyPose(world, p, s), yaw = yaw };
        }

        /// <summary>Farther round than a neck goes (radians): from here the shoulders come too.</summary>
        internal const double HEAD_ROUND = 1;

        /// <summary>The heading of somebody on their feet with nothing else to face: round far enough to see who is talking.</summary>
        public static double TurnToTalk(ICivilianOrDriver p, double yaw)
        {
            var s = p.stage;
            // What the scene has them turned to can wait while they say something to somebody.
            var @fixed = s?.once?.to ?? (s?.hears?.says == true ? null : s?.to);
            if (s?.hears == null
                || Js.Truthy(@fixed)
                && @fixed != "officer"
                || s.walk != null
                || s.move != null
                || s.hidesBack == true
                || SETTLED.Contains(s.body))
                return yaw;
            var off = Turn(AngleTo(p.pos, s.hears) - yaw);
            return Math.Abs(off) > HEAD_ROUND ? yaw + off - Js.Sign(off) * (HEAD_ROUND - 0.2) : yaw;
        }

        /// <summary>How far the head turns, and how high it tips to look someone standing in the eye, from the ground.</summary>
        internal const double NECK = 1.05;

        /// <summary>Heading out of the driver's door (a car's left side; its nose is +z).</summary>
        internal static readonly double DOOR_YAW = Math.PI / 2;

        /// <summary>
        /// Someone in the middle of a whole-body move (acting.ts): the pose, heading and how fast to ease into
        /// it, or null. Works seated, standing, on the ground and in cuffs.
        /// </summary>
        public static Acted ActedPose(World world, ICivilianOrDriver p, double car = 0)
        {
            var s = p.stage;
            if (s?.busy != true || s.move == null) return null;
            var name = s.move.name;
            var from = s.move.from;
            var was = s.move.yaw;
            var part1 = Acting.MoveInfo(name);
            var way = part1.turn;
            var eyes = part1.eyes;
            var rate = part1.rate;
            var t = world.t - from;
            var pose = Acting.MovePose(name, t);
            if (s.look != null && world.t >= s.look.until) s.look = null;
            var looked = s.look != null ? PlaceOf(world, s.look.to) : null;
            var officer = world.officer.pos;
            var facing = Js.Truthy(s.to) ? PlaceOf(world, s.to) : null;
            if (s.move.at != null && facing != null)
            {
                // Out through the opening to the spot outside, whatever the wall says.
                var e = Climbed(name == "tumbleOut" ? name : "climbOut", t);
                p.pos = new Vec3 {
                    x = s.move.at.x + (facing.x - s.move.at.x) * e,
                    y = p.pos.y,
                    z = s.move.at.z + (facing.z - s.move.at.z) * e,
                };
            }
            var seated = pose[(int)Ix("hipsY")] > 0.6 && pose[(int)Ix("hipLx")] < -1.2 && pose[(int)Ix("hipRx")] < -1.2;
            var toOfficer = AngleTo(p.pos, officer);
            var yaw = p.yaw;
            if (s.move.at != null && facing != null)
            {
                // Straight out, whatever is out there; on the ground outside he comes round to face it.
                var @out = AngleTo(s.move.at, facing);
                var k = name == "tumbleOut" ? Math.Min(1, Math.Max(0, (t - FALLEN) / 1.1)) : 0;
                yaw = @out + (eyes == "officer" ? Turn(toOfficer - @out) * k * k * (3 - 2 * k) : 0);
            }
            else if (facing != null) yaw = AngleTo(p.pos, facing);
            else if (seated) yaw = eyes == "officer" ? car + Math.Max(-0.7, Math.Min(0.7, Turn(toOfficer - car))) : car;
            else if (way == "out") yaw = car + DOOR_YAW;
            else if (way == "officer") yaw = toOfficer;
            else if (way == "away") yaw = was + Math.PI * 0.85 * Math.Min(1, Math.Max(0, (t - 0.3) / 1.2));
            else if (way == "round") yaw = was + Turn(toOfficer - was) * Math.Min(1, Math.Max(0, (t - 0.5) / 0.9));
            var at = looked ?? (eyes == "officer" && world.officer.alive ? officer : null);
            if (pose[(int)Ix("hipsY")] > 0.45)
            {
                // Upright: the client turns the head to `gaze` (nothing: the officer; null: straight ahead).
                if (looked != null) s.gaze = new XZ { x = looked.x, z = looked.z };
                else if (at != null) s.gaze = null;
                else s.gaze = STRAIGHT_AHEAD;
            }
            else if (at != null)
            {
                // Low on the ground the neck does it here, and looks up at whoever is standing over them.
                var off = Math.Max(-NECK, Math.Min(NECK, Turn(AngleTo(p.pos, at) - yaw)));
                pose[(int)Ix("headY")] += off * 0.8;
                pose[(int)Ix("headX")] -= 0.22 / Math.Max(1, SharedMath.Dist2d(p.pos, at) * 0.7);
            }
            return new Acted { pose = pose, yaw = yaw, rate = rate };
        }

        /// <summary>How long they have been on this walk (seconds).</summary>
        public static double WalkedFor(World world, ICivilianOrDriver p) =>
            p.stage?.walk?.from == null ? 9 : world.t - p.stage.walk.from.Value;

        /// <summary>A step of a walk; the heading, or undefined once they are there.</summary>
        internal static double? Walking(World world, ICivilianOrDriver p, IStageBody s, double speed, double radius)
        {
            var w = s.walk;
            var to = PlaceOf(world, w.to);
            if (to == null || SharedMath.Dist2d(p.pos, to) <= w.stop)
            {
                s.walk = null;
                if (Js.Truthy(w.then)) ByWay(world, s, () => DoIt(s, w.then));
                if (to != null && w.stop > 0.35) s.to = w.to;
                return null;
            }
            if (world.t >= w.pathAt || w.path.Count == 0)
            {
                var path = Nav.FindPath(world.level, p.pos, to);
                if (!Js.Truthy(path?.Count))
                {
                    // No way there: they stay where they are.
                    s.walk = null;
                    return null;
                }
                w.path = path;
                w.pathAt = world.t + 0.5;
            }
            p.pos = new Vec3(p.pos);
            var next = w.path[0];
            var far = SharedMath.Dist2d(p.pos, next);
            if (Js.Truthy(w.stagger) && far > 0.8)
            {
                // Not in a straight line, and not at one speed.
                var seed = Unsteady.SeedOf(p is Civilian ? ((Civilian)p).id : "driver");
                var off = Unsteady.Weave(seed, world.t, w.stagger.Value);
                var dx = next.x - p.pos.x;
                var dz = next.z - p.pos.z;
                var c = V8.Cos(off);
                var sn = V8.Sin(off);
                var aside = new List<Vec3> {
                    new Vec3 { x = p.pos.x + dx * c + dz * sn, y = 0, z = p.pos.z - dx * sn + dz * c },
                };
                // Their arms are out: a little further from the walls.
                WalkRules.WalkStep(
                    world,
                    p.pos,
                    aside,
                    speed * Unsteady.Surge(seed, world.t, w.stagger.Value),
                    radius + 0.15 * w.stagger.Value
                );
                return V8.Atan2(dx, dz) + off * 0.5;
            }
            return WalkRules.WalkStep(world, p.pos, w.path, speed, radius).yaw;
        }

        internal static double Ix(string k) => SkeletonRules.POSE_KEYS.IndexOf(k);

        internal static readonly List<double> ARM_KEYS = new List<string> {
            "shLx",
            "shLz",
            "elL",
            "shRx",
            "shRz",
            "elR",
        }.ConvertAll(Ix);

        internal static readonly List<double> HANG = new List<double> { 0.05, 0.1, -0.15, 0.05, -0.1, -0.15 };

        /// <summary>Arms, as [shLx, shLz, elL, shRx, shRz, elR].</summary>
        internal static readonly Table<List<double>> ARM_POSES = new Table<List<double>> {
            ["foldArms"] = new List<double> { -0.85, -0.95, -0.55, -1, 0.95, -0.55 },
            ["hipHands"] = new List<double> { 0.3, 0.85, -1.75, 0.3, -0.85, -1.75 },
            ["call"] = new List<double> { 0.05, 0.1, -0.2, -1.15, -0.62, -2.35 },
            ["holdNose"] = new List<double> { 0.05, 0.1, -0.3, -1.2, 0.75, -1.35 },
            ["holdArm"] = new List<double> { -0.3, -0.1, -0.7, -0.7, 1.05, -0.3 },
            ["handsBack"] = new List<double> { 0.85, -0.46, -0.3, 0.85, 0.46, -0.3 },
            ["carry"] = new List<double> { -0.76, -0.33, -1.04, -0.76, 0.33, -1.04 },
            ["hover"] = new List<double> { 0.05, 0.15, -0.35, -0.12, 0.28, -0.95 },
            ["photo"] = new List<double> { -1.15, -0.42, -0.55, -1.15, 0.42, -0.55 },
            ["clasped"] = new List<double> { -0.78, -0.64, -0.82, -0.78, 0.64, -0.82 },
            ["oneHip"] = new List<double> { 0.3, 0.85, -1.75, 0.02, -0.12, -0.25 },
            ["hugSelf"] = new List<double> { -0.7, -0.9, -1.25, -0.85, 0.9, -1.25 },
            ["thinking"] = new List<double> { -0.6, -0.95, -0.8, -1.1, 0.35, -2.05 },
            ["onHead"] = new List<double> { -1.7, 0.95, -2.3, -1.7, -0.95, -2.3 },
            ["coverFace"] = new List<double> { -1.8, -0.4, -0.2, -1.8, 0.4, -0.2 },
            ["coverEars"] = new List<double> { -1.25, 0.6, -2.35, -1.25, -0.6, -2.35 },
            ["holdBelly"] = new List<double> { -0.3, -0.6, -1.05, -0.3, 0.6, -1.05 },
            ["rubNeck"] = new List<double> { 0.05, 0.1, -0.2, -1.5, -0.85, -2.45 },
            ["shadeEyes"] = new List<double> { 0.05, 0.1, -0.2, -1.75, 0.05, -1.65 },
            ["thumbsBelt"] = new List<double> { 0.1, 0.5, -1.05, 0.1, -0.5, -1.05 },
            ["wring"] = new List<double> { -0.5, -0.5, -1, -0.5, 0.5, -1 },
            ["signing"] = new List<double> { -0.6, -0.55, -0.95, -0.3, 0.42, -1.05 },
            ["oneUp"] = new List<double> { -1, 1.2, -1.6, -0.12, 0.28, -0.95 },
            ["bothUp"] = new List<double> { -0.85, 0.28, -1.55, -0.85, -0.28, -1.55 },
        };

        internal static readonly List<double> LOW_READY = new List<double> { -0.95, 0.05, -0.8, -0.42, 0.95, -0.75 };

        internal static readonly List<double> LOWERED = new List<double> { 0.05, 0.1, -0.15, -0.35, 0.05, -1.2 };

        internal static readonly List<double> SIP = new List<double> { 0.05, 0.1, -0.15, -1.1, 0.95, -0.7 };

        internal static readonly Table<List<double>> GESTURE_ARMS = new Table<List<double>> {
            ["point"] = new List<double> { 0.05, 0.1, -0.15, -1.45, 0, -0.08 },
            ["shove"] = new List<double> { -1.45, 0.05, -0.15, -1.45, -0.05, -0.15 },
            ["pat"] = new List<double> { 0.05, 0.1, -0.15, -1.2, 0, -0.35 },
            ["wave"] = new List<double> { 0.05, 0.1, -0.15, -1.9, -0.75, -1.2 },
            ["keys"] = new List<double> { 0.05, 0.1, -0.15, -1, -0.1, -0.5 },
            ["tryHandle"] = new List<double> { 0.05, 0.1, -0.15, -0.85, 0, -0.35 },
            ["knock"] = new List<double> { 0.05, 0.1, -0.15, -1.25, -0.05, -1 },
            ["salute"] = new List<double> { 0.05, 0.05, -0.1, -1.5, -0.75, -2.15 },
            ["offer"] = new List<double> { 0.05, 0.1, -0.15, -1.05, 0.05, -0.4 },
            ["fanFace"] = new List<double> { 0.05, 0.1, -0.15, -1.2, -0.1, -1.85 },
            ["dustOff"] = new List<double> { -0.45, -0.3, -0.75, -0.45, 0.3, -0.75 },
            ["throwHands"] = new List<double> { -1.9, 0.75, -0.7, -1.9, -0.75, -0.7 },
        };

        public static readonly Table<List<double>> BODY_POSES = new Table<List<double>> {
            ["sitFloor"] = SkeletonRules.Pose(
                new Table<double?> {
                    ["hipsY"] = 0.14,
                    ["hipsRX"] = -0.12,
                    ["spineX"] = 0.1,
                    ["hipLx"] = -1.15,
                    ["kneeL"] = 0.25,
                    ["hipRx"] = -1.19,
                    ["kneeR"] = 0.12,
                    ["shLx"] = 0.35,
                    ["shLz"] = 0.35,
                    ["shRx"] = -0.45,
                    ["elR"] = -0.5,
                }
            ),
            ["crouch"] = SkeletonRules.Pose(
                new Table<double?> {
                    ["hipsY"] = 0.5,
                    ["hipsRX"] = 0.35,
                    ["spineX"] = 0.45,
                    ["headX"] = 0.1,
                    ["hipLx"] = -1.75,
                    ["kneeL"] = 1.95,
                    ["hipRx"] = -1,
                    ["kneeR"] = 1.9,
                    ["shLx"] = -0.7,
                    ["elL"] = -1.1,
                    ["shRx"] = -0.75,
                    ["elR"] = -0.15,
                }
            ),
            ["lie"] = SkeletonRules.POSES["down"],
            ["lean"] = SkeletonRules.Pose(
                new Table<double?> {
                    ["hipsRX"] = -0.1,
                    ["spineX"] = -0.04,
                    ["hipLx"] = -0.1,
                    ["hipRx"] = -0.25,
                    ["kneeR"] = 0.3,
                    ["shLx"] = -0.85,
                    ["shLz"] = -0.95,
                    ["elL"] = -0.55,
                    ["shRx"] = -1,
                    ["shRz"] = 0.95,
                    ["elR"] = -0.55,
                }
            ),
            ["squat"] = SkeletonRules.Pose(
                new Table<double?> {
                    ["hipsY"] = 0.4,
                    ["hipsRX"] = 0.3,
                    ["spineX"] = 0.35,
                    ["headX"] = -0.35,
                    ["hipLx"] = -2,
                    ["kneeL"] = 2.15,
                    ["hipRx"] = -1.95,
                    ["kneeR"] = 2.1,
                    ["shLx"] = -1,
                    ["shLz"] = 0.05,
                    ["elL"] = -0.4,
                    ["shRx"] = -1,
                    ["shRz"] = -0.05,
                    ["elR"] = -0.4,
                }
            ),
            ["kneelOne"] = SkeletonRules.Pose(
                new Table<double?> {
                    ["hipsY"] = 0.6,
                    ["spineX"] = 0.12,
                    ["hipLx"] = -1.5,
                    ["kneeL"] = 1.45,
                    ["kneeR"] = 1.6,
                    ["shLx"] = -0.9,
                    ["shLz"] = 0.05,
                    ["elL"] = -0.55,
                    ["shRz"] = -0.12,
                    ["elR"] = -0.2,
                }
            ),
            ["sitCross"] = SkeletonRules.Pose(
                new Table<double?> {
                    ["hipsY"] = 0.18,
                    ["hipsRX"] = -0.08,
                    ["spineX"] = 0.16,
                    ["hipLx"] = -1.6,
                    ["kneeL"] = 2.6,
                    ["hipRx"] = -1.45,
                    ["kneeR"] = 2.75,
                    ["shLx"] = -0.6,
                    ["shLz"] = 0.1,
                    ["elL"] = -0.6,
                    ["shRx"] = -0.6,
                    ["shRz"] = -0.1,
                    ["elR"] = -0.6,
                }
            ),
            ["leanOver"] = SkeletonRules.Pose(
                new Table<double?> {
                    ["hipsRX"] = 0.3,
                    ["spineX"] = 0.35,
                    ["headX"] = -0.45,
                    ["hipLx"] = -0.35,
                    ["kneeL"] = 0.05,
                    ["hipRx"] = -0.55,
                    ["kneeR"] = 0.45,
                    ["shLx"] = -1,
                    ["shLz"] = -0.3,
                    ["elL"] = -1,
                    ["shRx"] = -1,
                    ["shRz"] = 0.3,
                    ["elR"] = -1,
                }
            ),
        };

        /// <summary>On a seat `h` high: how each way of sitting differs from sitting up.</summary>
        internal static readonly Table<Table<double?>> SEATED = new Table<Table<double?>> {
            ["sit"] = new Table<double?> { ["hipLx"] = -1.15, ["kneeL"] = 1, ["hipRx"] = -1.1, ["kneeR"] = 0.9 },
            ["slouch"] = new Table<double?> {
                ["hipsRX"] = -0.35,
                ["spineX"] = 0.22,
                ["headX"] = 0.05,
                ["hipLx"] = -0.85,
                ["kneeL"] = 0.55,
                ["hipRx"] = -0.75,
                ["kneeR"] = 0.35,
                ["shLz"] = 0.25,
                ["shRz"] = -0.25,
                ["elL"] = -0.4,
                ["elR"] = -0.4,
            },
            ["sitForward"] = new Table<double?> {
                ["hipsRX"] = 0.2,
                ["spineX"] = 0.4,
                ["headX"] = -0.3,
                ["hipLx"] = -1.4,
                ["kneeL"] = 1.2,
                ["hipRx"] = -1.35,
                ["kneeR"] = 1.1,
                ["shLx"] = -0.95,
                ["shLz"] = -0.2,
                ["elL"] = -0.7,
                ["shRx"] = -0.95,
                ["shRz"] = 0.2,
                ["elR"] = -0.7,
            },
        };

        public static void SetArms(List<double> @out, List<double> a) =>
            ARM_KEYS.ForAll((k, i) => @out.Put(k, a[(int)i]));

        /// <summary>A person's own offset in time, so two people with a drink don't lift it together.</summary>
        internal static double Phase(ICivilianOrDriver p) =>
            p is Civilian
                ? new List<string>(Js.Chars(((Civilian)p).id)).Reduce(0d, (n, ch) => n + ch.CodeAt(0)) % 7
                : 0;

        /// <summary>The grocery bag, held to the chest in one arm: how they carry it standing or sitting. On a walk it hangs by its handles.</summary>
        public static bool HugsBag(IStageBody s) =>
            s.hold == "foodBag"
            && s.arms == "free"
            && s.busy
            && s.walk == null
            && s.once == null
            && s.move == null;

        internal static readonly List<double> HUG_BAG = new List<double> { 0.05, 0.15, -0.35, -0.55, 0.35, -1.35 };

        internal static List<double> BodyPose(World world, ICivilianOrDriver p, IStageBody s)
        {
            if (s.move != null) return Acting.MovePose(s.move.name, world.t - s.move.from);
            var @out = s.body == "stand"
                ? SkeletonRules.POSES["idle"].Slice()
                : s.body == "sit"
                || s.body == "slouch"
                || s.body == "sitForward"
                    ? SkeletonRules.Pose(
                        Js.Make(new Table<double?> { ["hipsY"] = SkeletonRules.SeatHips(s.h ?? 0.45) }, o1 =>
                        {
                            o1.Merge(SEATED[s.body]);
                        })
                    )
                    : BODY_POSES[s.body].Slice();
            if (s.walk != null && !Js.Truthy(s.hold)) SetArms(@out, HANG);
            var arms = s.arms != "free"
            || !Js.Truthy(s.hold)
                ? s.arms
                : DRINKS.Contains(s.hold) ? "drink" : TWO_HANDED.Contains(s.hold) ? "carry" : "free";
            if (arms == "free" && Js.Truthy(s.hold) && LONG_GUNS.Contains(s.hold)) SetArms(@out, LOW_READY);
            else if (arms == "drink")
            {
                // A sip every seven seconds, the glass held low in between.
                var sip = s.walk == null
                && (world.t + Phase(p)) % 7 < 1.3;
                SetArms(@out, sip ? SIP : LOWERED);
                if (sip) @out[(int)Ix("headX")] -= 0.2;
            }
            else if (arms != "free") SetArms(@out, ARM_POSES[arms]);
            else if (HugsBag(s)) SetArms(@out, HUG_BAG);
            else if (Js.Truthy(s.hold) && !AT_SIDE.Contains(s.hold)) SetArms(@out, LOWERED);
            if (arms == "holdNose") @out[(int)Ix("headX")] += 0.18;
            HeldAlive(@out, arms, world.t + Phase(p));
            if (s.once != null)
            {
                SetArms(@out, GESTURE_ARMS[s.once.@do]);
                var wag = V8.Sin(world.t * 9);
                if (s.once.@do == "wave") @out[(int)Ix("elR")] += wag * 0.35;
                if (s.once.@do == "pat") @out[(int)Ix("shRx")] += wag * 0.14;
                if (s.once.@do == "tryHandle") @out[(int)Ix("elR")] += wag * 0.18;
                if (s.once.@do == "shove") @out[(int)Ix("spineX")] += 0.22;
                if (s.once.@do == "knock") @out[(int)Ix("elR")] += Math.Abs(V8.Sin(world.t * 11)) * 0.4;
                if (s.once.@do == "fanFace") @out[(int)Ix("elR")] += V8.Sin(world.t * 16) * 0.2;
                if (s.once.@do == "dustOff")
                {
                    @out[(int)Ix("shLx")] += wag * 0.25;
                    @out[(int)Ix("shRx")] -= wag * 0.25;
                    @out[(int)Ix("headX")] += 0.35;
                }
                if (s.once.@do == "throwHands") @out[(int)Ix("headX")] -= 0.25;
                if (s.once.@do == "salute") @out[(int)Ix("spineX")] -= 0.06;
                if (s.once.@do == "offer") @out[(int)Ix("spineX")] += 0.12;
            }
            Between(world, s, @out);
            return @out;
        }

        internal static readonly List<string> LOW = new List<string> {
            "sit",
            "sitFloor",
            "crouch",
            "squat",
            "kneelOne",
            "sitCross",
            "slouch",
            "sitForward",
            "lie",
        };

        /// <summary>How long somebody is on the way from one way of standing or sitting to another (s).</summary>
        internal const double BETWEEN_S = 0.75;

        internal static readonly Table<Between> BETWEEN = new Table<Between> {
            ["up"] = new Between {
                add = new Table<double?> { ["hipsRX"] = 0.22, ["spineX"] = 0.5, ["headX"] = -0.35 },
                arms = new List<double> { -0.75, 0.12, -0.35, -0.75, -0.12, -0.35 },
            },
            ["down"] = new Between {
                add = new Table<double?> { ["hipsRX"] = 0.18, ["spineX"] = 0.42, ["headX"] = 0.2 },
                arms = new List<double> { 0.75, 0.3, -0.2, -0.6, -0.1, -0.45 },
            },
            ["on"] = new Between {
                add = new Table<double?> {
                    ["spineX"] = 0.1,
                    ["headX"] = 0.12,
                    ["headY"] = -0.6,
                    ["spineY"] = -0.3,
                    ["kneeL"] = 0.2,
                    ["hipLx"] = -0.1,
                },
                arms = new List<double> { 0.1, 0.2, -0.3, 0.85, -0.3, -0.25 },
            },
            ["off"] = new Between {
                add = new Table<double?> {
                    ["hipsRX"] = 0.12,
                    ["spineX"] = 0.3,
                    ["headX"] = -0.1,
                    ["kneeL"] = 0.15,
                    ["kneeR"] = 0.15,
                },
                arms = new List<double> { 0.6, 0.25, -0.6, 0.6, -0.25, -0.6 },
            },
        };

        /// <summary>On the way: nobody goes from standing to sitting like a lift. `since` is how long they have been at it (s).</summary>
        public static void OnTheWay(string was, string now, double since, List<double> @out, bool arms)
        {
            var u = since / BETWEEN_S;
            var from = LOW.Contains(was);
            var to = LOW.Contains(now);
            if (u >= 1 || u < 0 || was == now || from && to || was == "lie" || now == "lie") return;
            var b = BETWEEN[from ? "up" : to ? "down" : now == "lean" ? "on" : "off"];
            var k = V8.Pow(Math.Max(0, V8.Sin(Math.PI * Math.Min(1, u * 1.15))), 0.8);
            foreach (var (key, v) in b.add.Entries()) @out[(int)Ix(key)] += v.Value * k;
            if (arms) ARM_KEYS.ForAll((i, c) => @out[(int)i] += (b.arms[(int)c] - @out[(int)i]) * k);
        }

        internal static void Between(World world, IStageBody s, List<double> @out)
        {
            if (s.was == null) return;
            OnTheWay(
                s.was.body,
                s.body,
                world.t - s.was.at,
                @out,
                s.arms == "free"
                && !Js.Truthy(s.hold)
                && s.once == null
            );
            if (world.t - s.was.at >= BETWEEN_S) s.was = null;
        }

        /// <summary>Arms that hold a pose for minutes are never dead still: the small motion of each.</summary>
        internal static void HeldAlive(List<double> @out, string arms, double t)
        {
            double More(string k, double v) => @out[(int)Ix(k)] += v;
            // Comes and goes: about a third of the time.
            var now = V8.Pow(Math.Max(0, V8.Sin(t * 0.9)), 2);
            if (arms == "rubNeck")
            {
                More("elR", 0.12 * now * V8.Sin(t * 7));
                More("headX", 0.16);
            }
            else if (arms == "signing")
            {
                // The left hand works along the line; the head is down over it.
                More("shLz", 0.05 * V8.Sin(t * 2.4));
                More("elL", 0.07 * V8.Sin(t * 13));
                More("headX", 0.26);
            }
            else if (arms == "wring")
            {
                More("elL", 0.14 * V8.Sin(t * 5.3));
                More("elR", 0.14 * V8.Sin(t * 5.3 + 2));
            }
            else if (arms == "thinking")
            {
                More("elR", 0.07 * now * V8.Sin(t * 6));
                More("headX", 0.1);
            }
            else if (arms == "foldArms" || arms == "hugSelf")
            {
                // A breath lifts them, and a hand shifts its grip.
                More("elR", 0.04 * V8.Sin(t * 1.7) + 0.05 * now * V8.Sin(t * 5));
                More("spineX", arms == "hugSelf" ? 0.1 : -0.03);
            }
            else if (arms == "hipHands" || arms == "oneHip") More("spineY", 0.07 * V8.Sin(t * 0.7));
            else if (arms == "holdBelly") More("spineX", 0.16 + 0.03 * V8.Sin(t * 2.2));
            else if (arms == "coverFace") More("headX", 0.25);
            else if (arms == "coverEars") More("spineX", 0.14);
            else if (arms == "call") More("headY", 0.12 * V8.Sin(t * 0.8));
        }

        /// <summary>Someone in the car seat: the arms (and only the arms) do what the stage says.</summary>
        public static List<double> SeatedArms(World world, ICivilianOrDriver p, List<double> seat)
        {
            var @out = seat.Slice();
            var s = p.stage;
            if (s == null || s.move != null) return @out;
            if (s.once != null && world.t >= s.once.until) s.once = null;
            if (s.look != null && world.t >= s.look.until) s.look = null;
            s.gaze = null;
            var at = s.look != null ? PlaceOf(world, s.look.to) : null;
            if (at != null) s.gaze = new XZ { x = at.x, z = at.z };
            if (s.once == null && s.arms == "free" && !Js.Truthy(s.hold)) return @out;
            var full = BodyPose(world, p, s);
            foreach (var k in ARM_KEYS) @out.Put(k, full[(int)k]);
            return @out;
        }

        public static IReadOnlyList<double> HandsBack => ARM_POSES["handsBack"];

        /// <summary>The same pose with the hands cuffed behind the back.</summary>
        public static List<double> CuffedArms(List<double> from)
        {
            var @out = from.Slice();
            SetArms(@out, ARM_POSES["handsBack"]);
            return @out;
        }

        /// <summary>The pose of a body doing something, without a world (the picture sheet in `stage.html`).</summary>
        public static List<double> Posed(PosedS s, double t = 0) =>
            BodyPose(
                new World { t = t },
                new Driver(),
                Js.Make(new StageBody { body = "stand", arms = "free", busy = true }, o1 =>
                {
                    o1.Assign(s);
                })
            );

        /// <summary>For `gaze`: at nobody, straight ahead. In a file it is `null` (see Json.cs).</summary>
        public static readonly XZ STRAIGHT_AHEAD = new XZ { x = double.NaN, z = double.NaN };
    }
}
