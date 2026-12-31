using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// What is close enough to use or talk to (bridge/front/outline.ts).
    public sealed class OutlineFacts
    {
        /// `Pose`: up, low, kneeling or car. `Hill`: how high the ground is there.
        public sealed class Person { public string Id, Pose; public Vec3 Pos; public double Dist, Hill; public bool Seen; }
        public sealed class Thing { public string Id; public Vec3 At; public List<Vec3> Box; }

        public Vec3 Eye;
        public double Yaw, Pitch;
        public List<Person> Suspects, Civilians;
        /// Null when there is none in reach, or it cannot be seen. A gun's `At` is where it lies.
        public Thing Door, CarDoor, Gun;

        /// Null when nothing can be used: out, sitting in a car, or on patrol.
        public static OutlineFacts Read(Json j)
        {
            if (!HudRead.Has(j)) return null;
            List<Person> People(string name) => j[name].Items.Select(p => new Person
            {
                Id = p.Str("id"), Pose = p.Str("pose"), Pos = p.Place("pos"), Dist = p.Num("dist"), Hill = p.Num("hill"), Seen = p.Flag("seen"),
            }).ToList();
            Thing One(string name) => !HudRead.Has(j[name]) ? null : new Thing { Id = j[name].Str("id"), At = j[name].Place("at"), Box = j[name]["box"]?.Items.Select(HudRead.Place).ToList() };
            return new OutlineFacts
            {
                Eye = j.Place("eye"), Yaw = j.Num("yaw"), Pitch = j.Num("pitch"), Suspects = People("suspects"), Civilians = People("civilians"),
                Door = One("door"), CarDoor = One("carDoor"), Gun = One("gun"),
            };
        }
    }

    /// What the officer is looking at that they can use. `Kind`: person, door, carDoor or gun.
    public sealed class UseTarget
    {
        public readonly string Kind, Id;
        public readonly List<Vec3> Box;
        public UseTarget(string kind, string id, List<Vec3> box) => (Kind, Id, Box) = (kind, id, box);
    }

    /// The glow round what is under the crosshair (packages/client/src/hud/outline.ts).
    public static class Outline
    {
        const double W = Draw.W, H = Draw.H;
        /// How near the crosshair a person has to be, in radians (a little more for someone close by).
        const double AimRad = 0.1, DoorLookRad = 0.7;

        static List<Vec3> Corners(double cx, double cz, double r, double y0, double y1) => new[] { y0, y1 }.SelectMany(y => new[]
        {
            new Vec3(cx - r, y, cz - r), new Vec3(cx + r, y, cz - r), new Vec3(cx - r, y, cz + r), new Vec3(cx + r, y, cz + r),
        }).ToList();

        /// Between where the officer looks and a point (radians).
        static double AngleTo(OutlineFacts w, Vec3 p)
        {
            double fx = -Math.Sin(w.Yaw) * Math.Cos(w.Pitch), fy = Math.Sin(w.Pitch), fz = -Math.Cos(w.Yaw) * Math.Cos(w.Pitch);
            double dx = p.X - w.Eye.X, dy = p.Y - w.Eye.Y, dz = p.Z - w.Eye.Z;
            var l = HudRead.Hypot(dx, dy, dz);
            if (l == 0) l = 1;
            return Math.Acos(Math.Max(-1, Math.Min(1, (dx * fx + dy * fy + dz * fz) / l)));
        }
        static bool Aimed(double angle, double dist) => !(angle > Math.Max(AimRad, Math.Atan(0.5 / Math.Max(dist, 0.5))));

        /// The thing under the crosshair that you can use or talk to: a person, a door in reach, the car door you could get in by, or a
        /// weapon on the ground you could secure. The same facts give the same answer.
        public static UseTarget UseTarget(OutlineFacts w)
        {
            if (w == null) return null;
            UseTarget best = null;
            var least = double.PositiveInfinity;
            void Offer(string id, Vec3 at, double r, double y0, double y1, double a)
            {
                if (a < least) (best, least) = (new UseTarget("person", id, Corners(at.X, at.Z, r, y0, y1)), a);
            }
            foreach (var d in w.Suspects)
            {
                var (low, inCar) = (d.Pose == "low", d.Pose == "car");
                var y0 = inCar ? 0.6 : d.Hill;
                var y1 = (inCar ? 0 : d.Hill) + (inCar ? 1.5 : low ? 0.6 : d.Pose == "kneeling" ? 1.25 : 1.85);
                var a = AngleTo(w, new Vec3(d.Pos.X, (y0 + y1) / 2, d.Pos.Z));
                // Never through a wall, sitting in a car or not (car windows are for looking through).
                if (Aimed(a, d.Dist) && d.Seen) Offer(d.Id, d.Pos, low ? 0.9 : 0.45, y0, y1, a);
            }
            foreach (var c in w.Civilians)
            {
                var low = c.Pose == "low";
                var a = AngleTo(w, new Vec3(c.Pos.X, low ? 0.3 : 0.95, c.Pos.Z));
                if (Aimed(a, c.Dist) && c.Seen) Offer(c.Id, c.Pos, low ? 0.9 : 0.45, 0, low ? 0.6 : 1.85, a);
            }
            if (best != null) return best;
            if (w.Door != null && AngleTo(w, w.Door.At) < DoorLookRad) return new UseTarget("door", w.Door.Id, w.Door.Box);
            if (w.CarDoor != null && AngleTo(w, w.CarDoor.At) < DoorLookRad) return new UseTarget("carDoor", w.CarDoor.Id, w.CarDoor.Box);
            return w.Gun != null ? new UseTarget("gun", w.Gun.Id, Corners(w.Gun.At.X, w.Gun.At.Z, 0.3, 0, 0.2)) : null;
        }

        /// The rectangle round a target on the screen (null when some of it is behind the camera, or it is a speck).
        public static Box ScreenBox(UseTarget t, Project project)
        {
            double x0 = double.PositiveInfinity, y0 = double.PositiveInfinity, x1 = double.NegativeInfinity, y1 = double.NegativeInfinity;
            foreach (var p in t.Box)
            {
                if (!(project(p) is { } s)) return null;
                (x0, y0, x1, y1) = (Math.Min(x0, s.x), Math.Min(y0, s.y), Math.Max(x1, s.x), Math.Max(y1, s.y));
            }
            if (x1 - x0 < 6 || y1 - y0 < 6) return null;
            // Close up (a door in front of you) the box runs off the screen: keep its brackets in view.
            const double m = 22;
            return new Box(Math.Max(m, Math.Min(x0, W - 2 * m)), Math.Max(m, Math.Min(y0, H - 2 * m)), Math.Min(W - m, Math.Max(x1, 2 * m)), Math.Min(H - m, Math.Max(y1, 2 * m)));
        }

        /// A soft glow: four corner brackets and a faint frame.
        public static void DrawOutline(Pen pen, Box b, double t)
        {
            const double pad = 8;
            double x0 = b.X0 - pad, y0 = b.Y0 - pad, x1 = b.X1 + pad, y1 = b.Y1 + pad;
            var len = Math.Min(26, Math.Min((x1 - x0) * 0.3, (y1 - y0) * 0.3));
            var pulse = 0.7 + 0.15 * Math.Sin(t * 4);
            pen.Save();
            pen.LineCap = "round";
            pen.LineJoin = "round";
            pen.ShadowColor = "rgba(255,220,120,.9)";
            pen.ShadowBlur = 12;
            pen.StrokeStyle = $"rgba(255,230,150,{Js.Str(0.28 * pulse)})";
            pen.LineWidth = 1.5;
            pen.BeginPath();
            pen.RoundRect(x0, y0, x1 - x0, y1 - y0, 10);
            pen.Stroke();
            pen.StrokeStyle = $"rgba(255,236,170,{Js.Str(pulse)})";
            pen.LineWidth = 3;
            pen.BeginPath();
            foreach (var (x, y, dx, dy) in new[] { (x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1) })
            {
                pen.MoveTo(x + dx * len, y);
                pen.LineTo(x, y);
                pen.LineTo(x, y + dy * len);
            }
            pen.Stroke();
            pen.Restore();
        }
    }
}
