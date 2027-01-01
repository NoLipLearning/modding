using System;
using Microsoft.ClearScript.JavaScript;
using PaidLeave.Front;

namespace PaidLeave
{
    /// The display of a call while the page is C# (`--native-menus`). It stands between whoever draws it, the script (as `hosts.hud`) or
    /// `PlayDisplay`, and the sheet it is painted on: with nothing of the page on the screen it goes there, else under the page (`Below`).
    /// Knows nothing about Unity.
    public sealed class DisplayUnder
    {
        readonly HudSheet alone;
        readonly Book book = new Book();
        /// For `PageUnity.Below`.
        public readonly Front.Sheet Below;
        double[] orders;
        /// How many of the words the sheet by itself has, and whether the list began anew since.
        int told;
        bool anew = true;

        public DisplayUnder(HudSheet alone)
        {
            this.alone = alone;
            Below = new Front.Sheet(book) { Width = 1280, Height = 720 };
        }

        // ---- What bridge/hud.ts calls ----
        public double Wide(string font, string text) => alone.Wide(font, text);
        public void Picture(ITypedArray<double> orders, string more, bool fresh) => Take(orders.ToArray(), more, fresh);

        /// One picture: new words for the end of the list, or (`fresh`) the list starts over with them.
        public void Take(double[] now, string more, bool fresh)
        {
            if (fresh)
            {
                book.Empty();
                (told, anew) = (0, true);
            }
            if (more.Length > 0) foreach (var w in more.Split('\u0001')) book.List.Add(w);
            orders = now;
            Below.Orders.Clear();
            Below.Orders.AddRange(now);
        }
        /// Nothing of the page is up: the last picture goes onto its own sheet.
        public void Show()
        {
            if (orders == null) return;
            var all = book.List;
            alone.Take(orders, string.Join("\u0001", all.GetRange(told, all.Count - told)), anew);
            (orders, told, anew) = (null, all.Count, false);
        }
    }

    /// What the script still finds as `hosts.menu` while the page is C#: the clipboard, the player's Downloads and how wide words are.
    public sealed class MenuHelp
    {
        readonly MenuSheet sheet;
        public MenuHelp(MenuSheet sheet) => this.sheet = sheet;
        public string Paper => sheet.Paper;
        public double Wide(string font, string text) => sheet.Wide(font, text);
        public void Copy(string text) => sheet.Copy(text);
        public string Paste() => sheet.Paste();
        public bool Save(string name, string text) => sheet.Save(name, text);
        public bool Keep(string name, string path) => sheet.Keep(name, path);
    }
}
