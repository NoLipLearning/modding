using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// What the teammate rows need from the voice link.
    public interface IVoiceControls
    {
        void Mute(string id, bool on);
        bool Muted(string id);
        void SetVolume(string id, double v);
        double Volume(string id);
    }
    /// The microphone, for the lobby's test.
    public interface IMicInput
    {
        /// Asks for it, and answers once: here it is, or no.
        void Open(Action<IMicStream> yes, Action no);
    }
    public interface IMicStream
    {
        /// The last moment as a browser's analyser tells it: a byte for each sample, silence is 128.
        void Last(byte[] to);
        void Close();
    }

    public static class VoiceUi
    {
        /// One row per teammate: a Mute button and a volume slider (0 to 200%), for the lobby and the pause screen (plan O7).
        /// `players` are everyone in the room; your own row has no controls.
        public static List<El> TeammateRows(IEnumerable<(string id, string name)> players, string me, string hostId, IVoiceControls ctl) => players.Select(p =>
        {
            var li = Doc.El("li", "mate");
            var ping = Doc.El("span", "matePing");
            ping.Data["ping"] = p.id;
            li.Append(Doc.El("span", "mateName", $"{p.name}{(p.id == hostId ? " (host)" : "")}{(p.id == me ? " (you)" : "")}"), ping);
            if (p.id == me) return li;
            var vol = Doc.Create("input");
            vol.Type = "range";
            vol.Min = "0";
            vol.Max = "200";
            vol.Step = "10";
            vol.Value = Js.Str(Js.Round(ctl.Volume(p.id) * 100));
            vol.ClassName = "mateVol";
            vol.SetAttribute("aria-label", p.name + "'s voice volume");
            vol.Title = vol.Value + "%";
            vol.On("input", () =>
            {
                ctl.SetVolume(p.id, Js.Num(vol.Value) / 100);
                vol.Title = vol.Value + "%";
            });
            var b = Doc.Create("button");
            b.Type = "button";
            b.ClassName = "mute";
            void Label()
            {
                var m = ctl.Muted(p.id);
                b.TextContent = m ? "Unmute" : "Mute";
                vol.Disabled = m;
            }
            Label();
            b.On("click", () =>
            {
                ctl.Mute(p.id, !ctl.Muted(p.id));
                Label();
            });
            li.Append(vol, b);
            return li;
        }).ToList();

        /// A ping in words for the lobby: the number and how it will feel (`good`, `ok`, `bad`).
        public static (string text, string grade) PingWord(double? ms)
        {
            if (!(ms is { } n)) return ("", "");
            var grade = n < 110 ? "good" : n < 200 ? "ok" : "bad";
            return ($"{Js.Str(Js.Round(n))} ms{(grade == "bad" ? " (laggy)" : "")}", grade);
        }
        /// Fills each row's ping without rebuilding them, so sliders keep working.
        public static void UpdatePings(El root, Func<string, double?> pingOf)
        {
            foreach (var e in root.QuerySelectorAll(".matePing"))
            {
                var (text, grade) = PingWord(pingOf(e.Data["ping"] ?? ""));
                e.TextContent = text;
                e.Data["grade"] = grade;
                e.Title = text != "" ? "Round trip to the co-op server" : "";
            }
        }

        /// Above this level the mic test says it hears you.
        public const double HeardLevel = 0.12;
        /// net/voiceMix.ts: how loud those bytes are, 0 to 1. Speech is stretched so that talking fills most of the bar.
        public static double MicLevel(byte[] bytes)
        {
            if (bytes.Length == 0) return 0;
            var sum = 0.0;
            foreach (var b in bytes)
            {
                var v = (b - 128) / 128.0;
                sum += v * v;
            }
            return Math.Min(1, Math.Sqrt(sum / bytes.Length) * 4);
        }
    }

    /// The lobby's mic test: a live level bar, and it says when it hears you. Stops on its own after 15 seconds, or when pressed
    /// again. Uses its own sound, so it never goes to your teammates.
    public sealed class LobbyMicUi
    {
        readonly El button, bar, note, fill;
        IMicStream stream;
        int frames, raf, timer;
        /// The frames asked for and not called off.
        readonly HashSet<int> due = new HashSet<int>();
        bool heard;

        public LobbyMicUi(El button, El bar, El note, IMicInput mic)
        {
            (this.button, this.bar, this.note) = (button, bar, note);
            fill = bar.QuerySelector("i") ?? bar;
            button.On("click", () =>
            {
                if (stream != null)
                {
                    Stop();
                    return;
                }
                note.TextContent = "Allow the microphone…";
                mic.Open(Listen, () => note.TextContent = "The microphone is blocked. Allow this game to use it: on a Mac in System Settings, Privacy & Security, Microphone; on Windows in Settings, Privacy & security, Microphone. Then start the game again.");
            });
        }
        void Listen(IMicStream s)
        {
            stream = s;
            var buf = new byte[1024];
            heard = false;
            bar.Hidden = false;
            button.TextContent = "Stop the test";
            note.TextContent = "Say something.";
            void Tick()
            {
                s.Last(buf);
                var lvl = VoiceUi.MicLevel(buf);
                fill.Style["width"] = Js.Str(Js.Round(lvl * 100)) + "%";
                if (!heard && lvl > VoiceUi.HeardLevel)
                {
                    heard = true;
                    note.TextContent = "Loud and clear. Your team will hear you.";
                }
                var id = raf = ++frames;
                due.Add(id);
                Clock.RequestFrame(() => { if (due.Remove(id)) Tick(); });
            }
            Tick();
            timer = Clock.SetTimeout(() =>
            {
                if (!heard) note.TextContent = "Nothing heard. Check which mic this computer uses, or unmute it.";
                Stop();
            }, 15000);
        }
        public void Stop()
        {
            due.Remove(raf);
            Clock.Clear(timer);
            stream?.Close();
            stream = null;
            fill.Style["width"] = "0%";
            bar.Hidden = true;
            button.TextContent = "Test your mic";
        }
    }
}
