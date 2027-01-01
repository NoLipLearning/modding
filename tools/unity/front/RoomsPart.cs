using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;
using PaidLeave.Planner;

/// Boxes that fell shut, on every screen and in the level editor (rooms.mjs).
static class RoomsPart
{
    sealed class Nobody : IEditorGame
    {
        public void Menu(bool on) { }
        public void SetTryOut(Json level) { }
        public void Start(string mission, string levelId) { }
    }

    public static string Run(string text)
    {
        var q = Json.Parse(text);
        var host = new Sight();
        (Doc.Host, Painting.Host, Pen.Wide) = (host, host, (font, s) => s.Length * 8);
        Doc.Open(q["page"]);
        PageWindow.Open();
        PageWindow.Size(1280, 720);
        var below = new Sheet { Width = 1280, Height = 720 };
        var now = 0d;
        void Look()
        {
            for (var i = 0; i < 3; i++)
            {
                PageWindow.Paint(now += 20, below);
                Clock.Settle();
            }
        }
        var shut = new List<string>();
        // Something is in it, and there is no room for it.
        void Down(PageBox b, string on)
        {
            if (b.El != null && (b.W <= 3 || b.H <= 3) && b.Kids.Any(k => k.Text == null && k.El != null)) shut.Add($"{on}: {b.El.Tag}#{b.El.Id}.{b.El.ClassName} {Js.Str(b.W)}x{Js.Str(b.H)}");
            foreach (var k in b.Kids) Down(k, on);
        }
        void See(string on)
        {
            Look();
            Down(PageWindow.Top, on);
        }

        var screens = Doc.QueryAll("[data-screen]").Where(e => e.Tag == "section").ToList();
        foreach (var s in screens)
        {
            foreach (var o in screens) o.Hidden = o != s;
            Doc.ById("menu").SetAttribute("data-screen", s.GetAttribute("data-screen"));
            See(s.GetAttribute("data-screen"));
        }
        Doc.ById("menu").Hidden = true;
        var overlays = Doc.QueryAll(".overlay").Where(e => e.Id != "menu" && e.Id != "editor").ToList();
        foreach (var s in overlays)
        {
            s.Hidden = false;
            See(s.Id);
            s.Hidden = true;
        }

        var mount = EditorPage.Mount(new Nobody(), q["levels"], Array.Empty<(string, string)>(), null);
        Doc.ById("editorBtn").Click();
        See("editor");
        var (wrap, plan) = (Doc.Query(".ed-wrap").GetBoundingClientRect(), (Art)Doc.ById("edCanvas"));
        var on = plan.GetBoundingClientRect();
        return Json.Object(
            ("plan", Json.List(new[] { Pair(wrap.W, wrap.H), Pair(on.W, on.H), Pair(plan.Sheet.Width, plan.Sheet.Height) })),
            ("marks", (double)plan.Sheet.Orders.Count),
            ("screens", (double)(screens.Count + overlays.Count)),
            ("shut", Json.List(shut.Select(s => (Json)s)))).ToString();
    }
    static Json Pair(double a, double b) => Json.List(new[] { (Json)a, (Json)b });
}
