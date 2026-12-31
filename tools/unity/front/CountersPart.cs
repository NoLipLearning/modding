using System;
using System.Linq;
using PaidLeave.Front;

/// What is counted on the big calls (parts/counters.mjs).
static class CountersPart
{
    static Json Some(double v) => double.IsNaN(v) ? Json.Null : v;
    /// `more`, and then what is kept of the horde.
    static Json Kept_(params Json[] more)
    {
        var (wave, downed) = HordeHud.HordeBest();
        Json Of(string s) => s == null ? Json.Null : s;
        return Json.List(more.Concat(new[] { Of(Kept.Get("ci.hordeBest")), Of(Kept.Get("ci.hordeFound")), HordeHud.HordeFound(), Some(wave), Some(downed) }));
    }

    public static string Run(string text)
    {
        Doc.Open();
        HordeHud horde = null;
        RaccoonHud raccoons = null;
        Node el = null;
        Json Page() => Told.Page(el);
        return Json.List(Json.Parse(text).Items.Select(s =>
        {
            var a = s.Items;
            switch (a[0].Text)
            {
                case "horde":
                    var memory = a[2].IsObject ? (a[2]["geometries"].Number, a[2]["textures"].Number) : ((double, double)?)null;
                    horde = new HordeHud(() => memory, a[1].IsTrue);
                    el = Doc.Body.ChildNodes.Last();
                    return Page();
                case "save":
                    Kept.Forget();
                    if (a[1].Text != null) Kept.Set("ci.hordeBest", a[1].Text);
                    return Kept_();
                case "update":
                    horde.Update(HordeFacts.Read(a[1]), a[2].Number, (int)a[3].Number);
                    return Kept_(Page());
                case "tally": return HordeHud.CoopTally(HordeFacts.Read(a[1]), (int)a[2].Number);
                case "finish":
                    var says = horde.Finish(HordeFacts.Read(a[1]), (int)a[2].Number);
                    return Kept_(says, Page());
                case "raccoon":
                    raccoons = new RaccoonHud();
                    el = Doc.Body.ChildNodes.Last();
                    return Page();
                case "left":
                    raccoons.Update(a[1].Number);
                    return Page();
                case "swarm":
                    var c = a[2].Items;
                    var hud = SwarmHud.See(SwarmFacts.Read(a[1]), new Vec3(c[0].Number, c[1].Number, c[2].Number), c[3].Number, HudTold.Camera(a[2]), a[3].Number);
                    return hud == null ? Json.Null : Json.Object(("marks", Json.List(hud.Marks.Select(m =>
                    {
                        var j = Json.Object(("id", m.Id), ("kind", m.Kind), ("x", m.X), ("y", m.Y), ("dist", m.Dist), ("speed", m.Speed));
                        if (m.Hot) j["hot"] = true;
                        if (m.Edge is { } e) j["edge"] = e;
                        return j;
                    }))), ("all", HudTold.Draw(p => SwarmHud.DrawSwarmHud(p, hud))));
                default: throw new ArgumentException(a[0].Text);
            }
        })).ToString();
    }
}
