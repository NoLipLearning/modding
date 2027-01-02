using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.Front;
using Sim = PaidLeave.Sim;

/// "whats the point of stopping people if i cant do anything else but let them go" (Eric, Jan 2, #711).
static partial class Sweep
{
    static void Street(Kit k)
    {
        var app = k.App;
        app.Menus.ToMenu();
        Doc.ById("roamBtn").Click(); Clock.Settle(); k.Turn(0.5, null);
        var shift = app.Play.Shift;
        Sim.World W() => app.Play.World;
        k.Want(shift?.opts.freeRoam == true, "free roam starts");
        if (shift == null) return;
        shift.nextCallAt = 1e9;
        PageWindow.Key("Tab", true); PageWindow.Key("Tab", false);
        k.Turn(1, null);
        var heard = new List<string>();
        void Go(double s, Func<bool> until = null) =>
            k.Turn(s, () => { foreach (var c in app.Play.Captions()) if (!heard.Contains(c.text)) heard.Add(c.text); return until?.Invoke() == true; });
        void Tap(string code) { PageWindow.Key(code, true); Go(0.1); PageWindow.Key(code, false); Go(0.15); }
        string[] Ids() => PlayFacts.Quick(W()).Lines.Select(l => l.Id).ToArray();
        void Before(int wi)
        {
            var (o, w) = (W().officer, W().walkers[wi]);
            o.seated = null;
            foreach (var car in W().cars) if (car.seats.IndexOf(0) is var seat && seat >= 0) car.seats[seat] = -1;
            for (var a = 0; a < 16; a++)
            {
                var yaw = a * Math.PI / 8;
                o.pos = new Sim.Vec3 { x = w.pos.x + Math.Sin(yaw) * 1.5, y = 0, z = w.pos.z + Math.Cos(yaw) * 1.5 };
                o.pos.y = Sim.SharedTerrain.HeightAt(W().level, o.pos.x, o.pos.z);
                var was = new Sim.Vec3(o.pos);
                Sim.Player.Collide(o.pos, 0.35, Sim.StopCar.GeometryNow(W()).solids, W().level.bounds);
                o.yaw = yaw;
                app.Play.Input.Face(yaw);
                if (Math.Abs(o.pos.x - was.x) + Math.Abs(o.pos.z - was.z) < 0.01 && Sim.StreetStop.Facing(W()) == wi) break;
            }
        }
        bool Held(int wi)
        {
            for (var i = 0; i < 4; i++)
            {
                Before(wi);
                Tap("KeyF");
                if (W().walkers[wi].stop?.phase == "held") { Go(3); Before(wi); Go(0.3); return true; }
            }
            return false;
        }
        bool Pick(string id)
        {
            var ids = Ids();
            var at = Array.IndexOf(ids, "ask:street:" + id);
            if (at < 0) return false;
            for (var i = 0; i < at; i++) { app.Play.Input.Scroll(1); Go(0.05); }
            heard.Clear();
            Tap("KeyT");
            return true;
        }
        void Free(int wi) { var w = W().walkers[wi]; w.stop = null; w.react = null; w.down = null; W().bodies?.Remove(Sim.Raycast.WalkerId(wi)); W().stopSays = null; }
        var folk = Enumerable.Range(0, W().walkers.Count).Where(i => W().walkers[i].post == null && W().walkers[i].job == null).ToList();
        int Who(Func<int, bool> of) => folk.Where(of).DefaultIfEmpty(-1).First();

        var calm = Who(i => !Sim.StreetWork.Drunk(W(), i) && Sim.StreetWork.Record(W(), i) != "warrant" && !Sim.StreetWork.Illegal(Sim.StreetWork.Pockets(W(), i)));
        k.Want(calm >= 0 && Held(calm), "somebody on the street is stopped");
        k.Want(Ids().Length == 5, $"all five things to do with them are on the list at once ({string.Join(", ", Ids())})");
        var screen = app.Play.DisplayReads();
        k.Want(screen.Contains("Pat them down") && screen.Contains("let them go"), $"and they stand on the screen ({screen})");
        Picture(k, "street-choices", (W().officer.pos.x, 1.6, W().officer.pos.z), (W().walkers[calm].pos.x, 1.2, W().walkers[calm].pos.z));
        foreach (var (id, reply) in new[] { ("ask", (string)null), ("id", "license returns"), ("search", "cooperation"), ("test", "Appreciate"), ("ticket", null) })
        {
            Before(calm);
            k.Want(Pick(id), $"\"{id}\" can be picked with the wheel and the talk key");
            var close = 0.0;
            var (from, far, arms, t) = (new Sim.Vec3(W().walkers[calm].pos), 0.0, false, W().t);
            Go(45, () =>
            {
                var w = W().walkers[calm];
                // Nobody else between the two of them, or on top of them.
                var o = W().officer.pos;
                double ax = o.x - w.pos.x, az = o.z - w.pos.z, l2 = Math.Max(0.01, ax * ax + az * az);
                if (W().walkers.Exists(x =>
                {
                    if (x == w || x.stop != null || x.post != null) return false;
                    var q = Math.Max(0, Math.Min(1, ((x.pos.x - w.pos.x) * ax + (x.pos.z - w.pos.z) * az) / l2));
                    return Math.Sqrt(Math.Pow(x.pos.x - w.pos.x - ax * q, 2) + Math.Pow(x.pos.z - w.pos.z - az * q, 2)) < 1;
                })) close += 1.0 / 30;
                far = Math.Max(far, Math.Sqrt(Math.Pow(w.pos.x - from.x, 2) + Math.Pow(w.pos.z - from.z, 2)));
                if (!arms && Sim.StreetWork.OnTheLine(w) && far > 1.2) { arms = true; Picture(k, "street-line", (W().officer.pos.x, 1.6, W().officer.pos.z), (w.pos.x, 1, w.pos.z)); }
                return w.stop?.work == null;
            });
            Go(1);
            Console.WriteLine($"     {id}, {W().t - t:0.0} s: {string.Join(" | ", heard)}");
            k.Want(heard.Count >= (id == "ask" ? 2 : 3) || id == "ticket" && heard.Count >= 2, $"\"{id}\": it is said, and answered ({heard.Count} lines)");
            k.Want(close < 1.5, $"\"{id}\": passers-by keep clear of it ({close:0.0} s)");
            if (reply != null) k.Want(heard.Any(h => h.Contains(reply)), $"\"{id}\" comes to something ({reply})");
            if (id == "test") k.Want(arms && far > 2 && W().walkers[calm].down != true, $"somebody sober walks the line, {far:0.0} m out and back");
            if (id != "ticket") k.Want(!Ids().Contains("ask:street:" + id) && W().walkers[calm].stop != null, $"\"{id}\" is done and goes off the list");
        }
        k.Want(W().walkers[calm].stop == null, "with the ticket they go their way");
        k.Want(Ids().Length == 0, "and the list goes with them");
        Free(calm);

        // Drunk ones go over, through the ragdoll, and get up again still stopped.
        int fell = 0, tried = 0;
        foreach (var wi in folk.Where(i => Sim.StreetWork.Drunk(W(), i)).Take(4))
        {
            if (!Held(wi)) continue;
            tried++;
            if (!Pick("test")) { k.Want(false, $"walker {wi}: a test"); continue; }
            Go(30, () => W().walkers[wi].down == true);
            if (W().walkers[wi].down == true) fell++;
            if (fell == 1) { Go(0.5); Picture(k, "street-fall", (W().officer.pos.x, 1.6, W().officer.pos.z), (W().walkers[wi].pos.x, 0.5, W().walkers[wi].pos.z)); }
            Go(12, () => W().walkers[wi].down != true && W().walkers[wi].stop?.work == null);
            k.Want(W().walkers[wi].down != true && W().walkers[wi].stop?.phase == "held" && heard.Contains("You okay?"), $"walker {wi} is asked about it, gets up and is still stopped");
            Free(wi);
        }
        k.Want(tried > 0 && fell == tried, $"everybody drunk falls off the line ({fell} of {tried})");

        // Something in the pocket, or a warrant: some of them run for it, and the rest have an excuse.
        int ran = 0, stayed = 0;
        foreach (var wi in folk.Where(i => Sim.StreetWork.Illegal(Sim.StreetWork.Pockets(W(), i)) || Sim.StreetWork.Record(W(), i) == "warrant").Take(7))
        {
            if (!Held(wi)) continue;
            Pick(Sim.StreetWork.Record(W(), wi) == "warrant" ? "id" : "search");
            Go(25, () => W().walkers[wi].stop?.work == null);
            if (W().walkers[wi].stop?.phase == "ran") ran++; else stayed++;
            Free(wi);
        }
        k.Want(ran > 0 && stayed > 0, $"of those with something to hide {ran} run and {stayed} stay");

        // Cuffs: dispatch asks what for, or not. And in cuffs the talking choices are still there.
        k.Want(Held(calm), "stopped again");
        Pick("search"); Go(25, () => W().walkers[calm].stop?.work == null);
        Before(calm); heard.Clear();
        PageWindow.Key("KeyF", true); Go(2.2); PageWindow.Key("KeyF", false); Go(8);
        k.Want(W().walkers[calm].stop?.phase == "cuffed" && heard.Contains("Twelve, for what?"), $"arrested for nothing, dispatch asks ({string.Join(" | ", heard)})");
        Before(calm);
        k.Want(Ids().SequenceEqual(new[] { "ask:street:ask", "ask:street:id" }), $"in cuffs they can still be asked ({string.Join(", ", Ids())})");
        Free(calm);

        // The line goes along the sidewalk, not into the lane, where cars went by at arm's length (film, Jan 2).
        int onWalk = 0, intoRoad = 0;
        foreach (var wi in folk)
        {
            var w = W().walkers[wi];
            if (Sim.StreetWork.OnRoad(W(), w.pos.x, w.pos.z)) continue;
            for (var a = 0; a < 8; a++)
            {
                var o = new Sim.Officer { pos = new Sim.Vec3 { x = w.pos.x + Math.Sin(a * Math.PI / 4) * 1.5, y = 0, z = w.pos.z + Math.Cos(a * Math.PI / 4) * 1.5 } };
                var way = Sim.StreetWork.Line(W(), w, o);
                onWalk++;
                if (Enumerable.Range(1, 9).Any(n => Sim.StreetWork.OnRoad(W(), w.pos.x + way.x * 0.3 * n, w.pos.z + way.z * 0.3 * n, 0))) intoRoad++;
            }
        }
        k.Want(onWalk > 50 && intoRoad == 0, $"the line stays off the road ({intoRoad} of {onWalk} lead into it)");

        // Somebody who is on the road already: the cars wait for them, and honk.
        {
            var w = W().walkers[calm];
            var car = W().cars.Where(c => c.ai?.mode == "drive" && c.rail == null && Math.Abs(c.speed) > 4)
                .FirstOrDefault(c => Sim.StreetWork.OnRoad(W(), c.pos.x + Math.Sin(c.yaw) * 16, c.pos.z + Math.Cos(c.yaw) * 16));
            k.Want(car != null, "a car is driving on a straight road");
            if (car != null)
            {
                double fx = Math.Sin(car.yaw), fz = Math.Cos(car.yaw), near = 99;
                w.pos = new Sim.Vec3 { x = car.pos.x + fx * 16, y = 0, z = car.pos.z + fz * 16 };
                W().officer.pos = new Sim.Vec3 { x = w.pos.x + fx * 2, y = 0, z = w.pos.z + fz * 2 };
                w.stop = new Sim.Stop { by = 0, phase = "held", work = "test", step = 3, gone = 0, at = W().t, way = new Sim.XZ { x = fz, z = -fx } };
                Go(7, () =>
                {
                    foreach (var c in W().cars) if (Math.Abs(c.speed) > 1) near = Math.Min(near, Sim.EmsCrew.Clearance(c, w.pos));
                    return !Sim.StreetWork.OnTheLine(w);
                });
                k.Want(near > 1.2, $"cars stop for somebody walking the line on the road (nearest moving one {near:0.0} m)");
                Free(calm);
            }
        }

        // A co-op copy of the world carries all of it.
        var one = new Sim.Stop { work = "test", step = 3, at = 4, did = new List<string> { "test" }, way = new Sim.XZ(), gone = 1 };
        var two = new Sim.Stop(one);
        k.Want(two.work == "test" && two.step == 3 && two.at == 4 && two.did.Count == 1 && two.way != null && two.gone == 1, "a copy of somebody stopped keeps what is being done with them");
        app.Menus.ToMenu();
    }
}
