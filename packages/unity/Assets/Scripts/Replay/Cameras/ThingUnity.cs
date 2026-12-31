using System.Collections.Generic;
using System.Linq;
using System.Runtime.CompilerServices;
using UnityEngine;

namespace PaidLeave.Replay
{
    /// An object of Unity's and everything under it, as the cutaway, the security cameras and the photo tools see it.
    /// The meshes must be readable (Read/Write on), or they are not in the way of anything.
    public sealed class ThingUnity : SceneThing
    {
        public readonly Transform at;
        readonly Renderer drawn;
        readonly SkinnedMeshRenderer bones;
        bool hidden;
        uint mask = 1;
        Mesh baked;

        public ThingUnity(Transform at)
        {
            this.at = at;
            name = at.name;
            bones = at.GetComponent<SkinnedMeshRenderer>();
            var mesh = bones ? bones.sharedMesh : at.TryGetComponent<MeshFilter>(out var f) ? f.sharedMesh : null;
            drawn = bones ? bones : at.GetComponent<MeshRenderer>();
            if (drawn && mesh && mesh.isReadable)
            {
                type = bones ? "SkinnedMesh" : "Mesh";
                shape = ShapeOf(mesh);
                var paints = drawn.sharedMaterials;
                several = mesh.subMeshCount > 1;
                sides = Enumerable.Range(0, Mathf.Max(1, mesh.subMeshCount)).Select(i => SideOf(paints.Length == 0 ? null : paints[Mathf.Min(i, paints.Length - 1)])).ToArray();
                if (!several && paints.Length > 0 && paints[0]) colour = ColourOf(paints[0]);
            }
            else if (at.childCount > 0) type = "Group";
            UpdateWorld();
        }

        /// Hidden here means not drawn, with everything under it. Colliders, lamps and scripts go on.
        public override bool visible
        {
            get => !hidden && at && at.gameObject.activeSelf && (!drawn || drawn.enabled);
            set { hidden = !value; Draw(); }
        }
        /// Only layer 0 is ever drawn.
        public override uint layers { get => mask; set { mask = value; if (drawn) drawn.forceRenderingOff = Off; } }
        bool Off
        {
            get
            {
                if ((mask & 1) == 0) return true;
                for (SceneThing a = this; a != null; a = a.parent) if (a is ThingUnity u && u.hidden) return true;
                return false;
            }
        }
        void Draw() { foreach (var o in Everything()) if (o is ThingUnity u && u.drawn) u.drawn.forceRenderingOff = u.Off; }

        /// Where everything is now, with what has come and gone since.
        public override void UpdateWorld()
        {
            var m = at.localToWorldMatrix;
            for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) world[c * 4 + r] = (r == 0) == (c == 0) ? m[r, c] : -(double)m[r, c];
            if (bones && shape != null)
            {
                if (!baked) baked = new Mesh { name = "as it stands" };
                bones.BakeMesh(baked, true);
                var v = baked.vertices;
                if (posed == null || posed.Length != v.Length * 3) posed = new double[v.Length * 3];
                for (var i = 0; i < v.Length; i++) (posed[i * 3], posed[i * 3 + 1], posed[i * 3 + 2]) = (-(double)v[i].x, v[i].y, v[i].z);
            }
            for (var i = 0; i < at.childCount; i++)
            {
                var t = at.GetChild(i);
                if (i < children.Count && children[i] is ThingUnity known && known.at == t) known.UpdateWorld();
                else
                {
                    var made = new ThingUnity(t) { parent = this };
                    if (i < children.Count) children[i] = made; else children.Add(made);
                }
            }
            if (children.Count > at.childCount) children.RemoveRange(at.childCount, children.Count - at.childCount);
        }

        static readonly ConditionalWeakTable<Mesh, SceneShape> shapes = new ConditionalWeakTable<Mesh, SceneShape>();
        static SceneShape ShapeOf(Mesh mesh) => shapes.GetValue(mesh, m =>
        {
            var v = m.vertices;
            var s = new SceneShape { positions = new float[v.Length * 3], kind = m.name };
            for (var i = 0; i < v.Length; i++) (s.positions[i * 3], s.positions[i * 3 + 1], s.positions[i * 3 + 2]) = (-v[i].x, v[i].y, v[i].z);
            var all = new List<int>();
            for (var p = 0; p < m.subMeshCount; p++)
            {
                if (m.GetTopology(p) != MeshTopology.Triangles) continue;
                var ix = m.GetIndices(p);
                s.groups.Add(new SceneShape.Group { start = all.Count, count = ix.Length, material = p });
                // x is the other way round, so the way round a triangle is too (Stage.cs turns it on the way in).
                for (var i = 0; i + 2 < ix.Length; i += 3) { all.Add(ix[i]); all.Add(ix[i + 2]); all.Add(ix[i + 1]); }
            }
            s.index = all.ToArray();
            return s;
        });

        static readonly int Cull = Shader.PropertyToID("_Cull");
        /// `_Cull`: 0 both sides show, 1 the back, 2 (and without the setting) the front.
        static Side SideOf(Material m)
        {
            var cull = m && m.HasProperty(Cull) ? (int)m.GetFloat(Cull) : 2;
            return cull == 0 ? Side.Both : cull == 1 ? Side.Back : Side.Front;
        }
        static string ColourOf(Material m)
        {
            foreach (var n in new[] { "_BaseColor", "_Color" }) if (m.HasProperty(n)) return ColorUtility.ToHtmlStringRGB(m.GetColor(n)).ToLowerInvariant();
            return null;
        }
    }
}
