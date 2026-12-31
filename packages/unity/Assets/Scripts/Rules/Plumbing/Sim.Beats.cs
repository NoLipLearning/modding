// From packages/sim/src/beats.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BeatInfoResult : ICopy, IBeatInfoResult
    {
        public BeatInfoResult() { }
        public BeatInfoResult(BeatInfoResult o)
        {
            if (o == null) return;
            secs = o.secs;
            hit = o.hit;
        }
        public BeatInfoResult(IBeatInfoResult o)
        {
            if (o == null) return;
            secs = o.secs;
            hit = o.hit;
        }
        public object Copy() => new BeatInfoResult(this);
        double IBeatInfoResult.secs { get => secs; set => secs = value; }
        double IBeatInfoResult.hit { get => hit; set => hit = value; }
    }
    [OneOf(typeof(BeatInfoResult))]
    public interface IBeatInfoResult : ICopy
    {
        double secs { get; set; }
        double hit { get; set; }
    }

    public sealed partial class Lay : ICopy
    {
        public Lay() { }
        public Lay(Lay o)
        {
            if (o == null) return;
            arms = o.arms;
            hand = o.hand;
            size = o.size;
            hold = o.hold;
        }
        public object Copy() => new Lay(this);
    }

    public sealed partial class Doing : ICopy
    {
        public Doing() { }
        public Doing(Doing o)
        {
            if (o == null) return;
            @do = o.@do;
            from = o.from;
            hand = o.hand;
            hold = o.hold;
        }
        public object Copy() => new Doing(this);
    }

    public sealed partial class LayGesturesHow : ICopy
    {
        public LayGesturesHow() { }
        public LayGesturesHow(LayGesturesHow o)
        {
            if (o == null) return;
            arms = o.arms;
            seed = o.seed;
            temper = o.temper;
        }
        public object Copy() => new LayGesturesHow(this);
    }

    public sealed partial class BeatsShape : ICopy, IBeatsShape
    {
        public BeatsShape() { }
        public BeatsShape(BeatsShape o)
        {
            if (o == null) return;
            at = o.at;
            who = o.who;
            @do = o.@do;
            hold = o.hold;
        }
        public BeatsShape(IBeatsShape o)
        {
            if (o == null) return;
            at = o.at;
            who = o.who;
            @do = o.@do;
            hold = o.hold;
        }
        public object Copy() => new BeatsShape(this);
        double IBeatsShape.at { get => at; set => at = value; }
        string IBeatsShape.who { get => who; set => who = value; }
        string IBeatsShape.@do { get => @do; set => @do = value; }
        double? IBeatsShape.hold { get => hold; set => hold = value; }
    }
    [OneOf(typeof(BeatsShape))]
    public interface IBeatsShape : ICopy
    {
        double at { get; set; }
        string who { get; set; }
        string @do { get; set; }
        double? hold { get; set; }
    }

    public sealed partial class OfficerBeatB : ICopy, IOfficerBeatB
    {
        public OfficerBeatB() { }
        public OfficerBeatB(OfficerBeatB o)
        {
            if (o == null) return;
            @do = o.@do;
            hands = o.hands;
        }
        public OfficerBeatB(IOfficerBeatB o)
        {
            if (o == null) return;
            @do = o.@do;
            hands = o.hands;
        }
        public object Copy() => new OfficerBeatB(this);
        string IOfficerBeatB.@do { get => @do; set => @do = value; }
        string IOfficerBeatB.hands { get => hands; set => hands = value; }
    }
    [OneOf(typeof(OfficerBeatB))]
    public interface IOfficerBeatB : ICopy
    {
        string @do { get; set; }
        string hands { get; set; }
    }
}
