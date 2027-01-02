using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// The incident video on the game's own rules and director in C# (PaidLeave.Sim).
    public sealed class VideoRules : IVideoRules
    {
        readonly CallBook book;
        public VideoRules(CallBook book) => this.book = book;

        // ---- Between the rules' recording and the video's: the same names, so one is written out and the other read. ----

        readonly ConditionalWeakTable<Recording, Sim.Recording> films = new ConditionalWeakTable<Recording, Sim.Recording>();
        /// The recording of a call that was just played, for the video. Takes a second for a long one; any thread.
        public static Recording Copy(Sim.Recording r)
        {
            var c = Json.Read<Recording>(Sim.Json.Write(r));
            for (var i = 1; i < c.frames?.Count; i++) Share(c.frames[i - 1], c.frames[i]);
            return c;
        }
        /// What did not change since the moment before (clothes, looks, litter, most of what has no name of its own) is kept once: written out and
        /// read back, every moment had its own, and that was most of the footage's memory. Nobody writes in any of it.
        static void Share(Frame a, Frame b)
        {
            Same(a.strips, ref b.strips); Same(a.roadwork, ref b.roadwork); Same(a.reels, ref b.reels); Same(a.limps, ref b.limps); Same(a.arms, ref b.arms);
            Same(a.groundGun, ref b.groundGun); Same(a.wedged, ref b.wedged); Same(a.lifted, ref b.lifted); Same(a.pieces, ref b.pieces); Same(a.litter, ref b.litter);
            Same(a.acting, ref b.acting); Same(a.critters, ref b.critters); Same(a.swarm, ref b.swarm); Same(a.fpv, ref b.fpv);
            Same(a.fires, ref b.fires); Same(a.fireLines, ref b.fireLines); Same(a.fireWays, ref b.fireWays);
            Rest(a, b); Rest(a.officer, b.officer); Rest(a.driver, b.driver); Rest(a.fleet, b.fleet); Rest(a.k9, b.k9); Rest(a.k9?.dog, b.k9?.dog);
            Rest(a.k9?.handler, b.k9?.handler); Rest(a.ems, b.ems); Rest(a.ems?.gurney, b.ems?.gurney); Rest(a.fireCrew, b.fireCrew);
            All(a.cars, b.cars); All(a.crashes, b.crashes); All(a.mess, b.mess); All(a.walkers, b.walkers); All(a.others, b.others); All(a.civilians, b.civilians);
            All(a.extras, b.extras); All(a.ems?.medics, b.ems?.medics); All(a.fireCrew?.men, b.fireCrew?.men); All(a.fireCrew?.held, b.fireCrew?.held);
        }
        static void Same(JToken a, ref JToken b)
        {
            if (a != null && b != null && JToken.DeepEquals(a, b)) b = a;
        }
        static void All<T>(List<T> a, List<T> b) where T : Piece
        {
            for (var i = 0; a != null && b != null && i < a.Count && i < b.Count; i++) Rest(a[i], b[i]);
        }
        static void Rest(Piece a, Piece b)
        {
            if (a?.rest == null || b?.rest == null) return;
            var (all, names) = (a.rest.Count == b.rest.Count, new List<string>(b.rest.Keys));
            foreach (var name in names)
            {
                if (a.rest.TryGetValue(name, out var was) && JToken.DeepEquals(was, b.rest[name])) b.rest[name] = was;
                else all = false;
            }
            if (all) b.rest = a.rest;
        }
        /// Keeps the rules' own recording with its copy.
        public Recording Take(Sim.Recording r, Recording copy)
        {
            films.Add(copy, r);
            return copy;
        }
        /// And the other way, for one that came out of a file.
        Sim.Recording Film(Recording r) => films.GetValue(r, x => Sim.Json.Read<Sim.Recording>(Json.Write(x)));
        static Sim.Review Review(JObject review) => Sim.Json.Read<Sim.Review>(Json.Write(review));

        // ---- The call ----

        public string TitleOf(string incidentId) => book.IncidentOf(incidentId).title;

        public VideoCall Open(Recording r)
        {
            var film = Film(r);
            var incident = Sim.Mobs.Filmed(book.IncidentOf(r.incidentId), (r.civilians ?? new List<Recording.Person>()).ConvertAll(c => (c.id, c.name)));
            var place = book.LevelOf(r.levelId);
            // A site made on the spot (an on-view stop) comes with the recording.
            var site = film.site ?? (string.IsNullOrEmpty(r.siteId) ? null : place.sites?.Find(s => s.id == r.siteId));
            var level = Sim.SharedLevel.SiteLevel(place, site);
            // A call at dawn has a sky of its own, in its video too; in a shift it was played under the shift's.
            if (Town.TimeOfDay.RenderTime() == null && Sim.SharedTimeOfDay.OwnSky(incident.env, incident.clock)) level = new Sim.Level(level) { env = incident.env };
            var call = new VideoCall
            {
                level = level, title = incident.title, intro = incident.intro, caption = Sim.SharedTimeOfDay.CaptionAt(incident.briefing.caption, film.clock, incident.clock),
                securityTag = SecurityTag(site, r.levelId ?? ""),
                swarmTargets = incident.swarm?.targets is { } t ? JToken.Parse(Sim.Json.Write(t)) : null,
                surfaceAt = (x, z) => Sim.SharedLevel.SurfaceAt(level, x, z),
            };
            foreach (var p in level.props)
                call.props.Add(new VideoCall.Prop { id = p.id, model = p.@params?["model"] as string, pos = V(p.pos), rotY = p.rotY });
            if (level.doors != null)
                foreach (var d in level.doors) call.doors.Add(new VideoCall.Door { id = d.id, kind = d.kind, hinge = V(d.hinge) });
            return call;
        }

        /// The shop a call happened at, as its security camera's tag; null where there is no camera (video/fixedCams.ts).
        static string SecurityTag(Sim.Site site, string levelId)
        {
            var s = $"{levelId} {site?.id} {site?.address}".ToLowerInvariant();
            if (s.Contains("quik") || s.Contains("gas-station")) return "QUIK FUEL";
            if (s.Contains("donut")) return "PROBABLE CAUSE DONUTS";
            if (s.Contains("alibi") || s.Contains("motel")) return "ALIBI INN OFFICE";
            return null;
        }

        // ---- The director and the paper ----

        public Plan BuildPlan(Recording r, JObject review, string intro, IReadOnlyList<string> avoid, VideoCall call) =>
            Json.Read<Plan>(Sim.Json.Write(Sim.DirectorAdaptive.BuildAdaptivePlan(Film(r), Review(review), intro,
                new Sim.BuildAdaptivePlanOpts { avoid = avoid, level = (Sim.Level)call.level })));
        public Plan.Paper HeadlineFor(JObject review)
        {
            var h = Sim.HeadlineRules.HeadlineFor(Review(review));
            return new Plan.Paper { paper = h.paper, headline = h.headline, sub = h.sub };
        }

        // ---- Once a picture ----

        IReadOnlyList<Ev> lastEvents;
        List<Sim.SimEvent> events;
        public PostParams.Muck MuckAt(IReadOnlyList<Ev> all, int me, double t)
        {
            if (lastEvents != all || events.Count != all.Count) (lastEvents, events) = (all, Sim.Json.Read<List<Sim.SimEvent>>(Json.Write(all)));
            var m = Sim.MuckRules.MuckAt(events, me, t);
            return m == null ? null : new PostParams.Muck { what = m.what, k = m.k };
        }

        Frame lastFrame;
        Sim.TypesFrame place;
        public bool CameraSees(VideoCall call, Frame f, V3 from, Suspect body, string part)
        {
            // Asked for every ring and face of one picture: what stands in the way is the same for all of them.
            if (lastFrame != f) (lastFrame, place) = (f, InTheWay(f));
            var who = new Sim.SightRulesBody { pos = V(body.pos), yaw = body.yaw, pose = body.pose == null ? null : new List<double>(body.pose), ragdoll = body.ragdoll == null ? null : new List<double>(body.ragdoll) };
            return Sim.SightRules.CameraSees((Sim.Level)call.level, place, V(from), who, part);
        }
        /// The doors, the cars and their broken windows of one picture: all that `placeAt` in sim/src/sight.ts reads.
        static Sim.TypesFrame InTheWay(Frame f)
        {
            var o = new Sim.TypesFrame { doors = f.doors, cars = new List<Sim.FrameCars>() };
            if (f.glass != null)
            {
                o.glass = new Sim.Table<double?>();
                foreach (var g in f.glass) o.glass[g.Key] = g.Value;
            }
            if (f.cars != null)
                foreach (var c in f.cars)
                {
                    var car = new Sim.FrameCars { pos = V(c.pos), yaw = c.yaw, lights = c.lights, siren = c.siren, speed = c.speed ?? 0 };
                    if (c.rest != null)
                        foreach (var p in c.rest)
                            switch (p.Value.Type)
                            {
                                case JTokenType.Boolean: Sim.Js.SetField(car, p.Key, (bool)p.Value); break;
                                case JTokenType.Integer: case JTokenType.Float: Sim.Js.SetField(car, p.Key, (double)p.Value); break;
                            }
                    if (c.police is { } police) Sim.Js.SetField(car, "police", police);
                    if (c.ambulance is { } ambulance) Sim.Js.SetField(car, "ambulance", ambulance);
                    if (c.engine is { } engine) Sim.Js.SetField(car, "engine", engine);
                    o.cars.Add(car);
                }
            return o;
        }
        static V3 V(Sim.Vec3 v) => new V3(v.x, v.y, v.z);
        static Sim.Vec3 V(V3 v) => new Sim.Vec3 { x = v.x, y = v.y, z = v.z };
    }
}
