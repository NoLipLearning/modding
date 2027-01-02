using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave;
using Sim = PaidLeave.Sim;

/// What Eric reported from his own playing (F8), one check for each, so that it stays away: ALONE=reported.
static partial class Sweep
{
    static Sim.World Begin(Kit k, string call, double seed)
    {
        k.App.Menus.ToMenu();
        k.App.Desk.Start(Call(call, seed));
        k.App.Desk.Mode = "play";
        k.App.Play.Input.Resume();
        k.Turn(0.5, null);
        return k.App.Play.World;
    }

    /// Unit 14, here and on foot.
    static (Sim.Officer o, int i) Backup(Kit k, Sim.World w)
    {
        Sim.Backup.RequestBackup(w, 5, true);
        w.backup.dueAt = w.t;
        for (var n = 0; n < 60 && !w.officers.Exists(o => o.ai?.phase == "onFoot"); n++) k.App.Play.Advance(1);
        var i = w.officers.FindIndex(o => o.ai != null);
        return (i < 0 ? null : w.officers[i], i);
    }

    /// Stands in front of somebody and shoots them there, `high` metres up.
    static void ShootAt(Kit k, Sim.World w, Sim.Vec3 who, double high, int weapon = 1, double near = 2.2)
    {
        var o = w.officer;
        // From whichever side nothing else is in the way.
        for (var a = 0; a < 8; a++)
        {
            o.pos = new Sim.Vec3 { x = who.x + Math.Sin(a * Math.PI / 4) * near, y = 0, z = who.z + Math.Cos(a * Math.PI / 4) * near };
            var eye = Sim.Combat.OfficerEye(w);
            double dx = who.x - eye.x, dz = who.z - eye.z, dy = Sim.SharedTerrain.HeightAt(w.level, who.x, who.z) + high - eye.y;
            (o.yaw, o.pitch) = (Math.Atan2(-dx, -dz), Math.Atan2(dy, Math.Sqrt(dx * dx + dz * dz)));
            var hit = Sim.Raycast.Raycast_(w, eye, Sim.Combat.OfficerForward(w), 50, new Sim.RaycastOpts { shooter = 0, glass = new List<Sim.PaneHit>() });
            if (Sim.Raycast.CopHit(hit) >= 0) break;
        }
        (o.weapon, o.ammo, o.nextShot, o.reloadUntil, o.aimBlend) = (weapon, 15, 0, 0, 1);
        Sim.Combat.OfficerFire(w);
        k.Turn(0.15, null);
    }

    public static void Reported(Kit k)
    {
        var only = Environment.GetEnvironmentVariable("ONLY") ?? "";
        foreach (var (name, check) in new (string, Action<Kit>)[] { ("partner", Partner), ("reach", Reaches), ("doors", CarDoorStops), ("talk", TalkFits), ("dog", DogWaits), ("wheels", Wheels), ("seat", SeatedHands), ("voices", RealVoices), ("share", NoFilmUnasked), ("round", RoundTheDoor), ("crew", OwnPlaces), ("counter", RightSide), ("calm", NotCalm), ("replays", Replays), ("asleep", Asleep), ("daytime", Daytime), ("street", Street), ("medics", MedicsRun), ("woken", Woken), ("getaway", GetsAway), ("clean", CleanFalls) })
            if (only == "" || only.Split(',').Contains(name)) check(k);
    }

    /// Writes the scene down for shots.mjs when SHOTS names a folder: seen from `eye`, looking at `at`.
    static void Picture(Kit k, string name, (double x, double y, double z) eye, (double x, double y, double z) at, double far = 9, double fov = 50)
    {
        if (Environment.GetEnvironmentVariable("SHOTS") is not { } folder) return;
        k.Turn(0.05, null);
        var c = new PaidLeave.Three.PerspectiveCamera();
        c.position.Set(eye.x, eye.y, eye.z);
        c.LookAt(new PaidLeave.Three.Vector3(2 * eye.x - at.x, 2 * eye.y - at.y, 2 * eye.z - at.z)); // (A camera looks out of its back here.)
        Shots.Write($"{folder}/{name}.tri", k.App.Views.scene, c, fov, new PaidLeave.Three.Vector3(at.x, at.y, at.z), far);
    }

    // "dialoiuge options not staying updated to what makes sense"
    static void TalkFits(Kit k)
    {
        bool Small(string id) => id is "ask:why" or "ask:record" or "license" or "ask:license" or "explain" || id.StartsWith("ask:check");
        Sim.World Standing()
        {
            var w = Begin(k, "traffic-stop", Seed);
            Sim.DriverActions.StartExit(w);
            k.Turn(3, null);
            (w.driver.beatDone, w.driver.intent, w.driver.compliance) = (true, "comply", 0);
            var d = w.driver.pos;
            w.officer.pos = new Sim.Vec3 { x = d.x + 1.8, y = 0, z = d.z };
            w.officer.yaw = Math.Atan2(1.8, 0);
            return w;
        }
        var w = Standing();
        var calm = Sim.Menu.QuickLines(w);
        k.Want(calm.Exists(Small), $"a calm driver gets talked to: {string.Join(", ", calm)}");
        (w.officer.weapon, w.officer.aimBlend, w.officer.pitch) = (1, 1, -0.15);
        var lines = Sim.Menu.QuickLines(w);
        k.Want(lines[0] == "hands" && !lines.Exists(Small), $"a pistol on him: {string.Join(", ", lines)}");
        w.mission.cmdReadyAt = 0;
        var from = w.events.Count;
        Sim.Commands.IssueCommand(w, "knees");
        for (var n = 0; n < 40; n++) k.Turn(0.1, null);
        var said = w.events.Skip(from).Where(e => e.type == "speak" && Equals(e.who, "driver")).Select(e => e.text).ToList();
        k.Want(w.driver.state == "kneeling" || said.Count > 0 && !said.Exists(t => t.Contains("What do you need") || t.Contains("taillight?")), $"\"On your knees!\": {w.driver.state}, {string.Join(" / ", said)}");
        w = Standing();
        w.driver.tasedCount = 1;
        lines = Sim.Menu.QuickLines(w);
        k.Want(!lines.Exists(Small), $"after a taser: {string.Join(", ", lines)}");
        (w.driver.state, w.driver.wounded) = ("prone", true);
        lines = Sim.Menu.QuickLines(w);
        k.Want(lines[0] == "ems" && !lines.Exists(l => Small(l) || l is "hands" or "knees" or "ground"), $"lying there shot: {string.Join(", ", lines)}");
    }

    // "something looks off about the place ment of the wheels"
    static void Wheels(Kit k)
    {
        var w = Begin(k, "traffic-stop", Seed);
        w.officer.pos = new Sim.Vec3 { x = 3, y = 0, z = 2 };
        k.Turn(1, null);
        Picture(k, "side", (1.5, 1.0, 7), (-4.6, 0.6, 7), 14, 45);
        Picture(k, "rear", (-1.5, 1.3, 2.5), (-4.6, 0.5, 7), 14, 50);
        Picture(k, "unit", (1.5, 1.0, -2), (-4.6, 0.6, -2), 14, 45);
    }

    // "suspects hands and fingers go through door and steering wheel and dash board"
    static void SeatedHands(Kit k)
    {
        double worst = 0; string where = "", at = ""; int pictures = 0, off = 0;
        foreach (var seed in new[] { Seed, 11, 29 })
        {
            var w = Begin(k, "traffic-stop", seed);
            var d = w.driver;
            w.officer.pos = new Sim.Vec3 { x = d.pos.x + 1.5, y = 0, z = d.pos.z };
            var asked = 0;
            for (var n = 0; n < 240 && d.state == "in_car"; n++)
            {
                if (n % 30 == 5 && Sim.Menu.QuickLines(w).FindAll(l => Sim.Commands.COMMANDS[l] != null && l is not ("out" or "hands")) is { Count: > 0 } lines) Sim.Commands.IssueCommand(w, lines[asked++ % lines.Count]);
                k.Turn(0.1, null);
                var b = k.App.Views.driver.Bones;
                b.root.UpdateWorldMatrix(true, true);
                var back = new PaidLeave.Three.Matrix4().Identity().SetPosition(d.pos.x, b.root.position.y, d.pos.z).Invert();
                for (var i = 0; i < 2; i++)
                    foreach (var far in new[] { 0.0, -0.08, -0.15 })
                    {
                        var p = new PaidLeave.Three.Vector3(0, far, 0).ApplyMatrix4(b.arms[i].hand.matrixWorld).ApplyMatrix4(back);
                        var deep = Math.Max(p.x - 0.42, p.y > 0.8 && p.y < 1.06 ? p.z - 0.52 : -1);
                        pictures++;
                        if (deep > 0.02) off++;
                        if (deep > worst) { worst = deep; where = $"{p.x:0.00} {p.y:0.00} {p.z:0.00}"; at = $"seed {seed} {w.t:0.0} s"; }
                    }
                if (seed == Seed && n % 20 == 10) Picture(k, $"{n:000}", (d.pos.x + 0.62, 1.5, d.pos.z + 0.25), (d.pos.x - 0.05, 0.9, d.pos.z + 0.3), 6, 60);
            }
        }
        k.Want(worst < 0.03, $"his hands stay out of the door and the dash: {off} of {pictures} looks in them, deepest {worst * 100:0} cm ({where}, {at})");
    }

    // "stuff sound robotic", "some audio sounds off"
    static void RealVoices(Kit k)
    {
        var (voices, lines, worst) = (0, 0, 0.0);
        var odd = new List<string>();
        foreach (var call in new[] { "traffic-stop", "bar-fight", "donut-heist" })
        {
            var w = Begin(k, call, Seed);
            var d = w.driver;
            w.officer.pos = new Sim.Vec3 { x = d.pos.x + 1.5, y = 0, z = d.pos.z };
            var asked = 0;
            for (var n = 0; n < 400; n++)
            {
                // Calm at first, then drunk, then out of their wits: it is still the same person talking.
                (d.temper.kind, d.mood.panic) = n < 130 ? ("calm", 0) : n < 260 ? ("drunk", 20) : ("calm", 100);
                if (n % 40 == 5 && Sim.Menu.QuickLines(w).FindAll(l => Sim.Commands.COMMANDS[l] != null && l != "hands") is { Count: > 0 } some) Sim.Commands.IssueCommand(w, some[asked++ % some.Count]);
                k.Turn(0.1, null);
            }
            foreach (var one in w.events.Where(e => e.type == "speak" && e.dur != null).GroupBy(e => $"{e.who} {e.si} {e.civ}"))
            {
                var speeds = one.Select(e => e.rate ?? 1).Distinct().ToList();
                (voices, lines) = (voices + 1, lines + one.Count());
                worst = Math.Max(worst, speeds.Max(r => Math.Abs(r - 1)));
                if (speeds.Count > 1) odd.Add($"{call} {one.Key}: {string.Join(", ", speeds)}");
            }
        }
        k.Want(lines > 10 && odd.Count == 0, $"{voices} people said {lines} lines, each in one voice all call {string.Join("; ", odd)}");
        k.Want(worst < 0.1, $"and nobody is more than {worst * 100:0}% off how they were recorded");
    }

    // "it keeps on trying to render my video to share"
    static void NoFilmUnasked(Kit k)
    {
        var w = Begin(k, "traffic-stop", Seed);
        var bot = Sim.Chaos.ChaosBot(Seed);
        k.App.Play.TestInput = null;
        k.App.Play.Autopilot = (_, x) => bot(x, 0);
        for (var t = 0; t < 900 && k.App.Desk.Mode == "play"; t++) { k.App.Play.Advance(1); k.Turn(0.07, null); }
        k.App.Play.Autopilot = null;
        k.Want(k.App.Desk.Mode == "review", $"the stop ends in its review ({k.App.Desk.Mode})");
        var before = k.Films();
        k.Turn(8, null);
        k.Want(k.Films() == before && k.App.Desk.Mode == "review", $"reading it for 8 seconds makes no clip ({k.Films() - before}) and goes nowhere ({k.App.Desk.Mode})");
    }

    // "why did the dog reandomly show up unprompted"
    static void DogWaits(Kit k)
    {
        int came = 0, told = 0;
        for (var seed = 1; seed <= 6; seed++)
        {
            var w = Begin(k, "traffic-stop", seed * 7919);
            k.App.Play.Advance(45);
            if (w.k9 != null) came++;
            if (w.events.Exists(e => e.type == "radio" && e.text?.Contains("You can ask for the K9") == true)) told++;
        }
        k.Want(came == 0, $"no dog in 6 stops where nobody asked ({told} times dispatch said he can be had)");
        var at = Begin(k, "traffic-stop", 7919);
        k.Turn(2, null);
        Sim.K9FindRules.CallDog(at);
        k.Want(at.k9 != null || at.k9Asked == "asleep", "asked for, he comes or he is asleep");
    }

    // "people ruinning throug hdoors and stuff"
    static void CarDoorStops(Kit k)
    {
        var w = Begin(k, "traffic-stop", Seed);
        Sim.DriverActions.StartExit(w);
        k.Turn(3, null);
        w.driver.beatDone = true;
        w.driver.pos = new Sim.Vec3 { x = -1.5, y = 0, z = 12 };
        var open = w.driver.doorAngle;
        var (o, i) = Backup(k, w);
        // Unit 14 and then you, straight at the door from the back and from the front of it.
        foreach (var who in new[] { o, w.officer })
            foreach (var back in new[] { true, false })
            {
                w.driver.doorAngle = open;
                var door = Sim.PersonalSpace.OpenCarDoor(w);
                double mx = (door[0].x + door[1].x) / 2, mz = (door[0].z + door[1].z) / 2;
                double nx = -(door[1].z - door[0].z) / 1.15, nz = (door[1].x - door[0].x) / 1.15;
                var side = back ? 1 : -1;
                who.pos = new Sim.Vec3 { x = mx + nx * side, y = 0, z = mz + nz * side };
                var through = false;
                for (var n = 0; n < 40; n++)
                {
                    // Pressed on at a run.
                    who.pos.x -= nx * side * 0.12;
                    who.pos.z -= nz * side * 0.12;
                    Sim.PersonalSpace.StandClear(w);
                    door = Sim.PersonalSpace.OpenCarDoor(w);
                    if (door == null) break;
                    double ex = door[1].x - door[0].x, ez = door[1].z - door[0].z;
                    var along = ((who.pos.x - door[0].x) * ex + (who.pos.z - door[0].z) * ez) / (ex * ex + ez * ez);
                    var off = ((who.pos.x - door[0].x) * -ez + (who.pos.z - door[0].z) * ex) / 1.15 * side;
                    if (along is > 0 and < 1 && off < 0.05) through = true;
                }
                k.Want(!through, $"{(who == o ? "Unit 14" : "you")} at the open car door from {(back ? "one side" : "the other")}: {(door == null ? "it swings shut" : "it stops them")}");
            }
    }

    // "edriver didnt even reach into car"
    static void Reaches(Kit k)
    {
        var w = Begin(k, "traffic-stop", Seed);
        var d = w.driver;
        Sim.DriverActions.StartExit(w);
        k.Turn(3, null);
        (d.waistGun, d.beatDone) = (false, true);
        // He has wandered off a little, as they do.
        d.pos = new Sim.Vec3 { x = -2.2, y = 0, z = 9.2 };
        w.officer.pos = new Sim.Vec3 { x = -1.5, y = 0, z = 4.5 };
        Sim.DriverActions.SetState(w, "reaching");
        var went = Sim.ReachIn.Event(w);
        w.events.Add(went);
        k.Want(went.how == "car", "he goes back to the car for it");
        var deepest = 99.0;
        var seat = Sim.Points.PointAt(w, "driverSeat");
        for (var n = 0; n < 60 && d.state == "reaching"; n++)
        {
            k.Turn(0.1, null);
            var hand = new PaidLeave.Three.Vector3().SetFromMatrixPosition(k.App.Views.driver.Bones[PaidLeave.People.Joint.HandR].matrixWorld);
            var off = Math.Sqrt(Math.Pow(hand.x - seat.x, 2) + Math.Pow(hand.z - seat.z, 2));
            if (n % 4 == 0) Picture(k, $"reach-{n:00}", (-0.9, 1.6, 6.0), (-3.7, 0.8, 7.3));
            deepest = Math.Min(deepest, off);
        }
        k.Want(deepest < 0.45, $"his hand gets to the seat: {deepest:0.00} m from the middle of it");
        k.Want(d.state is "armed" or "holding", $"and he comes out with something ({d.state})");
    }

    /// How deep somebody as drawn is in the open car door (m), and where along it.
    static double InDoor(Sim.World w, PaidLeave.People.Bones h)
    {
        if (Sim.PersonalSpace.OpenCarDoor(w) is not { } door) return -9;
        h.root.UpdateMatrixWorld(true);
        double ex = door[1].x - door[0].x, ez = door[1].z - door[0].z;
        var deep = -9.0;
        void At(PaidLeave.Three.Object3D o, double y, double r)
        {
            var v = o.LocalToWorld(new PaidLeave.Three.Vector3(0, y, 0));
            var t = Math.Clamp(((v.x - door[0].x) * ex + (v.z - door[0].z) * ez) / (ex * ex + ez * ez), 0, 1);
            deep = Math.Max(deep, r - Math.Sqrt(Math.Pow(v.x - door[0].x - ex * t, 2) + Math.Pow(v.z - door[0].z - ez * t, 2)));
        }
        At(h.hips, 0, 0.15);
        At(h.neck, 0, 0.13);
        At(h.neck, PaidLeave.People.Rig.HeadY, 0.2);
        foreach (var a in h.arms) At(a.hand, 0, 0.04);
        return deep;
    }

    // He walked through the open door on his way to lean in, and Unit 14 through the edge of it. As they are drawn: the rules had them clear of it.
    static void RoundTheDoor(Kit k)
    {
        foreach (var (x, z) in new[] { (-2.2, 9.2), (-2.6, 9.8), (-1.6, 9.0), (-3.0, 8.3), (-2.6, 6.0), (-1.2, 7.8) })
        {
            var w = Begin(k, "traffic-stop", Seed);
            var d = w.driver;
            Sim.DriverActions.StartExit(w);
            k.Turn(3, null);
            (d.waistGun, d.beatDone) = (false, true);
            d.pos = new Sim.Vec3 { x = x, y = 0, z = z };
            w.officer.pos = new Sim.Vec3 { x = -0.5, y = 0, z = 3.5 };
            Sim.DriverActions.SetState(w, "reaching");
            w.events.Add(Sim.ReachIn.Event(w));
            var (worst, inside, way) = (-9.0, 0.0, "");
            for (var n = 0; n < 220 && d.state == "reaching"; n++)
            {
                k.Turn(1.0 / 30, null);
                // The pose takes a moment to follow somebody who was put there.
                if (n < 8 || d.t >= 0) continue;
                var deep = InDoor(w, k.App.Views.driver.Bones);
                if (n % 5 == 0) way += $" {d.pos.x:0.00},{d.pos.z:0.00}:{deep:0.00}";
                worst = Math.Max(worst, deep);
                if (deep > 0.03) inside += 1.0 / 30;
                if (n % 3 == 2 && x is (-2.2 or -3.0)) Picture(k, $"door-in{x}-{n:000}", (-0.9, 1.9, 6.0), (-2.8, 0.7, 7.6), 5);
            }
            if (Environment.GetEnvironmentVariable("WAY") != null) Console.WriteLine("WAY" + way);
            var at = Sim.Points.PointAt(w, "driverSeat");
            k.Want(inside < 0.1 && d.state != "reaching" && Sim.SharedMath.Dist2d(d.pos, at) < 1.4, $"from {x}, {z} he goes round the door as drawn ({worst:0.00} m into it at the worst, for {inside:0.0} s), and is at the seat ({Sim.SharedMath.Dist2d(d.pos, at):0.0} m, {d.state})");
        }
        foreach (var back in new[] { true, false })
        {
            var w = Begin(k, "traffic-stop", Seed);
            Sim.DriverActions.StartExit(w);
            k.Turn(3, null);
            w.driver.beatDone = true;
            var open = w.driver.doorAngle;
            var (o, i) = Backup(k, w);
            w.driver.doorAngle = open;
            var door = Sim.PersonalSpace.OpenCarDoor(w);
            double mx = (door[0].x + door[1].x) / 2, mz = (door[0].z + door[1].z) / 2, l = Sim.SharedMath.Dist2d(door[0], door[1]);
            double nx = -(door[1].z - door[0].z) / l, nz = (door[1].x - door[0].x) / l;
            var side = back ? 1 : -1;
            Sim.DriverActions.SetState(w, "cuffed");
            w.driver.pos = new Sim.Vec3 { x = mx - nx * side * 5, y = 0, z = mz - nz * side * 5 };
            o.pos = new Sim.Vec3 { x = mx + nx * side * 0.7, y = 0, z = mz + nz * side * 0.7 };
            w.officer.pos = new Sim.Vec3 { x = 3, y = 0, z = mz };
            var (worst, inside) = (-9.0, 0.0);
            for (var n = 0; n < 130; n++)
            {
                w.driver.doorAngle = open;
                k.Turn(1.0 / 30, null);
                if (n < 8) continue;
                var deep = InDoor(w, k.App.Views.teammates[i].Bones);
                worst = Math.Max(worst, deep);
                if (deep > 0.03) inside += 1.0 / 30;
                if (n % 8 == 0) Picture(k, $"door-mate-{back}-{n:000}", (mx + 3, 2.2, mz - 2.5), (mx, 0.7, mz), 5);
            }
            var off = ((o.pos.x - mx) * nx + (o.pos.z - mz) * nz) * side;
            k.Want(inside < 0.1 && off < -0.5, $"Unit 14 goes round the open door from {(back ? "one side" : "the other")} ({worst:0.00} m into it at the worst, for {inside:0.0} s; ends {-off:0.0} m past it)");
        }
    }

    /// How deep two people are in each other as they are drawn (m): trunks and heads, with nothing under it is no touch.
    static double Deep(PaidLeave.People.Bones a, PaidLeave.People.Bones b)
    {
        static (Vec, Vec, double)[] Of(PaidLeave.People.Bones h)
        {
            h.root.UpdateMatrixWorld(true);
            Vec At(PaidLeave.Three.Object3D o, double y) { var v = o.LocalToWorld(new PaidLeave.Three.Vector3(0, y, 0)); return new Vec(v.x, v.y, v.z); }
            return new[] { (At(h.hips, 0), At(h.neck, 0), 0.15), (At(h.neck, PaidLeave.People.Rig.HeadY), At(h.neck, PaidLeave.People.Rig.HeadY), 0.19) };
        }
        var deep = -9.0;
        foreach (var (p, q, r) in Of(a))
            foreach (var (s, t, u) in Of(b))
                for (var i = 0; i <= 8; i++)
                    for (var n = 0; n <= 8; n++)
                        deep = Math.Max(deep, r + u - Vec.Far(Vec.Mix(p, q, i / 8.0), Vec.Mix(s, t, n / 8.0)));
        return deep;
    }
    /// How deep the brim of his cap is in the other one's head (m).
    static double Brim(PaidLeave.People.Bones cap, PaidLeave.People.Bones head)
    {
        var (b, h) = (Put(cap.neck, 0, PaidLeave.People.Rig.HeadY + 0.06, 0.3), Put(head.neck, 0, PaidLeave.People.Rig.HeadY, 0));
        return 0.21 + 0.03 - Vec.Far(b, h);
    }

    /// How deep the head of somebody bent over him is in his hands and forearms (m).
    static double Face(PaidLeave.People.Bones head, PaidLeave.People.Bones him)
    {
        var h = Put(head.neck, 0, PaidLeave.People.Rig.HeadY, 0);
        var deep = -9.0;
        foreach (var a in him.arms)
            for (var i = 0; i <= 4; i++)
                deep = Math.Max(deep, 0.19 + 0.05 - Vec.Far(h, Vec.Mix(Put(a.hand, 0, 0, 0), Put(a.el, 0, 0, 0), i / 4.0)));
        return deep;
    }
    /// How deep the head of somebody bent over him is in his own head or his trunk (m).
    static double Noses(PaidLeave.People.Bones head, PaidLeave.People.Bones him)
    {
        var h = Put(head.neck, 0, PaidLeave.People.Rig.HeadY, 0);
        var deep = 0.42 - Vec.Far(h, Put(him.neck, 0, PaidLeave.People.Rig.HeadY, 0));
        for (var i = 0; i <= 4; i++) deep = Math.Max(deep, 0.37 - Vec.Far(h, Vec.Mix(Put(him.neck, 0, 0, 0), Put(him.hips, 0, 0, 0), i / 4.0)));
        return deep;
    }
    /// How deep the medic's nose is in his head, his oxygen mask in the medic's, and the medic's fingers in his (m).
    static (double nose, double mask, double hand) Close(PaidLeave.People.Bones medic, PaidLeave.People.Bones him)
    {
        var y = PaidLeave.People.Rig.HeadY;
        var head = Put(him.neck, 0, y, 0);
        var hand = -9.0;
        foreach (var a in medic.arms)
            for (var i = 0; i < 4; i++)
            {
                var f = Put(a.hand, 0, -0.06 * i, 0);
                hand = Math.Max(hand, 0.22 - Vec.Far(f, head));
                // The nose, and the mouth with a mask on it.
                foreach (var (up, fore) in new[] { (y, 0.26), (y - 0.05, 0.26) }) hand = Math.Max(hand, 0.13 - Vec.Far(f, Put(him.neck, 0, up, fore)));
            }
        return (0.25 - Vec.Far(Put(medic.neck, 0, y, 0.3), head), 0.27 - Vec.Far(Put(him.neck, 0, y - 0.05, 0.26), Put(medic.neck, 0, y, 0)), hand);
    }
    static readonly int[,] handSeen = new int[4, 2];
    static readonly Vec[,] handWas = new Vec[4, 2];
    static readonly int[] headSeen = new int[4];
    static readonly Vec[] headWas = new Vec[4];
    static Vec Put(PaidLeave.Three.Object3D o, double x, double y, double z)
    {
        o.UpdateWorldMatrix(true, false);
        var v = o.LocalToWorld(new PaidLeave.Three.Vector3(x, y, z));
        return new Vec(v.x, v.y, v.z);
    }

    readonly struct Vec
    {
        public readonly double X, Y, Z;
        public Vec(double x, double y, double z) => (X, Y, Z) = (x, y, z);
        public static Vec Mix(Vec a, Vec b, double k) => new(a.X + (b.X - a.X) * k, a.Y + (b.Y - a.Y) * k, a.Z + (b.Z - a.Z) * k);
        public static double Far(Vec a, Vec b) => Math.Sqrt((a.X - b.X) * (a.X - b.X) + (a.Y - b.Y) * (a.Y - b.Y) + (a.Z - b.Z) * (a.Z - b.Z));
    }

    /// Both on their knees beside him on the same side, as they are drawn.
    static bool SameSide(Sim.World w, Sim.Driver d, PaidLeave.People.Bones a, PaidLeave.People.Bones b)
    {
        var head = Sim.EmsPatient.HeadDir(w, "driver");
        double Off(PaidLeave.People.Bones h)
        {
            var v = h.hips.LocalToWorld(new PaidLeave.Three.Vector3());
            var (x, z) = (v.x - d.pos.x, v.z - d.pos.z);
            return Math.Abs(x * Math.Sin(head) + z * Math.Cos(head)) > 1 ? 0 : x * Math.Cos(head) - z * Math.Sin(head);
        }
        var (p, q) = (Off(a), Off(b));
        return Math.Abs(p) > 0.25 && Math.Abs(q) > 0.25 && p * q > 0;
    }

    /// Whether there is floor to kneel on across from this medic.
    static bool OtherSideFree(Sim.World w, Sim.Driver d, PaidLeave.People.Bones medic)
    {
        var head = Sim.EmsPatient.HeadDir(w, "driver");
        var v = medic.hips.LocalToWorld(new PaidLeave.Three.Vector3());
        var side = (v.x - d.pos.x) * Math.Cos(head) - (v.z - d.pos.z) * Math.Sin(head) > 0 ? -1 : 1;
        return new[] { 0.1, 0.5 }.All(a => Sim.EmsCrew.Standable(w, Sim.EmsCrew.Ahead(Sim.EmsCrew.Ahead(d.pos, head, a), head + side * Math.PI / 2, 1)));
    }

    // Unit 14 and the medic knelt in the same spot. In the rules they were apart; it was the drawing that put them there, so that is measured.
    static void OwnPlaces(Kit k)
    {
        // `late`: Unit 14 comes running with the cuffs just as the medic gets there.
        foreach (var (call, seed, late, fx, fz) in new[] { ("traffic-stop", Seed, false, 0.0, 0.0), ("traffic-stop", 11, true, 1.5, -5.0), ("traffic-stop", 29, true, 1.5, -5.0), ("donut-heist", Seed, false, 0.0, 0.0), ("donut-heist", 7, true, 1.5, -2.0), ("donut-heist", 7, true, 2.5, 0.3), ("donut-heist", 7, true, 1.2, 2.0), ("donut-heist", 7, true, -2.5, 0.3), ("donut-heist", 7, true, 99, 0.25), ("donut-heist", 7, true, 99, -0.25), ("traffic-stop", 11, true, 99, 0.25), ("traffic-stop", 11, true, 99, -0.25),
            ("donut-heist", 100, true, 99, 0.3), ("donut-heist", 100, true, 99, -0.3), ("donut-heist", 104, true, 99, 0.05) })
        {
            var w = Begin(k, call, seed);
            var d = w.driver;
            if (d.state == "in_car") { Sim.DriverActions.StartExit(w); k.Turn(3, null); }
            (d.beatDone, d.intent) = (true, "comply");
            Sim.DriverActions.SetState(w, "prone");
            // From seed 100 up he lies with his head to the counter.
            if (seed >= 100) HeadToCounter(w, (int)(seed - 100) * 3);
            d.wounded = true;
            w.officer.pos = new Sim.Vec3 { x = d.pos.x + 4, y = 0, z = d.pos.z };
            var (mate, at) = Backup(k, w);
            Sim.Ems.RequestEms(w, true);
            w.ems.dueAt = w.t + 3;
            var (worst, when, cuffed, treated, together) = (-9.0, 0.0, false, false, false);
            var (inside, onCot, squeezed) = (0.0, 0.0, 0.0);
            var (brim, brims, face, faces) = (-9.0, 0.0, -9.0, 0.0);
            var acts = new SortedSet<string>();
            var (jerk, tips, masks, hands, others, flick, own) = (0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
            var (noses, nosed, over) = (-9.0, 0.0, new SortedSet<string>());
            var ran = !late;
            var shot = 0;
            for (var n = 0; n < 50 * 30; n++)
            {
                k.Turn(1.0 / 30, null);
                if (!ran && w.ems?.medics.Exists(m => m.seat == null && Sim.SharedMath.Dist2d(m.pos, d.pos) < 3.5) == true)
                {
                    ran = true;
                    Sim.DriverActions.SetState(w, "prone");
                    d.t = 2;
                    mate.pos = new Sim.Vec3 { x = d.pos.x + fx, y = 0, z = d.pos.z + fz };
                    // 99: up from his feet, where a hair decides which side it is.
                    var head = Sim.EmsPatient.HeadDir(w, "driver");
                    if (fx == 99) mate.pos = Sim.EmsCrew.SideStep(Sim.EmsCrew.Ahead(d.pos, head, -2.4), head, fz);
                }
                cuffed |= d.state == "cuffed";
                treated |= w.ems?.phase == "treat";
                if (mate.cuffProg > 0 && Sim.Ems.OnGurney(w, "driver")) onCot += 1.0 / 30;
                var crew = w.ems?.medics ?? new List<Sim.Medic>();
                for (var i = 0; i < crew.Count; i++)
                {
                    var m = crew[i];
                    // Every kind of work but pressing on a chest, up to and along with the stretcher.
                    if (!m.gone && m.seat == null && m.act != "cpr" && w.ems.phase is "treat" or "load" or "wheel" && Sim.SharedMath.Dist2d(m.pos, d.pos) < 2)
                    {
                        var at2 = Noses(k.App.Views.Medics[i].Bones, k.App.Views.driver.Bones);
                        noses = Math.Max(noses, at2);
                        var (tip, mask, hand) = Close(k.App.Views.Medics[i].Bones, k.App.Views.driver.Bones);
                        if (tip > 0) tips += 1.0 / 30;
                        if (mask > 0) masks += 1.0 / 30;
                        if (hand > 0) hands += 1.0 / 30;
                        if (m.act is "lift" or "strap" && Close(k.App.Views.Medics[i].Bones, k.App.Views.Medics[i].Bones).hand > 0) own += 1.0 / 30;
                        // Nor in the face of the other medic.
                        var mate2 = 1 - i;
                        if (mate2 < crew.Count && crew[mate2].seat == null && !crew[mate2].gone && m.act == "lift" && Close(k.App.Views.Medics[i].Bones, k.App.Views.Medics[mate2].Bones).hand > 0) others += 1.0 / 30;
                        // And no hand flicks from one place to another.
                        for (var a = 0; a < 2; a++)
                        {
                            var at3 = Put(k.App.Views.Medics[i].Bones.arms[a].hand, 0, 0, 0);
                            if (handSeen[i, a] == n - 1 && m.act is "lift" or "strap" && Environment.GetEnvironmentVariable("SHOTS") == null) flick = Math.Max(flick, Vec.Far(at3, handWas[i, a]));
                            (handSeen[i, a], handWas[i, a]) = (n, at3);
                        }
                        var hd = Put(k.App.Views.Medics[i].Bones.neck, 0, PaidLeave.People.Rig.HeadY, 0);
                        if (n - headSeen[i] == 1 && m.act == "lift" && Environment.GetEnvironmentVariable("SHOTS") == null) jerk = Math.Max(jerk, Vec.Far(hd, headWas[i]));
                        (headSeen[i], headWas[i]) = (n, hd);
                        if (at2 > 0) { nosed += 1.0 / 30; over.Add($"{m.act}{i}:{at2:0.00}"); }
                        if (late && m.act is "strap" or "lift" or "drip" && n % 12 == 0) Picture(k, $"{m.act}{i}-{call}-{seed}-{n:0000}", (d.pos.x + 1.9, 1.7, d.pos.z + (call == "donut-heist" ? -1.9 : 1.9)), (d.pos.x, 0.8, d.pos.z), 5);
                    }
                    if (!m.gone && m.seat == null && d.state == "cuffed" && w.ems.phase == "treat" && Sim.SharedMath.Dist2d(m.pos, d.pos) < 1.6)
                    {
                        var nose = Face(k.App.Views.Medics[i].Bones, k.App.Views.driver.Bones);
                        face = Math.Max(face, nose);
                        if (late && m.act == "wrap" && n % 20 == 0) Picture(k, $"wrap-{call}-{seed}-{n:0000}", (d.pos.x + 1.9, 1.5, d.pos.z + (call == "donut-heist" ? -1.9 : 1.9)), (d.pos.x, 0.4, d.pos.z), 5);
                        if (nose > 0)
                        {
                            faces += 1.0 / 30;
                            acts.Add(m.act);
                        }
                    }
                    if (m.gone || m.seat != null || Sim.SharedMath.Dist2d(m.pos, mate.pos) > 3) continue;
                    together |= mate.cuffProg > 0 && Sim.SharedMath.Dist2d(m.pos, d.pos) < 1.6;
                    var deep = Deep(k.App.Views.teammates[at].Bones, k.App.Views.Medics[i].Bones);
                    if (mate.cuffProg > 0 && SameSide(w, d, k.App.Views.teammates[at].Bones, k.App.Views.Medics[i].Bones) && OtherSideFree(w, d, k.App.Views.Medics[i].Bones)) squeezed += 1.0 / 30;
                    if (deep > worst) (worst, when) = (deep, w.t);
                    var cap = Brim(k.App.Views.teammates[at].Bones, k.App.Views.Medics[i].Bones);
                    brim = Math.Max(brim, cap);
                    if (cap > 0) brims += 1.0 / 30;
                    // Hair and a cap stand out this far from the heads.
                    if (deep > -0.05)
                    {
                        inside += 1.0 / 30;
                        Picture(k, $"deep-{call}-{seed}-{n:0000}", (d.pos.x + 2.2, 2.1, d.pos.z - 2.2), (mate.pos.x, 0.6, mate.pos.z), 5);
                    }
                }
                if (late && mate.cuffProg > 0 && shot++ % 9 == 0) Picture(k, $"crew-{call}-{seed}-{shot:000}", (d.pos.x + 1.9, 2.4, d.pos.z + (call == "donut-heist" ? -1.9 : 1.9)), (d.pos.x, 0.4, d.pos.z), 5);
            }
            k.Want(inside < 0.15, $"{call} {seed}{(late ? $", running in from {(fx == 99 ? "his feet" : $"{fx}")} {fz}" : "")}: Unit 14 and the medics as drawn keep out of each other ({worst:0.00} m deep at the worst, at {when:0} s; {inside:0.0} s in each other; cuffed {cuffed}, treated {treated}, side by side {together})");
            k.Want(brims < 0.1, $"{call} {seed}{(late ? $", running in from {(fx == 99 ? "his feet" : $"{fx}")} {fz}" : "")}: the brim of his cap keeps off the medic's head ({brim:0.00} m in it at the worst, {brims:0.0} s)");
            k.Want(faces < 0.1, $"{call} {seed}: the medic's face keeps out of his cuffed hands ({face:0.00} m in them at the worst, {faces:0.0} s; {string.Join(" ", acts)})");
            k.Want(tips < 0.15 && masks < 0.15 && hands < 0.15, $"{call} {seed}: the medic's nose, the oxygen mask and the medic's fingers are in nobody's face ({tips:0.0} s, {masks:0.0} s, {hands:0.0} s)");
            k.Want(others < 0.15, $"{call} {seed}: lifting, no medic has fingers in the other's face ({others:0.0} s)");
            k.Want(own < 0.15, $"{call} {seed}: lifting and strapping in, no medic has a hand in front of their own nose ({own:0.0} s)");
            k.Want(flick < 0.45, $"{call} {seed}: no hand flicks while lifting and strapping in ({flick:0.00} m from one picture to the next)");
            k.Want(jerk < 0.25, $"{call} {seed}: nor do they jerk out of its way while lifting ({jerk:0.00} m from one picture to the next)");
            k.Want(nosed < 0.1, $"{call} {seed}: no medic has their head in the patient's, on the ground, lifting or at the stretcher ({noses:0.00} m at the worst, {nosed:0.0} s; {string.Join(" ", over.Take(6))})");
            k.Want(squeezed < 0.2, $"{call} {seed}{(late ? $", running in from {(fx == 99 ? "his feet" : $"{fx}")} {fz}" : "")}: Unit 14 and the medic work on him from two sides ({squeezed:0.0} s squeezed in on one)");
            k.Want(onCot < 0.1, $"{call} {seed}: nobody cuffs him on the stretcher ({onCot:0.0} s)");
        }
    }

    /// Head to the counter: the spot past it is on the other side.
    static bool HeadToCounter(Sim.World w, int skip = 0)
    {
        var d = w.driver;
        var from = d.pos;
        for (var a = 0; a < 16; a++)
            for (var r = 0; r < 12; r++)
            {
                var yaw = a * Math.PI / 8;
                var p = new Sim.Vec3 { x = from.x + Math.Sin(r * Math.PI / 6) * 0.8, y = 0, z = from.z + Math.Cos(r * Math.PI / 6) * 0.8 };
                var past = Sim.EmsCrew.Ahead(p, yaw, 1.38);
                if (!Sim.EmsCrew.Standable(w, p) || !Sim.EmsCrew.Standable(w, past) || Sim.Nav.Walkable(w.level, p, past) || skip-- > 0) continue;
                (d.pos, d.yaw) = (p, yaw);
                return true;
            }
        return false;
    }

    // A medic went round behind the counter of the donut shop to kneel by the head of somebody who lay in front of it.
    static void RightSide(Kit k)
    {
        var w = Begin(k, "donut-heist", Seed);
        var d = w.driver;
        (d.beatDone, d.intent) = (true, "comply");
        Sim.DriverActions.SetState(w, "cuffed");
        d.wounded = true;
        var found = HeadToCounter(w);
        k.Want(found, "he lies with his head to the counter");
        w.officer.pos = new Sim.Vec3 { x = d.pos.x + 4, y = 0, z = d.pos.z };
        Sim.Ems.RequestEms(w, true);
        w.ems.dueAt = w.t + 3;
        var (wrong, work) = (0.0, 0.0);
        for (var n = 0; n < 70 * 30 && w.ems?.phase != "load"; n++)
        {
            k.App.Play.Advance(1.0 / 30);
            if (w.ems?.phase != "treat") continue;
            foreach (var m in w.ems.medics)
            {
                if (m.gone || m.seat != null || m.busy != true || Sim.SharedMath.Dist2d(m.pos, d.pos) > 2.5) continue;
                work += 1.0 / 30;
                if (!Sim.EmsBeside.Reaches(w, d.pos, m.pos)) wrong += 1.0 / 30;
            }
        }
        k.Want(work > 3 && wrong < 0.1, $"the medics work on his side of the counter ({wrong:0.0} of {work:0.0} s on the other)");
    }

    // "They're calming down." three seconds after the shots.
    static void NotCalm(Kit k)
    {
        var w = Begin(k, "traffic-stop", Seed);
        var d = w.driver;
        (d.temper.kind, d.temper.start, d.mood.panic, d.mood.anger) = ("nervous", "calm", 5, 5);
        w.events.Add(new Sim.SimEvent { t = w.t, type = "shot", by = "officer" });
        var at = w.t;
        bool Said() => w.events.Exists(e => e.type == "mood" && e.to == "calm");
        for (var n = 0; n < 10; n++) { k.App.Play.Advance(1); (d.mood.panic, d.mood.anger) = (5, 5); }
        k.Want(!Said(), $"nobody is called calm {w.t - at:0} s after a shot");
        for (var n = 0; n < 10; n++) { k.App.Play.Advance(1); (d.mood.panic, d.mood.anger) = (5, 5); }
        k.Want(Said(), "but later he is");
    }

    // "i cant actually shoot my team"
    static void Partner(Kit k)
    {
        foreach (var (high, zone, dies) in new[] { (0.8, "torso", false), (0.1, "leg", false), (1.25, "head", true) })
        {
            var w = Begin(k, "traffic-stop", Seed);
            var (mate, i) = Backup(k, w);
            k.Want(mate?.ai.phase == "onFoot", "Unit 14 has come");
            if (mate == null) return;
            k.Turn(0.15, null);
            var body = k.App.Views.teammates[i];
            var (holes, marks) = (k.App.Gore.Hits(body), k.App.Gore.Marks);
            ShootAt(k, w, mate.pos, high);
            var hit = (Sim.Hit)w.events.FindLast(e => e.type == "shot").hit;
            k.Want(hit.kind == "civilian" && hit.id == "officer:" + i && hit.zone == zone, $"a round {high} m up is in Unit 14's {zone} ({hit.kind} {hit.id ?? hit.tag} {hit.zone})");
            k.Want(k.App.Gore.Hits(body) == holes + 1 && k.App.Gore.Marks == marks, $"it leaves a wound on him and no hole in the air ({k.App.Gore.Hits(body) - holes}, {k.App.Gore.Marks - marks})");
            k.Want(w.bodies?["officer:" + i] != null, $"and he goes down ({mate.hp:0} left)");
            // The body on the ground takes one too.
            k.App.Play.Advance(1.5);
            var limp = Sim.Bodies.BodyOf(w, "officer:" + i);
            if (limp != null)
            {
                ShootAt(k, w, limp.hips.p, 0.15);
                k.Want(k.App.Gore.Hits(body) == holes + 2, "a second one finds him on the ground");
            }
            for (var n = 0; n < 9; n++) k.App.Play.Advance(1);
            k.Want(dies ? !mate.alive : mate.hp <= 0 || mate.alive, $"nine seconds later he is {(mate.alive ? "up again" : "out")} ({mate.hp:0} left)");
        }
    }
}
