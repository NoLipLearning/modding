using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The boards of calls and what plays behind the menu (parts/boards.mjs).
static class BoardsPart
{
    public static string Run(string text)
    {
        var p = new UiPlay(text);
        var (cases, reals) = (p.Data["cases"].Items, p.Data["reals"].Items);
        SaveData save = null;
        CasesUi board = null;
        RealCallsUi real = null;
        BackdropUi back = null;
        CasesUi.Deps Of(IReadOnlyList<Json> list) => new CasesUi.Deps { Cases = list, Save = () => save, Play = id => p.Hear("play", id), HostCoop = id => p.Hear("coop", id) };
        void Own(string name, Action<IReadOnlyList<Json>> f) => p.Own[name] = a =>
        {
            f(a);
            return null;
        };
        Own("fresh", a =>
        {
            save = SaveData.Parse(Json.Parse(a[0].Text));
            board = CasesUi.Bind(Doc.ById("caseBoard"), Of(cases));
            real = RealCallsUi.Bind(Doc.ById("realGrid"), Of(reals));
            RealSourcesUi.Show(Doc.ById("devRealSources"), p.Data["listed"].Items);
            back = BackdropUi.Bind(a[1].IsTrue);
        });
        p.State = () => Json.List(new Json[] { back.Covering, CasesUi.BoardNote(cases, save), Json.List(cases.Select(c => (Json)CasesUi.Open(c["case"], save))) });
        Own("save", a => save = SaveData.Parse(Json.Parse(a[0].Text)));
        Own("board", a => board.Refresh());
        Own("reals", a => real.Refresh());
        Own("back", a => back.Show(a[0].IsTrue));
        Own("on", a => (Doc.Query(a[0].Text).Closest("section") ?? Doc.Query(a[0].Text)).Hidden = a[1].IsTrue);
        Own("ui", a => Doc.Root.Style["--ui"] = a[0].Text);
        return p.Run();
    }
}
