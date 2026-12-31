using System.Threading.Tasks;
using UnityEngine;

namespace PaidLeave.Replay
{
    /// The game's own picture, for the photo tools: whoever runs the bodycam's look and its brightness has this.
    public interface IGamePicture
    {
        /// Draws one picture with this camera, `dt` seconds after the last as far as the brightness goes.
        void Render(Camera eye, PhotoLook look, double dt);
        void ResetExposure();
        double Exposure { get; set; }
        bool Blind { set; }
    }

    /// Takes the pictures PhotoTools asks for, with a camera of its own next to the player's.
    public sealed class PhotoUnity : IPhotoHost
    {
        readonly Camera like, eye;
        readonly IGamePicture picture;
        RenderTexture view;
        Texture2D read;

        /// `like`: the player's camera, whose layers and background are used.
        public PhotoUnity(Camera like, IGamePicture picture)
        {
            (this.like, this.picture) = (like, picture);
            eye = new GameObject("Photo") { hideFlags = HideFlags.DontSave }.AddComponent<Camera>();
            eye.enabled = false;
        }

        void Place(Lens cam)
        {
            eye.CopyFrom(like);
            eye.enabled = false;
            eye.Put(cam);
            (eye.aspect, eye.nearClipPlane, eye.farClipPlane) = ((float)cam.aspect, (float)cam.near, (float)cam.far);
        }

        public void Render(Lens cam, PhotoLook look, double dt)
        {
            Place(cam);
            picture.Render(eye, look, dt);
        }
        public void ResetExposure() => picture.ResetExposure();
        public double Exposure { get => picture.Exposure; set => picture.Exposure = value; }
        public bool Blind { set => picture.Blind = value; }
        public Task Wait(int ms) => Task.Delay(ms);

        public float[] Take(Lens cam, int wide, int high)
        {
            if (!view)
            {
                view = new RenderTexture(wide, high, 24, RenderTextureFormat.ARGBHalf, RenderTextureReadWrite.Linear) { antiAliasing = 1 };
                read = new Texture2D(wide, high, TextureFormat.RGBAHalf, false, true);
            }
            Place(cam);
            // Not a game camera, so LensFeature leaves the picture as it is: no bodycam, no brightness, no glow.
            eye.cameraType = CameraType.Reflection;
            (eye.allowHDR, eye.allowMSAA, eye.targetTexture) = (true, false, view);
            eye.Render();
            var before = RenderTexture.active;
            RenderTexture.active = view;
            read.ReadPixels(new Rect(0, 0, wide, high), 0, 0, false);
            RenderTexture.active = before;
            eye.targetTexture = null;
            eye.cameraType = CameraType.Game;
            // Four halves a pixel, the bottom row first.
            var raw = read.GetRawTextureData<ushort>();
            var o = new float[wide * high * 3];
            for (var i = 0; i < wide * high; i++) for (var c = 0; c < 3; c++) o[i * 3 + c] = Mathf.HalfToFloat(raw[i * 4 + c]);
            return o;
        }

        public void TakeDone()
        {
            if (view) { view.Release(); Object.Destroy(view); }
            if (read) Object.Destroy(read);
            (view, read) = (null, null);
        }
    }
}
