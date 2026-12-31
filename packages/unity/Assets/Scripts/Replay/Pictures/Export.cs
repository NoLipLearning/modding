using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Replay
{
    /// What films the screen: `MediaRecorder` and the downloads in the browser, Tape/FilmFile.cs here.
    public interface IScreenFilms<TPiece>
    {
        /// Is there a recorder, and a screen it can film?
        bool Can { get; }
        /// A page inside another one may not save files. Always false for a game of its own. Throws when it cannot be told.
        bool Embedded { get; }
        bool IsTypeSupported(string type);
        /// `sound`: what the player hears, or null. It may throw.
        IScreenFilm<TPiece> Make(string type, int fps, object sound);
        int SizeOf(TPiece piece);
        /// Pieces put together to one file, handed to the player under this name.
        void Save(IReadOnlyList<TPiece> pieces, string type, string name);
    }
    public interface IScreenFilm<TPiece>
    {
        Action<TPiece> DataAvailable { set; }
        Action Stopped { set; }
        void Start();
        void Stop();
    }

    /// Records the screen (watermark included) to a file, and saves files (video/export.ts).
    public sealed class Exporter<TPiece>
    {
        static readonly string[] Types = { "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm" };
        readonly IScreenFilms<TPiece> films;
        readonly Func<object> sound;
        IScreenFilm<TPiece> rec;
        // One list for whichever film is on, as in the old code: what a stopped film still sends lands in the next one's.
        List<TPiece> chunks = new List<TPiece>();

        /// `sound`: gives what the player hears, or null when there is none to record.
        public Exporter(IScreenFilms<TPiece> films, Func<object> sound = null) => (this.films, this.sound) = (films, sound ?? (() => null));

        bool IsEmbedded()
        {
            try { return films.Embedded; }
            catch (Exception) { return true; }
        }
        public bool CanExport => films.Can && !IsEmbedded();
        public bool Active => rec != null;

        public void Start()
        {
            if (rec != null || !CanExport) return;
            try
            {
                var type = Types.FirstOrDefault(films.IsTypeSupported) ?? "video/webm";
                rec = films.Make(type, 30, sound());
                chunks = new List<TPiece>();
                rec.DataAvailable = piece => { if (films.SizeOf(piece) != 0) chunks.Add(piece); };
                rec.Stopped = () =>
                {
                    films.Save(chunks, "video/webm", "paid-leave-pd-video.webm");
                    chunks = new List<TPiece>();
                };
                rec.Start();
            }
            catch (Exception) { rec = null; }
        }
        public void Stop()
        {
            try { rec?.Stop(); }
            catch (Exception) { /* Already stopped. */ }
            rec = null;
        }

        /// Saves a file; false when the page can't (embedded in another page).
        public bool DownloadBlob(TPiece blob, string type, string name)
        {
            if (IsEmbedded()) return false;
            films.Save(new[] { blob }, type, name);
            return true;
        }
    }
}
