using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using PaidLeave.Front;

namespace PaidLeave.Replay
{
    /// What the photo tools tell the picture: no wounds, no blur. `recon`: the clean look of the reconstruction.
    public struct PhotoLook { public double damage, angVel, rollShutter, flash, fade; public bool recon; }

    /// The part of the game's renderer the photo tools use.
    public interface IPhotoHost
    {
        /// Draws the scene onto the game's picture, as the game would.
        void Render(Lens cam, PhotoLook look, double dt);
        void ResetExposure();
        double Exposure { get; set; }
        /// On: the game runs as ever but paints nothing.
        bool Blind { set; }
        Task Wait(int ms);
        /// Draws the scene as it stands, without any of the look, `wide` by `high`: red, green and blue of every pixel
        /// before tone mapping, in half precision, the bottom row first.
        float[] Take(Lens cam, int wide, int high);
        /// The last `Take` of a flicker test is done; the target can go.
        void TakeDone();
    }

    /// For tests and the film tool only (client/src/photo.ts, `window.__ci` with `?test=1`): pictures of the world as it
    /// stands from any spot, and the flicker test. The camera is a copy, so the game goes on from where it was.
    public sealed class PhotoTools
    {
        public sealed class View { public V3 from, at; public double? fov; }

        /// The size the flicker test draws at, and the squares it counts in, pixels.
        const int Fw = 960, Fh = 540, Tile = 12;

        public sealed class Flicker
        {
            /// Tiles with a patch that flips, worst first: the share of it that did, and where it is on screen.
            public List<Patch> tiles = new List<Patch>();
            /// The share of the whole picture that flips in patches.
            public double share;
            /// The share that changes with no move at all: anything here and the test itself is at fault.
            public double still;
            public sealed class Patch { public double x, y, share; public List<string> what = new List<string>(); public V3 at; }
        }

        readonly IPhotoHost renderer;
        /// What hangs on the camera: the hands and the tool in them.
        readonly SceneThing hands;
        readonly Func<Lens> bodycam;
        /// The world as it is drawn.
        public readonly SceneThing scene;
        public PhotoTools(IPhotoHost renderer, SceneThing scene, SceneThing hands, Func<Lens> bodycam)
        {
            (this.renderer, this.scene, this.hands, this.bodycam) = (renderer, scene, hands, bodycam);
        }

        static Lens Camera(View v)
        {
            var cam = new Lens { fov = v.fov ?? 60, aspect = 16.0 / 9, near = 0.03, far = 400, pos = v.from };
            cam.LookAt(v.at);
            return cam;
        }

        /// Hides the hands and the tool in them, not the lamps on them: one lamp fewer and every surface is built again.
        Action HandsAway()
        {
            var hid = hands.Everything().Where(o => o.IsMesh && (o.layers & 1) != 0).ToList();
            foreach (var o in hid) o.layers = 0;
            return () => hid.ForEach(o => o.layers |= 1);
        }

        static string NameOf(SceneThing o)
        {
            var names = new List<string>();
            for (var a = o; a != null && names.Count < 4; a = a.parent) if (!string.IsNullOrEmpty(a.name)) names.Add(a.name);
            return $"{(names.Count > 0 ? string.Join("<", names) : o.type)}#{o.colour ?? "?"}/{o.shape?.kind ?? ""}";
        }

        /// The first of these views with nothing in front of what it looks at, or the one that gets nearest.
        public View ClearView(IReadOnlyList<View> list)
        {
            var (far, best) = (-1.0, list[0]);
            foreach (var v in list)
            {
                var way = v.from - v.at;
                var length = way.Length();
                way = way.Unit();
                // Looked for from the other end: inside a wall there is nothing in front of the camera.
                var ray = new SightLine(v.at + way * 0.9, way) { far = length - 0.6 };
                var hits = ray.Through(scene.children).Where(h => h.thing.Shown).ToList();
                if (hits.Count == 0) return v;
                if (hits[0].distance / length > far) (far, best) = (hits[0].distance / length, v);
            }
            return best;
        }

        /// Draws the world from `view` onto the game's picture, the exposure settled as it would be there.
        public async Task Photo(View view, int settle = 4)
        {
            var cam = Camera(view);
            var back = HandsAway();
            var look = new PhotoLook { recon = true };
            var exposure = renderer.Exposure;
            renderer.ResetExposure();
            for (var i = 0; i < settle; i++)
            {
                renderer.Render(cam, look, 2);
                await renderer.Wait(30);
            }
            renderer.Exposure = exposure;
            back();
        }

        /// The film tool: on, the game runs as ever but paints nothing, to get to a late moment fast.
        public void Blind(bool on) => renderer.Blind = on;

        /// Paints the world from `view` with the brightness going on from the last picture, as the game does.
        public void Shoot(View view, double dt)
        {
            var back = HandsAway();
            renderer.Render(Camera(view), new PhotoLook(), dt);
            back();
        }

        /// The brightness as it would be after a long look from `view` (the bodycam's own if none is given).
        public async Task Settle(View view = null)
        {
            var cam = view != null ? Camera(view) : bodycam();
            renderer.ResetExposure();
            for (var i = 0; i < 6; i++)
            {
                // It measures every fourth picture; the reading comes back a moment later.
                renderer.Render(cam, new PhotoLook(), 2);
                if (i % 4 == 0) await renderer.Wait(60);
            }
        }

        /// Draws one frozen moment twice, the camera a millimetre to the side, and lists the patches that change.
        public Flicker FlickerTest(View view, double shift = 0.001)
        {
            var cam = Camera(view);
            var back = HandsAway();
            var right = cam.turn * new V3(1, 0.6, 0).Unit();
            renderer.Take(cam, Fw, Fh); // the first builds what is new to this target
            var a = renderer.Take(cam, Fw, Fh);
            var eyes = cam.pos;
            var flips = new bool[Fw * Fh];
            var still = 0;
            // The first without a move: what flips then is the test's own noise.
            foreach (var k in new[] { 0, 1, -1 })
            {
                cam.pos = eyes + right * (shift * k);
                var b = renderer.Take(cam, Fw, Fh);
                for (var i = 0; i < Fw * Fh; i++)
                {
                    // As the eye has it: a change against how bright it is there.
                    double d = 0, l = 0.02;
                    for (var c = 0; c < 3; c++)
                    {
                        d += Math.Abs((double)a[i * 3 + c] - b[i * 3 + c]);
                        l += (double)a[i * 3 + c] + b[i * 3 + c];
                    }
                    if (d / l <= 0.12) continue;
                    if (k != 0) flips[i] = true;
                    else still++;
                }
            }
            renderer.TakeDone();
            var tiles = new List<Flicker.Patch>();
            var area = 0;
            cam.pos = eyes;
            for (var ty = 0; ty + Tile <= Fh; ty += Tile)
                for (var tx = 0; tx + Tile <= Fw; tx += Tile)
                {
                    var n = 0;
                    for (var y = 0; y < Tile; y++) for (var x = 0; x < Tile; x++) if (flips[(ty + y) * Fw + tx + x]) n++;
                    var share = (double)n / (Tile * Tile);
                    // An edge that crosses a tile flips one line of it; a patch flips far more.
                    if (share < 0.2) continue;
                    area += n;
                    tiles.Add(new Flicker.Patch { x = tx + Tile / 2, y = Fh - ty - Tile / 2, share = share });
                }
            tiles = tiles.OrderByDescending(t => t.share).ToList();
            foreach (var t in tiles.Take(12))
            {
                var hits = cam.Through(t.x / Fw * 2 - 1, 1 - t.y / Fh * 2).Through(scene.children).Where(h => h.thing.Shown).ToList();
                if (hits.Count == 0) continue;
                t.at = hits[0].point;
                t.what = hits.Where(h => h.distance < hits[0].distance + 0.05).Take(4).Select(h => $"{NameOf(h.thing)}@{Js.Fixed(h.distance, 4)}").ToList();
            }
            back();
            return new Flicker { tiles = tiles, share = (double)area / (Fw * Fh), still = (double)still / (Fw * Fh) };
        }
    }
}
