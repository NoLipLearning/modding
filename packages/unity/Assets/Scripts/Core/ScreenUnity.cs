using PaidLeave.Replay;
using PaidLeave.Front;
using PaidLeave.Town;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace PaidLeave.Core
{
    /// The C# scene on the screen, through the bodycam's glass: `GameRenderer` of render/renderer.ts, for the live game and the incident video
    /// both. Nothing makes one yet; whoever starts the game without the script engine gives it a `Stage` that has none either.
    public sealed class ScreenUnity : IAppScreen
    {
        readonly Stage stage;
        readonly Camera eye;
        /// LensFeature.cs measures the light itself, so what this one says of the exposure goes nowhere.
        readonly BodycamPass pass;
        double now;
        bool bloom = true;

        /// Filming: wait for every painted picture, so that no still shows one half done.
        public bool Filming { get; set; }
        /// The setting counts in a film too, to see what it looks like (`--quality`).
        public bool AsSet;
        /// The game goes on, but nothing is painted (`blind`).
        public bool Blind;

        public ScreenUnity(Stage stage, Camera eye)
        {
            (this.stage, this.eye) = (stage, eye);
            pass = new BodycamPass(1280, 720, () => now * 1000, TimeOfDay.RenderTime);
        }

        public double Share { set => stage.Share = value; }
        public bool Settled => Blind || stage.Settled;
        public (double shapes, double pictures, double paints) Kept => stage.Kept;

        /// Another call: the sensor starts over (`resetExposure`).
        public void ResetExposure() => LensFeature.Fresh = true;

        /// The graphics setting. Only the 3D is drawn smaller: the lens, the words and the menus keep the window's own size (LensFeature.cs).
        public void SetQuality(QualityPreset preset)
        {
            bloom = preset.Bloom;
            shadows = preset.Shadows;
            quality = preset.Copy();
            Fit();
        }
        bool shadows = true, covered;
        int sees;
        /// The camera stays, because the page is laid over its picture, but it sees nothing and its picture is small. Until Jan 2 it drew the whole
        /// street behind the title screen's film, at the full size of the window, and on Eric's Mac the cursor dragged.
        public bool Covered
        {
            set
            {
                if (value == covered) return;
                covered = value;
                if (covered) (sees, eye.cullingMask) = (eye.cullingMask, 0);
                else eye.cullingMask = sees;
                Fit();
            }
        }
        /// Null on a screen that was never given a setting (PhotoUnity.cs): it draws with the game's.
        QualityPreset quality;

        /// A film is made at full size whatever the setting is.
        void Fit()
        {
            var full = Filming && !AsSet;
            eye.GetUniversalAdditionalCameraData().renderShadows = shadows && !covered;
            if (quality == null || !(GraphicsSettings.currentRenderPipeline is UniversalRenderPipelineAsset pipe)) return;
#if UNITY_EDITOR
            Keep(pipe);
#endif
            var scale = covered ? 0.25f : full ? 1 : (float)quality.Part;
            if (!Mathf.Approximately(pipe.renderScale, scale)) pipe.renderScale = scale;
            var shadow = (int)(full ? System.Math.Max(2048, quality.ShadowMap) : quality.ShadowMap);
            // The sun's sheet holds a near and a far picture, each half as wide as the sheet.
            if (pipe.mainLightShadowmapResolution != shadow * 2) pipe.mainLightShadowmapResolution = shadow * 2;
            // The lamps stay at least as fine as High: at 1024 there were soft stripes on the ceiling inside a car.
            var lamps = System.Math.Max(2048, shadow);
            if (pipe.additionalLightsShadowmapResolution != lamps) pipe.additionalLightsShadowmapResolution = lamps;
        }
#if UNITY_EDITOR
        static bool kept;
        /// In the editor the pipeline is the file itself, so it gets its own numbers back afterwards.
        static void Keep(UniversalRenderPipelineAsset pipe)
        {
            if (kept) return;
            kept = true;
            var (scale, sun, lamps) = (pipe.renderScale, pipe.mainLightShadowmapResolution, pipe.additionalLightsShadowmapResolution);
            Application.quitting += () => (pipe.renderScale, pipe.mainLightShadowmapResolution, pipe.additionalLightsShadowmapResolution, kept) = (scale, sun, lamps, false);
        }
#endif

        /// A face to make unreadable in this picture (`OverlayState.face`), or null: nobody's. After `Render`, which begins with nobody's.
        public void Blur(OverlayState.FaceSquares face) => stage.Face(face?.x ?? 0, face?.y ?? 0, face?.w ?? 0, face?.h ?? 0, face?.square ?? 1);

        /// Nothing to do ahead: `Shader.WarmupAllShaders` now and then crashes Unity itself with Direct3D 12 (one start in about eight on the PC).
        public void Compile(Three.Scene scene, Three.PerspectiveCamera camera) { }
        public void Prewarm(Three.Scene scene, Three.PerspectiveCamera camera) => Compile(scene, camera);
        public void WarmShadows() { }

        public void Draw(IViews views, PostParams post, double dt) => Render(views.scene, views.camera, post, dt);

        public void Render(Three.Scene scene, Three.PerspectiveCamera camera, PostParams post, double dt)
        {
            now += dt;
            Blur(null);
            if (Blind)
            {
                // What painting would have left behind for the next picture's hands and held things.
                PaidLeave.Views.Unseen.DrawnFrom(camera);
                scene.UpdateMatrixWorld();
                return;
            }
            Fit();
            stage.Show(scene, camera, now, eye, Filming);
            pass.SetUniforms(post, 1, bloom);
            BodycamPassUnity.Send(pass.uniforms);
        }
    }
}
