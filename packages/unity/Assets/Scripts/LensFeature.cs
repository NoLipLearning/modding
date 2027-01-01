using UnityEngine;
using UnityEngine.Experimental.Rendering;
using UnityEngine.Rendering;
using UnityEngine.Rendering.RenderGraphModule;
using UnityEngine.Rendering.Universal;

namespace PaidLeave
{
    /// The bodycam as the browser's renderer.ts runs it: people kept below white, a blurred copy of the picture for the
    /// glow, a sensor that opens slowly and closes fast, and then the lens itself (Lens.shader).
    public sealed class LensFeature : ScriptableRendererFeature
    {
        public Material lens;
        /// Another call: the sensor starts over.
        public static bool Fresh = true;
        Glass glass;

        public override void Create() => glass = new Glass { renderPassEvent = RenderPassEvent.AfterRenderingTransparents };
        public override void AddRenderPasses(ScriptableRenderer renderer, ref RenderingData data)
        {
            if (!lens || data.cameraData.cameraType != CameraType.Game) return;
            glass.lens = lens;
            glass.requiresIntermediateTexture = true;
            glass.ConfigureInput(ScriptableRenderPassInput.Depth);
            renderer.EnqueuePass(glass);
        }
        protected override void Dispose(bool all) => glass?.Drop();

        sealed class Glass : ScriptableRenderPass
        {
            public Material lens;
            RTHandle was, now;
            float last;
            static readonly int Was = Shader.PropertyToID("_PdWas"), Step = Shader.PropertyToID("_PdStep"), Big = Shader.PropertyToID("_PdBig");

            sealed class Data { public TextureHandle from, seen, to, depth; public RTHandle was, now; public Material lens; public Vector4 step; public float big; }

            public void Drop() { was?.Release(); now?.Release(); (was, now) = (null, null); }

            public override void RecordRenderGraph(RenderGraph graph, ContextContainer frame)
            {
                var r = frame.Get<UniversalResourceData>();
                if (r.isActiveTargetBackBuffer) return;
                if (was == null)
                {
                    was = RTHandles.Alloc(1, 1, GraphicsFormat.R32_SFloat, name: "Sensor was");
                    now = RTHandles.Alloc(1, 1, GraphicsFormat.R32_SFloat, name: "Sensor now");
                    Fresh = true;
                }
                (was, now) = (now, was);
                var d = graph.GetTextureDesc(r.activeColorTexture);
                (d.msaaSamples, d.bindTextureMS, d.clearBuffer, d.depthBufferBits) = (MSAASamples.None, false, false, 0);
                d.name = "Lens picture";
                // The 3D may be drawn smaller than the window (ScreenUnity.SetQuality). The lens makes it whole again, so the words in it stay sharp.
                var (wide, high, whole) = (d.width, d.height, frame.Get<UniversalCameraData>());
                (d.width, d.height) = (whole.camera.pixelWidth, whole.camera.pixelHeight);
                var to = graph.CreateTexture(d);
                (d.width, d.height) = (wide, high);
                (d.name, d.useMipMap, d.autoGenerateMips, d.filterMode) = ("Seen", true, false, FilterMode.Trilinear);
                var seen = graph.CreateTexture(d);
                using var b = graph.AddUnsafePass<Data>("Bodycam", out var data);
                (data.from, data.seen, data.to, data.depth) = (r.activeColorTexture, seen, to, r.cameraDepthTexture);
                (data.was, data.now, data.lens) = (was, now, lens);
                data.step = new(Fresh ? 0 : Mathf.Clamp(Time.time - last, 0, 5), Fresh ? 1 : 0, 0, 0);
                data.big = Mathf.Log(d.height / 720f, 2);
                (last, Fresh) = (Time.time, false);
                b.UseTexture(data.from);
                if (data.depth.IsValid()) b.UseTexture(data.depth);
                b.UseTexture(seen, AccessFlags.ReadWrite);
                b.UseTexture(to, AccessFlags.Write);
                b.AllowPassCulling(false);
                b.AllowGlobalStateModification(true);
                b.SetRenderFunc(static (Data x, UnsafeGraphContext c) =>
                {
                    var cmd = CommandBufferHelpers.GetNativeCommandBuffer(c.cmd);
                    cmd.SetGlobalVector(Step, x.step);
                    cmd.SetGlobalFloat(Big, x.big);
                    cmd.SetGlobalTexture(Was, x.was);
                    Blitter.BlitCameraTexture(cmd, x.from, x.seen, RenderBufferLoadAction.DontCare, RenderBufferStoreAction.Store, x.lens, 1);
                    cmd.GenerateMips(x.seen);
                    Blitter.BlitCameraTexture(cmd, x.seen, x.now, RenderBufferLoadAction.DontCare, RenderBufferStoreAction.Store, x.lens, 2);
                    cmd.SetGlobalTexture(Was, x.now);
                    Blitter.BlitCameraTexture(cmd, x.seen, x.to, RenderBufferLoadAction.DontCare, RenderBufferStoreAction.Store, x.lens, 0);
                    Eye.Look(cmd, x.to, x.seen, x.lens);
                });
                r.cameraColor = to;
            }
        }
    }
}
