using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using PaidLeave.Core;
using PaidLeave.Front;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;

namespace PaidLeave.Online
{
    /// Whoever shows the calls: what the room needs of the picture and the sound.
    public interface IRoomPlay
    {
        /// A co-op call or shift goes on the screen, seen through officer `me`; the room runs it.
        void Start(IWorld world, Coop room, int me);
        void StartShift(IShift shift, Coop room, int me);
        /// The same call or shift, sent afresh by the server.
        void Replace(IWorld world);
        void ReplaceShift(IShift shift);
        /// The room's call or shift that is on the screen now; null when there is none.
        object Showing { get; }
        /// It came to its own end (`shift.ended`, `isFinished(world)`).
        bool Done { get; }
        /// "Watching together": the video is up and follows the host's (also while the line is down).
        bool Following { get; }
    }

    /// The co-op room as the menus know it, on `Coop` (the co-op half of client/src/app.ts). What the room says goes to the menus, the
    /// play and the voices, in the order app.ts has it.
    public sealed class Room : ICoopRoom
    {
        /// The host's end of the call travels beside the call's own: a call that finished by itself keeps its review.
        const double EndMs = 400;
        /// A server that says nothing for this long is not there.
        const double HealthMs = 8000;
        static readonly HttpClient web = new HttpClient { Timeout = Timeout.InfiniteTimeSpan };

        readonly Func<IScreens> screens;
        readonly IRoomPlay play;
        readonly SavedSeats seats;
        readonly IClock clock;
        readonly Func<double> date;
        readonly Func<string, Task<bool>> ask;

        public Coop Coop { get; private set; }
        public IRoomVoice Voice;
        /// Voice set-up data and what players act out together both come this way: true when it was for a scene.
        public Func<Json, bool> Heard = _ => false;
        /// Pictures a second, for the lag report.
        public Func<double?> Fps = () => null;

        /// Fills in `hooks`, the ones the connection was made with; then `Open` gives it that connection.
        /// `screens`: the menus, which are made after the room. `date`: milliseconds since 1970. `ask`: does this web address answer well?
        public Room(CoopHooks hooks, Func<IScreens> screens, IRoomPlay play, SavedSeats seats, IClock clock, Func<double> date, Func<string, Task<bool>> ask = null)
        {
            (this.screens, this.play, this.seats, this.clock, this.date) = (screens, play, seats, clock, date);
            this.ask = ask ?? Knock;
            hooks.OnRoom = () =>
            {
                screens().RoomChanged();
                Voice?.Sync();
            };
            hooks.OnSignal = (from, data) => { if (!Heard(data)) Signal?.Invoke(from, data); };
            hooks.OnStart = (w, me) => Begin(false, me, () => play.Start(w, Coop, me), null);
            hooks.OnStartShift = (s, me) => Begin(true, me, () => play.StartShift(s, Coop, me), (s as SimShift)?.Of.opts.mods);
            hooks.OnShift = play.ReplaceShift;
            hooks.OnWorld = play.Replace;
            hooks.OnError = text => screens().RoomError(text);
            hooks.Watching = () => play.Following;
            hooks.OnWatch = s => { if (s != null) screens().RoomWatch(State(s)); };
            hooks.OnEnd = Ended;
            hooks.OnClose = () =>
            {
                Voice?.Stop();
                screens().RoomClosed();
            };
            hooks.OnStranded = why => screens().RoomStranded(why.ToString().ToLowerInvariant());
        }
        /// For the voices (`Voice.OnSignal`).
        public Action<string, Json> Signal;
        public void Open(Coop coop) => Coop = coop;

        void Begin(bool shift, int me, Action show, IReadOnlyList<string> mods)
        {
            screens().CoopStarting();
            show();
            Voice?.Start();
            screens().CoopStarted(shift, me, mods ?? Array.Empty<string>());
        }

        /// The host ended the call early: whoever is still on it goes back to the lobby.
        void Ended()
        {
            var was = play.Showing;
            clock.After(EndMs, () =>
            {
                // A new call started in the meantime: this end belongs to the old one.
                if (was == null || play.Showing != was || play.Done) return;
                screens().RoomEnded();
            });
        }

        // ---- What the menus read ----
        public string Status => Coop.Status.ToString().ToLowerInvariant();
        public string Code => Coop.Code;
        public string Id => Coop.Id;
        public IReadOnlyList<(string id, string name)> Players => Coop.Players.Select(p => (p.Id, p.Name)).ToList();
        public bool IsHost => Coop.IsHost;
        public bool CanStepIn => Coop.CanStepIn;
        public double? PingOf(string id) => Coop.PingOf(id);
        public IReadOnlyList<string> Names => Coop.Names;
        public double PingMs => Coop.PingMs;
        public int Me => Coop.Me;
        public bool HasWorld => Coop.World != null;
        public bool HasShift => Coop.Shift != null;
        public Json Mission => Coop.Mission;
        public bool Rejoining => Coop.Rejoining;
        public string ServerUrl() => Server.Url(PageAddress.App);
        public void UseServer(string url) => Server.Use(url);
        /// The installed game has no page to send friends to: the link leads to the browser game, where the room is the same.
        public string JoinLink(string code) => Server.JoinLink(code, new PageAddress { Href = Server.Online + "/", Protocol = "https:" });

        public void Health(string url, Action<bool> then)
        {
            var answer = ask(url);
            var from = clock.Now;
            var id = 0;
            id = clock.Every(50, () =>
            {
                if (!answer.IsCompleted && clock.Now - from < HealthMs) return;
                clock.Stop(id);
                then(answer.Status == TaskStatus.RanToCompletion && answer.Result);
            });
        }
        static async Task<bool> Knock(string url)
        {
            try
            {
                using (var stop = new CancellationTokenSource(TimeSpan.FromMilliseconds(HealthMs)))
                using (var back = await web.GetAsync(url, stop.Token).ConfigureAwait(false))
                    return back.IsSuccessStatusCode;
            }
            catch (Exception) { return false; }
        }

        // ---- What the menus do ----
        public void Host(string name, Json pick) => Coop.Host(name, pick);
        public void Join(string code, string name) => Coop.Join(code, name);
        public void Start(Json pick) => Coop.Start(pick);
        public void Stop() => Coop.Stop();
        public void StepOut() => Coop.StepOut();
        public void StepIn() => Coop.StepIn();
        public void Leave() => Coop.Leave();
        public void Watch(Json state) => Coop.Watch(PaidLeave.Replay.Json.Read<WatchState>(state.ToString()));
        /// A `WatchState` as the server sends it on: only what is there.
        public static Json State(WatchState s) => Json.Parse(PaidLeave.Replay.Json.Write(s));

        public Json Lag()
        {
            var s = Coop.Lag.Summary();
            return Json.Object(
                ("ping", Json.Object(("last", s.Ping.Last), ("avg", s.Ping.Avg), ("min", s.Ping.Min), ("max", s.Ping.Max), ("jitter", s.Ping.Jitter), ("samples", s.Ping.Samples))),
                ("server", s.Server is { } v
                    ? Json.Object(("tickMs", v.TickMs), ("tickMaxMs", v.TickMaxMs), ("busy", v.Busy), ("skipped", v.Skipped), ("rooms", v.Rooms))
                    : null),
                ("resyncs", s.Resyncs), ("buffered", s.Buffered), ("grade", s.Grade.ToString().ToLowerInvariant()), ("verdict", s.Verdict));
        }
        public string LagReport() => Online.Lag.Report(Coop.Lag.Summary(), Coop.Code, Coop.Names.Count, date(), Fps());

        public string SavedSeat => seats.Saved()?.Code;
        public bool ComeBack() => Coop.ComeBack();
        public void KeepForLater() => seats.KeepForLater();
    }
}
