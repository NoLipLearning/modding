using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using PaidLeave.Core;
using PaidLeave.Front;

namespace PaidLeave.Replay
{
    using FilmFile = PaidLeave.Core.FilmFile;
    using Sheet = PaidLeave.Front.Sheet;

    /// The page around the incident video: the sheet its words are on, the player's buttons, and the files it makes, one picture of the
    /// game for one of the clip's (bridge/clip.ts). Every picture: `Begin`, then whoever plays the video draws, then `End`.
    public sealed class VideoPage : IVideoPage
    {
        /// What the video writes on: `IVideoPicture` draws its words and cards here, and Hud/Painter.cs or the clip paints them.
        public readonly Sheet Screen = new Sheet(new Book()) { Width = Draw.W, Height = Draw.H };
        readonly Films films;
        readonly VideoBar bar;
        readonly Exporter<FilmFile> exporter;
        readonly Func<IScreens> screens;

        /// `sound`: what the player hears, for a film of the screen; null when there is no sound yet.
        public VideoPage(Films films, VideoBar bar, Func<IScreens> screens, Func<string, string, bool> keep, Func<object> sound)
        {
            (this.films, this.bar, this.screens) = (films, bar, screens);
            exporter = new Exporter<FilmFile>(new ScreenFilms(films, keep), sound);
        }

        public bool FaceBlur => screens().Settings.FaceBlur;
        public double CaptionPx => Settings.CaptionPx(screens().Settings.CaptionSize);
        public void Exit() => screens().VideoClosed();
        public void Share(double start, double end) => screens().ShareMarked(start, end);
        public void ShowButtons() => bar.Show();
        public void HideButtons() => bar.Hide();
        /// How far down the video's words may go: see `VideoBar.Top`.
        public double Floor => bar.Top;
        public void SetTimeline(Plan plan) => bar.SetTimeline(plan);
        public void SetMarks(double? from, double? to) => bar.SetMarks(from, to);
        public void Update(VideoButtons s) => bar.Update(s);
        public bool Recording => exporter.Active;
        public bool CanRecord => exporter.CanExport;
        public void StartRecording() => exporter.Start();
        public void StopRecording() => exporter.Stop();

        // ---- One picture ----

        /// The one that waits to be drawn, or for room in the encoder.
        sealed class Want { public int Id; public double At; public Sheet Tall; public bool Sent; public Action Done; }
        Want want;
        TaskCompletionSource<bool> breath;
        /// How many pictures of the street there were, and how many when the last one went to a clip.
        int drawn, before;
        /// The clip that is being made, for its sound (`VideoSound`).
        public int Making { get; private set; }
        /// How many clips are not ready yet.
        public int Busy { get; private set; }

        /// `IVideoPicture.Show` put the street in this picture: a card has none under it.
        public void Drawn() => drawn++;

        /// An empty page. Clocks make new words all the time.
        public void Clear()
        {
            if (Screen.Book.List.Count > 4000) Screen.Book.Empty();
            Screen.Pen.ClearRect(0, 0, Screen.Width, Screen.Height);
        }

        /// Before the game's own part of a picture: a clip may draw its next one here.
        public void Begin()
        {
            films.Hear();
            if (want is { Sent: true } w && films.Tapes.Room(w.Id))
            {
                want = null;
                w.Done();
            }
            if (breath is { } b)
            {
                breath = null;
                b.SetResult(true);
            }
        }

        /// After it. True: a picture was handed over, and Unity has to render it now.
        public bool End()
        {
            if (want == null || want.Sent) return false;
            var w = want;
            w.Sent = true;
            var scene = drawn != before;
            before = drawn;
            films.Tapes.Picture(w.Id, w.At, scene, Screen.Orders.ToArray(), Screen.Book.List.ToArray(),
                w.Tall?.Orders.ToArray() ?? Array.Empty<double>(), w.Tall?.Book.List.ToArray() ?? Array.Empty<string>());
            // A card is painted on whatever was there: for the next one that is an empty page.
            Clear();
            if (w.Tall != null) Wipe(w.Tall);
            return true;
        }
        /// Setting its size empties a sheet.
        static void Wipe(Sheet s) => s.Width = s.Width;

        // ---- A clip ----

        Sheet tall;
        static Sheet Upright()
        {
            var (w, h) = Vertical.VerticalSize(Draw.H);
            return new Sheet(new Book()) { Width = w, Height = h };
        }

        int Open(Sheet of, int fps, int bits, Sheet on)
        {
            Busy++;
            before = drawn;
            return Making = films.Tapes.Reel((int)of.Width, (int)of.Height, fps, bits, on?.Id ?? 0);
        }

        public Task<IFilmWriter> Film(string format, int fps)
        {
            if (!films.Tapes.Can) return Task.FromResult<IFilmWriter>(null);
            tall = format == ClipFormat.Vertical ? Upright() : null;
            return Task.FromResult<IFilmWriter>(new Writer(this, Open(tall ?? Screen, fps, 6_000_000, tall), fps));
        }
        void IVideoPage.Upright(string title, string footer)
        {
            if (tall != null) Vertical.DrawVertical(tall.Pen, Screen, title, footer);
        }

        sealed class Writer : IFilmWriter
        {
            readonly VideoPage page;
            readonly int id, fps;
            readonly Sheet tall;
            readonly TaskCompletionSource<FilmFile> made = new TaskCompletionSource<FilmFile>();
            string wrong;
            public Writer(VideoPage page, int id, int fps)
            {
                (this.page, this.id, this.fps, tall) = (page, id, fps, page.tall);
                page.films.Wait(id, (f, why) =>
                {
                    page.Busy--;
                    if (f == null) wrong = why;
                    made.TrySetResult(f);
                });
            }
            public bool TakesSound => true;
            /// Goes on once the picture is drawn and there is room for another.
            public Task Frame(int i)
            {
                var next = new TaskCompletionSource<bool>();
                page.want = new Want
                {
                    Id = id, At = (double)i / fps, Tall = tall,
                    Done = () =>
                    {
                        if (wrong != null) next.SetException(new InvalidOperationException(wrong));
                        else next.SetResult(true);
                    },
                };
                return next.Task;
            }
            public async Task<ClipFile> Finish(object sound)
            {
                page.films.Tapes.End(id, true);
                var f = await made.Task ?? throw new InvalidOperationException(wrong);
                return new ClipFile { blob = f, ext = f.Ext };
            }
            public void Cancel()
            {
                if (page.want?.Id == id) page.want = null;
                page.films.Tapes.End(id, false);
            }
        }

        public Task<object> Still(string format, string title, string footer)
        {
            if (!films.Tapes.Can) return Task.FromResult<object>(null);
            Sheet on;
            if (format == ClipFormat.Vertical)
            {
                on = Upright();
                Vertical.DrawVertical(on.Pen, Screen, title, footer);
            }
            else
            {
                on = new Sheet(new Book()) { Width = Screen.Width, Height = Screen.Height };
                on.Pen.DrawImage(Screen, 0, 0);
            }
            var id = Open(on, 0, 0, on);
            // The street was drawn just now, for this.
            before = -1;
            var done = new TaskCompletionSource<object>();
            films.Wait(id, (f, why) =>
            {
                Busy--;
                done.TrySetResult(f);
            });
            want = new Want { Id = id, At = 0, Tall = on, Done = () => films.Tapes.End(id, true) };
            return done.Task;
        }

        /// Every picture of a clip waits for one of the game's anyway.
        public Task Breathe(bool whole) => whole ? (breath ??= new TaskCompletionSource<bool>()).Task : Task.CompletedTask;
    }
}
