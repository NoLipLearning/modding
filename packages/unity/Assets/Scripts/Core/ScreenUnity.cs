using PaidLeave.Replay;
using PaidLeave.Front;
using PaidLeave.Town;
using UnityEngine;
using UnityEngine.Rendering.Universal;

namespace PaidLeave.Core
{
    /// The C# scene on the screen, through the bodycam's glass: `GameRenderer` of render/renderer.ts, for the live game and the incident video
    /// both. Nothing makes one yet; whoever starts the game without the script engine gives it a `Stage` that has none either.
    public sealed class ScreenUnity : IVideoScreen, IPlayRenderer
    {
        readonly Stage stage;
        readonly Camera eye;
        /// LensFeature.cs measures the light itself, so what this one says of the exposure goes nowhere.
        readonly BodycamPass pass;
        double now;
        bool warm, bloom = true;

        /// Filming: wait for every painted picture, so that no still shows one half done.
        public bool Filming { get; set; }
        /// The game goes on, but nothing is painted (`blind`).
        public bool Blind;

        public ScreenUnity(Stage stage, Camera eye)
        {
            (this.stage, this.eye) = (stage, eye);
            pass = new BodycamPass(1280, 720, () => now * 1000, TimeOfDay.RenderTime);
        }

        /// Another call: the sensor starts over (`resetExposure`).
        public void ResetExposure() => LensFeature.Fresh = true;

        /// The graphics setting. How finely the picture is drawn and how large a shadow's picture is stay as Unity has them, as in today's Unity game.
        public void SetQuality(QualityPreset preset)
        {
            bloom = preset.Bloom;
            eye.GetUniversalAdditionalCameraData().renderShadows = preset.Shadows;
        }

        /// A face to make unreadable in this picture (`OverlayState.face`), or null: nobody's. After `Render`, which begins with nobody's.
        public void Blur(OverlayState.FaceSquares face) => stage.Face(face?.x ?? 0, face?.y ?? 0, face?.w ?? 0, face?.h ?? 0, face?.square ?? 1);

        /// Unity builds shaders one way only, all that are loaded, so once is enough. What a shadow needs is among them.
        public void Compile(Three.Scene scene, Three.PerspectiveCamera camera)
        {
            if (warm) return;
            warm = true;
            Shader.WarmupAllShaders();
        }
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
            stage.Show(scene, camera, now, eye, Filming);
            pass.SetUniforms(post, 1, bloom);
            BodycamPassUnity.Send(pass.uniforms);
        }
    }
}
