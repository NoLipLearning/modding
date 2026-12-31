// gestures.ts: the officer's arms doing things, seen from the chest camera.
using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using static PaidLeave.People.HandMath;

namespace PaidLeave.People
{
    /// One hand as it is in this picture.
    public sealed class HandPose
    {
        public string side;
        public double x, y, z;
        /// Which way the hand is turned, as a quaternion.
        public double[] q;
        /// The finger joints (POSE_N numbers).
        public double[] fingers;
        /// What is in this hand, or null.
        public string holds;
        public HandPose Clone() => (HandPose)MemberwiseClone();
    }

    public sealed class GestureOpts
    {
        /// A tool is in the right hand: right-hand gestures use the left, two-hand ones show only the left.
        public bool armed;
        /// When it started: no two are quite the same, but a call and its video agree.
        public double seed;
        /// At this fraction of the gesture instead of at `u` (proof pictures).
        public double? k;
    }

    /// A gesture is a few keys per hand, turned into a move with weight. `GestureLook` depends only on the time since the gesture
    /// started, so play and the incident video agree. A gesture never moves the camera. With a tool drawn, it uses the free left hand
    /// and the gun stays up; drawing mid-gesture cancels the right-hand one at once (the caller drops it).
    public static class Gestures
    {
        /// Where each number of a curve's row sits: the wrist's place, its turn (a quaternion), the fingers.
        const int DIR = 3, FING = 7, POSE_N = 25, WIDE = FING + POSE_N;

        sealed class Line
        {
            public string side, holds;
            public double from, until;
            public double[][] curve, m;
        }

        static Func<string, double[]> poses;
        static Dictionary<string, Line[]> lines;

        /// The finger joints of a named pose (POSE_N numbers). The hands say it; set it before asking for any look.
        public static Func<string, double[]> Poses { set { poses = value; lines = null; } }

        public static readonly string[] GESTURE_IDS = GestureKeys.IDS;

        /// The turn that points a hand's fingers along `d`'s first three numbers and its palm along the next three.
        static double[] Turned(double[] d)
        {
            // Fingers along y, palm along z.
            var l = Js.Or(V8.Hypot(d[0], d[1], d[2]), 1);
            double yx = d[0] / l, yy = d[1] / l, yz = d[2] / l;
            var t = d[3] * yx + d[4] * yy + d[5] * yz;
            double zx = d[3] - yx * t, zy = d[4] - yy * t, zz = d[5] - yz * t;
            var n = Js.Or(V8.Hypot(zx, zy, zz), 1);
            (zx, zy, zz) = (zx / n, zy / n, zz / n);
            double xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx;
            var q = new[]
            {
                Math.Sqrt(Math.Max(0, 1 + xx - yy - zz)) / 2,
                Math.Sqrt(Math.Max(0, 1 - xx + yy - zz)) / 2,
                Math.Sqrt(Math.Max(0, 1 - xx - yy + zz)) / 2,
                Math.Sqrt(Math.Max(0, 1 + xx + yy + zz)) / 2,
            };
            // The largest part is the safe one to take the signs from.
            var i = Array.IndexOf(q, Math.Max(Math.Max(q[0], q[1]), Math.Max(q[2], q[3])));
            if (i == 3)
            {
                q[0] = (yz - zy) / (4 * q[3]);
                q[1] = (zx - xz) / (4 * q[3]);
                q[2] = (xy - yx) / (4 * q[3]);
            }
            else if (i == 0)
            {
                q[1] = (yx + xy) / (4 * q[0]);
                q[2] = (zx + xz) / (4 * q[0]);
                q[3] = (yz - zy) / (4 * q[0]);
            }
            else if (i == 1)
            {
                q[0] = (yx + xy) / (4 * q[1]);
                q[2] = (zy + yz) / (4 * q[1]);
                q[3] = (zx - xz) / (4 * q[1]);
            }
            else
            {
                q[0] = (zx + xz) / (4 * q[2]);
                q[1] = (zy + yz) / (4 * q[2]);
                q[3] = (xy - yx) / (4 * q[2]);
            }
            return q;
        }

        static Dictionary<string, Line[]> Lines()
        {
            if (lines != null) return lines;
            var all = new Dictionary<string, Line[]>(StringComparer.Ordinal);
            foreach (var id in GESTURE_IDS)
            {
                var tracks = GestureKeys.G[id].tracks;
                var to = new Line[tracks.Length];
                for (var n = 0; n < tracks.Length; n++)
                {
                    var tr = tracks[n];
                    // Each turn is written the short way round from the one before it.
                    var was = new double[4];
                    var curve = new double[tr.keys.Length][];
                    for (var k = 0; k < tr.keys.Length; k++)
                    {
                        var key = tr.keys[k];
                        var (at, f, p) = (key.at, key.fingers, key.palm);
                        var q = Turned(new[] { f.x, f.y, f.z, p.x, p.y, p.z });
                        double sum = 0;
                        for (var i = 0; i < 4; i++) sum += q[i] * was[i];
                        double s = sum < 0 ? -1 : 1;
                        for (var i = 0; i < 4; i++) was[i] = q[i] * s;
                        var row = new double[1 + WIDE];
                        (row[0], row[1], row[2], row[3]) = (key.t, at.x, at.y, at.z);
                        Array.Copy(was, 0, row, 1 + DIR, 4);
                        Array.Copy(poses(key.pose), 0, row, 1 + FING, POSE_N);
                        curve[k] = row;
                    }
                    to[n] = new Line { side = tr.side, holds = tr.holds, from = tr.from, until = tr.until, curve = curve, m = Slopes(curve) };
                }
                all[id] = to;
            }
            return lines = all;
        }

        /// The settle after the last key, below the view.
        const double TAIL = 0.1;
        static readonly Dictionary<string, double> DUR = Durations();
        static Dictionary<string, double> Durations()
        {
            var to = new Dictionary<string, double>(StringComparer.Ordinal);
            foreach (var id in GestureKeys.IDS)
            {
                var last = double.NegativeInfinity;
                foreach (var tr in GestureKeys.G[id].tracks) last = Math.Max(last, tr.keys[tr.keys.Length - 1].t);
                to[id] = last + TAIL;
            }
            return to;
        }

        /// How long a gesture lasts, and the second it touches the thing or lands its point.
        public static double GestureDur(string g) => DUR[g];
        public static double GestureContact(string g) => GestureKeys.G[g].contact;
        /// Gestures that need the right hand (a drawn tool makes them use the left, mirrored).
        public static readonly HashSet<string> RIGHT_HANDED = new HashSet<string>
        {
            "doorPush",
            "doorPull",
            "rattle",
            "knock",
            "pickUp",
            "revive",
        };

        /// Arm, wrist and fingers each have their own weight; quick things (a knock, a slap) are tighter.
        static readonly Spring ARM = MakeSpring(4.6, 0.72);
        static readonly Spring WRIST = MakeSpring(4.2, 0.66);
        static readonly Spring FINGERS = MakeSpring(5.2, 0.8);
        static readonly Spring ARM_SNAP = MakeSpring(8, 0.78);
        static readonly Spring WRIST_SNAP = MakeSpring(7.5, 0.72);
        /// Seconds each finger is behind the arm: index, middle, ring, little, thumb.
        static readonly double[] LATE = { 0.03, 0.04, 0.052, 0.066, 0.026 };

        /// The keys were set for a longer arm than the bodycam likes: everything a little nearer the lens.
        const double NEAR = 0.9;

        /// The hands for gesture `g`, `u` seconds after it started.
        public static List<HandPose> GestureLook(string g, double u, GestureOpts opts = null)
        {
            var armed = opts?.armed ?? false;
            var seed = opts?.seed ?? 0;
            var k = opts?.k;
            var speed = Js.Truthy(seed) ? 0.95 + Roll(seed, 1) * 0.1 : 1;
            var t = k == null ? u * speed : k.Value * DUR[g];
            var @out = new List<HandPose>();
            if (t < 0 || t > DUR[g]) return @out;
            var snap = GestureKeys.G[g].snap;
            var row = new double[WIDE];
            var mirror = armed && RIGHT_HANDED.Contains(g);
            foreach (var line in Lines()[g])
            {
                if (armed && !mirror && line.side == "R") continue;
                var c = line.curve;
                var m = line.m;
                Array.Clear(row, 0, WIDE);
                Follow(c, m, t, snap ? ARM_SNAP : ARM, 0, 0, DIR, row);
                Follow(c, m, t, snap ? WRIST_SNAP : WRIST, snap ? 0.012 : 0.028, DIR, FING, row);
                for (var f = 0; f < 4; f++)
                {
                    Follow(c, m, t, FINGERS, LATE[f], FING + f * 3, FING + f * 3 + 3, row);
                    Follow(c, m, t, FINGERS, LATE[f], FING + 12 + f, FING + 13 + f, row);
                }
                Follow(c, m, t, FINGERS, LATE[4], FING + 16, WIDE, row);
                var side = mirror ? "L" : line.side;
                double flip = side == "L" ? -1 : 1;
                // Breathing, and nobody puts a hand in quite the same place twice.
                var drift = seed + t;
                double off0 = 0, off1 = 0;
                if (Js.Truthy(seed)) (off0, off1) = (Roll(seed, 2) - 0.5, Roll(seed, 3) - 0.5);
                var q = new[] { row[DIR], row[DIR + 1], row[DIR + 2], row[DIR + 3] };
                q[0] += V8.Sin(drift * 1.7 + 1) * 0.008;
                q[1] += V8.Sin(drift * 2.1) * 0.008;
                var l = Hypot4(q) * flip;
                var fingers = new double[POSE_N];
                Array.Copy(row, FING, fingers, 0, POSE_N);
                @out.Add(new HandPose
                {
                    side = side,
                    x = (row[0] + off0 * 0.022 + V8.Sin(drift * 1.9 + 2) * 0.0016) * flip,
                    y = row[1] * NEAR + off1 * 0.018 + V8.Sin(drift * 1.5) * 0.0026,
                    z = row[2] * NEAR,
                    // A left hand is a right one in a mirror.
                    q = new[] { q[0] / l * flip, q[1] / l, q[2] / l, q[3] / l * flip },
                    fingers = fingers,
                    holds = Js.Truthy(line.holds) && t >= line.from && t <= line.until ? line.holds : null,
                });
            }
            return @out;
        }

        static double Hypot4(double[] q) => V8.HypotOf(new List<double>(q));

        /// The cuffing hands, driven by the sim's own progress (0..1), with a little working jiggle.
        public static List<HandPose> CuffLook(double progress, double t)
        {
            if (progress <= 0) return new List<HandPose>();
            var j = V8.Sin(t * 11) * 0.006 + V8.Sin(t * 17.3) * 0.003;
            // The ratchet: the wrist rocks as each cuff goes on.
            var hands = GestureLook("cuff", 0, new GestureOpts { k = Math.Min(0.9, 0.24 + progress * 0.66) });
            foreach (var h in hands)
            {
                h.y = h.y + (h.side == "L" ? j * 0.5 : -j);
                h.z = h.z + (h.side == "L" ? 0 : j);
            }
            return hands;
        }

        /// Winding a dressing, from the sim's own bandage progress (0..1): one hand holds, the other goes round it.
        public static List<HandPose> BandageLook(double progress, double t)
        {
            if (progress <= 0) return new List<HandPose>();
            var a = t * 6;
            var hands = GestureLook("bandage", 0, new GestureOpts { k = 0.5 });
            foreach (var h in hands)
            {
                if (h.side == "L") h.y = h.y + V8.Sin(a) * 0.004;
                else
                {
                    h.x = h.x - 0.05 + V8.Cos(a) * 0.06;
                    h.y = h.y - 0.02 + V8.Sin(a) * 0.05;
                    h.z = h.z + V8.Sin(a + 1) * 0.03;
                }
            }
            return hands;
        }

        /// Seconds a hand takes to go over from one move into the next.
        public const double HAND_OVER_S = 0.2;
        /// `next`, `k` of the way (0..1) over from the hands `from` that were on screen when it began: a move cut short runs into the
        /// next one, or drops away, instead of vanishing.
        public static List<HandPose> BlendHands(IReadOnlyList<HandPose> from, IReadOnlyList<HandPose> next, double k)
        {
            if (k >= 1 || from.Count == 0) return new List<HandPose>(next);
            var e = k * k * (3 - 2 * k);
            double Mix(double a, double b) => a + (b - a) * e;
            var @out = new List<HandPose>();
            foreach (var n in next)
            {
                HandPose p = null;
                foreach (var h in from) if (h.side == n.side) { p = h; break; }
                if (p == null) { @out.Add(n); continue; }
                double sum = 0;
                for (var i = 0; i < p.q.Length; i++) sum += p.q[i] * n.q[i];
                double s = sum < 0 ? -1 : 1;
                var q = new double[n.q.Length];
                for (var i = 0; i < q.Length; i++) q[i] = Mix(p.q[i] * s, n.q[i]);
                var l = Js.Or(Hypot4(q), 1);
                for (var i = 0; i < q.Length; i++) q[i] = q[i] / l;
                var fingers = new double[n.fingers.Length];
                for (var i = 0; i < fingers.Length; i++) fingers[i] = Mix(p.fingers[i], n.fingers[i]);
                var to = n.Clone();
                to.x = Mix(p.x, n.x);
                to.y = Mix(p.y, n.y);
                to.z = Mix(p.z, n.z);
                to.q = q;
                to.fingers = fingers;
                @out.Add(to);
            }
            foreach (var p in from)
            {
                var kept = false;
                foreach (var n in next) if (n.side == p.side) { kept = true; break; }
                if (kept) continue;
                var dropped = p.Clone();
                dropped.y = p.y - 0.6 * k * k;
                @out.Add(dropped);
            }
            return @out;
        }

        /// The same thing said with a different hand now and then.
        static readonly Dictionary<string, string[]> VARIANTS = new Dictionary<string, string[]>
        {
            ["point"] = new[] { "point", "pointHip", "point" },
            ["stop"] = new[] { "stop", "stopBoth" },
            ["beckon"] = new[] { "beckon", "crook", "beckon" },
            ["shoo"] = new[] { "shoo", "pointAway", "shoo" },
            ["palm"] = new[] { "palm", "shrug", "palm", "palm" },
            ["wag"] = new[] { "wag", "watching" },
            ["chop"] = new[] { "chop", "chops", "chop" },
            ["dustOff"] = new[] { "dustOff", "thumbsUp" },
        };
        public static string Varied(string id, double t) =>
            VARIANTS.TryGetValue(id, out var v) ? v[(int)Math.Floor(Roll(t, 7) * v.Length)] : id;

        /// Nothing to do for a while: which small habit, if one is due (`quiet` seconds since the hands last moved).
        public static readonly string[] IDLES = { "watch", "gloves", "knuckles" };
        public static string IdleGesture(double quiet, double last) =>
            quiet > 28 + Roll(last, 11) * 25 ? IDLES[(int)Math.Floor(Roll(last, 12) * IDLES.Length)] : null;

        /// The gesture one of our own events shows, or null (orders and doors are handled where they happen).
        public static string EventGesture(SimEvent e)
        {
            switch (e.type)
            {
                case "k9":
                    return e.result == "pet" ? "pet" : null;
                case "ask":
                    return CommandGesture(e.id ?? "");
                case "search":
                    return "patdown";
                case "licenseRun":
                    return e.how == "radio" ? "radio" : "license";
                case "trunkOpened":
                    return "trunk";
                case "stripLaid":
                    return "spikeLay";
                case "stripTaken":
                    return "pickUp";
                case "carEnter":
                case "carExit":
                    return "doorPull";
                case "doorLocked":
                    return "rattle";
                case "mantle":
                    return "mantle";
                case "secured":
                    return "dustOff";
                // The medics are here: a wave to bring them over.
                case "emsArrived":
                    return "hello";
                case "roomCleared":
                    return "okay";
                case "beat":
                    if (e.hands != null) return e.hands;
                    if (e.@do == null) return null;
                    if (BEAT_HANDS.TryGetValue(e.@do, out var seen)) return seen;
                    return Array.IndexOf(GESTURE_IDS, e.@do) >= 0 ? e.@do : null;
                default:
                    return null;
            }
        }

        /// What a beat of a scene's line looks like from behind the bodycam. Nods don't show.
        static readonly Dictionary<string, string> BEAT_HANDS = new Dictionary<string, string>
        {
            ["point"] = "point",
            ["outThere"] = "pointAway",
            ["thumb"] = "thumbBack",
            ["palm"] = "palm",
            ["give"] = "handOut",
            ["wave"] = "shoo",
            ["stop"] = "stop",
            ["shrug"] = "shrug",
            ["fling"] = "fling",
            ["chop"] = "chop",
            ["chops"] = "chops",
            ["self"] = "self",
            ["slap"] = "slap",
            ["beckon"] = "beckon",
            ["write"] = "notebook",
            ["radio"] = "radio",
            ["paper"] = "ticket",
        };

        /// Which gesture an officer command shows (left hand while the gun is up), or null.
        public static string CommandGesture(string id) => OfficerActing.ORDER_HANDS.Has(id) ? OfficerActing.ORDER_HANDS[id] : null;

        /// Where the petting keys (`pet`) expect the spot between the K9's ears, from the lens.
        static readonly double[] PET_AT = { 0.1, -0.12, -0.6 };
        /// As far from the lens as the petting wrist goes: an arm is only so long.
        const double PET_FAR = 0.64;

        static double Ease(double x)
        {
            var c = Math.Max(0, Math.Min(1, x));
            return c * c * (3 - 2 * c);
        }

        /// The petting hand moved to where his head really is (`crown`, seen from the lens): he looks about, and so do you.
        public static List<HandPose> PetAt(IReadOnlyList<HandPose> hands, double u, Three.Vector3 crown)
        {
            var k = Ease(u / 0.6) * Ease((DUR["pet"] - u) / 0.5);
            var @out = new List<HandPose>(hands.Count);
            foreach (var h in hands)
            {
                double x = h.x + (crown.x - PET_AT[0]) * k,
                    y = h.y + (crown.y - PET_AT[1]) * k,
                    z = h.z + (crown.z - PET_AT[2]) * k;
                var far = V8.Hypot(x, y, z);
                var s = far > PET_FAR ? 1 + (PET_FAR / far - 1) * k : 1;
                var to = h.Clone();
                (to.x, to.y, to.z) = (x * s, y * s, z * s);
                @out.Add(to);
            }
            return @out;
        }
    }
}
