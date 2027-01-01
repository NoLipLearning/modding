using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using PaidLeave.Three;

namespace PaidLeave.Replay
{
    using Index = PaidLeave.Three.Index;
    using Object3D = PaidLeave.Three.Object3D;

    /// Something of the C# scene and everything under it, as the cutaway, the security cameras and the photo tools see it.
    /// Hiding is kept back until `Settle`, just before the picture: the cutaway hides the same walls and shows them again in every single
    /// picture, and each change would make Unity take the whole town anew (`Object3D.still`).
    public sealed class ThingThree : SceneThing
    {
        public readonly Object3D at;
        readonly ThingThree top;
        /// Only of the topmost: what is hidden in the scene now, and what is to be.
        readonly HashSet<ThingThree> hidden, wanted;
        bool held;

        public ThingThree(Object3D at) : this(at, null) { }
        ThingThree(Object3D at, ThingThree top)
        {
            this.at = at;
            this.top = top ?? this;
            if (top == null) (hidden, wanted) = (new HashSet<ThingThree>(), new HashSet<ThingThree>());
            name = at.name;
            world = at.matrixWorld.elements;
            type = at is SkinnedMesh ? "SkinnedMesh" : at is InstancedMesh ? "InstancedMesh" : at is LineSegments ? "LineSegments" : at is Line ? "Line"
                : at is Points ? "Points" : at is Sprite ? "Sprite" : at is Mesh ? "Mesh" : at is Group ? "Group" : "Object3D";
            if (at is Mesh && type.EndsWith("Mesh", StringComparison.Ordinal)) Look();
        }

        public override bool visible
        {
            get => !held && (at.visible || top.hidden.Contains(this));
            set
            {
                held = !value;
                if (value) top.wanted.Remove(this);
                else top.wanted.Add(this);
            }
        }
        readonly List<ThingThree> asked = new List<ThingThree>();
        /// Call before the cutaway puts everything back: what is hidden at that moment is what the picture goes without.
        public void Settle()
        {
            asked.Clear();
            foreach (var o in hidden) if (!wanted.Contains(o)) asked.Add(o);
            foreach (var o in asked) { hidden.Remove(o); o.Put(true); }
            foreach (var o in wanted) if (hidden.Add(o)) o.Put(false);
        }
        /// Everything as it was, when the video goes away.
        public void ShowAll()
        {
            foreach (var o in hidden) { o.held = false; o.Put(true); }
            hidden.Clear();
            wanted.Clear();
        }
        void Put(bool on)
        {
            at.visible = on;
            for (var a = at; a != null; a = a.parent) if (a.still) a.changed++;
        }

        public override void UpdateWorld()
        {
            at.UpdateWorldMatrix(true, false);
            at.UpdateMatrixWorld();
            Below();
        }
        void Below()
        {
            if (shape != null) Look();
            var all = at.children;
            for (var i = 0; i < all.Count; i++)
            {
                if (i < children.Count && ((ThingThree)children[i]).at == all[i]) { ((ThingThree)children[i]).Below(); continue; }
                var made = new ThingThree(all[i], top) { parent = this };
                made.Below();
                if (i < children.Count) children[i] = made;
                else children.Add(made);
            }
            if (children.Count > all.Count) children.RemoveRange(all.Count, children.Count - all.Count);
        }

        // ---- Its triangles ----

        BufferGeometry looked;
        void Look()
        {
            var mesh = (Mesh)at;
            if (mesh.geometry == null || mesh.geometry.attributes.position == null) { shape = null; return; }
            shape = ShapeOf(mesh.geometry);
            if (looked != mesh.geometry)
            {
                looked = mesh.geometry;
                several = mesh.materials != null;
                var paints = mesh.All();
                sides = paints.Select(m => m == null || m.side == PaidLeave.Three.Side.Front ? Side.Front : m.side == PaidLeave.Three.Side.Back ? Side.Back : Side.Both).ToArray();
                colour = paints.Count > 0 && paints[0]?.color is { } c ? c.GetHex().ToString("x6") : null;
            }
            if (mesh is InstancedMesh many)
            {
                var want = many.count * 16;
                var have = many.instanceMatrix.array;
                if (have.Length == want) copies = have;
                else if (copies == null || copies.Length != want || counted != many.instanceMatrix.version)
                {
                    copies = new float[want];
                    Array.Copy(have, copies, Math.Min(want, have.Length));
                }
                counted = many.instanceMatrix.version;
            }
            if (mesh is SkinnedMesh skin && skin.skeleton != null) Pose(skin);
        }
        int counted = -1;

        sealed class Seen { public SceneShape shape; public float[] at; public int version; public Index index; public int groups; }
        static readonly ConditionalWeakTable<BufferGeometry, Seen> shapes = new ConditionalWeakTable<BufferGeometry, Seen>();
        static SceneShape ShapeOf(BufferGeometry g)
        {
            var s = shapes.GetValue(g, x => new Seen { shape = new SceneShape { kind = x.GetType().Name }, version = -1 });
            var p = g.attributes.position;
            if (s.at != p.array || s.version != p.version || s.index != g.index)
            {
                (s.at, s.version, s.index) = (p.array, p.version, g.index);
                (s.shape.positions, s.shape.index) = (p.array, g.index?.array);
                s.shape.version++;
            }
            s.shape.count = double.IsPositiveInfinity(g.drawCount) ? SceneShape.All : (int)g.drawCount;
            if (s.groups != g.groups.Count)
            {
                s.groups = g.groups.Count;
                s.shape.groups = g.groups.Select(x => new SceneShape.Group { start = x.start, count = x.count, material = x.materialIndex }).ToList();
            }
            return s.shape;
        }

        /// The corners where the bones have taken them, in the thing's own space.
        void Pose(SkinnedMesh m)
        {
            var g = m.geometry;
            var (from, bone, weight) = (g.attributes.position, g.attributes["skinIndex"], g.attributes["skinWeight"]);
            if (bone == null || weight == null) return;
            var home = m.Unbind();
            var bones = m.skeleton.bones;
            var moved = new Matrix4[bones.Count];
            for (var i = 0; i < moved.Length; i++) moved[i] = new Matrix4().MultiplyMatrices(bones[i].matrixWorld, m.skeleton.boneInverses[i]);
            if (posed == null || posed.Length != from.count * 3) posed = new double[from.count * 3];
            var (at, to, sum) = (new Vector3(), new Vector3(), new Vector3());
            for (var i = 0; i < from.count; i++)
            {
                at.Set(from.array[i * 3], from.array[i * 3 + 1], from.array[i * 3 + 2]).ApplyMatrix4(m.bindMatrix);
                sum.Set(0, 0, 0);
                for (var k = 0; k < bone.itemSize; k++)
                {
                    var w = weight.array[i * weight.itemSize + k];
                    if (w != 0) sum.AddScaledVector(to.Copy(at).ApplyMatrix4(moved[(int)bone.array[i * bone.itemSize + k]]), w);
                }
                sum.ApplyMatrix4(home);
                (posed[i * 3], posed[i * 3 + 1], posed[i * 3 + 2]) = (sum.x, sum.y, sum.z);
            }
        }
    }
}
