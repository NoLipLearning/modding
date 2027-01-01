using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    /// The sky (night, or a shift's day and dusk): a gradient from a deep blue overhead to a hazy horizon with a warm band of town
    /// glow, stars, the moon with its halo, and a far-off tree line with the odd building, water tower
    /// and lit window on it. All one shader on one inside-out sphere that sits on the far plane and
    /// moves with the camera, so the town never ends in a black void. The fog uses the horizon colour,
    /// so streets fade into the haze instead of into black.
    public sealed class SkyColors
    {
        public double zenith;
        public double horizon;
        /// The warm light-pollution band just above the horizon.
        public double glow;
        /// The distant tree line and skyline.
        public double ridge;
        public double moon;
        /// 0-1: how many stars show (rain hides them).
        public double stars;
        /// 0-2: moon disc and halo brightness.
        public double moonGain;
        /// The disc is the sun (bigger, with a wide glare) rather than the moon.
        public bool? sun;
        /// 0-1: chunky clouds drifting across the sky, and their colour.
        public double? clouds;
        public double? cloud;
        /// 0-1: how many windows on the far skyline are lit.
        public double? lit;
    }

    public static partial class Sky
    {
        /// The usual night.
        public static readonly SkyColors NIGHT_SKY = new SkyColors { zenith = 0x03050f, horizon = 0x131a33, glow = 0x46302f, ridge = 0x080b18, moon = 0xdfe6ff, stars = 1, moonGain = 1 };
        /// About 2 p.m.: a clear blue sky, white clouds, a pale haze at the horizon and the sun.
        public static readonly SkyColors DAY_SKY = new SkyColors { zenith = 0x2d72d2, horizon = 0xb4d6f0, glow = 0x000000, ridge = 0x5e7a72, moon = 0xfff6e0,
            stars = 0, moonGain = 1.3, sun = true, clouds = 0.85, cloud = 0xf4f6fa, lit = 0 };
        /// About 7 p.m.: orange at the horizon going purple overhead, the town a dark shape against it.
        public static readonly SkyColors DUSK_SKY = new SkyColors { zenith = 0x2c2a5e, horizon = 0xf0925a, glow = 0x7a2a20, ridge = 0x1c1626, moon = 0xffb070,
            stars = 0.15, moonGain = 1.5, sun = true, clouds = 0.6, cloud = 0xc47a86, lit = 0.6 };
        /// The sky for a shift modifier's night (heatwave, rain, full moon).
        public static SkyColors SkyFor(NightLook look)
        {
            if (look == null)
                return NIGHT_SKY;
            double Mix(double a, double b, double t) => new Color(a).Lerp(new Color(b), t).GetHex();
            var rain = look.rain == true;
            return new SkyColors { zenith = Mix(NIGHT_SKY.zenith, look.background, 0.7), horizon = Mix(NIGHT_SKY.horizon, look.fog, 0.75),
                glow = Mix(NIGHT_SKY.glow, look.sky, rain ? 0.2 : 0.45), ridge = Mix(NIGHT_SKY.ridge, look.background, 0.5), moon = look.moon,
                stars = rain ? 0 : look.moonGain > 2.5 ? 0.6 : 1, moonGain = rain ? 0.15 : Math.Min(2, look.moonGain / 1.6) };
        }
        static readonly System.Diagnostics.Stopwatch Flying = System.Diagnostics.Stopwatch.StartNew();
        /// The sky dome, and the colour the fog should use so the town fades into the horizon.
        public static SkyBuildSky BuildSky(SkyColors c, Vector3 moonPos)
        {
            Color Col(double hex) => new Color(hex);
            var moonDir = new Vector3(moonPos.x, Math.Max(moonPos.y, 8), moonPos.z).Normalize();
            // Keep the moon (or the sun) low enough to see from the street.
            moonDir.y = Math.Min(moonDir.y, c.sun == true ? 0.55 : 0.42);
            moonDir.Normalize();
            // Painted by the shader of the same name (Assets/Shaders); these are its numbers.
            var mat = new ShaderMaterial { name = "sky", side = Side.Back, depthWrite = false, fog = false };
            mat.uniforms["uZenith"] = Col(c.zenith);
            mat.uniforms["uHorizon"] = Col(c.horizon);
            mat.uniforms["uGlow"] = Col(c.glow);
            mat.uniforms["uRidge"] = Col(c.ridge);
            mat.uniforms["uMoon"] = Col(c.moon);
            mat.uniforms["uMoonDir"] = moonDir;
            mat.uniforms["uStars"] = c.stars;
            mat.uniforms["uMoonGain"] = c.moonGain;
            mat.uniforms["uSun"] = c.sun == true ? 1.0 : 0.0;
            mat.uniforms["uClouds"] = c.clouds ?? 0;
            mat.uniforms["uCloud"] = Col(c.cloud ?? 0xffffff);
            mat.uniforms["uLit"] = c.lit ?? 1;
            // Seconds, for the clouds.
            mat.uniforms["uTime"] = 0.0;
            var mesh = new Mesh(new SphereGeometry(1, 48, 24), mat);
            mesh.name = "sky";
            if (c.clouds > 0) mesh.onBeforeRender = () => mat.uniforms["uTime"] = Flying.Elapsed.TotalSeconds;
            mesh.frustumCulled = false;
            mesh.renderOrder = -1000;
            // The haze matches the sky just above the horizon (at night with a little of the town glow in it).
            Color fog = c.sun == true ? Col(c.horizon) : Col(c.horizon).Lerp(Col(c.glow), 0.18);
            return new SkyBuildSky { mesh = mesh, fog = fog };
        }
    }

    public sealed class SkyBuildSky
    {
        public Mesh mesh;
        public Color fog;
    }

}
