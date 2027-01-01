using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// The paints of sculpted bodies (`bodyMaterial` and the others in body.ts, `sharpEdges` in edges.ts, `clothed` and `hanging` in fabric.ts).
    public static class BodyPaints
    {
        static Texture gradient;
        /// The shared 3-step toon ramp (`toonGradient` in style.ts).
        public static Texture Gradient
        {
            get
            {
                if (gradient != null) return gradient;
                var data = new byte[12];
                byte[] steps = { 22, 140, 210 };
                for (var i = 0; i < 3; i++) (data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]) = (steps[i], steps[i], steps[i], 255);
                return gradient = new DataTexture(data, 3, 1) { needsUpdate = true };
            }
        }

        static PersonPaint Plain() => BodyLight.Lit(new PersonPaint { vertexColors = true, gradientMap = Gradient });
        /// Draws the edges in `pdEdge` sharp. Parts without that list stay as they are.
        public static PersonPaint SharpEdges(PersonPaint p) { p.person = true; return p; }
        /// Puts the cloth on. `picture` is this person's own.
        public static PersonPaint Clothed(PersonPaint p, Texture picture)
        {
            p.person = true;
            p.cloth = picture;
            return p;
        }

        internal static PersonPaint Body(Texture picture) => SharpEdges(Clothed(Plain(), picture));
        static PersonPaint bare, head;
        /// Hands wear no cloth: one plain paint for everybody's.
        internal static PersonPaint Bare => bare ??= Plain();
        /// Heads: the same with a sharp hairline.
        internal static PersonPaint Head => head ??= SharpEdges(Plain());

        /// The weave on cloth that hangs free of the body: `wool`, `cotton` or `twill`. No paint has a place for it yet, so what the shader
        /// needs (`uKind`: cotton, denim, wool, shine) is in the material's `userData`.
        public static T Hanging<T>(T material, string kind) where T : Material
        {
            material.userData["uKind"] = kind switch
            {
                "wool" => new Vector4(0, 0, 1, 0),
                "cotton" => new Vector4(1, 0, 0, 0),
                "twill" => new Vector4(0.5, 0.45, 0, 0),
                _ => throw new KeyNotFoundException("no cloth " + kind),
            };
            return material;
        }

        /// Another material just like it that has room for what people need.
        public static PersonPaint Copy(Material m)
        {
            if (m is PersonPaint already) return (PersonPaint)already.Clone();
            return new PersonPaint
            {
                name = m.name, color = m.color?.Clone(), map = m.map, emissiveMap = m.emissiveMap, gradientMap = m.gradientMap, alphaMap = m.alphaMap,
                emissive = m.emissive?.Clone(), emissiveIntensity = m.emissiveIntensity, opacity = m.opacity, alphaTest = m.alphaTest, size = m.size,
                roughness = m.roughness, metalness = m.metalness, envMapIntensity = m.envMapIntensity, linewidth = m.linewidth, side = m.side, blending = m.blending,
                transparent = m.transparent, vertexColors = m.vertexColors, flatShading = m.flatShading, depthWrite = m.depthWrite, depthTest = m.depthTest,
                colorWrite = m.colorWrite, fog = m.fog, toneMapped = m.toneMapped, visible = m.visible, wireframe = m.wireframe, sizeAttenuation = m.sizeAttenuation,
                polygonOffset = m.polygonOffset, polygonOffsetFactor = m.polygonOffsetFactor, polygonOffsetUnits = m.polygonOffsetUnits,
                stencilWrite = m.stencilWrite, shade = m.shade, self = m.self, userData = new Dictionary<string, object>(m.userData),
            };
        }

        /// Bytes as the shaders get them. `part`: a whole byte counts as 1.
        internal static float[] Floats(byte[] from, bool part, float[] to = null)
        {
            if (to == null || to.Length != from.Length) to = new float[from.Length];
            if (part) for (var i = 0; i < to.Length; i++) to[i] = (float)(from[i] / 255.0);
            else for (var i = 0; i < to.Length; i++) to[i] = from[i];
            return to;
        }
        /// New numbers in a list of a shape; the list itself stays.
        internal static void Put(BufferGeometry g, string name, float[] numbers, int each)
        {
            var a = g.GetAttribute(name);
            if (a == null) { g.SetAttribute(name, new BufferAttribute(numbers, each)); return; }
            a.array = numbers;
            a.needsUpdate = true;
        }
    }

    /// A lower leg: a skinned mesh whose bones say themselves where they are, in the mesh's own space (`DetachedBindMode`), with a ball of its own round
    /// it. `detached` is what keeps `Unbind` from taking its place in the world off once more, which left everybody without shins.
    public sealed class LegMesh : SkinnedMesh
    {
        public Sphere boundingSphere;
        public LegMesh(BufferGeometry g, Material m) : base(g, m) { detached = true; }
        protected override Object3D Blank() => new LegMesh(geometry, material) { skeleton = skeleton, boundingSphere = boundingSphere };
    }
}
