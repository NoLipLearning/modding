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

        /// <summary>Moves a and b toward `target` apart; `wa`/`wb` are inverse masses (grounded particles move less).</summary>
        internal static void SolveDistance(
            double[] pos,
            double a,
            double b,
            double target,
            double wa = 1,
            double wb = 1
        )
        {
            var dx = pos[(int)(b * 3)] - pos[(int)(a * 3)];
            var dy = pos[(int)(b * 3 + 1)] - pos[(int)(a * 3 + 1)];
            var dz = pos[(int)(b * 3 + 2)] - pos[(int)(a * 3 + 2)];
            var d = V8.Hypot(dx, dy, dz);
            var w = wa + wb;
            if (d < 1e-9 || w <= 0) return;
            var k = (d - target) / d / w;
            pos[(int)(a * 3)] += dx * k * wa;
            pos[(int)(a * 3 + 1)] += dy * k * wa;
            pos[(int)(a * 3 + 2)] += dz * k * wa;
            pos[(int)(b * 3)] -= dx * k * wb;
            pos[(int)(b * 3 + 1)] -= dy * k * wb;
            pos[(int)(b * 3 + 2)] -= dz * k * wb;
        }

        /// <summary>Inverse mass for a particle: ones resting on the ground are 5× heavier so bones and floor agree.</summary>
        internal const double GROUNDED_WEIGHT = 0.2;

        internal static double ParticleGap(double[] pos, double a, double b) =>
            V8.Hypot(
                pos[(int)(b * 3)] - pos[(int)(a * 3)],
                pos[(int)(b * 3 + 1)] - pos[(int)(a * 3 + 1)],
                pos[(int)(b * 3 + 2)] - pos[(int)(a * 3 + 2)]
            );

        internal static void SolveConstraints(Ragdoll rd, bool stiff, byte[] contact, bool arms = true)
        {
            var pos = rd.pos;
            var loose = rd.style.limitLoose;
            var driven = rd.drive != null && rd.drive.strength > 0;
            double W(double i) => Js.Truthy(Js.And32(contact[(int)i], 1)) ? GROUNDED_WEIGHT : 1;
            for (int i = 0; i < RagdollBody.CONSTRAINTS.Count; i++)
            {
                var c = RagdollBody.CONSTRAINTS[i];
                if (c.kind == "tuck")
                {
                    // A body locked rigid (tased) keeps whatever shape it had.
                    if (stiff) continue;
                    var far = ParticleGap(pos, c.a, c.b);
                    var most = c.max * rd.@ref[i];
                    if (far > most)
                        SolveDistance(pos, c.a, c.b, far - (far - most) * RagdollBody.TUCK_PULL, W(c.a), W(c.b));
                    continue;
                }
                if (c.kind != "limit" || stiff)
                {
                    SolveDistance(pos, c.a, c.b, rd.rest[i], W(c.a), W(c.b));
                    continue;
                }
                var d = V8.Hypot(
                    pos[(int)(c.b * 3)] - pos[(int)(c.a * 3)],
                    pos[(int)(c.b * 3 + 1)] - pos[(int)(c.a * 3 + 1)],
                    pos[(int)(c.b * 3 + 2)] - pos[(int)(c.a * 3 + 2)]
                );
                var l = c.loosen == false ? 0 : loose;
                // A wounded limb hangs loose, but a leg still never folds past what a leg can do.
                var hurt = c.loosen != false ? (Js.Truthy(Js.Let(rd.limp.At(c.a), out var t1)) ? t1 : rd.limp.At(c.b)) : (double?)null;
                var min = driven && c.driveMin != null ? c.driveMin : c.min;
                var lo = (Js.Truthy(hurt) ? 0.08 : min.Value * (1 - l)) * rd.@ref[i];
                var hi = c.max * (driven && c.driveMin != null ? 1.2 : 1 + l * 0.25) * rd.@ref[i];
                if (d < lo) SolveDistance(pos, c.a, c.b, lo, W(c.a), W(c.b));
                else if (d > hi) SolveDistance(pos, c.a, c.b, hi, W(c.a), W(c.b));
            }
            if (stiff) return;
            LegHinges(rd, driven, W);
            if (arms) ArmsOut(pos, rd.handsBehind, W);
        }

        /// <summary>
        /// Hip limits in degrees from straight down along the body: how far a thigh may swing back, and
        /// forward while limp or while muscles drive it (getting up needs a deep bend).
        /// </summary>
        internal static readonly double HIP_BACK = 25 * Math.PI / 180;

        internal static readonly double HIP_FORWARD = 110 * Math.PI / 180;

        internal static readonly double HIP_FORWARD_DRIVEN = 130 * Math.PI / 180;

        /// <summary>A particle and how far it is moved: no lists, because a crowd of falling people asks for thousands a second.</summary>
        internal readonly struct Pull
        {
            internal readonly double i, x, y, z;

            internal Pull(double i, double x, double y, double z) => (this.i, this.x, this.y, this.z) = (i, x, y, z);
        }

        /// <summary>`C &gt;= 0` for a value `C` that is linear in the particles: moves them by its gradients (PBD).</summary>
        internal static void SolvePlane(double[] pos, double c, ReadOnlySpan<Pull> grads, Func<double, double> w)
        {
            if (c >= 0) return;
            double sum = 0;
            foreach (var item in grads)
            {
                var i = item.i;
                var gx = item.x;
                var gy = item.y;
                var gz = item.z;
                sum += w(i) * (gx * gx + gy * gy + gz * gz);
            }
            if (sum < 1e-12) return;
            var l = -c / sum;
            foreach (var item in grads)
            {
                var i = item.i;
                var gx = item.x;
                var gy = item.y;
                var gz = item.z;
                var k = l * w(i);
                pos[(int)(i * 3)] += gx * k;
                pos[(int)(i * 3 + 1)] += gy * k;
                pos[(int)(i * 3 + 2)] += gz * k;
            }
        }

        /// <summary>
        /// Knees are hinges and hips have a front and a back. The distance limits above cannot tell which
        /// way a joint bends, so a falling leg used to bend its knee backwards and swing the thigh up behind
        /// the back: the legs folded over themselves (Eric, Dec 18). Here a knee may only bend forward and a
        /// thigh stays between HIP_BACK behind the body and HIP_FORWARD in front of it.
        /// </summary>
        internal static void LegHinges(Ragdoll rd, bool driven, Func<double, double> w)
        {
            var pos = rd.pos;
            double G(double i, double k) => pos[(int)(i * 3 + k)];
            // Body axes: X across the hips (right to left), Y up the spine, F out of the belly.
            var xx = G(RagdollBody.P.hipL, 0) - G(RagdollBody.P.hipR, 0);
            var xy = G(RagdollBody.P.hipL, 1) - G(RagdollBody.P.hipR, 1);
            var xz = G(RagdollBody.P.hipL, 2) - G(RagdollBody.P.hipR, 2);
            var yx = G(RagdollBody.P.neck, 0) - G(RagdollBody.P.pelvis, 0);
            var yy = G(RagdollBody.P.neck, 1) - G(RagdollBody.P.pelvis, 1);
            var yz = G(RagdollBody.P.neck, 2) - G(RagdollBody.P.pelvis, 2);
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
            var forward = driven ? HIP_FORWARD_DRIVEN : HIP_FORWARD;
            // Plane normals through the hip: the thigh must have a non-negative part along each.
            // Back limit: n = F cos(b) - Y sin(b). Front limit: n = -(F cos(f) + Y sin(f)).
            var cb = V8.Cos(HIP_BACK);
            var sb = V8.Sin(HIP_BACK);
            var cf = V8.Cos(forward);
            var sf = V8.Sin(forward);
            var nb = (x: fx * cb - yx * sb, y: fy * cb - yy * sb, z: fz * cb - yz * sb);
            var nf = (x: -(fx * cf + yx * sf), y: -(fy * cf + yy * sf), z: -(fz * cf + yz * sf));
            for (var side = 0; side < 2; side++)
            {
                var hip = side == 0 ? RagdollBody.P.hipL : RagdollBody.P.hipR;
                var knee = side == 0 ? RagdollBody.P.kneeL : RagdollBody.P.kneeR;
                var foot = side == 0 ? RagdollBody.P.footL : RagdollBody.P.footR;
                for (var way = 0; way < 2; way++)
                {
                    var n = way == 0 ? nb : nf;
                    var c = (G(knee, 0) - G(hip, 0)) * n.x + (G(knee, 1) - G(
                        hip,
                        1
                    )) * n.y + (G(knee, 2) - G(hip, 2)) * n.z;
                    SolvePlane(
                        pos,
                        c,
                        stackalloc Pull[] {
                            new Pull(knee, n.x, n.y, n.z),
                            new Pull(hip, -n.x, -n.y, -n.z),
                        },
                        w
                    );
                }
                // Knee hinge: the knee sits on the front side of the hip-foot line. The side is d x X, with d
                // the hip-to-foot direction; the knee's offset from that line must not point the other way.
                var dx = G(foot, 0) - G(hip, 0);
                var dy = G(foot, 1) - G(hip, 1);
                var dz = G(foot, 2) - G(hip, 2);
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
                var kx = G(knee, 0) - G(hip, 0);
                var ky = G(knee, 1) - G(hip, 1);
                var kz = G(knee, 2) - G(hip, 2);
                var t = Math.Min(1, Math.Max(0, (kx * dx + ky * dy + kz * dz) / (dl * dl)));
                var c1 = kx * sx + ky * sy + kz * sz;
                SolvePlane(
                    pos,
                    c1,
                    stackalloc Pull[] {
                        new Pull(knee, sx, sy, sz),
                        new Pull(hip, -sx * (1 - t), -sy * (1 - t), -sz * (1 - t)),
                        new Pull(foot, -sx * t, -sy * t, -sz * t),
                    },
                    w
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
                var k2x = G(knee, 0) - G(hip, 0);
                var k2y = G(knee, 1) - G(hip, 1);
                var k2z = G(knee, 2) - G(hip, 2);
                var oe = k2x * ex + k2y * ey + k2z * ez;
                var oc = k2x * sx + k2y * sy + k2z * sz;
                double sg = oe >= 0 ? 1 : -1;
                var gx = KNEE_TWIST_TAN * sx - sg * ex;
                var gy = KNEE_TWIST_TAN * sy - sg * ey;
                var gz = KNEE_TWIST_TAN * sz - sg * ez;
                SolvePlane(
                    pos,
                    KNEE_TWIST_TAN * oc - sg * oe,
                    stackalloc Pull[] {
                        new Pull(knee, gx, gy, gz),
                        new Pull(hip, -gx * (1 - t), -gy * (1 - t), -gz * (1 - t)),
                        new Pull(foot, -gx * t, -gy * t, -gz * t),
                    },
                    w
                );
            }
            // The legs are solid to each other: a thigh or a shin never passes through the other leg's.
            foreach (var item in LEG_SEGMENTS.Each())
            {
                var a0 = item[0];
                var a1 = item[1];
                var b0 = item[2];
                var b1 = item[3];
                SegmentsApart(pos, a0, a1, b0, b1, LEG_GAP, w);
            }
        }

        /// <summary>How close (m) the middle lines of the two legs may come: about two thick legs side by side, squeezed.</summary>
        internal static readonly double LEG_GAP = 0.13 * SkeletonRules.BODY_SCALE;

        internal static readonly List<List<double>> LEG_SEGMENTS = new List<List<double>> {
            new List<double> { RagdollBody.P.hipL, RagdollBody.P.kneeL, RagdollBody.P.hipR, RagdollBody.P.kneeR },
            new List<double> { RagdollBody.P.kneeL, RagdollBody.P.footL, RagdollBody.P.kneeR, RagdollBody.P.footR },
            new List<double> { RagdollBody.P.hipL, RagdollBody.P.kneeL, RagdollBody.P.kneeR, RagdollBody.P.footR },
            new List<double> { RagdollBody.P.kneeL, RagdollBody.P.footL, RagdollBody.P.hipR, RagdollBody.P.kneeR },
        };

        /// <summary>Pushes two bones (a0-a1, b0-b1) apart where they come closer than `gap`, spread over their ends.</summary>
        internal static void SegmentsApart(
            double[] pos,
            double a0,
            double a1,
            double b0,
            double b1,
            object gap,
            Func<double, double> w,
            double far = 1,
            double start = 0
        )
        {
            double G(double i, double k) => pos[(int)(i * 3 + k)];
            var d1 = (x: G(a1, 0) - G(a0, 0), y: G(a1, 1) - G(a0, 1), z: G(a1, 2) - G(a0, 2));
            var d2 = (x: G(b1, 0) - G(b0, 0), y: G(b1, 1) - G(b0, 1), z: G(b1, 2) - G(b0, 2));
            var r = (x: G(a0, 0) - G(b0, 0), y: G(a0, 1) - G(b0, 1), z: G(a0, 2) - G(b0, 2));
            static double Dot((double x, double y, double z) u, (double x, double y, double z) v) => u.x * v.x + u.y * v.y + u.z * v.z;
            var aa = Dot(d1, d1);
            var ee = Dot(d2, d2);
            var f = Dot(d2, r);
            if (aa < 1e-9 || ee < 1e-9) return;
            var c = Dot(d1, r);
            var b = Dot(d1, d2);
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
            var nx = r.x + d1.x * s - d2.x * t;
            var ny = r.y + d1.y * s - d2.y * t;
            var nz = r.z + d1.z * s - d2.z * t;
            var dist = V8.Hypot(nx, ny, nz);
            if (dist < 1e-6) return;
            var ux = nx / dist;
            var uy = ny / dist;
            var uz = nz / dist;
            var least = gap is double ? (double)gap : ((Func<double, double, double, double>)gap)(ux, uy, uz);
            if (dist >= least) return;
            SolvePlane(
                pos,
                dist - least,
                stackalloc Pull[] {
                    new Pull(a0, ux * (1 - s), uy * (1 - s), uz * (1 - s)),
                    new Pull(a1, ux * s, uy * s, uz * s),
                    new Pull(b0, -ux * (1 - t), -uy * (1 - t), -uz * (1 - t)),
                    new Pull(b1, -ux * t, -uy * t, -uz * t),
                },
                w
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
            var gap = ParticleGap(p, RagdollBody.P.handL, RagdollBody.P.handR);
            if (gap > CUFF_GAP)
                SolveDistance(p, RagdollBody.P.handL, RagdollBody.P.handR, gap - (gap - CUFF_GAP) * take);
            foreach (var h in new List<double> { RagdollBody.P.handL, RagdollBody.P.handR })
            {
                var far = ParticleGap(p, h, RagdollBody.P.pelvis);
                if (far > CUFF_REACH) SolveDistance(p, h, RagdollBody.P.pelvis, far - (far - CUFF_REACH) * take);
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

        /// <summary>How much room a part needs to the ground right now: a foot more when the shin above it lies down.</summary>
        internal static double Thick(double[] pos, double i)
        {
            var r = RagdollBody.PARTICLE_RADIUS[(int)i];
            if (i != RagdollBody.P.footL && i != RagdollBody.P.footR) return r;
            var up = (pos[(int)((i - 1) * 3 + 1)] - pos[(int)(i * 3 + 1)]) / (SkeletonRules.RIG.shin * SkeletonRules.BODY_SCALE);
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

        internal static readonly List<List<double>> ARMS = new List<List<double>> {
            new List<double> { RagdollBody.P.elbowL, RagdollBody.P.handL },
            new List<double> { RagdollBody.P.elbowR, RagdollBody.P.handR },
        };

        internal static void ArmsOut(double[] pos, bool cuffed, Func<double, double> w)
        {
            double G(double i, double k) => pos[(int)(i * 3 + k)];
            var across = new List<double> { 0, 1, 2 }.ConvertAll(
                k => G(RagdollBody.P.hipL, k) - G(RagdollBody.P.hipR, k)
            );
            var l = Js.Or(V8.Hypot(across[0], across[1], across[2]), 1);
            across = across.ConvertAll(v => v / l);
            double Trunk(double x, double y, double z)
            {
                var side = x * across[0] + y * across[1] + z * across[2];
                return 1 / Math.Sqrt(
                    V8.Pow(side / TRUNK_WIDE, 2) + (1 - Math.Min(1, side * side)) / V8.Pow(TRUNK_DEEP, 2)
                );
            }
            foreach (var item in ARMS.Each())
            {
                var elbow = item[0];
                var hand = item[1];
                SegmentsApart(
                    pos,
                    elbow,
                    hand,
                    RagdollBody.P.neck,
                    RagdollBody.P.head,
                    HEAD_GAP,
                    w,
                    RagdollBody.FINGERS,
                    1
                );
                // In cuffs the chain has the arms, and hands that were in front must get past him to be behind.
                if (!cuffed)
                    SegmentsApart(
                        pos,
                        elbow,
                        hand,
                        RagdollBody.P.neck,
                        RagdollBody.P.pelvis,
                        (Func<double, double, double, double>)Trunk,
                        w,
                        RagdollBody.FINGERS
                    );
            }
        }

        /// <summary>The fingers lie on the ground, they don't go into it: the whole forearm turns up with them.</summary>
        internal static void HandsUp(double[] pos, Func<double, double> w, Func<double, double, double> ground = null)
        {
            foreach (var item in ARMS.Each())
            {
                var elbow = item[0];
                var hand = item[1];
                double At(double k) =>
                    pos[(int)(elbow * 3 + k)] * (1 - RagdollBody.FINGERS) + pos[(int)(hand * 3 + k)] * RagdollBody.FINGERS;
                var c = At(1) - (ground != null ? ground(At(0), At(2)) : 0) - RagdollBody.PALM;
                SolvePlane(
                    pos,
                    c,
                    stackalloc Pull[] {
                        new Pull(elbow, 0, 1 - RagdollBody.FINGERS, 0),
                        new Pull(hand, 0, RagdollBody.FINGERS, 0),
                    },
                    w
                );
            }
        }

        /// <summary>How deep the spot `wayOut` was asked about last is, by the way out it gave.</summary>
        internal static double depth = 0;

        internal static readonly List<double> @out = new List<double> { 0, 0, 0, 0, 0, 0 };

        /// <summary>Further than this (m) is no way out but right through a wall.</summary>
        internal const double FAR_OUT = 0.9;

        /// <summary>
        /// The nearest way out of box `b` for a spot `r` thick (0-5: -x +x -y +y -z +z), or -1 if it is not in it.
        /// Not into the box next to it: a man felled in his diner booth was pushed out of the sofa into the table and
        /// back into the sofa, and stayed in both. He comes out over the top or at the side now.
        /// </summary>
        internal static double WayOut(List<Box> boxes, Box b, double r, double x, double y, double z, double[] hips = null)
        {
            var c = b.center;
            var h = b.half;
            @out.Put(0, x - (c.x - h.x - r));
            @out.Put(1, c.x + h.x + r - x);
            if (@out[0] <= 0 || @out[1] <= 0) return -1;
            @out.Put(4, z - (c.z - h.z - r));
            @out.Put(5, c.z + h.z + r - z);
            if (@out[4] <= 0 || @out[5] <= 0) return -1;
            var under = c.y - h.y - r;
            @out.Put(2, y - under);
            @out.Put(3, c.y + h.y + r - y);
            if (@out[2] <= 0 || @out[3] <= 0) return -1;
            // Never the downward face of a box resting on the ground.
            if (under <= r + 1e-6) @out.Put(2, double.PositiveInfinity);
            if (Mayhem.On) Mayhem.OneSide(b, hips, x, z, @out);
            double first = -1;
            double m = -1;
            for (int k = 0; k < 6; k++) if (first < 0 || @out[k] < @out[(int)first]) first = k;
            if (boxes.Count > 1 && Blocked(boxes, b, first, x, y, z))
                for (int k = 0; k < 6; k++)
                    if (@out[k] < (m < 0 ? FAR_OUT : @out[(int)m]) && !Blocked(boxes, b, k, x, y, z)) m = k;
            if (m < 0) m = first;
            depth = @out[(int)m];
            return m;
        }

        /// <summary>Whether way `m` out of `b` ends in the middle of another box.</summary>
        internal static bool Blocked(List<Box> boxes, Box b, double m, double x, double y, double z)
        {
            var by = Js.Truthy(m % 2) ? @out[(int)m] : -@out[(int)m];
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
        internal static void ShiftFlesh(Ragdoll rd, Flesh f, double x, double d)
        {
            var k = d / (f.wa * f.wa + f.wb * f.wb);
            foreach (var a in new List<double[]> { rd.pos, rd.prev })
            {
                a[(int)(f.a * 3 + x)] += k * f.wa;
                a[(int)(f.b * 3 + x)] += k * f.wb;
            }
        }

        /// <summary>
        /// The flesh between the joints is kept out of the boxes just as the joints are. It is paid out of the joints' own
        /// budgets, so together they never move faster than a joint alone.
        /// </summary>
        internal static void FleshOut(Ragdoll rd, List<Box> boxes, double[] budget, byte[] contact)
        {
            var pos = rd.pos;
            foreach (var f in RagdollBody.FLESH.Each())
            {
                var a = f.a * 3;
                var b = f.b * 3;
                foreach (var box in boxes.Each())
                {
                    // Half under a parked car, a thigh against its box walked the whole body in underneath, bit by bit.
                    if (box.tag == "car") continue;
                    var left = Math.Min(budget[(int)f.a], budget[(int)f.b]);
                    if (left <= 0) break;
                    var m = WayOut(
                        boxes,
                        box,
                        f.r,
                        pos[(int)a] * f.wa + pos[(int)b] * f.wb,
                        pos[(int)(a + 1)] * f.wa + pos[(int)(b + 1)] * f.wb,
                        pos[(int)(a + 2)] * f.wa + pos[(int)(b + 2)] * f.wb,
                        pos
                    );
                    if (m < 0) continue;
                    var amount = Math.Min(depth, left);
                    budget[(int)f.a] -= amount;
                    budget[(int)f.b] -= amount;
                    ShiftFlesh(rd, f, Js.Shr(m, 1), m % 2 == 0 ? -amount : amount);
                    if (Mayhem.On)
                        foreach (var j in new[] { (int)a, (int)b }) Mayhem.Stopped(rd, j + (int)Js.Shr(m, 1), m % 2 == 0 ? -1 : 1, 0.5);
                    contact[(int)f.a] = (byte)Js.Or32(contact[(int)f.a], 2);
                    contact[(int)f.b] = (byte)Js.Or32(contact[(int)f.b], 2);
                }
            }
        }

        /// <summary>Where a body is solid to another one: x, y, z and how thick, for every joint and the flesh between them.</summary>
        internal static double[] Lumps(Ragdoll rd, double[] @out)
        {
            var pos = rd.pos;
            for (int i = 0; i < RagdollBody.PARTICLE_COUNT; i++)
            {
                for (int x = 0; x < 3; x++) @out[i * 4 + x] = pos[i * 3 + x];
                @out[i * 4 + 3] = RagdollBody.PARTICLE_RADIUS[i] * SQUASH;
            }
            RagdollBody.FLESH.ForAll(
                (f, n) =>
                {
                    var o = (RagdollBody.PARTICLE_COUNT + n) * 4;
                    for (int x = 0; x < 3; x++)
                        @out[(int)(o + x)] = pos[(int)(f.a * 3 + x)] * f.wa + pos[(int)(f.b * 3 + x)] * f.wb;
                    @out[(int)(o + 3)] = f.r * SQUASH;
                }
            );
            return @out;
        }

        internal static readonly double LUMPS = RagdollBody.PARTICLE_COUNT + RagdollBody.FLESH.Count;

        /// <summary>Two people press into each other a little.</summary>
        internal const double SQUASH = 0.9;

        /// <summary>The most one lump is moved off somebody in a substep (m): they roll off each other, nobody is shot out.</summary>
        internal const double ROLL_OFF = 0.02;

        /// <summary>This deep in each other (m) they lie still: without it a pile never came to rest.</summary>
        internal const double SETTLED = 0.015;

        /// <summary>Two on the very same spot: the push leans up, so the one who is still falling comes to lie on top.</summary>
        internal const double LEAN_UP = 0.03;

        internal static readonly double[] mine = new double[(int)(LUMPS * 4)];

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
                    if (i < RagdollBody.PARTICLE_COUNT)
                    {
                        foreach (var a in new List<double[]> { pos, prev })
                        {
                            a[i * 3] += nx * by;
                            a[i * 3 + 1] += ny * by;
                            a[i * 3 + 2] += nz * by;
                        }
                        contact[i] = (byte)Js.Or32(contact[i], 2);
                    }
                    else
                    {
                        var f = RagdollBody.FLESH[(int)(i - RagdollBody.PARTICLE_COUNT)];
                        ShiftFlesh(rd, f, 0, nx * by);
                        ShiftFlesh(rd, f, 1, ny * by);
                        ShiftFlesh(rd, f, 2, nz * by);
                        contact[(int)f.a] = (byte)Js.Or32(contact[(int)f.a], 2);
                        contact[(int)f.b] = (byte)Js.Or32(contact[(int)f.b], 2);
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
            for (int i = 0; i < RagdollBody.PARTICLE_COUNT; i++)
            {
                var r = Thick(pos, i);
                double o = i * 3;
                foreach (var b in boxes.Each())
                {
                    if (budget[i] <= 0) break;
                    var m = WayOut(boxes, b, r, pos[(int)o], pos[(int)(o + 1)], pos[(int)(o + 2)], pos);
                    if (m < 0) continue;
                    var amount = Math.Min(depth, budget[i]);
                    budget[i] -= amount;
                    var shift = m % 2 == 0 ? -amount : amount;
                    // Move prev too: a push-out relocates the particle without giving it speed.
                    pos[(int)(o + Js.Shr(m, 1))] += shift;
                    rd.prev[(int)(o + Js.Shr(m, 1))] += shift;
                    if (Mayhem.On) Mayhem.Stopped(rd, (int)(o + Js.Shr(m, 1)), shift < 0 ? -1 : 1, 1);
                    contact[i] = (byte)Js.Or32(contact[i], 2);
                }
                var floor = ground != null ? ground(pos[(int)o], pos[(int)(o + 2)]) + r : r;
                if (pos[(int)(o + 1)] < floor)
                {
                    pos[(int)(o + 1)] = floor;
                    contact[i] = (byte)Js.Or32(contact[i], 1);
                }
                pos[(int)o] = Math.Min(bounds.maxX - r, Math.Max(bounds.minX + r, pos[(int)o]));
                pos[(int)(o + 2)] = Math.Min(bounds.maxZ - r, Math.Max(bounds.minZ + r, pos[(int)(o + 2)]));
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
                : others.ConvertAll(o => Lumps(o, new double[(int)(LUMPS * 4)]));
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
                budget.Fill(Mayhem.Flies(rd) ? Mayhem.PUSH : MAX_PUSH);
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
                    if (!stiff)
                        HandsUp(pos, i => Js.Truthy(Js.And32(contact[(int)i], 1)) ? GROUNDED_WEIGHT : 1, ground);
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
