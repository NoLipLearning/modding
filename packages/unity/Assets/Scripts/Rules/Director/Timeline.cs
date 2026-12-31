// From packages/director/src/timeline.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Marker
    {
        public double t;
        public string kind;
        public string label;
    }

    public sealed partial class Chapter
    {
        public string name;
        public double t;
    }

    public sealed partial class BuildTimelineResult
    {
        public List<Marker> markers;
        public List<Chapter> chapters;
    }

    public static class DirectorTimeline
    {
        internal static readonly JsSet<string> ESCALATION = new JsSet<string>(new List<string> {
            "reach",
            "reveal",
            "shot",
            "taser",
            "beanbag",
            "flee",
            "stab",
            "aggression",
            "takedown",
        });

        internal static readonly JsSet<string> RESOLUTION = new JsSet<string>(new List<string> {
            "cuffed",
            "secured",
            "aid",
            "down",
            "escaped",
            "officerDown",
            "end",
        });

        internal static Marker Marker(SimEvent e)
        {
            switch (e.type)
            {
                case "cmd":
                    return e.group == "radio"
                        ? null
                        : new Marker { t = e.t, kind = "command", label = $"Command: {e.text}" };
                case "caught":
                    return new Marker {
                        t = e.t,
                        kind = "command",
                        label = $"Caught lying: {e.label.ToLowerInvariant()}",
                    };
                case "revived":
                    return new Marker { t = e.t, kind = "aid", label = "Narcan: he comes to" };
                case "reach":
                    return new Marker { t = e.t, kind = "reveal", label = "Reaches" };
                case "reveal":
                    return new Marker {
                        t = e.t,
                        kind = "reveal",
                        label = $"Reveals {(e.item == "phone" ? "an object" : $"a {e.item}")}",
                    };
                case "shot":
                    return new Marker {
                        t = e.t,
                        kind = "shot",
                        label = Js.Same(e.by, "officer") ? "Officer fires" : "Suspect fires",
                    };
                case "taser":
                    return new Marker { t = e.t, kind = "force", label = "Taser" };
                case "beanbag":
                    return new Marker {
                        t = e.t,
                        kind = "force",
                        label = e.down == true ? "Beanbag knock-down" : "Beanbag round",
                    };
                case "takedown":
                    return e.ok == true ? new Marker { t = e.t, kind = "force", label = "Takedown" } : null;
                case "stab":
                    return Js.Truthy(e.hit) ? new Marker { t = e.t, kind = "force", label = "Stabbing attack" } : null;
                case "aid":
                    return new Marker { t = e.t, kind = "aid", label = "First aid" };
                case "emsArrived":
                    return new Marker { t = e.t, kind = "aid", label = "Ambulance on scene" };
                case "emsTransport":
                    return new Marker { t = e.t, kind = "aid", label = "Taken to hospital" };
                case "emsBoom":
                    return new Marker { t = e.t, kind = "aid", label = "Ambulance explodes" };
                case "camOff":
                    return new Marker { t = e.t, kind = "camOff", label = "Camera off" };
                default:
                    return null;
            }
        }

        /// <summary>Scrub-bar markers and chapters, derived from the recorded events only.</summary>
        /// <summary>`seen`: events to mark at another moment than they happened, or not at all (null): a weapon nobody saw yet.</summary>
        public static BuildTimelineResult BuildTimeline(Recording rec, JsMap<SimEvent, SimEvent> seen = null)
        {
            seen ??= new JsMap<SimEvent, SimEvent>();
            var ev = rec.events;
            var markers = new List<Marker>();
            var marks = ev.FlatMap(
                e => seen.Has(e)
                    ? (seen.Get(e) != null ? new List<SimEvent> { seen.Get(e) } : new List<SimEvent>())
                    : new List<SimEvent> { e }
            ).SortJs((a, b) => a.t - b.t);
            foreach (var e in marks.Each())
            {
                var m = Marker(e);
                var prev = markers.At(markers.Count - 1);
                if (m != null && !(prev != null && prev.kind == m.kind && prev.label == m.label && m.t - prev.t < 0.6))
                    markers.Add(m);
            }
            double? FirstOf(Func<SimEvent, bool> pred, double after = 0) => ev.Find(e => e.t >= after && pred(e))?.t;
            var arrival = FirstOf(e => e.type == "carExit" || e.type == "door");
            var contact = FirstOf(
                e => e.type == "cmd"
                && e.group != "radio"
                || e.type == "ask"
                || e.type == "speak"
                && !Js.Same(e.who, "dispatch")
                || e.type == "exit"
            );
            var escalation = FirstOf(e => ESCALATION.Has(e.type));
            var resolution = FirstOf(e => RESOLUTION.Has(e.type), escalation ?? 0);
            var raw = new List<(string, double?)> {
                ("Dispatch", 0d),
                ("Arrival", arrival),
                ("Contact", contact),
                ("Escalation", escalation),
                ("Resolution", resolution),
            };
            var chapters = new List<Chapter>();
            foreach (var (name, t) in raw)
            {
                if (t == null || t.Value > rec.duration) continue;
                var last = chapters.At(chapters.Count - 1);
                if (last == null || t.Value > last.t + 1) chapters.Add(new Chapter { name = name, t = t.Value });
            }
            return new BuildTimelineResult { markers = markers, chapters = chapters };
        }

        /// <summary>The chapter playing at time t.</summary>
        public static double ChapterAt(List<Chapter> chapters, double t) =>
            chapters.Reduce(0d, (k, c, i) => c.t <= t ? i : k);
    }
}
