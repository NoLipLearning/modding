using System;
using System.Collections.Generic;
using System.Text;
using Newtonsoft.Json.Linq;
using PaidLeave.Animals;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    using Bone = PaidLeave.Three.Bone;
    using Side = PaidLeave.Three.Side;
    using SimEvent = PaidLeave.Sim.SimEvent;
    using Skeleton = PaidLeave.Three.Skeleton;

    /// Sergeant Biscuit, the K9: one smooth skin in the game's flat colours on a skeleton. `DogBody` works out his body; this shows it.
    public sealed class DogView : IDisposable
    {
        /// Where the rules have him.
        public struct At { public double x, z, yaw, up; }

        sealed class Model
        {
            public double size;
            /// His joints by name, in the file's order.
            public readonly List<string> names = new List<string>();
            public readonly List<V3> rest = new List<V3>();
            public readonly List<BufferGeometry> geos = new List<BufferGeometry>();
        }

        /// A little bigger than the sculpt, to sit right next to the game's people.
        const double Size = 1.3;
        /// From the head joint to his teeth.
        static readonly Vector3 MOUTH = new Vector3(0, -0.05, 0.235);
        /// The K9's joints in the order of the class `Dog`.
        static readonly string[] Joints =
        {
            "pelvis", "spine", "chest", "neck", "head", "ear", "t0", "t1", "t2", "t3", "eyeL", "eyeR",
            "faL", "fbL", "fcL", "faR", "fbR", "fcR", "haL", "hbL", "hcL", "hdL", "haR", "hbR", "hcR", "hdR",
        };
        static readonly string[] Padded = { "fcL", "fcR", "hdL", "hdR" };

        public readonly Group root = new Group();
        /// He is lying where he was knocked down.
        public bool Lying { get; private set; }

        readonly AnimalGround ground;
        readonly DogBody dog;
        readonly DogDrool drool = new DogDrool();
        readonly PersonPaint coat;
        readonly Material patch, pad;
        readonly Texture patchTex;
        readonly BufferGeometry padGeo;
        readonly Skeleton skeleton;
        readonly Dictionary<string, Bone> byName = new Dictionary<string, Bone>();
        /// The bones in the order of `Dog`; empty without a model.
        readonly Bone[] bones;
        readonly double[] o = new double[DogBody.Out];
        bool clean = true;

        /// `ground`: the floor, walls and cars he feels (null: hills only). `file`: reads `k9.bin` (null: the models folder).
        public DogView(Object3D scene = null, AnimalGround ground = null, Func<string, byte[]> file = null)
        {
            this.ground = ground ?? new AnimalGround();
            dog = new DogBody(this.ground.ground);
            root.name = "k9";
            // Turned first, then tipped with the hill: `rotation.y` stays the way he faces.
            root.rotation.order = "YXZ";
            scene?.Add(root);
            // The flashlight blows out pale coats, so the whole dog is dimmed in the game.
            var toon = Style.ToonUnique(new ToonOpts { color = new Color(0.42, 0.42, 0.42), raw = true, smooth = true, vertexColors = true });
            coat = PaidLeave.Items.Cloths.BodyLit(toon);
            coat.body = false;
            coat.side = Side.Double;
            coat.holes = new PersonPaint.Holes { kind = 2, count = DogFall.Holes, at = new Vector4[DogFall.Holes] };
            for (var i = 0; i < DogFall.Holes; i++) coat.holes.at[i] = new Vector4(0, 0, 0, 0);
            patchTex = K9Patch();
            patch = new MeshLambertMaterial { map = patchTex };
            // Dark pads close the soles of his paws, for when he is on his back.
            padGeo = new SphereGeometry(1, 12, 8).Scale(0.033, 0.011, 0.043);
            pad = Style.ToonUnique(new ToonOpts { color = new Color(0x15100e), smooth = true });

            var m = Load(file ?? StreetModels.file);
            bones = new Bone[0];
            if (m == null) return;
            var size = m.size * Size;
            var all = new Group();
            var body = new Group();
            all.Add(body);
            body.scale.SetScalar(size);
            var list = new List<Bone>();
            var inverses = new List<Matrix4>();
            for (var i = 0; i < m.names.Count; i++)
            {
                var b = new Bone { name = m.names[i] };
                body.Add(b);
                list.Add(b);
                var r = m.rest[i];
                inverses.Add(new Matrix4().MakeTranslation(-r.x, -r.y, -r.z));
                byName[m.names[i]] = b;
            }
            skeleton = new Skeleton(list, inverses);
            for (var i = 0; i < m.geos.Count; i++)
            {
                var mesh = new SkinnedMesh(m.geos[i], i > 0 ? patch : coat) { castShadow = i == 0, frustumCulled = false };
                body.Add(mesh);
                mesh.Bind(skeleton, new Matrix4());
            }
            dog.Wear(ShapeOf(m, size));
            bones = new Bone[Joints.Length];
            for (var i = 0; i < Joints.Length; i++) bones[i] = byName[Joints[i]];
            foreach (var n in Padded)
            {
                var sole = new Mesh(padGeo, pad);
                sole.position.Set(0, n[0] == 'f' ? -0.026 : -0.03, 0.022);
                byName[n].Add(sole);
            }
            byName["head"].Add(drool.root);
            root.Add(all);
        }

        static DogShape ShapeOf(Model m, double size)
        {
            var rest = new V3[Joints.Length];
            for (var i = 0; i < Joints.Length; i++) rest[i] = m.rest[m.names.IndexOf(Joints[i])];
            var index = new int[m.names.Count];
            for (var i = 0; i < index.Length; i++) index[i] = Array.IndexOf(Joints, m.names[i]);
            var g = m.geos[0];
            BufferAttribute pos = g.GetAttribute("position"), si = g.GetAttribute("skinIndex"), sw = g.GetAttribute("skinWeight");
            var skin = new V3[pos.count];
            var bone = new int[pos.count * 4];
            var weight = new double[pos.count * 4];
            for (var i = 0; i < pos.count; i++) skin[i] = new V3(pos.GetX(i), pos.GetY(i), pos.GetZ(i));
            for (var i = 0; i < bone.Length; i++)
            {
                var j = (int)si.array[i];
                bone[i] = j < index.Length ? index[j] : 0;
                // The bytes of the file again, over 255.
                weight[i] = Math.Round(sw.array[i] * 255.0) / 255.0;
            }
            return new DogShape(rest, size, skin, bone, weight);
        }

        static Model ready;
        /// Reads the model once.
        static Model Load(Func<string, byte[]> file)
        {
            if (ready != null) return ready;
            var buf = file("k9.bin");
            return buf == null ? null : (ready = Read(buf));
        }

        static Model Read(byte[] buf)
        {
            var n = (int)BitConverter.ToUInt32(buf, 0);
            var head = JObject.Parse(Encoding.UTF8.GetString(buf, 4, n));
            var m = new Model { size = (double)head["size"] };
            foreach (var j in (JObject)head["joints"])
            {
                m.names.Add(j.Key);
                m.rest.Add(new V3((double)j.Value[0], (double)j.Value[1], (double)j.Value[2]));
            }
            var at = 4 + n;
            var start = at;
            foreach (var part in (JArray)head["parts"])
            {
                int verts = (int)part["verts"], index = (int)part["index"];
                float[] pos = new float[verts * 3], uv = new float[verts * 2], nor = new float[verts * 3], col = new float[verts * 3], si = new float[verts * 4], sw = new float[verts * 4];
                for (var i = 0; i < pos.Length; i++, at += 2) pos[i] = (float)(BitConverter.ToInt16(buf, at) / 32767.0);
                for (var i = 0; i < uv.Length; i++, at += 2) uv[i] = (float)(BitConverter.ToInt16(buf, at) / 32767.0);
                var idx = new int[index];
                for (var i = 0; i < index; i++, at += 2) idx[i] = BitConverter.ToUInt16(buf, at);
                for (var i = 0; i < nor.Length; i++, at++) nor[i] = (float)((sbyte)buf[at] / 127.0);
                for (var i = 0; i < col.Length; i++, at++) col[i] = (float)Math.Pow(buf[at] / 255.0, 2);
                for (var i = 0; i < si.Length; i++, at++) si[i] = buf[at];
                for (var i = 0; i < sw.Length; i++, at++) sw[i] = (float)(buf[at] / 255.0);
                at = start + (at - start + 3) / 4 * 4;
                var g = new BufferGeometry();
                g.SetAttribute("position", new BufferAttribute(pos, 3));
                g.SetAttribute("normal", new BufferAttribute(nor, 3));
                g.SetAttribute("color", new BufferAttribute(col, 3));
                g.SetAttribute("uv", new BufferAttribute(uv, 2));
                g.SetAttribute("skinIndex", new BufferAttribute(si, 4));
                g.SetAttribute("skinWeight", new BufferAttribute(sw, 4));
                g.index = new PaidLeave.Three.Index(idx);
                m.geos.Add(g);
            }
            return m;
        }

        /// Puts him where the rules have him at time `t`, doing `mode`; `eyes` is who he looks at when he can.
        public void Update(double t, DogBody.Mode mode, At? at = null, (double x, double z)? eyes = null)
        {
            clean = false;
            var a = at ?? new At { x = root.position.x, z = root.position.z, yaw = root.rotation.y };
            ground.Send(Lying || mode == DogBody.Mode.Down || mode == DogBody.Mode.Dead);
            var e = eyes ?? default;
            dog.Update(t, mode, a.x, a.z, a.yaw, a.up, eyes != null, e.x, e.z, o);
            root.position.Set(o[0], o[1], o[2]);
            root.quaternion.Set(o[3], o[4], o[5], o[6]);
            if (bones.Length == 0) return;
            var was = Lying;
            Lying = o[7] == 1;
            var i = 9;
            foreach (var s in coat.holes.at)
            {
                s.x = o[i]; s.y = o[i + 1]; s.z = o[i + 2]; s.w = o[i + 3];
                i += 4;
            }
            drool.Put(o, i);
            i += 8;
            for (var n = 0; n < bones.Length; n++)
            {
                var b = bones[n];
                if (Lying)
                {
                    b.matrix.FromArray(o, i + bones.Length * 7 + n * 16);
                    b.matrixAutoUpdate = false;
                    b.matrixWorldNeedsUpdate = true;
                    continue;
                }
                if (was) b.matrixAutoUpdate = true;
                var p = i + n * 7;
                b.position.Set(o[p], o[p + 1], o[p + 2]);
                b.quaternion.Set(o[p + 3], o[p + 4], o[p + 5], o[p + 6]);
                if (n == 10 || n == 11) b.scale.y = o[8];
            }
        }

        /// Something hit him.
        public void Hit(SimEvent e)
        {
            clean = false;
            root.UpdateWorldMatrix(true, false);
            dog.Hit(AnimalGround.HurtOf(e), M4.From(root.matrixWorld.elements, 0));
        }

        /// He is gone, and so is whatever happened to him.
        public void Clear()
        {
            if (clean) return;
            clean = true;
            Lying = false;
            foreach (var b in bones) b.matrixAutoUpdate = true;
            dog.Clear();
        }

        /// The spot between his ears, in the world: where a hand that pets him goes.
        public Vector3 Crown(Vector3 @out)
        {
            if (!byName.TryGetValue("head", out var head) || !byName.TryGetValue("ear", out var ear) || !root.visible || Lying) return null;
            root.UpdateWorldMatrix(true, true);
            head.WorldToLocal(ear.GetWorldPosition(@out));
            @out.x = 0;
            return head.LocalToWorld(@out);
        }

        /// Where his teeth are, in the world.
        public Vector3 Mouth(Vector3 @out)
        {
            if (!byName.TryGetValue("head", out var head)) return null;
            root.UpdateWorldMatrix(true, true);
            return head.LocalToWorld(@out.Copy(MOUTH));
        }

        public void Dispose()
        {
            root.RemoveFromParent();
            coat.Dispose();
            patch.Dispose();
            pad.Dispose();
            padGeo.Dispose();
            patchTex.Dispose();
            drool.Dispose();
        }

        /// The vest patch: white "K9" on navy, drawn once.
        public static Texture K9Patch()
        {
            var c = new Page();
            c.width = 128;
            c.height = 64;
            var g = c.GetContext();
            g.fillStyle = "#16223f";
            g.FillRect(0, 0, 128, 64);
            g.strokeStyle = "#d8c060";
            g.lineWidth = 4;
            g.StrokeRect(4, 4, 120, 56);
            g.fillStyle = "#ffffff";
            g.font = "bold 42px sans-serif";
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.FillText("K9", 64, 34);
            return new CanvasTexture(c) { srgb = true };
        }
    }
}
