using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using Vec3 = PaidLeave.Sim.Vec3;

namespace PaidLeave.Core
{
    /// What pepper does to a march, in twenty-two seconds through the bodycam: `--csharp --film=<folder> --call=hot-air:mess --seconds=22 --seed=12`.
    /// The stream in somebody's face, one who slips in the puddle of it and takes two along, a coughing fit, lunch out of the back of a cow, a bowling ball, and a
    /// suit that shrinks. The rules are the game's own (Rules/Sim/ProtestMess.cs). Only who stands where, and when things start, is set here.
    public sealed class MessFilm
    {
        /// Who, how far before the officer, how far to their left, and which way they look (0: at the officer).
        static readonly (string kind, double far, double left, double turn)[] CAST =
        {
            ("pickle", 2.4, 0.9, 0), ("lobster", 9.4, -0.6, 0), ("frog", 5.4, -2.6, 0.5), ("duck", 3.4, -2.6, Math.PI), ("axolotl", 4.6, -3.6, Math.PI - 0.6),
            ("cow", 4.4, 0.6, 2.75), ("pigeon", 4.9, 2.4, 1.2), ("donut", 7.4, 1.6, 0.3), ("cactus", 8, -0.9, 0), ("cow", 8.2, 2.1, 0.4), ("duck", 7.3, -1.5, 0), ("pigeon", 8.6, -1.7, 0),
        };
        const double FACE = 1, SLIP = 3.2, FAN = 6, LUNCH = 9.6, BALL = 12.2, TIGHT = 17;

        readonly List<string> ids = new List<string>();
        readonly HashSet<string> done = new HashSet<string>();
        XZ from, ahead;
        double yaw, pitch, tick = -1;
        string last;

        public static void Begin(Play play)
        {
            var film = new MessFilm();
            play.NoRadio = true;
            // Everybody is there before the first picture: nobody appears out of nothing.
            film.Set(play.World);
            Protest.AtOnce(play.World, CAST.Length);
            film.Cast(play.World);
            play.TestInput = i =>
            {
                var b = film.Step(play.World);
                (i.yaw, i.pitch, i.move, i.aim, i.fire, i.weapon, i.interact) = (b.yaw, b.pitch, b.move, b.aim, b.fire, b.weapon, false);
            };
        }

        /// The can on everybody's belt, in any other call: `--call=pepper:park-streaker --seconds=12`.
        public static void Ordinary(Play play)
        {
            double? yaw = null;
            double pitch = 0;
            play.TestInput = i =>
            {
                var w = play.World;
                var o = w.officer;
                yaw ??= o.yaw;
                (Vec3 pos, double d) best = (null, 1e9);
                void See(Vec3 p) { var d = SharedMath.Dist2d(p, o.pos); if (p.y > -1 && d < best.d) best = (p, d); }
                if (w.driver.state != "in_car") See(w.driver.pos);
                foreach (var e in w.extras) if (e.state != "in_car") See(e.pos);
                if (best.pos == null) foreach (var c in w.civilians) if (c.state != "gone") See(c.pos);
                (i.move, i.fire, i.aim, i.interact) = (new XZ(), false, false, false);
                i.weapon = o.weapon == 3 ? (double?)null : 3;
                if (best.pos == null) return;
                var eye = PaidLeave.Sim.Player.EyeOf(o);
                double x = best.pos.x - eye.x, z = best.pos.z - eye.z, y = best.pos.y + 1.3 - eye.y, k = 1 - Math.Exp(-6 * Types.DT);
                yaw += SharedMath.WrapAngle(Math.Atan2(-x, -z) - yaw.Value) * k;
                pitch += (Math.Atan2(y, Math.Sqrt(x * x + z * z)) - pitch) * k;
                (i.yaw, i.pitch) = (yaw.Value, pitch);
                i.move = new XZ { x = 0, z = best.d > 2.4 ? 1 : best.d < 1.6 ? -0.6 : 0 };
                i.sprint = best.d > 8;
                i.fire = i.aim = best.d < 3.2 && w.t % 4 > 1;
            };
        }

        /// The officer, dressed already.
        void Set(World w)
        {
            var o = w.officer;
            (from, yaw) = (new XZ { x = o.pos.x, z = o.pos.z }, o.yaw);
            ahead = new XZ { x = -Math.Sin(yaw), z = -Math.Cos(yaw) };
            (o.gear, o.weapon) = (new List<string>(Protest.GEAR), 3);
        }
        /// And everybody in their place.
        void Cast(World w)
        {
            foreach (var c in w.civilians)
            {
                if (c.suit == null || c.state == "gone" || ids.Count >= CAST.Length) continue;
                var (n, who) = (ids.Count, CAST[ids.Count]);
                double x = from.x + ahead.x * who.far + ahead.z * who.left, z = from.z + ahead.z * who.far - ahead.x * who.left;
                (c.pos, c.yaw) = (new Vec3 { x = x, y = SharedTerrain.HeightAt(w.level, x, z), z = z }, Face(n));
                (c.suit.kind, c.suit.role, c.suit.coming, c.path) = (who.kind, "march", false, null);
                if (n is 0 or 3 or 5) c.suit.sign = null;
                ids.Add(c.id);
            }
        }
        double Face(int n) => Math.Atan2(-ahead.x, -ahead.z) + CAST[n].turn;

        /// Before each step: sets the scene and says what the player does.
        public PlayerInput Step(World w)
        {
            var (o, h, t) = (w.officer, w.horde, w.t);
            var i = new PlayerInput { move = new XZ(), yaw = yaw, pitch = pitch };
            if (w.tick == tick) return i;
            tick = w.tick;
            o.pepper = 60;
            h.protest.broke = -1;
            if (h.wave == 1) h.nextWaveAt = -1;
            Civilian Who(int n) => n < ids.Count ? w.civilians.Find(c => c.id == ids[n]) : null;
            // Each stands and waits for their turn; whoever had it does as they like.
            void Waits(int n, double until)
            {
                var c = Who(n);
                if (c?.suit == null || c.suit.act != "walk" || t >= until) return;
                (c.suit.to, c.suit.until, c.suit.sickAt, c.yaw) = (null, t + 1, -1, Face(n));
            }
            for (var n = 0; n < CAST.Length; n++) Waits(n, n == 0 ? BALL : n == 1 ? SLIP : n == 3 ? FAN + 5 : n is 5 or 6 ? LUNCH + 2.4 : n == 2 ? TIGHT : BALL + 2);
            bool Once(string what, double at) => t >= at && done.Add(what);
            Suit S(int n) => Who(n)?.suit;
            if (Once("gone", FAN + 1) && S(1) is { act: "walk" } gone) (gone.act, gone.at, gone.way, gone.left) = ("leave", t, "waddle", t);
            // (Out of the way of what comes next.)
            if (Once("off", SLIP + 2.2) && S(0) is { act: "walk" } off) (off.act, off.at, off.way, off.left) = ("leave", t, "waddle", t);
            if (t > TIGHT + 0.4 && S(2) is { act: "walk" or "spent" } rolled && Once("rolled", TIGHT)) (rolled.act, rolled.at, rolled.way, rolled.left) = ("leave", t, "waddle", t);
            // What the spray leaves on the road, on the way the other one will come.
            if (Once("wet", SLIP - 0.4)) for (var n = 0; n < 3; n++) Protest.Spill(w, from.x + ahead.x * 2.6 - ahead.z * 0.6, from.z + ahead.z * 2.6 + ahead.x * 0.6, 0.4);
            // Comes for the officer straight through what is on the road.
            if (Once("slip", SLIP) && S(1) is { } runs) (runs.act, runs.at, runs.to) = ("charge", t - 0.5, new XZ { x = -ahead.x, z = -ahead.z });
            // (One in three has better shoes, and not this one.)
            if (t > SLIP && t < SLIP + 3 && S(1) is { act: "charge" } late) late.slid = -9;
            if (t > FAN + 0.3 && t < FAN + 4 && S(3) is { act: "walk" } d) { d.dose = Math.Min(d.dose, 0.85); d.end = "ball"; }
            if (Once("chain", FAN + 1.5)) foreach (var n in new[] { 4, 8 }) if (S(n) is { } a) (a.itch, a.nextFit) = (6, t + n * 0.1);
            if (Once("sick", LUNCH) && S(5) is { } ill) ill.sickAt = t;
            if (t > LUNCH && S(5) is { sick: > 0, hurlAt: < 0 } && Once("hurl", LUNCH)) S(5).hurlAt = t + 0.75;
            // Full already, from before the film began.
            if (Once("ball", BALL) && Who(3) is { } ball && ball.suit.act is "walk" or "spent")
                (Who(3).suit.act, Who(3).suit.at, Who(3).suit.end, Who(3).suit.fit) = ("fill", t - 1.1, "ball", -1);
            if (Once("tight", TIGHT - 1.4))
            {
                // Whoever is still on their feet and nearest by then.
                Civilian near = null;
                foreach (var c in w.civilians)
                    if (SharedMath.Dist2d(c.pos, o.pos) > 2.4 && c.suit is { act: "walk", bare: false, size: <= 1 } && c.state == "idle" && (near == null || SharedMath.Dist2d(c.pos, o.pos) < SharedMath.Dist2d(near.pos, o.pos))) near = c;
                if (near != null) (last, near.suit.act, near.suit.at, near.suit.end, near.suit.fit) = (near.id, "fill", t - 1.3, "tight", -1);
            }
            // To the camera with that one.
            if (t > TIGHT - 1.4 && t < TIGHT + 0.2 && w.civilians.Find(c => c.id == last) is { } turns) turns.yaw = Math.Atan2(o.pos.x - turns.pos.x, o.pos.z - turns.pos.z);

            var at = t < SLIP + 0.3 ? Who(0) : t < FAN - 0.3 ? Who(1) : t < LUNCH - 0.7 ? Who(3) : t < BALL - 0.4 ? Who(5) : t < TIGHT - 1.4 ? Who(3) : w.civilians.Find(c => c.id == last);
            i.weapon = o.weapon == 3 ? (double?)null : 3;
            if (at?.suit == null) return i;
            var look = new Vec3 { x = at.pos.x, y = at.pos.y + (at.state == "down" && at.suit.act != "ball" ? 0.4 : 0.85), z = at.pos.z };
            if (t < SLIP) look.y = at.pos.y + 0.95;
            var face = t > FACE && t < SLIP;
            // In the face first, and then what is left of it on the road.
            if (t > FACE + 1.2 && t < SLIP) look = new Vec3 { x = from.x + ahead.x * 2.6 - ahead.z * 0.6, y = at.pos.y, z = from.z + ahead.z * 2.6 + ahead.x * 0.6 };
            var fan = t > FAN && t < FAN + 1.6 && at.suit.act == "walk";
            if (fan) look = Protest.Fan(at);
            i.aim = i.fire = face || fan;
            // A step back from the one who comes running, a step nearer for the fan, and back again.
            double wantFar = t < SLIP ? 0 : t < FAN - 1 ? -2.6 : t < FAN + 2 ? 1.3 : t < BALL - 1 ? 0.7 : 1, wantLeft = t > FAN - 1 && t < LUNCH - 1 ? -1.9 : t < SLIP + 1 ? 0 : -0.5;
            double wx = from.x + ahead.x * wantFar + ahead.z * wantLeft - o.pos.x, wz = from.z + ahead.z * wantFar - ahead.x * wantLeft - o.pos.z, l = Math.Sqrt(wx * wx + wz * wz);
            if (t > TIGHT - 1.4)
            {
                // Up to them for the last one, as far off as it takes to see all of it.
                double d1 = SharedMath.Dist2d(at.pos, o.pos), go = Math.Max(0, d1 - 2.7);
                (wx, wz) = ((at.pos.x - o.pos.x) / d1 * go, (at.pos.z - o.pos.z) / d1 * go);
                l = go;
            }
            if (l > 0.15)
            {
                double fx = -Math.Sin(yaw), fz = -Math.Cos(yaw), v = Math.Min(1, l * 1.5);
                i.move = new XZ { x = (wx * -fz + wz * fx) / l * v, z = (wx * fx + wz * fz) / l * v };
            }
            var eye = PaidLeave.Sim.Player.EyeOf(o);
            double ax = look.x - eye.x, ay = look.y - eye.y, az = look.z - eye.z;
            var k = 1 - Math.Exp(-6 * Types.DT);
            yaw += SharedMath.WrapAngle(Math.Atan2(-ax, -az) - yaw) * k;
            pitch += (Math.Atan2(ay, Math.Sqrt(ax * ax + az * az)) - pitch) * k;
            (i.yaw, i.pitch) = (yaw, pitch);
            return i;
        }
    }
}
