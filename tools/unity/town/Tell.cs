using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using PaidLeave.Three;

/// Writes down everything about a scene, just as referencePage.ts does for the browser game's own.
sealed class Tell
{
    readonly BinaryWriter floats;
    long at;
    public long Numbers => at;
    readonly Dictionary<BufferGeometry, int> geos = new Dictionary<BufferGeometry, int>();
    readonly List<string> G = new List<string>();
    public Tell(Stream s) { floats = new BinaryWriter(s); }

    /// Shapes stand still, and are written down once for all the times looked at. Smoke and fire do not.
    public void NewShapes() { geos.Clear(); G.Clear(); }

    static readonly string[] Orders = (string[])typeof(Page).GetField("Orders", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static).GetValue(null);
    static readonly HashSet<string> Wordy = new HashSet<string> { "fillText", "strokeText", "fillStyle", "strokeStyle", "lineCap", "lineJoin", "shadowColor", "globalCompositeOperation", "font", "textAlign", "textBaseline", "filter" };

    static string S(double v) => double.IsNaN(v) || double.IsInfinity(v) ? "null" : v == 0 ? "0" : v.ToString("R", CultureInfo.InvariantCulture);
    static string S(bool b) => b ? "true" : "false";
    static string S(string s)
    {
        if (s == null) return "null";
        var b = new StringBuilder("\"");
        foreach (var c in s) if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32) b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c);
        return b.Append('"').ToString();
    }
    static string L(IEnumerable<string> l) => "[" + string.Join(",", l) + "]";
    static string L(params double[] l) => L(l.Select(S));
    static string C(Color c, double k = 1) => c == null ? "null" : L(c.r * k, c.g * k, c.b * k);
    static int Sum(byte[] d) { unchecked { var h = 0; foreach (var b in d) h = h * 31 + b; return h; } }

    string Floats(float[] l) { foreach (var f in l) floats.Write(f); at += l.Length; return $"{at - l.Length},{l.Length}"; }
    string Floats(int[] l) { foreach (var f in l) floats.Write((float)f); at += l.Length; return $"{at - l.Length},{l.Length}"; }

    static string Told(Page page)
    {
        var o = page.orders;
        var to = new List<string>();
        for (var i = 0; i < o.Count;)
        {
            var name = Orders[(int)o[i]];
            var n = (int)o[i + 1];
            var a = o.GetRange(i + 2, n).Select(S).ToArray();
            string W(int k) => S(Page.Words[(int)o[i + 2 + k]]);
            if (name == "putImageData") a[0] = Sum(page.images[(int)o[i + 2]]).ToString();
            else if (name == "drawImage") a[0] = "0";
            else if (Wordy.Contains(name) && n > 0)
            {
                if (o[i + 2] >= 0) a[0] = W(0);
                else for (var k = 2 - (int)o[i + 2]; k < n; k += 2) a[k] = W(k);
            }
            to.Add(S(name));
            to.AddRange(a);
            i += 2 + n;
        }
        return L(to);
    }

    public string Scene(Object3D root)
    {
        root.UpdateMatrixWorld(true);
        var mats = new Dictionary<Material, int>();
        var pics = new Dictionary<Source, int>();
        List<string> M = new List<string>(), P = new List<string>(), N = new List<string>();
        string Picture(Texture t)
        {
            if (t == null) return "null";
            if (!pics.TryGetValue(t.source, out var i))
            {
                pics[t.source] = i = P.Count;
                var s = t.source;
                P.Add($"{{\"w\":{S(s.canvas?.width ?? s.width)},\"h\":{S(s.canvas?.height ?? s.height)},\"orders\":{(s.canvas == null ? "null" : Told(s.canvas))},\"data\":{(s.data == null ? "null" : Sum(s.data).ToString())}}}");
            }
            if (t.matrixAutoUpdate) t.UpdateMatrix();
            var e = t.matrix.elements;
            return $"{{\"pic\":{i},\"srgb\":{S(t.srgb)},\"wrap\":{S(t.wrapS == Wrap.Repeat)},\"sharp\":{S(t.magFilter == Filter.Nearest)},\"flip\":{S(t.flipY)},\"laid\":{L(e[0], e[3], e[6], e[1], e[4], e[7])}}}";
        }
        int Paint(Material m)
        {
            if (mats.TryGetValue(m, out var i)) return i;
            mats[m] = i = M.Count;
            M.Add("");
            var own = m is ShaderMaterial q ? "{" + string.Join(",", q.uniforms.Select(u => S(u.Key) + ":" + (u.Value switch { Color c => C(c), Vector3 v => L(v.x, v.y, v.z), Vector2 v => L(v.x, v.y), bool b => S(b), null => "null", _ => S(Convert.ToDouble(u.Value)) }))) + "}" : "null";
            M[i] = $"{{\"lit\":{S(m.emissive != null)},\"c\":{C(m.color)},\"opacity\":{S(m.opacity)},\"glow\":{(m.emissive == null ? "[0,0,0]" : C(m.emissive, m.emissiveIntensity))},\"self\":{L(m.self ?? new double[5])},"
                + $"\"map\":{Picture(m.map)},\"shines\":{Picture(m.emissiveMap)},\"corners\":{S(m.vertexColors)},\"flat\":{S(m.flatShading)},\"side\":{(int)m.side},\"see\":{S(m.transparent)},\"blending\":{(int)m.blending},"
                + $"\"cut\":{S(m.alphaTest)},\"deep\":{S(m.depthWrite)},\"top\":{S(!m.depthTest)},\"drawn\":{S(m.visible && m.colorWrite)},\"near\":{(m.polygonOffset ? L(m.polygonOffsetFactor, m.polygonOffsetUnits) : "[0,0]")},"
                + $"\"fog\":{S(m.fog)},\"size\":{S(m.size)},\"once\":{S(m.stencilWrite)},\"uniforms\":{own}}}";
            return i;
        }
        int Shape(BufferGeometry g)
        {
            if (geos.TryGetValue(g, out var i)) return i;
            geos[g] = i = G.Count;
            var a = string.Join(",", g.attributes.Select(q => $"{S(q.Key)}:[{Floats(q.Value.array)},{q.Value.itemSize}]"));
            G.Add($"{{\"a\":{{{a}}},\"index\":{(g.index == null ? "null" : $"[{Floats(g.index.array)}]")},\"groups\":{L(g.groups.Select(q => $"[{q.start},{q.count},{q.materialIndex}]"))}}}");
            return i;
        }
        void Walk(Object3D o, string path)
        {
            var type = o switch { LOD _ => "LOD", InstancedMesh _ => "InstancedMesh", LineSegments _ => "LineSegments", Line _ => "Line", Points _ => "Points", Mesh _ => "Mesh", Light l => l.GetType().Name, _ => "Object3D" };
            var b = new StringBuilder($"{{\"path\":\"{path}\",\"type\":\"{type}\",\"name\":{S(o.name)},\"visible\":{S(o.visible)},\"cast\":{S(o.castShadow)},\"get\":{S(o.receiveShadow)},\"order\":{S(o.renderOrder)},\"at\":{L(o.matrixWorld.elements)}");
            if (o is Mesh { geometry: { } g } m)
                b.Append($",\"geo\":{Shape(g)},\"mats\":{L((m.materials ?? new List<Material> { m.material }).Select(q => Paint(q).ToString()))},\"many\":{S(m.materials != null)},\"fat\":{S(m.shadowFat != 0)}");
            if (o is InstancedMesh im) b.Append($",\"inst\":{{\"n\":{im.count},\"m\":[{Floats(im.instanceMatrix.array)}],\"c\":{(im.instanceColor == null ? "null" : $"[{Floats(im.instanceColor.array)}]")}}}");
            if (o is LOD lod) b.Append($",\"levels\":{L(lod.levels.Select(l => L(l.distance, l.hysteresis)))}");
            if (o is Light li)
            {
                double d = 0, decay = 0, angle = 0, soft = 0;
                Object3D to = null;
                Color ground = null;
                if (li is PointLight pl) (d, decay) = (pl.distance, pl.decay);
                if (li is SpotLight sl) (d, decay, angle, soft, to) = (sl.distance, sl.decay, sl.angle, sl.penumbra, sl.target);
                if (li is DirectionalLight dl) to = dl.target;
                if (li is HemisphereLight hl) ground = hl.groundColor;
                var e = to?.matrixWorld.elements;
                b.Append($",\"light\":{{\"c\":{C(li.color)},\"k\":{S(li.intensity)},\"d\":{S(d)},\"decay\":{S(decay)},\"angle\":{S(angle)},\"soft\":{S(soft)},\"to\":{(e == null ? "null" : L(e[12], e[13], e[14]))},\"ground\":{C(ground)}}}");
            }
            N.Add(b.Append('}').ToString());
            for (var i = 0; i < o.children.Count; i++) Walk(o.children[i], $"{path}/{i}");
        }
        Walk(root, "");
        floats.Flush();
        return $"{{\"nodes\":{L(N)},\"geos\":{L(G)},\"mats\":{L(M)},\"pics\":{L(P)}}}";
    }
}
