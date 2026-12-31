using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

namespace PaidLeave.Planner
{
    /// What the editor has picked: `T` is furniture, prop, wall, place (each with its number `I`) or point (with `Name` and `Site`).
    public sealed class Pick
    {
        public readonly string T, Name, Site;
        public readonly int I;
        public Pick(string t, int i) => (T, I) = (t, i);
        public Pick(string name, string site) => (T, Name, Site) = ("point", name, site);
    }

    /// The level as the editor holds it, with an undo stack of earlier versions. A level here is never changed: every edit
    /// makes a new one that shares whatever stayed the same with the one before.
    public sealed class EditState
    {
        public Json Level;
        public readonly List<Json> Undo = new List<Json>();
        public EditState(Json level) => Level = level;
    }

    /// The edits of the level editor (client/src/editor/ops.ts).
    public static class Ops
    {
        /// Puts what `fn` makes of the level in its place, keeping the old one for undo.
        static void Change(EditState s, Func<Json, Json> fn)
        {
            s.Undo.Add(s.Level);
            if (s.Undo.Count > 100) s.Undo.RemoveAt(0);
            s.Level = fn(s.Level);
        }

        public static bool Undo(EditState s)
        {
            if (s.Undo.Count == 0) return false;
            s.Level = s.Undo[s.Undo.Count - 1];
            s.Undo.RemoveAt(s.Undo.Count - 1);
            return true;
        }

        // Copies of an object or a list with one thing changed.
        static Json With(Json o, string name, Json v)
        {
            var c = o.Copy();
            c[name] = v;
            return c;
        }
        static Json With(Json list, int i, Json v)
        {
            if (i < 0 || i >= list.Items.Count) throw new ArgumentOutOfRangeException(nameof(i));
            return Json.List(list.Items.Select((x, j) => j == i ? v : x));
        }
        static Json Without(Json list, int i) => Json.List(list.Items.Where((_, j) => j != i));
        static Json Plus(Json list, Json v) => Json.List(list.Items.Append(v));
        static double X(Json p) => p["x"].Number;
        static double Z(Json p) => p["z"].Number;
        /// `p.x += dx; p.z += dz`
        static Json Moved(Json p, double dx, double dz) => With(With(p, "x", X(p) + dx), "z", Z(p) + dz);
        static Json XZ(double x, double z) => Json.Object(("x", x), ("z", z));

        /// `Number(p.params?.[name] ?? 1)`
        internal static double Param(Json p, string name)
        {
            var v = p["params"]?[name];
            if (v is null || v.Is == Json.Kind.Null) return 1;
            return v.IsNumber ? v.Number : v.IsText ? Js.Num(v.Text) : v.IsTrue ? 1 : v.IsFalse ? 0 : double.NaN;
        }

        /// Rough footprint radius of a prop, for picking.
        static double PropRadius(Json p)
        {
            var kind = p["kind"].Text;
            if (kind == "block") return Math.Max(Param(p, "w"), Param(p, "d")) / 2;
            return kind == "car" || kind == "house" ? 2 : 0.6;
        }

        internal static IReadOnlyList<Json> Items(Json list) => list?.Items ?? Array.Empty<Json>();

        /// Every point a level names, with the site it belongs to (null: none).
        public static List<(string name, string site, Json at)> AllPoints(Json l)
        {
            var o = new List<(string, string, Json)>();
            foreach (var n in l["points"].Names) o.Add((n, null, l["points"][n]));
            foreach (var s in Items(l["sites"]))
                if (s["points"] is Json p)
                    foreach (var n in p.Names) o.Add((n, s["id"].Text, p[n]));
            return o;
        }

        /// Distance from (x, z) to a wall segment.
        static double WallDist(Json w, double x, double z)
        {
            double fx = X(w["from"]), fz = Z(w["from"]), dx = X(w["to"]) - fx, dz = Z(w["to"]) - fz;
            var len2 = dx * dx + dz * dz;
            if (len2 == 0) len2 = 1;
            var t = Math.Max(0, Math.Min(1, ((x - fx) * dx + (z - fz) * dz) / len2));
            return FromRules.Hypot(x - (fx + t * dx), z - (fz + t * dz));
        }

        /// The thing under (x, z), within `r` metres: points first (they're small), then placed buildings, furniture, props and walls.
        public static Pick PickAt(Json l, double x, double z, double r = 0.5)
        {
            Pick best = null;
            double nearest = 0;
            void Consider(Pick p, double d) { if (best == null || d < nearest) (best, nearest) = (p, d); }
            foreach (var pt in AllPoints(l))
            {
                var d = FromRules.Hypot(X(pt.at) - x, Z(pt.at) - z);
                if (d < r) Consider(new Pick(pt.name, string.IsNullOrEmpty(pt.site) ? null : pt.site), d - 1);
            }
            if (best != null) return best;
            var place = Items(l["place"]);
            for (var i = 0; i < place.Count; i++)
            {
                var d = FromRules.Hypot(X(place[i]["at"]) - x, Z(place[i]["at"]) - z);
                if (d < r * 1.6) Consider(new Pick("place", i), d);
            }
            if (best != null) return best;
            var furniture = Items(l["interior"]?["furniture"]);
            for (var i = 0; i < furniture.Count; i++)
            {
                var f = furniture[i];
                var spec = FromRules.Furniture[f["kind"].Text];
                var (w, d) = FromRules.QuarterTurns(f["rotY"]) % 2 != 0 ? (spec.d, spec.w) : (spec.w, spec.d);
                double dx = X(f["pos"]) - x, dz = Z(f["pos"]) - z;
                if (Math.Abs(dx) <= w / 2 + 0.1 && Math.Abs(dz) <= d / 2 + 0.1) Consider(new Pick("furniture", i), FromRules.Hypot(dx, dz));
            }
            if (best != null) return best;
            var props = l["props"].Items;
            for (var i = 0; i < props.Count; i++)
            {
                var d = FromRules.Hypot(X(props[i]["pos"]) - x, Z(props[i]["pos"]) - z);
                if (d <= PropRadius(props[i]) + r * 0.5) Consider(new Pick("prop", i), d);
            }
            if (best != null) return best;
            var walls = Items(l["interior"]?["walls"]);
            for (var i = 0; i < walls.Count; i++)
            {
                var d = WallDist(walls[i], x, z);
                if (d < r * 0.6) Consider(new Pick("wall", i), d);
            }
            return best;
        }

        static Json At(Json list, int i) => i >= 0 && i < Items(list).Count ? list.Items[i] : null;

        /// Where the picked thing is (a wall's middle), or null.
        public static (double x, double z)? PickPos(Json l, Pick p)
        {
            Json at;
            if (p.T == "wall")
            {
                var w = At(l["interior"]?["walls"], p.I);
                if (w is null) return null;
                return ((X(w["from"]) + X(w["to"])) / 2, (Z(w["from"]) + Z(w["to"])) / 2);
            }
            if (p.T == "furniture") at = At(l["interior"]?["furniture"], p.I)?["pos"];
            else if (p.T == "prop") at = At(l["props"], p.I)?["pos"];
            else if (p.T == "place") at = At(l["place"], p.I)?["at"];
            else at = PointRef(l, p);
            return at is null ? ((double, double)?)null : (X(at), Z(at));
        }

        static int SiteOf(Json l, string id) => Items(l["sites"]).ToList().FindIndex(s => s["id"].Text == id);
        static Json PointRef(Json l, Pick p)
        {
            if (string.IsNullOrEmpty(p.Site)) return l["points"][p.Name];
            return At(l["sites"], SiteOf(l, p.Site))?["points"]?[p.Name];
        }

        static bool Near(double a, double b) => Math.Abs(a - b) < 1e-6;

        /// The level with `change` done to thing `i` of a list in it (or in its interior).
        static Json Edit(Json l, string list, int i, Func<Json, Json> change) => With(l, list, With(l[list], i, change(l[list].Items[i])));
        static Json Inside(Json l, string list, int i, Func<Json, Json> change) => With(l, "interior", Edit(l["interior"], list, i, change));

        /// Moves the picked thing by (dx, dz). A greybox block keeps the collider and solid that stand on the same footprint
        /// with it, so it still blocks where it's drawn.
        public static void MovePick(EditState s, Pick p, double dx, double dz) => Change(s, l =>
        {
            if (p.T == "furniture") return Inside(l, "furniture", p.I, f => With(f, "pos", Moved(f["pos"], dx, dz)));
            if (p.T == "prop")
            {
                var pr = l["props"].Items[p.I];
                if (pr["kind"].Text == "block")
                {
                    double x = X(pr["pos"]), z = Z(pr["pos"]), w = Param(pr, "w") / 2, d = Param(pr, "d") / 2;
                    l = With(l, "colliders", Json.List(l["colliders"].Items.Select(c =>
                        Near(X(c["center"]), x) && Near(Z(c["center"]), z) ? With(c, "center", Moved(c["center"], dx, dz)) : c)));
                    l = With(l, "solids", Json.List(l["solids"].Items.Select(so =>
                    {
                        if (!Near(so["minX"].Number, x - w) || !Near(so["maxZ"].Number, z + d)) return so;
                        var o = so.Copy();
                        foreach (var n in new[] { "minX", "maxX" }) o[n] = so[n].Number + dx;
                        foreach (var n in new[] { "minZ", "maxZ" }) o[n] = so[n].Number + dz;
                        return o;
                    })));
                }
                return Edit(l, "props", p.I, q => With(q, "pos", Moved(q["pos"], dx, dz)));
            }
            if (p.T == "place") return Edit(l, "place", p.I, b => With(b, "at", XZ(X(b["at"]) + dx, Z(b["at"]) + dz)));
            if (p.T == "wall")
                return Inside(l, "walls", p.I, w => With(With(w, "from", XZ(X(w["from"]) + dx, Z(w["from"]) + dz)), "to", XZ(X(w["to"]) + dx, Z(w["to"]) + dz)));
            var pt = PointRef(l, p);
            if (pt is null) return l;
            var now = Moved(pt, dx, dz);
            if (string.IsNullOrEmpty(p.Site)) return With(l, "points", With(l["points"], p.Name, now));
            return Edit(l, "sites", SiteOf(l, p.Site), site => With(site, "points", With(site["points"], p.Name, now)));
        });

        /// Turns the picked thing a quarter turn (furniture, walls about their middle) or 15° (props).
        public static void RotatePick(EditState s, Pick p)
        {
            // Placed buildings can't turn yet; points have no heading.
            if (p.T == "point" || p.T == "place") return;
            Change(s, l =>
            {
                if (p.T == "furniture") return Inside(l, "furniture", p.I, f => With(f, "rotY", (FromRules.QuarterTurns(f["rotY"]) + 1) % 4 * (Math.PI / 2)));
                if (p.T == "prop") return Edit(l, "props", p.I, q => With(q, "rotY", ((q["rotY"]?.Number ?? 0) + Math.PI / 12) % (Math.PI * 2)));
                return Inside(l, "walls", p.I, w =>
                {
                    double cx = (X(w["from"]) + X(w["to"])) / 2, cz = (Z(w["from"]) + Z(w["to"])) / 2;
                    Json Turn(Json q) => XZ(cx - (Z(q) - cz), cz + (X(q) - cx));
                    return With(With(w, "from", Turn(w["from"])), "to", Turn(w["to"]));
                });
            });
        }

        /// Removes the picked thing. Named points stay (missions need them); returns false for those.
        public static bool RemovePick(EditState s, Pick p)
        {
            if (p.T == "point") return false;
            Change(s, l =>
            {
                if (p.T == "prop") return With(l, "props", Without(l["props"], p.I));
                if (p.T == "place") return With(l, "place", Without(l["place"], p.I));
                var list = p.T == "furniture" ? "furniture" : "walls";
                return With(l, "interior", With(l["interior"], list, Without(l["interior"][list], p.I)));
            });
            return true;
        }

        /// The level with one more thing in its interior; makes an empty interior if needed.
        static Json Put(Json l, string list, Json v)
        {
            var inside = l["interior"] ?? Json.Object(("height", 2.7), ("ceiling", true), ("walls", Json.List()), ("floors", Json.List()), ("rooms", Json.List()), ("furniture", Json.List()));
            return With(l, "interior", With(inside, list, Plus(inside[list], v)));
        }

        /// Adds a piece of furniture at (x, z) and returns its pick.
        public static Pick AddFurniture(EditState s, string kind, double x, double z)
        {
            Change(s, l => Put(l, "furniture", Json.Object(("kind", kind), ("pos", Json.Object(("x", x), ("y", 0), ("z", z))))));
            return new Pick("furniture", s.Level["interior"]["furniture"].Items.Count - 1);
        }

        /// Adds a wall 3 m long along X from (x, z).
        public static Pick AddWall(EditState s, double x, double z)
        {
            Change(s, l => Put(l, "walls", Json.Object(("from", XZ(x, z)), ("to", XZ(x + 3, z)))));
            return new Pick("wall", s.Level["interior"]["walls"].Items.Count - 1);
        }

        /// Adds a greybox block (1 × 1 × 1 m) with its collider and solid.
        public static Pick AddBlock(EditState s, double x, double z)
        {
            Change(s, l =>
            {
                l = With(l, "props", Plus(l["props"], Json.Object(("kind", "block"), ("pos", Json.Object(("x", x), ("y", 0), ("z", z))),
                    ("params", Json.Object(("w", 1), ("h", 1), ("d", 1), ("color", 0x9a9a9a))))));
                l = With(l, "colliders", Plus(l["colliders"], Json.Object(("center", Json.Object(("x", x), ("y", 0.5), ("z", z))),
                    ("half", Json.Object(("x", 0.5), ("y", 0.5), ("z", 0.5))), ("tag", "block"))));
                return With(l, "solids", Plus(l["solids"], Json.Object(("minX", x - 0.5), ("maxX", x + 0.5), ("minZ", z - 0.5), ("maxZ", z + 0.5))));
            });
            return new Pick("prop", s.Level["props"].Items.Count - 1);
        }

        /// A short label for the picked thing, for the editor's status line.
        public static string PickLabel(Json l, Pick p)
        {
            if (p.T == "furniture") return $"Furniture: {At(l["interior"]?["furniture"], p.I)?["kind"].Text ?? "?"}";
            if (p.T == "prop")
            {
                var o = At(l["props"], p.I);
                var id = o?["id"]?.Text;
                return $"Prop: {o?["kind"].Text ?? "?"}{(string.IsNullOrEmpty(id) ? "" : $" ({id})")}";
            }
            if (p.T == "wall") return "Wall";
            if (p.T == "place") return $"Building: {At(l["place"], p.I)?["id"].Text ?? "?"} (from {At(l["place"], p.I)?["level"].Text ?? "?"})";
            return $"Point: {p.Name}{(string.IsNullOrEmpty(p.Site) ? "" : $" (site {p.Site})")}";
        }
    }
}
