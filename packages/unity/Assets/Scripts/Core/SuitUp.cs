using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using Vec3 = PaidLeave.Sim.Vec3;
using R = PaidLeave.Replay;
using PaidLeave.Three;

namespace PaidLeave.Core
{
    /// Getting dressed for the riot, seen from outside (Eric, Jan 2: "make the suiting up in 3rd person"): every piece has its own close picture of the officer
    /// putting it on, like the suit-up scene of an action film, and after the last one the camera flies into the bodycam.
    /// What the body does meanwhile: `OfficerAct` "wear:..." in People/Poses/SuitUpMoves.cs. On unless the game is started with `--old-suit-up` (`Protest.SuitUp`).
    public sealed class SuitUp
    {
        /// Round them from their front (radians), how far off, how high the camera is, how high it looks (m), and the lens.
        readonly struct Shot
        {
            public readonly double Round, Far, High, Look, Fov;
            public Shot(double round, double far, double high, double look, double fov) => (Round, Far, High, Look, Fov) = (round, far, high, look, fov);
        }
        static readonly Shot READY = new Shot(0.5, 3.0, 1.15, 0.78, 44);
        static readonly Dictionary<string, Shot> SHOTS = new Dictionary<string, Shot>
        {
            ["riotLegs"] = new Shot(1.05, 2.7, 0.55, 0.6, 44),
            ["riotArmor"] = new Shot(-0.3, 2.1, 0.95, 1.0, 46),
            ["riotArms"] = new Shot(-0.55, 1.9, 1.15, 0.95, 42),
            ["riotMask"] = new Shot(0.3, 1.45, 1.5, 1.22, 42),
            ["riotHelmet"] = new Shot(0.5, 1.7, 1.3, 1.22, 46),
            ["riotShield"] = new Shot(-0.45, 2.8, 0.75, 0.85, 46),
        };
        /// The last piece is looked at this long, and the way into the bodycam takes this long (s).
        const double ADMIRE = 1.35, INTO = 0.5;
        /// Whoever walks off undressed looks through their own eyes again.
        const double OFF = 1.1;

        int had = -1;
        double since, front, shown;
        bool on;
        XZ stood;
        Shot now;

        public void Reset() => (had, on, shown) = (-1, false, 0);

        /// Where the picture is taken from, or null: the bodycam. `cam` stands where the bodycam is. `me`: is the officer in the picture?
        public (Vec3 at, Vec3 look, double fov)? See(World w, OfficerFrame own, PerspectiveCamera cam, double dt, out bool me)
        {
            me = false;
            if (!Protest.SuitUp || !Protest.On(w)) return null;
            var o = w.officer;
            var n = o.gear?.Count ?? 0;
            if (had < 0)
            {
                // Dressed already: a film, or they came back into the game.
                (had, since, on) = (n, w.t, n < Protest.GEAR.Length);
                Stand(w, o);
            }
            if (n != had)
            {
                if (!on) Stand(w, o);
                (had, since, on) = (n, w.t, n > 0);
            }
            if (!own.alive || own.lying == true || own.seated == true) on = false;
            if (on && n < Protest.GEAR.Length && SharedMath.Dist2d(o.pos, new Vec3 { x = stood.x, z = stood.z }) > OFF) on = false;
            if (!on) return null;
            var want = n > 0 && SHOTS.TryGetValue(Protest.GEAR[n - 1], out var s) ? s : READY;
            // Quick from one to the next, then slowly closer.
            var k = shown <= 0 ? 1 : 1 - Math.Exp(-7 * dt);
            shown += dt;
            double Mix(double a, double b) => a + (b - a) * k;
            now = new Shot(Mix(now.Round, want.Round), Mix(now.Far, want.Far), Mix(now.High, want.High), Mix(now.Look, want.Look), Mix(now.Fov, want.Fov));
            var far = now.Far * (1 - 0.06 * Math.Min(1.5, w.t - since));
            var p = own.pos;
            var at = Spot(p, front + now.Round, far, now.High);
            var look = new Vec3 { x = p.x, y = p.y + now.Look, z = p.z };
            var fov = now.Fov;
            me = true;
            if (n >= Protest.GEAR.Length && w.t - since > ADMIRE)
            {
                var into = (w.t - since - ADMIRE) / INTO;
                if (into >= 1)
                {
                    on = false;
                    me = false;
                    return null;
                }
                // Over the shoulder and in through the camera on the chest, not through the face.
                into = into * into * (3 - 2 * into);
                double sin = Math.Sin(own.yaw), cos = Math.Cos(own.yaw);
                // Round them to their back on the way: the way they look is then the way the bodycam looks.
                var a = front + now.Round;
                var back = own.yaw;
                a += SharedMath.WrapAngle(back + Math.PI - a) * into;
                var mid = Spot(p, a, far + (0.02 - far) * into, now.High + (1.0 - now.High) * into);
                Vec3 eye = new Vec3 { x = cam.position.x, y = cam.position.y, z = cam.position.z };
                at = new Vec3 { x = mid.x + (eye.x - mid.x) * into, y = mid.y + (eye.y - mid.y) * into, z = mid.z + (eye.z - mid.z) * into };
                var ahead = new Vec3 { x = eye.x - sin * 4, y = eye.y + Math.Tan(own.pitch) * 4, z = eye.z - cos * 4 };
                look = new Vec3 { x = look.x + (ahead.x - look.x) * into, y = look.y + (ahead.y - look.y) * into, z = look.z + (ahead.z - look.z) * into };
                fov += (cam.fov - fov) * into;
                me = into < 0.72;
            }
            return (at, look, fov);
        }

        /// `round` 0: right before whoever looks that way.
        static Vec3 Spot(Vec3 p, double round, double far, double high) => new Vec3 { x = p.x - Math.Sin(round) * far, y = p.y + high, z = p.z - Math.Cos(round) * far };

        /// Their front as it is now, or a little further round if a wall or a car is in the way there.
        void Stand(World w, Officer o)
        {
            stood = new XZ { x = o.pos.x, z = o.pos.z };
            (front, shown) = (o.yaw, 0);
            var best = -1;
            foreach (var turn in new[] { 0, 0.6, -0.6, 1.2, -1.2, 2, -2, Math.PI })
            {
                var free = 0;
                foreach (var side in new[] { -0.55, 0, 0.62 })
                    if (Raycast.LineOfSight(w, new Vec3 { x = o.pos.x, y = o.pos.y + 1, z = o.pos.z }, Spot(o.pos, o.yaw + turn + side, 3.1, 0.8))) free++;
                if (free > best) (best, front) = (free, o.yaw + turn);
                if (free == 3) return;
            }
        }
    }
}
