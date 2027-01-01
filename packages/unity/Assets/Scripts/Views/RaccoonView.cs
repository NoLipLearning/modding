using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using PaidLeave.Animals;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    using FrameCritters = PaidLeave.Sim.FrameCritters;
    using Look = PaidLeave.Animals.Look;
    using Pack = PaidLeave.Animals.RaccoonPack;
    using Rows = PaidLeave.Animals.Flock;
    using SimEvent = PaidLeave.Sim.SimEvent;

    /// The raccoons in the call. `RaccoonPack` works out what each one does; this grows their skins and shows them.
    public sealed class RaccoonView : IDisposable
    {
        /// Where one of them is drawn (x, y, z, which way it faces), and what it is doing.
        public sealed class Seen
        {
            public readonly double[] at = new double[4];
            public Act move;
            internal int pass;
        }

        const int Room = Pack.Room, Kinds = 3, Tiers = 3;
        /// The size of the smallest facet, close by to far off.
        static readonly double[] FINE = { 1.3, 2, 3.2 };
        /// Young, chubby, plain.
        static readonly Look[] LOOKS =
        {
            new Look { head = 1.16, belly = 0.95, leg = 0.95, snout = 0.85, ear = 1.1, eye = 1.38, along = 0.8 },
            new Look { head = 1.04, belly = 1.2, leg = 0.9, snout = 0.95, ear = 0.95, eye = 1.25, along = 0.92 },
            new Look { head = 0.95, belly = 0.98, leg = 1.15, snout = 1.15, ear = 1, eye = 1.15, along = 1 },
        };
        const int FUR = 0x8d8478, BACK = 0x5d554d, PALE = 0xe9e2d2, RED = 0x9c0f12;
        /// Dots across the table: three a bone, one for its mood, then its wounds.
        const int Wide = Rows.Row / 4;

        /// Where the camera is, in the world: set it before `Apply`.
        public readonly Vector3 Eye = new Vector3(0, -99, 0);

        readonly AnimalGround ground;
        readonly Pack pack;
        readonly PaidLeave.Three.Flock[][] meshes = new PaidLeave.Three.Flock[Kinds][];
        readonly float[][] tables = new float[Kinds][];
        readonly Material[] mats = new Material[Kinds];
        readonly InstancedMesh meat;
        readonly Material meatMat;
        readonly Dictionary<int, Seen> seen = new Dictionary<int, Seen>();
        readonly List<int> gone = new List<int>();
        readonly double[] o = new double[74000];
        double[] d = new double[256];
        /// The finer skins still being grown: build, tier, skin.
        readonly List<(int kind, int tier, Task<RaccoonShape> skin)> growing = new List<(int, int, Task<RaccoonShape>)>();
        int pass;
        bool falling, clean;

        /// `ground`: the floor, walls and cars they feel (null: hills only). `later`: grow the finer skins on the side, as a browser does.
        public RaccoonView(Object3D scene, AnimalGround ground = null, bool later = true)
        {
            this.ground = ground ?? new AnimalGround();
            var flocks = new Rows[Kinds];
            for (var k = 0; k < Kinds; k++)
            {
                var j = new Joints(LOOKS[k]);
                var grown = new RaccoonShape[Tiers];
                // The eyes move to where the last skin grown has them.
                if (later) grown[0] = grown[1] = grown[2] = new RaccoonShape(j, FINE[2]);
                else for (var t = 0; t < Tiers; t++) grown[t] = new RaccoonShape(j, FINE[t]);
                flocks[k] = FlockOf(j, grown[Tiers - 1]);
                tables[k] = new float[Wide * Room * 4];
                var mat = mats[k] = new MeshToonMaterial { color = new Color(1, 1, 1), gradientMap = Style.ToonGradient() };
                meshes[k] = new PaidLeave.Three.Flock[Tiers];
                var first = Shape(grown[2]);
                for (var t = 0; t < Tiers; t++)
                {
                    var g = later ? Wearing(new BufferGeometry(), first) : t == 2 ? first : Shape(grown[t]);
                    var mesh = new PaidLeave.Three.Flock(g, mat)
                    {
                        rows = new float[Room], wide = Wide, high = Room, table = tables[k], name = "raccoons",
                        frustumCulled = false, castShadow = true, receiveShadow = true,
                    };
                    var at = j.at;
                    mesh.coat["_FurHeadC"] = new[] { j.skull.x, j.skull.y, j.skull.z };
                    mesh.coat["_FurHeadK"] = new[] { LOOKS[k].head, 0.0142 * LOOKS[k].head * LOOKS[k].eye, 0, 0 };
                    mesh.coat["_FurEyeL"] = new[] { at[Joints.Eye].x, at[Joints.Eye].y, at[Joints.Eye].z };
                    mesh.coat["_FurEyeR"] = new[] { at[Joints.Eye + 1].x, at[Joints.Eye + 1].y, at[Joints.Eye + 1].z };
                    mesh.coat["_FurSock"] = new[] { 0.07 };
                    mesh.coat["_FurBodyY"] = new[] { at[Joints.Spine].y - 0.025 };
                    mesh.coat["_FurTail0"] = new[] { at[Joints.Tail].z };
                    scene.Add(mesh);
                    meshes[k][t] = mesh;
                }
            }
            if (later)
                foreach (var tier in new[] { 1, 0 })
                    for (var k = 0; k < Kinds; k++)
                    {
                        var (look, fine) = (LOOKS[k], FINE[tier]);
                        growing.Add((k, tier, Task.Run(() => new RaccoonShape(new Joints(look), fine))));
                    }
            pack = new Pack(this.ground.ground, flocks);
            meatMat = Style.ToonUnique(new ToonOpts { vertexColors = true, raw = true });
            meat = new InstancedMesh(MeatGeo(), meatMat, Room * Kinds) { count = 0, frustumCulled = false, receiveShadow = true };
            scene.Add(meat);
        }

        static Rows FlockOf(Joints j, RaccoonShape coarse)
        {
            var n = coarse.kind.Count;
            var skin = new V3[n];
            int[] main = new int[n], kind = new int[n];
            for (var i = 0; i < n; i++)
            {
                skin[i] = new V3(coarse.place[i * 3], coarse.place[i * 3 + 1], coarse.place[i * 3 + 2]);
                kind[i] = (int)Math.Round(coarse.kind[i]);
                // The joint that moves a corner most comes first.
                main[i] = coarse.bone[i * 4];
            }
            return new Rows(j, skin, main, kind);
        }

        static BufferGeometry Shape(RaccoonShape s)
        {
            var bone = new float[s.bone.Count];
            for (var i = 0; i < bone.Length; i++) bone[i] = s.bone[i];
            var g = new BufferGeometry();
            g.SetAttribute("position", new BufferAttribute(s.place.ToArray(), 3));
            g.SetAttribute("normal", new BufferAttribute(s.way.ToArray(), 3));
            g.SetAttribute("bone", new BufferAttribute(bone, 4));
            g.SetAttribute("boneW", new BufferAttribute(s.weight.ToArray(), 4));
            g.SetAttribute("kind", new BufferAttribute(s.kind.ToArray(), 1));
            g.index = new PaidLeave.Three.Index(s.tri.ToArray());
            return g;
        }

        /// Puts a skin on a shape that is already in the scene.
        static BufferGeometry Wearing(BufferGeometry g, BufferGeometry skin)
        {
            g.index = skin.index;
            foreach (var k in Lists) g.SetAttribute(k, skin.GetAttribute(k));
            return g;
        }
        static readonly string[] Lists = { "position", "normal", "bone", "boneW", "kind" };

        void Wear()
        {
            for (var i = 0; i < growing.Count; i++)
            {
                var (kind, tier, skin) = growing[i];
                if (!skin.IsCompleted) continue;
                growing.RemoveAt(i--);
                if (skin.IsFaulted) continue;
                Wearing(meshes[kind][tier].geometry, Shape(skin.Result));
            }
        }

        /// One of them was hit: it falls from there, and there is a hole where the round went in.
        public void Hit(SimEvent e)
        {
            if (e.type != "critterHit") return;
            clean = false;
            pack.Hit(Convert.ToInt32(e.n), AnimalGround.HurtOf(e), e.size ?? 0);
        }

        /// Where one of them is drawn and what it is doing, or null.
        public Seen Where(int id) => seen.TryGetValue(id, out var s) ? s : null;

        /// `on`: where one hanging on to officer `oi` sits (`there` false: nowhere).
        public void Apply(FrameCritters c, double t, Func<int, Pack.Perch> on = null)
        {
            if (growing.Count > 0) Wear();
            if (c == null && clean) return;
            clean = c == null;
            var falls = falling;
            for (var i = 0; i < 4; i++) pack.perches[i] = default;
            var n = c == null ? 0 : (c.up.Count + c.dead.Count);
            if (d.Length < n) d = new double[n * 2];
            var at = 0;
            if (c != null)
            {
                Take(c.up, on, ref at, ref falls);
                Take(c.dead, on, ref at, ref falls);
            }
            ground.Send(falls);
            pack.Apply(t, new V3(Eye.x, Eye.y, Eye.z), c != null, d, 0, at, o);
            Show();
        }

        void Take(List<double> list, Func<int, Pack.Perch> on, ref int at, ref bool falls)
        {
            const int Cling = 10, Dead = 7, Down = 9;
            for (var k = 0; k + Pack.Stride <= list.Count; k += Pack.Stride)
            {
                for (var q = 0; q < Pack.Stride; q++) d[at++] = list[k + q];
                var pose = list[k + 5];
                if (pose == Dead || pose == Down) falls = true;
                var oi = (int)pose - Cling;
                if (oi < 0 || oi > 3 || pack.perches[oi].there) continue;
                if (on != null) pack.perches[oi] = on(oi);
            }
        }

        void Show()
        {
            pass++;
            var count = (int)o[0];
            var bits = (int)o[1];
            falling = o[2] > 0;
            var row = Pack.Head + count * Pack.Each;
            var fresh = 0;
            foreach (var tiers in meshes)
                foreach (var m in tiers) m.count = 0;
            for (var k = Pack.Head; k < Pack.Head + count * Pack.Each; k += Pack.Each)
            {
                int id = (int)o[k], kind = (int)o[k + 1], mine = (int)o[k + 2], tier = (int)o[k + 3];
                var mesh = meshes[kind][tier];
                mesh.rows[mesh.count++] = mine;
                if (o[k + 4] == 1)
                {
                    var table = tables[kind];
                    var from = mine * Rows.Row;
                    for (var q = 0; q < Rows.Row; q++) table[from + q] = (float)o[row + q];
                    row += Rows.Row;
                    fresh |= 1 << kind;
                }
                if (!seen.TryGetValue(id, out var s)) seen[id] = s = new Seen { move = Act.Sniff };
                s.pass = pass;
                for (var q = 0; q < 4; q++) s.at[q] = o[k + 5 + q];
                s.move = (Act)(int)o[k + 9];
            }
            gone.Clear();
            foreach (var p in seen)
                if (p.Value.pass != pass) gone.Add(p.Key);
            foreach (var id in gone) seen.Remove(id);
            for (var kind = 0; kind < Kinds; kind++)
                foreach (var m in meshes[kind])
                {
                    m.visible = m.count > 0;
                    if ((fresh & 1 << kind) != 0) m.version++;
                }
            var to = meat.instanceMatrix.array;
            for (var q = 0; q < bits * 16; q++) to[q] = (float)o[row + q];
            meat.count = bits;
            meat.visible = bits > 0;
            meat.instanceMatrix.needsUpdate = true;
        }

        /// One piece of a heap: moved, turned, stretched and painted corner by corner (`top`: another colour for what faces up).
        static BufferGeometry Piece(BufferGeometry geo, int hex, Vector3 at, Vector3 scale = null, Euler rot = null, int? top = null)
        {
            var g = geo.index != null ? geo.ToNonIndexed() : geo;
            g.ApplyMatrix4(new Matrix4().Compose(at, new Quaternion().SetFromEuler(rot ?? new Euler()), scale ?? new Vector3(1, 1, 1)));
            g.DeleteAttribute("uv");
            var n = g.GetAttribute("normal");
            var paint = new float[n.count * 3];
            var side = new Color((double)hex);
            var up = new Color((double)(top ?? hex));
            for (var i = 0; i < n.count; i++) (n.GetY(i) > 0.45 ? up : side).ToArray(paint, i * 3);
            g.SetAttribute("color", new BufferAttribute(paint, 3));
            return g;
        }

        /// What a shotgun leaves.
        static BufferGeometry MeatGeo()
        {
            var all = new List<BufferGeometry>
            {
                Piece(new DodecahedronGeometry(0.12), RED, new Vector3(0, 0.05, -0.06), new Vector3(1.2, 0.5, 1.4)),
                Piece(new DodecahedronGeometry(0.07), 0xc22a26, new Vector3(0.09, 0.05, 0.08), new Vector3(1, 0.7, 1.2)),
                Piece(new DodecahedronGeometry(0.06), 0x6e0a0d, new Vector3(-0.1, 0.04, 0.05)),
            };
            for (var i = -1; i <= 1; i++)
            {
                var rot = new Euler();
                rot.x = 0.5;
                rot.z = i * 0.5;
                all.Add(Piece(new CylinderGeometry(0.008, 0.008, 0.13, 5), PALE, new Vector3(i * 0.045, 0.1, -0.05), null, rot));
            }
            all.Add(Piece(new SphereGeometry(1, 9, 6), FUR, new Vector3(0, 0.05, -0.17), new Vector3(0.12, 0.06, 0.1), null, BACK));
            return BufferGeometry.Merge(all);
        }

        public void Dispose()
        {
            foreach (var tiers in meshes)
                foreach (var m in tiers)
                {
                    m.RemoveFromParent();
                    m.geometry.Dispose();
                }
            foreach (var m in mats) m.Dispose();
            meat.RemoveFromParent();
            meat.geometry.Dispose();
            meatMat.Dispose();
            seen.Clear();
        }
    }
}
