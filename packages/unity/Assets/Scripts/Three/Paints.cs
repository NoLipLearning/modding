using System;
using System.Collections.Generic;

namespace PaidLeave.Three
{
    public enum Side { Front = 0, Back = 1, Double = 2 }
    public enum Blending { None = 0, Normal = 1, Additive = 2, Subtractive = 3, Multiply = 4, Custom = 5 }
    public enum Wrap { Clamp, Repeat, Mirror }
    public enum Filter { Nearest, Linear, LinearMipmapLinear }

    /// What a picture is made from: drawing orders, or plain dots.
    public sealed class Source { public Page canvas; public byte[] data; public int width, height, version; internal object drawer; }

    public class Texture
    {
        static int made;
        public readonly int id = ++made;
        public Source source = new Source();
        public string name = "";
        public Wrap wrapS = Wrap.Clamp, wrapT = Wrap.Clamp;
        public Filter magFilter = Filter.Linear, minFilter = Filter.LinearMipmapLinear;
        public double anisotropy = 1, rotation;
        /// The picture holds screen colours, not light.
        public bool srgb, flipY = true, generateMipmaps = true, matrixAutoUpdate = true;
        public Vector2 offset = new Vector2(), repeat = new Vector2(1, 1), center = new Vector2();
        public readonly Matrix3 matrix = new Matrix3();
        /// The mean colour, in light, that stands in for a fine-grained picture (`style.ts`).
        public double[] flatMean;
        public bool needsUpdate { set { if (value) source.version++; } }
        public void UpdateMatrix() => matrix.SetUvTransform(offset.x, offset.y, repeat.x, repeat.y, rotation, center.x, center.y);
        public Texture Clone()
        {
            var t = new Texture { source = source, name = name, wrapS = wrapS, wrapT = wrapT, magFilter = magFilter, minFilter = minFilter, anisotropy = anisotropy, rotation = rotation, srgb = srgb, flipY = flipY, generateMipmaps = generateMipmaps, matrixAutoUpdate = matrixAutoUpdate, flatMean = flatMean };
            t.offset.Copy(offset); t.repeat.Copy(repeat); t.center.Copy(center);
            return t;
        }
        public void Dispose() { }
    }
    public class CanvasTexture : Texture
    {
        public CanvasTexture(Page canvas) { source = new Source { canvas = canvas, width = (int)canvas.width, height = (int)canvas.height, version = 1 }; }
    }
    public class DataTexture : Texture
    {
        public DataTexture(byte[] data, double width, double height)
        {
            source = new Source { data = data, width = (int)width, height = (int)height };
            (flipY, generateMipmaps, magFilter, minFilter) = (false, false, Filter.Nearest, Filter.Nearest);
        }
    }

    public class Material
    {
        static int made;
        public int id { get; private set; } = ++made;
        public string name = "";
        public Color color;
        public Texture map, emissiveMap, gradientMap, alphaMap;
        public Color emissive;
        public double emissiveIntensity = 1, opacity = 1, alphaTest, size, roughness = 1, metalness, envMapIntensity = 1, linewidth = 1;
        public Side side = Side.Front;
        public Blending blending = Blending.Normal;
        public bool transparent, vertexColors, flatShading, depthWrite = true, depthTest = true, colorWrite = true, fog = true, toneMapped = true, visible = true, wireframe, sizeAttenuation = true;
        public bool polygonOffset;
        /// Painted over whatever is there, however near that is.
        public bool overAll;
        public double polygonOffsetFactor, polygonOffsetUnits;
        /// Each dot of the screen is painted once, however many of these lie over each other.
        public bool stencilWrite;
        /// It only darkens what is behind it.
        public bool shade;
        /// The light it gives off by itself, as in `selfLight` (bridge/stage.ts): own glow times the corner's colour, times the
        /// corner's glow, plus so much of the corner's colour, of its plain colour, and of the corner's glow.
        public double[] self;
        public Dictionary<string, object> userData = new Dictionary<string, object>();
        internal object drawer;
        public bool needsUpdate { set { } }
        public void Dispose() { }
        public Material Clone()
        {
            var m = (Material)MemberwiseClone();
            m.id = ++made;
            m.drawer = null;
            m.userData = new Dictionary<string, object>(userData);
            m.color = color?.Clone();
            m.emissive = emissive?.Clone();
            return m;
        }
    }
    public class MeshToonMaterial : Material { public MeshToonMaterial() { color = new Color(); emissive = new Color(0, 0, 0); } }
    public class MeshLambertMaterial : Material { public MeshLambertMaterial() { color = new Color(); emissive = new Color(0, 0, 0); } }
    public class MeshStandardMaterial : Material { public MeshStandardMaterial() { color = new Color(); emissive = new Color(0, 0, 0); } }
    public class MeshBasicMaterial : Material { public MeshBasicMaterial() { color = new Color(); } }
    public class LineBasicMaterial : Material { public LineBasicMaterial() { color = new Color(); } }
    public class PointsMaterial : Material { public PointsMaterial() { color = new Color(); size = 1; } }
    /// The sky (`sky.ts`), dye smoke and the glow under a fire: their numbers and colours by name. No fog on these unless they ask for it.
    public class ShaderMaterial : Material { public readonly Dictionary<string, object> uniforms = new Dictionary<string, object>(); public ShaderMaterial() { fog = false; } }
}
