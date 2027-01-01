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
        public static Recording Copy(Sim.Recording r) => Json.Read<Recording>(Sim.Json.Write(r));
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

        public VideoCall Open(Recording r)
        {
            var film = Film(r);
            var incident = book.IncidentOf(r.incidentId);
            var place = book.LevelOf(r.levelId);
            // A site made on the spot (an on-view stop) comes with the recording.
            var site = film.site ?? (string.IsNullOrEmpty(r.siteId) ? null : place.sites?.Find(s => s.id == r.siteId));
            var level = Sim.SharedLevel.SiteLevel(place, site);
            // A call at dawn has a sky of its own, in its video too.
            if (Sim.SharedTimeOfDay.OwnSky(incident.env, incident.clock)) level = new Sim.Level(level) { env = incident.env };
            var call = new VideoCall
            {
                level = level, title = incident.title, intro = incident.intro, caption = incident.briefing.caption,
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
