// From packages/sim/src/stickyDoors.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DoorToHoldResult
    {
        public double i;
        public Vec3 at;
    }

    public static class StickyDoors
    {
        /// <summary>
        /// A door that will not stay open by itself (`stickyDoors` in a call). Somebody standing at it holds it. When they
        /// walk off it slams, and whoever is inside hears that. So with two officers, one holds it while the other
        /// goes in and talks. Nobody ever needs a partner for it (Eric, Dec 24): alone, the use key kicks a wedge
        /// under it, which creaks and slips out after a while, and Unit 14 comes and holds it if he was called.
        /// </summary>
        public const double HOLD_REACH = 1.35;

        /// <summary>How long it hangs there once let go of.</summary>
        public const double LET_GO_S = 0.7;

        /// <summary>How long a wedge lasts, and from when it can be heard going.</summary>
        public const double WEDGE_S = 40;

        public const double SLIPPING_S = 10;

        /// <summary>Once he is dealt with or on the run, a door is just a door again: nobody wants it slamming on the stretcher.</summary>
        internal static readonly List<string> DONE = new List<string> { "cuffed", "down", "prone", "kneeling", "flee" };

        public static bool DoorsStick(World world) =>
            !world.mission.ended
            && !world.driver.escaped
            && !DONE.Contains(world.driver.state);

        public static bool IsSticky(World world, double i) => world.doors.At(i)?.sticky == true && DoorsStick(world);

        /// <summary>Seconds left on the wedge under door `i`, or 0.</summary>
        public static double WedgeLeft(World world, double i) =>
            Math.Max(0, (world.doors.At(i)?.wedgeUntil ?? 0) - world.t);

        internal static Vec3 Middle(World world, double i)
        {
            var part1 = Doors.DoorSegment(world.level.doors[(int)i], 0);
            var a = part1[0];
            var b = part1[1];
            return new Vec3 { x = (a.x + b.x) / 2, y = 0, z = (a.z + b.z) / 2 };
        }

        /// <summary>Is this officer standing where they can hold door `i`: in the doorway, or at the edge of it?</summary>
        public static bool AtDoor(World world, Officer o, double i)
        {
            if (!o.alive || o.down != null || o.seated == true || o.away == true) return false;
            var m = Middle(world, i);
            return V8.Hypot(o.pos.x - m.x, o.pos.z - m.z) < HOLD_REACH || Doors.DoorDistance(
                world,
                i,
                o.pos
            ) < HOLD_REACH - 0.5;
        }

        /// <summary>Kicks the wedge under an open one, or back in under it.</summary>
        public static void WedgeDoor(World world, double i)
        {
            var st = world.doors[(int)i];
            st.wedgeUntil = world.t + WEDGE_S;
            st.letGo = null;
            Doors.DoorEvent(world, i, "wedge");
        }

        /// <summary>The door Unit 14 should be holding, and where he stands for it: beside the way in, on the side away from him inside.</summary>
        public static DoorToHoldResult DoorToHold(World world)
        {
            if (!DoorsStick(world)) return null;
            double i = world.doors.FindIndex(d => d.sticky == true && d.open);
            if (i < 0) return null;
            var def = world.level.doors[(int)i];
            var m = Middle(world, i);
            var along = new XZ { x = V8.Cos(def.rotY), z = -V8.Sin(def.rotY) };
            var @out = new XZ { x = along.z, z = -along.x };
            var s = world.driver.pos;
            double side = (s.x - m.x) * @out.x + (s.z - m.z) * @out.z > 0 ? -1 : 1;
            return new DoorToHoldResult {
                i = i,
                at = new Vec3 {
                    x = m.x + along.x * 0.75 + @out.x * side * 0.7,
                    y = 0,
                    z = m.z + along.z * 0.75 + @out.z * side * 0.7,
                },
            };
        }

        /// <summary>Somebody who is not an officer, right in the way of it.</summary>
        internal static bool InTheWay(World world, double i)
        {
            var m = Middle(world, i);
            return new List<ICivilianOrDriver> {
                world.driver,
                Js.Spread(world.civilians.ConvertAll<ICivilianOrDriver>(x1 => x1)),
            }.Exists(p => V8.Hypot(p.pos.x - m.x, p.pos.z - m.z) < 0.9);
        }

        /// <summary>Holds, creaks and slams, every tick, before the doors swing.</summary>
        public static void UpdateStickyDoors(World world)
        {
            world.doors.ForAll(
                (st, i) =>
                {
                    if (st.sticky != true || !st.open) return;
                    if (!DoorsStick(world))
                    {
                        st.letGo = null;
                        return;
                    }
                    var left = WedgeLeft(world, i);
                    if (left > 0)
                    {
                        // Now and then at first, then more and more as it goes.
                        double every = left < SLIPPING_S ? 60 : 240;
                        if (left < WEDGE_S - 3 && Js.Round(left * 30) % every == 0) Doors.DoorEvent(world, i, "creak");
                        return;
                    }
                    st.wedgeUntil = null;
                    if (world.officers.Exists(o => AtDoor(world, o, i)) || InTheWay(world, i))
                    {
                        st.letGo = null;
                        return;
                    }
                    st.letGo ??= world.t;
                    if (world.t - st.letGo.Value < LET_GO_S) return;
                    st.letGo = null;
                    st.open = false;
                    st.fast = true;
                    Doors.DoorEvent(world, i, "slam");
                    Rooms.StartleFromSlam(world, i, st.slammed != true);
                    st.slammed = true;
                }
            );
        }
    }
}
