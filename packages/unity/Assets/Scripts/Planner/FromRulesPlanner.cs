using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

namespace PaidLeave.Planner
{
    /// The level file is not what a level has to be.
    public sealed class LevelFault : Exception
    {
        /// Where in the file, for people: `interior/walls/3`.
        public readonly string Where;
        /// The old message is a JSON list of faults, and only its first line was ever shown: a lone `[`.
        public LevelFault(string where, string why) : base($"[\n  {where}: {why}\n]") => Where = where;
    }

    /// What the editor needs of packages/shared: the size of furniture, and reading and writing a level file. When the rules
    /// are in C#, this file goes and the editor asks them.
    public static class FromRules
    {
        // ---- interior.ts ----

        public struct Size { public double w, d; public double color; }
        /// In the order the editor's list has them.
        public static readonly string[] FurnitureKinds =
        {
            "sofa", "armchair", "table", "chair", "bed", "counter", "fridge", "stove", "tv", "shelf", "dresser", "toilet", "bathtub",
            "sink", "coffeeTable", "washers",
        };
        public static readonly Dictionary<string, Size> Furniture = new Dictionary<string, Size>
        {
            ["sofa"] = new Size { w = 2.0, d = 0.9, color = 0x4a4f5a },
            ["armchair"] = new Size { w = 0.9, d = 0.9, color = 0x5a4a3e },
            ["table"] = new Size { w = 1.4, d = 0.8, color = 0x6b4a30 },
            ["chair"] = new Size { w = 0.45, d = 0.45, color = 0x6b4a30 },
            ["bed"] = new Size { w = 1.6, d = 2.05, color = 0x6f7c8c },
            ["counter"] = new Size { w = 2.4, d = 0.62, color = 0xb9b2a5 },
            ["fridge"] = new Size { w = 0.75, d = 0.7, color = 0xd8d8d4 },
            ["stove"] = new Size { w = 0.76, d = 0.64, color = 0x3a3a3c },
            ["tv"] = new Size { w = 1.2, d = 0.12, color = 0x101114 },
            ["shelf"] = new Size { w = 1.0, d = 0.35, color = 0x5d4632 },
            ["dresser"] = new Size { w = 1.2, d = 0.5, color = 0x5d4632 },
            ["toilet"] = new Size { w = 0.4, d = 0.7, color = 0xe8e8e4 },
            ["bathtub"] = new Size { w = 1.7, d = 0.75, color = 0xe8e8e4 },
            ["sink"] = new Size { w = 0.6, d = 0.48, color = 0xe8e8e4 },
            ["coffeeTable"] = new Size { w = 1.1, d = 0.55, color = 0x6b4a30 },
            ["washers"] = new Size { w = 2.8, d = 0.7, color = 0xe2e4e6 },
        };
        /// Quarter turns (0-3) for a rotation in radians; null: none given.
        public static int QuarterTurns(Json rotY) => (int)((Js.Round((rotY?.Number ?? 0) / (Math.PI / 2)) % 4 + 4) % 4);

        /// `Math.hypot(a, b)` to the last digit, as V8 adds it up: which of two things is nearer can hang on that digit.
        public static double Hypot(double a, double b)
        {
            a = Math.Abs(a);
            b = Math.Abs(b);
            if (double.IsInfinity(a) || double.IsInfinity(b)) return double.PositiveInfinity;
            var max = Math.Max(a, b);
            if (double.IsNaN(max) || max == 0) return max;
            double sum = 0, lost = 0;
            foreach (var v in new[] { a / max, b / max })
            {
                var add = v * v - lost;
                var next = sum + add;
                lost = next - sum - add;
                sum = next;
            }
            return Math.Sqrt(sum) * max;
        }

        // ---- level.ts ----

        const int LevelVersion = 1;
        /// Reads a level file of any known version. Throws a `LevelFault` when it is none.
        public static Json LoadLevel(Json raw)
        {
            var o = raw != null && raw.IsObject ? raw.Copy() : Json.Object();
            if (o["version"] is null) o["version"] = LevelVersion;
            return Level(o, "");
        }

        /// The text of the level's file: checked, names in the schema's order, six decimals. A file loaded and saved is the same text.
        public static string SaveLevel(Json level)
        {
            var o = level.Copy();
            o["version"] = LevelVersion;
            return Rounded(Level(o, "")).Write(1) + "\n";
        }
        static Json Rounded(Json v)
        {
            if (v.IsNumber) return Js.Round(v.Number * 1e6) / 1e6;
            if (v.IsList) return Json.List(v.Items.Select(Rounded));
            if (!v.IsObject) return v;
            var o = Json.Object();
            foreach (var n in v.Names) o[n] = Rounded(v[n]);
            return o;
        }

        /// The walls of the buildings a level places from other files, where they stand in it. Of `placeBuildings` this is all
        /// that the plan draws. Its other complaint, two sites of one name, is left to the game's own check.
        public static List<Json> PlacedWalls(Json level, Json levels, int depth = 0)
        {
            var walls = new List<Json>(level["interior"]?["walls"]?.Items ?? Array.Empty<Json>());
            var place = level["place"]?.Items;
            if (place == null || place.Count == 0) return walls;
            if (depth > 4) throw new InvalidOperationException($"level {level["id"].Text} places buildings more than 4 deep (a loop?)");
            foreach (var b in place)
            {
                var name = b["level"].Text;
                var raw = levels[name] ?? throw new InvalidOperationException($"level {level["id"].Text} places \"{name}\", which doesn't exist");
                var at = b["at"];
                foreach (var w in PlacedWalls(raw, levels, depth + 1))
                {
                    var moved = w.Copy();
                    moved["from"] = Moved(w["from"], at);
                    moved["to"] = Moved(w["to"], at);
                    walls.Add(moved);
                }
            }
            return walls;
        }
        static Json Moved(Json p, Json by) => Json.Object(("x", p["x"].Number + by["x"].Number), ("z", p["z"].Number + by["z"].Number));

        // ---- schemas.ts: LevelSchema ----

        /// Gives back the clean value, or throws. `v` is null for a field that is not there.
        delegate Json Kind(Json v, string at);
        static Json No(string at, string why) => throw new LevelFault(at.TrimStart('/'), why);

        static readonly Kind Any = (v, at) => v;
        static readonly Kind Text = (v, at) => v != null && v.IsText ? v : No(at, "expected text");
        static readonly Kind Flag = (v, at) => v != null && (v.IsTrue || v.IsFalse) ? v : No(at, "expected true or false");
        static Kind Num(Func<double, bool> ok = null) => (v, at) =>
            v != null && v.IsNumber && !double.IsNaN(v.Number) && !double.IsInfinity(v.Number) && (ok == null || ok(v.Number)) ? v : No(at, "expected another number");
        static readonly Kind N = Num(), From0 = Num(x => x >= 0), Above0 = Num(x => x > 0), Unit = Num(x => x >= 0 && x <= 1), Count = Num(x => Whole(x) && x > 0);
        static bool Whole(double x) => Math.Floor(x) == x && Math.Abs(x) <= 9007199254740991;
        static Kind One(params string[] of) => (v, at) => v != null && v.IsText && Array.IndexOf(of, v.Text) >= 0 ? v : No(at, "expected one of " + string.Join(", ", of));
        static Kind List(Kind of, int least = 0) => (v, at) =>
            v != null && v.IsList && v.Items.Count >= least ? Json.List(v.Items.Select((x, i) => of(x, at + "/" + i))) : No(at, $"expected a list of {least} or more");
        static Kind Exactly(int n, Kind of) => (v, at) => v != null && v.IsList && v.Items.Count == n ? List(of)(v, at) : No(at, $"expected {n} values");
        static Kind Each(Kind of) => (v, at) => Fields(v, at, null, of);
        /// `name?` may be left out. Anything the list does not name is dropped, or goes to `rest`.
        static Kind Obj(params (string name, Kind of)[] fields) => (v, at) => Fields(v, at, fields, null);
        static Json Fields(Json v, string at, (string name, Kind of)[] fields, Kind rest, bool strict = false)
        {
            if (v == null || !v.IsObject) return No(at, "expected an object");
            var o = Json.Object();
            var known = new HashSet<string>(StringComparer.Ordinal);
            foreach (var (name, of) in fields ?? Array.Empty<(string, Kind)>())
            {
                var may = name.EndsWith("?");
                var n = may ? name.Substring(0, name.Length - 1) : name;
                known.Add(n);
                if (!(may && v[n] is null)) o[n] = of(v[n], at + "/" + n);
            }
            if (rest != null || strict)
                foreach (var n in v.Names)
                    if (!known.Contains(n)) o[n] = strict ? No(at + "/" + n, "nobody knows this one") : rest(v[n], at + "/" + n);
            return o;
        }
        static Kind Where(Kind of, Func<Json, bool> ok, string why) => (v, at) =>
        {
            var o = of(v, at);
            return ok(o) ? o : No(at, why);
        };

        static readonly Kind Vec3 = Obj(("x", N), ("y", N), ("z", N)), XZ = Obj(("x", N), ("z", N));
        static readonly Kind Area = Obj(("minX", N), ("maxX", N), ("minZ", N), ("maxZ", N));
        static readonly Kind Box = Obj(("center", Vec3), ("half", Vec3), ("tag", Text));
        static readonly Kind Prop = Obj(
            ("kind", One("car", "house", "tree", "streetlight", "mailbox", "trashcan", "fence", "model", "block", "decor", "prop", "set")),
            ("id?", Text), ("pos", Vec3), ("rotY?", N), ("scale?", Above0), ("params?", Each(Any)));
        static readonly Kind Color = (v, at) => v != null && (v.IsNumber && Whole(v.Number) && v.Number >= 0 && v.Number <= 0xffffff || v.IsText && Hex(v.Text)) ? v : No(at, "expected a colour");
        static bool Hex(string s) => s.Length == 7 && s[0] == '#' && s.Skip(1).All(Uri.IsHexDigit);
        static readonly Kind Env = Obj(("background", Color), ("fog", Obj(("color", Color), ("density", From0))),
            ("hemi", Obj(("sky", Color), ("ground", Color), ("intensity", From0))), ("moon", Obj(("color", Color), ("intensity", From0), ("pos", Vec3))));
        static readonly Kind Light = Obj(("id", Text), ("kind", One("point", "spot")), ("color", Color), ("intensity", From0), ("range", Above0), ("pos", Vec3),
            ("target?", Vec3), ("angle?", Above0), ("penumbra?", Unit), ("shadow?", Flag), ("strobe?", One("red", "blue")), ("peak?", From0), ("nightOnly?", Flag), ("blink?", Flag));
        static readonly Kind When = List(One("day", "dusk", "night")), Side = One("n", "s", "e", "w");
        static readonly Kind Opening = Obj(("at", From0), ("width", Above0), ("kind", One("door", "gap", "window")), ("sill?", From0), ("top?", Above0));
        static readonly Kind Wall = Where(
            Obj(("from", XZ), ("to", XZ), ("thick?", Above0), ("height?", Above0), ("openings?", List(Opening)), ("color?", Color)),
            w => w["from"]["x"].Number == w["to"]["x"].Number || w["from"]["z"].Number == w["to"]["z"].Number, "walls must run along X or Z");
        static readonly Kind Interior = Obj(("height", Above0), ("ceiling", Flag), ("walls", List(Wall)),
            ("floors", List(Obj(("area", Area), ("kind", One("wood", "carpet", "tile", "concrete")), ("color?", Color), ("shell?", Flag)))),
            ("rooms", List(Obj(("id", Text), ("name", Text), ("areas", List(Area, 1)), ("clearable?", Flag), ("site?", Text), ("own?", Flag)))),
            ("furniture", List(Obj(("kind", One(FurnitureKinds)), ("pos", Vec3), ("rotY?", N), ("color?", Color)))));
        static readonly Kind Route = List(Obj(("id", Text), ("points", List(XZ, 2)), ("when?", When)));
        static readonly Kind Site = Obj(("id", Text), ("address?", Text), ("kinds", List(Text, 1)), ("district?", Text), ("points?", Each(Vec3)), ("yaw?", N),
            ("adds?", Obj(("props?", List(Prop)), ("solids?", List(Area)), ("colliders?", List(Box)), ("lights?", List(Light)))));
        static readonly Kind Building = Obj(("area", Area), ("h", N), ("facing", Side), ("wall", N), ("trim?", N), ("floors?", N), ("sign?", Text), ("signGlow?", N), ("sub?", Text),
            ("awning?", Exactly(2, N)), ("band?", Exactly(2, N)), ("parapet?", One("flat", "stepped", "false")), ("windows?", One("lit", "dark", "blinds", "boarded", "own")),
            ("rooms?", Count), ("rollups?", Flag), ("tv?", N), ("taped?", N), ("walkway?", Flag), ("hollow?", Flag), ("shell?", Flag), ("open?", List(Count)), ("cut?", Exactly(2, N)), ("door?", N),
            ("notes?", List(Obj(("text", Text), ("at", N), ("y", N), ("w", N), ("h", N), ("glow?", N), ("side?", One("front", "n", "s", "e", "w")), ("flicker?", Flag), ("paint?", N)))));

        static readonly Kind Level = Obj(
            ("version?", Num(x => x == LevelVersion)), ("id", Text), ("bounds", Area), ("solids", List(Area)), ("colliders", List(Box)), ("props", List(Prop)),
            ("residents?", List(Obj(("id", Text), ("at", XZ), ("yaw", N), ("seat?", From0), ("stand?", XZ), ("pose?", Text)))),
            ("doors?", List(Obj(("id", Text), ("hinge", Vec3), ("width", Above0), ("rotY", N), ("openAngle", N), ("open?", Flag), ("kind?", One("door", "gate")), ("bars?", Flag), ("locked?", Flag), ("color?", N)))),
            ("points", (v, at) => Fields(v, at, new[] { ("playerStart", Vec3) }, Vec3)),
            ("sites?", List(Site)), ("env?", Env),
            ("surfaces?", List(Obj(("kind", One("grass", "road", "gravel", "concrete", "wood", "carpet", "tile")), ("area", Area), ("name?", Text)))),
            ("lights?", List(Light)), ("ground?", One("route", "plain")),
            ("roof?", (v, at) => Fields(v, at, new[] { ("area", Area), ("drop", Above0) }, null, true)),
            ("terrain?", Where(Obj(("at", XZ), ("cell", Above0), ("heights", List(List(From0, 2), 2))),
                t => t["heights"].Items.All(r => r.Items.Count == t["heights"].Items[0].Items.Count), "every row needs the same length")),
            ("hills?", List(Obj(("x", N), ("z", N), ("rx", Above0), ("rz", Above0), ("h", Above0)))),
            ("interior?", Interior),
            ("place?", List(Obj(("id", Text), ("level", Text), ("at", XZ), ("address?", Text), ("kinds?", List(Text)), ("district?", Text)))),
            ("districts?", Each(Obj(("name", Text), ("radio", List(Text, 1))))),
            ("routes?", Route), ("walks?", Route),
            ("waits?", List(Obj(("at", XZ), ("secs", Exactly(2, N)), ("pose", Text), ("when?", When)))),
            ("sounds?", List(Obj(("id", Text), ("at", XZ), ("r", N), ("day", List(Text)), ("night", List(Text))))),
            ("lots?", List(Obj(("area", Area), ("kind", One("parking", "plaza", "yard")), ("facing?", Side)))),
            ("buildings?", List(Building)),
            ("landmarks?", List(Obj(("kind", Text), ("at?", XZ), ("to?", XZ), ("rotY?", N), ("h?", N), ("color?", N), ("text?", Text)))),
            ("edges?", List(Obj(("kind", One("water", "rail", "ridge", "hills", "barricade", "boardwalk", "pier", "boat", "wagon")), ("area?", Area), ("at?", XZ), ("facing?", Side), ("text?", Text), ("style?", Text)))),
            ("spikePoints?", List(Obj(("id", Text), ("name", Text), ("at", XZ), ("path", List(XZ, 2))))),
            ("crashTargets?", List(Obj(("id", Text), ("name", Text), ("at", XZ), ("into", XZ), ("depth?", N), ("line?", Text)))));
    }
}
