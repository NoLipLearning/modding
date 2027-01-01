using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    using Filter = PaidLeave.Three.Filter;
    /// A shift modifier's night: colours and gains applied on top of a level's own (and the chunky
    /// style's) lighting. Same lights, different numbers, so no new shader programs.
    public sealed class NightLook
    {
        public double background;
        public double fog;
        /// 0-1: how far the fog colour moves toward `fog`.
        public double fogMix;
        public double fogGain;
        public double sky;
        public double skyMix;
        public double hemiGain;
        public double moon;
        public double moonGain;
        /// Falling rain streaks around the camera.
        public bool? rain;
    }

    /// What a toon paint can be told; whatever is left out stays as it is.
    public sealed class ToonOpts
    {
        public Texture map, emissiveMap;
        public Color color;
        public double? emissive;
        public double? emissiveIntensity;
        public bool? transparent;
        public double? opacity;
        public double? alphaTest;
        public Side? side;
        public Blending? blending;
        public bool? depthWrite;
        /// Painted over whatever is there, however near that is.
        public bool? overAll;
        public bool? vertexColors;
        public bool? polygonOffset;
        public double? polygonOffsetFactor;
        public double? polygonOffsetUnits;
        public string name;
        /// Skips the saturation boost (blood, glass, lights keep their exact colour).
        public bool? raw;
        /// Smooth normals instead of facets.
        public bool? smooth;
        /// Accepted and ignored so old standard-material parameter bags can be passed as they are.
        public double? roughness;
        public double? metalness;
        public double? envMapIntensity;
        public ToonOpts() { }
        public ToonOpts Copy() => (ToonOpts)MemberwiseClone();

        /// The same words for the same paint.
        internal string Key()
        {
            var b = new System.Text.StringBuilder();
            void Say(string k, object v) { if (v != null) b.Append('|').Append(k).Append(':').Append(v is double d ? Js.Str(d) : v.ToString()); }
            Say("map", map?.id); Say("emissiveMap", emissiveMap?.id); Say("color", color?.GetHex()); Say("emissive", emissive);
            Say("emissiveIntensity", emissiveIntensity); Say("transparent", transparent); Say("opacity", opacity); Say("alphaTest", alphaTest);
            Say("side", side); Say("blending", blending); Say("depthWrite", depthWrite); Say("overAll", overAll); Say("vertexColors", vertexColors);
            Say("polygonOffset", polygonOffset); Say("factor", polygonOffsetFactor); Say("units", polygonOffsetUnits); Say("name", name);
            Say("raw", raw); Say("smooth", smooth);
            return b.ToString();
        }
    }

    public static partial class Style
    {
        /// The game-wide "chunky faceted" look: toon-stepped lighting, flat-shaded facets, saturated colour
        /// and (in the post pass) thin navy depth-edge outlines. Everything that draws a surface goes through
        /// here so the world reads as one piece.
        /// Outline colour, also used by the post pass.
        public static readonly double OUTLINE_HEX = 0x141a2e;
        /// Global night-lighting multipliers (applied to every level's env so levels need no edits).
        public static readonly STYLELIGHT STYLE_LIGHT = new STYLELIGHT { hemiIntensity = 2.0, hemiSkyMix = 0.9, hemiSky = 0x8fa0e0, fogDensity = 0.62,
            // Levels were authored dark for the old look: surfaces are lifted a little, flattened noise a lot.
            albedoGain = 1.7, flatGain = 4.5, albedoCap = 0.6 };
        public static readonly Table<NightLook> NIGHT_LOOKS = new Table<NightLook> {
            // Heatwave: a brighter, hazy orange night.
            ["heat"] = new NightLook { background = 0x1c0d07, fog = 0x4a2410, fogMix = 0.8, fogGain = 0.8, sky = 0xffa869, skyMix = 0.72, hemiGain = 1.3, moon = 0xffbe85, moonGain = 2.2 },
            // Full Moon: a big silver moon, cold and bright.
            ["moon"] = new NightLook { background = 0x050a1a, fog = 0x16213d, fogMix = 0.6, fogGain = 0.85, sky = 0xb4c6ff, skyMix = 0.6, hemiGain = 1.2, moon = 0xe3ecff, moonGain = 3.1 },
            // Rain Night: a low, wet, blue-grey night with thick haze and no moon to speak of.
            ["rain"] = new NightLook { background = 0x0a0f16, fog = 0x2a3644, fogMix = 0.85, fogGain = 1.45, sky = 0x7d8ea6, skyMix = 0.55, hemiGain = 0.95,
                moon = 0x9fb0c8, moonGain = 0.9, rain = true } };
        /// The night a set of shift modifiers asks for: heatwave, then rain, then a full moon.
        public static NightLook LookFor(List<string> mods) => mods?.Has("heatwave") == true ? NIGHT_LOOKS["heat"] : mods?.Has("rain") == true ? NIGHT_LOOKS["rain"] : mods?.Has("fullMoon") == true ? NIGHT_LOOKS["moon"] : null;
        internal static DataTexture Steps(List<double> values)
        {
            var data = new byte[values.Count * 4];
            values.ForEach((v, i) => data.Set(new List<double> { v, v, v, 255 }, i * 4));
            var t = new DataTexture(data, values.Count, 1);
            t.minFilter = t.magFilter = Filter.Nearest;
            t.generateMipmaps = false;
            t.needsUpdate = true;
            return t;
        }
        internal static DataTexture gradient = null;
        /// The shared 3-step toon ramp.
        public static DataTexture ToonGradient()
        {
            return (gradient ??= Steps(new List<double> { 22, 140, 210 }));
        }
        /// three's toon material reads `flatShading` in its program but does not declare it in its types.
        public static void SetFlat(Material m, bool flat)
        {
            m.flatShading = flat;
        }
        /// Saturates a colour the way the style wants (shared by materials, vertex palettes and lights).
        public static Color Saturate(Color c)
        {
            // Greys stay grey (a hue of zero would turn them red).
            var hsl = c.GetHSL();
            if (hsl.s < 0.06)
                return c.OffsetHSL(0, 0, 0.02);
            return c.OffsetHSL(0, 0.22, 0.02);
        }
        /// Keeps surfaces off pure white so a flashlight or the lifted ambient cannot clip them.
        public static Color CapAlbedo(Color c)
        {
            double m = Js.Max(c.r, c.g, c.b);
            if (m > STYLE_LIGHT.albedoCap)
                c.MultiplyScalar(STYLE_LIGHT.albedoCap / m);
            return c;
        }
        /// Builds a fresh (unshared) toon material. Noise textures tagged `userData.flat` are replaced by their
        /// mean colour; labelled textures (plates, signs, screens) are kept as they are.
        public static MeshToonMaterial ToonUnique(ToonOpts opts)
        {
            var raw = opts.raw;
            var map = opts.map;
            var c = new Color(opts.color ?? 0xffffff);
            if (raw != true)
                CapAlbedo(Saturate(c).MultiplyScalar(STYLE_LIGHT.albedoGain));
            var mean = map?.flatMean;
            if (mean != null)
            {
                CapAlbedo(c.Multiply(new Color().SetRGB(mean[0], mean[1], mean[2], false)).MultiplyScalar(STYLE_LIGHT.flatGain / STYLE_LIGHT.albedoGain));
                map = null;
            }
            var m = new MeshToonMaterial { color = c, map = map, emissiveMap = opts.emissiveMap, gradientMap = ToonGradient(), emissiveIntensity = opts.emissiveIntensity ?? 1,
                transparent = opts.transparent == true, opacity = opts.opacity ?? 1, alphaTest = opts.alphaTest ?? 0, side = opts.side ?? Side.Front,
                blending = opts.blending ?? Blending.Normal, depthWrite = opts.depthWrite ?? true, overAll = opts.overAll == true, vertexColors = opts.vertexColors == true,
                polygonOffset = opts.polygonOffset == true, polygonOffsetFactor = opts.polygonOffsetFactor ?? 0, polygonOffsetUnits = opts.polygonOffsetUnits ?? 0,
                name = opts.name ?? "" };
            if (opts.emissive != null)
                m.emissive.SetHex(opts.emissive.Value);
            SetFlat(m, opts.smooth != true);
            return m;
        }
        internal static readonly JsMap<string, MeshToonMaterial> cache = new JsMap<string, MeshToonMaterial>();
        /// A shared toon material: identical parameters give back the same instance. Do not mutate it.
        public static MeshToonMaterial Toon(double hex, ToonOpts opts = null)
        {
            opts ??= new ToonOpts();
            var key = Js.Str(hex) + opts.Key();
            var m = cache.Get(key);
            if (m == null)
            {
                m = ToonUnique(Js.With(opts.Copy(), it => { it.color = hex; }));
                cache.Set(key, m);
            }
            return m;
        }
        internal static readonly Beside<Material, Material> converted = new Beside<Material, Material>();
        /// Swaps every standard material under `root` (a loaded model) for its toon equivalent, in place.
        public static void ToonifyTree(Object3D root)
        {
            root.Traverse(o =>
                {
                    var m = o as Mesh;
                    if (!(m is Mesh))
                        return;
                    Material Swap(Material src)
                    {
                        var s = src as MeshStandardMaterial;
                        if (!(s is MeshStandardMaterial))
                            return src;
                        var t = converted.Get(src);
                        if (t == null)
                        {
                            t = ToonUnique(new ToonOpts { color = s.color, map = s.map, emissive = s.emissive.GetHex(), emissiveIntensity = s.emissiveIntensity,
                                emissiveMap = s.emissiveMap, transparent = s.transparent, opacity = s.opacity, alphaTest = s.alphaTest, side = s.side });
                            t.name = s.name;
                            converted.Set(src, t);
                        }
                        return t;
                    }
                    m.Repaint(Swap);
            });
        }
    }

    public sealed class STYLELIGHT
    {
        public double hemiIntensity;
        public double hemiSkyMix;
        public double hemiSky;
        public double fogDensity;
        /// Levels were authored dark for the old look: surfaces are lifted a little, flattened noise a lot.
        public double albedoGain;
        public double flatGain;
        public double albedoCap;
    }

    public sealed class StyleThing
    {
        public double? emissive;
        public double? emissiveIntensity;
        public bool? transparent;
        public double? opacity;
        public Side? side;
        public bool? depthWrite;
    }

    public sealed class StyleThing2
    {
        public string uuid;
    }

}
