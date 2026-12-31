using System.Linq;
using UnityEngine;

namespace PaidLeave.Replay
{
    /// Hands the numbers of `BodycamPass` to Shaders/Lens.shader, by the names Stage.cs uses. LensFeature.cs keeps the exposure
    /// itself, on the graphics card, so `uExposure`, `uTexel` and `uMip` are not needed here.
    public static class BodycamPassUnity
    {
        static readonly int Muck = Shader.PropertyToID("_PdMuck"), Drops = Shader.PropertyToID("_PdDrops"), SmokeCol = Shader.PropertyToID("_PdSmokeCol"),
            SmokeLens = Shader.PropertyToID("_PdSmokeLens"), SmokeEye = Shader.PropertyToID("_PdSmokeEye"), SmokeBanks = Shader.PropertyToID("_PdSmokeBanks"),
            CutFrom = Shader.PropertyToID("_PdCutFrom"), CutTo = Shader.PropertyToID("_PdCutTo");

        static Vector4 Four(double[] v) => new Vector4((float)v[0], (float)v[1], (float)v[2], (float)v[3]);
        static Vector4[] Rows(double[][] v) => v.Select(Four).ToArray();

        /// Once a picture, before the camera draws.
        public static void Send(LensNumbers u)
        {
            void One(string name, double v) => Shader.SetGlobalFloat(name, (float)v);
            // Whole seconds taken off, or a float has no small steps left after an hour.
            One("_PdTime", u.uTime % 1000);
            One("_PdDamage", u.uDamage);
            One("_PdBlock", u.uBlock);
            One("_PdRoll", u.uRoll);
            One("_PdFlash", u.uFlash);
            One("_PdRecon", u.uRecon);
            One("_PdFade", u.uFade);
            One("_PdDistort", u.uDistort);
            One("_PdTrip", u.uTrip);
            One("_PdWetK", u.uWet);
            One("_PdGrainK", u.uGrain);
            One("_PdSat", u.uSat);
            One("_PdBloomCut", u.uBloomCut);
            One("_PdDust", u.uDust);
            Shader.SetGlobalVector(Muck, Four(u.uMuck));
            Shader.SetGlobalVectorArray(Drops, Rows(u.uDrops));
            Shader.SetGlobalVector(SmokeCol, u.uSmoke > 0 ? new Vector4((float)u.uSmokeCol[0], (float)u.uSmokeCol[1], (float)u.uSmokeCol[2], 1) : Vector4.zero);
            if (u.uSmoke == 0) return;
            Shader.SetGlobalVector(SmokeLens, new Vector4((float)u.uSmokeLens[0], (float)u.uSmokeLens[1], 0, 0));
            var e = u.uSmokeEye;
            Shader.SetGlobalMatrix(SmokeEye, new Matrix4x4(
                new Vector4((float)e[0], (float)e[1], (float)e[2], 0), new Vector4((float)e[4], (float)e[5], (float)e[6], 0),
                new Vector4((float)e[8], (float)e[9], (float)e[10], 0), new Vector4((float)e[12], (float)e[13], (float)e[14], 1)));
            Shader.SetGlobalVectorArray(SmokeBanks, Rows(u.uSmokeBanks));
            Shader.SetGlobalVectorArray(CutFrom, Rows(u.uCutFrom));
            Shader.SetGlobalVectorArray(CutTo, Rows(u.uCutTo));
        }
    }
}
