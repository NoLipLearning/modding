using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;
using PaidLeave.Three;
using R = PaidLeave.Replay;

namespace PaidLeave.Core
{
    /// The small sums around the camera of a live call. Most of them stand in client/src as a file of their own; each says which.
    public static class PlayCams
    {
        // ---- Between the scene's camera and the cameras of the incident video, which do the same sums (Replay/Cameras) ----

        public static R.Lens Take(PerspectiveCamera cam, R.Lens to)
        {
            to.pos = new R.V3(cam.position.x, cam.position.y, cam.position.z);
            to.turn = new R.Quat { x = cam.quaternion.x, y = cam.quaternion.y, z = cam.quaternion.z, w = cam.quaternion.w };
            to.fov = cam.fov;
            return to;
        }
        public static void Put(R.Lens from, PerspectiveCamera cam)
        {
            cam.position.Set(from.pos.x, from.pos.y, from.pos.z);
            cam.quaternion.Set(from.turn.x, from.turn.y, from.turn.z, from.turn.w);
            if (cam.fov == from.fov) return;
            cam.fov = from.fov;
            cam.UpdateProjectionMatrix();
        }
        static R.V3 V(Vec3 p) => new R.V3(p.x, p.y, p.z);
        public static R.Officer Seen(OfficerFrame o, R.Officer to)
        {
            to.pos = V(o.pos); to.vel = V(o.vel); to.yaw = o.yaw; to.pitch = o.pitch; to.crouch = o.crouch; to.weapon = (int)o.weapon;
            to.aimBlend = o.aimBlend; to.recoil = o.recoil; to.fl = o.fl; to.alive = o.alive; to.hp = o.hp; to.lean = o.lean;
            to.seated = o.seated; to.perch = o.perch; to.lying = o.lying;
            return to;
        }

        /// A world point on a screen of `w` by `h`, or null behind the camera. Its `matrixWorld` has to be of this picture.
        public static (double x, double y)? Project(PerspectiveCamera cam, double x, double y, double z, double w, double h)
        {
            var m = cam.matrixWorld.elements;
            // Where it is for the camera: it never has a size of its own, so its turn undoes itself the other way round.
            double dx = x - m[12], dy = y - m[13], dz = z - m[14];
            var px = dx * m[0] + dy * m[1] + dz * m[2];
            var py = dx * m[4] + dy * m[5] + dz * m[6];
            var pz = dx * m[8] + dy * m[9] + dz * m[10];
            if (pz == 0) return null;
            var depth = ((cam.far + cam.near) / (cam.near - cam.far) * pz + 2 * cam.far * cam.near / (cam.near - cam.far)) / -pz;
            if (depth > 1) return null;
            var t = Math.Tan(cam.fov * Math.PI / 360);
            return ((px / (-pz * t * cam.aspect) * 0.5 + 0.5) * w, (0.5 - py / (-pz * t) * 0.5) * h);
        }

        // ---- camera/ride.ts ----

        /// The car this officer sits in: the nearest one, as the frames do not say which.
        public static R.Ride RideOf(TypesFrame f, OfficerFrame o)
        {
            if (o.seated != true || f.cars == null) return null;
            FrameCars best = null;
            var near = 2.4;
            foreach (var c in f.cars)
            {
                var d = V8.Hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z);
                if (d < near) (near, best) = (d, c);
            }
            return best == null ? null : new R.Ride { speed = best.speed, yaw = best.yaw };
        }

        // ---- watch.ts: out for the call, the picture goes over to a partner's bodycam (plan O4) ----

        /// Officer `i`'s frame (the host is `f.officer`, the rest are `f.others` in order).
        public static OfficerFrame FrameOf(TypesFrame f, int i) => i == 0 ? f.officer : f.others == null ? null : f.others.At(i - 1);
        /// You are out (not just down, waiting for a revive): the call goes on without you.
        public static bool IsOut(OfficerFrame own) => !own.alive && own.lying != true;
        /// The partner to watch: `current` while they are still up, else the next one up after it, going round (`step` 1 moves on by one).
        /// -1 when nobody else is up.
        public static int WatchTarget(TypesFrame f, int me, int current, int step = 0)
        {
            var n = 1 + (f.others?.Count ?? 0);
            bool Up(int i) => i != me && FrameOf(f, i)?.alive == true;
            if (step == 0 && current >= 0 && Up(current)) return current;
            var from = current >= 0 ? current : me;
            for (var k = 1; k <= n; k++) if (Up((from + k) % n)) return (from + k) % n;
            return -1;
        }
        /// Where a partner's bodycam sits: chest height on them, facing where they face.
        public static Vec3 PartnerEye(OfficerFrame o) =>
            new Vec3 { x = o.pos.x, y = o.pos.y + (o.seated == true ? 1.12 : o.crouch ? 0.92 : 1.35), z = o.pos.z };

        // ---- render/handClearance.ts ----

        // Straight ahead, and toward where the tool sits (right and down): the nearest thing along any of them counts.
        static readonly Vector3[] Dirs = { new Vector3(0, 0, -1), new Vector3(0.14, -0.1, -1).Normalize(), new Vector3(0.3, -0.24, -1).Normalize() };
        static readonly Vector3 dir = new Vector3(0, 0, 0);
        static double Far(World w, Vector3 from, double reach)
        {
            var hit = Raycast.Raycast_(w, new Vec3 { x = from.x, y = from.y, z = from.z }, new Vec3 { x = dir.x, y = dir.y, z = dir.z }, reach);
            return hit?.dist ?? double.PositiveInfinity;
        }
        /// Metres from the camera to the nearest wall, car, door or person in front of the tool in the hand (Infinity when the way is
        /// clear), so the tool can pull in instead of poking through it.
        public static double ToolClearance(World w, Vector3 from, Quaternion facing)
        {
            var best = double.PositiveInfinity;
            foreach (var d in Dirs)
            {
                dir.Copy(d).ApplyQuaternion(facing);
                best = Math.Min(best, Far(w, from, 1.5));
            }
            return best;
        }
        /// Metres to whatever the flashlight beam lands on, out to 4.5 m (Infinity beyond): the beam dims up close.
        public static double BeamClearance(World w, Vector3 from, Quaternion facing)
        {
            dir.Set(0, 0, -1).ApplyQuaternion(facing);
            return Far(w, from, 4.5);
        }

        // ---- render/ceilings.ts ----

        static readonly WeakMap<Level, List<Box>> solids = new WeakMap<Level, List<Box>>();
        /// Half as thick as a slab over a room is taken to be.
        const double Half = 0.1;
        /// What stands fast in a level, with the ceilings of its rooms. The rules know no ceilings (nobody gets that high), so this is for
        /// the eye only: smoke gathers under them and what flies up comes down again. The same list each time, until the level is another.
        public static List<Box> SolidsOf(Level level)
        {
            var to = solids.Get(level);
            if (to != null) return to;
            to = new List<Box>(SharedInterior.LevelGeometry(level).colliders);
            var inside = level.interior;
            if (inside?.ceiling == true)
                foreach (var floor in inside.floors)
                {
                    var a = floor.area;
                    to.Add(new Box
                    {
                        center = new Vec3 { x = (a.minX + a.maxX) / 2, y = Town.BuildingDress.CeilingOver(inside, a) + Half, z = (a.minZ + a.maxZ) / 2 },
                        half = new Vec3 { x = (a.maxX - a.minX) / 2, y = Half, z = (a.maxZ - a.minZ) / 2 },
                    });
                }
            solids.Set(level, to);
            return to;
        }

        // ---- render/pellets.ts, render/lights.ts ----

        static readonly List<SimEvent> None = new List<SimEvent>();
        /// A shotgun's other pellets, each as a shot of its own, so what draws one bullet's wound, blood, wall chip and body jolt draws
        /// every pellet the same way. Empty for anything else.
        public static List<SimEvent> PelletShots(SimEvent e)
        {
            if (e.type != "shot" || e.pellets == null || e.pellets.Count == 0) return None;
            return e.pellets.Select(p => new SimEvent(e)
            {
                pellets = null, dir = p.dir, hit = p.hit, si = p.hit?.kind == "driver" && Js.Truthy(p.hit.si) ? p.hit.si : null,
            }).ToList();
        }
        /// A beanbag round as a muzzle flash knows a shot.
        public static SimEvent BagShot(SimEvent e)
        {
            var (a, b) = ((Vec3)e.a, e.b);
            return new SimEvent { type = "shot", dir = new Vec3 { x = b.x - a.x, y = b.y - a.y, z = b.z - a.z }, gun = "shotgun", t = e.t };
        }

        // ---- fpvCam.ts: the camera in the racing drone ----

        /// How wide a racing drone sees (degrees, up and down), and a little wider the faster it goes.
        public const double FpvFov = 88;
        static readonly R.Lens lens = new R.Lens();
        static readonly Euler turn = new Euler(0, 0, 0, "YXZ");

        /// Where everybody who flies one stands.
        static List<Vec3> CrewSpots(TypesFrame f)
        {
            var to = new List<Vec3> { f.officer.pos };
            for (var i = 0; i < (f.others?.Count ?? 0); i++) if (FpvRules.FpvPilot(f.fpv, i + 1)) to.Add(f.others[i].pos);
            return to;
        }
        /// The opening is seen from in front of him: the call comes in, goggles on, and the drone goes up behind his back.
        static void Opening(PerspectiveCamera cam, List<Vec3> crew, double t)
        {
            // They stand in a row beside the car: from the middle of it, and far enough back for everybody.
            var (x, y, z) = (crew[0].x, crew[0].y, crew.Sum(o => o.z) / crew.Count);
            var wide = crew.Max(o => Math.Abs(o.z - z));
            var k = Math.Min(1, t / 12);
            var up = Math.Max(0, Math.Min(1, (t - 8.8) / 1.6));
            var s = up * up * (3 - 2 * up);
            lens.pos = new R.V3(x + 2.6 + wide * 1.05 - 0.35 * k, y + 1.3 - 0.12 * s, z - 0.62 + 0.1 * k);
            lens.LookAt(new R.V3(x, y + 1.1 + 0.3 * s, z - 0.02));
            lens.fov = 52;
            Put(lens, cam);
        }
        /// Puts the camera in the drone `f` of this frame. The motors shake it a little, `shake` 0 to 1 is the player's own setting.
        /// `look`: where its pilot looks, if that is known better than from the frame.
        public static void FpvCamera(PerspectiveCamera cam, FpvFrame f, TypesFrame frame, double shake, (double yaw, double pitch)? look = null)
        {
            var t = frame.t;
            if (f.phase == "open") { Opening(cam, CrewSpots(frame), t - f.at); return; }
            var buzz = (0.0012 + f.throttle * 0.0022 + f.snow * 0.012) * shake;
            cam.position.Set(f.pos.x, f.pos.y + 0.05, f.pos.z);
            // (Nose down when it speeds up, as the rules have it: `Look` in Fpv.cs.)
            var (yaw, pitch) = look is { } l ? (l.yaw, Math.Max(-1.3, Math.Min(1.1, l.pitch)) - f.tilt[0] * 0.2) : (f.yaw, f.pitch);
            turn.Set(pitch + Math.Sin(t * 97) * buzz, yaw + Math.Sin(t * 83 + 1) * buzz, f.roll + Math.Sin(t * 71 + 2) * buzz * 1.4, "YXZ");
            cam.quaternion.SetFromEuler(turn);
            var fov = FpvFov + Math.Min(12, f.speed * 0.6);
            if (Math.Abs(cam.fov - fov) <= 0.05) return;
            cam.fov = fov;
            cam.UpdateProjectionMatrix();
        }

        // ---- swarmCam.ts ----

        /// Flies in from the parking lot. `k` 0 to 1; at 1 the camera is where the officer has it.
        public static void SwarmOpen(PerspectiveCamera cam, double k)
        {
            R.SwarmCam.Open(Take(cam, lens), k);
            Put(lens, cam);
        }
        /// How long after the first wave shows the picture starts to pull in.
        const double ZoomIn = 0.5;
        static double Ease(double k) => k * k * (3 - 2 * k);
        /// The slow zoom on the first wave: `k` is how far in (0 to 1), and `yaw`, `pitch` where to look, while there is something out
        /// there to look at. Null when there is not.
        public static R.SwarmCam.Look? SwarmZoom(TypesFrame f, R.V3 eye)
        {
            var s = f.swarm;
            if (s == null || s.n != 1 || s.phase != "wave") return null;
            var t = f.t - s.at - ZoomIn;
            if (t < 0 || t > R.SwarmCam.ZoomS) return null;
            double x = 0, y = 0, z = 0;
            var n = 0;
            for (var i = 0; i + 8 < s.list.Count; i += (int)SwarmRules.SWARM_STRIDE)
            {
                if (s.list[i + 8] != 0) continue;
                x += s.list[i + 2];
                y += s.list[i + 3];
                z += s.list[i + 4];
                n++;
            }
            if (n == 0) return null;
            double dx = x / n - eye.x, dy = y / n - eye.y, dz = z / n - eye.z;
            return new R.SwarmCam.Look
            {
                k = Ease(Math.Min(1, t / 3.4)) * Ease(Math.Min(1, (R.SwarmCam.ZoomS - t) / 0.7)), yaw = Math.Atan2(-dx, -dz), pitch = Math.Atan2(dy, V8.Hypot(dx, dz)),
            };
        }

        // ---- render/waterCuts.ts, render/smokeEye.ts ----

        /// Each stream is a few straight lengths and the place where it lands: the three of the fire crew's hoses at most.
        const int Pieces = 3, MaxCuts = 3 * (Pieces + 1);
        const double StreamR = 0.55, SplashR = 1;
        static readonly double[][] banks = Fours(4), from = Fours(MaxCuts), to = Fours(MaxCuts);
        static double[][] Fours(int n) => Enumerable.Range(0, n).Select(_ => new double[4]).ToArray();
        static readonly R.PostParams.Smoke look = new R.PostParams.Smoke { banks = banks, from = from, to = to, eye = new double[16], lens = new double[2] };
        static void Four(double[] v, double x, double y, double z, double w) => (v[0], v[1], v[2], v[3]) = (x, y, z, w);

        static Vec3 JetAt(FrameFireCrewJets j, double t) =>
            new Vec3 { x = j.x + j.vx * t, y = j.y + j.vy * t - Water.GRAVITY / 2 * t * t, z = j.z + j.vz * t };
        static void Cuts(TypesFrame f)
        {
            var n = 0;
            void Cut(Vec3 a, double ay, Vec3 b, double by, double r)
            {
                if (n >= MaxCuts) return;
                Four(from[n], a.x, ay, a.z, r);
                Four(to[n++], b.x, by, b.z, r);
            }
            if (f.fireCrew?.jets != null)
                foreach (var j in f.fireCrew.jets)
                {
                    if (!HoseMan(j.man)) continue;
                    var a = new Vec3 { x = j.x, y = j.y, z = j.z };
                    for (var k = 1; k <= Pieces; k++)
                    {
                        var b = JetAt(j, j.t * k / Pieces);
                        Cut(a, a.y, b, b.y, StreamR);
                        a = b;
                    }
                    Cut(a, 0, a, a.y + 0.7, SplashR);
                }
            for (; n < MaxCuts; n++) { Four(from[n], 0, 0, 0, 0); }
        }
        /// The firefighters with a hose (fireCrewKit.ts), and an officer who holds one (from 20).
        static bool HoseMan(double man) => man == 1 || man == 3 || man == 5 || man >= 20;

        /// The smoke of these fires into `banks`; false when there is none.
        static bool Banks(List<FrameFires> fires)
        {
            if (fires == null || fires.Count == 0) return false;
            // The four that reach furthest: with more alight than that, the rest are inside those.
            var worst = fires.Select(x => (x, r: Fires.SmokeReach(x.size, x.age, x.@out))).OrderByDescending(o => o.r).ToList();
            // Several fires share one cloud, or nobody would see the fight inside it.
            var share = 1 / Math.Sqrt(Math.Max(1, worst.Count(o => o.r > 0.5)));
            var any = false;
            for (var i = 0; i < banks.Length; i++)
            {
                if (i >= worst.Count || worst[i].r < 0.5) { Four(banks[i], 0, 0, 0, 0); continue; }
                var (x, r) = worst[i];
                any = true;
                // Water on it makes it worse, and it is thickest once they have drowned it.
                Four(banks[i], x.x, x.z, r * 1.15, share * (x.@out == null ? 0.35 + 0.3 * Math.Min(1, x.steam) : 0.8));
            }
            return any;
        }
        /// The smoke in a frame as `cam` sees it, or null when the air is clear (which then costs nothing).
        public static R.PostParams.Smoke SmokeSeen(TypesFrame f, PerspectiveCamera cam)
        {
            if (!Banks(f?.fires)) return null;
            Cuts(f);
            cam.UpdateMatrixWorld();
            Array.Copy(cam.matrixWorld.elements, look.eye, 16);
            var t = Math.Tan(cam.fov * Math.PI / 360);
            (look.lens[0], look.lens[1]) = (t * cam.aspect, t);
            return look;
        }
    }

    /// Runs whole ticks of the rules for the real time that went by, and says how far on the picture is between two of them (loop.ts).
    public sealed class PlayLoop
    {
        readonly Action tick;
        readonly int maxSteps;
        double acc;
        public PlayLoop(Action tick, int maxSteps = 5) => (this.tick, this.maxSteps) = (tick, maxSteps);
        /// `held`: paused. Nothing moves, not even the blend between two ticks.
        public double Advance(double dt, bool held = false)
        {
            if (held) return acc / Types.DT;
            acc = Math.Min(acc + dt, Types.DT * maxSteps);
            while (acc >= Types.DT)
            {
                tick();
                acc -= Types.DT;
            }
            return acc / Types.DT;
        }
        public void Reset() => acc = 0;
    }

    /// The officer's own fists, seen from the chest camera (render/handPunch.ts): only from the time since the punch's wind-up started, so
    /// play and the incident video draw the same thing.
    ///
    /// The house punch is a pitcher's hook: the fist drops back low and out to its side (the wind-up), then whips round across the whole
    /// view in about a tenth of a second and carries on past.
    public struct PlayFist
    {
        /// Where the wrist is for the camera, and its turn (radians): roll, yaw, pitch.
        public double x, y, z, rz, ry, rx;
        public bool visible;
        /// A small kick of the camera as the swing goes through (radians); a comfort setting scales it.
        public double roll;

        const double Swing = 0.12;
        /// Seconds the whole punch is on screen.
        public static readonly double Shown = Fists.PUNCH.windup + Swing + 0.4;
        static double Clamp01(double x) => Math.Min(1, Math.Max(0, x));
        static double Ease(double x) => x * x * (3 - 2 * x);
        static double Lerp(double a, double b, double t) => a + (b - a) * t;

        /// `u`: seconds since the wind-up started.
        public static PlayFist Look(double u, string hand)
        {
            double s = hand == "R" ? 1 : -1, windup = Fists.PUNCH.windup;
            if (u < 0 || u > Shown) return new PlayFist { y = -1, z = -0.4 };
            // Wind-up: rises from below the frame at its own side, cocked back and out.
            var w = Ease(Clamp01(u / windup));
            if (u < windup)
                return new PlayFist
                {
                    x = s * Lerp(0.3, 0.34, w), y = Lerp(-0.6, -0.04, w), z = Lerp(-0.45, -0.42, w),
                    rz = s * Lerp(0.2, 0.9, w), ry = s * Lerp(0, 0.5, w), rx = 0.2, visible = true,
                };
            // The swing: right across the view, a little up, out at arm's length.
            var k = Clamp01((u - windup) / Swing);
            if (k < 1)
            {
                var e = k * k;
                return new PlayFist
                {
                    x = s * Lerp(0.34, -0.4, e), y = Lerp(-0.04, 0.02, Math.Sin(k * Math.PI)), z = Lerp(-0.42, -0.55, Math.Sin(k * Math.PI * 0.5)),
                    rz = s * Lerp(0.9, -0.3, e), ry = s * Lerp(0.5, -0.9, e), rx = 0.1, visible = true, roll = -s * 0.05 * Math.Sin(k * Math.PI),
                };
            }
            // Follow-through: carries on past and drops out of view.
            var f = Ease(Clamp01((u - windup - Swing) / 0.4));
            return new PlayFist
            {
                x = s * Lerp(-0.4, -0.65, f), y = Lerp(-0.05, -0.7, f), z = Lerp(-0.55, -0.45, f), rz = s * -0.3, ry = s * -0.9, rx = 0.1, visible = f < 0.98,
            };
        }
    }
}
