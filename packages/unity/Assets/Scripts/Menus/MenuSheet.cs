using System;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    /// Unity's side of bridge/menus.ts: paints the menus with the painter of the on-screen display, and holds the
    /// clipboard. Knows nothing about Unity; see MenusUnity.cs. JavaScript finds it as `hosts.menu`.
    public sealed class MenuSheet : IDisposable
    {
        sealed class Job { public int id; public double[] orders; public string[] words; }

        readonly HudSheet front = new(1);
        readonly Action<string> copy;
        readonly Func<string> paste;
        readonly Func<int, Painter> mine;
        Func<int, Painter> others;
        // The board under the menu, painted the first time a picture needs it, beside the game like everything else.
        volatile Job board;
        Job done;
        Painter back;
        float backSize;

        public MenuSheet(Action<string> copy, Func<string> paste)
        {
            (this.copy, this.paste) = (copy, paste);
            mine = id => board is { } b && b.id == id ? Back(b) : others?.Invoke(id);
        }

        /// How many dots of the screen one step of the page is.
        public float Size { get => front.Size; set => front.Size = value; }
        public int Painted => front.Painted;
        public double Took => front.Took;

        // ---- What bridge/ui/paint.ts calls ----

        public double Wide(string font, string text) => front.Wide(font, text);
        public void Picture(ITypedArray<double> orders, string more, bool fresh) => front.Picture(orders, more, fresh);
        public void Under(int id, ITypedArray<double> orders, string words) =>
            board = new Job { id = id, orders = orders.ToArray(), words = words.Split('\u0001') };
        public void Copy(string text) => copy(text);
        public string Paste() => paste() ?? "";

        // ---- What Unity calls, once a picture ----

        /// The newest picture that is done, or null when nothing changed. `now`: waits for it.
        public Painter Turn(bool now = false)
        {
            // The canvases of the 3D picture are asked for in the same way, so those questions go on to them.
            if (Painter.Other != mine) (others, Painter.Other) = (Painter.Other, mine);
            return front.Turn(now);
        }

        /// Only ever called by the one painter at work in `front`.
        Painter Back(Job b)
        {
            if (back == null || backSize != Size)
            {
                back?.Dispose();
                (back, backSize, done) = (new Painter(Size, true), Size, null);
            }
            if (done != b) back.Run(b.orders, b.words);
            done = b;
            return back;
        }

        public void Dispose()
        {
            front.Dispose();
            if (Painter.Other == mine) Painter.Other = others;
            back?.Dispose();
        }
    }
}
