// From packages/sim/src/player.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Speed2
    {
        public double crouch;
        public double sprint;
        public double aim;
        public double walk;
    }

    public sealed partial class DropPushIntoWallO
    {
        public Vec3 pos;
        public Vec3 vel;
    }

    public static class Player
    {
        /// <summary>How far the eye moves sideways at full lean, and how much it drops.</summary>
        public const double LEAN_OFFSET = 0.38;

        internal const double LEAN_DROP = 0.06;

        internal const double DRIVER_RADIUS = 0.3;

        /// <summary>The officer's eye (and gun) position, including crouch and lean.</summary>
        public static Vec3 EyeOf(Officer o)
        {
            var rx = V8.Cos(o.yaw);
            var rz = -V8.Sin(o.yaw);
            return new Vec3 {
                x = o.pos.x + rx * o.lean * LEAN_OFFSET,
                y = o.pos.y + (o.seated == true
                    ? 1.12 + (o.perch ?? 0)
                    : (o.crouch ? 0.92 : 1.35) - Math.Abs(o.lean) * LEAN_DROP),
                z = o.pos.z + rz * o.lean * LEAN_OFFSET,
            };
        }

        /// <summary>The player on their feet (and still in the game) closest to a point, or -1 when there is none.</summary>
        public static double NearestPlayer(World world, Vec3 pos)
        {
            double best = -1;
            var far = double.PositiveInfinity;
            world.officers.ForAll(
                (o, i) =>
                {
                    if (o.ai != null || o.away == true || !o.alive) return;
                    var d = V8.Hypot(o.pos.x - pos.x, o.pos.z - pos.z);
                    if (d < far) (far, best) = (d, i);
                }
            );
            return best;
        }

        /// <summary>True when a point is inside a solid footprint (with margin).</summary>
        internal static bool Blocked(World world, double x, double z, double m)
        {
            return StopCar.GeometryNow(world).solids.Exists(
                s => x > s.minX - m
                && x < s.maxX + m
                && z > s.minZ - m
                && z < s.maxZ + m
            );
        }

        /// <summary>Leans toward the input, but never pushes the eye into a wall.</summary>
        internal static void UpdateLean(World world, double want)
        {
            var o = world.officer;
            var target = Math.Max(-1, Math.Min(1, want));
            var rx = V8.Cos(o.yaw);
            var rz = -V8.Sin(o.yaw);
            for (int k = 0; k < 4
            && target != 0; k++)
            {
                var x = o.pos.x + rx * target * LEAN_OFFSET;
                var z = o.pos.z + rz * target * LEAN_OFFSET;
                if (!Blocked(world, x, z, 0.12)) break;
                target *= 0.5;
                if (Math.Abs(target) < 0.1) target = 0;
            }
            o.lean = SharedMath.Damp(o.lean, target, 10, Types.DT);
            if (Math.Abs(o.lean) < 1e-3) o.lean = 0;
        }

        /// <summary>The officer can't walk through the driver once he's out of the car and on his feet.</summary>
        internal static void CollideDriver(World world)
        {
            var o = world.officer;
            var d = world.driver;
            if (d.state == "in_car" || d.ragdoll != null || d.state == "prone" || d.state == "down") return;
            var dx = o.pos.x - d.pos.x;
            var dz = o.pos.z - d.pos.z;
            var dist = V8.Hypot(dx, dz);
            var min = OFFICER_RADIUS + DRIVER_RADIUS;
            if (dist >= min || dist < 1e-6) return;
            o.pos.x = d.pos.x + dx / dist * min;
            o.pos.z = d.pos.z + dz / dist * min;
        }

        /// <summary>Standing civilians are solid too.</summary>
        internal static void CollideCivilians(World world)
        {
            var o = world.officer;
            foreach (var c in world.civilians)
            {
                // A crowd makes way (Mobs.cs): nobody is ever walled in by people.
                if (c.state == "gone" || c.state == "down" || c.mob != null) continue;
                var dx = o.pos.x - c.pos.x;
                var dz = o.pos.z - c.pos.z;
                var dist = V8.Hypot(dx, dz);
                var min = OFFICER_RADIUS + DRIVER_RADIUS;
                if (dist >= min || dist < 1e-6) continue;
                o.pos.x = c.pos.x + dx / dist * min;
                o.pos.z = c.pos.z + dz / dist * min;
            }
        }

        /// <summary>
        /// The people in the street too: they were walked straight through (Eric, Dec 26: "dont clip interact with the
        /// world"). Whoever is free to move steps aside, so nobody can block a door.
        /// </summary>
        internal static void CollideWalkers(World world)
        {
            var o = world.officer;
            var min = OFFICER_RADIUS + DRIVER_RADIUS;
            foreach (var w in world.walkers.Each())
            {
                if (w.down == true || StreetStop.OffStreet(w) || w.ride != null) continue;
                var dx = o.pos.x - w.pos.x;
                var dz = o.pos.z - w.pos.z;
                var dist = V8.Hypot(dx, dz);
                if (dist >= min || dist < 1e-6) continue;
                if (w.post == null && w.job == null) PersonalSpace.MakeRoom(world, w.pos, new Vec3(o.pos), min);
                var far = Math.Min(min, Math.Max(dist, min - 0.12) + 0.04);
                if (dist >= far) continue;
                o.pos.x = w.pos.x + dx / dist * far;
                o.pos.z = w.pos.z + dz / dist * far;
            }
        }

        public const double OFFICER_RADIUS = 0.35;

        internal static readonly Speed2 SPEED = new Speed2 { crouch = 1.3, sprint = 5.7, aim = 1.7, walk = 2.5 };

        /// <summary>How fast walking speed is reached, how fast a sprint builds, and how fast you stop (1/s, see `damp`).</summary>
        internal const double WALK_BUILD = 9;

        internal const double SPRINT_BUILD = 5;

        internal const double STOP_RATE = 14;

        /// <summary>
        /// After the walls pushed you out, forget the part of your speed that was going into them (plan 16
        /// M1). You still slide along the wall; you just don't keep pressing into it, so you don't lurch
        /// forward when a wall or a car ends, and stopping beside one is clean.
        /// </summary>
        internal static void DropPushIntoWall(IDropPushIntoWallO o, XZ moved)
        {
            var px = o.pos.x - moved.x;
            var pz = o.pos.z - moved.z;
            var d = V8.Hypot(px, pz);
            if (d < 1e-6) return;
            var nx = px / d;
            var nz = pz / d;
            var into = o.vel.x * nx + o.vel.z * nz;
            if (into >= 0) return;
            o.vel.x -= nx * into;
            o.vel.z -= nz * into;
        }

        /// <summary>Pushes a point out of every solid footprint (circle vs. axis-aligned box) and clamps to level bounds.</summary>
        public static void Collide(Vec3 p, double r, List<IAabb> solids, IAabb bounds)
        {
            var far = r + 1e-6;
            // Asked by everybody on foot, many times a step, of every wall in town: plain numbers, read in a row.
            var edges = Edges(solids);
            for (int i = 0, e = 0; i < solids.Count; i++, e += 4)
            {
                // Most of the town is nowhere near.
                if (p.x < edges[e] - far || p.x > edges[e + 1] + far || p.z < edges[e + 2] - far || p.z > edges[e + 3] + far)
                    continue;
                var s = solids[i];
                var nx = SharedMath.Clamp(p.x, s.minX, s.maxX);
                var nz = SharedMath.Clamp(p.z, s.minZ, s.maxZ);
                var dx = p.x - nx;
                var dz = p.z - nz;
                var d2 = dx * dx + dz * dz;
                if (d2 >= r * r) continue;
                if (d2 > 1e-8)
                {
                    var d = Math.Sqrt(d2);
                    p.x = nx + dx / d * r;
                    p.z = nz + dz / d * r;
                }
                else
                {
                    var l = p.x - s.minX;
                    var rr = s.maxX - p.x;
                    var b = p.z - s.minZ;
                    var f = s.maxZ - p.z;
                    var mn = Math.Min(Math.Min(Math.Min(l, rr), b), f);
                    if (mn == l) p.x = s.minX - r;
                    else if (mn == rr) p.x = s.maxX + r;
                    else if (mn == b) p.z = s.minZ - r;
                    else p.z = s.maxZ + r;
                }
            }
            p.x = SharedMath.Clamp(p.x, bounds.minX, bounds.maxX);
            p.z = SharedMath.Clamp(p.z, bounds.minZ, bounds.maxZ);
        }

        static readonly WeakMap<List<IAabb>, double[]> edgesOf = new WeakMap<List<IAabb>, double[]>();

        /// <summary>The four edges of every box of a list, which never change once it is made (least and most x, then z).</summary>
        static double[] Edges(List<IAabb> solids)
        {
            var e = edgesOf.Get(solids);
            if (e != null && e.Length == solids.Count * 4) return e;
            e = new double[solids.Count * 4];
            for (var i = 0; i < solids.Count; i++)
            {
                var s = solids[i];
                e[i * 4] = s.minX;
                e[i * 4 + 1] = s.maxX;
                e[i * 4 + 2] = s.minZ;
                e[i * 4 + 3] = s.maxZ;
            }
            edgesOf.Set(solids, e);
            return e;
        }

        /// <summary>Officers on a co-op call don't walk through each other: this one steps aside.</summary>
        internal static void CollideOfficers(World world)
        {
            var o = world.officer;
            var min = OFFICER_RADIUS * 2;
            foreach (var other in world.officers)
            {
                if (other == o) continue;
                var dx = o.pos.x - other.pos.x;
                var dz = o.pos.z - other.pos.z;
                var d = V8.Hypot(dx, dz);
                if (d >= min) continue;
                // Exactly on top of each other (a spawn glitch): push out along the officer's right.
                var nx = d > 1e-6 ? dx / d : V8.Cos(o.yaw);
                var nz = d > 1e-6 ? dz / d : -V8.Sin(o.yaw);
                o.pos.x = other.pos.x + nx * min;
                o.pos.z = other.pos.z + nz * min;
            }
        }

        public static void UpdateOfficerMovement(World world, PlayerInput input)
        {
            var o = world.officer;
            if (!o.alive)
            {
                // On the ground you can still look around.
                if (o.down != null)
                {
                    o.yaw = input.yaw;
                    o.pitch = input.pitch;
                }
                o.deathT += Types.DT;
                o.vel.x *= 0.9;
                o.vel.z *= 0.9;
                return;
            }
            // A spike strip takes both hands: nothing can be drawn while carrying one.
            if (o.strip == true || o.hose != null || o.ext != null) o.weapon = 0;
            else if (input.weapon != null
                && (input.weapon != 4
                || o.longGun != null)
                && !(input.weapon == 1
                && o.disarmed == true))
                o.weapon = input.weapon.Value;
            else if (input.aim && o.weapon == 0 && o.disarmed != true) o.weapon = 1;
            if (input.crouchToggle) o.crouch = !o.crouch;
            if (input.flashlightToggle) o.fl = !o.fl;
            o.yaw = input.yaw;
            o.pitch = SharedMath.Clamp(input.pitch, -1.35, 1.35);

            var fx = input.move.x;
            var fz = input.move.z;
            var l = V8.Hypot(fx, fz);
            if (l > 1)
            {
                fx /= l;
                fz /= l;
            }
            var aiming = input.aim && o.weapon != 0;
            // A leg hit means no sprinting, and wounds slow the walk (plan O2).
            var sprint = input.sprint && fz > 0 && !aiming && !OfficerWounds.Limping(o) && !OfficerWounds.Bandaging(o);
            if (sprint && o.crouch) o.crouch = false;
            var speed = (o.crouch
                ? SPEED.crouch
                : sprint ? SPEED.sprint : aiming ? SPEED.aim : SPEED.walk) * OfficerWounds.WoundSpeed(o);
            var sy = V8.Sin(o.yaw);
            var cy = V8.Cos(o.yaw);
            // forward = (-sin yaw, -cos yaw); right = (cos yaw, -sin yaw)
            var wx = (-sy * fz + cy * fx) * speed;
            var wz = (-cy * fz - sy * fx) * speed;
            // Weight, then control: speeding up takes a moment (a sprint builds over half a second), letting go
            // stops you quickly but not dead (plan 16 Track M).
            var speedingUp = V8.Hypot(wx, wz) >= V8.Hypot(o.vel.x, o.vel.z) - 0.05;
            var rate = speedingUp ? (sprint ? SPRINT_BUILD : WALK_BUILD) : STOP_RATE;
            o.vel.x = SharedMath.Damp(o.vel.x, wx, rate, Types.DT);
            o.vel.z = SharedMath.Damp(o.vel.z, wz, rate, Types.DT);
            if (Jump.UpdateJump(world, input, world.opts.horde == true && world.opts.bigJump == true)) return;
            o.pos.x += o.vel.x * Types.DT;
            o.pos.z += o.vel.z * Types.DT;
            var moved = new XZ { x = o.pos.x, z = o.pos.z };
            CollideDriver(world);
            CollideCivilians(world);
            CollideWalkers(world);
            CollideOfficers(world);
            VehicleRules.CollideCars(world, o.pos, OFFICER_RADIUS);
            Doors.CollideDoors(world, o.pos, OFFICER_RADIUS);
            Collide(o.pos, OFFICER_RADIUS, Jump.BlockingSolids(world, o.pos.y), world.level.bounds);
            DropPushIntoWall(o, moved);
            UpdateLean(world, sprint ? 0 : input.lean ?? 0);
            o.aimBlend = SharedMath.Damp(o.aimBlend, aiming ? 1 : 0, 11, Types.DT);
            o.recoil = SharedMath.Damp(o.recoil, 0, 10, Types.DT);
        }
    }
}
