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
    static void ShootAt(Kit k, Sim.World w, Sim.Vec3 who, double high, int weapon = 1)
    {
        var o = w.officer;
        // From whichever side nothing else is in the way.
        for (var a = 0; a < 8; a++)
        {
            o.pos = new Sim.Vec3 { x = who.x + Math.Sin(a * Math.PI / 4) * 2.2, y = 0, z = who.z + Math.Cos(a * Math.PI / 4) * 2.2 };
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
        foreach (var (name, check) in new (string, Action<Kit>)[] { ("partner", Partner), ("reach", Reaches), ("doors", CarDoorStops), ("talk", TalkFits), ("dog", DogWaits), ("wheels", Wheels), ("seat", SeatedHands), ("voices", RealVoices), ("share", NoFilmUnasked) })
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
