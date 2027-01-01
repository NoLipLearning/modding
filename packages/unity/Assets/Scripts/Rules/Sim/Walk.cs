// From packages/sim/src/walk.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class WalkStepResult
    {
        public double yaw;
        public bool arrived;
    }

    public static class WalkRules
    {
        /// <summary>
        /// One tick of walking along a path (people, not the officer): steps toward the next corner, opens
        /// closed unlocked doors on the way, and keeps out of walls and door panels. Moves `pos` in place.
        /// Returns the heading walked and whether the path is used up.
        /// </summary>
        public static WalkStepResult WalkStep(
            World world,
            Vec3 pos,
            List<Vec3> path,
            double speed,
            double radius,
            bool barge = false
        )
        {
            var next = path.At(0);
            if (next == null) return new WalkStepResult { yaw = 0, arrived = true };
            // Round the edge of an open car door first, if it is in the way.
            var round = world.incident.real == null ? PersonalSpace.RoundDoorEdge(world, pos, next) : null;
            var to = round ?? next;
            var dx = to.x - pos.x;
            var dz = to.z - pos.z;
            var d = V8.Hypot(dx, dz);
            var stepLen = speed * Types.DT;
            if (d <= stepLen && round != null)
            {
                pos.x = to.x;
                pos.z = to.z;
            }
            else if (d <= stepLen)
            {
                pos.x = next.x;
                pos.z = next.z;
                path.Shift();
            }
            else
            {
                pos.x += dx / d * stepLen;
                pos.z += dz / d * stepLen;
            }
            OpenDoors(world, pos);
            Player.Collide(pos, radius, StopCar.GeometryNow(world).solids, world.level.bounds);
            Doors.CollideDoors(world, pos, radius, barge);
            pos.y = SharedTerrain.HeightAt(world.level, pos.x, pos.z);
            return new WalkStepResult { yaw = V8.Atan2(dx, dz), arrived = path.Count == 0 };
        }

        /// <summary>Anybody walking opens the doors they come to, unless they are locked.</summary>
        public static void OpenDoors(World world, Vec3 pos)
        {
            (world.level.doors ?? new List<Door>()).ForAll(
                (def, i) =>
                {
                    var st = world.doors[(int)i];
                    if (st.open || st.locked || Doors.DoorFar(def, pos, 0.7) || def.kind == "gate") return;
                    if (Doors.DoorDistance(world, i, pos) < 0.7)
                    {
                        st.open = true;
                        st.peek = false;
                        world.events.Add(new SimEvent { t = world.t, type = "door", id = def.id, open = true });
                        Doors.OpenedBy(world, i, pos);
                    }
                }
            );
        }
    }
}
