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
        const double DRESSED = 2.9, FIRST = 10.5, SECOND = 11.4;
        static readonly string[] KINDS = { "duck", "axolotl", "cow", "pickle", "pigeon", "donut", "lobster", "frog", "cactus", "duck", "cow", "pigeon" };
        /// How far before the officer and how far to their left they stand. The first three are the ones it is about.
        static readonly (double far, double left)[] SPOTS = { (3, -0.7), (4.8, 2.6), (2.6, 5.2), (6.6, 0.9), (6.2, -0.9), (5.9, -3.6), (6.4, 2.8), (8, 1.9), (8.2, -0.2), (8, -2.6), (9.8, 1.2), (9.9, -1.6) };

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
            play.OutsideMe = play.NoRadio = true;
            // Before them as they get dressed, and slowly closer.
            play.Outside = f => (new Vec3 { x = at.x - 3.2 + f.t * 0.14, y = at.y + 1.2, z = at.z + 1.1 }, new Vec3 { x = at.x, y = at.y + 0.8, z = at.z }, 46);
            play.TestInput = i =>
            {
                if (play.World.t > DRESSED) play.Outside = null;
                var b = film.Step(play.World);
                (i.yaw, i.pitch, i.move, i.aim, i.fire, i.weapon, i.interact) = (b.yaw, b.pitch, b.move, b.aim, b.fire, b.weapon, b.interact);
            };
        }

        /// `--call=hot-air:suit --seconds=11`: getting dressed as a player does it who takes one piece a second, and the first ones come (with `--suit-up`: seen from outside).
        public static void Suit(Play play)
        {
            Protest.SuitUp = true;
            play.NoRadio = true;
            play.TestInput = i =>
            {
                var w = play.World;
                var n = w.officer.gear?.Count ?? 0;
                if (n < Protest.GEAR.Length) i.interact = w.t > 1 + n * 0.95 && w.t < 1.1 + n * 0.95;
                else if (w.t > 9)
                {
                    var b = MarchBot.Input(w, 0);
                    (i.move, i.yaw, i.pitch, i.fire, i.aim, i.sprint, i.interact, i.weapon) = (b.move, b.yaw, b.pitch, b.fire, b.aim, b.sprint, b.interact, b.weapon);
                }
            };
        }

        /// `--call=hot-air:thief --seconds=16`: somebody takes the can out of the player's hand and runs. Seen from outside until the chase, then through the bodycam.
        public static void Thief(Play play)
        {
            double tick = -1;
            play.NoRadio = true;
            play.OutsideMe = true;
            play.Outside = f =>
            {
                var o = play.World.officer.pos;
                return (new Vec3 { x = o.x + 1.2, y = o.y + 1.6, z = o.z + 5 }, new Vec3 { x = o.x + 0.9, y = o.y + 0.75, z = o.z }, 58);
            };
            play.TestInput = i =>
            {
                var w = play.World;
                var h = w.horde;
                if (tick < 0)
                {
                    // All of them before the officer but one.
                    Protest.AtOnce(w, 11);
                    (h.wave, h.toSpawn) = (3, 0);
                    var all = w.civilians.FindAll(c => c.suit != null && c.state != "gone");
                    double fx = -Math.Sin(w.officer.yaw), fz = -Math.Cos(w.officer.yaw);
                    for (var n = 0; n < all.Count; n++)
                    {
                        var (c, s) = (all[n], all[n].suit);
                        double far = n == 0 ? -5.5 : 4.5 + n % 3 * 1.9, side = n == 0 ? 0.6 : (n - 5.5) * 1.05;
                        c.pos = new Vec3 { x = w.officer.pos.x + fx * far - fz * side, y = c.pos.y, z = w.officer.pos.z + fz * far + fx * side };
                        (s.coming, s.to, s.until, s.behind, s.role) = (false, null, w.t + 6 + n % 4, null, "march");
                        c.yaw = Math.Atan2(w.officer.pos.x - c.pos.x, w.officer.pos.z - c.pos.z);
                        c.path = new List<Vec3>();
                    }
                }
                if (Protest.ThiefOf(w, w.officer) is { } who && w.t > who.suit.at + 1.5) play.Outside = null;
                if (w.tick != tick)
                {
                    tick = w.tick;
                    w.officer.gear ??= new List<string>(Protest.GEAR);
                    if (w.officer.weapon != 3 && Protest.ThiefOf(w, w.officer) == null) w.officer.weapon = 3;
                    h.protest.broke = -1;
                    // (One is enough here.)
                    h.protest.stealAt = w.t is > 2 and < 4 ? w.t : 999;
                }
                // They stand there with their back to the one who comes.
                if (Protest.ThiefOf(w, w.officer) == null && w.t < 9) return;
                var b = MarchBot.Input(w, 0);
                (i.move, i.yaw, i.pitch, i.fire, i.aim, i.sprint, i.interact, i.weapon) = (b.move, b.yaw, b.pitch, b.fire, b.aim, b.sprint, b.interact, b.weapon);
            };
        }

        /// `--call=hot-air:squash --seconds=14`: two belly sandwiches seen from outside. The player stands still for the first and steps away from the second.
        public static void Squash(Play play)
        {
            Thief(play);
            var (input, tick, second) = (play.TestInput, -1.0, -1.0);
            Vec3 stood = null;
            play.Outside = f =>
            {
                var me = play.World.officer.pos;
                stood = stood == null ? new Vec3(me) : new Vec3 { x = stood.x + (me.x - stood.x) * 0.03, y = me.y, z = stood.z + (me.z - stood.z) * 0.03 };
                return (new Vec3 { x = stood.x + 1, y = stood.y + 1.7, z = stood.z + 6.4 }, new Vec3 { x = stood.x, y = stood.y + 0.75, z = stood.z }, 60);
            };
            play.TestInput = i =>
            {
                var w = play.World;
                var p = w.horde.protest;
                if (w.tick != tick)
                {
                    if (tick < 0) input(i);
                    tick = w.tick;
                    (p.stealAt, p.broke) = (999, -1);
                    if (w.t < 1.5) p.squashAt = 1.5;
                    else if (p.squashAt > w.t + 10 && w.t < 9) p.squashAt = w.t + 4.5;
                }
                if (w.t > 7 && Protest.Flanked(w, w.officer) && second < 0) second = w.t;
                i.move = new XZ();
                // Two steps back, just in time.
                if (second >= 0 && w.t > second + 0.3 && w.t < second + 1.2) (i.move, i.sprint) = (new XZ { x = 0, z = -1 }, false);
            };
        }

        /// `--call=hot-air:hydrant --seconds=16`: one of them runs into the hydrant on the corner, seen from across the road, and the others slide down it.
        public static void Hydrant(Play play, int many = 12)
        {
            double tick = -1;
            play.NoRadio = true;
            play.Outside = f => (new Vec3 { x = -5.5, y = 5.2, z = -85 }, new Vec3 { x = 3, y = 0.4, z = -75 }, 58);
            play.TestInput = i =>
            {
                var w = play.World;
                var h = w.horde;
                if (w.tick == tick) return;
                var first = tick < 0;
                tick = w.tick;
                if (first)
                {
                    Protest.AtOnce(w, many);
                    (h.wave, h.toSpawn) = (3, 0);
                    w.officer.pos = new Vec3 { x = 1.5, y = w.officer.pos.y, z = -79 };
                    var all = w.civilians.FindAll(c => c.suit != null && c.state != "gone");
                    for (var n = 0; n < all.Count; n++)
                    {
                        var (c, s) = (all[n], all[n].suit);
                        c.pos = new Vec3 { x = -2.5 + n % 4 * 2, y = c.pos.y, z = -75 + n / 4 * 2.3 };
                        (s.coming, s.to, s.until, s.behind, s.role) = (false, null, w.t + 1, null, "march");
                        c.path = new List<Vec3>();
                    }
                }
                w.officer.gear ??= new List<string>(Protest.GEAR);
                var p = h.protest;
                (p.stealAt, p.squashAt, p.broke) = (999, 999, -1);
                if (w.t < 1) p.gushAt = 1;
            };
        }

        /// `--call=hot-air:dance --seconds=20`: somebody puts a boombox down and they line up. The player waits for the turn and sprays along the row, then walks into the box.
        public static void Dance(Play play)
        {
            Hydrant(play, 8);
            var input = play.TestInput;
            play.Outside = f =>
            {
                var m = play.World.horde.protest;
                if (m.dance < 0 && m.box == null) return (new Vec3 { x = -3.5, y = 3.4, z = -85.5 }, new Vec3 { x = 3.2, y = 0.9, z = -77 }, 56);
                double sin = Math.Sin(m.danceYaw), cos = Math.Cos(m.danceYaw);
                return (new Vec3 { x = m.danceMid.x + sin * 6.4 + cos * 2, y = 2.7, z = m.danceMid.z + cos * 6.4 - sin * 2 }, new Vec3 { x = m.danceMid.x, y = 0.75, z = m.danceMid.z }, 56);
            };
            var tick = -1.0;
            play.TestInput = i =>
            {
                var w = play.World;
                var p = w.horde.protest;
                if (w.tick != tick)
                {
                    if (tick < 0) input(i);
                    tick = w.tick;
                    w.officer.gear ??= new List<string>(Protest.GEAR);
                    (p.stealAt, p.squashAt, p.gushAt, p.broke) = (999, 999, 999, -1);
                    if (w.t < 1) p.danceAt = 1;
                }
            };
        }

        /// `--call=hot-air:loose --seconds=20`: the parade balloon has had its pepper, breaks loose and goes through everybody, seen from the corner.
        public static void Loose(Play play)
        {
            Hydrant(play, 12);
            var input = play.TestInput;
            Vec3 at = null;
            play.Outside = f =>
            {
                var c = play.World.civilians.Find(c => c.suit?.role == "parade" && c.state != "gone");
                if (c != null) at = at == null ? new Vec3(c.pos) : new Vec3 { x = at.x + (c.pos.x - at.x) * 0.04, y = 0, z = at.z + (c.pos.z - at.z) * 0.04 };
                return (new Vec3 { x = at.x - 7.5, y = 4.4, z = at.z - 9.5 }, new Vec3 { x = at.x, y = 2, z = at.z }, 62);
            };
            var tick = -1.0;
            play.TestInput = i =>
            {
                var w = play.World;
                var p = w.horde.protest;
                if (w.tick == tick) return;
                if (tick < 0)
                {
                    input(i);
                    var big = w.civilians.Find(c => c.suit != null && c.state != "gone");
                    (big.suit.size, big.suit.role, big.suit.sign, big.suit.kind, big.suit.look) = (2, "parade", null, "donut", 0);
                    (big.suit.act, big.suit.at, big.suit.end, big.suit.dose) = ("fill", w.t, "loose", 1);
                    big.pos = new Vec3 { x = 1, y = big.pos.y, z = -79 };
                }
                tick = w.tick;
                w.officer.gear ??= new List<string>(Protest.GEAR);
                (p.stealAt, p.squashAt, p.gushAt, p.danceAt, p.broke) = (999, 999, 999, 999, -1);
            };
        }

        /// `--call=hot-air:full`: as many suits as there can be, all at once and nobody going home, with somebody already dressed who sprays. For measuring speed.
        public static void Full(Play play)
        {
            double tick = -1;
            var all = false;
            play.NoRadio = true;
            play.TestInput = i =>
            {
                var w = play.World;
                var h = w.horde;
                if (w.tick != tick)
                {
                    tick = w.tick;
                    w.officer.gear ??= new List<string>(Protest.GEAR);
                    w.officer.pepper = 60;
                    if (h.wave == 1 && !all) (all, h.toSpawn) = (true, Protest.POOL);
                    h.protest.broke = -1;
                }
                var b = MarchBot.Input(w, 0);
                (i.move, i.yaw, i.pitch, i.fire, i.aim, i.sprint, i.interact, i.weapon) = (b.move, b.yaw, b.pitch, b.fire, b.aim, b.sprint, b.interact, b.weapon);
            };
        }

        /// `--call=hot-air:above --seconds=24`: the same biggest crowd, seen from outside. Fourteen seconds beside the officer as they come, five over their heads and five at the height of their feet. (Beside the
        /// officer as they spray.) To see what a bodycam in the middle of it never shows: feet that slide, hands that go into the next suit.
        public static void Above(Play play)
        {
            Full(play);
            play.OutsideMe = true;
            Vec3 mid = null;
            play.Outside = f =>
            {
                var w = play.World;
                var me = w.officer.pos;
                // Where most of them are, followed slowly.
                double x = 0, z = 0, n = 0;
                foreach (var c in w.civilians)
                    if (c.suit != null && c.state != "gone" && c.suit.act == "walk") (x, z, n) = (x + c.pos.x, z + c.pos.z, n + 1);
                if (n > 0) mid = mid == null ? new Vec3 { x = x / n, y = me.y, z = z / n } : new Vec3 { x = mid.x + (x / n - mid.x) * 0.05, y = me.y, z = mid.z + (z / n - mid.z) * 0.05 };
                var at = mid ?? me;
                // From the middle of the crossing, where no tree or wall gets in the way.
                XZ c0 = w.horde.center;
                double ox = c0.x - at.x, oz = c0.z - at.z, l = Math.Max(0.1, Math.Sqrt(ox * ox + oz * oz));
                if (l < 1) (ox, oz, l) = (1, 0, 1);
                if (f.t >= 14 && f.t < 19) return (new Vec3 { x = c0.x + ox / l * 3, y = at.y + 5, z = c0.z + oz / l * 3 }, new Vec3 { x = at.x, y = at.y + 0.6, z = at.z }, 56);
                if (f.t >= 19) return (new Vec3 { x = c0.x + ox / l * 5, y = at.y + 0.75, z = c0.z + oz / l * 5 }, new Vec3 { x = at.x, y = at.y + 0.6, z = at.z }, 46);
                // First they come: from behind the officer, who waits for them.
                return (new Vec3 { x = me.x + 2.4, y = me.y + 2, z = me.z + 2.4 }, new Vec3 { x = me.x - 0.6, y = me.y + 0.8, z = me.z - 0.6 }, 56);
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
                (c.suit.role, c.suit.coming) = ("march", false);
                ids.Add(c.id);
            }
            Civilian Who(int n) => n < ids.Count ? w.civilians.Find(c => c.id == ids[n]) : null;
            for (var n = 0; n < 3; n++)
            {
                // These three wait for their turn.
                var c = Who(n);
                if (c?.suit == null || c.suit.act != "walk") continue;
                (c.suit.to, c.suit.until) = (null, t + 1);
                // Only one of them is ill.
                if (n != 1) c.suit.sickAt = -1;
                c.yaw = n == 1 && t > DRESSED ? Math.Atan2(o.pos.x - c.pos.x, o.pos.z - c.pos.z) : -Math.PI / 2;
                if (n == 1 && t > FIRST - 1 && c.suit.sick <= 0 && c.suit.sickAt < 0) c.suit.sickAt = t;
            }
            if (Who(2)?.suit is { act: "fill" } s && !second) (second, s.end) = (true, "burst");
            // Off over the heads of the others in a wide bend and back, not into a wall.
            if (Who(0)?.suit is { act: "fly" } up) up.veer = SharedMath.Clamp(SharedMath.WrapAngle(-Math.PI / 2 + (t - up.at) * 2.1 - Who(0).yaw) * 3, -4, 4);
            // A short film: both are half full already.
            if (t > DRESSED && Who(0)?.suit is { act: "walk" } first && first.at < DRESSED) first.dose = Math.Max(first.dose, 0.4);
            if (t > SECOND && !second && Who(2)?.suit is { act: "walk" } half) half.dose = Math.Max(half.dose, 0.8);
            if (second && burst < 0) burst = h.protest.broke = t;

            if (o.gear == null || o.gear.Count < Protest.GEAR.Length) i.interact = w.tick % 8 < 4;
            else if (o.weapon != 3) i.weapon = 3;
            var look = new Vec3 { x = from.x - 6, y = 1, z = from.z };
            var spray = t > DRESSED && t < FIRST ? Who(0) : t > SECOND && (burst < 0 || t < burst + 6) ? Who(2) : null;
            // On the way to the next one already, while looking at whoever is ill.
            var next = spray ?? (t >= FIRST && burst < 0 ? Who(2) : null);
            if (next != null)
            {
                double x = next.pos.x + 2.1 - o.pos.x, z = next.pos.z - o.pos.z, l = Math.Sqrt(x * x + z * z);
                if (next.suit.act == "walk" && l > 0.15)
                {
                    double fx = -Math.Sin(yaw), fz = -Math.Cos(yaw);
                    i.move = new XZ { x = (x * -fz + z * fx) / l, z = (x * fx + z * fz) / l };
                }
                i.aim = i.fire = spray != null && next.suit.act == "walk" && l < 0.6;
            }
            if (spray != null)
            {
                look = spray.suit.act == "walk" ? Protest.Fan(spray) : new Vec3 { x = spray.pos.x, y = spray.pos.y + 0.9, z = spray.pos.z };
                // Their fill is wide: a step back for it.
                if (spray.suit.act == "fill" && SharedMath.Dist2d(spray.pos, o.pos) < 3.8) i.move = new XZ { x = 0, z = -0.8 };
            }
            else if (t >= FIRST && t <= SECOND && Who(1) is { } ill) look = new Vec3 { x = ill.pos.x, y = ill.pos.y + 1, z = ill.pos.z };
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
