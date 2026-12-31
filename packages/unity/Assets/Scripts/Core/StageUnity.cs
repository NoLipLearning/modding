using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Core;
using UnityEngine;

namespace PaidLeave
{
    /// What is drawn straight from C# (Core/SceneList.cs), in the same picture and beside what the script engine hands over.
    /// A view in C# puts its things under one of `scene.roots`, and its old side stops drawing them.
    public sealed partial class Stage : ISceneHost
    {
        public SceneList scene;
        readonly Three.PerspectiveCamera bodycam = new Three.PerspectiveCamera();
        /// Milliseconds spent on it, all together.
        public double listed;
        string[] book = Array.Empty<string>();

        /// What is drawn from C#, for whoever adds to it.
        public List<Three.Object3D> Roots => (scene ??= new SceneList(this)).roots;

        void Ours(double now, Camera eye, float tan)
        {
            scene ??= new SceneList(this);
            if (scene.roots.Count == 0 && scene.Standing == 0) return;
            var from = Stopwatch.GetTimestamp();
            var e = bodycam.matrixWorld.elements;
            for (var r = 0; r < 3; r++) for (var c = 0; c < 4; c++) e[c * 4 + r] = nums[r * 4 + c];
            bodycam.fov = nums[12];
            scene.Collect(bodycam);
            nums = scene.numbers;
            listed += (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
            Listed(0, now, eye, tan);
        }

        void ISceneHost.Shape(int id, int kind, float[] at, float[] n, float[] uv, float[] c, int cSize, int[] index, float[] bone, float[] weight, float[] rest) =>
            Make(id, kind, at, n, uv, c, cSize, index, bone, weight, rest);
        void ISceneHost.Dress(int id, float[] edge, float[] cloth, float[] paint, float[] mask) => Clothe(id, edge, cloth, paint, mask);
        void ISceneHost.Parts(int id, (int start, int count)[] parts) => Cut(id, parts);
        void ISceneHost.Paint(int id, PaintLook p) => Wear(id, p);
        void ISceneHost.Picture(int id, int w, int h, double[] orders, IReadOnlyList<string> words, PictureLook how)
        {
            // The painters read the words beside the game: more words means a new list, never a longer one.
            if (book.Length != words.Count) book = words.ToArray();
            var s = Hang(id, w, h, orders, how);
            s.book = book;
        }
        void ISceneHost.Dots(int id, byte[] data) { var t = sheets[id].picture; t.SetPixelData(data, 0); t.Apply(true); }
        void ISceneHost.Image(int id, byte[] data) => Sheet.Images[id] = data;
        void ISceneHost.Fur(int id, IReadOnlyDictionary<string, double[]> coat, float[] table, int wide, int high) => Coat(id, coat, table, wide, high);

        void ISceneHost.Sky(IReadOnlyDictionary<string, object> numbers)
        {
            plain = null;
            Night();
            foreach (var (k, v) in numbers)
                if (v is Three.Color c) sky.SetColor(k, new Color((float)c.r, (float)c.g, (float)c.b).gamma);
                else if (v is Three.Vector3 d) sky.SetVector(k, new Vector4((float)d.x, (float)d.y, (float)d.z, 1));
                else if (v is double n) sky.SetFloat(k, (float)n);
        }
        void ISceneHost.Sky(Three.Color c) => plain = new Color((float)c.r, (float)c.g, (float)c.b).gamma;
        void Night() { if (!sky) RenderSettings.skybox = sky = new Material(RenderSettings.skybox); }
    }
}
