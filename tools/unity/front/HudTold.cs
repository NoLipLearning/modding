using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// What the parts of the display share (hud.mjs).
static class HudTold
{
    static readonly Sheet sheet = new Sheet();
    /// What `f` puts on a clean sheet.
    public static Json Draw(Action<Pen> f)
    {
        sheet.Width = 1280;
        sheet.Height = 720;
        f(sheet.Pen);
        return Told.Drawing(sheet);
    }
    public static string Text(Json j) => j?.Text;
    public static double? Maybe(Json j) => j is { IsNumber: true } ? j.Number : (double?)null;
    public static List<Caption> Captions(Json j) =>
        j.Items.Select(c => new Caption(c["who"].Text, c["text"].Text, c["until"].Number, Maybe(c["from"]), Maybe(c["spoken"]))).ToList();
    /// A sheet's own number is a different one in each game.
    public static Json Named(Json drawing, string name) =>
        Json.List(drawing.Items.Select(o => o.Items[0].Text == "drawImage" ? Json.List(o.Items.Select((v, i) => i == 1 ? name : v)) : o));
}
