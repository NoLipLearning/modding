// From packages/sim/src/jump.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Jump2
    {
        public double gravity;
        public double speed;
        /// <summary>Seconds after leaving an edge that a jump still counts, and before landing that a press is kept.</summary>
        public double coyote;
        public double buffer;
        /// <summary>Steps up to this height are walked onto; anything taller is a wall unless you're above it.</summary>
        public double step;
        /// <summary>Mantle: a ledge this high above the feet, right in front, is climbed onto.</summary>
        public double mantleMin;
        public double mantleMax;
        public double mantleReach;
        public double mantleTime;
        /// <summary>Horde only (dev toggle): a big jump with a slow fall.</summary>
        public double bigSpeed;
        public double bigGravity;
    }

    public sealed partial class OfficerJump
    {
        public double vy;
        /// <summary>Seconds since last on the ground.</summary>
        public double air;
        /// <summary>Seconds since jump was pressed (large = no press waiting).</summary>
        public double buf;
        public bool was;
        public OfficerJumpMantle mantle;
    }

    public sealed partial class OfficerJumpMantle
    {
        public double t;
        public double y0;
        public double y1;
        public double x0;
        public double z0;
        public double x1;
        public double z1;
    }

    public static class Jump
    {
        /// <summary>
        /// Plan 13 step 4: the officer can hop and climb low things. Gravity and a small hop, plus two
        /// forgiveness windows (a jump just after walking off an edge, a press just before landing).
        /// </summary>
        public static readonly Jump2 JUMP = new Jump2 {
            gravity = 18,
            speed = 3.6,
            coyote = 0.1,
            buffer = 0.1,
            step = 0.3,
            mantleMin = 0.4,
            mantleMax = 1.2,
            mantleReach = 0.6,
            mantleTime = 0.5,
            bigSpeed = 3,
            bigGravity = 0.45,
        };

        internal static readonly WeakMap<Level, List<double>> tops = new WeakMap<Level, List<double>>();

        /// <summary>How tall each solid is: the highest collider over its footprint (no collider: a full wall).</summary>
        public static List<double> SolidTops(Level level)
        {
            var hit = tops.Get(level);
            if (hit != null) return hit;
            var g = SharedInterior.LevelGeometry(level);
            var @out = g.solids.ConvertAll(
                s =>
                {
                    double top = -1;
                    ColliderGrid.EachBoxOver(
                        g.colliders,
                        s,
                        c =>
                        {
                            var ox = Math.Min(s.maxX, c.center.x + c.half.x) - Math.Max(s.minX, c.center.x - c.half.x);
                            var oz = Math.Min(s.maxZ, c.center.z + c.half.z) - Math.Max(s.minZ, c.center.z - c.half.z);
                            if (ox > 0.05 && oz > 0.05 && c.center.y - c.half.y < 0.2)
                                top = Math.Max(top, c.center.y + c.half.y);
                        }
                    );
                    return top < 0 ? 99 : top;
                }
            );
            tops.Set(level, @out);
            return @out;
        }

        /// <summary>What blocks somebody on the ground, worked out once for each list of solids.</summary>
        internal static readonly WeakMap<List<IAabb>, List<IAabb>> onGround = new WeakMap<List<IAabb>, List<IAabb>>();

        /// <summary>The solids that block someone whose feet are at `y` (low ones they stand on or step over).</summary>
        public static List<IAabb> BlockingSolids(World world, double y)
        {
            var g = StopCar.GeometryNow(world);
            if (y < 0.01)
            {
                var @out = onGround.Get(g.solids);
                if (@out == null)
                {
                    var t = SolidTops(world.level);
                    @out = t.TrueForAll(h => h > JUMP.step)
                        ? g.solids
                        : g.solids.Filter((_, i) => t[(int)i] > JUMP.step);
                    onGround.Set(g.solids, @out);
                }
                return @out;
            }
            var t1 = SolidTops(world.level);
            return g.solids.Filter((_, i) => t1[(int)i] > y + JUMP.step);
        }

        /// <summary>Furthest the ground drops in one tick of a sprint down a steep bank (m).</summary>
        internal const double DOWNHILL = 0.16;

        /// <summary>Ground height under a point for feet at `y` (the tallest top that is not above a step).</summary>
        public static double GroundAt(World world, double x, double z, double y, double r = 0.2)
        {
            var g = StopCar.GeometryNow(world);
            var t = SolidTops(world.level);
            var best = SharedTerrain.HeightAt(world.level, x, z);
            for (int i = 0; i < t.Count; i++)
            {
                var h = t[i];
                if (h > y + JUMP.step || h <= best) continue;
                var s = g.solids[i];
                if (x > s.minX - r && x < s.maxX + r && z > s.minZ - r && z < s.maxZ + r) best = h;
            }
            return best;
        }

        public static OfficerJump JumpOf(Officer o) =>
            o.jump ??= new OfficerJump { vy = 0, air = 0, buf = 9, was = false };

        /// <summary>True when the officer may not jump: seated, down, busy or hurt in the leg.</summary>
        internal static bool Grounded(Officer o)
        {
            return o.seated == true || !o.alive || OfficerWounds.Bandaging(o) || OfficerWounds.Limping(o) || o.strip == true;
        }

        /// <summary>Vertical motion for one tick, after the officer's flat move. Returns true while mantling.</summary>
        public static bool UpdateJump(World world, PlayerInput input, bool big = false)
        {
            var o = world.officer;
            var j = JumpOf(o);
            var press = input.jump == true && !j.was;
            j.was = input.jump == true;
            j.buf = press ? 0 : j.buf + Types.DT;
            if (Grounded(o))
            {
                j.vy = 0;
                j.mantle = null;
                o.pos.y = o.seated == true ? o.pos.y : GroundAt(world, o.pos.x, o.pos.z, o.pos.y);
                return false;
            }
            if (j.mantle != null)
            {
                var m = j.mantle;
                m.t += Types.DT / JUMP.mantleTime;
                var u = Math.Min(1, m.t);
                // Up first (hands on the edge), then over.
                var up = Math.Min(1, u / 0.6);
                var over = Math.Max(0, (u - 0.4) / 0.6);
                o.pos.y = m.y0 + (m.y1 - m.y0) * (1 - (1 - up) * (1 - up));
                o.pos.x = m.x0 + (m.x1 - m.x0) * over;
                o.pos.z = m.z0 + (m.z1 - m.z0) * over;
                o.vel.x = 0;
                o.vel.z = 0;
                if (u >= 1) j.mantle = null;
                return true;
            }
            var floor = GroundAt(world, o.pos.x, o.pos.z, o.pos.y);
            // Walking downhill the feet stay on the slope instead of hopping down it.
            if (SharedTerrain.Hilly(world.level) && j.vy <= 0 && o.pos.y > floor && o.pos.y - floor < DOWNHILL)
                o.pos.y = floor;
            var onGround = o.pos.y <= floor + 1e-3 && j.vy <= 0;
            j.air = onGround ? 0 : j.air + Types.DT;
            var wants = j.buf <= JUMP.buffer;
            if (wants && j.air <= JUMP.coyote)
            {
                j.buf = 9;
                if (TryMantle(world, o, j)) return true;
                j.vy = JUMP.speed * (big ? JUMP.bigSpeed : 1);
                j.air = JUMP.coyote + Types.DT;
                o.crouch = false;
                world.events.Add(
                    Js.Make(new SimEvent { t = world.t, type = "jump" }, o1 =>
                    {
                        o1.Assign(Tag(world));
                    })
                );
            }
            var gravity = JUMP.gravity * (big && j.vy < 0 ? JUMP.bigGravity : 1);
            j.vy -= gravity * Types.DT;
            o.pos.y += j.vy * Types.DT;
            if (o.pos.y <= floor)
            {
                if (j.vy < -4)
                {
                    world.events.Add(
                        Js.Make(new SimEvent { t = world.t, type = "land" }, o2 =>
                        {
                            o2.Assign(Tag(world));
                            o2.hard = j.vy < -9;
                        })
                    );
                }
                o.pos.y = floor;
                j.vy = 0;
            }
            return false;
        }

        /// <summary>A low ledge right in front: climb onto it instead of hopping.</summary>
        internal static bool TryMantle(World world, Officer o, OfficerJump j)
        {
            var fx = -V8.Sin(o.yaw);
            var fz = -V8.Cos(o.yaw);
            var g = StopCar.GeometryNow(world);
            var t = SolidTops(world.level);
            for (int i = 0; i < g.solids.Count; i++)
            {
                var h = t[i] - o.pos.y;
                if (h < JUMP.mantleMin || h > JUMP.mantleMax) continue;
                var s = g.solids[i];
                var x = o.pos.x + fx * JUMP.mantleReach;
                var z = o.pos.z + fz * JUMP.mantleReach;
                if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
                // Land a little past the edge, on top (or just beyond a thin wall).
                var x1 = o.pos.x + fx * (JUMP.mantleReach + 0.35);
                var z1 = o.pos.z + fz * (JUMP.mantleReach + 0.35);
                // Not over the railing into the sea: there is no way back up.
                if (Js.Truthy(SharedTerrain.DropAt(world.level, o.pos.x + fx * 1.4, o.pos.z + fz * 1.4))) continue;
                j.mantle = new OfficerJumpMantle {
                    t = 0,
                    y0 = o.pos.y,
                    y1 = t[i],
                    x0 = o.pos.x,
                    z0 = o.pos.z,
                    x1 = x1,
                    z1 = z1,
                };
                world.events.Add(
                    Js.Make(new SimEvent { t = world.t, type = "mantle" }, o1 =>
                    {
                        o1.Assign(Tag(world));
                    })
                );
                return true;
            }
            return false;
        }

        internal static Tag Tag(World w)
        {
            double oi = w.officers.IndexOf(w.officer);
            return oi > 0 ? new Tag { oi = oi } : new Tag();
        }
    }
}
