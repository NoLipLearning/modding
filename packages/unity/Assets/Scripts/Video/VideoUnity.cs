using System.Collections.Generic;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using UnityEngine;

namespace PaidLeave
{
    /// Unity's side of replays and the incident video (bridge/video.ts). The people, the camera, the words and the sound
    /// come the way a call's do, so this only passes on the mouse, takes walls out of the way and blurs a face.
    /// Make one after `play.js` has been loaded. While `On`, call `Point` before `stage.draw` and `Show` right after it.
    public sealed class VideoUnity
    {
        static readonly int Face = Shader.PropertyToID("_HudFace"), Square = Shader.PropertyToID("_HudSquare");
        readonly ScriptObject video;
        readonly Transform street;
        readonly List<(Renderer what, Bounds box)> pieces = new();
        readonly List<Renderer> gone = new();
        double[] boxes = new double[96];

        /// `street`: everything that is Unity's own copy of the map.
        public VideoUnity(V8ScriptEngine js, Transform street) => (video, this.street) = ((ScriptObject)js.Global.GetProperty("video"), street);

        /// The video of the call that was just played, or of call `n` of the shift. False: there is none.
        public bool Watch(int n = 0) => (bool)video.InvokeMethod("watch", n);
        /// The best moments, one after the other.
        public bool Best() => (bool)video.InvokeMethod("best");
        public bool On => (bool)video.InvokeMethod("on");
        /// Is the mouse over something to press?
        public bool Hot => (bool)video.InvokeMethod("hot");

        /// `mouse` in dots from the lower left corner, as Unity gives it.
        public void Point(Vector2 mouse, bool down)
        {
            var size = Mathf.Min(Screen.width / 1280f, Screen.height / 720f);
            video.InvokeMethod("mouse", (mouse.x - Screen.width / 2f) / size + 640, (Screen.height / 2f - mouse.y) / size + 360, down);
        }

        public void Show()
        {
            foreach (var r in gone) if (r != null) r.enabled = true;
            gone.Clear();
            var n = Read("hidden");
            for (var i = 0; i + 5 < n; i += 6) Hide(i);
            n = Read("face");
            Shader.SetGlobalVector(Face, n == 5 ? new Vector4((float)boxes[0], (float)boxes[1], (float)boxes[2], (float)boxes[3]) : Vector4.zero);
            Shader.SetGlobalFloat(Square, n == 5 ? (float)boxes[4] : 0);
        }

        /// The map was changed: its pieces are looked up again.
        public void NewStreet() => pieces.Clear();

        int Read(string what)
        {
            using var from = (ITypedArray<double>)video.InvokeMethod(what);
            var n = (int)from.Length;
            if (n > boxes.Length) boxes = new double[n];
            if (n > 0) from.Read(0, (ulong)n, boxes, 0);
            return n;
        }

        /// The browser's piece and ours came from the same shape, so they fill the same box. Left and right are swapped here.
        void Hide(int i)
        {
            if (pieces.Count == 0) foreach (var r in street.GetComponentsInChildren<Renderer>(true)) pieces.Add((r, r.bounds));
            var low = new Vector3(-(float)boxes[i + 3], (float)boxes[i + 1], (float)boxes[i + 2]);
            var high = new Vector3(-(float)boxes[i], (float)boxes[i + 4], (float)boxes[i + 5]);
            foreach (var (what, box) in pieces)
            {
                if (what == null || !what.enabled || (box.min - low).sqrMagnitude > 0.0025f || (box.max - high).sqrMagnitude > 0.0025f) continue;
                what.enabled = false;
                gone.Add(what);
            }
        }
    }
}
