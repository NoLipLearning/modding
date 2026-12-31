using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

namespace PaidLeave.Online
{
    /// How the co-op connection is doing, in one word, for the HUD colour and the readout.
    public enum LagGrade { Good, Ok, Bad }

    /// How hard the co-op server is working (`ServerLoad` in sim/src/net.ts).
    public sealed class ServerLoad
    {
        /// Average and worst time one server tick took over the last few seconds (ms).
        public double TickMs, TickMaxMs;
        /// Share of the tick budget the average tick uses, 0 to 1 and over.
        public double Busy;
        /// Ticks the server had to skip because it fell behind, and rooms with a call under way.
        public double Skipped, Rooms;

        public static ServerLoad From(Json j) => j == null ? null : new ServerLoad
        {
            TickMs = j.Sum("tickMs"), TickMaxMs = j.Sum("tickMaxMs"), Busy = j.Sum("busy"), Skipped = j.Sum("skipped"), Rooms = j.Sum("rooms"),
        };
    }

    public sealed class LagSummary
    {
        /// Round trips to the server (ms) over the last minute or so.
        public sealed class Trips { public double Last, Avg, Min, Max, Jitter; public int Samples; }
        public Trips Ping;
        public ServerLoad Server;
        /// Times this computer fell out of step with the server and had to reload the call.
        public int Resyncs;
        /// Server ticks waiting to be played (the smoothing buffer); high means ticks arrive in bursts.
        public int Buffered;
        public LagGrade Grade;
        /// One plain sentence on what the numbers mean.
        public string Verdict;
    }

    /// Collects ping replies, server load and resyncs for the co-op lag readout.
    public sealed class LagMeter
    {
        const int Keep = 30;
        readonly List<double> pings = new List<double>();
        ServerLoad server;
        int resyncs, buffered;

        public void Pong(double ms, ServerLoad load = null)
        {
            pings.Add(ms);
            if (pings.Count > Keep) pings.RemoveAt(0);
            if (load != null) server = load;
        }

        public void Resync() => resyncs++;
        public void Buffer(int n) => buffered = n;
        public double Last => pings.Count > 0 ? pings[pings.Count - 1] : 0;

        public LagSummary Summary()
        {
            var n = pings.Count;
            var avg = n > 0 ? pings.Aggregate(0.0, (a, b) => a + b) / n : 0;
            // Jitter: the average change from one ping to the next.
            double jit = 0;
            for (var i = 1; i < n; i++) jit += Math.Abs(pings[i] - pings[i - 1]);
            var ping = new LagSummary.Trips
            {
                Last = Js.Round(Last),
                Avg = Js.Round(avg),
                Min = Js.Round(n > 0 ? pings.Min() : 0),
                Max = Js.Round(n > 0 ? pings.Max() : 0),
                Jitter = Js.Round(n > 1 ? jit / (n - 1) : 0),
                Samples = n,
            };
            var (grade, verdict) = Lag.Judge(ping.Avg, ping.Jitter, server, resyncs);
            return new LagSummary { Ping = ping, Server = server, Resyncs = resyncs, Buffered = buffered, Grade = grade, Verdict = verdict };
        }
    }

    public static class Lag
    {
        /// Turns the numbers into a grade and a sentence a non-programmer can act on.
        public static (LagGrade grade, string verdict) Judge(double avgPing, double jitter, ServerLoad server, int resyncs)
        {
            if (server != null && (server.Busy >= 0.8 || server.Skipped > 0))
                return (LagGrade.Bad, "The server is overloaded: it can’t keep up with the game.");
            if (resyncs >= 3) return (LagGrade.Bad, "This computer keeps falling out of step with the server.");
            if (avgPing >= 200) return (LagGrade.Bad, "The trip to the server is slow (far away, or a weak connection).");
            if (jitter >= 60) return (LagGrade.Bad, "The connection is uneven: messages arrive in bursts.");
            if (avgPing >= 110 || jitter >= 30 || server != null && server.Busy >= 0.5) return (LagGrade.Ok, "Playable, with some delay.");
            return (LagGrade.Good, "The connection looks healthy.");
        }

        /// The text "Copy lag report" puts on the clipboard. `when`: milliseconds since 1970.
        public static string Report(LagSummary s, string room, int players, double when, double? fps = null)
        {
            var (p, v) = (s.Ping, s.Server);
            var lines = new List<string>
            {
                $"Paid Leave PD co-op lag report, {Text.Iso(when)}",
                $"Room {room}, {players} {(players == 1 ? "player" : "players")}",
                $"Verdict: {s.Grade.ToString().ToUpperInvariant()}. {s.Verdict}",
                $"Ping: {Js.Str(p.Avg)} ms average (last {Js.Str(p.Last)}, best {Js.Str(p.Min)}, worst {Js.Str(p.Max)}), jitter {Js.Str(p.Jitter)} ms, {p.Samples} samples",
                v != null
                    ? $"Server: {Js.Str(v.TickMs)} ms per tick (worst {Js.Str(v.TickMaxMs)}), {Js.Str(Js.Round(v.Busy * 100))}% busy, {Js.Str(v.Skipped)} skipped ticks, {Js.Str(v.Rooms)} {(v.Rooms == 1 ? "call" : "calls")} running"
                    : "Server: no numbers yet (an older server, or no reply)",
                $"Resyncs: {s.Resyncs}, buffered ticks: {s.Buffered}",
            };
            if (fps is { } f) lines.Add($"This computer: {Js.Str(Js.Round(f))} fps");
            return string.Join("\n", lines);
        }
    }
}
