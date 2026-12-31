// From packages/sim/src/rooms.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class RoomState
    {
        public string id;
        public List<bool> seen;
        public bool cleared;
    }

    public sealed partial class RoomSamples
    {
        public string id;
        public string name;
        public List<Vec3> points;
    }

    public static class Rooms
    {
        /// <summary>Sample spacing, height, how wide the bodycam "sees", how far, and how much of a room must be seen.</summary>
        internal const double GRID = 0.75;

        internal const double SAMPLE_Y = 1;

        internal const double VIEW_HALF = 1;

        internal const double RANGE = 14;

        public const double CLEAR_SHARE = 0.85;

        internal const double CHECK_EVERY = 3;

        /// <summary>The suspect counts as under control in these states (a room can be cleared with them in it).</summary>
        internal static readonly List<string> CONTROLLED = new List<string> {
            "cuffed",
            "prone",
            "kneeling",
            "tased",
            "down",
        };

        internal static readonly WeakMap<Level, List<RoomSamples>> cache = new WeakMap<Level, List<RoomSamples>>();

        /// <summary>Grid points across every clearable room's floor (not inside furniture or walls), cached per level.</summary>
        public static List<RoomSamples> RoomSamples(Level level)
        {
            var hit = cache.Get(level);
            if (hit != null) return hit;
            var solids = SharedInterior.LevelGeometry(level).solids;
            bool Free(double x, double z) => !solids.Exists(s => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ);
            var @out = (level.interior?.rooms ?? new List<Room>()).FindAll(r => r.clearable != false).ConvertAll(
                r =>
                {
                    var points = new List<Vec3>();
                    foreach (var a in r.areas.Each())
                        for (double x = a.minX + GRID / 2; x < a.maxX; x += GRID)
                            for (double z = a.minZ + GRID / 2; z < a.maxZ; z += GRID)
                                if (Free(x, z)) points.Add(new Vec3 { x = x, y = SAMPLE_Y, z = z });
                    return new RoomSamples { id = r.id, name = r.name, points = points };
                }
            ).FindAll(r => r.points.Count > 0);
            cache.Set(level, @out);
            return @out;
        }

        public static List<RoomState> InitRooms(Level level)
        {
            return RoomSamples(level).ConvertAll(
                r => new RoomState { id = r.id, seen = r.points.ConvertAll(_1 => false), cleared = false }
            );
        }

        /// <summary>Share of a room's floor the officer has seen so far (0-1).</summary>
        public static double RoomSeen(RoomState st)
        {
            double n = 0;
            foreach (var x in st.seen) if (x) n++;
            return st.seen.Count != 0 ? n / st.seen.Count : 1;
        }

        /// <summary>
        /// Marks what the bodycam can see, and clears a room once most of it has been seen and the
        /// suspect isn't loose inside it. The officer calls it out ("Kitchen clear!").
        /// </summary>
        public static void UpdateRooms(World world)
        {
            if (world.rooms.Count == 0 || world.tick % CHECK_EVERY != 0 || !world.officer.alive) return;
            var o = world.officer;
            var eye = Player.EyeOf(o);
            var fx = -V8.Sin(o.yaw);
            var fz = -V8.Cos(o.yaw);
            var cosHalf = V8.Cos(VIEW_HALF);
            var samples = RoomSamples(world.level);
            var d = world.driver;
            var suspectRoom = SharedInterior.RoomAt(world.level, d.pos.x, d.pos.z);
            samples.ForAll(
                (r, ri) =>
                {
                    var st = world.rooms[(int)ri];
                    if (st.cleared) return;
                    r.points.ForAll(
                        (p, i) =>
                        {
                            if (st.seen.At(i) == true) return;
                            var dx = p.x - eye.x;
                            var dz = p.z - eye.z;
                            var dist = V8.Hypot(dx, dz);
                            if (dist > RANGE) return;
                            if (dist > 0.4 && (dx * fx + dz * fz) / dist < cosHalf) return;
                            if (Raycast.LineOfSight(world, eye, p)) st.seen.Put(i, true);
                        }
                    );
                    var loose = suspectRoom == r.id
                    && !CONTROLLED.Contains(d.state)
                    && !d.escaped;
                    if (!loose && RoomSeen(st) >= CLEAR_SHARE)
                    {
                        st.cleared = true;
                        world.events.Add(new SimEvent { t = world.t, type = "roomCleared", id = r.id, name = r.name });
                        if (WorthCalling(world, r.id))
                            DialogueFloor.Say(
                                world,
                                new Line { type = "speak", who = "officer", text = $"{r.name} clear!" }
                            );
                    }
                }
            );
        }

        internal const double COMPANY_M = 5;

        /// <summary>Clearing rooms is for looking for somebody: not over a talk with them, nor with people standing there.</summary>
        internal static bool WorthCalling(World world, string room)
        {
            if (Js.Truthy(world.incident.scenes?.Count) && !CONTROLLED.Contains(world.driver.state)) return false;
            return !world.civilians.Exists(
                c => c.state != "gone"
                && c.hp > 0
                && (SharedInterior.RoomAt(world.level, c.pos.x, c.pos.z) == room
                || SharedMath.Dist2d(c.pos, world.officer.pos) < COMPANY_M)
            );
        }

        /// <summary>A kicked-in door startles a suspect who can see or hear it close by.</summary>
        public static void StartleFromKick(World world, double i)
        {
            Startle(world, i, 1, true);
        }

        /// <summary>One slamming shut goes right through a small house: he hears it in the next room too. He shouts about it once.</summary>
        public static void StartleFromSlam(World world, double i, bool aloud)
        {
            Startle(world, i, 0.6, aloud, true);
        }

        internal static void Startle(World world, double i, double hard, bool aloud, bool through = false)
        {
            var def = world.level.doors[(int)i];
            var d = world.driver;
            var mid = new Vec3 {
                x = def.hinge.x + V8.Cos(def.rotY) * def.width / 2,
                y = 1.2,
                z = def.hinge.z - V8.Sin(def.rotY) * def.width / 2,
            };
            var dist = V8.Hypot(d.pos.x - mid.x, d.pos.z - mid.z);
            if (dist > 8 || d.state == "cuffed" || d.state == "down" || d.state == "in_car") return;
            var close = through || dist < 4 || Raycast.LineOfSight(
                world,
                mid,
                new Vec3 { x = d.pos.x, y = 1.2, z = d.pos.z }
            );
            if (!close) return;
            DriverMood.Bump(world, "fear", 12 * hard);
            DriverMood.Bump(world, "panic", 10 * hard);
            d.flinch = Math.Max(d.flinch, 0.6 * hard);
            if (aloud) DriverActions.DriverSay(world, "Whoa! What the hell!", true);
        }
    }
}
