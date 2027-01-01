using PaidLeave.Replay;

namespace PaidLeave
{
    /// The film room (Tapes.cs) for the C# video (Replay/Pictures/Films.cs).
    public sealed class TapesUnity : ITapes
    {
        readonly Tapes to;
        public TapesUnity(Tapes to) => this.to = to;
        bool? can;
        /// Asked every picture, and to find out an encoder has to be opened.
        public bool Can => can ??= to.Can;
        public int Start(int fps, int pictureBits, int soundBits, bool sound) => to.Start(fps, pictureBits, soundBits, sound);
        public void Stop(int id) => to.Stop(id);
        public int Reel(int wide, int high, int fps, int bits, int tall) => to.Reel(wide, high, fps, bits, tall);
        public bool Room(int id) => to.Room(id);
        public void Picture(int id, double at, bool scene, double[] orders, string[] words, double[] more, string[] moreWords) =>
            to.Picture(id, at, scene, orders, words, more, moreWords);
        public void End(int id, bool keep) => to.End(id, keep);
        public string Take() => to.Take();
        public void Forget(string path) => to.Forget(path);
    }
}
