using System;
using System.Collections.Generic;
using PaidLeave.Three;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    public static partial class Materials
    {
        /// A shared toon material in the game's style (roughness and metalness no longer matter).
        public static MeshToonMaterial Std(double hex, double roughness = 0.8, double metalness = 0, ToonOpts extra = null)
        {
            extra ??= new ToonOpts();
            return Toon(hex, extra);
        }
        public static CanvasTexture NoiseTex(double r, double g, double b, double amt, double size, double cracks = 0, double maxAniso = 4)
        {
            var c = new Page();
            c.width = c.height = size;
            var x = c.GetContext();
            var img = x.CreateImageData(size, size);
            for (var i = 0; i < size * size; i++)
            {
                double n = (Js.Random() - 0.5) * amt;
                img.data[i * 4] = (byte)(r + n);
                img.data[i * 4 + 1] = (byte)(g + n);
                img.data[i * 4 + 2] = (byte)(b + n);
                img.data[i * 4 + 3] = (byte)255;
            }
            x.PutImageData(img, 0, 0);
            if (cracks != 0)
            {
                x.strokeStyle = "rgba(10,10,10,.55)";
                x.lineWidth = 1.2;
                for (var i = 0; i < cracks; i++)
                {
                    x.BeginPath();
                    double px = Js.Random() * size;
                    double py = Js.Random() * size;
                    x.MoveTo(px, py);
                    for (var j = 0; j < 6; j++)
                    {
                        px += (Js.Random() - 0.5) * 50;
                        py += (Js.Random() - 0.5) * 50;
                        x.LineTo(px, py);
                    }
                    x.Stroke();
                }
                for (var i = 0; i < 14; i++)
                {
                    x.fillStyle = $"rgba(0,0,0,{Js.Str(0.05 + Js.Random() * 0.13)})";
                    x.BeginPath();
                    x.Ellipse(Js.Random() * size, Js.Random() * size, 10 + Js.Random() * 40, 6 + Js.Random() * 24, Js.Random() * 3, 0, 7);
                    x.Fill();
                }
            }
            var t = new CanvasTexture(c);
            t.wrapS = t.wrapT = Wrap.Repeat;
            t.srgb = true;
            t.anisotropy = maxAniso;
            // The style drops fine noise: a material using this swaps it for the mean colour.
            var mean = new Color().SetRGB(r / 255, g / 255, b / 255, true);
            t.flatMean = new[] { mean.r, mean.g, mean.b };
            return t;
        }
        public static CanvasTexture PlateTex(string text)
        {
            var c = new Page();
            c.width = 256;
            c.height = 128;
            var x = c.GetContext();
            x.fillStyle = "#e8e6dc";
            x.FillRect(0, 0, 256, 128);
            x.strokeStyle = "#223";
            x.lineWidth = 6;
            x.StrokeRect(4, 4, 248, 120);
            x.fillStyle = "#1d2a5a";
            x.font = "bold 20px sans-serif";
            x.textAlign = "center";
            x.FillText("HARLOW STATE", 128, 30);
            x.fillStyle = "#111";
            // Inside the border, whatever the font's width.
            x.font = "bold 58px monospace";
            x.FillText(text, 128, 97, 222);
            var t = new CanvasTexture(c);
            t.srgb = true;
            return t;
        }
        /// The level's own ground is drawn first of all; layers on it follow (`flat` in ticketPlace.ts), then the rest.
        public static readonly double GROUND_ORDER = -60;
        /// Adds a mesh with shadow flags.
        public static Mesh MakeMesh(BufferGeometry geo, Material mat, Vector3 pos, Object3D parent, bool cast = true)
        {
            var m = new Mesh(geo, mat);
            m.position.Set(pos.x, pos.y, pos.z);
            m.castShadow = cast;
            m.receiveShadow = true;
            parent.Add(m);
            return m;
        }
    }
}
