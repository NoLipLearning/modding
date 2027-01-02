using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// Somebody who plays "Hot Air" by themselves, for films and checks: gets dressed, walks round behind the nearest suit and sprays into its fan.
    public static class MarchBot
    {
        /// `front`: sprays them in the face only.
        public static PlayerInput Input(World w, int who = 0, bool front = false)
        {
            var o = w.officers[who];
            var i = new PlayerInput { move = new XZ(), yaw = o.yaw, pitch = o.pitch };
            if (o.gear == null || o.gear.Count < Protest.GEAR.Length) { i.interact = w.tick % 8 < 4; return i; }
            if (Protest.ThiefOf(w, o) is { } thief)
            {
                // After them! (Once they have noticed.)
                if (w.t < thief.suit.at + 0.7) return i;
                double hx = thief.pos.x - o.pos.x, hz = thief.pos.z - o.pos.z;
                if (!Nav.Walkable(w.level, o.pos, thief.pos) && Nav.FindPath(w.level, o.pos, thief.pos)?.Find(q => SharedMath.Dist2d(q, o.pos) > 0.6) is { } corner) (hx, hz) = (corner.x - o.pos.x, corner.z - o.pos.z);
                (i.yaw, i.pitch, i.move, i.sprint) = (Math.Atan2(-hx, -hz), -0.08, new XZ { x = 0, z = 1 }, true);
                return i;
            }
            if (o.weapon != 3) { i.weapon = 3; return i; }
            Civilian best = null;
            var near = double.PositiveInfinity;
            for (var n = 0; n < w.civilians.Count; n++)
            {
                var c = w.civilians[n];
                var s = c.suit;
                if (s == null || c.state == "gone" || s.bare || s.hurt || s.act is "fill" or "fly" or "out" or "shed" or "leave") continue;
                // (Lets them come.)
                if (s.coming && SharedMath.Dist2d(c.pos, o.pos) > 7) continue;
                // In twos each takes their own, and nobody starts with one whose back is covered.
                var d = SharedMath.Dist2d(c.pos, o.pos) + (Protest.Covered(w, c) ? 6 : 0) + ((n + who) % w.officers.Count == 0 ? 0 : 4);
                if (d < near) (near, best) = (d, c);
            }
            if (best == null) return i;
            double sin = Math.Sin(best.yaw), cos = Math.Cos(best.yaw), side = front ? 1.5 : -1.5;
            double tx = best.pos.x + sin * side - o.pos.x, tz = best.pos.z + cos * side - o.pos.z;
            double bx = best.pos.x - o.pos.x, bz = best.pos.z - o.pos.z, bd = Math.Max(0.1, Math.Sqrt(bx * bx + bz * bz));
            var at = front ? new Vec3 { x = best.pos.x, y = best.pos.y + 1.1, z = best.pos.z } : Protest.Fan(best);
            if (best.state == "down") at.y = best.pos.y + 0.3;
            var eye = PaidLeave.Sim.Player.EyeOf(o);
            double ax = at.x - eye.x, ay = at.y - eye.y, az = at.z - eye.z;
            i.yaw = Math.Atan2(-ax, -az);
            i.pitch = Math.Atan2(ay, Math.Sqrt(ax * ax + az * az));
            // Round the corner, when there is a wall between.
            var wall = !Nav.Walkable(w.level, o.pos, best.pos);
            if (wall && Nav.FindPath(w.level, o.pos, best.pos) is { } path)
            {
                var k = 0;
                while (k < path.Count - 1 && SharedMath.Dist2d(path[k], o.pos) < 0.5) k++;
                if (path.Count > 0) (tx, tz) = (path[k].x - o.pos.x, path[k].z - o.pos.z);
            }
            var l = Math.Sqrt(tx * tx + tz * tz);
            if (l > 0.25)
            {
                (tx, tz) = (tx / l, tz / l);
                // Round them, not through them.
                if (!wall && bd < 1.6 && tx * bx + tz * bz > 0) (tx, tz) = (tx - bz / bd * 1.2, tz + bx / bd * 1.2);
                double fx = -Math.Sin(i.yaw), fz = -Math.Cos(i.yaw);
                i.move = new XZ { x = tx * -fz + tz * fx, z = tx * fx + tz * fz };
                i.sprint = bd > 5;
            }
            i.fire = i.aim = bd < 2.3 && Raycast.LineOfSight(w, eye, at);
            return i;
        }
    }
}
