using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// A Patrol Shift as its officer needs it (bridge/front/shift.ts).
    public sealed class ShiftFacts
    {
        public sealed class Call { public string Kind, Address; public Vec3 At; }
        public double T, Length;
        /// A call dispatch waits for an answer on, since when. `Ride`: the ride-along, where it never times out.
        public bool Offered, Ride;
        public double OfferedAt;
        /// Going home and no call: the shift can be signed off. `ByeAt`: asked once already (free roam), when.
        public bool Home, OnCall, FreeRoam, Seated;
        public double? ByeAt;
        public string Name;
        /// The call they are at, or on their way to (as dispatch told it).
        public Call Scene, Way;
        public Vec3 Pos, Station;
        public List<string> Mods;

        public static ShiftFacts Read(Json j)
        {
            if (!HudRead.Has(j)) return null;
            Call Get(string name) => !HudRead.Has(j[name]) ? null : new Call { Kind = j[name].Str("kind"), Address = j[name].Str("address"), At = j[name].Place("at") };
            return new ShiftFacts
            {
                T = j.Num("t"), Length = j.Num("length"), Offered = j["offeredAt"] is { IsNumber: true }, OfferedAt = j.Num("offeredAt"), Ride = j.Flag("ride"),
                Home = j.Flag("home"), OnCall = j.Flag("onCall"), FreeRoam = j.Flag("freeRoam"), Seated = j.Flag("seated"), ByeAt = j.Maybe("byeAt"), Name = j.Str("name"),
                Scene = Get("scene"), Way = Get("way"), Pos = j.Place("pos"), Station = j.Place("station"), Mods = j["mods"].Items.Select(m => m.Text).ToList(),
            };
        }
    }

    /// The Patrol Shift's part of the display (packages/client/src/hud/shift.ts): while dispatch waits, the loudest thing on the screen is
    /// the answer prompt; and only while the officer sits in the car, its small terminal with the call, its address, which way and
    /// how far, and what is left of the shift.
    public static class ShiftHud
    {
        // From the rules: how long dispatch waits, and how long a sign-off may take (s).
        const double OfferFor = 30, SignOffS = 6;

        static string Hm(double s)
        {
            var t = Math.Max(0, Math.Ceiling(s / 60));
            return $"{Js.Str(Math.Floor(t / 60))}h {Js.Str(t % 60).PadLeft(2, '0')}m";
        }

        static readonly string[] Winds = { "N", "NE", "E", "SE", "S", "SW", "W", "NW" };
        /// "0.4 km NE": north is -z.
        static string Bearing(Vec3 from, Vec3 to)
        {
            double dx = to.X - from.X, dz = to.Z - from.Z;
            return $"{Js.Fixed(HudRead.Hypot(dx, dz) / 1000, 1)} km {Winds[(int)Js.Round(Math.Atan2(dx, -dz) / (Math.PI / 4)) & 7]}";
        }

        /// Where it was drawn last (null: nobody sits in the car).
        public static Box Mdt { get; private set; }
        /// Where the foot of the small screen stood in the last picture, and during which line.
        static string raisedFor;
        static double raisedTo;
        static double MdtWidth => Scale.Fs(300);
        /// Where the car's terminal begins: the captions stay left of it.
        public static double MdtLeft => Draw.W - 34 - MdtWidth;

        /// How many letters fit on one line of the car's terminal.
        const int MdtChars = 28;
        /// A long name or address on as many of its lines as it needs.
        public static List<string> MdtLines(string s)
        {
            var all = new List<string>();
            foreach (var word in s.Split(' '))
                if (all.Count > 0 && all[all.Count - 1].Length + 1 + word.Length <= MdtChars) all[all.Count - 1] += " " + word;
                else all.Add(word);
            return all;
        }

        public static void DrawShiftHud(Pen pen, ShiftFacts s, string answerKey = "Y")
        {
            // Under dispatch's line, never on it: with big text that strip reaches further down.
            double Under() => Math.Max(150, (Draw.RadioStrip()?.Bottom ?? 0) + Scale.Fs(24) + 8);
            if (s.Offered)
                // On the ride-along the sergeant's panel sits where the prompt goes.
                Prompt.DrawPrompt(pen, answerKey, "Answer the call", Draw.W / 2, s.Ride ? 340 : Under(), 24, ring: s.Ride ? 1 : 1 - (s.T - s.OfferedAt) / OfferFor, pulse: 0.5 + 0.5 * Math.Sin(s.T * 3.2));
            // The last call is done: drive back, or say so on the radio and be done.
            if (s.Home && !s.OnCall) Prompt.DrawPrompt(pen, answerKey, "Sign off", Draw.W / 2, Under(), 22);
            // Free roam ends when you say so, and it asks once before it does.
            if (s.ByeAt is { } bye && !s.Offered)
                Prompt.DrawPrompt(pen, answerKey, "Press again to sign off", Draw.W / 2, Under(), 22, ring: Math.Max(0, 1 - (s.T - bye) / SignOffS));
            Mdt = null;
            if (!s.Seated) return;
            const string bright = "#d8ffe2", dim = "rgba(216,255,226,.6)";
            var lines = new List<(string text, string color)> { ($"MDT  {(s.Name ?? "Unit 12").ToUpperInvariant()}", "#7fd69a") };
            var call = s.Scene ?? s.Way;
            if (call != null)
            {
                foreach (var l in MdtLines(call.Kind.ToUpperInvariant()).Concat(MdtLines(call.Address))) lines.Add((l, bright));
                if (s.Scene == null) lines.Add((Bearing(s.Pos, call.At), bright));
            }
            else if (s.Home)
            {
                lines.Add(("BACK TO THE STATION", bright));
                lines.Add((Bearing(s.Pos, s.Station), bright));
            }
            else lines.Add(("NO ACTIVE CALL", dim));
            if (s.FreeRoam)
            {
                lines.Add(($"ON DUTY {Hm(s.T)}", dim));
                lines.Add(($"{answerKey} TWICE TO SIGN OFF", dim));
            }
            else if (!s.Home) lines.Add(($"SHIFT {Hm(s.Length - s.T)} LEFT", dim));
            foreach (var id in s.Mods) lines.Add(($"+ {Mod.ById(id).Name.ToUpperInvariant()}", "#e8c26a"));
            double bw = MdtWidth, lh = Scale.Fs(22), bh = lines.Count * lh + 16;
            // Above the "F8 Bug?" button, which has the corner.
            double x = MdtLeft, y = Draw.H - 60 - bh;
            // And above a caption that reaches this far (with big text they can't be narrow enough to stay beside it).
            if (Draw.CaptionPanel() is { } said && said.X1 > x - 8 && said.Y0 < y + bh + 8) y = said.Y0 - 8 - bh;
            // An older caption goes in the middle of a line: the screen comes down only once that line is over.
            if (Fit.Saying != null && Fit.Saying == raisedFor) y = Math.Min(y, raisedTo - bh);
            if (!Scale.IsMeasuring()) (raisedFor, raisedTo) = (Fit.Saying, y + bh);
            Mdt = new Box(x, y, x + bw, y + bh);
            pen.FillStyle = "rgba(8,14,10,.88)";
            pen.FillRect(x, y, bw, bh);
            pen.StrokeStyle = "rgba(160,170,165,.7)";
            pen.LineWidth = 3;
            pen.StrokeRect(x, y, bw, bh);
            for (var i = 0; i < lines.Count; i++) Draw.Txt(pen, Js.Head(lines[i].text, MdtChars), x + 12, y + Scale.Fs(26) + i * lh, 16, lines[i].color, "left", Draw.Mono, "500");
        }
    }
}
