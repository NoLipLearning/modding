using System;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace PaidLeave;

/// Plays the stop by itself, for the film: walks up, talks at the window, gets him out, tases him, cuffs him.
public sealed class Player
{
    int t, said, tasedAt = -1, outAt = -1;
    bool drawn;
    public bool Done;

    public void Press(JsonObject p, JsonElement view, ref float yaw, ref float pitch)
    {
        t++;
        var j = view.GetProperty("joints");
        var e = view.GetProperty("eye");
        // Looks him in the face, or at the body once he is down.
        var on = view.GetProperty("limp").GetBoolean() ? 1 : 2;
        double X(int k) => j[on * 12 + k].GetDouble() - e[k].GetDouble();
        var far = Math.Sqrt(X(0) * X(0) + X(2) * X(2));
        var state = view.GetProperty("state").GetString();
        var standing = state is not "in_car" and not "exiting";
        if (standing && outAt < 0) outAt = t;
        var wantYaw = (float)Math.Atan2(-X(0), -X(2));
        // Down the road first, then at him.
        if (e[2].GetDouble() < 3.6 && !standing) wantYaw = (float)Math.Atan2(-(-2.75 - e[0].GetDouble()), -(5.5 - e[2].GetDouble()));
        yaw += (float)Math.Atan2(Math.Sin(wantYaw - yaw), Math.Cos(wantYaw - yaw)) * 0.12f;
        pitch += ((float)Math.Atan2(X(1) + (on == 2 ? 0.05 : 0), Math.Max(far, 0.6)) * 0.85f - pitch) * 0.12f;

        var close = standing ? tasedAt > 0 && t > tasedAt + 60 ? 1.0 : 2.4 : 1.25;
        if (t > 75 && far > close) p["move"] = new JsonObject { ["x"] = 0, ["z"] = 1 };
        else if (standing && tasedAt < 0 && far < 1.9) p["move"] = new JsonObject { ["x"] = 0, ["z"] = -1 };

        var lines = view.GetProperty("lines").EnumerateArray().Select(l => l.GetProperty("id").GetString()!).ToArray();
        if (!standing && far < 1.6 && t % 150 == 0 && lines.Length > 0)
        {
            var ask = lines.FirstOrDefault(l => l.StartsWith("ask:")) ?? lines[0];
            p["line"] = ++said < 4 ? ask : "out";
        }
        if (outAt > 0 && t == outAt + 60) p["line"] = "hands";
        if (outAt > 0 && t > outAt + 75 && !drawn) { p["weapon"] = 2; drawn = true; }
        if (outAt > 0 && tasedAt < 0 && t == outAt + 130) { p["fire"] = true; tasedAt = t; }
        if (tasedAt > 0 && t > tasedAt + 100 && view.GetProperty("cuff").GetBoolean()) p["interact"] = true;
        if (tasedAt > 0 && t > tasedAt + 330 || t > 30 * 75) Done = true;
    }
}
