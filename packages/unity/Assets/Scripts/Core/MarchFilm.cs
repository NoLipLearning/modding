using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using Vec3 = PaidLeave.Sim.Vec3;

namespace PaidLeave.Core
{
    /// All of "Hot Air" in twenty seconds, for a film: `--csharp --film=<folder> --call=hot-air:clip --seconds=20`.
    /// Gets dressed, seen from the front; then through the bodycam: sprays one who flies off, one throws up in their suit, one bursts, and the rest go home.
    /// The rules are the game's own. Only who stands where, and when things start, is set here.
    public sealed class MarchFilm
    {
        public const int PEOPLE = 12;
        const double DRESSED = 2.9, SICK = 8.6, SECOND = 11;
        static readonly string[] KINDS = { "duck", "axolotl", "cow", "pickle", "pigeon", "donut", "lobster", "frog", "cactus", "duck", "cow", "pigeon" };
        /// How far before the officer and how far to their left they stand. The first three are the ones it is about.
        static readonly (double far, double left)[] SPOTS = { (3.4, -0.6), (3.4, 2.4), (3.8, 4.6), (6.6, 0.9), (6.2, -0.9), (5.9, -3.6), (6.4, 2.8), (8, 1.9), (8.2, -0.2), (8, -2.6), (9.8, 1.2), (9.9, -1.6) };

        readonly List<string> ids = new List<string>();
        XZ from;
        double yaw, pitch, tick = -1;
        bool second;
        double burst = -1;

        public static void Begin(Play play)
        {
            var film = new MarchFilm();
            var o = play.World.officer;
            var at = new Vec3(o.pos);
            play.OutsideMe = true;
            // Before them as they get dressed, and slowly closer.
            play.Outside = f => (new Vec3 { x = at.x - 2.5 + f.t * 0.12, y = at.y + 1.15, z = at.z + 0.9 }, new Vec3 { x = at.x, y = at.y + 0.84, z = at.z }, 46);
            play.TestInput = i =>
            {
                if (play.World.t > DRESSED) play.Outside = null;
                var b = film.Step(play.World);
                (i.yaw, i.pitch, i.move, i.aim, i.fire, i.weapon, i.interact) = (b.yaw, b.pitch, b.move, b.aim, b.fire, b.weapon, b.interact);
            };
        }

        /// Before each step: sets the scene and says what the player does.
        public PlayerInput Step(World w)
        {
            var (o, h, t) = (w.officer, w.horde, w.t);
            if (from == null) (from, yaw, h.nextWaveAt) = (new XZ { x = o.pos.x, z = o.pos.z }, o.yaw, t);
            var i = new PlayerInput { move = new XZ(), yaw = yaw, pitch = pitch };
            if (w.tick == tick) return i;
            tick = w.tick;
            // One wave is all there is.
            if (h.wave == 1) h.nextWaveAt = -1;
            if (h.wave == 1 && ids.Count == 0 && h.toSpawn > 0 && h.toSpawn < PEOPLE) h.toSpawn = PEOPLE;
            foreach (var c in w.civilians)
            {
                if (c.suit == null || c.state == "gone" || ids.Contains(c.id) || ids.Count >= PEOPLE) continue;
                var (far, left) = SPOTS[ids.Count];
                c.pos = new Vec3 { x = from.x - far, y = c.pos.y, z = from.z + left };
                c.yaw = -Math.PI / 2;
                c.suit.kind = KINDS[ids.Count];
                c.suit.role = "march";
                ids.Add(c.id);
            }
            Civilian Who(int n) => n < ids.Count ? w.civilians.Find(c => c.id == ids[n]) : null;
            for (var n = 0; n < 3; n++)
            {
                // These three wait for their turn.
                var c = Who(n);
                if (c?.suit == null || c.suit.act != "walk") continue;
                (c.suit.to, c.suit.until) = (null, t + 1);
                c.yaw = n == 1 && t > DRESSED ? Math.Atan2(o.pos.x - c.pos.x, o.pos.z - c.pos.z) : -Math.PI / 2;
                if (n == 1 && t > SICK && c.suit.sick <= 0 && c.suit.sickAt < 0) c.suit.sickAt = t;
            }
            if (Who(2)?.suit is { act: "fill" } s && !second) (second, s.end) = (true, "burst");
            // Off over the heads of the others, not into a wall.
            if (Who(0)?.suit is { act: "fly" } up) up.veer = SharedMath.Clamp(SharedMath.WrapAngle(-Math.PI / 2 - Who(0).yaw) * 3, -4, 4);
            // A short film: the second one is half full already.
            if (t > SECOND && !second && Who(2)?.suit is { act: "walk" } half) half.dose = Math.Max(half.dose, 0.5);
            if (second && burst < 0) burst = h.protest.broke = t;

            if (o.gear == null || o.gear.Count < Protest.GEAR.Length) i.interact = w.tick % 8 < 4;
            else if (o.weapon != 3) i.weapon = 3;
            var look = new Vec3 { x = from.x - 6, y = 1, z = from.z };
            var spray = t > DRESSED && t < SICK ? Who(0) : t > SECOND && (burst < 0 || t < burst + 3.6) ? Who(2) : null;
            if (spray != null)
            {
                look = spray.suit.act == "walk" ? Protest.Fan(spray) : new Vec3 { x = spray.pos.x, y = spray.pos.y + 0.9, z = spray.pos.z };
                double x = spray.pos.x + 1.7 - o.pos.x, z = spray.pos.z - o.pos.z, l = Math.Sqrt(x * x + z * z);
                // Their fill is wide: a step back for it.
                if (spray.suit.act == "fill" && SharedMath.Dist2d(spray.pos, o.pos) < 3.4) i.move = new XZ { x = 0, z = -0.8 };
                if (spray.suit.act == "walk" && l > 0.15)
                {
                    double fx = -Math.Sin(yaw), fz = -Math.Cos(yaw);
                    i.move = new XZ { x = (x * -fz + z * fx) / l, z = (x * fx + z * fz) / l };
                }
                i.aim = i.fire = spray.suit.act == "walk" && l < 0.6;
            }
            else if (t > SICK && t <= SECOND && Who(1) is { } ill) look = new Vec3 { x = ill.pos.x, y = ill.pos.y + 1, z = ill.pos.z };
            else if (burst >= 0)
            {
                // Whoever is still on their way, all of them together.
                double x = 0, z = 0, n = 0;
                foreach (var c in w.civilians)
                    if (c.suit != null && c.state != "gone" && c.suit.act != "out") (x, z, n) = (x + c.pos.x, z + c.pos.z, n + 1);
                if (n > 0) look = new Vec3 { x = x / n, y = 0.8, z = z / n };
            }
            var eye = PaidLeave.Sim.Player.EyeOf(o);
            double ax = look.x - eye.x, ay = look.y - eye.y, az = look.z - eye.z;
            var k = 1 - Math.Exp(-5 * Types.DT);
            yaw += SharedMath.WrapAngle(Math.Atan2(-ax, -az) - yaw) * k;
            pitch += (Math.Atan2(ay, Math.Sqrt(ax * ax + az * az)) - pitch) * k;
            (i.yaw, i.pitch) = (yaw, pitch);
            return i;
        }
    }
}
