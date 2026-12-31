// From packages/sim/src/net.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class MissionPick : ICopy
    {
        public MissionPick() { }
        public MissionPick(MissionPick o)
        {
            if (o == null) return;
            incidentId = o.incidentId;
            levelId = o.levelId;
            seed = o.seed;
            driverMode = o.driverMode;
            ragdoll = o.ragdoll;
            shift = o.shift;
            act = o.act;
            horde = o.horde;
        }
        public object Copy() => new MissionPick(this);
    }

    public sealed partial class MissionPickShift : ICopy
    {
        public MissionPickShift() { }
        public MissionPickShift(MissionPickShift o)
        {
            if (o == null) return;
            length = o.length;
            mods = o.mods;
            pursuitRun = o.pursuitRun;
            freeRoam = o.freeRoam;
        }
        public object Copy() => new MissionPickShift(this);
    }

    public sealed partial class RoomPlayer : ICopy
    {
        public RoomPlayer() { }
        public RoomPlayer(RoomPlayer o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            host = o.host;
            oi = o.oi;
        }
        public object Copy() => new RoomPlayer(this);
    }

    public sealed partial class WatchState : ICopy
    {
        public WatchState() { }
        public WatchState(WatchState o)
        {
            if (o == null) return;
            on = o.on;
            t = o.t;
            paused = o.paused;
            n = o.n;
            phase = o.phase;
            dispatch = o.dispatch;
            holdIndex = o.holdIndex;
            elapsed = o.elapsed;
            directorCam = o.directorCam;
            seekId = o.seekId;
        }
        public object Copy() => new WatchState(this);
    }

    public sealed partial class ServerMsg : ICopy
    {
        public ServerMsg() { }
        public ServerMsg(ServerMsg o)
        {
            if (o == null) return;
            t = o.t;
            code = o.code;
            you = o.you;
            players = o.players;
            playing = o.playing;
            mission = o.mission;
            snap = o.snap;
            shift = o.shift;
            names = o.names;
            tick = o.tick;
            inputs = o.inputs;
            acks = o.acks;
            joins = o.joins;
            away = o.away;
            back = o.back;
            hash = o.hash;
            text = o.text;
            from = o.from;
            data = o.data;
            at = o.at;
            load = o.load;
            mates = o.mates;
            state = o.state;
        }
        public object Copy() => new ServerMsg(this);
    }

    public sealed partial class ServerMsgMates : ICopy
    {
        public ServerMsgMates() { }
        public ServerMsgMates(ServerMsgMates o)
        {
            if (o == null) return;
            id = o.id;
            ms = o.ms;
        }
        public object Copy() => new ServerMsgMates(this);
    }

    public sealed partial class WireInput : ICopy
    {
        public WireInput() { }
        public WireInput(WireInput o)
        {
            if (o == null) return;
            mx = o.mx;
            mz = o.mz;
            y = o.y;
            p = o.p;
            s = o.s;
            c = o.c;
            a = o.a;
            f = o.f;
            w = o.w;
            r = o.r;
            fl = o.fl;
            cmd = o.cmd;
            ak = o.ak;
            fm = o.fm;
            i = o.i;
            aid = o.aid;
            cl = o.cl;
            ln = o.ln;
            pk = o.pk;
            this.k = o.k;
            ans = o.ans;
            sr = o.sr;
            crd = o.crd;
            tg = o.tg;
            bd = o.bd;
            sv = o.sv;
            jp = o.jp;
            q = o.q;
        }
        public object Copy() => new WireInput(this);
        public object this[string k]
        {
            get
            {
                switch (k)
                {
                    case "mx": return mx;
                    case "mz": return mz;
                    case "y": return y;
                    case "p": return p;
                    case "s": return s;
                    case "c": return c;
                    case "a": return a;
                    case "f": return f;
                    case "w": return w;
                    case "r": return r;
                    case "fl": return fl;
                    case "cmd": return cmd;
                    case "ak": return ak;
                    case "fm": return fm;
                    case "i": return i;
                    case "aid": return aid;
                    case "cl": return cl;
                    case "ln": return ln;
                    case "pk": return pk;
                    case "k": return this.k;
                    case "ans": return ans;
                    case "sr": return sr;
                    case "crd": return crd;
                    case "tg": return tg;
                    case "bd": return bd;
                    case "sv": return sv;
                    case "jp": return jp;
                    case "q": return q;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "mx": mx = (double?)value; break;
                    case "mz": mz = (double?)value; break;
                    case "y": y = (double)value; break;
                    case "p": p = (double)value; break;
                    case "s": s = (double?)value; break;
                    case "c": c = (double?)value; break;
                    case "a": a = (double?)value; break;
                    case "f": f = (double?)value; break;
                    case "w": w = (double?)value; break;
                    case "r": r = (double?)value; break;
                    case "fl": fl = (double?)value; break;
                    case "cmd": cmd = (string)value; break;
                    case "ak": ak = (string)value; break;
                    case "fm": fm = (double?)value; break;
                    case "i": i = (double?)value; break;
                    case "aid": aid = (double?)value; break;
                    case "cl": cl = (double?)value; break;
                    case "ln": ln = (double?)value; break;
                    case "pk": pk = (double?)value; break;
                    case "k": this.k = (double?)value; break;
                    case "ans": ans = (double?)value; break;
                    case "sr": sr = (double?)value; break;
                    case "crd": crd = (double?)value; break;
                    case "tg": tg = (string)value; break;
                    case "bd": bd = (double?)value; break;
                    case "sv": sv = (double?)value; break;
                    case "jp": jp = (double?)value; break;
                    case "q": q = (double?)value; break;
                    default: throw new Exception("no field " + k + " on WireInput");
                }
            }
        }
    }

    public sealed partial class ServerLoad : ICopy
    {
        public ServerLoad() { }
        public ServerLoad(ServerLoad o)
        {
            if (o == null) return;
            tickMs = o.tickMs;
            tickMaxMs = o.tickMaxMs;
            busy = o.busy;
            skipped = o.skipped;
            rooms = o.rooms;
        }
        public object Copy() => new ServerLoad(this);
    }
}
