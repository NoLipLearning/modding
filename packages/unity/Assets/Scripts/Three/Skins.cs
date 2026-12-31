using System;
using System.Collections.Generic;

namespace PaidLeave.Three
{
    public class Vector4
    {
        public double x, y, z, w;
        public Vector4(double x = 0, double y = 0, double z = 0, double w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
        public Vector4 Set(double x, double y, double z, double w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
        public Vector4 Copy(Vector4 v) => Set(v.x, v.y, v.z, v.w);
        public Vector4 Clone() => new Vector4(x, y, z, w);
    }

    public class Bone : Object3D { protected override Object3D Blank() => new Bone(); }

    /// The bones of a shape that bends with them, and how each stood when the shape was made.
    public sealed class Skeleton
    {
        public readonly List<Bone> bones;
        public readonly List<Matrix4> boneInverses = new List<Matrix4>();
        public Skeleton(List<Bone> bones, List<Matrix4> inverses = null)
        {
            this.bones = bones;
            if (inverses != null) boneInverses.AddRange(inverses);
            else CalculateInverses();
        }
        public void CalculateInverses() { boneInverses.Clear(); foreach (var b in bones) boneInverses.Add(b.matrixWorld.Clone().Invert()); }
    }

    /// Which bones pull at a corner is in the lists `skinIndex` and `skinWeight` of its shape (four to a corner).
    public class SkinnedMesh : Mesh
    {
        public Skeleton skeleton;
        public readonly Matrix4 bindMatrix = new Matrix4(), bindMatrixInverse = new Matrix4();
        public SkinnedMesh(BufferGeometry g = null, Material m = null) : base(g, m) { }
        public void Bind(Skeleton s, Matrix4 bind = null)
        {
            skeleton = s;
            if (bind == null)
            {
                UpdateMatrixWorld(true);
                skeleton.CalculateInverses();
                bind = matrixWorld;
            }
            bindMatrix.Copy(bind);
            bindMatrixInverse.Copy(bind).Invert();
        }
        /// `DetachedBindMode`: the bones alone say where it is, and the turn back stays as it was when it was bound (legs).
        public bool detached;
        /// As three.js has it: "attached", the turn back follows the mesh. Whoever draws it asks for this first.
        public Matrix4 Unbind() => bindMatrixInverse.Copy(detached ? bindMatrix : matrixWorld).Invert();
    }

    /// The paint of a person: what the browser's people ask of their shaders beyond the usual, as plain numbers. Missing means it isn't used.
    /// The lists of the shape that go with it keep the browser's names: `pdEdge`, `pdCloth4`, `pdPaint`, `pdMask`, `rest`, `glow`.
    public class PersonPaint : MeshToonMaterial
    {
        /// `uBendA`, `uBendB`, `uBendC`, `uToHead`, `uFromHead`: the face pulls the head, and what is on it, out of shape.
        public sealed class Bend
        {
            public readonly Vector4 a = new Vector4(0, 0, 0, 0), b = new Vector4(0, 0, 0, 0), c = new Vector4(0, 0, 0, 0);
            public Matrix4 toHead = new Matrix4(), fromHead = new Matrix4();
        }
        /// `kind` 1: `uHoles`, `uHoleN`, `uHoleSize`; 2: `holes` (all of them count).
        public sealed class Holes { public int kind = 1, count; public readonly Vector3 size = new Vector3(); public Vector4[] at = new Vector4[0]; }
        /// Blood soaking into cloth (1: `pdCount`, `pdDown`, `pdWidth`, `pdCenters`, `pdSize`), or small holes drawn on (2: `dotN`, `dotDown`, `dotScale`, `dotAt`, `dotAge`).
        public sealed class Marks { public int kind = 1, count; public readonly Vector3 down = new Vector3(), scale = new Vector3(); public double width; public Vector4[] at = new Vector4[0]; public double[] more = new double[0]; }
        /// Shared by everything on one head.
        public Bend bend;
        public Holes holes;
        public Marks marks;
        /// `uPaint`: the picture of the clothes.
        public Texture cloth;
        /// `eyeMotion`.
        public Vector2 eyes;
        /// The shape has edges, cloth or a mask of a person's own (`person` in bridge/stage.ts).
        public bool person;
        /// Cloth that hangs free of the body (`uKind` of sculpt/fabric.ts): how much cotton, twill, wool and shine there is in its weave.
        public Vector4 weave;
        /// It is lit a little from the front like all people (`uBodyLight`).
        public bool body;
        /// How strong that light is now, for everybody.
        public static double BodyLight;
    }
}
