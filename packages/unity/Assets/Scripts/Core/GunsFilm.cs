// Written for the C# game: one weapon and what it does, for a short film.
using System;
using System.Linq;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// `--call=gun:beanbag --seconds=9` (shotgun, rifle, pistol, spray): the suspect of an ordinary call stands in the open, with a few who came to
    /// look beside him, and the officer uses it on him. `:far` starts a street's width away.
    public static class GunsFilm
    {
        public const string Call = "drunk-disorderly";

        /// What he has in mind: with spray in his eyes he stays and swings, with a gun on him he would run.
        public static string Mode(string what) => what == "spray" ? "fight" : "flee";

        /// Who is aimed at, when (s), and how far off the officer is by then.
        static readonly (double t, int who)[] SHOTS = { (1.6, 0), (3.4, 0), (4.4, 0), (5.8, 1) };

        public static void Begin(Play play, string what, bool far = false)
        {
            var spray = what == "spray";
            double yaw = 0, pitch = 0, from = far ? 20 : spray ? 2.5 : 3.6;
            Vec3 mark = null, at = null;
            var set = false;
            play.TestInput = i =>
            {
                var w = play.World;
                var (o, d) = (w.officer, w.driver);
                (i.move, i.fire, i.aim, i.interact, i.sprint) = (new XZ(), false, false, false, false);
                if (!set)
                {
                    set = true;
                    // The list of keys lies over a third of the picture.
                    play.Input.ShowHelp = false;
                    // Out in the street, where the officer begins.
                    mark = new Vec3(o.pos);
                    yaw = Clear(w, mark, from);
                    at = On(w, mark.x + Math.Sin(yaw) * from, mark.z + Math.Cos(yaw) * from);
                    (o.pos, o.pepper) = (new Vec3(at), 9);
                    if (!spray && what != "pistol") o.longGun = LongGuns.FreshGun(what, w.equipment);
                }
                var n = 0;
                // They stay where they are until it starts.
                if (w.t < 1.5)
                {
                    DriverActions.SetState(w, "standing");
                    (d.pos, d.yaw) = (On(w, mark.x, mark.z), yaw);
                    foreach (var c in w.civilians.Where(c => c.state != "gone").Take(2))
                    {
                        var side = (n++ == 0 ? 1 : -1) * (spray ? 0.6 : 1.3);
                        (c.pos, c.yaw, c.path) = (On(w, mark.x + Math.Cos(yaw) * side - Math.Sin(yaw) * (spray ? 0.1 : 0.8), mark.z - Math.Sin(yaw) * side - Math.Cos(yaw) * (spray ? 0.1 : 0.8)), yaw - side * 0.4, new System.Collections.Generic.List<Vec3>());
                    }
                }
                // Blind, he blunders this way: a step back keeps him in the picture.
                double near = Math.Max(0.01, SharedMath.Dist2d(o.pos, d.pos)), back = spray && w.t > 1.5 ? Math.Min(Math.Max(0, 2.4 - near), 2.5 * Types.DT) : 0;
                if (back > 0) o.pos = On(w, o.pos.x + (o.pos.x - d.pos.x) / near * back, o.pos.z + (o.pos.z - d.pos.z) / near * back);
                var weapon = spray ? 3 : what == "pistol" ? 1 : 4;
                i.weapon = o.weapon == weapon ? (double?)null : weapon;
                var who = w.t < 5 || spray ? d.pos : w.civilians.FirstOrDefault(c => c.state != "gone" && c.state != "down")?.pos ?? d.pos;
                var eye = PaidLeave.Sim.Player.EyeOf(o);
                var low = who == d.pos && d.state is "down" or "tased" or "prone";
                // (A limp man lies where his body lies.)
                var body = who == d.pos && d.ragdoll != null ? d.ragdoll.pos : null;
                double x = (body != null ? body[0] : who.x) - eye.x, z = (body != null ? body[2] : who.z) - eye.z;
                var y = (body != null ? body[1] : who.y + (low ? 0.15 : spray ? 1.2 : 0.8)) - eye.y;
                var k = 1 - Math.Exp(-9 * Types.DT);
                yaw += SharedMath.WrapAngle(Math.Atan2(-x, -z) - yaw) * (w.t < 0.3 ? 1 : k);
                pitch += (Math.Atan2(y, Math.Sqrt(x * x + z * z)) - pitch) * k;
                (i.yaw, i.pitch, i.aim) = (yaw, pitch, true);
                i.fire = spray ? w.t % 3.4 is > 1.5 and < 1.6 : SHOTS.Any(s => w.t >= s.t && w.t < s.t + 0.07);
            };
        }

        static Vec3 On(World w, double x, double z) => new Vec3 { x = x, y = SharedTerrain.HeightAt(w.level, x, z), z = z };

        /// The way from which there is nothing between the officer and him, nor right beside that line.
        static double Clear(World w, Vec3 p, double far)
        {
            for (var a = 0; a < 48; a++)
            {
                var t = a / 48.0 * Math.PI * 2;
                var ok = true;
                foreach (var side in new[] { 0, -0.8, 0.8 })
                {
                    Vec3 Up(double k) { var q = On(w, p.x + Math.Sin(t) * k + Math.Cos(t) * side, p.z + Math.Cos(t) * k - Math.Sin(t) * side); q.y += 1; return q; }
                    ok &= Raycast.LineOfSight(w, Up(far + 0.6), Up(0)) && Raycast.LineOfSight(w, Up(0), Up(-1.5));
                }
                if (ok) return t;
            }
            return 0;
        }
    }
}
