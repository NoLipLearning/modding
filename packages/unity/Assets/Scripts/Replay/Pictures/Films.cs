using System;
using System.Collections.Generic;
using PaidLeave.Core;
using PaidLeave.Front;

namespace PaidLeave.Replay
{
    using FilmFile = PaidLeave.Core.FilmFile;

    /// The room where films are made (Tape/Tapes.cs and Clips.cs, as TapesUnity.cs hands them over).
    public interface ITapes
    {
        bool Can { get; }
        /// Films the screen as it plays, from now until `Stop`.
        int Start(int fps, int pictureBits, int soundBits, bool sound);
        void Stop(int id);
        /// A clip, picture by picture; no pictures a second: a single one. `tall`: the sheet that is filmed in place of the screen's, or 0.
        int Reel(int wide, int high, int fps, int bits, int tall);
        /// May the next picture come?
        bool Room(int id);
        /// `scene`: under the words lies what Unity draws next. `more`: what is on the tall sheet.
        void Picture(int id, double at, bool scene, double[] orders, string[] words, double[] more, string[] moreWords);
        void End(int id, bool keep);
        /// A film that is ready, as JSON; or null.
        string Take();
        void Forget(string path);
    }

    /// Who waits for which film (the second half of bridge/record.ts). One for everybody who has films made: `Take` tells each film once.
    public sealed class Films
    {
        public readonly ITapes Tapes;
        readonly Dictionary<int, Action<FilmFile, string>> waiting = new Dictionary<int, Action<FilmFile, string>>();
        public Films(ITapes tapes) => Tapes = tapes;

        /// `then`: the film; or null and what went wrong.
        public void Wait(int id, Action<FilmFile, string> then) => waiting[id] = then;

        /// At the start of a picture.
        public void Hear()
        {
            if (waiting.Count == 0) return;
            for (var s = Tapes.Take(); s != null; s = Tapes.Take())
            {
                var j = PaidLeave.Front.Json.Parse(s);
                var id = (int)j["id"].Number;
                if (!waiting.TryGetValue(id, out var then)) continue;
                waiting.Remove(id);
                var (path, size, why) = (j["path"].Text, j["size"].Number, j["why"]?.Text);
                if (size > 0)
                    then(new FilmFile { Path = path, Ext = System.IO.Path.GetExtension(path).TrimStart('.'), Bytes = size, Seconds = j["seconds"] is { IsNumber: true } n ? n.Number : 0 }, why);
                else
                {
                    // What there is of it only takes room.
                    Tapes.Forget(path);
                    then(null, string.IsNullOrEmpty(why) ? "The video could not be written." : why);
                }
            }
        }
    }

    /// "Record video" under the incident video: films the screen as it plays (`MediaRecorder` in the browser). Always an MP4.
    public sealed class ScreenFilms : IScreenFilms<FilmFile>
    {
        readonly Films films;
        /// Puts a file with what the player downloads (`IPageHost.Keep`).
        readonly Func<string, string, bool> keep;
        public ScreenFilms(Films films, Func<string, string, bool> keep) => (this.films, this.keep) = (films, keep);
        public bool Can => films.Tapes.Can;
        public bool Embedded => false;
        public bool IsTypeSupported(string type) => type.StartsWith("video/mp4", StringComparison.Ordinal) && Can;
        public IScreenFilm<FilmFile> Make(string type, int fps, object sound)
        {
            if (!Can) throw new InvalidOperationException("nothing films here");
            return new One(films, fps, sound != null);
        }
        public int SizeOf(FilmFile piece) => (int)Math.Min(int.MaxValue, piece.Bytes);
        public void Save(IReadOnlyList<FilmFile> pieces, string type, string name)
        {
            // The browser's films are WebM and named so; a film from here says what it is.
            foreach (var p in pieces) keep(System.IO.Path.ChangeExtension(name, p.Ext), p.Path);
        }

        sealed class One : IScreenFilm<FilmFile>
        {
            readonly Films films;
            readonly int fps;
            readonly bool sound;
            int id;
            public One(Films films, int fps, bool sound) => (this.films, this.fps, this.sound) = (films, fps, sound);
            public Action<FilmFile> DataAvailable { private get; set; }
            public Action Stopped { private get; set; }
            public void Start()
            {
                id = films.Tapes.Start(fps, 4_000_000, 128_000, sound);
                films.Wait(id, (f, why) =>
                {
                    if (f != null) DataAvailable?.Invoke(f);
                    Stopped?.Invoke();
                });
            }
            public void Stop() => films.Tapes.Stop(id);
        }
    }
}
