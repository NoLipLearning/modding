// From packages/sim/src/rookie.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Rookie : ICopy
    {
        public Rookie() { }
        public Rookie(Rookie o)
        {
            if (o == null) return;
            input = o.input;
            stuck = o.stuck;
            clock = o.clock;
        }
        public object Copy() => new Rookie(this);
    }

    public sealed partial class RookieStuck : ICopy
    {
        public RookieStuck() { }
        public RookieStuck(RookieStuck o)
        {
            if (o == null) return;
            t = o.t;
            x = o.x;
            z = o.z;
            what = o.what;
        }
        public object Copy() => new RookieStuck(this);
    }

    public sealed partial class Persona : ICopy
    {
        public Persona() { }
        public Persona(Persona o)
        {
            if (o == null) return;
            name = o.name;
            wps = o.wps;
            react = o.react;
            listenWps = o.listenWps;
            wander = o.wander;
        }
        public object Copy() => new Persona(this);
    }

    public sealed partial class Personas : ICopy
    {
        public Personas() { }
        public Personas(Personas o)
        {
            if (o == null) return;
            rookie = o.rookie;
            green = o.green;
            impatient = o.impatient;
            reader = o.reader;
        }
        public object Copy() => new Personas(this);
    }

    public sealed partial class RookieRulesShape : ICopy
    {
        public RookieRulesShape() { }
        public RookieRulesShape(RookieRulesShape o)
        {
            if (o == null) return;
            x0 = o.x0;
            z0 = o.z0;
            nx = o.nx;
            nz = o.nz;
            ok = o.ok;
        }
        public object Copy() => new RookieRulesShape(this);
    }
}
