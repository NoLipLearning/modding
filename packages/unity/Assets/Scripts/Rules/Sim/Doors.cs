// From packages/sim/src/doors.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Officer
    {
        // One-based panel index, positive during wind-up, negative during recovery.
        public int kickPanel;
    }

    public static class Doors
    {
        public static bool NewKick;
        public const double Contact = 5.0 / 30;
        internal const double SWING = 5;

        internal const double THICK = 0.05;

        public const double USE_RANGE = 1.4;

        /// <summary>Panel end points for a door at its current swing angle (three.js Y rotation convention).</summary>
        public static List<Vec3> DoorSegment(Door def, double angle)
        {
            var a = def.rotY + angle;
            var b = new Vec3 {
                x = def.hinge.x + V8.Cos(a) * def.width,
                y = 0,
                z = def.hinge.z - V8.Sin(a) * def.width,
            };
            return new List<Vec3> { new Vec3(def.hinge), b };
        }

        /// <summary>Whether a ray passes close enough to a door's hinge to touch the panel at any angle (quick, never misses one).</summary>
        public static bool DoorNearRay(Door def, Vec3 ro, Vec3 rd, double max)
        {
            var hx = def.hinge.x - ro.x;
            var hz = def.hinge.z - ro.z;
            var flat = rd.x * rd.x + rd.z * rd.z;
            var t = flat > 1e-12 ? Math.Max(0, Math.Min(max, (hx * rd.x + hz * rd.z) / flat)) : 0;
            var dx = hx - rd.x * t;
            var dz = hz - rd.z * t;
            var reach = def.width + 0.05;
            return dx * dx + dz * dz <= reach * reach;
        }

        internal static Vec3 ClosestOnSegment(Vec3 p, Vec3 a, Vec3 b)
        {
            var abx = b.x - a.x;
            var abz = b.z - a.z;
            var l2 = Js.Or(abx * abx + abz * abz, 1);
            var t = Math.Max(0, Math.Min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / l2));
            return new Vec3 { x = a.x + abx * t, y = 0, z = a.z + abz * t };
        }

        /// <summary>The middle of the nearest shut door within `reach` metres, if there is one.</summary>
        public static Vec3 ShutDoorAt(World world, Vec3 p, double reach)
        {
            Vec3 best = null;
            (world.level.doors ?? new List<Door>()).ForAll(
                (def, i) =>
                {
                    if (world.doors[(int)i].open) return;
                    var part1 = DoorSegment(def, 0);
                    var a = part1[0];
                    var b = part1[1];
                    var mid = new Vec3 { x = (a.x + b.x) / 2, y = 0, z = (a.z + b.z) / 2 };
                    var far = V8.Hypot(mid.x - p.x, mid.z - p.z);
                    if (far >= reach) return;
                    reach = far;
                    best = mid;
                }
            );
            return best;
        }

        /// <summary>Distance (XZ) from a point to a door panel as it stands now.</summary>
        public static double DoorDistance(World world, double i, Vec3 p)
        {
            if (world.doors[(int)i].off != null) return double.PositiveInfinity;
            var def = world.level.doors[(int)i];
            var part1 = DoorSegment(def, world.doors[(int)i].angle);
            var a = part1[0];
            var b = part1[1];
            var c = ClosestOnSegment(p, a, b);
            return V8.Hypot(p.x - c.x, p.z - c.z);
        }

        /// <summary>A door so far from `p` that no part of it is within `reach`, wherever it has swung (quick, never wrong about a near one).</summary>
        internal static bool DoorFar(Door def, Vec3 p, double reach)
        {
            var dx = p.x - def.hinge.x;
            var dz = p.z - def.hinge.z;
            var most = Math.Abs(def.width) + reach + 0.01;
            return dx * dx + dz * dz > most * most;
        }

        /// <summary>Where (0-1 along a to b) the walk a to b runs into a door that is shut, or null.</summary>
        public static double? ShutDoorCrossing(World world, Vec3 a, Vec3 b)
        {
            double? best = null;
            (world.level.doors ?? new List<Door>()).ForAll(
                (def, i) =>
                {
                    var st = world.doors.At(i);
                    if (st == null || st.open || Math.Abs(st.angle) > 0.3) return;
                    var part1 = DoorSegment(def, st.angle);
                    var p = part1[0];
                    var q = part1[1];
                    var rx = b.x - a.x;
                    var rz = b.z - a.z;
                    var sx = q.x - p.x;
                    var sz = q.z - p.z;
                    var den = rx * sz - rz * sx;
                    if (Math.Abs(den) < 1e-9) return;
                    var t = ((p.x - a.x) * sz - (p.z - a.z) * sx) / den;
                    var u = ((p.x - a.x) * rz - (p.z - a.z) * rx) / den;
                    if (t >= 0 && t <= 1 && u >= -0.05 && u <= 1.05 && (best == null || t < best.Value)) best = t;
                }
            );
            return best;
        }

        /// <summary>Pushes a circle out of every door panel. `barge`: open ones are knocked aside and never hold him up.</summary>
        public static void CollideDoors(World world, Vec3 p, double r, bool barge = false)
        {
            var defs = world.level.doors ?? new List<Door>();
            defs.ForAll(
                (def, i) =>
                {
                    if (barge && world.doors[(int)i].open || world.doors[(int)i].off != null) return;
                    // Too far from the hinge for any part of the panel to reach.
                    if (V8.Hypot(p.x - def.hinge.x, p.z - def.hinge.z) > def.width + r + THICK + 0.01) return;
                    var part1 = DoorSegment(def, world.doors[(int)i].angle);
                    var a = part1[0];
                    var b = part1[1];
                    var c = ClosestOnSegment(p, a, b);
                    var dx = p.x - c.x;
                    var dz = p.z - c.z;
                    var d = V8.Hypot(dx, dz);
                    var min = r + THICK;
                    if (d >= min) return;
                    if (d < 1e-6)
                    {
                        // Exactly on the panel: push along its normal.
                        var nx = -(b.z - a.z);
                        var nz = b.x - a.x;
                        var nl = Js.Or(V8.Hypot(nx, nz), 1);
                        p.x = c.x + nx / nl * min;
                        p.z = c.z + nz / nl * min;
                        return;
                    }
                    p.x = c.x + dx / d * min;
                    p.z = c.z + dz / d * min;
                }
            );
        }

        /// <summary>The nearest door the officer can reach, or -1.</summary>
        public static double NearestDoor(World world)
        {
            double best = -1;
            var bestD = USE_RANGE;
            (world.level.doors ?? new List<Door>()).ForAll(
                (def, i) =>
                {
                    if (DoorFar(def, world.officer.pos, bestD)) return;
                    var d = DoorDistance(world, i, world.officer.pos);
                    if (d < bestD)
                    {
                        bestD = d;
                        best = i;
                    }
                }
            );
            return best;
        }

        /// <summary>How far a peeked door opens (radians), and how much faster a kicked door swings.</summary>
        public const double PEEK_ANGLE = 0.32;

        /// <summary>How long it takes to carry a door that came off to the wall beside it (s).</summary>
        internal const double LIFT_S = 1.6;

        internal const double KICK_SWING = 4;

        public const double KICK_COOLDOWN = 0.9;

        public static void DoorEvent(World world, double i, string how = null)
        {
            var st = world.doors[(int)i];
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "door",
                    id = world.level.doors[(int)i].id,
                    open = st.open
                    || st.peek,
                    how = Js.Truthy(how) ? how : null,
                }
            );
        }

        /// <summary>
        /// Doors swing away from whoever opens them (plan W12), so walking through never means backing up
        /// round the panel. Only a closed door picks its way; a gate keeps the way it was built.
        /// </summary>
        internal static void SwingAway(World world, double i, Vec3 from = null)
        {
            from ??= world.officer.pos;
            var def = world.level.doors[(int)i];
            var st = world.doors[(int)i];
            if (def.kind == "gate" || st.angle != 0) return;
            // A positive angle moves the panel toward -(sin rotY, cos rotY) from its closed line.
            var side = -(from.x - def.hinge.x) * V8.Sin(def.rotY) - (from.z - def.hinge.z) * V8.Cos(def.rotY);
            var toward = Js.Sign(side) == Js.Sign(def.openAngle);
            if (toward) st.dir = -1;
            else st.dir = null;
        }

        /// <summary>The angle a door swings to when open, the way it was opened.</summary>
        internal static double OpenTo(Door def, DoorState st) => Js.Truthy(st.dir) ? -def.openAngle : def.openAngle;

        /// <summary>X on a door: open or close it. A locked door stays shut and says so.</summary>
        public static void ToggleDoor(World world, double i)
        {
            var st = world.doors[(int)i];
            if (st.locked)
            {
                world.events.Add(new SimEvent { t = world.t, type = "doorLocked", id = world.level.doors[(int)i].id });
                return;
            }
            // A cracked door opens the rest of the way; otherwise X flips it.
            if (!st.open && !st.peek) SwingAway(world, i);
            st.open = st.peek ? true : !st.open;
            st.peek = false;
            DoorEvent(world, i);
        }

        /// <summary>Cracks a closed door open a hand's width to look through, or closes a cracked one. Gates don't peek.</summary>
        public static void PeekDoor(World world, double i)
        {
            var def = world.level.doors[(int)i];
            var st = world.doors[(int)i];
            if (def.kind == "gate" || st.open) return;
            if (st.locked)
            {
                world.events.Add(new SimEvent { t = world.t, type = "doorLocked", id = def.id });
                return;
            }
            if (!st.peek) SwingAway(world, i);
            st.peek = !st.peek;
            DoorEvent(world, i, "peek");
        }

        /// <summary>
        /// Unlocks and opens every door with this id (or `&lt;building&gt;:id`): someone inside was talked into
        /// opening it. Returns how many it opened.
        /// </summary>
        public static double UnlockDoor(World world, string id)
        {
            double n = 0;
            (world.level.doors ?? new List<Door>()).ForAll(
                (d, i) =>
                {
                    if (d.id != id && !d.id.Ends($":{id}")) return;
                    var st = world.doors[(int)i];
                    if (!st.locked && st.open) return;
                    st.locked = false;
                    st.peek = false;
                    st.open = true;
                    DoorEvent(world, i);
                    n++;
                }
            );
            return n;
        }

        /// <summary>
        /// Takes a door clean off its hinges (`lift` in a trigger): whoever pulled is left holding it, and it is stood against
        /// the wall on their side. From then on there is only the doorway. Returns how many it took off.
        /// </summary>
        public static double LiftDoor(World world, string id)
        {
            double n = 0;
            (world.level.doors ?? new List<Door>()).ForAll(
                (d, i) =>
                {
                    if (d.id != id && !d.id.Ends($":{id}")) return;
                    var st = world.doors[(int)i];
                    if (st.off != null) return;
                    var o = world.officer.pos;
                    var side = (o.x - d.hinge.x) * V8.Sin(d.rotY) + (o.z - d.hinge.z) * V8.Cos(d.rotY);
                    st.off = 0;
                    st.offSide = side < 0 ? -1 : 1;
                    st.open = true;
                    st.locked = false;
                    st.peek = false;
                    st.angle = 0;
                    st.sticky = null;
                    DoorEvent(world, i, "kick");
                    n++;
                }
            );
            return n;
        }

        /// <summary>Kicks a door open, breaking a lock. Returns whether it did anything.</summary>
        public static bool KickDoor(World world, double i)
        {
            var def = world.level.doors[(int)i];
            var st = world.doors[(int)i];
            var o = world.officer;
            if (def.kind == "gate" || st.open || world.t < o.kickReadyAt) return false;
            o.kickReadyAt = world.t + KICK_COOLDOWN;
            if (NewKick)
            {
                o.kickPanel = (int)i + 1;
                return true;
            }
            Strike(world, i, st);
            return true;
        }

        static void Strike(World world, double i, DoorState st)
        {
            SwingAway(world, i);
            st.locked = false;
            st.peek = false;
            st.open = true;
            st.fast = true;
            // Off its hinges now: it stays where it is.
            st.sticky = null;
            DoorEvent(world, i, "kick");
        }

        /// <summary>Notes who it was that opened a door by walking into it, so a hand goes to it (`jolts.ts`).</summary>
        public static void OpenedBy(World world, double i, Vec3 pos)
        {
            var j = world.jolts ??= new Jolts { at = 0, had = new Table<JoltsHad>(), look = new Table<JoltsLook>() };
            (j.opened ??= new List<JoltsOpened>()).Add(
                new JoltsOpened { id = world.level.doors[(int)i].id, x = pos.x, z = pos.z }
            );
        }

        /// <summary>
        /// Somebody running for it goes through the door in front of him: he turns the lock or puts his shoulder to it,
        /// and it swings away from him. Without this he ran on the spot against a locked door, or one opening on him.
        /// </summary>
        public static void BurstDoors(World world, Vec3 pos)
        {
            (world.level.doors ?? new List<Door>()).ForAll(
                (def, i) =>
                {
                    var st = world.doors[(int)i];
                    if (st.open || DoorFar(def, pos, 0.9) || def.kind == "gate" || DoorDistance(world, i, pos) > 0.9) return;
                    SwingAway(world, i, pos);
                    st.locked = false;
                    st.peek = false;
                    st.open = true;
                    st.fast = true;
                    DoorEvent(world, i);
                    OpenedBy(world, i, pos);
                }
            );
        }

        /// <summary>Can the officer kick a door right now (the nearest one, if it's a closed door)?</summary>
        public static double KickableDoor(World world)
        {
            if (!world.officer.alive) return -1;
            var i = NearestDoor(world);
            if (i < 0) return -1;
            var def = world.level.doors[(int)i];
            return def.kind == "gate" || world.doors[(int)i].open ? -1 : i;
        }

        /// <summary>Swings doors toward open, cracked or closed.</summary>
        public static void UpdateDoors(World world)
        {
            (world.level.doors ?? new List<Door>()).ForAll(
                (def, i) =>
                {
                    var st = world.doors[(int)i];
                    if (st.off != null)
                    {
                        st.off = Math.Min(1, st.off.Value + Types.DT / LIFT_S);
                        return;
                    }
                    var to = OpenTo(def, st);
                    var target = st.open ? to : st.peek ? Js.Sign(to) * PEEK_ANGLE : 0;
                    var d = target - st.angle;
                    var rate = SWING * (st.fast ? KICK_SWING : 1);
                    st.angle += Js.Sign(d) * Math.Min(Math.Abs(d), rate * Types.DT);
                    if (Math.Abs(target - st.angle) < 1e-9) st.fast = false;
                }
            );
            if (!NewKick) return;
            for (int seat = 0; seat < world.officers.Count; seat++)
            {
                var o = world.officers[seat];
                if (o.kickPanel <= 0 || world.t + 1e-8 < o.kickReadyAt - KICK_COOLDOWN + Contact) continue;
                int index = o.kickPanel - 1;
                o.kickPanel = 0;
                if (!o.alive || o.away == true || o.seated == true || index >= world.doors.Count) continue;
                var panel = world.doors[index];
                if (panel.open || DoorDistance(world, index, o.pos) > USE_RANGE + .01) continue;
                o.kickPanel = -index - 1;
                // Resolve once, in seat order. The lock, sound and startle all wait for contact.
                WorldRules.AsOfficer(world, seat, () =>
                {
                    Strike(world, index, panel);
                    panel.angle += Js.Sign(OpenTo(world.level.doors[index], panel) - panel.angle) * .012;
                    Rooms.StartleFromKick(world, index);
                });
            }
        }
    }
}
