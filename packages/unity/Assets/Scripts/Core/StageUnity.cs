using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Core;
using UnityEngine;
using UnityEngine.Rendering;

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
        string[] book = new string[1024];
        int inBook;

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

        /// One picture with nothing in it from the script engine: all of `street`, seen from `from` (`gl.render` in render/renderer.ts). What the lens
        /// does to it is sent apart (`BodycamPassUnity.Send`). Not in the same picture as `Draw`: both move the camera and count the lamps.
        public void Show(Three.Scene street, Three.PerspectiveCamera from, double now, Camera eye, bool waitForPictures)
        {
            var began = Stopwatch.GetTimestamp();
            scene ??= new SceneList(this);
            scene.leads = true;
            if (scene.roots.Count != 1 || scene.roots[0] != street)
            {
                scene.roots.Clear();
                scene.roots.Add(street);
            }
            (scene.fog, scene.background) = (street.fog, street.background as Three.Color);
            // Hanging on nothing, nobody else works out where it is.
            if (from.parent == null) from.UpdateMatrixWorld();
            Views.Unseen.DrawnFrom(from);
            scene.Collect(from);
            using (Timed.Of("scene: new shapes")) Settle();
            nums = scene.numbers;
            painting = false;
            var painted = Timed.Of("painted pictures to the card");
            var sheeted = Stopwatch.GetTimestamp();
            foreach (var s in sheets.Values)
                // Every one that is done goes to the graphics card: not all of a town's in one picture.
                if (Share > 0 && Spent(sheeted) > Share) { painting = true; break; }
                // A sign that blinks is never done.
                else painting |= s.Turn(waitForPictures) && !s.Shown;
            painted.Dispose();

            var e = from.matrixWorld.elements;
            Vector3 Column(int c) => new(-(float)e[c * 4], (float)e[c * 4 + 1], (float)e[c * 4 + 2]);
            eye.transform.SetPositionAndRotation(Column(3), Quaternion.LookRotation(-Column(2), Column(1)));
            eye.fieldOfView = (float)from.fov;
            eye.clearFlags = plain != null ? CameraClearFlags.SolidColor : CameraClearFlags.Skybox;
            if (plain is { } flat) eye.backgroundColor = flat;
            stamp++;
            drawn = lamp = 0;
            Shader.SetGlobalFloat("_PdSting", 0);
            Listed(0, now, eye, Mathf.Tan(eye.fieldOfView * Mathf.Deg2Rad / 2));
            for (; lamp < lamps.Count; lamp++) lamps[lamp].enabled = false;
            foreach (var k in kept.Values)
            {
                drawn += k.shown.Count;
                foreach (var (how, form, part, at) in k.drawn) Put(how, form, part, at);
            }
            listed += (Stopwatch.GetTimestamp() - began) * 1000d / Stopwatch.Frequency;
        }

        /// Shapes made since the last picture. Most never change again, so Unity need not keep a copy of its own beside the one on the graphics card.
        /// Small ones keep it: `Together` makes one thing of many of them.
        readonly List<Form> fresh = new List<Form>();
        void Settle()
        {
            foreach (var f in fresh) if (!f.again && f.mesh && f.mesh.isReadable && f.mesh.vertexCount > Small) f.mesh.UploadMeshData(true);
            fresh.Clear();
        }
        /// One that does change after all gets a new mesh, which it keeps its copy of.
        void Anew(Form f)
        {
            var (old, made) = (f.mesh, new Mesh { name = f.mesh.name, indexFormat = IndexFormat.UInt32 });
            (f.mesh, f.again) = (made, true);
            foreach (var k in kept.Values) foreach (var r in k.shown) if (r.GetComponent<MeshFilter>() is var at && at.sharedMesh == old) at.sharedMesh = made;
            UnityEngine.Object.Destroy(old);
        }

        static double Spent(long since) => (Stopwatch.GetTimestamp() - since) * 1000d / Stopwatch.Frequency;
        bool painting;
        /// `SceneList.share`, and whether everything there is to see is there.
        public double Share { get => scene?.share ?? 0; set => (scene ??= new SceneList(this)).share = value; }
        public bool Settled => scene != null && scene.whole && !painting;

        void ISceneHost.Shape(int id, int kind, float[] at, float[] n, float[] uv, float[] c, int cSize, int[] index, float[] bone, float[] weight, float[] rest) =>
            Make(id, kind, at, n, uv, c, cSize, index, bone, weight, rest);
        void ISceneHost.Dress(int id, float[] edge, float[] cloth, float[] paint, float[] mask) => Clothe(id, edge, cloth, paint, mask);
        void ISceneHost.Parts(int id, (int start, int count)[] parts) => Cut(id, parts);
        void ISceneHost.Paint(int id, PaintLook p) => Wear(id, p);
        void ISceneHost.Picture(int id, int w, int h, double[] orders, IReadOnlyList<string> words, PictureLook how)
        {
            // The painters read the words beside the game, but only the ones they were told of: new ones go behind those, or in a longer list.
            if (words.Count > book.Length) Array.Resize(ref book, Math.Max(words.Count, book.Length * 2));
            for (; inBook < words.Count; inBook++) book[inBook] = words[inBook];
            var s = Hang(id, w, h, orders, how);
            s.book = book;
        }
        void ISceneHost.Dots(int id, byte[] data) => sheets[id].Fill(data);
        void ISceneHost.Image(int id, byte[] data) => Sheet.Images[id] = data;
        /// Unity never throws these away by itself.
        void ISceneHost.Let(Left what, int id)
        {
            if (what == Left.Shape) { if (forms.Remove(id, out var f)) UnityEngine.Object.Destroy(f.mesh); }
            else if (what == Left.Paint) { if (looks.Remove(id, out var l)) Drop(l); }
            else if (sheets.Remove(id, out var s)) s.Dispose();
        }
        static void Drop(Look l) { UnityEngine.Object.Destroy(l.mat); if (l.table) UnityEngine.Object.Destroy(l.table); }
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
