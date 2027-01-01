// From packages/director/src/partnerCams.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Partner cameras (video plan, step V5; Eric, Dec 26: "switch to the officer with the best bodycam
    /// perspective"). On a co-op call the replay, the saved clips and the shift's best moments go to whoever
    /// has the best picture of what is happening: it is in front of their camera, nothing is in the way, and it
    /// is neither a dot nor a shirt. Nobody's own camera wins by default, except when nothing is going on.
    /// A solo call has no cuts, so its video is exactly what it was.
    /// </summary>
    /// <summary>A stretch of footage shown from officer `cam`'s bodycam. Outside every cut: the viewer's own.</summary>
    public sealed partial class CamCut
    {
        public double from;
        public double to;
        public double cam;
    }

    public sealed partial class OfficerFrame
    {
        public Vec3 pos;
        /// <summary>Officer velocity (m/s); drives the camera's walking bob so it's smooth at any render rate.</summary>
        public Vec3 vel;
        public double yaw;
        public double pitch;
        public bool crouch;
        public double weapon;
        public double aimBlend;
        public double recoil;
        public bool fl;
        public bool alive;
        public double hp;
        public double lean;
        /// <summary>In a car seat.</summary>
        public bool? seated;
        /// <summary>How much higher than in a cruiser they sit (m): the ambulance.</summary>
        public double? perch;
        /// <summary>On the ground, able to be got back up (the officer's `down`).</summary>
        public bool? lying;
        /// <summary>On the ground: the limp body.</summary>
        public List<double> body;
        /// <summary>The long gun carried (in hand when `weapon` is 4, slung otherwise).</summary>
        public string lg;
        /// <summary>Holding a fire extinguisher.</summary>
        public bool? bottle;
    }

    public sealed partial class Who2
    {
        public Vec3 pos;
        public List<double> body;
        public List<double> ragdoll;
    }

    public sealed partial class DirectorPartnerCamsMoment
    {
        public SimEvent e;
        public double from;
        public double to;
        public double worth;
        public object on;
    }

    public static class DirectorPartnerCams
    {
        /// <summary>The cameras are compared this often (s).</summary>
        internal const double STEP_S = 0.25;

        /// <summary>An action is on show from this long before it to this long after it, a big one longer (they are still falling).</summary>
        internal const double LEAD_S = 2;

        internal const double TAIL_S = 3;

        internal const double BIG_TAIL_S = 4;

        /// <summary>What a cut costs, in seconds of a perfect picture: a slightly better view is not worth one.</summary>
        internal const double CUT_COST = 0.6;

        /// <summary>The viewer's own camera is worth this much extra a second: little while something happens, more when nothing does.</summary>
        internal const double OWN = 0.04;

        internal const double OWN_IDLE = 0.5;

        /// <summary>No shot from a partner is shorter than this.</summary>
        internal const double MIN_S = 2;

        internal static List<OfficerFrame> OfficersOf(TypesFrame f) =>
            new List<OfficerFrame> { f.officer, Js.Spread(f.others ?? new List<OfficerFrame>()) };

        internal static TypesFrame FrameNear(List<TypesFrame> frames, double t)
        {
            double lo = 0;
            double hi = frames.Count - 1;
            while (lo < hi)
            {
                var m = Js.Shr(lo + hi + 1, 1);
                if (frames[(int)m].t <= t) lo = m;
                else hi = m - 1;
            }
            return frames.At(lo);
        }

        /// <summary>The camera looks along (-sin yaw, -cos yaw) and up by `pitch`; past these two it is out of the picture.</summary>
        internal const double SIDE = 0.55;

        internal const double TALL = 0.62;

        /// <summary>
        /// How good officer `o`'s bodycam view of the point is, 0 to 1: looking at it, from a few metres
        /// away. Nothing for a camera lying on the ground or pointed the other way. With a height (`y`), looking
        /// over or under it counts as not looking.
        /// </summary>
        public static double ViewScore(IViewScoreO o, INoiseAt at)
        {
            if (o.lying == true || o.alive == false) return 0;
            var dx = at.x - o.pos.x;
            var dz = at.z - o.pos.z;
            var d = V8.Hypot(dx, dz);
            if (d < 0.6) return 0.3;
            var facing = (dx * -V8.Sin(o.yaw) + dz * -V8.Cos(o.yaw)) / d;
            if (facing < SIDE) return 0;
            if (at.y != null && Math.Abs(V8.Atan2(at.y.Value - o.pos.y - EYE, d) - o.pitch) > TALL) return 0;
            // Best from 2 to 8 metres; too close fills the frame with a shirt, too far shows a dot.
            var range = d < 2 ? d / 2 : d <= 8 ? 1 : Math.Max(0, 1 - (d - 8) / 14);
            return facing * range;
        }

        internal const double EYE = 1.35;

        /// <summary>Where somebody is in a recorded moment, chest high (where they lie, when they are down).</summary>
        internal static Vec3 WhereIs(IHordeShape rec, TypesFrame f, string id)
        {
            var n = Js.Num(id.SplitBy(":").At(1));
            var who = id == "driver"
                ? (IWho2)f.driver
                : Js.Re(@"^extra\d+$", "").IsMatch(id)
                    ? (IWho2)f.extras?.At(Js.Num(id.Slice(5)) - 1)
                    : id.Starts("officer:")
                        ? (IWho2)OfficersOf(f).At(n)
                        : id.Starts("medic:")
                            ? (IWho2)f.ems?.medics.First((m, i) => (m.i ?? i) == n)
                            : Raycast.WalkerIndex(id) >= 0
                                ? (IWho2)f.walkers?.At(Raycast.WalkerIndex(id))
                                : f.civilians?.At((rec.civilians ?? new List<IRecordingCivilians>()).FindIndex(
                                    c => c.id == id
                                ));
            if (who == null) return null;
            var b = who.body ?? who.ragdoll;
            return b != null
                ? new Vec3 {
                    x = b[(int)DirectorLimpBodies.HIPS],
                    y = b[(int)(DirectorLimpBodies.HIPS + 1)],
                    z = b[(int)(DirectorLimpBodies.HIPS + 2)],
                }
                : new Vec3(who.pos) { y = who.pos.y + 1 };
        }

        /// <summary>What there is to look at in an event: a person, or a spot. Nothing for one there is nothing to see of.</summary>
        internal static object SubjectOf(SimEvent e)
        {
            var suspect = Js.Truthy(e.si) ? $"extra{Js.Str(e.si)}" : "driver";
            switch (e.type)
            {
                case "shot":
                    if (((Hit)e.hit)?.kind == "civilian") return ((Hit)e.hit).id;
                    return e.critter == true
                        ? (object)(((Hit)e.hit)?.kind == "world" ? ((Hit)e.hit).p : null)
                        : suspect;
                case "taser":
                case "beanbag":
                    return e.critter == true ? (object)e.b : suspect;
                case "speak":
                    // The officer's own words need no picture of anybody.
                    return Js.Same(e.who, "driver")
                        ? suspect
                        : Js.Same(e.who, "civilian") ? e.civ : Js.Same(e.who, "medic") ? "medic:0" : null;
                case "punch":
                    return e.phase != "land"
                    || !Js.Truthy(e.hit)
                        ? null
                        : Js.Same(e.by, "driver") ? (string)e.from ?? suspect : e.target ?? suspect;
                case "officerFell":
                case "officerUp":
                case "officerHit":
                case "officerDown":
                    return $"officer:{Js.Str(e.oi ?? 0)}";
                case "splat":
                    return $"officer:{Js.Str(e.oi ?? 0)}";
                case "wiped":
                    return $"officer:{Js.Str(e.who)}";
                case "trip":
                    return e.phase == "hit" ? $"officer:{Js.Str(e.oi)}" : null;
                case "civilianHit":
                case "brawlHit":
                case "intervene":
                case "pulled":
                    return e.id;
                case "carHit":
                case "carThump":
                    return e.who;
                case "emsBoom":
                case "swarmBoom":
                    return e.at;
                case "carCrash":
                    return e.at;
                case "crash":
                case "rammed":
                    return e.pos;
                case "extinguisher":
                    return e.phase == "puff" ? e.b : null;
                case "heave":
                    return suspect;
                case "critterHit":
                case "k9Hit":
                    return e.p;
                case "spray":
                case "tased":
                case "takedown":
                case "cuffed":
                case "down":
                case "fall":
                case "getUp":
                case "reveal":
                case "reach":
                case "flee":
                case "escaped":
                case "grab":
                case "stab":
                case "caught":
                case "revived":
                    return suspect;
                default:
                    return null;
            }
        }

        /// <summary>What the clips do not rate, but a camera has to be on. The rest is worth what it is worth to a clip.</summary>
        internal static readonly Table<double?> WORTH = new Table<double?> {
            ["officerFell"] = 9,
            ["officerUp"] = 5,
            ["tased"] = 6,
            ["fall"] = 6,
            ["carThump"] = 8,
            ["crash"] = 8,
            ["rammed"] = 7,
            ["trip"] = 7,
            ["grab"] = 6,
            ["punch"] = 5,
            ["pulled"] = 4,
            ["intervene"] = 4,
            ["k9Hit"] = 5,
            ["getUp"] = 3,
            ["critterHit"] = 3,
            ["swarmBoom"] = 3,
            ["extinguisher"] = 3,
            ["heave"] = 4,
            ["speak"] = 2.5,
        };

        /// <summary>Better seen by the one who does it, and better seen by somebody else (theirs is full of a shirt).</summary>
        internal static readonly List<string> DOER = new List<string> {
            "shot",
            "taser",
            "beanbag",
            "spray",
            "reveal",
            "reach",
            "flee",
        };

        internal static readonly List<string> WATCHER = new List<string> {
            "takedown",
            "cuffed",
            "pulled",
            "punch",
            "grab",
        };

        internal const double NUDGE = 0.2;

        internal static List<DirectorPartnerCamsMoment> MomentsOf(List<SimEvent> events)
        {
            return events.FlatMap(
                e =>
                {
                    object on = SubjectOf(e);
                    var w = WORTH[e.type] ?? DirectorClip.Weight(e);
                    if (on == null || w <= 0) return new List<DirectorPartnerCamsMoment>();
                    if (e.type == "speak")
                        return new List<DirectorPartnerCamsMoment> {
                            new DirectorPartnerCamsMoment {
                                e = e,
                                on = on,
                                from = e.t - 0.5,
                                to = e.t + (e.dur ?? 2.2) + 0.4,
                                worth = w / 8,
                            },
                        };
                    return new List<DirectorPartnerCamsMoment> {
                        new DirectorPartnerCamsMoment {
                            e = e,
                            on = on,
                            from = e.t - LEAD_S,
                            to = e.t + (w >= 7 ? BIG_TAIL_S : TAIL_S),
                            worth = Math.Min(1, w / 8),
                        },
                    };
                }
            );
        }

        /// <summary>Right up against a wall, a door or a fridge: that is all there is in the picture, wherever the action is.</summary>
        internal static bool AgainstSomething(Func<Vec3, Vec3, bool> clear, Vec3 eye, OfficerFrame o)
        {
            const double near = 0.6;
            var shut = 0;
            foreach (var aside in new[] { -0.4, 0, 0.4 })
            {
                var flat = near * V8.Cos(o.pitch);
                var to = new Vec3 {
                    x = eye.x - V8.Sin(o.yaw + aside) * flat,
                    y = eye.y + V8.Sin(o.pitch) * near,
                    z = eye.z - V8.Cos(o.yaw + aside) * flat,
                };
                if (!clear(eye, to)) shut++;
            }
            return shut >= 2;
        }

        /// <summary>How well each officer's camera shows a moment, 0 to 1 (a little more with a nudge).</summary>
        internal static List<double> ScoresFor(IHordeShape rec, TypesFrame f, DirectorPartnerCamsMoment m, Level level)
        {
            var all = OfficersOf(f);
            var at = m.on is string ? WhereIs(rec, f, (string)m.on) : (Vec3)m.on;
            if (at == null) return all.ConvertAll(_1 => 0d);
            return all.Map(
                (o, i) =>
                {
                    if (Js.Same(m.on, $"officer:{Js.Str(i)}")) return 0d;
                    // With the goggles on, their footage is their drone's.
                    var drone = f.fpv != null
                    && f.fpv.phase != "open"
                    && FpvRules.FpvPilot(f.fpv, i)
                        ? FpvRules.FpvOf(f.fpv, i)
                        : null;
                    var s = drone != null
                        ? ViewScore(
                            new ViewScoreO {
                                pos = new Vec3(drone.pos) { y = drone.pos.y - EYE },
                                yaw = drone.yaw,
                                pitch = drone.pitch,
                                alive = true,
                            },
                            at
                        )
                        : ViewScore(o, at);
                    if (s <= 0) return 0d;
                    var eye = drone != null
                        ? drone.pos
                        : new Vec3(o.pos) {
                            y = o.pos.y + (o.seated == true ? 1.22 + (o.perch ?? 0) : o.crouch ? 0.92 : EYE),
                        };
                    var d = V8.Hypot(at.x - eye.x, at.z - eye.z);
                    if (level != null && drone == null && AgainstSomething((a, b) => SightRules.ClearAt(level, f, a, b), eye, o)) return 0d;
                    if (level != null && d > 0.6)
                    {
                        // Up to just in front of them: what they lie on or lean against does not hide them.
                        var k = 1 - Math.Min(0.5, 0.35 / d);
                        var to = new Vec3 {
                            x = eye.x + (at.x - eye.x) * k,
                            y = eye.y + (at.y - eye.y) * k,
                            z = eye.z + (at.z - eye.z) * k,
                        };
                        if (!SightRules.ClearAt(level, f, eye, to)
                            && !SightRules.ClearAt(level, f, eye, new Vec3(to) { y = to.y + 0.35 }))
                            return 0d;
                    }
                    // A partner's back in the middle of the picture.
                    var blocked = all.Some(
                        (b, j) =>
                        {
                            if (j == i || b.lying == true || Js.Same(m.on, $"officer:{Js.Str(j)}") || d < 0.6)
                                return false;
                            var along = ((b.pos.x - eye.x) * (at.x - eye.x) + (b.pos.z - eye.z) * (at.z - eye.z)) / d;
                            if (along < 0.2 || along > d - 0.5) return false;
                            var k = along / d;
                            return V8.Hypot(
                                b.pos.x - eye.x - (at.x - eye.x) * k,
                                b.pos.z - eye.z - (at.z - eye.z) * k
                            ) < 0.35;
                        }
                    );
                    if (blocked) s *= 0.4;
                    var doer = i == (m.e.oi ?? 0);
                    if (doer && DOER.Contains(m.e.type) && !(m.e.by != null && Js.Same(m.e.by, "driver"))) s += NUDGE;
                    if (!doer && WATCHER.Contains(m.e.type)) s += NUDGE;
                    return s;
                }
            );
        }

        /// <summary>
        /// Whose camera to show when, for each officer's own video: `[viewer][cut]`, in time order. Every quarter of
        /// a second the cameras are scored on the biggest thing going on that somebody can see; the cuts are then
        /// the line through those scores that shows the most for the fewest cuts.
        /// </summary>
        public static List<List<CamCut>> PartnerCuts(PartnerCutsRec rec, Level level = null)
        {
            var n = rec.officers?.Count ?? 1;
            if (n < 2 || rec.frames.Count == 0) return new List<List<CamCut>>();
            var moments = MomentsOf(rec.events).SortJs((a, b) => a.from - b.from);
            var steps = Math.Ceiling(rec.duration / STEP_S);
            var table = new List<List<double>>();
            double next = 0;
            var on = new List<DirectorPartnerCamsMoment>();
            for (int k = 0; k < steps; k++)
            {
                var t = (k + 0.5) * STEP_S;
                while (next < moments.Count && moments[(int)next].from <= t) on.Add(moments[(int)next++]);
                on = on.FindAll(m => m.to > t);
                var f = on.Count != 0 ? FrameNear(rec.frames, t) : null;
                double Now(DirectorPartnerCamsMoment m) =>
                    m.worth * (1 - 0.4 * (Math.Abs(t - m.e.t) / (m.to - m.from)));
                List<double> row = null;
                // Two or three things at once at most: the biggest one that anybody's camera has.
                foreach (var m in f != null
                    ? new List<DirectorPartnerCamsMoment>(on).SortJs((a, b) => Now(b) - Now(a)).Slice(0, 3)
                    : new List<DirectorPartnerCamsMoment>())
                {
                    var s = ScoresFor(rec, f, m, level);
                    if (!s.Exists(x => x > 0)) continue;
                    row = Js.Range<double>(n, (_, i) => (s.At(i) ?? 0) * Now(m));
                    break;
                }
                table.Add(row);
            }
            return Js.Range<List<CamCut>>(n, (_, own) => CutsFor(table, n, own, rec.duration));
        }

        internal static List<CamCut> CutsFor(List<List<double>> table, double n, double own, double duration)
        {
            // The best total up to here ending on each camera, and which camera came before.
            var total = Js.Range<double>(n, (_, i) => i == own ? 0 : -CUT_COST);
            var came = new List<List<double>>();
            foreach (var row in table.Each())
            {
                double top = 0;
                total.ForAll(
                    (x, i) =>
                    {
                        if (x > total[(int)top]) top = i;
                    }
                );
                var before = total.Map((x, i) => total[(int)top] - CUT_COST > x ? top : i);
                total = before.Map(
                    (b, i) => total[(int)b] - (b == i ? 0 : CUT_COST) + ((row?.At(i) ?? 0) + (i == own
                        ? (row != null ? OWN : OWN_IDLE)
                        : 0)) * STEP_S
                );
                came.Add(before);
            }
            var cam = own;
            total.ForAll(
                (x, i) =>
                {
                    if (x > total[(int)cam]) cam = i;
                }
            );
            var cams = new List<double>();
            for (int k = table.Count - 1; k >= 0; k--)
            {
                cams.Put(k, cam);
                cam = came[k][(int)cam];
            }
            var @out = new List<CamCut>();
            for (double k = 0; k < cams.Count; )
            {
                var j = k;
                while (j < cams.Count && cams.At(j) == cams.At(k)) j++;
                var cut = new CamCut { from = k * STEP_S, to = Math.Min(duration, j * STEP_S), cam = cams[(int)k] };
                var last = @out.FromEnd(1);
                // Too short to read: the picture stays where it was.
                if (last != null && cut.to - cut.from < MIN_S) last.to = cut.to;
                else if (last?.cam == cut.cam) last.to = cut.to;
                else @out.Add(cut);
                k = j;
            }
            return @out.FindAll(c => c.cam != own && c.to - c.from >= MIN_S);
        }

        /// <summary>Whose bodycam shows `t` in the video of the viewer whose own officer is `own`.</summary>
        public static double CamAt(List<List<CamCut>> cuts, double t, double own) =>
            cuts?.At(own)?.Find(c => t >= c.from && t < c.to)?.cam ?? own;
    }
}
