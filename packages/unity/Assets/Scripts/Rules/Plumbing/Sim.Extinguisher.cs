// From packages/sim/src/extinguisher.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Extinguisher : ICopy
    {
        public Extinguisher() { }
        public Extinguisher(Extinguisher o)
        {
            if (o == null) return;
            near = o.near;
            range = o.range;
            cone = o.cone;
            holds = o.holds;
            every = o.every;
            cools = o.cools;
            face = o.face;
            spare = o.spare;
        }
        public object Copy() => new Extinguisher(this);
    }

    public sealed partial class ExtinguisherRulesExtinguisher : ICopy
    {
        public ExtinguisherRulesExtinguisher() { }
        public ExtinguisherRulesExtinguisher(ExtinguisherRulesExtinguisher o)
        {
            if (o == null) return;
            left = o.left;
            held = o.held;
            on = o.on;
            next = o.next;
            got = o.got;
        }
        public object Copy() => new ExtinguisherRulesExtinguisher(this);
    }

    public sealed partial class AlightP : ICopy, IAlightP
    {
        public AlightP() { }
        public AlightP(AlightP o)
        {
            if (o == null) return;
            stage = o.stage;
        }
        public AlightP(IAlightP o)
        {
            if (o == null) return;
            stage = o.stage;
        }
        public object Copy() => new AlightP(this);
        IAlightPStage IAlightP.stage { get => stage; set => stage = value; }
    }
    [OneOf(typeof(AlightP))]
    public interface IAlightP : ICopy
    {
        IAlightPStage stage { get; set; }
    }

    public sealed partial class AlightPStage : ICopy, IAlightPStage
    {
        public AlightPStage() { }
        public AlightPStage(AlightPStage o)
        {
            if (o == null) return;
            wear = o.wear;
        }
        public AlightPStage(IAlightPStage o)
        {
            if (o == null) return;
            wear = o.wear;
        }
        public object Copy() => new AlightPStage(this);
        List<string> IAlightPStage.wear { get => wear; set => wear = value; }
    }
    [OneOf(typeof(AlightPStage))]
    public interface IAlightPStage : ICopy
    {
        List<string> wear { get; set; }
    }

    public sealed partial class Shape13 : ICopy
    {
        public Shape13() { }
        public Shape13(Shape13 o)
        {
            if (o == null) return;
            move = o.move;
            yaw = o.yaw;
            pitch = o.pitch;
            sprint = o.sprint;
            crouchToggle = o.crouchToggle;
            aim = o.aim;
            fire = o.fire;
            reload = o.reload;
            flashlightToggle = o.flashlightToggle;
            command = o.command;
            ask = o.ask;
            spokenAsk = o.spokenAsk;
            firm = o.firm;
            interact = o.interact;
            aid = o.aid;
            clear = o.clear;
            lean = o.lean;
            peek = o.peek;
            kick = o.kick;
            answer = o.answer;
            siren = o.siren;
            carRadio = o.carRadio;
            notes = o.notes;
            skipStep = o.skipStep;
            bandage = o.bandage;
            shove = o.shove;
            jump = o.jump;
        }
        public Shape13(PlayerInput o)
        {
            if (o == null) return;
            move = o.move;
            yaw = o.yaw;
            pitch = o.pitch;
            sprint = o.sprint;
            crouchToggle = o.crouchToggle;
            aim = o.aim;
            fire = o.fire;
            reload = o.reload;
            flashlightToggle = o.flashlightToggle;
            command = o.command;
            ask = o.ask;
            spokenAsk = o.spokenAsk;
            firm = o.firm;
            interact = o.interact;
            aid = o.aid;
            clear = o.clear;
            lean = o.lean;
            peek = o.peek;
            kick = o.kick;
            answer = o.answer;
            siren = o.siren;
            carRadio = o.carRadio;
            notes = o.notes;
            skipStep = o.skipStep;
            bandage = o.bandage;
            shove = o.shove;
            jump = o.jump;
        }
        public object Copy() => new Shape13(this);
    }
}
