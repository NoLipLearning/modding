// From packages/sim/src/ragdoll/body.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class RagdollBodyShape : ICopy
    {
        public RagdollBodyShape() { }
        public RagdollBodyShape(RagdollBodyShape o)
        {
            if (o == null) return;
            head = o.head;
            neck = o.neck;
            pelvis = o.pelvis;
            shoulderL = o.shoulderL;
            elbowL = o.elbowL;
            handL = o.handL;
            shoulderR = o.shoulderR;
            elbowR = o.elbowR;
            handR = o.handR;
            hipL = o.hipL;
            kneeL = o.kneeL;
            footL = o.footL;
            hipR = o.hipR;
            kneeR = o.kneeR;
            footR = o.footR;
        }
        public object Copy() => new RagdollBodyShape(this);
    }

    public sealed partial class Flesh : ICopy
    {
        public Flesh() { }
        public Flesh(Flesh o)
        {
            if (o == null) return;
            a = o.a;
            b = o.b;
            wa = o.wa;
            wb = o.wb;
            r = o.r;
        }
        public object Copy() => new Flesh(this);
    }

    public sealed partial class Constraint : ICopy
    {
        public Constraint() { }
        public Constraint(Constraint o)
        {
            if (o == null) return;
            a = o.a;
            b = o.b;
            kind = o.kind;
            min = o.min;
            max = o.max;
            chain = o.chain;
            loosen = o.loosen;
            driveMin = o.driveMin;
        }
        public object Copy() => new Constraint(this);
    }

    public sealed partial class Ragdoll : ICopy
    {
        public Ragdoll() { }
        public Ragdoll(Ragdoll o)
        {
            if (o == null) return;
            pos = o.pos;
            prev = o.prev;
            rest = o.rest;
            @ref = o.@ref;
            style = o.style;
            stiffUntil = o.stiffUntil;
            sleeping = o.sleeping;
            calmTime = o.calmTime;
            handsBehind = o.handsBehind;
            drive = o.drive;
            limp = o.limp;
            tased = o.tased;
            brace = o.brace;
            settledOnce = o.settledOnce;
            piled = o.piled;
            pileTime = o.pileTime;
            behindFor = o.behindFor;
            stood = o.stood;
            onCar = o.onCar;
            draped = o.draped;
            thump = o.thump;
            late = o.late;
            lastTick = o.lastTick;
        }
        public object Copy() => new Ragdoll(this);
    }

    public sealed partial class RagdollDrive : ICopy
    {
        public RagdollDrive() { }
        public RagdollDrive(RagdollDrive o)
        {
            if (o == null) return;
            target = o.target;
            strength = o.strength;
        }
        public object Copy() => new RagdollDrive(this);
    }
}
