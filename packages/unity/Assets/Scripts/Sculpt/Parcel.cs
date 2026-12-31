using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace PaidLeave.Sculpting
{
    /// Words and one row of bytes: how lists of numbers get to JavaScript in one go (bridge/parcel.ts).
    public sealed class Parcel
    {
        readonly StringBuilder words = new();
        readonly List<(Array list, int at)> lists = new();
        int size;

        public Parcel Say(string text) { words.Append(text); return this; }
        public Parcel Say(double n) { words.Append(n.ToString("R", CultureInfo.InvariantCulture)); return this; }
        /// `"name":` and where the list lies, or nothing at all for no list.
        public Parcel List(string name, Array list)
        {
            if (list == null) return this;
            string kind = list is float[] ? "Float32Array" : list is byte[] ? "Uint8Array" : list is uint[] ? "Uint32Array" : throw new ArgumentException(name);
            if (words.Length > 0 && words[words.Length - 1] != '{') words.Append(',');
            words.Append('"').Append(name).Append("\":{\"$\":\"").Append(kind).Append("\",\"at\":").Append(size).Append(",\"n\":").Append(list.Length).Append('}');
            lists.Add((list, size));
            // Each starts at a multiple of eight, so that it can be read where it lies.
            size += (Buffer.ByteLength(list) + 7) / 8 * 8;
            return this;
        }
        public string Words => words.ToString();
        public byte[] Bytes()
        {
            var all = new byte[size];
            foreach (var (list, at) in lists) Buffer.BlockCopy(list, 0, all, at, Buffer.ByteLength(list));
            return all;
        }

        /// A finished part as body.ts takes it in (`ShapeAnswer`, without the braces round it).
        public Parcel Part(Part p)
        {
            var g = p.grid;
            Say($"\"key\":\"{p.key}\",\"name\":\"{p.seg.name}\",\"grid\":{{\"nx\":{g.nx},\"ny\":{g.ny},\"nz\":{g.nz},\"ox\":");
            Say(g.ox).Say(",\"oy\":").Say(g.oy).Say(",\"oz\":").Say(g.oz).Say(",\"cell\":").Say(g.cell);
            List("d", g.d).List("slot", g.slot).Say("},\"mesh\":{").Mesh(p.mesh).Say("},\"ball\":[");
            Say(p.ball[0]).Say(",").Say(p.ball[1]).Say(",").Say(p.ball[2]).Say(",").Say(p.ball[3]).Say("]");
            return List("bones", p.bones).List("weights", p.weights);
        }
        public Parcel Mesh(Mesh m) => List("position", m.position).List("normal", m.normal).List("slots", m.slots).List("index", m.index)
            .Say($",\"vertexCount\":{m.Corners},\"triangleCount\":{m.index.Length / 3}");
    }

    /// The bodies of people who may turn up, made beside the game (shapeWorker.ts).
    public static class Ahead
    {
        /// `job` as ahead.ts sends it. `give` gets the parts one after another and at the end "null"; it stops when nobody waits any more.
        public static void Make(Shapes shapes, string job, Func<bool> wanted, Action<string, byte[]> give)
        {
            var o = Newtonsoft.Json.Linq.JObject.Parse(job);
            bool low = (string)o["quality"] == "low";
            List<Variant> People(string key)
            {
                var all = new List<Variant>();
                foreach (var c in o[key]) all.Add(Variant.For(Look.Read((Newtonsoft.Json.Linq.JObject)c)));
                return all;
            }
            void Send(Segment seg, Variant v)
            {
                var part = shapes.Get(seg, v, low, false);
                if (!wanted()) return;
                var tile = shapes.Tile(seg, v, low, false);
                var p = new Parcel().Say("{").Part(part).Say($",\"tileKey\":\"{seg.TileKey(v, low)}\"");
                if (tile == null) p.Say(",\"tile\":null}");
                else p.List("tile", tile).Say("}");
                if (wanted()) give(p.Words, p.Bytes());
            }
            // The clothes first, a part of everybody in turn; a right limb wears the left one's.
            var clothes = People("clothes");
            var sent = new HashSet<string>();
            foreach (var seg in Segment.All)
                foreach (var v in clothes)
                {
                    if (seg.painted < 0 || !sent.Add(seg.TileKey(v, low))) continue;
                    if (!wanted()) return;
                    Send(seg, v);
                }
            sent.Clear();
            foreach (var v in People("looks"))
                foreach (var seg in Segment.All)
                {
                    if (!sent.Add(seg.Key(v, low) + seg.TileKey(v, low))) continue;
                    if (!wanted()) return;
                    Send(seg, v);
                }
            if (wanted()) give("null", new byte[0]);
        }
    }
}
