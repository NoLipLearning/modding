// From packages/sim/src/dialogue/gestures.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Spoken : ICopy, ISpoken
    {
        public Spoken() { }
        public Spoken(Spoken o)
        {
            if (o == null) return;
            type = o.type;
            who = o.who;
            civ = o.civ;
            si = o.si;
            id = o.id;
            text = o.text;
            dur = o.dur;
            oi = o.oi;
        }
        public Spoken(ISpoken o)
        {
            if (o == null) return;
            type = o.type;
            who = o.who;
            civ = o.civ;
            si = o.si;
            id = o.id;
            text = o.text;
            dur = o.dur;
            oi = o.oi;
        }
        public object Copy() => new Spoken(this);
        string ISpoken.type { get => type; set => type = value; }
        string ISpoken.who { get => who; set => who = value; }
        string ISpoken.civ { get => civ; set => civ = value; }
        double? ISpoken.si { get => si; set => si = value; }
        string ISpoken.id { get => id; set => id = value; }
        string ISpoken.text { get => text; set => text = value; }
        double? ISpoken.dur { get => dur; set => dur = value; }
        double? ISpoken.oi { get => oi; set => oi = value; }
    }
    [OneOf(typeof(Spoken))]
    public interface ISpoken : ICopy
    {
        string type { get; set; }
        string who { get; set; }
        string civ { get; set; }
        double? si { get; set; }
        string id { get; set; }
        string text { get; set; }
        double? dur { get; set; }
        double? oi { get; set; }
    }

    public sealed partial class LineAct : ICopy, IBeatsShape, IOfficerBeatB, IActBeatB
    {
        public LineAct() { }
        public LineAct(LineAct o)
        {
            if (o == null) return;
            at = o.at;
            who = o.who;
            @do = o.@do;
            hands = o.hands;
            hand = o.hand;
            hold = o.hold;
            oi = o.oi;
        }
        public object Copy() => new LineAct(this);
        double IBeatsShape.at { get => at; set => at = value; }
        string IBeatsShape.who { get => who; set => who = value; }
        string IBeatsShape.@do { get => @do; set => @do = value; }
        double? IBeatsShape.hold { get => hold; set => hold = value; }
        string IOfficerBeatB.@do { get => @do; set => @do = value; }
        string IOfficerBeatB.hands { get => hands; set => hands = value; }
        string IActBeatB.@do { get => @do; set => @do = value; }
        string IActBeatB.face { get => default; set => Js.NoField("LineAct", "face"); }
        string IActBeatB.hand { get => hand; set => hand = value; }
        double? IActBeatB.hold { get => hold; set => hold = value; }
    }
}
