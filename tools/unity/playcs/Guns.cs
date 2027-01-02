// Every long gun on every kind of person, fired with the trigger as a player does ("long gun doesnt seem to do anything to anyone").
// dotnet run -c Release -- guns
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;

static partial class Program
{
    /// Somebody to use a tool on: where they are, what they are doing in one word, and how high to aim.
    sealed class Target { public World w; public Func<Vec3> at; public Func<string> state; public Func<string> lies = () => ""; public double high = 0.75; public string id; }

    static void Steps(World w, double secs) { for (var n = 0; n < secs * 30; n++) Tick(w, Idle(w)); }
    static void Tick(World w, PlayerInput p)
    {
        if (w.officers.Count == 1) WorldRules.Step(w, p);
        else WorldRules.StepAll(w, w.officers.Select((_, i) => i == 0 ? p : WorldRules.EmptyInput(w, i)).ToList());
    }
    static bool Until(World w, Func<bool> done, double secs) { for (var n = 0; n < secs * 30 && !done(); n++) Tick(w, Idle(w)); return done(); }

    /// One of every kind of person, out in the open.
    static Dictionary<string, Func<int, Target>> Everybody(PaidLeave.Replay.CallBook book)
    {
        World Made(string id, int seed, Action<WorldOpts> more = null)
        {
            var call = book.Incident(id);
            var o = new WorldOpts { seed = seed, driverMode = "comply", twists = "none", handsOn = true, time = "day" };
            more?.Invoke(o);
            return WorldRules.CreateWorld(book.Level(call.level), call, o);
        }
        string Body(World w, string id) => w.bodies != null && w.bodies.Keys().Contains(id) ? "down" : "up";
        Target Driver(int seed, string state)
        {
            var w = Made("drunk-disorderly", seed);
            Steps(w, 1);
            var d = w.driver;
            if (state != "standing") { DriverActions.SetState(w, state); d.stayKneel = state == "kneeling"; Steps(w, 0.1); }
            return new Target { w = w, id = "driver", at = () => d.pos, state = () => d.state + (d.ragdoll != null ? " limp" : ""), high = state is "prone" or "down" or "cuffed" ? 0.15 : state == "kneeling" ? 0.5 : 0.75 };
        }
        var all = new Dictionary<string, Func<int, Target>>();
        foreach (var s in new[] { "standing", "hands_up", "flee", "kneeling", "prone", "down", "cuffed" }) all["suspect, " + s] = seed => Driver(seed, s);
        all["bystander"] = seed =>
        {
            var w = Made("bar-fight", seed);
            Steps(w, 1);
            var c = w.civilians.First(x => x.state == "idle");
            return new Target { w = w, id = c.id, at = () => c.pos, state = () => c.state };
        };
        all["passer-by"] = seed =>
        {
            var w = Made("drunk-disorderly", seed, o => o.patrol = true);
            TrafficRules_Spawn(w);
            Steps(w, 1);
            var c = w.walkers[0];
            return new Target { w = w, id = "walker:0", at = () => c.pos, state = () => c.down == true ? "down" : "up" };
        };
        all["medic"] = seed =>
        {
            var w = Made("traffic-stop", seed);
            w.driver.exitAt = 0;
            Until(w, () => w.driver.state == "standing", 15);
            (w.driver.state, w.driver.wounded, w.driver.hp) = ("down", true, 70);
            Commands.IssueCommand(w, "ems");
            if (!Until(w, () => w.events.Exists(e => e.type == "emsArrived"), 120)) return null;
            Steps(w, 1);
            var m = w.ems.medics[0];
            return new Target { w = w, id = "medic:0", at = () => m.pos, state = () => m.down == true ? "down" : "up" };
        };
        all["partner"] = seed =>
        {
            var w = Made("drunk-disorderly", seed);
            WorldRules.AddOfficer(w, "B");
            var o = w.officers[1];
            (o.pos.x, o.pos.z) = (w.driver.pos.x + 2, w.driver.pos.z);
            Steps(w, 1);
            return new Target { w = w, id = "officer:1", at = () => o.pos, state = () => o.down != null ? "down" : o.alive ? "up" : "out" };
        };
        return all;
    }
    static void TrafficRules_Spawn(World w) => Traffic.SpawnAmbient(w, 0, 6);

    /// Puts the officer `far` metres away with a clear line to them. False: there is no such place.
    static bool Stand(Target c, double far)
    {
        var o = c.w.officers[0];
        for (var a = 0; a < 48; a++)
        {
            var (t, p) = (a / 48.0 * Math.PI * 2, c.at());
            o.pos = new Vec3 { x = p.x + Math.Sin(t) * far, y = 0, z = p.z + Math.Cos(t) * far };
            o.pos.y = SharedTerrain.HeightAt(c.w.level, o.pos.x, o.pos.z);
            o.crouch = false;
            var e = Player.EyeOf(o);
            var v = new Vec3 { x = p.x - e.x, y = p.y + c.high - e.y, z = p.z - e.z };
            var l = Math.Sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
            // Clear on both sides too: a round along the edge of a wall is a round into the wall.
            string Found(double side)
            {
                var from = new Vec3 { x = e.x + v.z / l * side, y = e.y, z = e.z - v.x / l * side };
                var h = Raycast.Raycast_(c.w, from, new Vec3 { x = v.x / l, y = v.y / l, z = v.z / l }, far + 3, new RaycastOpts { shooter = 0 });
                return h == null ? "" : h.kind == "civilian" ? ((RayHit)h).id : h.kind != "world" ? h.kind : side != 0 && h.dist > l - 0.6 ? "" : ((RayHit2)h).tag;
            }
            if (Found(0) == c.id && new[] { -0.3, 0.3 }.All(x => Found(x) is var f && (f == "" || f == c.id || Raycast.WalkerIndex(f) >= 0 || f == "driver" || f.StartsWith("medic")))) return true;
        }
        return false;
    }
    static PlayerInput Aimed(Target c, bool fire, double weapon)
    {
        var (o, p) = (c.w.officers[0], c.at());
        var e = Player.EyeOf(o);
        double dx = p.x - e.x, dz = p.z - e.z;
        var i = Idle(c.w);
        (i.yaw, i.pitch, i.weapon, i.aim, i.fire) = (Math.Atan2(-dx, -dz), Math.Atan2(p.y + c.high - e.y, Math.Sqrt(dx * dx + dz * dz)), weapon, true, fire);
        return i;
    }

    static int Guns(PaidLeave.Replay.CallBook book, string only)
    {
        Mayhem.On = Smash.On = Scuffle.On = true;
        int bad = 0, seeds = 4;
        // The marker over the scene must not lie over whoever is aimed at.
        PaidLeave.Front.WaypointSpot Mid(double off) => new PaidLeave.Front.WaypointSpot(PaidLeave.Front.Draw.W / 2 + off, PaidLeave.Front.Draw.H / 2, false);
        var clear = PaidLeave.Front.Waypoint.InTheWay(Mid(10), 4) && !PaidLeave.Front.Waypoint.InTheWay(Mid(10), 0) && !PaidLeave.Front.Waypoint.InTheWay(Mid(400), 4);
        Console.WriteLine($"{(clear ? "ok " : "BAD")} the marker stays out of the sights");
        if (!clear) bad++;
        foreach (var (name, make) in Everybody(book))
        {
            if (only != null && !name.Contains(only)) continue;
            foreach (var gun in LongGuns.LONG_GUNS)
                foreach (var far in new[] { 4.0, 12, 22 })
                {
                    int tried = 0, hits = 0, did = 0;
                    var says = new SortedDictionary<string, int>();
                    for (var seed = 1; seed <= seeds; seed++)
                    {
                        var c = make(seed);
                        if (c == null) continue;
                        var (w, o) = (c.w, c.w.officers[0]);
                        o.longGun = LongGuns.FreshGun(gun, w.equipment);
                        (o.weapon, o.aimBlend) = (4, 1);
                        if (!Stand(c, far)) continue;
                        Tick(w, Aimed(c, false, 4));
                        Stand(c, far);
                        for (var n = 0; n < 15; n++) { Stand(c, far); Tick(w, Aimed(c, false, 4)); }
                        if (!Stand(c, far)) continue;
                        tried++;
                        var (was, from, p0) = (c.state(), w.events.Count, new Vec3(c.at()));
                        Tick(w, Aimed(c, true, 4));
                        var shot = w.events.Skip(from).FirstOrDefault(e => e.type is "shot" or "beanbag");
                        var landed = shot != null && (shot.type == "beanbag" ? shot.hit is true || w.events.Skip(from).Any(e => e.type is "civilianHit" or "officerHit")
                            : new[] { shot }.Concat(shot.pellets?.Select(x => new SimEvent { hit = x.hit }) ?? Array.Empty<SimEvent>()).Any(e => e.hit is Hit { kind: "driver" or "civilian" or "officer" }));
                        if (landed) hits++;
                        for (var n = 0; n < (Environment.GetEnvironmentVariable("TELL") == null ? 45 : 200); n++) Tick(w, Aimed(c, false, 4));
                        if (Environment.GetEnvironmentVariable("TELL") != null)
                            foreach (var e in w.events.Skip(from)) Console.WriteLine($"   {e.t:0.00} {e.type} {e.zone} {(e.hit as Hit)?.kind} {(e.hit as Hit)?.tag} {(e.hit as Hit)?.zone} {(e.hit as Hit)?.p?.x:0.0},{(e.hit as Hit)?.p?.y:0.0},{(e.hit as Hit)?.p?.z:0.0} at {c.at().x:0.0},{c.at().z:0.0} from {o.pos.x:0.0},{o.pos.z:0.0} hp {e.hp} {e.text}");
                        var now = c.state();
                        // A round always leaves a wound and a jolt. A beanbag puts whoever stands on the ground; somebody already there is shoved and cries out (Views.Jolt and BagLands go by `id` and `dir`).
                        var fell = now != was || w.events.Skip(from).Any(e => e.type is "civilianHit" or "officerHit");
                        var lay = was.StartsWith("prone") || was.StartsWith("down") || was.StartsWith("cuffed");
                        if (landed && (gun != "beanbag" || fell || lay && shot.id == "driver" && shot.dir != null)) did++;
                        var say = $"{(shot == null ? "no shot" : landed ? "" : "missed, ")}{was}>{now}";
                        says[say] = says.GetValueOrDefault(say) + 1;
                    }
                    // Too far for a beanbag's or a pellet's aim some may miss; who is hit has to show it.
                    var ok = tried == 0 || hits > 0 && did == hits;
                    if (!ok) bad++;
                    Console.WriteLine($"{(tried == 0 ? "--  " : ok ? "ok  " : "BAD ")}{gun,-8} {far,2} m  {name,-20} {hits}/{tried} hit, {did} show it   {string.Join("; ", says.Select(x => $"{x.Key} x{x.Value}"))}");
                }
        }
        return bad;
    }
}
