// From packages/director/src/plan.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Freeze : ICopy, IDraft
    {
        public Freeze() { }
        public Freeze(Freeze o)
        {
            if (o == null) return;
            t = o.t;
            hold = o.hold;
            target = o.target;
            si = o.si;
            color = o.color;
            label = o.label;
            text = o.text;
            orbit = o.orbit;
        }
        public Freeze(IDraft o)
        {
            if (o == null) return;
            t = o.t;
            target = o.target;
            si = o.si;
            color = o.color;
            label = o.label;
            text = o.text;
            orbit = o.orbit;
        }
        public object Copy() => new Freeze(this);
        string IDraft.label { get => label; set => label = value; }
        string IDraft.text { get => text; set => text = value; }
        string IDraft.color { get => color; set => color = value; }
        string IDraft.target { get => target; set => target = value; }
        double? IDraft.si { get => si; set => si = value; }
        double IDraft.t { get => t; set => t = value; }
        FreezeOrbit IDraft.orbit { get => orbit; set => orbit = value; }
    }

    public sealed partial class FreezeOrbit : ICopy
    {
        public FreezeOrbit() { }
        public FreezeOrbit(FreezeOrbit o)
        {
            if (o == null) return;
            dist = o.dist;
            shot = o.shot;
        }
        public object Copy() => new FreezeOrbit(this);
    }

    public sealed partial class Highlight : ICopy
    {
        public Highlight() { }
        public Highlight(Highlight o)
        {
            if (o == null) return;
            t = o.t;
            dur = o.dur;
            target = o.target;
            si = o.si;
            color = o.color;
            label = o.label;
        }
        public object Copy() => new Highlight(this);
        public Highlight Assign(IDripTag o)
        {
            if (o == null) return this;
            if (o.si != null) si = o.si;
            return this;
        }
    }

    public sealed partial class VideoPlan : ICopy
    {
        public VideoPlan() { }
        public VideoPlan(VideoPlan o)
        {
            if (o == null) return;
            duration = o.duration;
            dispatch = o.dispatch;
            highlights = o.highlights;
            markers = o.markers;
            chapters = o.chapters;
            skips = o.skips;
            pursuit = o.pursuit;
            slow = o.slow;
            dashCuts = o.dashCuts;
            secCuts = o.secCuts;
            camCuts = o.camCuts;
            dogCut = o.dogCut;
            intro = o.intro;
            freezes = o.freezes;
            voiceovers = o.voiceovers;
            windows = o.windows;
            summary = o.summary;
            press = o.press;
            news = o.news;
            outro = o.outro;
            shots = o.shots;
            clock = o.clock;
            clockJumps = o.clockJumps;
        }
        public object Copy() => new VideoPlan(this);
        public VideoPlan Assign(BuildTimelineResult o)
        {
            if (o == null) return this;
            markers = o.markers;
            chapters = o.chapters;
            return this;
        }
        public VideoPlan Assign(HighlightCutResult o)
        {
            if (o == null) return this;
            skips = o.skips;
            windows = o.windows;
            return this;
        }
    }

    public sealed partial class VideoPlanDispatch : ICopy
    {
        public VideoPlanDispatch() { }
        public VideoPlanDispatch(VideoPlanDispatch o)
        {
            if (o == null) return;
            lines = o.lines;
            hold = o.hold;
        }
        public object Copy() => new VideoPlanDispatch(this);
    }

    public sealed partial class VideoPlanIntro : ICopy
    {
        public VideoPlanIntro() { }
        public VideoPlanIntro(VideoPlanIntro o)
        {
            if (o == null) return;
            text = o.text;
            hold = o.hold;
        }
        public object Copy() => new VideoPlanIntro(this);
    }

    public sealed partial class VideoPlanVoiceovers : ICopy
    {
        public VideoPlanVoiceovers() { }
        public VideoPlanVoiceovers(VideoPlanVoiceovers o)
        {
            if (o == null) return;
            t = o.t;
            text = o.text;
        }
        public object Copy() => new VideoPlanVoiceovers(this);
    }

    public sealed partial class VideoPlanNews : ICopy
    {
        public VideoPlanNews() { }
        public VideoPlanNews(VideoPlanNews o)
        {
            if (o == null) return;
            paper = o.paper;
            headline = o.headline;
            sub = o.sub;
        }
        public object Copy() => new VideoPlanNews(this);
    }

    public sealed partial class VideoPlanShots : ICopy
    {
        public VideoPlanShots() { }
        public VideoPlanShots(VideoPlanShots o)
        {
            if (o == null) return;
            t = o.t;
            by = o.by;
        }
        public object Copy() => new VideoPlanShots(this);
    }

    public sealed partial class VideoPlanClockJumps : ICopy
    {
        public VideoPlanClockJumps() { }
        public VideoPlanClockJumps(VideoPlanClockJumps o)
        {
            if (o == null) return;
            t = o.t;
            clock = o.clock;
        }
        public object Copy() => new VideoPlanClockJumps(this);
    }

    public sealed partial class Draft : ICopy, IDraft
    {
        public Draft() { }
        public Draft(Draft o)
        {
            if (o == null) return;
            label = o.label;
            text = o.text;
            color = o.color;
            target = o.target;
            si = o.si;
            t = o.t;
            orbit = o.orbit;
        }
        public Draft(IDraft o)
        {
            if (o == null) return;
            label = o.label;
            text = o.text;
            color = o.color;
            target = o.target;
            si = o.si;
            t = o.t;
            orbit = o.orbit;
        }
        public object Copy() => new Draft(this);
        public Draft Assign(IDripTag o)
        {
            if (o == null) return this;
            if (o.si != null) si = o.si;
            return this;
        }
        public Draft Assign(IDraft o)
        {
            if (o == null) return this;
            label = o.label;
            text = o.text;
            color = o.color;
            target = o.target;
            if (o.si != null) si = o.si;
            t = o.t;
            if (o.orbit != null) orbit = o.orbit;
            return this;
        }
        string IDraft.label { get => label; set => label = value; }
        string IDraft.text { get => text; set => text = value; }
        string IDraft.color { get => color; set => color = value; }
        string IDraft.target { get => target; set => target = value; }
        double? IDraft.si { get => si; set => si = value; }
        double IDraft.t { get => t; set => t = value; }
        FreezeOrbit IDraft.orbit { get => orbit; set => orbit = value; }
    }
    [OneOf(typeof(Draft))]
    public interface IDraft : ICopy
    {
        string label { get; set; }
        string text { get; set; }
        string color { get; set; }
        string target { get; set; }
        double? si { get; set; }
        double t { get; set; }
        FreezeOrbit orbit { get; set; }
    }

    public sealed partial class BuildAdaptivePlanOpts : ICopy
    {
        public BuildAdaptivePlanOpts() { }
        public BuildAdaptivePlanOpts(BuildAdaptivePlanOpts o)
        {
            if (o == null) return;
            avoid = o.avoid;
            level = o.level;
        }
        public object Copy() => new BuildAdaptivePlanOpts(this);
    }

    public sealed partial class FirstSeenE : ICopy, IFirstSeenE
    {
        public FirstSeenE() { }
        public FirstSeenE(FirstSeenE o)
        {
            if (o == null) return;
            t = o.t;
            si = o.si;
        }
        public FirstSeenE(IFirstSeenE o)
        {
            if (o == null) return;
            t = o.t;
            si = o.si;
        }
        public object Copy() => new FirstSeenE(this);
        double IFirstSeenE.t { get => t; set => t = value; }
        double? IFirstSeenE.si { get => si; set => si = value; }
    }
    [OneOf(typeof(FirstSeenE))]
    public interface IFirstSeenE : ICopy
    {
        double t { get; set; }
        double? si { get; set; }
    }

    public sealed partial class HighlightCutResult : ICopy
    {
        public HighlightCutResult() { }
        public HighlightCutResult(HighlightCutResult o)
        {
            if (o == null) return;
            windows = o.windows;
            skips = o.skips;
        }
        public object Copy() => new HighlightCutResult(this);
    }
}
