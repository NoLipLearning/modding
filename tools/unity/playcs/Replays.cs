using System;
using System.Linq;
using PaidLeave.Front;
using Sim = PaidLeave.Sim;

/// What the Mac saw go wrong in incident videos (Jan 2): blood after a jump back, a dead officer's camera, the summary page.
static partial class Sweep
{
    /// Plays the call out and opens its video.
    static bool Watch(Kit k, string call)
    {
        for (var i = 0; i < 400 && k.App.Desk.Mode == "play"; i++) { k.App.Play.Advance(1); k.Turn(0.07, null); }
        k.Turn(0.3, null);
        var b = Seen("#review button").FirstOrDefault(e => e.TextContent.Contains("watch", StringComparison.OrdinalIgnoreCase));
        k.Want(b != null, $"{call}: the video can be watched ({k.App.Desk.Mode})");
        b?.Click();
        k.Turn(0.2, null);
        return b != null;
    }
    /// The street as the video's camera sees it, for shots.mjs.
    static void Still(Kit k, string name)
    {
        if (Environment.GetEnvironmentVariable("SHOTS") is not { } folder) return;
        var (v, o) = (k.App.Views, k.App.Play.World.officer.pos);
        Shots.Write($"{folder}/{name}.tri", v.scene, v.camera, v.camera.fov, new PaidLeave.Three.Vector3(o.x, 0, o.z), 9);
    }

    static void Replays(Kit k)
    {
        // The pool of blood was gone after a jump back, and grew again from nothing.
        var w = Begin(k, "traffic-stop", Seed);
        Sim.DriverActions.StartExit(w);
        k.Turn(3, null);
        for (var i = 0; i < 12 && w.driver.state != "down" && w.driver.state != "dead"; i++) { ShootAt(k, w, w.driver.pos, 1.1); k.Turn(0.4, null); }
        k.Turn(14, null);
        w.officer.pos = new Sim.Vec3 { x = w.officer.pos.x + 1, y = 0, z = w.officer.pos.z + 1 };
        Sim.MissionRules.EndMission(w, 1, "test");
        if (Watch(k, "traffic-stop"))
        {
            var p = k.App.Video.Player;
            double Widest() => k.App.Gore.Pools.DefaultIfEmpty(0).Max();
            double at = 0, wide = 0;
            for (var i = 0; i < 400 && k.App.Desk.Mode == "video" && p.Phase != "outro"; i++)
            {
                k.Turn(0.5, null);
                if (p.Phase == "play" && p.Frozen == null && Widest() > wide) (at, wide) = (p.Time, Widest());
                if (wide > 0.5) break;
            }
            k.Want(wide > 0.2, $"there is a pool of blood in the video ({wide:0.00} m at {at:0.0} s)");
            p.Seek(at);
            k.Want(Math.Abs(Widest() - wide) < 0.03, $"after a jump to the same moment it is as big as it was ({Widest():0.00} m, and {wide:0.00} m before)");
            p.Seek(at - 1);
            k.Turn(1, null);
            k.Want(Widest() > wide * 0.6, $"and a second earlier it does not grow again from nothing ({Widest():0.00} m)");
            k.App.Video.Videos.Exit();
        }

        // A dead officer's camera lay against somebody's clothes for ten seconds.
        foreach (var call in new[] { "bank-heist", "traffic-stop", "bar-fight" })
        {
            w = Begin(k, call, Seed);
            k.Turn(6, null);
            // (Close enough for blood on the glass. The first round is seen from beside the bullet.)
            foreach (var high in new[] { 9, 1.1 }) { ShootAt(k, w, w.driver.pos, high, 1, 1.1); k.Turn(0.3, null); }
            Sim.OfficerDown.OfficerFalls(w, w.officer, w.driver.pos);
            k.Turn(8, null);
            if (w.officer.down != null) w.officer.down.until = w.t;
            if (!Watch(k, call)) continue;
            var p = k.App.Video.Player;
            double lying = 0, other = 0, run = 0, now = 0, first = 0, last = 0, idle = 0;
            var told = p.ThePlan.freezes.Select(x => x.t).Concat(p.ThePlan.voiceovers.Select(x => x.t)).Where(x => x > 7).ToList();
            int own = 0, wrong = 0, there = 0;
            static int Drops(float[] d) => d == null ? 0 : Enumerable.Range(0, d.Length / 4).Count(i => d[i * 4 + 3] >= 0);
            for (var i = 0; i < 4000 && k.App.Desk.Mode == "video" && p.Phase != "outro"; i++)
            {
                k.Turn(0.1, null);
                if (p.Phase != "play" || p.Frozen != null) continue;
                if (p.Shot == "fall") { lying += 0.1; now += 0.1; if (i % 10 == 0) Still(k, $"{call}-fall-{p.Time:000.0}"); }
                else { now = 0; if (p.Shot == "sec") { other += 0.1; if ((int)(other * 10) % 10 == 5) Still(k, $"{call}-sec-{p.Time:000.0}"); } }
                run = Math.Max(run, now);
                last = p.Time;
                if (p.Shot == "sec") { if (first == 0) first = last; if (!told.Any(x => last > x - 1 && last < x + 5)) idle += 0.1; wrong += Drops(k.Lens().drops); there += Drops(k.App.Gore.Lens); }
                else own += Drops(k.Lens().drops);
            }
            k.Want(lying > 0.5 && run < 4, $"{call}: the picture stays on the dead officer's camera for {run:0.0} s at the most (then {other:0.0} s from another)");
            k.Want(other > 3 && idle < 6.5, $"{call}: the other camera has it for {other:0.0} s, {idle:0.0} s of it with nothing said or shown, from {first:0.0} to {last:0.0} s");
            k.Want(own > 0 && there > 0 && wrong == 0, $"{call}: blood on the glass stays on the camera it fell on (seen there in {own} pictures, on the other in {wrong} of {there})");
            // The button lay over the newspaper's last line.
            k.Turn(1, null);
            k.Want(p.Phase == "outro", $"{call}: the video comes to its summary");
            if (Environment.GetEnvironmentVariable("SHOTS") != null) k.Shot("summary-" + call);
            k.Want(k.Lowest("italic 18px") < k.App.Video.Page.Floor, $"{call}: the newspaper ends above the buttons ({k.Lowest("italic 18px"):0}, and they begin at {k.App.Video.Page.Floor:0})");
            // With a long summary and a headline of two lines as well.
            p.ThePlan.summary.AddRange(Enumerable.Repeat("One more sentence that is long enough to need two lines beside the press release of the department.", 3));
            p.ThePlan.news.headline += ", and a Second Line Because This Headline Goes On for a While";
            k.Turn(0.3, null);
            if (Environment.GetEnvironmentVariable("SHOTS") != null) k.Shot("long-" + call);
            var (rounds, paper) = (k.Row("ROUNDS FIRED"), k.Row(p.ThePlan.news.paper));
            k.Want(rounds > 220 && rounds < paper - 30, $"{call}: a long summary ends above the newspaper ({rounds:0}, and its name is at {paper:0})");
            k.Want(!k.Edged("FOR IMMEDIATE RELEASE"), $"{call}: the press release has no dark edge round its words");
            k.App.Video.Videos.Exit();
        }
    }

    /// The online co-op server sleeps when nobody plays. The installed game asked it once and then said there was none.
    static void Asleep(Kit k)
    {
        (string state, int asked) Ask(string address, double wakes, double seconds)
        {
            double now = 0;
            var asked = 0;
            var ui = new CoopOnlineUi(Doc.Create("div"), () => address, (_, say) => { asked++; if (now >= wakes) say(true); });
            for (; now < seconds; now += 0.1) k.Turn(0.1, null);
            return (ui.State, asked);
        }
        var online = PaidLeave.Online.Server.Url(PaidLeave.Online.PageAddress.App);
        var early = Ask(online, 20, 15);
        k.Want(early.state == "waking", $"after 15 s it says that {online} is waking up ({early.state}, asked {early.asked} times)");
        var late = Ask(online, 20, 35);
        k.Want(late.state == "ready", $"a server that needs 20 s to wake is found by itself ({late.state}, asked {late.asked} times)");
        var never = Ask(online, 9999, 260);
        k.Want(never.state == "missing" && never.asked == 18, $"one that never wakes is given up on ({never.state}, asked {never.asked} times)");
        var here = Ask("ws://192.168.1.5:8787/ws", 9999, 10);
        k.Want(here.state == "missing" && here.asked == 1, $"one on this network is asked once ({here.state}, asked {here.asked} times)");
    }
}
