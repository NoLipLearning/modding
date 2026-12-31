// From packages/sim/src/dialogue/expressions.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ExpressionBeat : ICopy, IExpressionBeat
    {
        public ExpressionBeat() { }
        public ExpressionBeat(ExpressionBeat o)
        {
            if (o == null) return;
            name = o.name;
            from = o.from;
            until = o.until;
            release = o.release;
            level = o.level;
            finish = o.finish;
            challenged = o.challenged;
            held = o.held;
            take = o.take;
        }
        public ExpressionBeat(IExpressionBeat o)
        {
            if (o == null) return;
            name = o.name;
            from = o.from;
            until = o.until;
            release = o.release;
            level = o.level;
            finish = o.finish;
            challenged = o.challenged;
            held = o.held;
            take = o.take;
        }
        public object Copy() => new ExpressionBeat(this);
        string IExpressionBeat.name { get => name; set => name = value; }
        double IExpressionBeat.from { get => from; set => from = value; }
        double IExpressionBeat.until { get => until; set => until = value; }
        double? IExpressionBeat.release { get => release; set => release = value; }
        double? IExpressionBeat.level { get => level; set => level = value; }
        string IExpressionBeat.finish { get => finish; set => finish = value; }
        bool? IExpressionBeat.challenged { get => challenged; set => challenged = value; }
        bool? IExpressionBeat.held { get => held; set => held = value; }
        string IExpressionBeat.take { get => take; set => take = value; }
    }
    [OneOf(typeof(ExpressionBeat))]
    public interface IExpressionBeat : ICopy
    {
        string name { get; set; }
        double from { get; set; }
        double until { get; set; }
        double? release { get; set; }
        double? level { get; set; }
        string finish { get; set; }
        bool? challenged { get; set; }
        bool? held { get; set; }
        string take { get; set; }
    }

    public sealed partial class ExpressionCue : ICopy, IExpressionBeat, IExpressionCue
    {
        public ExpressionCue() { }
        public ExpressionCue(ExpressionCue o)
        {
            if (o == null) return;
            name = o.name;
            from = o.from;
            until = o.until;
            release = o.release;
            level = o.level;
            finish = o.finish;
            challenged = o.challenged;
            held = o.held;
            take = o.take;
            previous = o.previous;
        }
        public ExpressionCue(IExpressionCue o)
        {
            if (o == null) return;
            name = o.name;
            from = o.from;
            until = o.until;
            release = o.release;
            level = o.level;
            finish = o.finish;
            challenged = o.challenged;
            held = o.held;
            take = o.take;
            previous = o.previous;
        }
        public ExpressionCue(IExpressionBeat o)
        {
            if (o == null) return;
            name = o.name;
            from = o.from;
            until = o.until;
            release = o.release;
            level = o.level;
            finish = o.finish;
            challenged = o.challenged;
            held = o.held;
            take = o.take;
        }
        public object Copy() => new ExpressionCue(this);
        string IExpressionBeat.name { get => name; set => name = value; }
        double IExpressionBeat.from { get => from; set => from = value; }
        double IExpressionBeat.until { get => until; set => until = value; }
        double? IExpressionBeat.release { get => release; set => release = value; }
        double? IExpressionBeat.level { get => level; set => level = value; }
        string IExpressionBeat.finish { get => finish; set => finish = value; }
        bool? IExpressionBeat.challenged { get => challenged; set => challenged = value; }
        bool? IExpressionBeat.held { get => held; set => held = value; }
        string IExpressionBeat.take { get => take; set => take = value; }
        string IExpressionCue.name { get => name; set => name = value; }
        double IExpressionCue.from { get => from; set => from = value; }
        double IExpressionCue.until { get => until; set => until = value; }
        double? IExpressionCue.release { get => release; set => release = value; }
        double? IExpressionCue.level { get => level; set => level = value; }
        string IExpressionCue.finish { get => finish; set => finish = value; }
        bool? IExpressionCue.challenged { get => challenged; set => challenged = value; }
        bool? IExpressionCue.held { get => held; set => held = value; }
        string IExpressionCue.take { get => take; set => take = value; }
        IExpressionBeat IExpressionCue.previous { get => previous; set => previous = value; }
    }
    [OneOf(typeof(ExpressionCue))]
    public interface IExpressionCue : ICopy, IExpressionBeat
    {
        new string name { get; set; }
        new double from { get; set; }
        new double until { get; set; }
        new double? release { get; set; }
        new double? level { get; set; }
        new string finish { get; set; }
        new bool? challenged { get; set; }
        new bool? held { get; set; }
        new string take { get; set; }
        IExpressionBeat previous { get; set; }
    }
}
