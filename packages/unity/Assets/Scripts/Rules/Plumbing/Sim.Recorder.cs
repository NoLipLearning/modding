// From packages/sim/src/recorder.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Recording : ICopy, IHordeShape, IMoodCauseRec, IDogCutRec, IPartnerCutsRec
    {
        public Recording() { }
        public Recording(Recording o)
        {
            if (o == null) return;
            seed = o.seed;
            incidentId = o.incidentId;
            from = o.from;
            levelId = o.levelId;
            siteId = o.siteId;
            site = o.site;
            frames = o.frames;
            events = o.events;
            duration = o.duration;
            intent = o.intent;
            aided = o.aided;
            twists = o.twists;
            objectives = o.objectives;
            civilians = o.civilians;
            weapon = o.weapon;
            suspect = o.suspect;
            serious = o.serious;
            suspectSex = o.suspectSex;
            extraSexes = o.extraSexes;
            slump = o.slump;
            needsAid = o.needsAid;
            longGun = o.longGun;
            crashedInto = o.crashedInto;
            callKind = o.callKind;
            grading = o.grading;
            mods = o.mods;
            clock = o.clock;
            officers = o.officers;
            temper = o.temper;
            stop = o.stop;
            extras = o.extras;
        }
        public object Copy() => new Recording(this);
        List<IRecordingCivilians> IHordeShape.civilians { get => civilians; set => civilians = value; }
        string IMoodCauseRec.temper { get => temper; set => temper = value; }
        double IDogCutRec.seed { get => seed; set => seed = value; }
        List<SimEvent> IDogCutRec.events { get => events; set => events = value; }
        List<TypesFrame> IDogCutRec.frames { get => frames; set => frames = value; }
        double IDogCutRec.duration { get => duration; set => duration = value; }
        List<string> IPartnerCutsRec.officers { get => officers; set => officers = value; }
        List<SimEvent> IPartnerCutsRec.events { get => events; set => events = value; }
        List<TypesFrame> IPartnerCutsRec.frames { get => frames; set => frames = value; }
        double IPartnerCutsRec.duration { get => duration; set => duration = value; }
        List<IRecordingCivilians> IPartnerCutsRec.civilians { get => civilians; set => civilians = value; }
    }

    public sealed partial class RecordingObjectives : ICopy
    {
        public RecordingObjectives() { }
        public RecordingObjectives(RecordingObjectives o)
        {
            if (o == null) return;
            id = o.id;
            text = o.text;
            optional = o.optional;
        }
        public object Copy() => new RecordingObjectives(this);
    }

    public sealed partial class RecordingCivilians : ICopy, IRecordingCivilians
    {
        public RecordingCivilians() { }
        public RecordingCivilians(RecordingCivilians o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
        }
        public RecordingCivilians(IRecordingCivilians o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
        }
        public object Copy() => new RecordingCivilians(this);
        string IRecordingCivilians.id { get => id; set => id = value; }
        string IRecordingCivilians.name { get => name; set => name = value; }
    }
    [OneOf(typeof(RecordingCivilians))]
    public interface IRecordingCivilians : ICopy
    {
        string id { get; set; }
        string name { get; set; }
    }

    public sealed partial class RecordingStop : ICopy
    {
        public RecordingStop() { }
        public RecordingStop(RecordingStop o)
        {
            if (o == null) return;
            record = o.record;
            reason = o.reason;
            lied = o.lied;
            personality = o.personality;
        }
        public object Copy() => new RecordingStop(this);
    }

    public sealed partial class RecordingExtras : ICopy
    {
        public RecordingExtras() { }
        public RecordingExtras(RecordingExtras o)
        {
            if (o == null) return;
            label = o.label;
            intent = o.intent;
            state = o.state;
            escaped = o.escaped;
            dead = o.dead;
            look = o.look;
        }
        public object Copy() => new RecordingExtras(this);
    }

    public sealed partial class RecorderLook : ICopy, IRecorderLook
    {
        public RecorderLook() { }
        public RecorderLook(RecorderLook o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
        }
        public RecorderLook(IRecorderLook o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
        }
        public object Copy() => new RecorderLook(this);
        double IRecorderLook.skin { get => skin; set => skin = value; }
        double IRecorderLook.top { get => top; set => top = value; }
        double IRecorderLook.bottom { get => bottom; set => bottom = value; }
        double IRecorderLook.hair { get => hair; set => hair = value; }
    }
    [OneOf(typeof(RecorderLook))]
    public interface IRecorderLook : ICopy
    {
        double skin { get; set; }
        double top { get; set; }
        double bottom { get; set; }
        double hair { get; set; }
    }

    public sealed partial class FrameBudget : ICopy
    {
        public FrameBudget() { }
        public FrameBudget(FrameBudget o)
        {
            if (o == null) return;
            every = o.every;
            fullFor = o.fullFor;
            midGap = o.midGap;
            coarseAfter = o.coarseAfter;
            coarseGap = o.coarseGap;
            keyPad = o.keyPad;
            hordeKeep = o.hordeKeep;
        }
        public object Copy() => new FrameBudget(this);
    }

    public sealed partial class Shape16 : ICopy, IShape16
    {
        public Shape16() { }
        public Shape16(Shape16 o)
        {
            if (o == null) return;
            fingers = o.fingers;
        }
        public Shape16(IShape16 o)
        {
            if (o == null) return;
            fingers = o.fingers;
        }
        public object Copy() => new Shape16(this);
        List<string> IShape16.fingers { get => fingers; set => fingers = value; }
    }
    [OneOf(typeof(Shape16))]
    public interface IShape16 : ICopy
    {
        List<string> fingers { get; set; }
    }

    public sealed partial class BeforeHit : ICopy
    {
        public BeforeHit() { }
        public BeforeHit(BeforeHit o)
        {
            if (o == null) return;
            t = o.t;
            state = o.state;
        }
        public object Copy() => new BeforeHit(this);
    }
}
