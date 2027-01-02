// From packages/sim/src/ragdoll/solver.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class RagdollSolver
    {
        internal const double GRAVITY = 9.8;

        internal const double GROUND_FRICTION = 0.35;

        internal const double BOX_FRICTION = 0.25;

        /// <summary>Max push-out per substep, so deep overlaps ease out instead of exploding.</summary>
        internal const double MAX_PUSH = 0.03;

        internal const double SLEEP_MOVE = 0.002;

        /// <summary>In cuffs: the arms keep pulling a little, so he counts as still sooner.</summary>
        internal const double SLEEP_MOVE_CUFFED = 0.006;

        /// <summary>And after a few seconds sooner still: one sat folded up and turned on the spot, once round in 12 s, for good.</summary>
        internal const double SLEEP_MOVE_CUFFED_LONG = 0.01;

        /// <summary>
        /// Lying on somebody: the two keep giving a little under each other, so they count as still sooner, and sooner
        /// again for every second it goes on (`PILE_TIRED`): a heap in the horde may not keep the solver busy for good.
        /// </summary>
        internal const double SLEEP_MOVE_PILED = 0.006;

        internal const double PILE_TIRED = 0.002;

        internal const double SLEEP_TIME = 0.5;

        /// <summary>
        /// Slower than this (m a tick) is not a fall or a roll any more. The joints can keep pushing a body along the
        /// ground at a crawl for good (a cuffed man on his side slid 12 cm a second), so that counts as rest, only slower.
        /// </summary>
        internal const double CREEP = 0.006;

        /// <summary>Muscle drive: how quickly a particle heads for its target (s), its top speed (m/s), and pull per substep.</summary>
        internal const double DRIVE_TAU = 0.18;

        internal const double DRIVE_MAX = 2.4;

        internal const double DRIVE_GAIN = 0.3;

        /// <summary>The parts of a stiff body that keep their shape; the arms only have their own joints locked.</summary>
        public static readonly List<double> RIGID = new List<double> {
            RagdollBody.P.head,
            RagdollBody.P.neck,
            RagdollBody.P.pelvis,
            RagdollBody.P.shoulderL,
            RagdollBody.P.shoulderR,
            RagdollBody.P.kneeL,
            RagdollBody.P.kneeR,
            RagdollBody.P.footL,
            RagdollBody.P.footR,
        };

        /// <summary>How much of the way back to its shape a stiff body goes each time: the rest is the shaking.</summary>
        internal const double HOLD = 0.3;

        /// <summary>
        /// Keeps a locked body in the shape it locked in (`shape`: where each of `RIGID` was, from their middle), turned
        /// whichever way it has fallen by now (`turn`, a quaternion, kept from one step to the next). Distances alone
        /// don't do it: a straight leg folds at the knee without any of them changing much. Shape matching after
        /// Müller et al.: it adds no push and no spin of its own, so it can't throw anybody anywhere.
        /// </summary>
        internal static void HoldShape(double[] pos, List<double> shape, List<double> turn)
        {
            var mid = new List<double> { 0, 0, 0 };
            foreach (var i in RIGID) for (int x = 0; x < 3; x++) mid[x] += pos[(int)(i * 3 + x)] / RIGID.Count;
            // Column k of `a`: the sum of where each part is times how far along axis k it started.
            var a = new List<double> { 0, 1, 2 }.ConvertAll(
                k => new List<double> { 0, 1, 2 }.ConvertAll(
                    x => RIGID.Reduce(
                        0d,
                        (sum, i, n) => sum + (pos[(int)(i * 3 + x)] - mid[(int)x]) * shape[(int)(n * 3 + k)]
                    )
                )
            );
            var r = Axes(turn);
            for (int n = 0; n < 3; n++)
            {
                var w = new List<double> { 0, 0, 0 };
                double along = 0;
                for (int k = 0; k < 3; k++)
                {
                    var u = r[k];
                    var v = a[k];
                    w[0] += u[1] * v[2] - u[2] * v[1];
                    w[1] += u[2] * v[0] - u[0] * v[2];
                    w[2] += u[0] * v[1] - u[1] * v[0];
                    along += u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
                }
                // A small turn by half of w: (w / 2, 1) times the old one, made one long again.
                var part1 = w.ConvertAll(v => v / (Math.Abs(along) + 1e-9) / 2);
                var x = part1[0];
                var y = part1[1];
                var z = part1[2];
                var qx = turn[0];
                var qy = turn[1];
                var qz = turn[2];
                var qw = turn[3];
                var q = new List<double> {
                    qx + x * qw + y * qz - z * qy,
                    qy + y * qw + z * qx - x * qz,
                    qz + z * qw + x * qy - y * qx,
                    qw - x * qx - y * qy - z * qz,
                };
                var l = V8.HypotOf(new List<double> { Js.Spread(q) });
                for (int j = 0; j < 4; j++) turn.Put(j, q[j] / l);
                r = Axes(turn);
            }
            RIGID.ForAll(
                (i, n) =>
                {
                    for (int x = 0; x < 3; x++)
                    {
                        var want = mid[x] + r[0][x] * shape[(int)(n * 3)] + r[1][x] * shape[(int)(n * 3 + 1)] + r[2][x] * shape[(int)(n * 3 + 2)];
                        pos[(int)(i * 3 + x)] += (want - pos[(int)(i * 3 + x)]) * HOLD;
                    }
                }
            );
        }

        /// <summary>Where a turn puts the three axes.</summary>
        internal static List<List<double>> Axes(List<double> q)
        {
            var X = q[0];
            var Y = q[1];
            var Z = q[2];
            var W = q[3];
            return new List<List<double>> {
                new List<double> { 1 - 2 * (Y * Y + Z * Z), 2 * (X * Y + W * Z), 2 * (X * Z - W * Y) },
                new List<double> { 2 * (X * Y - W * Z), 1 - 2 * (X * X + Z * Z), 2 * (Y * Z + W * X) },
                new List<double> { 2 * (X * Z + W * Y), 2 * (Y * Z - W * X), 1 - 2 * (X * X + Y * Y) },
            };
        }

        /// <summary>
        /// The joints as plain numbers, for everything below that is asked thousands of times a tick: a crowd that falls over
        /// together spent half of every tick in here (Jan 2). What comes out is the same to the last digit.
        /// </summary>
        const int N = (int)RagdollBody.PARTICLE_COUNT;

        const int HEAD = 0, NECK = 1, PELVIS = 2, ELBOW_L = 4, HAND_L = 5, ELBOW_R = 7, HAND_R = 8;

        const int HIP_L = 9, KNEE_L = 10, FOOT_L = 11, HIP_R = 12, KNEE_R = 13, FOOT_R = 14;

        /// <summary>`RagdollBody.CONSTRAINTS`, flat: the two joints, and what it asks of them.</summary>
        internal sealed class Joints
        {
            internal readonly int count;
            internal readonly int[] a, b;
            internal readonly bool[] tuck, limit, loosens, drives;
            internal readonly double[] min, max, driveMin;

            internal Joints(List<Constraint> all)
            {
                count = all.Count;
                (a, b) = (new int[count], new int[count]);
                (tuck, limit, loosens, drives) = (new bool[count], new bool[count], new bool[count], new bool[count]);
                (min, max, driveMin) = (new double[count], new double[count], new double[count]);
                for (int i = 0; i < count; i++)
                {
                    var c = all[i];
                    (a[i], b[i]) = ((int)c.a, (int)c.b);
                    (tuck[i], limit[i], loosens[i], drives[i]) = (c.kind == "tuck", c.kind == "limit", c.loosen != false, c.driveMin != null);
                    (min[i], max[i], driveMin[i]) = (c.min, c.max, c.driveMin ?? 0);
                }
            }
        }

        internal static readonly Joints JOINTS = new Joints(RagdollBody.CONSTRAINTS);

        /// <summary>Moves a and b toward `target` apart; `wa`/`wb` are inverse masses (grounded particles move less).</summary>
        internal static void SolveDistance(double[] pos, int a, int b, double target, double wa = 1, double wb = 1)
        {
            a *= 3;
            b *= 3;
            var dx = pos[b] - pos[a];
            var dy = pos[b + 1] - pos[a + 1];
            var dz = pos[b + 2] - pos[a + 2];
            Shorten(pos, a, b, dx, dy, dz, V8.Hypot(dx, dy, dz), target, wa, wb);
        }

        /// <summary>The same where the way from one to the other (`dx`, `dy`, `dz`, `d` long) is known already. `a` and `b`: where in `pos`.</summary>
        static void Shorten(double[] pos, int a, int b, double dx, double dy, double dz, double d, double target, double wa, double wb)
        {
            var w = wa + wb;
            if (d < 1e-9 || w <= 0) return;
            var k = (d - target) / d / w;
            pos[a] += dx * k * wa;
            pos[a + 1] += dy * k * wa;
            pos[a + 2] += dz * k * wa;
            pos[b] -= dx * k * wb;
            pos[b + 1] -= dy * k * wb;
            pos[b + 2] -= dz * k * wb;
        }

        /// <summary>Inverse mass for a particle: ones resting on the ground are 5× heavier so bones and floor agree.</summary>
        internal const double GROUNDED_WEIGHT = 0.2;

        /// <summary>How easily a joint is moved.</summary>
        static double Weight(byte[] contact, int i) => (contact[i] & 1) != 0 ? GROUNDED_WEIGHT : 1;

        internal static double ParticleGap(double[] pos, int a, int b) =>
            V8.Hypot(pos[b * 3] - pos[a * 3], pos[b * 3 + 1] - pos[a * 3 + 1], pos[b * 3 + 2] - pos[a * 3 + 2]);

        internal static void SolveConstraints(Ragdoll rd, bool stiff, byte[] contact, bool arms = true)
        {
            var pos = rd.pos;
            var loose = rd.style.limitLoose;
            var driven = rd.drive != null && rd.drive.strength > 0;
            var joints = JOINTS;
            var rest = rd.rest;
            var @ref = rd.@ref;
            var limp = rd.limp;
            for (int i = 0; i < joints.count; i++)
            {
                // A body locked rigid (tased) keeps whatever shape it had.
                if (stiff && joints.tuck[i]) continue;
                int ja = joints.a[i], jb = joints.b[i], a = ja * 3, b = jb * 3;
                var dx = pos[b] - pos[a];
                var dy = pos[b + 1] - pos[a + 1];
                var dz = pos[b + 2] - pos[a + 2];
                var d = V8.Hypot(dx, dy, dz);
                double to;
                if (joints.tuck[i])
                {
                    var most = joints.max[i] * @ref[i];
                    if (!(d > most)) continue;
                    to = d - (d - most) * RagdollBody.TUCK_PULL;
                }
                else if (!joints.limit[i] || stiff) to = rest[i];
                else
                {
                    var l = joints.loosens[i] ? loose : 0;
                    // A wounded limb hangs loose, but a leg still never folds past what a leg can do.
                    var hurt = joints.loosens[i] && limp != null && (ja < limp.Length && limp[ja] != 0 || jb < limp.Length && limp[jb] != 0);
                    var push = driven && joints.drives[i];
                    var lo = (hurt ? 0.08 : (push ? joints.driveMin[i] : joints.min[i]) * (1 - l)) * @ref[i];
                    if (d < lo) to = lo;
                    else
                    {
                        var hi = joints.max[i] * (push ? 1.2 : 1 + l * 0.25) * @ref[i];
                        if (!(d > hi)) continue;
                        to = hi;
                    }
                }
                Shorten(pos, a, b, dx, dy, dz, d, to, Weight(contact, ja), Weight(contact, jb));
            }
            if (stiff) return;
            LegHinges(rd, driven, contact);
            if (arms) ArmsOut(pos, rd.handsBehind, contact);
        }

        /// <summary>
        /// Hip limits in degrees from straight down along the body: how far a thigh may swing back, and
        /// forward while limp or while muscles drive it (getting up needs a deep bend).
        /// </summary>
        internal static readonly double HIP_BACK = 25 * Math.PI / 180;

        internal static readonly double HIP_FORWARD = 110 * Math.PI / 180;

        internal static readonly double HIP_FORWARD_DRIVEN = 130 * Math.PI / 180;

        static readonly double BACK_COS = V8.Cos(HIP_BACK), BACK_SIN = V8.Sin(HIP_BACK);

        static readonly double FORWARD_COS = V8.Cos(HIP_FORWARD), FORWARD_SIN = V8.Sin(HIP_FORWARD);

        static readonly double DRIVEN_COS = V8.Cos(HIP_FORWARD_DRIVEN), DRIVEN_SIN = V8.Sin(HIP_FORWARD_DRIVEN);

        /// <summary>A joint and how far it is moved: no lists, because a crowd of falling people asks for thousands a second.</summary>
        readonly struct Pull
        {
            internal readonly int i;
            internal readonly double x, y, z;

            internal Pull(int i, double x, double y, double z)
            {
                this.i = i;
                this.x = x;
                this.y = y;
                this.z = z;
            }

            internal double Share(byte[] contact) => Weight(contact, i) * (x * x + y * y + z * z);

            internal void Move(double[] pos, byte[] contact, double l)
            {
                var k = l * Weight(contact, i);
                var o = i * 3;
                pos[o] += x * k;
                pos[o + 1] += y * k;
                pos[o + 2] += z * k;
            }
        }

        /// <summary>
        /// `C &gt;= 0` for a value `C` that is linear in the particles: moves them by its gradients (PBD). Only asked where `C` is
        /// below 0: most of the time nothing is wrong, and then there is nothing to work out.
        /// </summary>
        static void SolvePlane(double[] pos, double c, in Pull p, in Pull q, byte[] contact)
        {
            var sum = p.Share(contact) + q.Share(contact);
            if (sum < 1e-12) return;
            var l = -c / sum;
            p.Move(pos, contact, l);
            q.Move(pos, contact, l);
        }

        static void SolvePlane(double[] pos, double c, in Pull p, in Pull q, in Pull r, byte[] contact)
        {
            var sum = p.Share(contact) + q.Share(contact) + r.Share(contact);
            if (sum < 1e-12) return;
            var l = -c / sum;
            p.Move(pos, contact, l);
            q.Move(pos, contact, l);
            r.Move(pos, contact, l);
        }

        static void SolvePlane(double[] pos, double c, in Pull p, in Pull q, in Pull r, in Pull s, byte[] contact)
        {
            var sum = p.Share(contact) + q.Share(contact) + r.Share(contact) + s.Share(contact);
            if (sum < 1e-12) return;
            var l = -c / sum;
            p.Move(pos, contact, l);
            q.Move(pos, contact, l);
            r.Move(pos, contact, l);
            s.Move(pos, contact, l);
        }

        /// <summary>
        /// Knees are hinges and hips have a front and a back. The distance limits above cannot tell which
        /// way a joint bends, so a falling leg used to bend its knee backwards and swing the thigh up behind
        /// the back: the legs folded over themselves (Eric, Dec 18). Here a knee may only bend forward and a
        /// thigh stays between HIP_BACK behind the body and HIP_FORWARD in front of it.
        /// </summary>
        internal static void LegHinges(Ragdoll rd, bool driven, byte[] contact)
        {
            var pos = rd.pos;
            // Body axes: X across the hips (right to left), Y up the spine, F out of the belly.
            var xx = pos[HIP_L * 3 + 0] - pos[HIP_R * 3 + 0];
            var xy = pos[HIP_L * 3 + 1] - pos[HIP_R * 3 + 1];
            var xz = pos[HIP_L * 3 + 2] - pos[HIP_R * 3 + 2];
            var yx = pos[NECK * 3 + 0] - pos[PELVIS * 3 + 0];
            var yy = pos[NECK * 3 + 1] - pos[PELVIS * 3 + 1];
            var yz = pos[NECK * 3 + 2] - pos[PELVIS * 3 + 2];
            var xl = V8.Hypot(xx, xy, xz);
            var yl = V8.Hypot(yx, yy, yz);
            if (xl < 1e-6 || yl < 1e-6) return;
            xx /= xl;
            xy /= xl;
            xz /= xl;
            yx /= yl;
            yy /= yl;
            yz /= yl;
            var fx = xy * yz - xz * yy;
            var fy = xz * yx - xx * yz;
            var fz = xx * yy - xy * yx;
            var fl = V8.Hypot(fx, fy, fz);
            if (fl < 1e-6) return;
            fx /= fl;
            fy /= fl;
            fz /= fl;
            // Plane normals through the hip: the thigh must have a non-negative part along each.
            // Back limit: n = F cos(b) - Y sin(b). Front limit: n = -(F cos(f) + Y sin(f)).
            double cb = BACK_COS, sb = BACK_SIN;
            var cf = driven ? DRIVEN_COS : FORWARD_COS;
            var sf = driven ? DRIVEN_SIN : FORWARD_SIN;
            var nb = (x: fx * cb - yx * sb, y: fy * cb - yy * sb, z: fz * cb - yz * sb);
            var nf = (x: -(fx * cf + yx * sf), y: -(fy * cf + yy * sf), z: -(fz * cf + yz * sf));
            for (var side = 0; side < 2; side++)
            {
                var hip = side == 0 ? HIP_L : HIP_R;
                var knee = side == 0 ? KNEE_L : KNEE_R;
                var foot = side == 0 ? FOOT_L : FOOT_R;
                int ho = hip * 3, ko = knee * 3, fo = foot * 3;
                for (var way = 0; way < 2; way++)
                {
                    var n = way == 0 ? nb : nf;
                    var c = (pos[ko] - pos[ho]) * n.x + (pos[ko + 1] - pos[ho + 1]) * n.y + (pos[ko + 2] - pos[ho + 2]) * n.z;
                    if (c < 0) SolvePlane(pos, c, new Pull(knee, n.x, n.y, n.z), new Pull(hip, -n.x, -n.y, -n.z), contact);
                }
                // Knee hinge: the knee sits on the front side of the hip-foot line. The side is d x X, with d
                // the hip-to-foot direction; the knee's offset from that line must not point the other way.
                var dx = pos[fo] - pos[ho];
                var dy = pos[fo + 1] - pos[ho + 1];
                var dz = pos[fo + 2] - pos[ho + 2];
                var dl = V8.Hypot(dx, dy, dz);
                if (dl < 1e-6) continue;
                var sx = dy * xz - dz * xy;
                var sy = dz * xx - dx * xz;
                var sz = dx * xy - dy * xx;
                var sl = V8.Hypot(sx, sy, sz);
                if (sl < 1e-6) continue;
                sx /= sl;
                sy /= sl;
                sz /= sl;
                var kx = pos[ko] - pos[ho];
                var ky = pos[ko + 1] - pos[ho + 1];
                var kz = pos[ko + 2] - pos[ho + 2];
                var t = Math.Min(1, Math.Max(0, (kx * dx + ky * dy + kz * dz) / (dl * dl)));
                var c1 = kx * sx + ky * sy + kz * sz;
                if (c1 < 0)
                    SolvePlane(
                        pos,
                        c1,
                        new Pull(knee, sx, sy, sz),
                        new Pull(hip, -sx * (1 - t), -sy * (1 - t), -sz * (1 - t)),
                        new Pull(foot, -sx * t, -sy * t, -sz * t),
                        contact
                    );
                // Knee twist (Dec 19): a bent knee points forward, give or take what a hip can turn
                // (KNEE_TWIST each way), never straight out to the side or in towards the other leg.
                // e is the sideways direction across the hip-foot line; |offset along e| <= tan * offset along c.
                var ux = dx / dl;
                var uy = dy / dl;
                var uz = dz / dl;
                var ex = uy * sz - uz * sy;
                var ey = uz * sx - ux * sz;
                var ez = ux * sy - uy * sx;
                var k2x = pos[ko] - pos[ho];
                var k2y = pos[ko + 1] - pos[ho + 1];
                var k2z = pos[ko + 2] - pos[ho + 2];
                var oe = k2x * ex + k2y * ey + k2z * ez;
                var oc = k2x * sx + k2y * sy + k2z * sz;
                double sg = oe >= 0 ? 1 : -1;
                var c2 = KNEE_TWIST_TAN * oc - sg * oe;
                if (c2 >= 0) continue;
                var gx = KNEE_TWIST_TAN * sx - sg * ex;
                var gy = KNEE_TWIST_TAN * sy - sg * ey;
                var gz = KNEE_TWIST_TAN * sz - sg * ez;
                SolvePlane(
                    pos,
                    c2,
                    new Pull(knee, gx, gy, gz),
                    new Pull(hip, -gx * (1 - t), -gy * (1 - t), -gz * (1 - t)),
                    new Pull(foot, -gx * t, -gy * t, -gz * t),
                    contact
                );
            }
            // The legs are solid to each other: a thigh or a shin never passes through the other leg's.
            SegmentsApart(pos, HIP_L, KNEE_L, HIP_R, KNEE_R, LEG_GAP, contact);
            SegmentsApart(pos, KNEE_L, FOOT_L, KNEE_R, FOOT_R, LEG_GAP, contact);
            SegmentsApart(pos, HIP_L, KNEE_L, KNEE_R, FOOT_R, LEG_GAP, contact);
            SegmentsApart(pos, KNEE_L, FOOT_L, HIP_R, KNEE_R, LEG_GAP, contact);
        }

        /// <summary>How close (m) the middle lines of the two legs may come: about two thick legs side by side, squeezed.</summary>
        internal static readonly double LEG_GAP = 0.13 * SkeletonRules.BODY_SCALE;

        /// <summary>
        /// Pushes two bones (a0-a1, b0-b1) apart where they come closer than `gap`, spread over their ends. With `trunk` the gap
        /// depends on the way it is measured: `across` the hips he is wider than he is deep.
        /// </summary>
        static void SegmentsApart(
            double[] pos,
            int a0,
            int a1,
            int b0,
            int b1,
            double gap,
            byte[] contact,
            double far = 1,
            double start = 0,
            bool trunk = false,
            double acrossX = 0,
            double acrossY = 0,
            double acrossZ = 0
        )
        {
            int oa = a0 * 3, oA = a1 * 3, ob = b0 * 3, oB = b1 * 3;
            double d1x = pos[oA] - pos[oa], d1y = pos[oA + 1] - pos[oa + 1], d1z = pos[oA + 2] - pos[oa + 2];
            double d2x = pos[oB] - pos[ob], d2y = pos[oB + 1] - pos[ob + 1], d2z = pos[oB + 2] - pos[ob + 2];
            double rx = pos[oa] - pos[ob], ry = pos[oa + 1] - pos[ob + 1], rz = pos[oa + 2] - pos[ob + 2];
            var aa = d1x * d1x + d1y * d1y + d1z * d1z;
            var ee = d2x * d2x + d2y * d2y + d2z * d2z;
            var f = d2x * rx + d2y * ry + d2z * rz;
            if (aa < 1e-9 || ee < 1e-9) return;
            var c = d1x * rx + d1y * ry + d1z * rz;
            var b = d1x * d2x + d1y * d2y + d1z * d2z;
            var den = aa * ee - b * b;
            // Closest points on the two segments (clamped), the usual way.
            var s = den > 1e-9 ? Math.Min(far, Math.Max(0, (b * f - c * ee) / den)) : 0;
            var t = (b * s + f) / ee;
            if (t < start)
            {
                t = start;
                s = Math.Min(far, Math.Max(0, (b * start - c) / aa));
            }
            else if (t > 1)
            {
                t = 1;
                s = Math.Min(far, Math.Max(0, (b - c) / aa));
            }
            var nx = rx + d1x * s - d2x * t;
            var ny = ry + d1y * s - d2y * t;
            var nz = rz + d1z * s - d2z * t;
            var dist = V8.Hypot(nx, ny, nz);
            if (dist < 1e-6) return;
            // (Nothing is ever kept further apart than `gap`, whichever way it lies.)
            if (dist >= gap * 1.001) return;
            var ux = nx / dist;
            var uy = ny / dist;
            var uz = nz / dist;
            var least = gap;
            if (trunk)
            {
                var side = ux * acrossX + uy * acrossY + uz * acrossZ;
                var wide = side / TRUNK_WIDE;
                least = 1 / Math.Sqrt(wide * wide + (1 - Math.Min(1, side * side)) / (TRUNK_DEEP * TRUNK_DEEP));
            }
            if (dist >= least) return;
            SolvePlane(
                pos,
                dist - least,
                new Pull(a0, ux * (1 - s), uy * (1 - s), uz * (1 - s)),
                new Pull(a1, ux * s, uy * s, uz * s),
                new Pull(b0, -ux * (1 - t), -uy * (1 - t), -uz * (1 - t)),
                new Pull(b1, -ux * t, -uy * t, -uz * t),
                contact
            );
        }

        /// <summary>How far (as a tangent) a bent knee may point to the side of straight ahead: about 40 degrees.</summary>
        internal static readonly double KNEE_TWIST_TAN = V8.Tan(40 * Math.PI / 180);

        /// <summary>Wrists chained together, about this far apart (m), and at most this far from the hips.</summary>
        internal static readonly double CUFF_GAP = 0.08 * SkeletonRules.BODY_SCALE;

        internal static readonly double CUFF_REACH = 0.29 * SkeletonRules.BODY_SCALE;

        /// <summary>How far behind the hips the hands are held (m).</summary>
        internal static readonly double CUFF_BEHIND = 0.19 * SkeletonRules.BODY_SCALE;

        /// <summary>Share of the slack taken up per solver pass, so the chain draws the wrists in instead of snapping.</summary>
        internal const double CUFF_TAKE = 0.1;

        /// <summary>An arm is brought round, not yanked: it takes this long (s) till the chain holds in earnest, from this share of it.</summary>
        internal const double CUFF_DRAW_S = 0.9;

        internal const double CUFF_FIRST = 0.01;

        /// <summary>
        /// Cuffed: the wrists are chained together and held in at the hips.
        ///
        /// Eric (Dec 18): every cuffed suspect spun without end. The old code dragged both hands toward a spot
        /// behind the back on every solver pass. Nothing pushed back, so each pass added speed and turned the body;
        /// lying on his back the spot was under the floor and could never be reached, so it never stopped. Now the
        /// cuffs only work in pairs, like a real chain (wrist to wrist, wrist to hips). A pair pulls both ends toward
        /// each other and can't push the whole body around, so the body comes to rest within a second.
        /// </summary>
        internal static void HandsBehind(Ragdoll rd)
        {
            var p = rd.pos;
            var take = CUFF_TAKE * Math.Min(1, CUFF_FIRST + V8.Pow((rd.behindFor ?? 0) / CUFF_DRAW_S, 3));
            var gap = ParticleGap(p, HAND_L, HAND_R);
            if (gap > CUFF_GAP)
                SolveDistance(p, HAND_L, HAND_R, gap - (gap - CUFF_GAP) * take);
            for (var h = HAND_L; h <= HAND_R; h += HAND_R - HAND_L)
            {
                var far = ParticleGap(p, h, PELVIS);
                if (far > CUFF_REACH) SolveDistance(p, h, PELVIS, far - (far - CUFF_REACH) * take);
                KeepBehind(p, h, take);
            }
        }

        /// <summary>
        /// A cuffed hand stays on the back side of the body, whichever way he fell. The hips and the neck make a flat
        /// sheet, and the push on the hand is shared out over those three at the very spot the hand is over, so it is
        /// an equal and opposite pair along one line: it can't move or spin the body as a whole.
        /// </summary>
        internal static void KeepBehind(double[] p, double hand, double take)
        {
            List<double> At(double i) => new List<double> { p[(int)(i * 3)], p[(int)(i * 3 + 1)], p[(int)(i * 3 + 2)] };
            var L = At(RagdollBody.P.hipL);
            var R = At(RagdollBody.P.hipR);
            var N = At(RagdollBody.P.neck);
            var H = At(hand);
            var u = new List<double> { 0, 1, 2 }.ConvertAll(k => L[(int)k] - R[(int)k]);
            var v = new List<double> { 0, 1, 2 }.ConvertAll(k => N[(int)k] - R[(int)k]);
            var d = new List<double> { 0, 1, 2 }.ConvertAll(k => H[(int)k] - R[(int)k]);
            // Out of the front of him: across the hips, then up the spine.
            var n = new List<double> {
                u[1] * v[2] - u[2] * v[1],
                u[2] * v[0] - u[0] * v[2],
                u[0] * v[1] - u[1] * v[0],
            };
            var l = V8.Hypot(n[0], n[1], n[2]);
            // On his back the ground holds them in place already, and pushing them into it would never come to rest.
            if (l < 1e-6 || n[1] / l > -0.2) return;
            double Dot(List<double> a, List<double> b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
            var front = Dot(d, n) / l + CUFF_BEHIND;
            if (front <= 0) return;
            var uu = Dot(u, u);
            var uv = Dot(u, v);
            var vv = Dot(v, v);
            var du = Dot(d, u);
            var dv = Dot(d, v);
            var wL = (vv * du - uv * dv) / (l * l);
            var wN = (uu * dv - uv * du) / (l * l);
            var wR = 1 - wL - wN;
            var push = front * take / (1 + wL * wL + wN * wN + wR * wR) / l;
            foreach (var item in new List<List<double>> {
                new List<double> { hand, -1 },
                new List<double> { RagdollBody.P.hipL, wL },
                new List<double> { RagdollBody.P.hipR, wR },
                new List<double> { RagdollBody.P.neck, wN },
            })
            {
                var i = item[0];
                var w = item[1];
                for (int k = 0; k < 3; k++) p[(int)(i * 3 + k)] += n[k] * push * w;
            }
        }

        static readonly double[] RADIUS = RagdollBody.PARTICLE_RADIUS.ToArray();

        static readonly double SHIN = SkeletonRules.RIG.shin * SkeletonRules.BODY_SCALE;

        /// <summary>How much room a part needs to the ground right now: a foot more when the shin above it lies down.</summary>
        internal static double Thick(double[] pos, int i)
        {
            var r = RADIUS[i];
            if (i != FOOT_L && i != FOOT_R) return r;
            var up = (pos[(i - 1) * 3 + 1] - pos[i * 3 + 1]) / SHIN;
            return r + RagdollBody.FOOT_LYING * (1 - Math.Min(1, Math.Max(0, up)));
        }

        /// <summary>
        /// The arms are solid to the head and the trunk, as the legs are to each other: a limp hand used to come to
        /// rest inside the skull and a forearm inside the chest. The fingers reach past the wrist, so the bone that is
        /// kept out does too. The trunk is wider than it is deep.
        /// </summary>
        internal static readonly double HEAD_GAP = 0.32 * SkeletonRules.BODY_SCALE;

        internal static readonly double TRUNK_WIDE = 0.3 * SkeletonRules.BODY_SCALE;

        internal static readonly double TRUNK_DEEP = 0.22 * SkeletonRules.BODY_SCALE;

        internal static void ArmsOut(double[] pos, bool cuffed, byte[] contact)
        {
            var x = pos[HIP_L * 3] - pos[HIP_R * 3];
            var y = pos[HIP_L * 3 + 1] - pos[HIP_R * 3 + 1];
            var z = pos[HIP_L * 3 + 2] - pos[HIP_R * 3 + 2];
            var l = Js.Or(V8.Hypot(x, y, z), 1);
            x /= l;
            y /= l;
            z /= l;
            for (var side = 0; side < 2; side++)
            {
                var elbow = side == 0 ? ELBOW_L : ELBOW_R;
                var hand = side == 0 ? HAND_L : HAND_R;
                SegmentsApart(pos, elbow, hand, NECK, HEAD, HEAD_GAP, contact, RagdollBody.FINGERS, 1);
                // In cuffs the chain has the arms, and hands that were in front must get past him to be behind.
                if (!cuffed)
                    SegmentsApart(pos, elbow, hand, NECK, PELVIS, TRUNK_WIDE, contact, RagdollBody.FINGERS, 0, true, x, y, z);
            }
        }

        /// <summary>The fingers lie on the ground, they don't go into it: the whole forearm turns up with them.</summary>
        internal static void HandsUp(double[] pos, byte[] contact, Func<double, double, double> ground = null)
        {
            for (var side = 0; side < 2; side++)
            {
                var elbow = side == 0 ? ELBOW_L : ELBOW_R;
                var hand = side == 0 ? HAND_L : HAND_R;
                int e = elbow * 3, h = hand * 3;
                var c = pos[e + 1] * (1 - RagdollBody.FINGERS) + pos[h + 1] * RagdollBody.FINGERS
                    - (ground != null
                        ? ground(
                            pos[e] * (1 - RagdollBody.FINGERS) + pos[h] * RagdollBody.FINGERS,
                            pos[e + 2] * (1 - RagdollBody.FINGERS) + pos[h + 2] * RagdollBody.FINGERS
                        )
                        : 0)
                    - RagdollBody.PALM;
                if (c < 0)
                    SolvePlane(pos, c, new Pull(elbow, 0, 1 - RagdollBody.FINGERS, 0), new Pull(hand, 0, RagdollBody.FINGERS, 0), contact);
            }
        }

        /// <summary>How deep the spot `wayOut` was asked about last is, by the way out it gave.</summary>
        internal static double depth = 0;

        internal static readonly double[] @out = new double[6];

        /// <summary>Further than this (m) is no way out but right through a wall.</summary>
        internal const double FAR_OUT = 0.9;

        /// <summary>
        /// The nearest way out of box `b` for a spot `r` thick (0-5: -x +x -y +y -z +z), or -1 if it is not in it.
        /// Not into the box next to it: a man felled in his diner booth was pushed out of the sofa into the table and
        /// back into the sofa, and stayed in both. He comes out over the top or at the side now.
        /// </summary>
        internal static int WayOut(List<Box> boxes, Box b, double r, double x, double y, double z, double[] hips = null)
        {
            var c = b.center;
            var h = b.half;
            // (Asked for every joint and every box round it, ten times over: most are nowhere near.)
            if (x <= c.x - h.x - r || z <= c.z - h.z - r) return -1;
            @out[0] = x - (c.x - h.x - r);
            @out[1] = c.x + h.x + r - x;
            if (@out[0] <= 0 || @out[1] <= 0) return -1;
            @out[4] = z - (c.z - h.z - r);
            @out[5] = c.z + h.z + r - z;
            if (@out[4] <= 0 || @out[5] <= 0) return -1;
            var under = c.y - h.y - r;
            @out[2] = y - under;
            @out[3] = c.y + h.y + r - y;
            if (@out[2] <= 0 || @out[3] <= 0) return -1;
            // Never the downward face of a box resting on the ground.
            if (under <= r + 1e-6) @out[2] = double.PositiveInfinity;
            if (Mayhem.On) Mayhem.OneSide(boxes, b, hips, x, z, @out);
            int first = -1;
            int m = -1;
            for (int k = 0; k < 6; k++) if (first < 0 || @out[k] < @out[first]) first = k;
            if (boxes.Count > 1 && Blocked(boxes, b, first, x, y, z))
                for (int k = 0; k < 6; k++)
                    if (@out[k] < (m < 0 ? FAR_OUT : @out[m]) && !Blocked(boxes, b, k, x, y, z)) m = k;
            if (m < 0) m = first;
            depth = @out[m];
            return m;
        }

        /// <summary>Whether way `m` out of `b` ends in the middle of another box.</summary>
        internal static bool Blocked(List<Box> boxes, Box b, int m, double x, double y, double z)
        {
            var by = m % 2 != 0 ? @out[m] : -@out[m];
            if (m < 2) x += by;
            else if (m < 4) y += by;
            else z += by;
            foreach (var o in boxes)
                if (o != b
                    && Math.Abs(x - o.center.x) < o.half.x
                    && Math.Abs(y - o.center.y) < o.half.y
                    && Math.Abs(z - o.center.z) < o.half.z)
                    return true;
            return false;
        }

        /// <summary>Moves a spot of flesh by `d` along axis `x`, by way of the two joints it hangs between. No speed.</summary>
        internal static void ShiftFlesh(Ragdoll rd, in Spot f, int x, double d)
        {
            var k = d / (f.wa * f.wa + f.wb * f.wb);
            int a = f.a * 3 + x, b = f.b * 3 + x;
            rd.pos[a] += k * f.wa;
            rd.pos[b] += k * f.wb;
            rd.prev[a] += k * f.wa;
            rd.prev[b] += k * f.wb;
        }

        /// <summary>`RagdollBody.FLESH`, flat.</summary>
        internal readonly struct Spot
        {
            internal readonly int a, b;
            internal readonly double wa, wb, r;

            internal Spot(Flesh f) => (a, b, wa, wb, r) = ((int)f.a, (int)f.b, f.wa, f.wb, f.r);
        }

        internal static readonly Spot[] SPOTS = RagdollBody.FLESH.ConvertAll(f => new Spot(f)).ToArray();

        /// <summary>
        /// The flesh between the joints is kept out of the boxes just as the joints are. It is paid out of the joints' own
        /// budgets, so together they never move faster than a joint alone.
        /// </summary>
        internal static void FleshOut(Ragdoll rd, List<Box> boxes, double[] budget, byte[] contact)
        {
            var pos = rd.pos;
            for (int n = 0; n < SPOTS.Length; n++)
            {
                ref readonly var f = ref SPOTS[n];
                var a = f.a * 3;
                var b = f.b * 3;
                for (int i = 0; i < boxes.Count; i++)
                {
                    var left = Math.Min(budget[f.a], budget[f.b]);
                    if (left <= 0) break;
                    var box = boxes[i];
                    var m = WayOut(
                        boxes,
                        box,
                        f.r,
                        pos[a] * f.wa + pos[b] * f.wb,
                        pos[a + 1] * f.wa + pos[b + 1] * f.wb,
                        pos[a + 2] * f.wa + pos[b + 2] * f.wb,
                        pos
                    );
                    // Half under a parked car, a thigh against its box walked the whole body in underneath, bit by bit.
                    if (m < 0 || box.tag == "car") continue;
                    var amount = Math.Min(depth, left);
                    budget[f.a] -= amount;
                    budget[f.b] -= amount;
                    ShiftFlesh(rd, f, m >> 1, m % 2 == 0 ? -amount : amount);
                    if (Mayhem.On)
                    {
                        Mayhem.Stopped(rd, a + (m >> 1), m % 2 == 0 ? -1 : 1, 0.5);
                        Mayhem.Stopped(rd, b + (m >> 1), m % 2 == 0 ? -1 : 1, 0.5);
                    }
                    contact[f.a] |= 2;
                    contact[f.b] |= 2;
                }
            }
        }

        /// <summary>Where a body is solid to another one: x, y, z and how thick, for every joint and the flesh between them.</summary>
        internal static double[] Lumps(Ragdoll rd, double[] @out)
        {
            var pos = rd.pos;
            for (int i = 0; i < N; i++)
            {
                for (int x = 0; x < 3; x++) @out[i * 4 + x] = pos[i * 3 + x];
                @out[i * 4 + 3] = RADIUS[i] * SQUASH;
            }
            for (int n = 0; n < SPOTS.Length; n++)
            {
                ref readonly var f = ref SPOTS[n];
                var o = (N + n) * 4;
                for (int x = 0; x < 3; x++) @out[o + x] = pos[f.a * 3 + x] * f.wa + pos[f.b * 3 + x] * f.wb;
                @out[o + 3] = f.r * SQUASH;
            }
            return @out;
        }

        internal static readonly int LUMPS = N + RagdollBody.FLESH.Count;

        /// <summary>Two people press into each other a little.</summary>
        internal const double SQUASH = 0.9;

        /// <summary>The most one lump is moved off somebody in a substep (m): they roll off each other, nobody is shot out.</summary>
        internal const double ROLL_OFF = 0.02;

        /// <summary>This deep in each other (m) they lie still: without it a pile never came to rest.</summary>
        internal const double SETTLED = 0.015;

        /// <summary>Two on the very same spot: the push leans up, so the one who is still falling comes to lie on top.</summary>
        internal const double LEAN_UP = 0.03;

        internal static readonly double[] mine = new double[LUMPS * 4];

        /// <summary>People lying on somebody lie on them, not in them. `others` stay put here: each moves on its own turn.</summary>
        internal static bool OffOthers(Ragdoll rd, List<double[]> others, byte[] contact)
        {
            var pos = rd.pos;
            var prev = rd.prev;
            var touching = false;
            foreach (var o in others.Each())
            {
                Lumps(rd, mine);
                for (int i = 0; i < LUMPS; i++)
                {
                    var x = mine[i * 4];
                    var y = mine[i * 4 + 1];
                    var z = mine[i * 4 + 2];
                    var r = mine[i * 4 + 3];
                    double deep = 0;
                    double nx = 0;
                    double ny = 0;
                    double nz = 0;
                    for (int k = 0; k < o.Length; k += 4)
                    {
                        var dx = x - o[k];
                        var dz = z - o[k + 2];
                        var least = r + o[k + 3];
                        if (dx > least || dx < -least || dz > least || dz < -least) continue;
                        var dy = y - o[k + 1];
                        var d = Math.Sqrt(dx * dx + dy * dy + dz * dz);
                        if (least - d <= deep) continue;
                        deep = least - d;
                        var up = dy + LEAN_UP;
                        var l = Js.Or(Math.Sqrt(dx * dx + up * up + dz * dz), 1);
                        nx = dx / l;
                        ny = up / l;
                        nz = dz / l;
                    }
                    if (deep <= 0) continue;
                    touching = true;
                    if (deep <= SETTLED) continue;
                    var by = Math.Min(deep - SETTLED, ROLL_OFF);
                    if (i < N)
                    {
                        pos[i * 3] += nx * by;
                        pos[i * 3 + 1] += ny * by;
                        pos[i * 3 + 2] += nz * by;
                        prev[i * 3] += nx * by;
                        prev[i * 3 + 1] += ny * by;
                        prev[i * 3 + 2] += nz * by;
                        contact[i] |= 2;
                    }
                    else
                    {
                        ref readonly var f = ref SPOTS[i - N];
                        ShiftFlesh(rd, f, 0, nx * by);
                        ShiftFlesh(rd, f, 1, ny * by);
                        ShiftFlesh(rd, f, 2, nz * by);
                        contact[f.a] |= 2;
                        contact[f.b] |= 2;
                    }
                }
            }
            return touching;
        }

        /// <summary>
        /// Pushes particles out of the ground, nearby boxes and the level bounds. Runs inside the
        /// constraint loop so bones and collisions settle together. Box push-out is budgeted per
        /// substep (`budget`), so deep overlaps ease out instead of exploding. Records contacts so
        /// friction and bounce are applied once per substep.
        /// </summary>
        internal static void Collide(
            Ragdoll rd,
            List<Box> boxes,
            IAabb bounds,
            double[] budget,
            byte[] contact,
            Func<double, double, double> ground = null
        )
        {
            var pos = rd.pos;
            double minX = bounds.minX, maxX = bounds.maxX, minZ = bounds.minZ, maxZ = bounds.maxZ;
            for (int i = 0; i < N; i++)
            {
                var r = Thick(pos, i);
                var o = i * 3;
                for (int n = 0; n < boxes.Count; n++)
                {
                    if (budget[i] <= 0) break;
                    var m = WayOut(boxes, boxes[n], r, pos[o], pos[o + 1], pos[o + 2], pos);
                    if (m < 0) continue;
                    var amount = Math.Min(depth, budget[i]);
                    budget[i] -= amount;
                    var shift = m % 2 == 0 ? -amount : amount;
                    // Move prev too: a push-out relocates the particle without giving it speed.
                    pos[o + (m >> 1)] += shift;
                    rd.prev[o + (m >> 1)] += shift;
                    if (Mayhem.On) Mayhem.Stopped(rd, o + (m >> 1), shift < 0 ? -1 : 1, 1);
                    contact[i] |= 2;
                }
                var floor = ground != null ? ground(pos[o], pos[o + 2]) + r : r;
                if (pos[o + 1] < floor)
                {
                    pos[o + 1] = floor;
                    contact[i] |= 1;
                }
                pos[o] = Math.Min(maxX - r, Math.Max(minX + r, pos[o]));
                pos[o + 2] = Math.Min(maxZ - r, Math.Max(minZ + r, pos[o + 2]));
            }
        }

        /// <summary>Friction on contacts; bounce off the ground. Once per substep.</summary>
        internal static void ContactResponse(Ragdoll rd, byte[] contact)
        {
            var pos = rd.pos;
            var prev = rd.prev;
            for (int i = 0; i < RagdollBody.PARTICLE_COUNT; i++)
            {
                double c = contact[i];
                if (!Js.Truthy(c)) continue;
                double o = i * 3;
                var f = Js.Truthy(Js.And32(c, 1)) ? GROUND_FRICTION : BOX_FRICTION;
                prev[(int)o] = pos[(int)o] - (pos[(int)o] - prev[(int)o]) * (1 - f);
                prev[(int)(o + 2)] = pos[(int)(o + 2)] - (pos[(int)(o + 2)] - prev[(int)(o + 2)]) * (1 - f);
                if (Js.Truthy(Js.And32(c, 1)))
                {
                    var vy = pos[(int)(o + 1)] - prev[(int)(o + 1)];
                    prev[(int)(o + 1)] = vy < 0 ? pos[(int)(o + 1)] + vy * rd.style.bounce : pos[(int)(o + 1)];
                }
                else
                {
                    prev[(int)(o + 1)] = pos[(int)(o + 1)] - (pos[(int)(o + 1)] - prev[(int)(o + 1)]) * (1 - (Mayhem.Flies(rd) ? 0.02 : f));
                }
            }
        }

        /// <summary>
        /// A pose has its soles on the road, but the joints of a limp body are balls that reach a little below it. Left
        /// to `collide`, the road shoves them out in one substep and the whole body hops a foot into the air. So a new
        /// body is set down on the road first, all of it at once, without giving it any speed.
        /// </summary>
        internal static void StandOn(Ragdoll rd, Func<double, double, double> ground = null)
        {
            rd.stood = true;
            var pos = rd.pos;
            var prev = rd.prev;
            var lastTick = rd.lastTick;
            double sunk = 0;
            for (int i = 0; i < RagdollBody.PARTICLE_COUNT; i++)
            {
                double o = i * 3;
                var floor = (ground != null ? ground(pos[(int)o], pos[(int)(o + 2)]) : 0) + Thick(pos, i);
                sunk = Math.Max(sunk, floor - pos[(int)(o + 1)]);
            }
            foreach (var a in new List<double[]> { pos, prev, lastTick })
                for (int o = 1; o < a.Length; o += 3) a[o] = a[o] + sunk;
        }

        /// <summary>The middle of the body, seen from above.</summary>
        internal static List<double> Middle(Ragdoll rd)
        {
            var x = 0d;
            var z = 0d;
            var n = (double)rd.pos.Length / 3;
            for (int o = 0; o < rd.pos.Length; o += 3)
            {
                x += rd.pos[o] / n;
                z += rd.pos[o + 2] / n;
            }
            return new List<double> { x, z };
        }

        /// <summary>Faster than this (m a tick) is no creeping: a car or a boot has him, and he goes where it sends him.</summary>
        internal const double SHOVED = 0.03;

        /// <summary>Nobody can creep along the ground on the pull of his own cuffed arms: his middle stays where it was.</summary>
        internal static void HoldPlace(Ragdoll rd, List<double> from)
        {
            var now = Middle(rd);
            if (V8.Hypot(now[0] - from[0], now[1] - from[1]) > SHOVED) return;
            for (int o = 0; o < rd.pos.Length; o += 3)
            {
                foreach (var item in new List<List<double>> { new List<double> { 0, 0 }, new List<double> { 2, 1 } })
                {
                    var k = item[0];
                    var i = item[1];
                    rd.pos[(int)(o + k)] -= now[(int)i] - from[(int)i];
                    rd.prev[(int)(o + k)] -= now[(int)i] - from[(int)i];
                }
            }
        }

        /// <summary>The boxes some part of the body could touch this tick: nothing goes further than `REACH` in one.</summary>
        internal const double REACH = 1;

        internal static List<Box> BoxesNear(double[] pos, List<Box> boxes)
        {
            if (boxes.Count == 0) return boxes;
            var x0 = double.PositiveInfinity;
            var x1 = -double.PositiveInfinity;
            var y0 = double.PositiveInfinity;
            var z0 = double.PositiveInfinity;
            var z1 = -double.PositiveInfinity;
            for (int o = 0; o < pos.Length; o += 3)
            {
                x0 = Math.Min(x0, pos[o]);
                x1 = Math.Max(x1, pos[o]);
                y0 = Math.Min(y0, pos[o + 1]);
                z0 = Math.Min(z0, pos[o + 2]);
                z1 = Math.Max(z1, pos[o + 2]);
            }
            return boxes.FindAll(
                arg => arg.center.x - arg.half.x < x1 + REACH
                && arg.center.x + arg.half.x > x0 - REACH
                && arg.center.z - arg.half.z < z1 + REACH
                && arg.center.z + arg.half.z > z0 - REACH
                && arg.center.y + arg.half.y > y0 - REACH
            );
        }

        /// <summary>Advances the ragdoll by one tick `dt` at sim time `t` (substeps, constraints, collisions, sleep).</summary>
        public static void StepRagdoll(
            Ragdoll rd,
            double dt,
            double t,
            List<Box> colliders,
            IAabb bounds,
            Rng _rng,
            Func<double, double, double> ground = null,
            List<CarSolid> cars = null,
            bool inPlace = false,
            List<Ragdoll> others = null
        )
        {
            others ??= new List<Ragdoll>();
            if (rd.sleeping) return;
            if (rd.stood != true) StandOn(rd, ground);
            if (rd.late != null && t >= rd.late.Value) RagdollTase.LastKick(rd);
            if (rd.onCar != null) rd.onCar++;
            var from = inPlace ? Middle(rd) : null;
            var pos = rd.pos;
            var prev = rd.prev;
            var style = rd.style;
            var h = dt / RagdollBody.SUBSTEPS;
            var boxes = Mayhem.Chairs(BoxesNear(pos, colliders));
            var stiff = t < rd.stiffUntil;
            var maxStep = style.maxSpeed * h;
            var drive = rd.drive != null && rd.drive.strength > 0 ? rd.drive : null;
            var pull = drive != null ? Math.Min(1, drive.strength) * DRIVE_GAIN : 0;
            var budget = new double[(int)RagdollBody.PARTICLE_COUNT];
            // Somebody pushing himself up isn't held down by who lies on him, and in cuffs he stays where he is.
            var beside = drive != null
            || inPlace
                ? new List<double[]>()
                : others.ConvertAll(o => Lumps(o, new double[LUMPS * 4]));
            var contact = new byte[(int)RagdollBody.PARTICLE_COUNT];
            var piled = false;
            for (int s = 0; s < RagdollBody.SUBSTEPS; s++)
            {
                for (int o = 0; o < pos.Length; o += 3)
                {
                    var vx = (pos[o] - prev[o]) * style.damping;
                    var vy = (pos[o + 1] - prev[o + 1]) * style.damping - GRAVITY * style.gravity * h * h;
                    var vz = (pos[o + 2] - prev[o + 2]) * style.damping;
                    if (drive != null && !Js.Truthy(rd.limp.At((double)o / 3)))
                    {
                        // Steer this substep's motion toward the muscles' target (capped, so it reads as effort).
                        var tg = drive.target;
                        var dx = (tg[o] - pos[o]) * h / DRIVE_TAU;
                        var dy = (tg[o + 1] - pos[o + 1]) * h / DRIVE_TAU;
                        var dz = (tg[o + 2] - pos[o + 2]) * h / DRIVE_TAU;
                        var dl = V8.Hypot(dx, dy, dz);
                        if (dl > DRIVE_MAX * h)
                        {
                            var k = DRIVE_MAX * h / dl;
                            dx *= k;
                            dy *= k;
                            dz *= k;
                        }
                        vx += (dx - vx) * pull;
                        vy += (dy - vy) * pull;
                        vz += (dz - vz) * pull;
                    }
                    var v = V8.Hypot(vx, vy, vz);
                    if (v > maxStep)
                    {
                        var k = maxStep / v;
                        vx *= k;
                        vy *= k;
                        vz *= k;
                    }
                    prev[o] = pos[o];
                    prev[o + 1] = pos[o + 1];
                    prev[o + 2] = pos[o + 2];
                    pos[o] += vx;
                    pos[o + 1] += vy;
                    pos[o + 2] += vz;
                }
                budget.Fill(Mayhem.On ? Mayhem.PUSH : MAX_PUSH);
                contact.Fill(0);
                // A rigid (tased) body needs more solver passes to hold its shape exactly while it falls.
                var iterations = stiff
                    ? RagdollBody.ITERATIONS * (rd.tased != null && RagdollTase.Landed(rd.tased, t) ? 2 : 4)
                    : RagdollBody.ITERATIONS;
                for (int it = 0; it < iterations; it++)
                {
                    SolveConstraints(rd, stiff, contact, (double)it % 2 > 0);
                    if (stiff && rd.tased?.shape != null && (double)it % 2 == 0)
                        HoldShape(pos, rd.tased.shape, rd.tased.turn);
                    if (rd.handsBehind) HandsBehind(rd);
                    if (beside.Count != 0 && (Mayhem.Apart ? it % 5 == 0 : it == 0 && (double)s % 2 == 0))
                        piled = OffOthers(rd, beside, contact)
                        || piled;
                    Collide(rd, boxes, bounds, budget, contact, ground);
                    if (boxes.Count != 0) FleshOut(rd, boxes, budget, contact);
                    if (Mayhem.On && boxes.Count != 0 && it % 2 == 1) Mayhem.BonesOut(rd, boxes, budget, contact);
                    if (!stiff) HandsUp(pos, contact, ground);
                }
                ContactResponse(rd, contact);
                if (Js.Truthy(cars?.Count)) RagdollCarSolid.MeetCars(rd, cars, s);
                // Constraints and collisions can also add speed; keep every particle under the style's cap.
                for (int o = 0; o < pos.Length; o += 3)
                {
                    var vx = pos[o] - prev[o];
                    var vy = pos[o + 1] - prev[o + 1];
                    var vz = pos[o + 2] - prev[o + 2];
                    var v = V8.Hypot(vx, vy, vz);
                    if (v > maxStep)
                    {
                        var k = maxStep / v;
                        prev[o] = pos[o] - vx * k;
                        prev[o + 1] = pos[o + 1] - vy * k;
                        prev[o + 2] = pos[o + 2] - vz * k;
                    }
                }
            }
            if (from != null) HoldPlace(rd, from);
            double moved = 0;
            for (int o = 0; o < pos.Length; o += 3)
                moved = Math.Max(
                    moved,
                    V8.Hypot(pos[o] - rd.lastTick[o], pos[o + 1] - rd.lastTick[o + 1], pos[o + 2] - rd.lastTick[o + 2])
                );
            rd.lastTick.Set(pos);
            rd.behindFor = rd.handsBehind ? (rd.behindFor ?? 0) + dt : 0;
            rd.pileTime = piled || rd.handsBehind ? (rd.pileTime ?? 0) + dt : 0;
            var still = piled
                ? SLEEP_MOVE_PILED + PILE_TIRED * rd.pileTime.Value
                : rd.handsBehind
                    ? Math.Min(SLEEP_MOVE_CUFFED + PILE_TIRED * rd.pileTime.Value, SLEEP_MOVE_CUFFED_LONG)
                    : SLEEP_MOVE;
            rd.calmTime = moved < Math.Max(still, CREEP)
            && !stiff
            && drive == null
            && !(rd.behindFor.Value > 0
            && rd.behindFor.Value < CUFF_DRAW_S)
                ? rd.calmTime + (moved < still ? dt : dt / 3)
                : 0;
            if (rd.calmTime >= SLEEP_TIME)
            {
                rd.sleeping = true;
                rd.settledOnce = true;
                if (piled) rd.piled = others.Count;
                else rd.piled = null;
                prev.Set(pos);
            }
        }
    }
}
