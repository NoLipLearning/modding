using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Items
{
    /// Hands stay outside the suit. The poses were made for a thin person, and the suit is as thick as a barrel: fingers came out of the front of a donut
    /// one by one (Eric, Jan 2: "hands are clipping through costumes"). Sleeves may go into the cloth, hands and cuffs may not.
    public static partial class Inflatable
    {
        sealed class ArmOut { public readonly Quaternion turn = new Quaternion(); public double bend; }

        /// How far from its middle line the skin of a suit is, all round and all the way up, with so much air in it. Eyes, beaks and sprinkles don't count.
        sealed class Girth
        {
            const int AROUND = 40, ROWS = 56;
            const double LOW = -0.6, ROW = 0.06;
            readonly float[] r = new float[AROUND * ROWS];
            public Girth(Shell s, double air)
            {
                var at = new Vector3[s.at.Count];
                for (var i = 0; i < at.Length; i++) at[i] = Trunk(s.at[i], air);
                const int cut = 4;
                for (var i = 0; i + 2 < s.skin; i += 3)
                {
                    Vector3 a = at[s.faces[i]], b = at[s.faces[i + 1]], c = at[s.faces[i + 2]];
                    for (var u = 0; u <= cut; u++)
                        for (var v = 0; v <= cut - u; v++)
                        {
                            double p = (double)u / cut, q = (double)v / cut, o = 1 - p - q;
                            double x = a.x * o + b.x * p + c.x * q, y = a.y * o + b.y * p + c.y * q, z = a.z * o + b.z * p + c.z * q;
                            int row = (int)Math.Round((y - LOW) / ROW), col = ((int)Math.Round(Math.Atan2(x, z) * AROUND / (Math.PI * 2)) + AROUND) % AROUND;
                            if (row >= 0 && row < ROWS) r[row * AROUND + col] = Math.Max(r[row * AROUND + col], (float)Math.Sqrt(x * x + z * z));
                        }
                }
                // A spot no corner fell on is like the ones beside it; then all of it a little smoother, or a hand would hop from seam to seam.
                for (var pass = 0; pass < 2; pass++)
                    for (var row = 0; row < ROWS; row++)
                    {
                        var was = new float[AROUND];
                        Array.Copy(r, row * AROUND, was, 0, AROUND);
                        for (var i = 0; i < AROUND; i++)
                        {
                            float l = was[(i + AROUND - 1) % AROUND], k = was[(i + 1) % AROUND], m = was[i];
                            r[row * AROUND + i] = pass == 0 ? (m > 0 ? m : Math.Max(l, k)) : Math.Max(m, (l + 2 * m + k) / 4);
                        }
                    }
            }
            double Row(int row, double turn)
            {
                if (row < 0 || row >= ROWS) return 0;
                int i = (int)Math.Floor(turn), a = ((i % AROUND) + AROUND) % AROUND, b = (a + 1) % AROUND;
                return r[row * AROUND + a] + (r[row * AROUND + b] - r[row * AROUND + a]) * (turn - i);
            }
            double Off(double x, double y, double z)
            {
                double turn = Math.Atan2(x, z) * AROUND / (Math.PI * 2), up = (y - LOW) / ROW;
                var j = (int)Math.Floor(up);
                double a = Row(j, turn), b = Row(j + 1, turn);
                return Math.Sqrt(x * x + z * z) - (a + (b - a) * (up - j));
            }
            /// How far outside the skin a spot is (negative inside), and the way out.
            public double Outside(Vector3 p, Vector3 way)
            {
                const double e = 0.02;
                var d = Off(p.x, p.y, p.z);
                way.Set(Off(p.x + e, p.y, p.z) - Off(p.x - e, p.y, p.z), Off(p.x, p.y + e, p.z) - Off(p.x, p.y - e, p.z), Off(p.x, p.y, p.z + e) - Off(p.x, p.y, p.z - e)).MultiplyScalar(0.5 / e);
                var steep = way.Length();
                if (steep < 1e-6) way.Set(0, 0, 1); else way.MultiplyScalar(1 / steep);
                return d / Math.Max(1, steep);
            }
        }
        static readonly Dictionary<(string, int), Girth> girths = new Dictionary<(string, int), Girth>();
        static Girth GirthOf(string kind, int step)
        {
            if (!girths.TryGetValue((kind, step), out var g)) girths[(kind, step)] = g = new Girth(ShellOf(kind, "~trunk"), (double)step / FULL);
            return g;
        }

        /// Along the hand from the wrist to the fingertips, and the cuff on the forearm: how far down, and how thick it is there.
        static readonly (double y, double r)[] HAND = { (-0.03, 0.06), (-0.1, 0.075), (-0.18, 0.07), (-0.26, 0.045) };
        static readonly (double y, double r) CUFF = (-0.19, 0.04);
        const int TRIES = 8;
        /// As fast as an arm goes round the belly (radians a second).
        const double ARM_SPEED = 14, ARM_BACK = 6;

        static readonly Matrix4 _in = new Matrix4();
        static readonly Vector3 _at = new Vector3(), _way = new Vector3(), _push = new Vector3(), _from = new Vector3(), _to = new Vector3();
        static readonly Quaternion _raw = new Quaternion(), _q = new Quaternion(), _best = new Quaternion();

        /// (Off only to see what it was like before.)
        public static bool HandsFree = true;
        /// After the pose, the air and the wobble of this picture.
        public static void ArmsOut(Carry carry, IReadOnlyList<PaidLeave.People.Arm> arms, double t)
        {
            Group g = null;
            Piece trunk = null;
            foreach (var w in carry.Worn) if (w.userData.TryGetValue(PIECE, out var o) && o is Piece { part: "trunk" } p) (g, trunk) = (w, p);
            if (!HandsFree || trunk == null || arms[0].sh.parent != g.parent) return;
            trunk.arms ??= new[] { new ArmOut(), new ArmOut() };
            var dt = t - trunk.armsAt;
            trunk.armsAt = t;
            var cut = !(dt >= 0 && dt < 0.4);
            var keep = cut ? 0 : Math.Exp(-ARM_BACK * dt);
            var girth = GirthOf(trunk.kind, Math.Max(0, trunk.step));
            g.UpdateMatrix();
            _in.Copy(g.matrix).Invert();
            for (var s = 0; s < 2; s++)
            {
                var (arm, own) = (arms[s], trunk.arms[s]);
                Object3D sh = arm.sh, el = arm.el, hand = arm.hand;
                if (!sh.visible || !el.visible) continue;
                double upper = -el.position.y, fore = -hand.position.y;
                _raw.Copy(sh.quaternion);
                var raw = el.rotation.x;
                // From where it went round last time, so that it stays on that side.
                sh.quaternion.Premultiply(_q.Identity().Slerp(own.turn, keep));
                el.rotation.x = Math.Min(0, raw + own.bend * keep);
                var least = double.PositiveInfinity;
                var bend = 0.0;
                hand.UpdateMatrix();
                for (var n = 0; n <= TRIES; n++)
                {
                    sh.UpdateMatrix();
                    el.UpdateMatrix();
                    double worst = 0.001, lever = 1;
                    void Test(double y, double r, bool onHand)
                    {
                        _at.Set(0, y, onHand ? 0.01 : 0);
                        var far = onHand ? fore - y : -y;
                        if (onHand) _at.ApplyMatrix4(hand.matrix);
                        _at.ApplyMatrix4(el.matrix).ApplyMatrix4(sh.matrix);
                        _to.Copy(_at);
                        var deep = r - girth.Outside(_at.ApplyMatrix4(_in), _way) * trunk.size;
                        if (deep <= worst) return;
                        (worst, lever) = (deep, far);
                        _from.Copy(_to).Sub(sh.position);
                        _push.Copy(_way).TransformDirection(g.matrix);
                    }
                    foreach (var (y, r) in HAND) Test(y, r, true);
                    Test(CUFF.y, CUFF.r, false);
                    var cost = worst + 0.01 * sh.quaternion.AngleTo(_raw);
                    if (cost < least) { least = cost; _best.Copy(sh.quaternion); bend = el.rotation.x; }
                    if (worst <= 0.001 || n == TRIES) break;
                    // That spot goes out by as much: the elbow opens or closes, the shoulder turns.
                    _to.Copy(_from).AddScaledVector(_push, Math.Min(0.16, worst + 0.004));
                    var reach = Math.Max(Math.Abs(upper - lever) + 0.02, Math.Min(upper + lever - 0.002, _to.Length()));
                    el.rotation.x = -Math.Acos(Math.Max(-1, Math.Min(1, (reach * reach - upper * upper - lever * lever) / (2 * upper * lever))));
                    el.UpdateMatrix();
                    _from.Set(0, -lever, 0).ApplyMatrix4(el.matrix).ApplyQuaternion(sh.quaternion).Normalize();
                    sh.quaternion.Premultiply(_q.SetFromUnitVectors(_from, _to.Normalize()));
                }
                _q.Copy(_best).Multiply(_to4.Copy(_raw).Invert());
                double most = cut ? double.PositiveInfinity : ARM_SPEED * dt, turn = own.turn.AngleTo(_q);
                own.turn.Slerp(_q, turn > most ? most / turn : 1);
                own.bend += Math.Max(-most, Math.Min(most, bend - raw - own.bend));
                sh.quaternion.Copy(_raw).Premultiply(own.turn);
                el.rotation.x = raw + own.bend;
            }
        }
        static readonly Quaternion _to4 = new Quaternion();
    }
}
