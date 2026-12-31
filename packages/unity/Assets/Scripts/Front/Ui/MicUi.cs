using System;

namespace PaidLeave.Front
{
    /// The microphone as the test in the settings uses it (`createCapture` in mic/capture.ts).
    public interface IMicCapture
    {
        /// Asks for the microphone; `then` hears whether there is one.
        void Open(Action<bool> then);
        /// idle, opening, ready, denied (said no) or none (no microphone).
        string State { get; }
        /// 0 to 1: how loud the last moments were.
        double Level { get; }
        void Begin();
        void Decay(double dt);
        void Close();
    }

    /// The mic test in the settings (ui/micUi.ts): asks only after the player clicks, shows how loud it is, and says in plain words
    /// what is wrong.
    public static class MicUi
    {
        /// What it needs of the microphone's own code (mic/capture.ts, mic/store.ts).
        public sealed class Hooks
        {
            public Func<IMicCapture> CreateCapture;
            /// Whose voice the replay plays: real, game or muted.
            public Func<string> ReplayVoice;
            public Action<string> SetReplayVoice;
            /// "Delete my voice".
            public Action DeleteAll;
        }

        public static void Bind(Hooks mic)
        {
            var (btn, bar, msg) = (Doc.ById("micTestSet"), Doc.ById("micTestBar"), Doc.ById("micTestMsg"));
            if (Doc.ById("replayVoiceSel") is { } sel)
            {
                sel.Value = mic.ReplayVoice();
                sel.On("change", () => mic.SetReplayVoice(sel.Value));
            }
            Doc.ById("micDeleteBtn")?.On("click", () =>
            {
                mic.DeleteAll();
                if (msg != null) msg.TextContent = "Your voice is deleted.";
            });
            if (btn == null || bar == null || msg == null) return;
            var cap = mic.CreateCapture();
            double loudest = 0, until = 0;
            void Loop()
            {
                cap.Decay(0.016);
                loudest = Math.Max(loudest, cap.Level);
                bar.Style["width"] = $"{Js.Str(Js.Round(cap.Level * 100))}%";
                if (Clock.Now < until)
                {
                    Clock.RequestFrame(Loop);
                    return;
                }
                cap.Close();
                bar.Style["width"] = "0";
                msg.TextContent = loudest < 0.04
                    ? "Too quiet: I couldn't hear you. Move closer, check the right mic is chosen, or turn it up."
                    : "Heard you. Mic mode is ready.";
            }
            btn.On("click", () =>
            {
                msg.TextContent = "Asking for your microphone... say something for 4 seconds.";
                cap.Open(ok =>
                {
                    if (!ok)
                    {
                        msg.TextContent = cap.State == "none"
                            ? "No microphone found. You can keep playing with T and the wheel."
                            : "The microphone is blocked. Allow this game to use it: on a Mac in System Settings, Privacy & Security, Microphone; on Windows in Settings, Privacy & security, Microphone. Then start the game again. You can keep playing with T and the wheel.";
                        return;
                    }
                    cap.Begin();
                    loudest = 0;
                    until = Clock.Now + 4000;
                    Clock.RequestFrame(Loop);
                });
            });
        }
    }
}
