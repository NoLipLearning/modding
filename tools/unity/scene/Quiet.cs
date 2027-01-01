// Things that say they stand still must look exactly as if they had never said so. A made-up town with houses that say it, and the same
// town that doesn't, are both handed over for some hundred pictures; what Unity would then be showing must be the same.
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.Three;

static class Quiet
{
    /// As Unity keeps it: what stands, and what is drawn for one picture. Ids are read as names, since the two lists count differently.
    sealed class Shown
    {
        public readonly Dictionary<int, string> standing = new();
        public readonly List<string> now = new();
        public int written;
        public void Read(SceneList l, Func<int, string> paint)
        {
            now.Clear();
            written = l.length;
            var f = l.numbers;
            for (var i = 0; ;)
            {
                var what = (int)f[i++];
                if (what == 0) return;
                if (what == 13) { if (!standing.Remove((int)f[i++])) throw new Exception("took away what wasn't there"); continue; }
                if (what == 2) { now.Add("lamp " + string.Join(" ", f.Skip(i).Take(8))); i += 8; continue; }
                var keep = 0;
                if (what == 12) { keep = (int)f[i]; i += 2; }
                else if (what != 1) throw new Exception("what is " + what);
                var s = paint((int)f[i + 1]) + " " + string.Join(" ", f.Skip(i + 2).Take(16));
                i += 18;
                if (keep > 0) standing.Add(keep, s); else now.Add(s);
            }
        }
        public string All => string.Join("\n", standing.Values.Concat(now).OrderBy(x => x, StringComparer.Ordinal));
    }
    sealed class Paints : ISceneHost
    {
        public readonly Dictionary<int, string> look = new();
        public void Shape(int id, int kind, float[] at, float[] n, float[] uv, float[] c, int cSize, int[] index, float[] bone, float[] weight, float[] rest) { }
        public void Dress(int id, float[] edge, float[] cloth, float[] paint, float[] mask) { }
        public void Parts(int id, (int start, int count)[] parts) { }
        public void Paint(int id, PaintLook p) => look[id] = string.Join("/", p.c);
        public void Picture(int id, int w, int h, double[] orders, IReadOnlyList<string> words, PictureLook how) { }
        public void Dots(int id, byte[] data) { }
        public void Image(int id, byte[] data) { }
        public void Let(Left what, int id) { }
        public void Fur(int id, IReadOnlyDictionary<string, double[]> coat, float[] table, int wide, int high) { }
        public void Sky(IReadOnlyDictionary<string, object> numbers) { }
        public void Sky(Color plain) { }
    }

    sealed class Town
    {
        public readonly Scene scene = new();
        public readonly List<Group> houses = new();
        public readonly List<Mesh> bricks = new();
        public readonly List<Material> paints = new();
        public readonly List<PointLight> lamps = new();
        public readonly Paints told = new();
        public readonly SceneList list;
        public readonly Shown shown = new();
        public Town(bool still, int seed)
        {
            var dice = new Random(seed);
            list = new SceneList(told, 1000);
            list.roots.Add(scene);
            var box = new BoxGeometry(1, 1, 1);
            for (var i = 0; i < 5; i++) paints.Add(new MeshToonMaterial { color = new Color(i / 5.0, 0.5, 1) });
            Mesh Brick() { var m = new Mesh(box, paints[dice.Next(5)]); m.position.Set(dice.NextDouble() * 9, i2++, 0); bricks.Add(m); return m; }
            for (var h = 0; h < 12; h++)
            {
                var g = new Group { still = still };
                g.position.Set(h * 20, 0, 0);
                for (var i = 0; i < 6; i++) g.Add(Brick());
                var (near, far) = (new Group(), new Group());
                near.Add(Brick(), Brick());
                // A version that has versions of its own.
                var inner = new LOD();
                inner.AddLevel(Brick(), 0).AddLevel(Brick(), 15);
                near.Add(inner);
                far.Add(Brick());
                g.Add(new LOD().AddLevel(near, 0).AddLevel(far, 40));
                var lamp = new PointLight(new Color(1, 1, 1), h % 2);
                lamps.Add(lamp);
                g.Add(lamp);
                houses.Add(g);
                scene.Add(g);
            }
        }
        int i2;
        public void Picture(PerspectiveCamera eye) { list.Collect(eye); shown.Read(list, id => told.look[id]); }
    }

    public static bool Check()
    {
        var least = int.MaxValue;
        for (var seed = 1; seed <= 20; seed++)
        {
            var (a, b) = (new Town(true, seed), new Town(false, seed));
            var both = new[] { a, b };
            var eye = new PerspectiveCamera();
            var dice = new Random(seed);
            var log = "";
            for (var n = 0; n < 300; n++)
            {
                if (dice.Next(3) == 0) eye.position.x += dice.NextDouble() * 12 - 5;
                eye.UpdateMatrixWorld();
                var (what, h, x) = (dice.Next(40), dice.Next(12), dice.NextDouble());
                if (what < 8) log += $"{n}:{what}/{h} ";
                foreach (var t in both)
                {
                    var g = t.houses[h];
                    if (what == 0) { ((Mesh)g.children[0]).position.x += x; g.changed++; }
                    // Never one of the versions: those still belong to who chooses between them.
                    if (what == 1) { g.Remove(g.children[1]); g.Add(t.bricks[(int)(x * 12) * 11 + n % 6]); foreach (var q in t.houses) q.changed++; }
                    if (what == 2) t.paints[h % 5].color.r = x;
                    if (what == 3) t.lamps[h].intensity = x;
                    if (what == 4) g.visible = !g.visible;
                    if (what == 5) g.position.z = x;
                    if (what == 6) { t.bricks[h].visible = !t.bricks[h].visible; foreach (var q in t.houses) q.changed++; }
                    if (what == 7) { t.scene.Remove(g); t.scene.Add(g); }
                    t.Picture(eye);
                }
                if (a.shown.All != b.shown.All) { Console.WriteLine($"still: DIFFERENT, town {seed}, picture {n}, after {log}\nmissing:\n{string.Join("\n", b.shown.All.Split('\n').Except(a.shown.All.Split('\n')).Take(4))}\ntoo many:\n{string.Join("\n", a.shown.All.Split('\n').Except(b.shown.All.Split('\n')).Take(4))}"); return false; }
                least = Math.Min(least, a.shown.written);
            }
        }
        Console.WriteLine($"still: the same in 20 towns of 300 pictures, and at best {least} numbers a picture");
        return true;
    }
}
