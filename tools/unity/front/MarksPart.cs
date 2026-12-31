using System;
using System.Linq;
using PaidLeave.Front;

/// What stands on the picture itself (parts/marks.mjs).
static class MarksPart
{
    static Json Say(Vec3 p) => Json.Object(("x", p.X), ("y", p.Y), ("z", p.Z));
    static Json Say(Waypoint w) => w == null ? Json.Null : Json.Object(("pos", Say(w.Pos)), ("label", w.Label));

    public static string Run(string text) => Json.List(Json.Parse(text).Items.Select(s =>
    {
        var a = s.Items;
        switch (a[0].Text)
        {
            case "target":
            {
                var t = Outline.UseTarget(OutlineFacts.Read(a[1]));
                var box = t == null ? null : Outline.ScreenBox(t, HudTold.Camera(a[2]));
                return Json.Object(("t", t == null ? Json.Null : Json.Object(("kind", t.Kind), ("id", t.Id), ("box", Json.List(t.Box.Select(Say))))),
                    ("box", HudTold.Say(box)), ("all", box == null ? Json.Null : HudTold.Draw(p => Outline.DrawOutline(p, box, a[3].Number))));
            }
            case "cross":
            {
                var f = CrosshairFacts.Read(a[1]);
                var lens = a[2].IsObject ? new Lens(a[2]["fov"].Number, a[2]["fx"].Number) : null;
                return Json.Object(("gap", Crosshair.CrosshairGap(f)), ("ring", lens == null ? 0 : Crosshair.ShotgunRing(f, lens)), ("all", HudTold.Draw(p => Crosshair.DrawCrosshair(p, f, lens))));
            }
            case "goal":
            {
                var f = WaypointFacts.Read(a[1]);
                var (wp, help) = (Waypoint.WaypointFor(f), Waypoint.HelpWaypoint(f, a[2].Number));
                var it = wp ?? help;
                var at = it == null ? null : HudTold.Camera(a[3])(new Vec3(it.Pos.X, 1.8, it.Pos.Z));
                double side = a[4].Number, dist = a[5].Number;
                // Whether it lies behind was a throw of the dice there.
                var spot = Waypoint.WaypointScreen(at, a[6].IsTrue, side);
                Scale.SetTextScale(a[7].Number);
                return Json.Object(("wp", Say(wp)), ("help", Say(help)), ("lost", Waypoint.IsLost(f)), ("spot", Json.Object(("x", spot.X), ("y", spot.Y), ("edge", spot.Edge))),
                    ("all", it == null ? Json.Null : HudTold.Draw(p => Waypoint.DrawWaypoint(p, it, spot, side, dist))));
            }
            case "short": return Waypoint.ShortPlace(a[1].Text);
            case "hit":
            {
                var (pos, yaw) = (HudTold.Place(a[1]), a[2].Number);
                var marks = a[3].Items.Select(m => new HitMark { X = m["x"].Number, Z = m["z"].Number, Age = m["age"].Number }).ToList();
                return Json.Object(("angles", Json.List(marks.Select(m => (Json)HitDir.HitAngle(pos, yaw, m.X, m.Z)))), ("all", HudTold.Draw(p => HitDir.DrawHitDir(p, pos, yaw, marks))));
            }
            case "faces":
            {
                var heads = a[1].Items.Select(h => new HeadSeen { Visible = h["visible"].IsTrue, X = h["x"].Number, Z = h["z"].Number, Head = h["head"].Items.Select(v => v.Number).ToArray() });
                var cam = a[2].Items;
                var boxes = OffFaces.FacesOnScreen(new HeadSeen[] { null }.Concat(heads), new Vec3(cam[0].Number, cam[1].Number, cam[2].Number), HudTold.Camera(a[2]));
                var spot = OffFaces.ClearSpot(a[3].Items.Select(p => (p["x"].Number, p["y"].Number)).ToList(), a[4].Number, a[5].Number, a[6].Items.Select(HudTold.Box).ToList(), (int)a[7].Number);
                return Json.Object(("boxes", Json.List(boxes.Select(HudTold.Say))), ("spot", spot));
            }
            case "fpv":
            {
                var (f, cam) = (FpvMarksFacts.Read(a[1]), HudTold.Camera(a[2]));
                return Json.List(new[]
                {
                    Json.List(FpvMarks.Of(f, cam).Select(m =>
                    {
                        var j = Json.Object(("name", m.Name), ("bag", m.Bag), ("dist", m.Dist), ("x", m.X), ("y", m.Y));
                        if (m.Netted) j["netted"] = true;
                        if (m.Edge != 0) j["edge"] = m.Edge;
                        return j;
                    })),
                    Json.List(FpvMarks.FpvMates(f, cam).Select(m => Json.Object(("name", m.Name), ("x", m.X), ("y", m.Y)))),
                });
            }
            default: throw new ArgumentException(a[0].Text);
        }
    })).ToString();
}
