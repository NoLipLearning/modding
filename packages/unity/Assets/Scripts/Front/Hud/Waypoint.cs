using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// Where there is to go (bridge/front/waypoint.ts).
    public sealed class WaypointFacts
    {
        public sealed class Goal { public Vec3 At; public string Label; public double Left; }
        /// The call on its way there, or null. `Chase`: a pursuit coming to it. `Sight`: something to look at between calls.
        public Goal Call, Chase, Sight;
        /// The world on show is the one the shift plays in.
        public bool Here;
        public bool Patrol, Alive, Seated, Ended;
        public double Nudge;
        public Vec3 Pos, Driver;
        /// The call's recording: the same for as long as it is the same call.
        public double Recording;

        public static WaypointFacts Read(Json j)
        {
            Goal Get(string name) => HudRead.Has(j[name]) ? new Goal { At = j[name].Place("at"), Label = j[name].Str("label"), Left = j[name].Num("left") } : null;
            return new WaypointFacts
            {
                Call = Get("call"), Chase = Get("chase"), Sight = Get("sight"), Here = j.Flag("here"), Patrol = j.Flag("patrol"), Alive = j.Flag("alive"),
                Seated = j.Flag("seated"), Ended = j.Flag("ended"), Nudge = j.Num("nudge"), Pos = j.Place("pos"), Driver = j.Place("driver"), Recording = j.Num("recording"),
            };
        }
    }

    /// Where on the screen a marker stands: on the spot, or pinned to the edge.
    public readonly struct WaypointSpot
    {
        public readonly double X, Y;
        public readonly bool Edge;
        public WaypointSpot(double x, double y, bool edge) => (X, Y, Edge) = (x, y, edge);
    }

    /// One marker at a time that shows where to go (packages/client/src/hud/waypoint.ts): on a Patrol Shift the call's address, on a
    /// call the scene, until you get there. It sits over the spot in the world, or at the edge of the screen with an arrow.
    public sealed class Waypoint
    {
        public readonly Vec3 Pos;
        public readonly string Label;
        public Waypoint(Vec3 pos, string label) => (Pos, Label) = (pos, label);

        const double W = Draw.W, H = Draw.H;
        /// How close counts as there: the scene's marker then goes for good.
        public const double ArrivedM = 12;

        sealed class Scene { public double id; public Vec3 pos; public bool reached; }
        static readonly List<Scene> scenes = new List<Scene>();

        static double Flat(Vec3 a, Vec3 b) => HudRead.Hypot(a.X - b.X, a.Z - b.Z);

        public static Waypoint WaypointFor(WaypointFacts f)
        {
            if (f.Call != null && f.Here)
                // A pursuit on its way: the marker counts down to the runner reaching the spot.
                return f.Chase != null ? new Waypoint(f.Chase.At, $"SPIKES HERE {Js.Str(Math.Ceiling(f.Chase.Left))}s") : new Waypoint(f.Call.At, f.Call.Label.ToUpperInvariant());
            // Something to see between calls: nobody has to, so its marker only says what it is.
            if (f.Sight != null) return new Waypoint(new Vec3(f.Sight.At.X, 1.6, f.Sight.At.Z), f.Sight.Label);
            if (f.Patrol || !f.Alive) return null;
            var s = scenes.Find(x => x.id == f.Recording);
            if (s == null)
            {
                if (scenes.Count > 40) scenes.RemoveAt(0);
                scenes.Add(s = new Scene { id = f.Recording, pos = f.Driver });
            }
            if (!s.reached && Flat(f.Pos, s.pos) < ArrivedM) s.reached = true;
            return s.reached ? null : new Waypoint(s.pos, "SCENE");
        }

        /// Where to draw it: on the spot when in view, else at the edge.
        public static WaypointSpot WaypointScreen((double x, double y)? at, bool behind, double side)
        {
            const double m = 60;
            if (at is { } p && !behind && p.x >= m && p.x <= W - m && p.y >= m && p.y <= H - m) return new WaypointSpot(p.x, p.y, false);
            // Below the controls list and the objectives.
            return new WaypointSpot(side < 0 ? m : W - m, H * 0.66, true);
        }

        /// With something to shoot in hand, a marker in the middle of the picture lies over whoever is aimed at: then it stays away.
        public static bool InTheWay(WaypointSpot spot, int weapon) => weapon != 0 && !spot.Edge && HudRead.Hypot(spot.X - W / 2, spot.Y - H / 2) < 130;

        static readonly Regex Half = new Regex(@"\s+\S*\z");
        /// A place name short enough for a marker: the street goes first, then whole words, never half of one.
        public static string ShortPlace(string label, int max = 30)
        {
            if (label.Length <= 24) return label;
            var name = label.Split(',')[0];
            return name.Length <= max ? name : Half.Replace(Js.Head(name, max), "") + "…";
        }

        public static void DrawWaypoint(Pen pen, Waypoint wp, WaypointSpot spot, double side, double dist)
        {
            const string yellow = "rgba(255,211,77,.95)";
            double x = spot.X, y = spot.Y;
            pen.Save();
            pen.Translate(x, y);
            pen.FillStyle = "rgba(0,0,0,.5)";
            pen.StrokeStyle = yellow;
            pen.LineWidth = 2.5;
            pen.BeginPath();
            pen.MoveTo(0, -11);
            pen.LineTo(11, 0);
            pen.LineTo(0, 11);
            pen.LineTo(-11, 0);
            pen.ClosePath();
            pen.Fill();
            pen.Stroke();
            if (spot.Edge)
            {
                pen.FillStyle = yellow;
                pen.BeginPath();
                var s = side < 0 ? -1 : 1;
                pen.MoveTo(s * 26, 0);
                pen.LineTo(s * 16, -7);
                pen.LineTo(s * 16, 7);
                pen.ClosePath();
                pen.Fill();
            }
            pen.Restore();
            var align = spot.Edge ? side < 0 ? "left" : "right" : "center";
            var tx = spot.Edge ? side < 0 ? x - 12 : x + 12 : x;
            var far = dist >= 1000 ? $"{Js.Fixed(dist / 1000, 1)} km" : $"{Js.Str(Js.Round(dist))} m";
            Draw.Txt(pen, ShortPlace(wp.Label), tx, y + Scale.Fs(30), 16, yellow, align, Draw.Display, "700");
            Draw.Txt(pen, far, tx, y + Scale.Fs(50), 16, "rgba(255,255,255,.92)", align, Draw.Display, "600");
        }

        /// Seconds on foot far from the call before its marker comes back even with waypoints off.
        public const double LostAfter = 30;
        /// How far from the call counts as lost (m).
        public const double LostM = 60;

        /// The marker for who is stuck, whatever the setting says: on a call it points at the person, on patrol at the call.
        public static Waypoint HelpWaypoint(WaypointFacts f, double lostFor)
        {
            if (!f.Patrol && f.Alive && f.Nudge >= 2 && !f.Ended) return new Waypoint(f.Driver, "HERE");
            return lostFor >= LostAfter && f.Call != null ? new Waypoint(f.Call.At, f.Call.Label.ToUpperInvariant()) : null;
        }
        /// On foot and far from the call they are heading to?
        public static bool IsLost(WaypointFacts f) => f.Call != null && !f.Seated && Flat(f.Pos, f.Call.At) > LostM;
    }
}
