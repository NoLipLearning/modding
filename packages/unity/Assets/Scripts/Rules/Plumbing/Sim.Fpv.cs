// From packages/sim/src/fpv.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Runner : ICopy
    {
        public Runner() { }
        public Runner(Runner o)
        {
            if (o == null) return;
            mode = o.mode;
            v = o.v;
            last = o.last;
            net = o.net;
            pulls = o.pulls;
            fit = o.fit;
            at = o.at;
            until = o.until;
            bag = o.bag;
            safe = o.safe;
            spokeAt = o.spokeAt;
            goal = o.goal;
            panic = o.panic;
            used = o.used;
            @out = o.@out;
        }
        public object Copy() => new Runner(this);
    }

    public sealed partial class Flight : ICopy, IFlight
    {
        public Flight() { }
        public Flight(Flight o)
        {
            if (o == null) return;
            pos = o.pos;
            vel = o.vel;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            spareAt = o.spareAt;
            swipes = o.swipes;
            close = o.close;
            bumpAt = o.bumpAt;
            ammo = o.ammo;
            shotAt = o.shotAt;
            fireHeld = o.fireHeld;
            combo = o.combo;
            best = o.best;
        }
        public Flight(IFlight o)
        {
            if (o == null) return;
            pos = o.pos;
            vel = o.vel;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            spareAt = o.spareAt;
            swipes = o.swipes;
            close = o.close;
            bumpAt = o.bumpAt;
            ammo = o.ammo;
            shotAt = o.shotAt;
            fireHeld = o.fireHeld;
            combo = o.combo;
            best = o.best;
        }
        public object Copy() => new Flight(this);
        Vec3 IFlight.pos { get => pos; set => pos = value; }
        Vec3 IFlight.vel { get => vel; set => vel = value; }
        double IFlight.yaw { get => yaw; set => yaw = value; }
        double IFlight.pitch { get => pitch; set => pitch = value; }
        double IFlight.roll { get => roll; set => roll = value; }
        FpvTilt IFlight.tilt { get => tilt; set => tilt = value; }
        double IFlight.throttle { get => throttle; set => throttle = value; }
        double IFlight.snow { get => snow; set => snow = value; }
        double IFlight.spareAt { get => spareAt; set => spareAt = value; }
        double IFlight.swipes { get => swipes; set => swipes = value; }
        FpvClose IFlight.close { get => close; set => close = value; }
        double IFlight.bumpAt { get => bumpAt; set => bumpAt = value; }
        double IFlight.ammo { get => ammo; set => ammo = value; }
        double IFlight.shotAt { get => shotAt; set => shotAt = value; }
        bool IFlight.fireHeld { get => fireHeld; set => fireHeld = value; }
        double IFlight.combo { get => combo; set => combo = value; }
        double IFlight.best { get => best; set => best = value; }
        object IFlight.this[string k] { get => (object)this.GetField(k); set => this.SetField(k, value); }
        public object this[string k]
        {
            get
            {
                switch (k)
                {
                    case "pos": return pos;
                    case "vel": return vel;
                    case "yaw": return yaw;
                    case "pitch": return pitch;
                    case "roll": return roll;
                    case "tilt": return tilt;
                    case "throttle": return throttle;
                    case "snow": return snow;
                    case "spareAt": return spareAt;
                    case "swipes": return swipes;
                    case "close": return close;
                    case "bumpAt": return bumpAt;
                    case "ammo": return ammo;
                    case "shotAt": return shotAt;
                    case "fireHeld": return fireHeld;
                    case "combo": return combo;
                    case "best": return best;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "pos": pos = (Vec3)value; break;
                    case "vel": vel = (Vec3)value; break;
                    case "yaw": yaw = (double)value; break;
                    case "pitch": pitch = (double)value; break;
                    case "roll": roll = (double)value; break;
                    case "tilt": tilt = (FpvTilt)value; break;
                    case "throttle": throttle = (double)value; break;
                    case "snow": snow = (double)value; break;
                    case "spareAt": spareAt = (double)value; break;
                    case "swipes": swipes = (double)value; break;
                    case "close": close = (FpvClose)value; break;
                    case "bumpAt": bumpAt = (double)value; break;
                    case "ammo": ammo = (double)value; break;
                    case "shotAt": shotAt = (double)value; break;
                    case "fireHeld": fireHeld = (bool)value; break;
                    case "combo": combo = (double)value; break;
                    case "best": best = (double)value; break;
                    default: throw new Exception("no field " + k + " on Flight");
                }
            }
        }
    }
    [OneOf(typeof(Flight))]
    public interface IFlight : ICopy
    {
        Vec3 pos { get; set; }
        Vec3 vel { get; set; }
        double yaw { get; set; }
        double pitch { get; set; }
        double roll { get; set; }
        FpvTilt tilt { get; set; }
        double throttle { get; set; }
        double snow { get; set; }
        double spareAt { get; set; }
        double swipes { get; set; }
        FpvClose close { get; set; }
        double bumpAt { get; set; }
        double ammo { get; set; }
        double shotAt { get; set; }
        bool fireHeld { get; set; }
        double combo { get; set; }
        double best { get; set; }
        object this[string k] { get; set; }
    }

    public sealed partial class FpvTilt : ICopy
    {
        public FpvTilt() { }
        public FpvTilt(FpvTilt o)
        {
            if (o == null) return;
            f = o.f;
            r = o.r;
        }
        public object Copy() => new FpvTilt(this);
    }

    public sealed partial class FpvClose : ICopy
    {
        public FpvClose() { }
        public FpvClose(FpvClose o)
        {
            if (o == null) return;
            at = o.at;
            d = o.d;
            si = o.si;
            items = o.items;
            both = o.both;
        }
        public object Copy() => new FpvClose(this);
    }

    public sealed partial class Fpv : ICopy, IFlight, IRollF
    {
        public Fpv() { }
        public Fpv(Fpv o)
        {
            if (o == null) return;
            pos = o.pos;
            vel = o.vel;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            spareAt = o.spareAt;
            swipes = o.swipes;
            close = o.close;
            bumpAt = o.bumpAt;
            ammo = o.ammo;
            shotAt = o.shotAt;
            fireHeld = o.fireHeld;
            combo = o.combo;
            best = o.best;
            phase = o.phase;
            at = o.at;
            wing = o.wing;
            battery = o.battery;
            lost = o.lost;
            dice = o.dice;
            runners = o.runners;
            full = o.full;
            apart = o.apart;
            apartAt = o.apartAt;
            told = o.told;
            nets = o.nets;
            shed = o.shed;
            caught = o.caught;
            score = o.score;
            held = o.held;
            skip = o.skip;
            why = o.why;
            gag = o.gag;
            parted = o.parted;
            answer = o.answer;
        }
        public Fpv(IFlight o)
        {
            if (o == null) return;
            pos = o.pos;
            vel = o.vel;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            spareAt = o.spareAt;
            swipes = o.swipes;
            close = o.close;
            bumpAt = o.bumpAt;
            ammo = o.ammo;
            shotAt = o.shotAt;
            fireHeld = o.fireHeld;
            combo = o.combo;
            best = o.best;
        }
        public object Copy() => new Fpv(this);
        public Fpv Assign(IFlight o)
        {
            if (o == null) return this;
            pos = o.pos;
            vel = o.vel;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            spareAt = o.spareAt;
            swipes = o.swipes;
            close = o.close;
            bumpAt = o.bumpAt;
            ammo = o.ammo;
            shotAt = o.shotAt;
            fireHeld = o.fireHeld;
            combo = o.combo;
            best = o.best;
            return this;
        }
        Vec3 IFlight.pos { get => pos; set => pos = value; }
        Vec3 IFlight.vel { get => vel; set => vel = value; }
        double IFlight.yaw { get => yaw; set => yaw = value; }
        double IFlight.pitch { get => pitch; set => pitch = value; }
        double IFlight.roll { get => roll; set => roll = value; }
        FpvTilt IFlight.tilt { get => tilt; set => tilt = value; }
        double IFlight.throttle { get => throttle; set => throttle = value; }
        double IFlight.snow { get => snow; set => snow = value; }
        double IFlight.spareAt { get => spareAt; set => spareAt = value; }
        double IFlight.swipes { get => swipes; set => swipes = value; }
        FpvClose IFlight.close { get => close; set => close = value; }
        double IFlight.bumpAt { get => bumpAt; set => bumpAt = value; }
        double IFlight.ammo { get => ammo; set => ammo = value; }
        double IFlight.shotAt { get => shotAt; set => shotAt = value; }
        bool IFlight.fireHeld { get => fireHeld; set => fireHeld = value; }
        double IFlight.combo { get => combo; set => combo = value; }
        double IFlight.best { get => best; set => best = value; }
        object IFlight.this[string k] { get => (object)this.GetField(k); set => this.SetField(k, value); }
        double IRollF.dice { get => dice; set => dice = value; }
    }

    public sealed partial class FpvShed : ICopy
    {
        public FpvShed() { }
        public FpvShed(FpvShed o)
        {
            if (o == null) return;
            at = o.at;
            until = o.until;
            from = o.from;
            by = o.by;
            on = o.on;
            to = o.to;
        }
        public object Copy() => new FpvShed(this);
    }

    public sealed partial class FpvAnswer : ICopy
    {
        public FpvAnswer() { }
        public FpvAnswer(FpvAnswer o)
        {
            if (o == null) return;
            at = o.at;
            i = o.i;
            kind = o.kind;
        }
        public object Copy() => new FpvAnswer(this);
    }

    public sealed partial class Crew2 : ICopy
    {
        public Crew2() { }
        public Crew2(Crew2 o)
        {
            if (o == null) return;
            loot = o.loot;
            pace = o.pace;
            swat = o.swat;
            first = o.first;
            apart = o.apart;
            together = o.together;
        }
        public object Copy() => new Crew2(this);
    }

    public sealed partial class SwipeHit : ICopy
    {
        public SwipeHit() { }
        public SwipeHit(SwipeHit o)
        {
            if (o == null) return;
            i = o.i;
            dist = o.dist;
            speed = o.speed;
        }
        public object Copy() => new SwipeHit(this);
    }

    public sealed partial class RunnerMove : ICopy
    {
        public RunnerMove() { }
        public RunnerMove(RunnerMove o)
        {
            if (o == null) return;
            pose = o.pose;
            yaw = o.yaw;
            rate = o.rate;
            turn = o.turn;
        }
        public object Copy() => new RunnerMove(this);
    }

    public sealed partial class FlightFrame : ICopy, IFlightFrame
    {
        public FlightFrame() { }
        public FlightFrame(FlightFrame o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            speed = o.speed;
            swipes = o.swipes;
            dead = o.dead;
            close = o.close;
            ammo = o.ammo;
            combo = o.combo;
            best = o.best;
            off = o.off;
        }
        public FlightFrame(IFlightFrame o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            speed = o.speed;
            swipes = o.swipes;
            dead = o.dead;
            close = o.close;
            ammo = o.ammo;
            combo = o.combo;
            best = o.best;
            off = o.off;
        }
        public object Copy() => new FlightFrame(this);
        Vec3 IFlightFrame.pos { get => pos; set => pos = value; }
        double IFlightFrame.yaw { get => yaw; set => yaw = value; }
        double IFlightFrame.pitch { get => pitch; set => pitch = value; }
        double IFlightFrame.roll { get => roll; set => roll = value; }
        List<double> IFlightFrame.tilt { get => tilt; set => tilt = value; }
        double IFlightFrame.throttle { get => throttle; set => throttle = value; }
        double IFlightFrame.snow { get => snow; set => snow = value; }
        double IFlightFrame.speed { get => speed; set => speed = value; }
        double IFlightFrame.swipes { get => swipes; set => swipes = value; }
        bool? IFlightFrame.dead { get => dead; set => dead = value; }
        FpvFrameClose IFlightFrame.close { get => close; set => close = value; }
        double IFlightFrame.ammo { get => ammo; set => ammo = value; }
        double IFlightFrame.combo { get => combo; set => combo = value; }
        double IFlightFrame.best { get => best; set => best = value; }
        bool? IFlightFrame.off { get => off; set => off = value; }
    }
    [OneOf(typeof(FlightFrame))]
    public interface IFlightFrame : ICopy
    {
        Vec3 pos { get; set; }
        double yaw { get; set; }
        double pitch { get; set; }
        double roll { get; set; }
        List<double> tilt { get; set; }
        double throttle { get; set; }
        double snow { get; set; }
        double speed { get; set; }
        double swipes { get; set; }
        bool? dead { get; set; }
        FpvFrameClose close { get; set; }
        double ammo { get; set; }
        double combo { get; set; }
        double best { get; set; }
        bool? off { get; set; }
    }

    public sealed partial class FpvFrameClose : ICopy
    {
        public FpvFrameClose() { }
        public FpvFrameClose(FpvFrameClose o)
        {
            if (o == null) return;
            at = o.at;
            d = o.d;
            items = o.items;
            both = o.both;
        }
        public object Copy() => new FpvFrameClose(this);
    }

    public sealed partial class FpvFrame : ICopy, IFlightFrame
    {
        public FpvFrame() { }
        public FpvFrame(FpvFrame o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            speed = o.speed;
            swipes = o.swipes;
            dead = o.dead;
            close = o.close;
            ammo = o.ammo;
            combo = o.combo;
            best = o.best;
            off = o.off;
            phase = o.phase;
            at = o.at;
            wing = o.wing;
            battery = o.battery;
            lost = o.lost;
            left = o.left;
            bags = o.bags;
            every = o.every;
            full = o.full;
            why = o.why;
            apart = o.apart;
            score = o.score;
            caught = o.caught;
            nets = o.nets;
            netted = o.netted;
            shed = o.shed;
        }
        public FpvFrame(IFlightFrame o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            speed = o.speed;
            swipes = o.swipes;
            dead = o.dead;
            close = o.close;
            ammo = o.ammo;
            combo = o.combo;
            best = o.best;
            off = o.off;
        }
        public FpvFrame(Shape16 o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            speed = o.speed;
            swipes = o.swipes;
            ammo = o.ammo;
            combo = o.combo;
            best = o.best;
            phase = o.phase;
            at = o.at;
            wing = o.wing;
            battery = o.battery;
            lost = o.lost;
            left = o.left;
            bags = o.bags;
            every = o.every;
            full = o.full;
            why = o.why;
            apart = o.apart;
            score = o.score;
            caught = o.caught;
            nets = o.nets;
            netted = o.netted;
            shed = o.shed;
        }
        public object Copy() => new FpvFrame(this);
        public FpvFrame Assign(IFlightFrame o)
        {
            if (o == null) return this;
            pos = o.pos;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            speed = o.speed;
            swipes = o.swipes;
            if (o.dead != null) dead = o.dead;
            if (o.close != null) close = o.close;
            ammo = o.ammo;
            combo = o.combo;
            best = o.best;
            if (o.off != null) off = o.off;
            return this;
        }
        Vec3 IFlightFrame.pos { get => pos; set => pos = value; }
        double IFlightFrame.yaw { get => yaw; set => yaw = value; }
        double IFlightFrame.pitch { get => pitch; set => pitch = value; }
        double IFlightFrame.roll { get => roll; set => roll = value; }
        List<double> IFlightFrame.tilt { get => tilt; set => tilt = value; }
        double IFlightFrame.throttle { get => throttle; set => throttle = value; }
        double IFlightFrame.snow { get => snow; set => snow = value; }
        double IFlightFrame.speed { get => speed; set => speed = value; }
        double IFlightFrame.swipes { get => swipes; set => swipes = value; }
        bool? IFlightFrame.dead { get => dead; set => dead = value; }
        FpvFrameClose IFlightFrame.close { get => close; set => close = value; }
        double IFlightFrame.ammo { get => ammo; set => ammo = value; }
        double IFlightFrame.combo { get => combo; set => combo = value; }
        double IFlightFrame.best { get => best; set => best = value; }
        bool? IFlightFrame.off { get => off; set => off = value; }
    }

    public sealed partial class FpvFrameNets : ICopy
    {
        public FpvFrameNets() { }
        public FpvFrameNets(FpvFrameNets o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pitch = o.pitch;
            open = o.open;
        }
        public object Copy() => new FpvFrameNets(this);
    }

    public sealed partial class FpvFrameNetted : ICopy
    {
        public FpvFrameNetted() { }
        public FpvFrameNetted(FpvFrameNetted o)
        {
            if (o == null) return;
            si = o.si;
            at = o.at;
            by = o.by;
            up = o.up;
        }
        public object Copy() => new FpvFrameNetted(this);
        public FpvFrameNetted Assign(FpvFrameNetted o)
        {
            if (o == null) return this;
            si = o.si;
            at = o.at;
            if (o.by != null) by = o.by;
            if (o.up != null) up = o.up;
            return this;
        }
    }

    public sealed partial class FpvFrameShed : ICopy
    {
        public FpvFrameShed() { }
        public FpvFrameShed(FpvFrameShed o)
        {
            if (o == null) return;
            at = o.at;
            from = o.from;
            by = o.by;
            on = o.on;
            to = o.to;
        }
        public object Copy() => new FpvFrameShed(this);
    }

    public sealed partial class Shape16 : ICopy
    {
        public Shape16() { }
        public Shape16(Shape16 o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            speed = o.speed;
            swipes = o.swipes;
            ammo = o.ammo;
            combo = o.combo;
            best = o.best;
            phase = o.phase;
            at = o.at;
            wing = o.wing;
            battery = o.battery;
            lost = o.lost;
            left = o.left;
            bags = o.bags;
            every = o.every;
            full = o.full;
            why = o.why;
            apart = o.apart;
            score = o.score;
            caught = o.caught;
            nets = o.nets;
            netted = o.netted;
            shed = o.shed;
        }
        public Shape16(FpvFrame o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pitch = o.pitch;
            roll = o.roll;
            tilt = o.tilt;
            throttle = o.throttle;
            snow = o.snow;
            speed = o.speed;
            swipes = o.swipes;
            ammo = o.ammo;
            combo = o.combo;
            best = o.best;
            phase = o.phase;
            at = o.at;
            wing = o.wing;
            battery = o.battery;
            lost = o.lost;
            left = o.left;
            bags = o.bags;
            every = o.every;
            full = o.full;
            why = o.why;
            apart = o.apart;
            score = o.score;
            caught = o.caught;
            nets = o.nets;
            netted = o.netted;
            shed = o.shed;
        }
        public object Copy() => new Shape16(this);
    }
}
