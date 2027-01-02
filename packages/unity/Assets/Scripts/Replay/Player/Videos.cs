using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using PaidLeave.Core;
using PaidLeave.Front;
using Words = PaidLeave.Front.Json;

namespace PaidLeave.Replay
{
    using FilmFile = PaidLeave.Core.FilmFile;

    /// The incident video as the menus know it, on `VideoPlayer` (the video half of client/src/app.ts).
    public sealed class Videos : IVideos
    {
        readonly VideoPlayer player;
        readonly VideoPage page;
        readonly VideoRules rules;
        readonly Func<bool> canFilm;

        /// `canFilm`: this computer can make a video file.
        public Videos(VideoPlayer player, VideoPage page, VideoRules rules, Func<bool> canFilm)
        {
            (this.player, this.page, this.rules, this.canFilm) = (player, page, rules, canFilm);
            Doc.On("keydown", e => { if (player.Key(e.Code, e.CtrlKey, e.MetaKey, e.AltKey)) e.PreventDefault(); });
            Doc.On("pointerdown", e => player.Pointer());
        }

        // ---- The footage ----

        sealed class Kept { public int Film, Run; public Sim.Recording Of; public JObject Review; public Recording Read; public Task<Recording> Work; }
        readonly List<Kept> kept = new List<Kept>();
        int films, run;

        /// The footage of a finished call and what was made of it, before the menus hear of the call. They get the answer as `recording`, and
        /// give it back here; the footage itself is far too long to go through a text.
        public Words Keep(Sim.Recording r, Sim.Review review)
        {
            var k = Had(r);
            k.Review = JObject.Parse(Sim.Json.Write(review));
            return Words.Object(("film", k.Film), ("incidentId", r.incidentId), ("seed", r.seed), ("duration", r.duration));
        }
        /// Gets a finished call's footage ready for the video beside the game, so that nothing waits for it at the end of the shift.
        public void Ahead(Sim.Recording r)
        {
            Had(r);
            // In a shift without an end the rules throw the oldest away too.
            var unheard = kept.FindAll(k => k.Review == null);
            if (unheard.Count > 8) kept.Remove(unheard[0]);
        }
        Kept Had(Sim.Recording r)
        {
            var k = kept.Find(x => x.Of == r);
            if (k == null)
            {
                // Lists of its own: whoever made the recording may still be writing in his.
                var own = new Sim.Recording(r) { frames = new List<Sim.TypesFrame>(r.frames), events = new List<Sim.SimEvent>(r.events) };
                kept.Add(k = new Kept { Of = r, Film = ++films, Work = Task.Run(() => VideoRules.Copy(own)) });
            }
            k.Run = run;
            return k;
        }
        /// Another call or shift begins, and the footage of the one before goes: half a gigabyte after a long shift. Only its last call stays,
        /// without the video's copy, because a rating of it may still be on its way.
        public void Forget()
        {
            run++;
            var last = kept.FindLast(k => k.Run == run - 1);
            kept.RemoveAll(k => k != last);
            if (last != null) (last.Read, last.Work) = (null, null);
        }
        /// The whole footage as JSON, for a report; or null when it is gone.
        public string Footage(Words rec) =>
            rec["film"] is { IsNumber: true } n
                ? (kept.Find(k => k.Film == (int)n.Number) is { } had ? Sim.Json.Write(had.Of) : null)
                : rec.ToString();

        /// A recording by its number; or one from a file, which has everything in it.
        (Recording rec, JObject review) Find(Words rec, Words review)
        {
            if (rec["film"] is { IsNumber: true } n)
            {
                var k = kept.Find(x => x.Film == (int)n.Number) ?? throw new InvalidOperationException("The footage of this call is gone.");
                if (k.Read == null)
                {
                    Recording copy;
                    try { copy = k.Work?.GetAwaiter().GetResult() ?? VideoRules.Copy(k.Of); }
                    catch (Exception) { copy = VideoRules.Copy(k.Of); }
                    (k.Read, k.Work) = (rules.Take(k.Of, copy), null);
                }
                return (k.Read, k.Review);
            }
            return (Json.Read<Recording>(rec.ToString()), JObject.Parse(review.ToString()));
        }
        IReadOnlyList<ReelPart> Parts(IReadOnlyList<Words> parts) => parts.Select(p =>
        {
            // Only asked for when its turn comes: the last call's is still being written out as a shift ends.
            var (of, told) = (p["rec"], p["review"]);
            var k = of["film"] is { IsNumber: true } n ? kept.Find(x => x.Film == (int)n.Number) : null;
            return new ReelPart
            {
                later = () => Find(of, told).rec, made = () => k?.Work == null || k.Work.IsCompleted,
                title = of["incidentId"]?.Text is { } id ? rules.TitleOf(id) : null, review = k != null ? k.Review : JObject.Parse(told.ToString()), start = p["start"].Number, end = p["end"].Number, label = p["label"]?.Text,
                cam = p["cam"] is { IsNumber: true } c ? (int)c.Number : (int?)null,
                slow = p["slow"] is { IsList: true } s ? s.Items.Select(x => x.Number).ToArray() : null,
            };
        }).ToList();

        // ---- Watching ----

        public void Start(Words rec, Words review, int me, bool quiet = false)
        {
            var (r, v) = Find(rec, review);
            player.Start(r, v, me, quiet);
        }
        public void PlayBest(IReadOnlyList<Words> parts, int me, Action done) => player.PlayBest(Parts(parts), me, done);
        public void Exit() => player.Exit();
        public bool ShowsBest => player.Showing != null;
        public Words WatchState() => Words.Parse(Json.Write(player.Watch()));
        public void Follow(Words state) => player.FollowWatch(Json.Read<WatchState>(state.ToString()));
        public void Buttons(bool on) => player.Chrome(on);

        /// One picture of the video on the screen, between the page's `Begin` and `End`.
        public void Turn(double dt)
        {
            page.Clear();
            player.Tick(dt);
            player.Render(dt);
        }

        // ---- Files ----

        public string CannotClip() => canFilm() ? null : "This computer cannot make videos: it has no H.264 encoder.";

        static ClipOptions How(string format, ClipJob job, CancellationTokenSource stop) => new ClipOptions
        {
            format = format, signal = stop.Token,
            progress = p =>
            {
                // Called off: the player looks at the token after every picture.
                if (job.Cancelled) stop.Cancel();
                else job.Progress(p);
            },
        };
        static async void Tell(Func<Task<ClipResult>> make, ClipJob job)
        {
            FilmFile film = null;
            string why = null;
            try
            {
                var r = await make();
                film = (FilmFile)r.blob;
                (film.Ext, film.Seconds) = (r.ext, r.seconds);
            }
            catch (OperationCanceledException) { }
            catch (Exception e) { why = e.Message; }
            job.Then(film, why);
        }
        public void MakeClip(double start, double end, string format, bool background, ClipJob job)
        {
            var o = How(format, job, new CancellationTokenSource());
            o.background = background;
            Tell(() => player.MakeClip(start, end, o), job);
        }
        public void MakeReel(IReadOnlyList<Words> parts, Words card, string format, int me, ClipJob job)
        {
            var o = How(format, job, new CancellationTokenSource());
            o.startCam = me;
            Tell(() => player.MakeReel(Parts(parts), Json.Read<AwardsCardInfo>(card.ToString()), o), job);
        }
        public async void MakeStill(double at, string format, Action<FilmFile, string> then)
        {
            FilmFile film = null;
            string why = null;
            try { film = (FilmFile)await player.MakeStill(at, format); }
            catch (Exception e) { why = e.Message; }
            then(film, why);
        }
        /// Windows and Macs have none that a game can open: the file lies with what the player downloads.
        public Action ShareSheet(FilmFile film, string name, string title) => null;
    }
}
