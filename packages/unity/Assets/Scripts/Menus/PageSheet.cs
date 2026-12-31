using PaidLeave.Front;

namespace PaidLeave
{
    /// Where a page of Front/Page is painted, and what the player saves, opens or copies there: the same painter as for the page that
    /// runs as a script. Knows nothing about Unity; PageUnity.cs shows it.
    public sealed class PageSheet : IPainter, IPageHost
    {
        readonly MenuSheet sheet;
        public PageSheet(MenuSheet sheet) => this.sheet = sheet;

        public string Paper => sheet.Paper;
        public void Picture(double[] orders, string more, bool fresh) => sheet.Take(orders, more, fresh);
        public void Under(int id, double[] orders, string words) => sheet.Board(id, orders, words);
        public void Art(int id, double[] orders, string words, double size)
        {
            if (orders == null) sheet.Gone(id);
            else sheet.Below(id, orders, words.Split('\u0001'), size);
        }
        public void Places(int id, string places) => sheet.Places(id, places);

        public void Copy(string text) => sheet.Copy(text);
        public string Paste() => sheet.Paste();
        public bool Save(string name, string text) => sheet.Save(name, text);
        public bool Keep(string name, string path) => sheet.Keep(name, path);
        public void Pick() => sheet.Pick();
        public (double w, double h) Still(int id, string file)
        {
            var size = sheet.Still(id, file).Split(' ');
            return size.Length == 2 ? (int.Parse(size[0]), int.Parse(size[1])) : (0, 0);
        }
        public void Dots(int id, byte[] rgba) => sheet.Fill(id, rgba);
        public bool Rolls => sheet.Rolls;
        public void Films(string all) => sheet.Films(all);
    }
}
