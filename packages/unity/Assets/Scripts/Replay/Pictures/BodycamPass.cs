using System;

namespace PaidLeave.Replay
{
    /// What the bodycam's lens is told for one picture (`PostParams` in render/bodycamPass.ts).
    public sealed class PostParams
    {
        public double damage, angVel, rollShutter;
        /// 0-1: comfort setting scaling the lens warp.
        public double fx = 1;
        public double flash;
        public bool recon;
        public double fade;
        /// How hard the powder is working: 0 not at all, about 0.7 through the call, over 1 as it lands.
        public double trip;
        /// 0-1: how wet the lens is, hosed by the fire department.
        public double wet;
        /// Something all over the glass (`LensMuck` in sim/src/muck.ts); null when it is clean.
        public Muck muck;
        /// The smoke lying about, and the camera looking into it (`SmokeLook` in render/smokeEye.ts); null when there is none.
        public Smoke smoke;
        /// Blood on the lens, four numbers a drop (`LensDrops.data`); null when there is none.
        public float[] drops;

        /// `what`: dye or sugar. `k`: 1 all over to 0 gone.
        public sealed class Muck { public string what; public double k; }
        public sealed class Smoke
        {
            /// Four numbers each. Every fire's smoke: x, z, how far it reaches, how thick it is. Water through it: x, y, z, how wide.
            public double[][] banks, from, to;
            /// Where the camera is (column after column), and how wide it sees (tangents of half its angles).
            public double[] eye, lens;
        }
    }

    /// The numbers of the shader, by their names there.
    public sealed class LensNumbers
    {
        public double[] uTexel = new double[2], uRes = new double[2], uSmokeLens = new double[2];
        public double uNear = 0.03, uFar = 400, uOutline = 1;
        public double[] uOutlineCol = new double[3];
        public double uTime, uExposure = 1.6, uDistort = BodycamPass.LensK, uBlock, uRoll, uDamage, uGrain = 0.09, uFlash, uRecon, uFade;
        public double uBloom = 1, uBloomCut, uMip, uSat = 0.86, uTrip, uWet, uSmoke;
        public double[] uSmokeCol = { 1, 1, 1 }, uMuck = { 0, 0, 0, 1 };
        public double uDust;
        public double[] uSmokeEye = { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 };
        public double[][] uCutFrom = Fours(BodycamPass.MaxCuts), uCutTo = Fours(BodycamPass.MaxCuts), uSmokeBanks = Fours(4), uDrops = Fours(BodycamPass.LensDrops, -1);
        static double[][] Fours(int n, double w = 1)
        {
            var all = new double[n][];
            for (var i = 0; i < n; i++) all[i] = new[] { 0, 0, 0, w };
            return all;
        }
    }

    /// How light the picture is: 16 by 9 dots of it, four bytes each, from the bottom left. The browser reads them back from the graphics card.
    public interface ILightMeter
    {
        /// Can it be asked for without waiting? Then `ReadAsync`, else `Read`.
        bool IsAsync { get; }
        /// Draws the picture small.
        void Draw();
        void Read(byte[] into);
        /// `done` is called later, on the same thread: true when `into` is filled, false when it went wrong.
        void ReadAsync(byte[] into, Action<bool> done);
    }

    /// The chest-camera look, its numbers over time (render/bodycamPass.ts): fisheye, laggy exposure, compression smear, grain.
    /// The shader itself is Shaders/Lens.shader.
    public sealed class BodycamPass
    {
        /// How strongly the chest camera's lens bends the picture (the video overlay bends its marks the same).
        public const double LensK = 0.34;
        /// render/waterCuts.ts: three men at a hose, three lengths of water each and the splash. render/lensDrops.ts: drops on the glass.
        public const int MaxCuts = 12, LensDrops = 6;
        /// render/style.ts
        const int OutlineHex = 0x141a2e;

        public readonly LensNumbers uniforms = new LensNumbers();
        readonly double h;
        readonly Func<double> now;
        readonly Func<string> renderTime;

        /// `now`: `performance.now()`, in thousandths of a second. `renderTime`: day, dusk or night, or null for the level's own look.
        public BodycamPass(double w, double h, Func<double> now, Func<string> renderTime)
        {
            (this.h, this.now, this.renderTime) = (h, now, renderTime);
            uniforms.uTexel = new[] { 1 / w, 1 / h };
            uniforms.uRes = new[] { w, h };
            for (var i = 0; i < 3; i++) uniforms.uOutlineCol[i] = ToScreenAndBack((OutlineHex >> (16 - 8 * i) & 255) / 255.0);
        }
        /// three.js keeps a colour as light and gives it back for the screen, with its own rounded constants.
        static double ToScreenAndBack(double c)
        {
            var light = c < 0.04045 ? c * 0.0773993808 : Math.Pow(c * 0.9478672986 + 0.0521327014, 2.4);
            return light < 0.0031308 ? light * 12.92 : 1.055 * Math.Pow(light, 0.41666) - 0.055;
        }

        static double[] MuckCol(string what) => what == "dye" ? new[] { 0.87, 0.07, 0.47 } : new[] { 0.96, 0.95, 0.92 };

        public void SetUniforms(PostParams p, double exposure, bool bloom)
        {
            var u = uniforms;
            u.uTime = now() / 1000;
            u.uExposure = exposure;
            u.uDamage = p.damage;
            u.uBlock = p.recon ? 0 : Math.Min(0.55, Math.Max(0, p.angVel * 0.05 - 0.18));
            u.uRoll = p.recon ? 0 : p.rollShutter;
            u.uFlash = p.flash;
            u.uRecon = p.recon ? 1 : 0;
            u.uDistort = p.recon ? 0 : LensK * p.fx;
            // The grade is tuned for night; by day the sensor is less noisy and only real highlights bloom.
            var time = renderTime();
            bool day = time == "day", dusk = time == "dusk";
            var pale = day ? 1 : dusk ? 0.72 : 0.44;
            u.uSmokeCol = new[] { 0.71 * pale, 0.72 * pale, 0.73 * pale };
            u.uGrain = p.recon || day ? 0.03 : dusk ? 0.045 : 0.055;
            u.uBloomCut = day ? 0.45 : dusk ? 0.15 : 0;
            // Colour: a cheap sensor washes out in the dark and holds its colour in sunlight.
            u.uSat = day ? 0.97 : dusk ? 0.92 : 0.86;
            u.uFade = p.fade;
            // The comfort setting calms the swimming, but the colours never go quite back.
            u.uTrip = p.recon ? 0 : p.trip * (0.35 + 0.65 * p.fx);
            u.uWet = p.recon ? 0 : p.wet;
            var muck = p.recon ? null : p.muck;
            if (muck != null)
            {
                var c = MuckCol(muck.what);
                u.uMuck = new[] { c[0], c[1], c[2], muck.k };
            }
            else u.uMuck[3] = 0;
            u.uDust = muck?.what == "sugar" ? 1 : 0;
            u.uSmoke = p.smoke != null ? 1 : 0;
            if (p.smoke != null)
            {
                u.uSmokeLens = p.smoke.lens;
                u.uSmokeEye = p.smoke.eye;
                u.uSmokeBanks = p.smoke.banks;
                u.uCutFrom = p.smoke.from;
                u.uCutTo = p.smoke.to;
            }
            u.uBloom = bloom ? 1 : 0;
            for (var i = 0; i < LensDrops; i++)
                for (var k = 0; k < 4; k++) u.uDrops[i][k] = p.drops != null ? p.drops[i * 4 + k] : k == 3 ? -1 : 0;
        }

        /// The camera's near and far, and how large the 3D picture is drawn.
        public void SetDepth(double near, double far, double width, double height)
        {
            uniforms.uNear = near;
            uniforms.uFar = far;
            uniforms.uTexel = new[] { 1 / width, 1 / height };
            uniforms.uMip = Math.Log(height / h, 2);
        }

        // ---- The sensor ----

        readonly byte[] lumBuf = new byte[16 * 9 * 4];
        int frame, generation;
        bool pending;
        double? latestTarget;

        /// The exposure a picture with this light asks for, its middle counting most.
        static double TargetFromPixels(byte[] buf)
        {
            double sum = 0, wsum = 0;
            for (var y = 0; y < 9; y++)
                for (var x = 0; x < 16; x++)
                {
                    var v = buf[(y * 16 + x) * 4] / 255.0;
                    var l = v * v * 8;
                    var wt = 1.6 - Num.Hypot((x - 7.5) / 8, (y - 4) / 4.5);
                    sum += Math.Log(l + 0.002) * wt;
                    wsum += wt;
                }
            return Math.Min(4, Math.Max(0.35, 0.11 / Math.Exp(sum / wsum)));
        }

        /// Drops any measurement that is under way or kept (new scene).
        public void ResetExposure()
        {
            generation++;
            latestTarget = null;
        }

        /// Samples how light the scene is and moves the exposure the way a cheap sensor does: fast down, slow up.
        public double MeasureExposure(ILightMeter meter, double exposure, double dt)
        {
            var step = frame++ % 4 == 0;
            var asyncRead = meter.IsAsync;
            // Without that the wait cannot be helped, so sample far less often.
            var sample = asyncRead ? step : frame % 16 == 1;
            if (sample && !pending)
            {
                meter.Draw();
                if (asyncRead)
                {
                    pending = true;
                    var gen = generation;
                    meter.ReadAsync(lumBuf, ok =>
                    {
                        if (ok && gen == generation) latestTarget = TargetFromPixels(lumBuf);
                        pending = false;
                    });
                }
                else
                {
                    meter.Read(lumBuf);
                    latestTarget = TargetFromPixels(lumBuf);
                }
            }
            if (!step || latestTarget == null) return exposure;
            var rate = latestTarget < exposure ? 2.8 : 0.75;
            return exposure + (latestTarget.Value - exposure) * (1 - Math.Exp(-rate * dt * 4));
        }
    }
}
