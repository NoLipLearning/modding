using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Items;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// One of the officer's hands as the chest camera sees it.
    public sealed class HandPose
    {
        /// `L` or `R`.
        public string side;
        public double x, y, z;
        /// Which way the hand is turned, as a quaternion.
        public double[] q;
        /// The finger joints (HandRig.cs, `POSE_N` numbers).
        public double[] fingers;
        /// What is in this hand.
        public string holds;
        internal HandPose At(double nx, double ny, double nz) => new HandPose { side = side, x = nx, y = ny, z = nz, q = q, fingers = fingers, holds = holds };
    }

    /// The officer's arms doing things, seen from the chest camera (render/gestures.ts). A gesture is a few keys per hand; HandMath.cs turns
    /// them into a move with weight, and HandRig.cs draws it with fingers that bend and an arm behind the wrist. `GestureLook` is a pure
    /// function of the time since the gesture started, so play and the incident video agree.
    ///
    /// A gesture never moves the camera. With a tool drawn, it uses the free left hand and the gun stays up; drawing mid-gesture cancels
    /// the right-hand one at once (the caller drops it).
    public static class PlayGestures
    {
        /// Where each number of a curve's row sits: the wrist's place, its turn (a quaternion), the fingers.
        const int DIR = 3, FING = 7, WIDE = FING + HandRig.POSE_N;
        sealed class Line
        {
            public string side, holds;
            public double from, until;
            public double[][] curve, m;
        }

        /// The turn that points a hand's fingers along `d`'s first three numbers and its palm along the next three.
        static double[] Turned(double[] d)
        {
            // Fingers along y, palm along z.
            var l = Or1(V8.Hypot(d[0], d[1], d[2]));
            double yx = d[0] / l, yy = d[1] / l, yz = d[2] / l;
            var t = d[3] * yx + d[4] * yy + d[5] * yz;
            double zx = d[3] - yx * t, zy = d[4] - yy * t, zz = d[5] - yz * t;
            var n = Or1(V8.Hypot(zx, zy, zz));
            (zx, zy, zz) = (zx / n, zy / n, zz / n);
            double xx = yy * zz - yz * zy, xy = yz * zx - yx * zz, xz = yx * zy - yy * zx;
            var q = new[]
            {
                Math.Sqrt(Math.Max(0, 1 + xx - yy - zz)) / 2, Math.Sqrt(Math.Max(0, 1 - xx + yy - zz)) / 2,
                Math.Sqrt(Math.Max(0, 1 - xx - yy + zz)) / 2, Math.Sqrt(Math.Max(0, 1 + xx + yy + zz)) / 2,
            };
            // The largest part is the safe one to take the signs from.
            var i = Array.IndexOf(q, q.Max());
            if (i == 3) (q[0], q[1], q[2]) = ((yz - zy) / (4 * q[3]), (zx - xz) / (4 * q[3]), (xy - yx) / (4 * q[3]));
            else if (i == 0) (q[1], q[2], q[3]) = ((yx + xy) / (4 * q[0]), (zx + xz) / (4 * q[0]), (yz - zy) / (4 * q[0]));
            else if (i == 1) (q[0], q[2], q[3]) = ((yx + xy) / (4 * q[1]), (zy + yz) / (4 * q[1]), (zx - xz) / (4 * q[1]));
            else (q[0], q[1], q[3]) = ((zx + xz) / (4 * q[2]), (zy + yz) / (4 * q[2]), (xy - yx) / (4 * q[2]));
            return q;
        }
        static double Or1(double x) => x == 0 ? 1 : x;
        static double Dot(double[] a, double[] b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];

        static readonly Dictionary<string, Line[]> LINES = PlayGestureKeys.G.Keys().ToDictionary(id => id, id => PlayGestureKeys.G[id].Tracks.Select(tr =>
        {
            // Each turn is written the short way round from the one before it.
            var was = new double[4];
            var curve = tr.Keys.Select(k =>
            {
                var q = Turned(k.Turn);
                var s = Dot(q, was) < 0 ? -1 : 1;
                was = q.Select(v => v * s).ToArray();
                return new[] { k.T }.Concat(k.At).Concat(was).Concat(HandPoses.POSES[k.Pose]).ToArray();
            }).ToArray();
            return new Line { side = tr.Side, holds = tr.Holds, from = tr.From, until = tr.Until, curve = curve, m = HandMath.Slopes(curve) };
        }).ToArray());
        /// The settle after the last key, below the view.
        const double TAIL = 0.1;
        static readonly Dictionary<string, double> DUR = LINES.ToDictionary(l => l.Key, l => l.Value.Max(x => x.curve[x.curve.Length - 1][0]) + TAIL);

        /// How long a gesture lasts, and the second it touches the thing or lands its point.
        public static double GestureDur(string g) => DUR[g];
        public static double GestureContact(string g) => PlayGestureKeys.G[g].Contact;
        /// Gestures that need the right hand (a drawn tool makes them use the left, mirrored).
        public static readonly HashSet<string> RIGHT_HANDED = new HashSet<string> { "doorPush", "doorPull", "rattle", "knock", "pickUp", "revive" };

        /// Arm, wrist and fingers each have their own weight; quick things (a knock, a slap) are tighter.
        static readonly HandMath.Spring ARM = HandMath.MakeSpring(4.6, 0.72), WRIST = HandMath.MakeSpring(4.2, 0.66), FINGERS = HandMath.MakeSpring(5.2, 0.8),
            ARM_SNAP = HandMath.MakeSpring(8, 0.78), WRIST_SNAP = HandMath.MakeSpring(7.5, 0.72);
        /// Seconds each finger is behind the arm: index, middle, ring, little, thumb.
        static readonly double[] LATE = { 0.03, 0.04, 0.052, 0.066, 0.026 };
        /// The keys were set for a longer arm than the bodycam likes: everything a little nearer the lens.
        const double NEAR = 0.9;
        static readonly double[] row = new double[WIDE];
        static readonly List<HandPose> None = new List<HandPose>();

        /// The hands for gesture `g`, `u` seconds after it started.
        /// `armed`: a tool is in the right hand: right-hand gestures use the left, two-hand ones show only the left.
        /// `seed`: when it started: no two are quite the same, but a call and its video agree.
        /// `at`: at this fraction of the gesture instead of at `u` (proof pictures).
        public static List<HandPose> GestureLook(string g, double u, bool armed = false, double seed = 0, double? at = null)
        {
            var speed = seed != 0 ? 0.95 + HandMath.Roll(seed, 1) * 0.1 : 1;
            var t = at == null ? u * speed : at.Value * DUR[g];
            if (t < 0 || t > DUR[g]) return None;
            var snap = PlayGestureKeys.G[g].Snap;
            var all = new List<HandPose>(2);
            var mirror = armed && RIGHT_HANDED.Contains(g);
            foreach (var line in LINES[g])
            {
                if (armed && !mirror && line.side == "R") continue;
                var (c, m) = (line.curve, line.m);
                Array.Clear(row, 0, WIDE);
                HandMath.Follow(c, m, t, snap ? ARM_SNAP : ARM, 0, 0, DIR, row);
                HandMath.Follow(c, m, t, snap ? WRIST_SNAP : WRIST, snap ? 0.012 : 0.028, DIR, FING, row);
                for (var f = 0; f < 4; f++)
                {
                    HandMath.Follow(c, m, t, FINGERS, LATE[f], FING + f * 3, FING + f * 3 + 3, row);
                    HandMath.Follow(c, m, t, FINGERS, LATE[f], FING + 12 + f, FING + 13 + f, row);
                }
                HandMath.Follow(c, m, t, FINGERS, LATE[4], FING + 16, WIDE, row);
                var side = mirror ? "L" : line.side;
                var flip = side == "L" ? -1 : 1;
                // Breathing, and nobody puts a hand in quite the same place twice.
                var drift = seed + t;
                double offX = seed != 0 ? HandMath.Roll(seed, 2) - 0.5 : 0, offY = seed != 0 ? HandMath.Roll(seed, 3) - 0.5 : 0;
                double q0 = row[DIR] + V8.Sin(drift * 1.7 + 1) * 0.008, q1 = row[DIR + 1] + V8.Sin(drift * 2.1) * 0.008, q2 = row[DIR + 2], q3 = row[DIR + 3];
                var l = Math.Sqrt(q0 * q0 + q1 * q1 + q2 * q2 + q3 * q3) * flip;
                var fingers = new double[HandRig.POSE_N];
                Array.Copy(row, FING, fingers, 0, HandRig.POSE_N);
                all.Add(new HandPose
                {
                    side = side, x = (row[0] + offX * 0.022 + V8.Sin(drift * 1.9 + 2) * 0.0016) * flip, y = row[1] * NEAR + offY * 0.018 + V8.Sin(drift * 1.5) * 0.0026,
                    z = row[2] * NEAR,
                    // A left hand is a right one in a mirror.
                    q = new[] { q0 / l * flip, q1 / l, q2 / l, q3 / l * flip }, fingers = fingers,
                    holds = line.holds != null && t >= line.from && t <= line.until ? line.holds : null,
                });
            }
            return all;
        }

        /// The cuffing hands, driven by the rules' own progress (0 to 1), with a little working jiggle.
        public static List<HandPose> CuffLook(double progress, double t)
        {
            if (progress <= 0) return None;
            var j = V8.Sin(t * 11) * 0.006 + V8.Sin(t * 17.3) * 0.003;
            // The ratchet: the wrist rocks as each cuff goes on.
            return GestureLook("cuff", 0, at: Math.Min(0.9, 0.24 + progress * 0.66))
                .ConvertAll(h => h.At(h.x, h.y + (h.side == "L" ? j * 0.5 : -j), h.z + (h.side == "L" ? 0 : j)));
        }

        /// Winding a dressing, from the rules' own bandage progress (0 to 1): one hand holds, the other goes round it.
        public static List<HandPose> BandageLook(double progress, double t)
        {
            if (progress <= 0) return None;
            var a = t * 6;
            return GestureLook("bandage", 0, at: 0.5).ConvertAll(h => h.side == "L" ? h.At(h.x, h.y + V8.Sin(a) * 0.004, h.z)
                : h.At(h.x - 0.05 + V8.Cos(a) * 0.06, h.y - 0.02 + V8.Sin(a) * 0.05, h.z + V8.Sin(a + 1) * 0.03));
        }

        /// Seconds a hand takes to go over from one move into the next.
        public const double HAND_OVER_S = 0.2;
        /// `next`, `k` of the way (0 to 1) over from the hands `from` that were on screen when it began: a move cut short runs into the next
        /// one, or drops away, instead of vanishing.
        public static List<HandPose> BlendHands(List<HandPose> from, List<HandPose> next, double k)
        {
            if (k >= 1 || from.Count == 0) return next;
            var e = k * k * (3 - 2 * k);
            double Mix(double a, double b) => a + (b - a) * e;
            var all = new List<HandPose>(2);
            foreach (var n in next)
            {
                var p = Side(from, n.side);
                if (p == null)
                {
                    all.Add(n);
                    continue;
                }
                var s = Dot(p.q, n.q) < 0 ? -1 : 1;
                var q = new double[4];
                for (var i = 0; i < 4; i++) q[i] = Mix(p.q[i] * s, n.q[i]);
                var l = Or1(Math.Sqrt(Dot(q, q)));
                for (var i = 0; i < 4; i++) q[i] /= l;
                var fingers = new double[n.fingers.Length];
                for (var i = 0; i < fingers.Length; i++) fingers[i] = Mix(p.fingers[i], n.fingers[i]);
                all.Add(new HandPose { side = n.side, x = Mix(p.x, n.x), y = Mix(p.y, n.y), z = Mix(p.z, n.z), q = q, fingers = fingers, holds = n.holds });
            }
            foreach (var p in from) if (Side(next, p.side) == null) all.Add(p.At(p.x, p.y - 0.6 * k * k, p.z));
            return all;
        }
        static HandPose Side(List<HandPose> all, string side)
        {
            foreach (var h in all) if (h.side == side) return h;
            return null;
        }

        /// The same thing said with a different hand now and then.
        static readonly Dictionary<string, string[]> VARIANTS = new Dictionary<string, string[]>
        {
            ["point"] = new[] { "point", "pointHip", "point" }, ["stop"] = new[] { "stop", "stopBoth" }, ["beckon"] = new[] { "beckon", "crook", "beckon" },
            ["shoo"] = new[] { "shoo", "pointAway", "shoo" }, ["palm"] = new[] { "palm", "shrug", "palm", "palm" }, ["wag"] = new[] { "wag", "watching" },
            ["chop"] = new[] { "chop", "chops", "chop" }, ["dustOff"] = new[] { "dustOff", "thumbsUp" },
        };
        public static string Varied(string id, double t) => VARIANTS.TryGetValue(id, out var v) ? v[(int)Math.Floor(HandMath.Roll(t, 7) * v.Length)] : id;

        /// Nothing to do for a while: which small habit, if one is due (`quiet` seconds since the hands last moved).
        public static readonly string[] IDLES = { "watch", "gloves", "knuckles" };
        public static string IdleGesture(double quiet, double last) =>
            quiet > 28 + HandMath.Roll(last, 11) * 25 ? IDLES[(int)Math.Floor(HandMath.Roll(last, 12) * IDLES.Length)] : null;

        /// The gesture one of our own events shows, if any (orders and doors are handled where they happen).
        public static string EventGesture(SimEvent e)
        {
            switch (e.type)
            {
                case "k9": return e.result == "pet" ? "pet" : null;
                case "ask": return CommandGesture(e.id ?? "");
                case "search": return "patdown";
                case "licenseRun": return e.how == "radio" ? "radio" : "license";
                case "trunkOpened": return "trunk";
                case "stripLaid": return "spikeLay";
                case "stripTaken": return "pickUp";
                case "carEnter":
                case "carExit": return "doorPull";
                case "doorLocked": return "rattle";
                case "mantle": return "mantle";
                case "secured": return "dustOff";
                // The medics are here: a wave to bring them over.
                case "emsArrived": return "hello";
                case "roomCleared": return "okay";
                case "beat":
                    return e.hands ?? (e.@do == null ? null : BEAT_HANDS.TryGetValue(e.@do, out var g) ? g : LINES.ContainsKey(e.@do) ? e.@do : null);
                default: return null;
            }
        }

        /// What a beat of a scene's line (the rules' beats.ts) looks like from behind the bodycam. Nods don't show.
        static readonly Dictionary<string, string> BEAT_HANDS = new Dictionary<string, string>
        {
            ["point"] = "point", ["outThere"] = "pointAway", ["thumb"] = "thumbBack", ["palm"] = "palm", ["give"] = "handOut", ["wave"] = "shoo", ["stop"] = "stop",
            ["shrug"] = "shrug", ["fling"] = "fling", ["chop"] = "chop", ["chops"] = "chops", ["self"] = "self", ["slap"] = "slap", ["beckon"] = "beckon",
            ["write"] = "notebook", ["radio"] = "radio", ["paper"] = "ticket",
        };

        /// Which gesture an officer's order shows (left hand while the gun is up).
        public static string CommandGesture(string id) => OfficerActing.ORDER_HANDS.Has(id) ? OfficerActing.ORDER_HANDS[id] : null;

        /// Where the petting keys (PlayGestureKeys.cs `pet`) expect the spot between the K9's ears, from the lens.
        const double PET_X = 0.1, PET_Y = -0.12, PET_Z = -0.6;
        /// As far from the lens as the petting wrist goes: an arm is only so long.
        const double PET_FAR = 0.64;
        /// The petting hand moved to where his head really is (seen from the lens): he looks about, and so do you.
        public static List<HandPose> PetAt(List<HandPose> hands, double u, double cx, double cy, double cz)
        {
            double Ease(double x)
            {
                var c = Math.Max(0, Math.Min(1, x));
                return c * c * (3 - 2 * c);
            }
            var k = Ease(u / 0.6) * Ease((DUR["pet"] - u) / 0.5);
            return hands.ConvertAll(h =>
            {
                double x = h.x + (cx - PET_X) * k, y = h.y + (cy - PET_Y) * k, z = h.z + (cz - PET_Z) * k;
                var far = V8.Hypot(x, y, z);
                var s = far > PET_FAR ? 1 + (PET_FAR / far - 1) * k : 1;
                return h.At(x * s, y * s, z * s);
            });
        }
    }
}
