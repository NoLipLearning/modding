using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Items
{
    /// The paint and the marks of what people wear (bodyLight.ts, `hanging` in sculpt/fabric.ts, `asCloth` in clothHoles.ts).
    public static class Cloths
    {
        /// The same paint, lit a little from the bodycam like the people themselves.
        public static PersonPaint BodyLit(MeshToonMaterial m)
        {
            var own = new PersonPaint
            {
                name = m.name, color = m.color.Clone(), emissive = m.emissive.Clone(), map = m.map, emissiveMap = m.emissiveMap, gradientMap = m.gradientMap,
                emissiveIntensity = m.emissiveIntensity, opacity = m.opacity, alphaTest = m.alphaTest, side = m.side, blending = m.blending,
                transparent = m.transparent, vertexColors = m.vertexColors, flatShading = m.flatShading, depthWrite = m.depthWrite, depthTest = m.depthTest,
                fog = m.fog, toneMapped = m.toneMapped, polygonOffset = m.polygonOffset, polygonOffsetFactor = m.polygonOffsetFactor,
                polygonOffsetUnits = m.polygonOffsetUnits, self = m.self, body = true,
            };
            foreach (var (k, v) in m.userData) own.userData[k] = v;
            own.weave = (m as PersonPaint)?.weave;
            return own;
        }
        /// The same for a paint the town may share: a copy for people only.
        public static PersonPaint OwnLit(MeshToonMaterial m) => BodyLit(m);

        /// Loose cloth has a weave of its own, by its place on the thing: "wool", "cotton" or "twill" (`uKind` of the browser's paint, `Weave`).
        public static PersonPaint Hanging(PersonPaint m, string kind)
        {
            m.userData["weave"] = kind;
            m.weave = kind switch { "cotton" => new Vector4(1, 0, 0, 0), "twill" => new Vector4(0.5, 0.45, 0, 0), "wool" => new Vector4(0, 0, 1, 0), _ => null };
            return m;
        }
        public static string WeaveOf(Material m) => m.userData.TryGetValue("weave", out var k) ? (string)k : null;

        /// A worn thing that a round goes through and leaves a hole in. `trims` (hems sewn on it) get the same holes as the cloth.
        public static void AsCloth(Object3D m, List<Mesh> trims = null)
        {
            m.userData["cloth"] = true;
            if (trims == null) return;
            m.userData["trims"] = trims;
            foreach (var t in trims) t.userData["cloth"] = t.userData["trim"] = true;
        }
        public static bool IsCloth(Object3D m) => m.userData.ContainsKey("cloth");
    }
}
