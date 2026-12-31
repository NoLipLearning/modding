using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

namespace PaidLeave.Planner
{
    using Pen = PaidLeave.Front.Pen;
    using Sheet = PaidLeave.Front.Sheet;

    /// What the plan view shows: metres to pixels and the world spot at the canvas centre.
    public sealed class PlanCam { public double x, z, scale; }

    /// Draws a level file from above (client/src/editor/plan.ts).
    public static class Plan
    {
        const string Yellow = "#ffd34d";

        /// `#rrggbb` from a number; a text is a colour already. (The old code also wrote parts of a number, but colours are whole.)
        static string Hex(Json c, string fallback)
        {
            if (c is null) return fallback;
            if (c.IsText) return c.Text;
            if (!c.IsNumber) return fallback;
            var v = c.Number;
            var s = v == Math.Floor(v) && Math.Abs(v) < 9e18 ? (v < 0 ? "-" : "") + ((long)Math.Abs(v)).ToString("x") : Js.Str(v);
            return "#" + s.PadLeft(6, '0');
        }

        /// Ground, roads, floors, solids, props, furniture, walls, placed buildings (faint, from `placed`: their walls) and
        /// named points, with the picked thing outlined in yellow.
        public static void DrawPlan(Pen ctx, PlanCam cam, Json l, IReadOnlyList<Json> placed, Pick sel)
        {
            double wide = ctx.Sheet.Width, high = ctx.Sheet.Height;
            (double x, double y) ToScreen(double x, double z) => (wide / 2 + (x - cam.x) * cam.scale, high / 2 + (z - cam.z) * cam.scale);
            (double x, double y) Spot(Json p) => ToScreen(p["x"].Number, p["z"].Number);
            bool On(string t, int i) => sel?.T == t && sel.I == i;

            void Rect(Json at, double w, double d, double rot, string fill, string line)
            {
                var p = Spot(at);
                ctx.Save();
                ctx.Translate(p.x, p.y);
                ctx.Rotate(-rot);
                ctx.FillStyle = fill;
                ctx.FillRect(-w / 2 * cam.scale, -d / 2 * cam.scale, w * cam.scale, d * cam.scale);
                if (line != null)
                {
                    ctx.StrokeStyle = line;
                    ctx.LineWidth = 2;
                    ctx.StrokeRect(-w / 2 * cam.scale, -d / 2 * cam.scale, w * cam.scale, d * cam.scale);
                }
                ctx.Restore();
            }
            void Area(Json area, string fill)
            {
                var a = ToScreen(area["minX"].Number, area["minZ"].Number);
                var c = ToScreen(area["maxX"].Number, area["maxZ"].Number);
                if (fill != null) ctx.FillStyle = fill;
                ctx.FillRect(a.x, a.y, c.x - a.x, c.y - a.y);
            }
            void DrawWalls(IReadOnlyList<Json> walls, string color, double width)
            {
                ctx.StrokeStyle = color;
                ctx.LineWidth = width;
                ctx.BeginPath();
                foreach (var w in walls)
                {
                    // Each wall in pieces between its doors and gaps; a window is drawn as wall.
                    double fx = w["from"]["x"].Number, fz = w["from"]["z"].Number, dx = w["to"]["x"].Number - fx, dz = w["to"]["z"].Number - fz;
                    var len = FromRules.Hypot(dx, dz);
                    if (len == 0) len = 1;
                    (double x, double y) At(double m) => ToScreen(fx + dx * m / len, fz + dz * m / len);
                    var holes = Ops.Items(w["openings"]).Where(o => o["kind"].Text != "window").Select(o => (at: o["at"].Number, width: o["width"].Number)).OrderBy(o => o.at);
                    double t = 0;
                    foreach (var o in holes.Append((at: len, width: 0)))
                    {
                        var a = At(t);
                        var b = At(Math.Max(t, o.at));
                        ctx.MoveTo(a.x, a.y);
                        ctx.LineTo(b.x, b.y);
                        t = o.at + o.width;
                    }
                }
                ctx.Stroke();
            }

            ctx.FillStyle = "#10141a";
            ctx.FillRect(0, 0, wide, high);
            Area(l["bounds"], "#1b222b");
            foreach (var sf in Ops.Items(l["surfaces"])) Area(sf["area"], sf["kind"].Text == "road" ? "#2c3138" : sf["kind"].Text == "grass" ? "#1d2a1f" : "#272c33");
            var walls = Ops.Items(l["interior"]?["walls"]);
            foreach (var f in Ops.Items(l["interior"]?["floors"])) Area(f["area"], "#3a3329");
            // Buildings placed from other files, faintly: they're edited in their own file.
            if (placed != null) DrawWalls(placed, "rgba(160,180,200,.35)", 2);
            ctx.FillStyle = "rgba(120,130,145,.35)";
            foreach (var so in l["solids"].Items) Area(so, null);

            var props = l["props"].Items;
            for (var i = 0; i < props.Count; i++)
            {
                var p = props[i];
                var kind = p["kind"].Text;
                var on = On("prop", i);
                var rot = p["rotY"]?.Number ?? 0;
                // Without a colour this is `#888aa`, which no canvas knows: the browser then keeps the colour from before.
                if (kind == "block") Rect(p["pos"], Ops.Param(p, "w"), Ops.Param(p, "d"), rot, Hex(p["params"]?["color"], "#888") + "aa", on ? Yellow : null);
                else if (kind == "car") Rect(p["pos"], 1.9, 4.6, rot, "#5a6b80", on ? Yellow : "#9fb3c8");
                else
                {
                    var c = Spot(p["pos"]);
                    ctx.FillStyle = kind == "tree" ? "#2f6b3a" : kind == "streetlight" ? "#e8d27a" : "#8a8f99";
                    ctx.BeginPath();
                    ctx.Arc(c.x, c.y, Math.Max(3, (kind == "tree" ? 1.5 : 0.4) * cam.scale), 0, Math.PI * 2);
                    ctx.Fill();
                    if (on)
                    {
                        ctx.StrokeStyle = Yellow;
                        ctx.LineWidth = 2;
                        ctx.Stroke();
                    }
                }
            }
            var furniture = Ops.Items(l["interior"]?["furniture"]);
            for (var i = 0; i < furniture.Count; i++)
            {
                var f = furniture[i];
                var kind = f["kind"].Text;
                var spec = FromRules.Furniture[kind];
                var (w, d) = FromRules.QuarterTurns(f["rotY"]) % 2 != 0 ? (spec.d, spec.w) : (spec.w, spec.d);
                Rect(f["pos"], w, d, 0, Hex(f["color"] ?? spec.color, "#a08060"), On("furniture", i) ? Yellow : "#00000088");
                if (cam.scale > 14)
                {
                    var c = Spot(f["pos"]);
                    ctx.FillStyle = "#fff";
                    ctx.Font = "11px system-ui";
                    ctx.TextAlign = "center";
                    ctx.FillText(kind, c.x, c.y + 4);
                }
            }
            DrawWalls(walls, "#d8dde6", Math.Max(2, 0.15 * cam.scale));
            if (sel?.T == "wall" && sel.I < walls.Count) DrawWalls(new[] { walls[sel.I] }, Yellow, Math.Max(3, 0.2 * cam.scale));
            var place = Ops.Items(l["place"]);
            for (var i = 0; i < place.Count; i++)
            {
                var c = Spot(place[i]["at"]);
                ctx.FillStyle = On("place", i) ? Yellow : "#7fb0ff";
                ctx.FillRect(c.x - 6, c.y - 6, 12, 12);
                ctx.Font = "12px system-ui";
                ctx.TextAlign = "left";
                ctx.FillText(place[i]["id"].Text, c.x + 9, c.y + 4);
            }
            foreach (var pt in Ops.AllPoints(l))
            {
                var c = Spot(pt.at);
                var on = sel?.T == "point" && sel.Name == pt.name && sel.Site == pt.site;
                ctx.FillStyle = on ? Yellow : string.IsNullOrEmpty(pt.site) ? "#ff8a84" : "#7fd69a";
                ctx.BeginPath();
                ctx.MoveTo(c.x, c.y - 6);
                ctx.LineTo(c.x + 6, c.y);
                ctx.LineTo(c.x, c.y + 6);
                ctx.LineTo(c.x - 6, c.y);
                ctx.Fill();
                if (cam.scale > 9 || on)
                {
                    ctx.Font = "11px system-ui";
                    ctx.TextAlign = "left";
                    ctx.FillText(pt.name, c.x + 8, c.y - 6);
                }
            }
        }
    }
}
