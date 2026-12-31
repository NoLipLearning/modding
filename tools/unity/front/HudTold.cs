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
    public static Vec3 Place(Json j) => new Vec3(j["x"].Number, j["y"]?.Number ?? 0, j["z"].Number);
    public static Box Box(Json j) => j is { IsObject: true } ? new Box(j["x0"].Number, j["y0"].Number, j["x1"].Number, j["y1"].Number) : null;
    public static Json Say(Box b) => b == null ? Json.Null : Json.Object(("x0", b.X0), ("y0", b.Y0), ("x1", b.X1), ("y1", b.Y1));
    /// The pinhole camera of hud.mjs.
    public static Project Camera(Json j)
    {
        var a = j.Items.Select(v => v.Number).ToArray();
        return p =>
        {
            double dx = p.X - a[0], dy = p.Y - a[1], dz = p.Z - a[2], yaw = a[3], pitch = a[4];
            double right = dx * Math.Cos(yaw) - dz * Math.Sin(yaw), back = dx * Math.Sin(yaw) + dz * Math.Cos(yaw);
            double up = dy * Math.Cos(pitch) + back * Math.Sin(pitch), far = dy * Math.Sin(pitch) - back * Math.Cos(pitch);
            return far < 0.05 ? ((double, double)?)null : (640 + a[5] * right / far, 360 - a[5] * up / far);
        };
    }
}
