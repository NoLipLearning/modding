using System;

namespace PaidLeave
{
    /// An MP4 on its way to the disk (H.264 and AAC), made by the encoder every Mac and every Windows has. Used from one thread.
    public abstract class FilmFile : IDisposable
    {
        public int Wide, High, Fps, Rate, PictureBits, SoundBits;
        public bool HasSound;
        public string Path;
        public abstract void Begin();
        /// `bgra`: from the top left, four bytes a dot. `at`: seconds from the start.
        public abstract void Picture(byte[] bgra, double at);
        /// Left and right in turn, the first `n` pairs of them.
        public abstract void Sound(float[] pairs, int n, double at);
        public abstract void Finish();
        public abstract void Dispose();

#if !(UNITY_STANDALONE_OSX || UNITY_EDITOR_OSX || UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN)
        /// For a check without Unity.
        public static Func<FilmFile> Other;
#endif
        /// Null: this kind of computer has none that we know.
        public static FilmFile Make()
        {
#if UNITY_STANDALONE_OSX || UNITY_EDITOR_OSX
            return new FilmMac();
#elif UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
            return new FilmWindows();
#else
            return Other?.Invoke();
#endif
        }
    }
}
