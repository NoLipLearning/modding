using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.Three;

/// Stands where Unity does (Stage.cs) and counts what it would have to keep. Anything drawn, or left standing, that was let go of is a fault.
sealed class Counted : ISceneHost
{
    public readonly HashSet<int> shapes = new(), paints = new(), pictures = new();
    readonly Dictionary<int, PaintLook> looks = new();
    readonly Dictionary<int, (int shape, int paint)> standing = new();
    /// What Unity has to do for one picture (`ALONE=speed`): things handed over anew and drawn one by one, things that stand (each a piece), corners
    /// sent to the graphics card, things put down and taken away again.
    public sealed class Load { public long loose, looseShadows, stands, sent, sentCorners, put, gone, pictures, looseCorners, standCorners; }
    public Load load = new();
    readonly Dictionary<int, int> corners = new();
    readonly Dictionary<int, (int pieces, int corners)> pieces = new();
    /// Who the loose things and the new shapes belong to, added up.
    public readonly Dictionary<string, (double loose, double corners)> by = new();
    void By(string who, int l, int c) { by.TryGetValue(who, out var was); by[who] = (was.loose + l, was.corners + c); }
    readonly SceneList list;
    public long bytes;
    readonly Dictionary<int, long> size = new();
    public int missing, let, resized;
    /// What is drawn in a picture: how many pieces, and how many corners of them.
    readonly Dictionary<int, long> edges = new();
    public long all, triangles, drawn;
    void Count(int shape) { all++; triangles += edges.TryGetValue(shape, out var n) ? n / 3 : 0; }
    readonly Dictionary<int, (int, int)> wide = new();
    public Counted() { list = new SceneList(this) { leads = true }; }

    public double Share { set => list.share = value; }
    public bool Settled => list.whole;
    void Is(int id, long n) { if (size.TryGetValue(id, out var was)) bytes -= was; bytes += size[id] = n; }
    public void Shape(int id, int kind, float[] at, float[] n, float[] uv, float[] c, int cSize, int[] index, float[] bone, float[] weight, float[] rest)
    {
        shapes.Add(id);
        (load.sent, load.sentCorners) = (load.sent + 1, load.sentCorners + at.Length / 3);
        edges[id] = index?.Length ?? at.Length / 3;
        corners[id] = at.Length / 3;
        By($"shape {id} of {at.Length / 3}", 0, at.Length / 3);
        // What Unity keeps: place, upright, colour, picture place, and what is there of the rest.
        Is(id, at.Length / 3 * (12 + 12 + 16 + (uv != null ? 8 : 0) + (bone != null ? 32 : 0) + (rest != null ? 12 : 0)) + (index?.Length ?? at.Length / 3) * 4);
    }
    public void Dress(int id, float[] edge, float[] cloth, float[] paint, float[] mask) { }
    public void Parts(int id, (int start, int count)[] parts) { }
    public void Paint(int id, PaintLook p) { paints.Add(id); looks[id] = p; }
    /// What the last sheet of a face's size was painted from.
    public double[] face;
    public void Picture(int id, int w, int h, double[] orders, IReadOnlyList<string> words, PictureLook how) { if (w == 480) face = orders; pictures.Add(id); load.pictures++; if (wide.TryGetValue(id, out var was) && was != (w, h)) resized++; wide[id] = (w, h); Is(id, w * h * 4L * 4 / 3); }
    public void Dots(int id, byte[] data) { }
    public void Image(int id, byte[] data) { }
    public void Fur(int id, IReadOnlyDictionary<string, double[]> coat, float[] table, int wide, int high) { }
    public void Sky(IReadOnlyDictionary<string, object> numbers) { }
    public void Sky(Color plain) { }
    public void Let(Left what, int id)
    {
        let++;
        if (size.Remove(id, out var n)) bytes -= n;
        if (!(what == Left.Shape ? shapes : what == Left.Paint ? paints : pictures).Remove(id)) missing++;
        if (what == Left.Paint) looks.Remove(id);
    }

    public void Draw(Scene scene, PerspectiveCamera eye)
    {
        if (list.roots.Count != 1 || list.roots[0] != scene) { list.roots.Clear(); list.roots.Add(scene); }
        (list.fog, list.background) = (scene.fog, scene.background as Color);
        if (eye.parent == null) eye.UpdateMatrixWorld();
        load = new();
        list.Collect(eye);
        if (told != null) Sum(scene);
        Read(list.numbers);
        drawn++;
        foreach (var (shape, paint) in standing.Values) { Has(shape, paint); Count(shape); }
        foreach (var (many, all) in pieces.Values) (load.stands, load.standCorners) = (load.stands + many, load.standCorners + all);
    }
    void Has(int shape, int paint)
    {
        if (!shapes.Contains(shape) || !looks.TryGetValue(paint, out var p)) { missing++; return; }
        foreach (var m in new[] { p.map, p.shines, p.cloth }) if (m != 0 && !pictures.Contains(m)) missing++;
    }
    /// The smaller copies (Hud/Mips.cs): a plain colour stays itself all the way down, black and white mix as light, and every shape of picture fits.
    public static (string wrong, double ms) Smaller()
    {
        foreach (var (w, h) in new[] { (512, 512), (256, 64), (300, 17), (1, 9), (7, 1), (1, 1) })
            foreach (var srgb in new[] { true, false })
                for (var c = 0; c < 256; c += w > 200 ? 51 : 1)
                {
                    var all = new byte[PaidLeave.Mips.Size(w, h)];
                    Array.Fill(all, (byte)c, 0, w * h * 4);
                    PaidLeave.Mips.Fill(all, w, h, srgb);
                    if (all.Any(x => x != c)) return ($"{c} doesn't stay {c} at {w} by {h}", 0);
                }
        var two = new byte[PaidLeave.Mips.Size(2, 2)];
        Array.Fill(two, (byte)255, 0, 8);
        PaidLeave.Mips.Fill(two, 2, 2, true);
        if (two[16] != 188) return ($"half white is {two[16]}", 0);
        var face = new byte[PaidLeave.Mips.Size(512, 512)];
        PaidLeave.Mips.Fill(face, 512, 512, true);
        var from = System.Diagnostics.Stopwatch.StartNew();
        PaidLeave.Mips.Fill(face, 512, 512, true);
        return (null, from.Elapsed.TotalMilliseconds);
    }
    /// A sheet that was packed away and painted on again must be the same, dot for dot, as one that stayed awake.
    public static string Packed()
    {
        var words = new[] { "#204080c0", "rgba(255, 90, 10, 0.3)", "bold 20px sans-serif", "Paid Leave" };
        double O(string name) => PaidLeave.Three.Page.Order(name);
        var one = new List<double>();
        var two = new List<double>();
        void Add(List<double> to, string name, params double[] n) { to.Add(O(name)); to.Add(n.Length); to.AddRange(n); }
        Add(one, "size", 200, 120);
        Add(one, "fillStyle", 0);
        Add(one, "fillRect", 10, 10, 150, 80);
        Add(one, "translate", 13, 7);
        Add(one, "rotate", 0.3);
        Add(one, "fillStyle", 1);
        Add(two, "fillRect", 20, 5, 90, 60);
        Add(two, "strokeRect", 30, 15, 50, 30);
        using var awake = new PaidLeave.Painter();
        using var packed = new PaidLeave.Painter();
        foreach (var p in new[] { awake, packed }) p.Run(one.ToArray(), words);
        packed.Rest();
        if (!packed.Asleep) return "it was not packed";
        // Copied from while it is packed, as one sheet does from another.
        using var copy = new PaidLeave.Painter { Near = _ => packed };
        var three = new List<double>();
        Add(three, "size", 200, 120);
        Add(three, "drawImage", 1, 0, 0);
        copy.Run(three.ToArray(), words);
        if (!copy.Read().AsSpan().SequenceEqual(awake.Read())) return "a copy of it is not the same";
        packed.Rest();
        foreach (var p in new[] { awake, packed }) p.Run(two.ToArray(), words);
        packed.Rest();
        var (a, b) = (awake.Read(), packed.Read());
        return !a.AsSpan().SequenceEqual(b) ? "painted on again it is not the same" : a.All(x => x == 0) ? "nothing was painted" : null;
    }

    /// HASH=file: one number for how everybody stands in each picture, with all that hangs on them, so that two versions of the same game can be
    /// compared (`cmp`). Not what Unity is told: bodies are made beside the game, and when one is ready differs from run to run.
    readonly StreamWriter told = Environment.GetEnvironmentVariable("HASH") is { Length: > 0 } file ? Steady(file) : null;
    /// Who is posed anew in which picture goes by real time as well, so that stands still here.
    static StreamWriter Steady(string file)
    {
        PaidLeave.Core.Glances.Clock = () => 0;
        return new StreamWriter(file) { AutoFlush = true };
    }
    /// HASHAT=334: everything in that picture, to see what the difference is.
    readonly int at = int.TryParse(Environment.GetEnvironmentVariable("HASHAT"), out var n) ? n : -1;
    int summed;
    void Sum(Scene scene)
    {
        ulong Of(ulong sum, double n) => (sum ^ (uint)BitConverter.SingleToInt32Bits((float)n)) * 1099511628211UL;
        var (all, people) = (0UL, 0);
        summed++;
        foreach (var who in scene.children)
        {
            if (!who.visible || !who.userData.ContainsKey("person")) continue;
            people++;
            who.Traverse(o =>
            {
                if (o is Mesh) return;
                var sum = 14695981039346656037UL;
                foreach (var n in new[] { o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z }) sum = Of(sum, n);
                all += sum;
                if (at == summed) Console.WriteLine($"THING {people} '{o.parent?.name}' > '{o.name}' {o.position.x:R} {o.position.y:R} {o.position.z:R}, {o.quaternion.x:R} {o.quaternion.y:R} {o.quaternion.z:R} {o.quaternion.w:R}, {o.scale.x:R} {o.scale.y:R} {o.scale.z:R}");
            });
        }
        told.WriteLine($"{people} {all:x}");
    }

    /// Goes through the list as Stage.cs does.
    void Read(float[] n)
    {
        for (var i = 0; ;)
        {
            var what = (int)n[i++];
            if (what == 0) return;
            if (what == 13) { load.gone++; pieces.Remove((int)n[i]); standing.Remove((int)n[i++]); continue; }
            var keep = 0;
            if (what == 12) { keep = (int)n[i]; i += 2; what = 1; }
            switch (what)
            {
                case 2: i += 8; break;
                case 3: i += 6; break;
                case 4: i += 15; break;
                case 5: i += 8; break;
                case 6: i += 4; break;
                case 7: case 10: i++; break;
                case 11: Has((int)n[i], (int)n[i + 1]); i += 4 + (int)n[i + 3]; break;
                case 1:
                    Has((int)n[i], (int)n[i + 1]);
                    if (keep != 0) standing[keep] = ((int)n[i], (int)n[i + 1]);
                    var (flags, shape) = ((int)n[i + 4], (int)n[i]);
                    i += 18;
                    if ((flags & 2) != 0) i += 36;
                    if ((flags & 4) != 0) i += 1 + 12 * (int)n[i];
                    if ((flags & 8) != 0) i += 5 + 4 * (int)n[i];
                    if ((flags & 64) != 0) i += 8 + 5 * (int)n[i];
                    var copies = (flags & 16) != 0 ? (int)n[i] : 1;
                    if (keep != 0)
                    {
                        // As `Together` in Stage.cs: small solid ones become one piece.
                        var one = copies >= 8 && corners.GetValueOrDefault(shape) is var v && v <= 600 && (long)v * copies <= 400000;
                        (pieces[keep], load.put) = ((one ? 1 : copies, copies * corners.GetValueOrDefault(shape)), load.put + 1);
                    }
                    else { load.loose += copies; load.looseCorners += copies * corners.GetValueOrDefault(shape); if ((flags & 1) != 0) load.looseShadows += copies; By($"shape {shape} of {corners.GetValueOrDefault(shape)}{((flags & 16) != 0 ? " many" : "")}", copies, 0); }
                    if ((flags & 16) != 0) i += 1 + ((flags & 32) != 0 ? 15 : 12) * (int)n[i];
                    break;
                default: throw new Exception("the list goes wrong at " + what);
            }
        }
    }
    public override string ToString() => $"{shapes.Count} shapes, {paints.Count} paints, {pictures.Count} pictures, {bytes / 1e6:0} MB; the game itself {GC.GetTotalMemory(true) / 1e6:0} MB";
}
