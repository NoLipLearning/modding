using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;
using PaidLeave.Online;
using PaidLeave.Replay;
using Coop = PaidLeave.Online.Coop;
using Json = PaidLeave.Front.Json;

namespace PaidLeave.Core
{
    /// What starting a call needs of the picture, and what the menus ask of it. Whoever owns the renderer is this.
    public interface IDeskPicture
    {
        /// Another place is on show: the eyes of the camera need not get used to it slowly (`renderer.resetExposure`).
        void ResetExposure();
        /// See `ICalls`.
        void SettingsChanged();
        void CosmeticsChanged(Uniform uniform, Livery livery);
        QualityPreset Graphics { get; }
        (double geometries, double textures, double programs) Memory { get; }
        double? Fps { get; }
        (double top, double height) Picture { get; }
    }

    /// Calls and shifts from their start to their end (the calls half of client/src/app.ts): makes the world the menus or the co-op room ask
    /// for, puts the player in it, and tells the menus how it stands and what came of it.
    public sealed class CallDesk : ICalls, IRoomPlay
    {
        /// The town between the calls.
        internal const string PatrolMap = "neighborhood";
        /// With no moments to show after a shift, this much of its last call is shown.
        const double TalkSeconds = 8;

        readonly Play play;
        readonly IViews views;
        readonly GameFiles files;
        readonly CallBook book;
        readonly IDeskPicture picture;
        readonly Func<IScreens> screens;
        readonly Func<Sim.Recording, Sim.Review, Json> keep;
        readonly Action forget;
        readonly PlayState state = new PlayState();

        /// A call or shift is on. After `Stop` the play still has its world, and nobody asks for it any more.
        bool on;
        /// The shift or the world whose end the menus have heard of.
        object told;
        /// How much of each world's story the menus have heard.
        readonly Sim.WeakMap<Sim.World, int> heard = new Sim.WeakMap<Sim.World, int>();
        readonly List<Json> news = new List<Json>();
        readonly List<string> names = new List<string>();
        /// The shift and the number of its finished calls that `state.LastResult` is of.
        (Sim.Shift shift, int done) resultOf;
        readonly Sim.WeakMap<Sim.Recording, Sim.Review> reviews = new Sim.WeakMap<Sim.Recording, Sim.Review>();

        /// `screens`: the menus, which are made after this. `keep` and `forget`: `Videos.Keep` and `Videos.Forget`, where the footage stays.
        public CallDesk(Play play, IViews views, GameFiles files, IDeskPicture picture, Func<IScreens> screens, Func<Sim.Recording, Sim.Review, Json> keep, Action forget)
        {
            (this.play, this.views, this.files, this.picture) = (play, views, files, picture);
            (this.screens, this.keep, this.forget) = (screens, keep, forget);
            book = files.Book;
            state.Events = news;
            state.Officers = names;
        }

        /// Gets the footage of a call that is over ready for the video (`Videos.Ahead`).
        public Action<Sim.Recording> Ahead;

        /// A call or shift has begun; and, once a picture, whether it still has to wait for its place (`App.Loads`).
        public Action Began;
        public Func<double, bool> Loads;

        // ---- A call ----

        public void Start(Json o)
        {
            forget();
            var (incident, level) = Place(o);
            var march = o["protest"].Yes();
            var time = march ? "day" : Text(o, "time");
            Sim.WorldOpts As(Sim.WorldOpts opts) => march ? Sim.Protest.Opts(opts) : opts;
            var world = Sim.WorldRules.CreateWorld(level, incident, As(new Sim.WorldOpts
            {
                seed = o["seed"].Number, driverMode = Text(o, "driverMode"), twists = Twists(o["twists"]), ragdoll = files.Ragdoll(Text(o, "ragdoll")),
                equipment = files.Equipment, horde = Flag(o, "horde"), bigJump = Flag(o, "bigJump"), site = Text(o, "site"), k9 = Flag(o, "k9"), boom = Number(o, "boom"), handsOn = true,
                temper = Text(o, "temper"), personality = Text(o, "personality"), record = Text(o, "record"),
                crowds = Sim.Gather.On ? true : (bool?)null, crowd = Sim.Gather.On ? Sim.Gather.Share : null, mobs = o["mobs"].Yes() ? Sim.Json.Read<List<Sim.MobPlan>>(o["mobs"].ToString()) : null,
                storyVars = Text(o, "reason") is { } reason ? new Sim.Table<string> { ["reason"] = reason } : null,
            }));
            // The call's site may add its own cars and lamps to the map.
            // Tests ask for night, which here means the level's own sky.
            views.SetPlace(null, time == "night" ? null : time ?? CallTime(incident, level), time == null, world.level);
            foreach (var name in o["officers"].Each()) Sim.WorldRules.AddOfficer(world, name.Text);
            if (o["car"].Yes())
            {
                var p = world.officer.pos;
                world.cars.Add(Sim.VehicleRules.NewCar("unit", level.points["patrolCarStart"] ?? new Sim.Vec3(p) { x = p.x - 1.6 }, 0));
            }
            if (o["traffic"].Yes()) Sim.Traffic.SpawnAmbient(world, 8, 10);
            Show(() => play.Start(world));
        }

        /// The call that is asked for and where it happens.
        (Sim.IIncident, Sim.Level) Place(Json o)
        {
            var incident = book.IncidentOf(Text(o, "mission"));
            if (o["protest"].Yes())
            {
                // "Hot Air": the same corner, and the call as it is. Its crowd comes with the options (Sim.Protest.Opts).
                incident = book.IncidentOf(Sim.Horde.HORDE_INCIDENT);
                return (incident, book.LevelOf(incident.level));
            }
            if (o["horde"].Yes())
            {
                // Plan 13: the horde runs on the bar fight's corner of town, its bystanders swapped for rioters.
                incident = Sim.Horde.HordeIncident(book.IncidentOf(Sim.Horde.HORDE_INCIDENT), Sim.Gather.On);
                return (incident, book.LevelOf(incident.level));
            }
            if (o["civilians"].Yes())
            {
                incident = (Sim.IIncident)incident.Copy();
                incident.civilians = Sim.Json.Read<List<Sim.CivilianDef>>(o["civilians"].ToString());
            }
            if (!(Text(o, "levelId") is { } elsewhere)) return (incident, book.LevelOf(incident.level));
            var level = book.LevelOf(elsewhere);
            if (o["site"].Yes()) return (incident, level);
            // Borrow the level's own site kind so any call can run there.
            var kinds = level.sites?.Count > 0 ? level.sites[0].kinds : null;
            incident = (Sim.IIncident)incident.Copy();
            incident.site = new Sim.IncidentSite { kind = kinds?.Count > 0 ? kinds[0] : incident.site.kind };
            incident.roles = new Sim.IncidentRoles(incident.roles)
            {
                driver = new Sim.IncidentRolesDriver(incident.roles.driver) { onFoot = true, seat = Text(o, "suspectAt") ?? "playerStart" },
            };
            return (incident, level);
        }
        static string CallTime(Sim.IIncident incident, Sim.Level level) =>
            Sim.SharedTimeOfDay.CallTime(new Sim.CallTimeIncident { when = incident.when, env = incident.env, clock = incident.clock }, new PlaceName { id = level.id });
        /// All of a level that `CallTime` reads.
        sealed class PlaceName : Sim.ISceneCastIncCivilians
        {
            public string id { get; set; }
            public object Copy() => new PlaceName { id = id };
        }

        // ---- A shift ----

        public string StartShift(Json o)
        {
            forget();
            var mods = Texts(o["mods"]);
            var shift = Sim.ShiftRules.CreateShift(book.LevelOf(PatrolMap), new Sim.ShiftOpts
            {
                seed = o["seed"].Number, incidents = Text(o, "only") is { } only ? files.ShiftCalls.FindAll(c => c.id == only) : files.ShiftCalls, driverMode = Text(o, "driverMode"), twists = Twists(o["twists"]),
                ragdoll = files.Ragdoll(Text(o, "ragdoll")), equipment = files.Equipment, tutorial = Text(o, "tutorial") is { } ride ? book.IncidentOf(ride) : null,
                length = Number(o, "length"), spike = Text(o, "spike"), pursuitRun = Flag(o, "pursuitRun"), freeRoam = Flag(o, "freeRoam"),
                firstShift = Flag(o, "firstShift"), early = Flag(o, "early"), mods = mods, crowds = Sim.Gather.On ? true : (bool?)null, crowd = Sim.Gather.On ? Sim.Gather.Share : null, daily = Text(o, "daily"), time = Text(o, "time"),
            });
            // The calls of the shift take it from there.
            shift.patrol.opts.handsOn = true;
            views.SetPlace(Town.Style.LookFor(mods), shift.time, false, shift.patrol.level);
            Show(() => play.StartShift(shift));
            return shift.time;
        }

        // ---- Both ----

        void Show(Action start)
        {
            picture.ResetExposure();
            start();
            (on, told) = (true, null);
            Began?.Invoke();
        }
        public void Stop()
        {
            play.Stop();
            on = false;
        }
        public void Pause() => play.Input.Pause();
        public void Resume() => play.Input.Resume();

        public string Mode { get; set; } = "menu";

        /// Once a picture, in every mode. First the menus have their turn (`IScreens.Turn`), then the play has its own, and when that was the
        /// last of a call or a shift the menus hear of it. `dt` in seconds, `now` in thousandths.
        public void Frame(double dt, double now)
        {
            (state.Dt, state.Now) = (dt, now);
            News();
            screens().Turn(Now);
            // A shift is one day, whatever day each call's story names; its clock goes on from call to call (`PlayFacts.Stamp`).
            if (Mode == "play" && on && play.World is { } w) CamDay.Of(play.Shift != null ? null : w.incident.intro);
            if (Mode != "play" || !on || Loads?.Invoke(dt) == true || !play.Frame(dt)) return;
            var over = (object)play.Shift ?? play.World;
            if (over == null || over == told) return;
            told = over;
            if (play.Shift != null) screens().ShiftFinished(ShiftFacts(play.Shift));
            else screens().CallFinished(CallFacts(play.World));
        }

        // ---- The co-op room's calls ----

        void IRoomPlay.Start(IWorld world, Coop room, int me)
        {
            var w = ((SimWorld)world).Of;
            forget();
            var march = Sim.Protest.Asked(w.opts);
            views.SetPlace(null, march ? w.opts.time : CallTime(w.incident, w.level), !march, w.level);
            Show(() => play.Start(w, room));
        }
        void IRoomPlay.StartShift(IShift shift, Coop room, int me)
        {
            var s = ((SimShift)shift).Of;
            forget();
            views.SetPlace(Town.Style.LookFor(s.opts.mods), s.time, false, Sim.ShiftRules.ShiftWorld(s).level);
            Show(() => play.StartShift(s, room));
        }
        void IRoomPlay.Replace(IWorld world) { if (on) play.ReplaceWorld(((SimWorld)world).Of); }
        void IRoomPlay.ReplaceShift(IShift shift) { if (on) play.ReplaceShift(((SimShift)shift).Of); }
        object IRoomPlay.Showing => !on || play.Coop == null ? null : (object)play.Shift ?? play.World;
        bool IRoomPlay.Done => on && Over;
        bool IRoomPlay.Following => Mode == "video" && screens().Following;

        bool Over => play.Shift != null ? play.Shift.ended : play.World != null && Sim.WorldRules.IsFinished(play.World);

        // ---- How it stands ----

        /// The same one every time, brought up to date whenever it is asked for.
        public PlayState Now
        {
            get
            {
                var (w, shift, coop) = on ? (play.World, play.Shift, play.Coop) : (null, null, null);
                state.Paused = on && play.Input.Paused;
                state.World = w == null ? 0 : PlayFacts.IdOf(w);
                state.Shift = shift == null ? 0 : PlayFacts.IdOf(shift);
                state.Coop = coop != null;
                state.Me = coop?.Me ?? 0;
                state.Call = w?.incident.id;
                state.Tutorial = w?.incident.tutorial != null;
                (state.Seed, state.T) = (w?.seed ?? 0, w?.t ?? 0);
                (state.ShiftSeed, state.ShiftT) = (shift?.seed ?? 0, shift?.t ?? 0);
                state.ShiftTutorial = shift?.opts.tutorial != null;
                state.ShiftDaily = !string.IsNullOrEmpty(shift?.opts.daily);
                state.ShiftOnCall = shift?.call != null;
                state.Over = on && Over;
                state.Act = Act(w);
                state.Horde = Horde(w);
                state.Raccoons = w?.critters?.flood == true ? Sim.CrittersRules.CrittersLeft(w) : 0;
                // A march is no time for sightseeing: nothing in town is found during one.
                state.OnPatrolMap = w?.level.id == PatrolMap && !Sim.Protest.On(w);
                if (state.OnPatrolMap) Eyes();
                Officers(w);
                Results(shift);
                return state;
            }
        }
        void Eyes()
        {
            var (at, q) = (views.camera.position, views.camera.quaternion);
            (state.X, state.Z) = (at.x, at.z);
            (state.Dx, state.Dz) = (-2 * (q.x * q.z + q.w * q.y), 2 * (q.x * q.x + q.y * q.y) - 1);
        }
        void Officers(Sim.World w)
        {
            names.Clear();
            if (w != null) foreach (var o in w.officers) names.Add(o.name);
        }
        void Results(Sim.Shift shift)
        {
            // The card about a call comes with the street, not over the last picture of the call.
            if (shift != null && !shift.ended && play.Arriving && resultOf.shift == shift) return;
            var done = 0;
            Sim.ShiftCall last = null;
            if (shift != null) foreach (var c in shift.calls) if (c.state == "done" && c.result != null) (done, last) = (done + 1, c);
            state.CallsDone = done;
            if (resultOf == (shift, done)) return;
            resultOf = (shift, done);
            if (last?.recording != null) Ahead?.Invoke(last.recording);
            state.LastResult = last == null ? null : GameFiles.Show(last.result);
        }
        /// What happened in this world since the menus last heard of it. One that is new to them is told from its beginning.
        void News()
        {
            news.Clear();
            var w = on && Mode == "play" ? play.World : null;
            if (w == null) return;
            for (var i = heard.Get(w); i < w.events.Count; i++)
            {
                var e = w.events[i];
                if (e.type == "search" || e.type == "found" || e.type == "duel" || e.type == "secret") news.Add(GameFiles.Show(e));
            }
            heard.Set(w, w.events.Count);
        }

        /// bridge/front/actScene.ts
        static Json Act(Sim.World w) => w?.act == null ? null : Json.Object(
            ("spot", Maybe(w.opts.act?.spot)), ("role", Maybe(w.opts.act?.role)), ("yes", Json.List(w.act.yes.Select(i => (Json)i))), ("left", w.act.left),
            ("ended", w.mission.ended),
            ("officers", Json.List(w.officers.Select((o, i) => Json.Object(("name", Sim.Recorder.OfficerName(o, i)), ("here", o.away != true && o.ai == null))))));

        /// bridge/front/hordeHud.ts
        static Json Horde(Sim.World w)
        {
            if (!(w?.horde is { } h)) return null;
            int waves = 0, up = 0, bodies = 0;
            Sim.SimEvent last = null;
            foreach (var e in w.events) if (e.type == "hordeWave") (waves, last) = (waves + 1, e);
            foreach (var c in w.civilians)
            {
                if (c.fighter != null && c.state != "down" && c.state != "gone") up++;
                if (c.state == "down") bodies++;
            }
            return Json.Object(("world", PlayFacts.IdOf(w)), ("wave", h.wave), ("downed", h.downed), ("waves", waves),
                ("last", last == null ? null : Json.Object(("wave", last.wave ?? 0), ("cleared", last.cleared == true))),
                ("officers", Json.List(w.officers.Select((o, i) => (Json)Sim.Recorder.OfficerName(o, i)))),
                ("downedBy", h.downedBy == null ? null : Json.List(w.officers.Select((_, i) => (Json)(i < h.downedBy.Count ? h.downedBy[i] : 0)))),
                ("up", up), ("bodies", bodies), ("march", h.protest == null ? null : March(w)));
        }
        /// "Hot Air" (Rules/Sim/Protest.cs): Front/Hud/HotAirHud.cs says it.
        static Json March(Sim.World w)
        {
            var p = w.horde.protest;
            var o = w.officer;
            int came = 0, sick = 0, street = 0, hurt = 0;
            foreach (var e in w.events)
                if (e.type == "hordeSpawn") came++;
                else if (e.type == "suit" && e.phase == "sick") sick++;
            Sim.Civilian near = null;
            var best = 4.5;
            double fx = -Sim.V8.Sin(o.yaw), fz = -Sim.V8.Cos(o.yaw);
            foreach (var c in w.civilians)
            {
                if (!(c.suit is { } s) || c.state == "gone") continue;
                if (s.hurt) { hurt++; continue; }
                if (s.act != "out" && !s.bare) street++;
                if (s.bare || s.act is "fill" or "fly" or "out" or "shed" || c.state == "down") continue;
                double x = c.pos.x - o.pos.x, z = c.pos.z - o.pos.z, d = Sim.V8.Hypot(x, z);
                // Whoever is in front of the player.
                if (d < best && x * fx + z * fz > d * 0.75) (best, near) = (d, c);
            }
            string hint = null;
            if (Sim.Protest.ThiefOf(w, o) != null) hint = "stolen";
            else if (Sim.Protest.Flanked(w, o)) hint = "flanked";
            else if (o.gear?.Count == Sim.Protest.GEAR.Length && o.weapon != 3) hint = "holster";
            else if (near != null)
            {
                double x = o.pos.x - near.pos.x, z = o.pos.z - near.pos.z;
                var front = x * Sim.V8.Sin(near.yaw) + z * Sim.V8.Cos(near.yaw) > 0;
                hint = near.suit.act == "leave" ? "leaving" : Sim.Protest.Covered(w, near) ? "covered" : near.suit.blind > w.t && front ? "fogged" : front && w.horde.downed < 12 ? "front" : null;
            }
            bool Dressing(Sim.Officer x) => x.ai == null && x.away != true && (x.gear?.Count ?? 0) < Sim.Protest.GEAR.Length;
            return Json.Object(("phase", p.phase), ("kind", Maybe(p.kind)), ("last", p.last), ("sick", sick), ("street", street), ("litter", p.litter),
                ("home", Math.Max(0, came - w.horde.downed - hurt - street)), ("ended", w.mission.ended), ("clear", p.clearAt >= 0 && w.mission.ended),
                ("next", Maybe(Dressing(o) ? Sim.Protest.GEAR[o.gear?.Count ?? 0] : null)), ("on", o.gear?.Count ?? 0), ("of", Sim.Protest.GEAR.Length),
                ("waiting", w.officers.Count(x => x != o && Dressing(x))), ("hint", Maybe(hint)));
        }

        // ---- What came of it ----

        Sim.Review ReviewOf(Sim.Recording r)
        {
            if (!reviews.Has(r)) reviews.Set(r, Sim.ReviewRules.ComputeReview(r));
            return reviews.Get(r);
        }
        /// bridge/front/review.ts `reviewFacts`
        static Json ReviewFacts(Sim.Review r)
        {
            var j = GameFiles.Show(r);
            j["headline"] = GameFiles.Show(Sim.HeadlineRules.HeadlineFor(r));
            return j;
        }
        static Sim.Ending EndingOf(Sim.IIncident i, Sim.Review r) => Sim.Cases.CallEnding(new Sim.CallEndingInc { endings = i.endings, @case = i.@case }, r);

        /// See `IScreens.CallFinished`.
        Json CallFacts(Sim.World w)
        {
            if (w.act != null) return Json.Object(("act", Act(w)));
            if (w.horde != null) return Json.Object(("horde", Horde(w)));
            var i = w.incident;
            var rec = Sim.Recorder.ToRecording(w);
            var review = ReviewOf(rec);
            // Co-op: whose personnel file this review lands in (friendly fire goes to the shooter's).
            if (w.officers.Count > 1) review.you = w.officers.IndexOf(w.officer);
            var endings = i.@case?.endings ?? i.endings;
            return Json.Object(("id", i.id), ("title", i.title), ("seed", w.seed), ("t", w.t), ("tutorial", i.tutorial != null), ("caseTitle", Maybe(i.@case?.title)),
                ("endings", endings == null ? null : GameFiles.Show(endings)), ("ending", EndingOf(i, review) is { } e ? GameFiles.Show(e) : null),
                ("review", ReviewFacts(review)), ("recording", keep(rec, review)),
                ("moments", GameFiles.Show(Sim.DirectorClip.PickMoments(Told(rec)))), ("best", GameFiles.Show(Sim.DirectorClip.PickBestMoment(Told(rec)))));
        }
        static Sim.PlanBestRecs Told(Sim.Recording r) => new Sim.PlanBestRecs { events = r.events, frames = r.frames, duration = r.duration };

        /// See `IScreens.ShiftFinished`.
        Json ShiftFacts(Sim.Shift s)
        {
            var ride = s.opts.tutorial != null;
            var recs = s.calls.Where(c => c.recording != null).Select(c => c.recording).ToList();
            // The ride-along ends on its one call's review, like a single call.
            var best = ride ? new List<Json>() : Best(recs);
            return Json.Object(
                ("t", s.t), ("endReason", Maybe(s.endReason)),
                ("opts", Json.Object(("daily", Maybe(s.opts.daily)), ("pursuitRun", Maybe(s.opts.pursuitRun)), ("freeRoam", Maybe(s.opts.freeRoam)),
                    ("mods", s.opts.mods == null ? null : GameFiles.Show(s.opts.mods)))),
                ("calls", Json.List(s.calls.Select(CallOfShift))),
                ("chaseEnding", s.chaseEnding == null ? null : GameFiles.Show(s.chaseEnding)), ("chaseEndings", Sim.Chase.CHASE_ENDINGS.Count),
                ("awards", GameFiles.Show(Sim.Awards.ShiftAwards(recs, s.patrol.officers.Select((o, i) => o.name ?? $"Unit {i + 1}").ToList()))),
                ("notes", GameFiles.Show(Sim.PursuitTries.TryNotes(s.patrol))),
                ("tutorial", ride), ("lastCall", ride && play.LastCall != null ? CallFacts(play.LastCall) : null),
                ("best", Json.List(best)), ("talk", ride || best.Count > 0 || recs.Count == 0 ? null : Talk(recs[recs.Count - 1])));
        }
        Json CallOfShift(Sim.ShiftCall c)
        {
            var j = Json.Object(("n", c.n), ("incidentId", c.incidentId), ("kind", c.kind), ("place", Maybe(c.place)), ("state", c.state),
                ("result", c.result == null ? null : GameFiles.Show(c.result)), ("offeredAt", c.offeredAt), ("acceptedAt", Maybe(c.acceptedAt)), ("endedAt", Maybe(c.endedAt)));
            if (c.recording == null) return j;
            var review = ReviewOf(c.recording);
            j["review"] = ReviewFacts(review);
            j["headline"] = j["review"]["headline"];
            j["recording"] = keep(c.recording, review);
            if (files.ShiftCalls.Find(i => i.id == c.incidentId) is { } inc && inc.endings != null && EndingOf(inc, review) is { } e) j["ending"] = GameFiles.Show(e);
            return j;
        }
        Json Part(Sim.Recording rec, Json part)
        {
            var review = ReviewOf(rec);
            part["rec"] = keep(rec, review);
            part["review"] = ReviewFacts(review);
            return part;
        }
        /// The shift's best moments, the best one last, with the fall of the night in slow motion.
        List<Json> Best(List<Sim.Recording> recs)
        {
            var levels = recs.ConvertAll(r =>
            {
                var level = book.LevelOf(r.levelId);
                return Sim.SharedLevel.SiteLevel(level, r.site ?? level.sites?.Find(x => x.id == r.siteId));
            });
            return Sim.DirectorBest.PlanBest(recs.ConvertAll(Told), (i, f, from, to) => Sim.SightRules.ClearAt(levels[(int)i], f, from, to)).ConvertAll(b =>
            {
                var part = GameFiles.Show(b);
                part.Remove("index");
                return Part(recs[(int)b.index], part);
            });
        }
        /// Asked for by hand on a shift where nothing happened: the last call's talk.
        Json Talk(Sim.Recording r)
        {
            var m = Sim.DirectorClip.PickBestMoment(Told(r));
            return Part(r, Json.Object(("start", m.start), ("end", Math.Min(m.start + TalkSeconds, r.duration)), ("label", Maybe(m.label))));
        }

        // ---- Behind the menus ----

        public void ShowLevel(string mission, bool plain)
        {
            var level = book.LevelOf(book.IncidentOf(mission).level);
            if (plain || !on) views.SetPlace(null, null, false, level);
            else views.SetLevel(level);
        }
        public void SetTryOut(Json level) => files.TryOut(level);
        public void SettingsChanged() => picture.SettingsChanged();
        public void CosmeticsChanged(Uniform uniform, Livery livery) => picture.CosmeticsChanged(uniform, livery);
        public QualityPreset Graphics => picture.Graphics;
        public (double geometries, double textures, double programs) Memory => picture.Memory;
        public double? Fps => picture.Fps;
        public (double top, double height) Picture => picture.Picture;

        // ---- Options as the menus write them: what isn't there, or is empty, was not asked for ----

        static string Text(Json o, string name) => string.IsNullOrEmpty(o[name]?.Text) ? null : o[name].Text;
        static bool? Flag(Json o, string name) => o[name] is { } v && (v.IsTrue || v.IsFalse) ? v.IsTrue : (bool?)null;
        static double? Number(Json o, string name) => o[name] is { IsNumber: true } v ? v.Number : (double?)null;
        static List<string> Texts(Json list) => list.Yes() && list.IsList && list.Items.Count > 0 ? list.Items.Select(x => x.Text).ToList() : null;
        /// Random, as it happened, or these.
        static object Twists(Json v) => v is { IsList: true } ? (object)v.Items.Select(x => x.Text).ToList() : v?.Text;

        /// `undefined` where there is nothing.
        static Json Maybe(string s) => s == null ? null : (Json)s;
        static Json Maybe(bool? b) => b is { } x ? (Json)x : null;
        static Json Maybe(double? n) => n is { } x ? (Json)x : null;
    }
}
