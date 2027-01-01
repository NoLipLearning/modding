using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The cards around a call (parts/cards.mjs).
static class CardsPart
{
    static void Say(params object[] all) => PressPlay.Log.Add(string.Join(" ", all.Select(a => a is bool b ? Js.Str(b) : a is double d ? Js.Str(d) : a is int i ? Js.Str(i) : (string)a)));

    public static string Run(string text)
    {
        var asked = new Queue<Action<Json>>();
        // `null` breaks what was asked for.
        Action<Json> Told(Action<(bool ok, string message)?> then) => v => then(v.IsObject ? (v["ok"].IsTrue, v["message"].Text) : ((bool, string)?)null);
        RateCallsUi rate = null;
        ActHudUi hud = null;
        ActCardUi card = null;
        ClipUi clip = null;
        ActSceneUi.Film film = null;
        List<(string id, string title)> calls = null;
        return PressPlay.Run(text, _ => { }, new Dictionary<string, Action<IReadOnlyList<Json>>>
        {
            ["rate"] = a =>
            {
                calls = a[0].Items.Select(c => (c["id"].Text, c["title"].Text)).ToList();
                rate = new RateCallsUi(Doc.ById("rateGrid"), Doc.ById("rateAsk"), calls, id => Say("play", id), (q, then) =>
                {
                    Say("send", q.Id, q.Score, q.Fav, q.Copy, q.Text);
                    asked.Enqueue(Told(then));
                }, () => Say("list"));
            },
            ["ask"] = a => rate.Ask(a[0].Text),
            ["refresh"] = _ => rate.Refresh(),
            ["hideRate"] = _ => rate.Hide(),
            ["open"] = _ => Say(rate.Open),
            ["next"] = a => Say(RateCallsUi.NextCall(calls.Select(c => c.id).ToList(), a[0], a[1].Text) ?? ""),
            ["load"] = _ => Say(RateCallsUi.LoadScores().ToString()),
            ["tick"] = a => { if (Doc.Query(a[0].Text) is { } e) e.Checked = a[1].IsTrue; },
            ["answer"] = a => { if (asked.Count > 0) asked.Dequeue()(a[0]); },

            ["acting"] = _ =>
            {
                ActSceneUi.BindPicks((spot, role) => Say("start", spot, role));
                hud = new ActHudUi();
                card = new ActCardUi(Doc.ById("actAsk"), (t, then) =>
                {
                    Say("film", t);
                    asked.Enqueue(Told(then));
                }, then =>
                {
                    Say("save");
                    asked.Enqueue(v => then(v.IsObject ? v["message"].Text : ""));
                }, () => Say("leave"));
            },
            ["hud"] = a => hud.Update(a[0].IsObject ? a[0] : null, (int)a[1].Number, a[2].Text, a[3].IsTrue),
            ["scene"] = a => card.Ask(a[0].Number),
            ["wrap"] = _ => card.Done(),
            ["hideAct"] = _ => card.Hide(),
            ["sleeve"] = _ => Say(ActSceneUi.Roles.Select(r => (object)ActSceneUi.Sleeve(r)).ToArray()),
            ["film"] = a =>
            {
                var clips = a[0].Items.Select(s => new ActSceneUi.Clip { Seconds = s.Number }).ToList();
                film = a[0].IsList ? new ActSceneUi.Film { Clips = then => then(clips) } : null;
            },
            ["ship"] = a =>
            {
                var left = new Queue<string>(a[0].Items.Select(i => i.Text));
                ActSceneUi.Send(film, (c, then) =>
                {
                    Say("piece", c.Seconds);
                    then(left.Count > 0 ? left.Dequeue() : null);
                }, (f, then) =>
                {
                    Say("words", f);
                    then(a[1].Text);
                }, r => Say(r.Value.ok, r.Value.message));
            },

            ["clip"] = _ => clip = new ClipUi(),
            ["progress"] = a => clip.Progress(a[0].Number, () => Say("cancel")),
            ["done"] = a =>
            {
                Action If(string n) => a[2].Items.Any(m => m.Text == n) ? () => Say(n) : (Action)null;
                clip.Done(a[0].Text, a[1].IsTrue, () => Say("close"), new ClipUi.More { Copy = If("copy"), Share = If("share"), Still = If("still"), Title = a[3].Text });
            },
            ["hideClip"] = _ => { clip.Hide(); Say(clip.Visible); },
            ["copy"] = a => ClipUi.CopyText(a[0].Text, ok => Say(ok)),

            ["code4"] = a => ToastUi.Code4(a[0]),
            ["clear"] = _ => ToastUi.ClearCall(),
            ["search"] = a => ToastUi.Search(a[0].Items),
            ["found"] = a => ToastUi.Found(a[0].Text, a[1].Text),
            ["duel"] = a => ToastUi.Duel(a[0].Items.Select(h => (int)h.Number).ToList(), a[1].Items.Select(h => (int)h.Number).ToList(), a[2].IsNumber ? (int)a[2].Number : (int?)null, (int)a[3].Number, a[4].Items.Select(n => n.Text).ToList()),
            ["way"] = a => MakeWayUi.MakeWay(a[0].IsTrue, () => Say("video"), () => Say("review"), () => Say("card")),
        });
    }
}
