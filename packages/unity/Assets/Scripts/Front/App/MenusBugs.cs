using System;
using PaidLeave.Core;

namespace PaidLeave.Front
{
    using FilmFile = PaidLeave.Core.FilmFile;
    /// The bug report and the clip of the last seconds that goes with it, and the pause screen it is part of.
    public sealed partial class Menus
    {
        /// How long a bug report's film may take on its way out (`sendClipToSentry`, when it is not told).
        const double BugFilmWaitMs = 60000;

        PauseUi pauseUi;
        El bugHint, bugView, bugSaveCopy, bugClipNote;
        /// The last seconds, taken when the bug screen opened and not sent yet.
        Later<FilmFile> pendingClip;
        /// The pause that is coming opens at the bug report.
        bool bugOnPause;

        bool BugOpen => pauseUi.Visible && bugView != null && !bugView.Hidden;

        /// F8, or the bug button that is always in the bottom right, opens the bug report: in a call it pauses first (the clip is
        /// kept); anywhere else (menus, lobby, results) it opens on its own.
        partial void BindBugs()
        {
            bugSaveCopy = Doc.ById("bugSaveCopy");
            bugClipNote = Doc.ById("bugClipNote");
            Doc.On("keydown", e =>
            {
                if (e.Code != "F8" || e.Repeat) return;
                e.PreventDefault();
                e.StopPropagation();
                OpenBugReport();
            });
            bugHint = Doc.ById("bugHint");
            bugView = Doc.Query("#pause section[data-view=\"bug\"]");
            bugHint?.On("click", e =>
            {
                e.StopPropagation();
                bugHint.Blur();
                OpenBugReport();
            });
        }

        void OpenBugReport()
        {
            // A new report never carries the last one's video, even if no picture was drawn since that closed.
            if (!pauseUi.Visible) pendingClip = null;
            if (Mode == "play" && Now.World != 0)
            {
                if (pauseUi.Visible) pauseUi.OpenBug();
                else
                {
                    bugOnPause = true;
                    calls.Pause();
                }
            }
            else if (!pauseUi.Visible) pauseUi.OpenBugAlone();
        }

        void ShowClipNote()
        {
            if (bugClipNote == null) return;
            var wrap = bugClipNote.Closest(".bugClip");
            if (pendingClip == null)
            {
                bugClipNote.TextContent = !Settings.BugClips
                    ? "Bug clips are off (Settings), so no video goes with this one."
                    : lastRun["rate"].Yes()
                        ? "The whole call is being filmed for its score, so no extra video goes with this one."
                        : !(Mode == "play" && Now.World != 0)
                            ? "Not in a call, so no video goes with this one. Just tell us what happened."
                            : d.Films.Supported
                                ? "No clip this time: the recording starts a few seconds into a call."
                                : "This computer can't record the game, so no video goes with this one.";
                if (wrap != null) wrap.Data["has"] = "no";
                return;
            }
            bugClipNote.TextContent = "Saving the last seconds of video…";
            pendingClip.Then(c =>
            {
                bugClipNote.TextContent = c != null
                    ? $"Video of the last {Js.Str(Js.Round(c.Seconds))} seconds is {(d.Reports.Sends ? "attached" : "ready and stays on this computer")} ({Mb(c)} MB, with sound)."
                    : "The video could not be saved this time.";
                if (wrap != null) wrap.Data["has"] = c != null ? "yes" : "no";
            });
        }

        /// The clip of the last seconds (taken when the bug screen opened) goes first: its number goes into the report.
        void ReportBug(string text, Action<bool, string> then)
        {
            void With(FilmFile clip)
            {
                pendingClip = null;
                var ctx = Context();
                if (clip == null)
                {
                    SendBug(text, ctx, "", then);
                    return;
                }
                var name = FilmName(clip.Ext);
                var copy = bugSaveCopy == null || bugSaveCopy.Checked;
                var kept = copy && Download(clip, name);
                static string Told(Json v) => v == null || v.Is == Json.Kind.Null ? "" : v.Say();
                var about = Json.Object(("build", d.Reports.Build), ("call", Told(ctx["call"])), ("seed", Told(ctx["seed"])));
                d.Reports.SendFilm(text, clip, name, about, null, null, BugFilmWaitMs, id =>
                {
                    var sent = !string.IsNullOrEmpty(id);
                    // A build that sends films makes no file the player did not ask for.
                    if (!d.Reports.Sends && !sent && !copy) kept = Download(clip, name);
                    var not = d.Reports.Sends ? ", not uploaded" : kept ? ", not uploaded (saved on the player's computer)" : ", not uploaded, and could not be saved";
                    ctx["clip"] = $"{Js.Str(clip.Seconds)} s, {Mb(clip)} MB, {name}{(sent ? ", Sentry feedback " + id : not)}";
                    var note = sent ? " The video clip went with it."
                        : d.Reports.Sends && !copy ? " The video could not be sent."
                        : !kept ? " The video could not be saved."
                        : $" The clip is in your Downloads as {name}.";
                    SendBug(text, ctx, note, then);
                });
            }
            if (pendingClip != null) pendingClip.Then(With);
            else With(null);
        }

        void SendBug(string text, Json ctx, string clipNote, Action<bool, string> then) => d.Reports.Send("bug", text, ctx, r =>
        {
            if (r["ok"].Yes())
            {
                then(true, $"{(r["issue"].Yes() ? $"Sent as report #{r["issue"].Say()}." : "Sent.")}{clipNote} Thank you!");
                return;
            }
            // Kept beside the saves, and sent again by itself (ReportDoor.cs).
            if (r["kept"].Yes())
            {
                then(true, $"{r["reason"].Say()} Your report is saved on this computer and goes out by itself later.{clipNote}");
                return;
            }
            // No server to take it: copy it, so it can be pasted to the developers instead.
            ClipUi.CopyText($"{text}\n\n{Context().Write(1)}", copied =>
                then(false, r["reason"].Say() + (copied ? " Your report is copied: paste it to us instead." : "")));
        });

        partial void BindPause() => pauseUi = PauseUi.Bind(Settings, SettingsChanged, new PauseUi.Hooks
        {
            Report = ReportBug,
            Resume = () => calls.Resume(),
            OpenBug = () =>
            {
                // Freeze the clip the moment the bug screen opens, so it shows the bug, not the typing.
                if (pendingClip == null && d.Films.Recording) pendingClip = new Later<FilmFile>(d.Films.Take);
                ShowClipNote();
            },
            Restart = sameSeed => Start(sameSeed ? lastRun : FreshSeed(lastRun)),
            Skip = () =>
            {
                MarkRideAlong();
                pauseUi.Hide();
                pendingClip = null;
                StopPlay();
                ToMenu();
            },
            Quit = QuitCall,
        });

        void QuitCall()
        {
            pauseUi.Hide();
            // A clip taken but not sent belongs to the call being left, not to the next bug report.
            pendingClip = null;
            var inCall = Now.Coop && d.Room.Status == "playing";
            if (inCall && d.Room.IsHost && Now.World != 0 && Now.Act != null)
            {
                var act = Now.Act;
                d.Room.Stop();
                EndScene(act);
                return;
            }
            StopPlay();
            // Co-op: back to the room's lobby, not out of the room. The host ends the call for everyone; a guest steps out and
            // joins the next one.
            if (inCall)
            {
                if (d.Room.IsHost) d.Room.Stop();
                else d.Room.StepOut();
                ToMenu();
                RoomSays(d.Room.IsHost
                    ? "Call ended. Start the next one when everyone is ready."
                    : "You stepped out. Your officer waits for you, out of harm.");
                return;
            }
            LeaveRoom();
            ToMenu();
        }

        /// Nobody plays, so nobody needs the bug button in the picture.
        public bool Filmed;

        partial void TurnBugs(PlayState now, double ms)
        {
            // The bug button stays in the corner everywhere, except over the bug report it opens and in a film.
            var bugOpen = BugOpen || Filmed;
            if (bugHint != null && bugHint.Hidden != bugOpen) bugHint.Hidden = bugOpen;
            // A clip taken but not sent goes with its report: the next report must not get the old video.
            if (!pauseUi.Visible) pendingClip = null;
            d.Films.Tick(ms, Settings.BugClips && Mode == "play" && now.World != 0 && !lastRun["rate"].Yes() && now.Act == null,
                Mode == "play" && now.Paused);
        }

        partial void TurnPause(PlayState now)
        {
            var bugOpen = BugOpen;
            if (Mode != "play")
            {
                if (!pauseUi.Visible || pauseUi.Alone) return;
                pauseUi.Hide();
                // The call ended under a bug report being written: it stays open, with its clip.
                if (bugOpen) pauseUi.OpenBugAlone("The call ended. Your report is still here.");
                else pendingClip = null;
                return;
            }
            // A call started under a bug report being written (co-op goes on without you): the report stays open, over the new call.
            var started = "";
            if (bugOpen && Now.World != 0 && !Now.Paused)
            {
                calls.Pause();
                pauseUi.Hide();
                bugOnPause = true;
                started = "A new call started. Your report is still here.";
            }
            var at = Now;
            if (at.Paused == pauseUi.Visible || pauseUi.Alone && at.World == 0) return;
            if (at.Paused)
            {
                // Nothing of the line being spoken should hang on, or leave the radio turned down.
                sounds.StopSpeech();
                if (lagWrap != null) lagWrap.Hidden = !at.Coop;
                lagShownAt = double.NegativeInfinity;
                ShowPauseVoice();
                pauseUi.Show(new PauseUi.Kind
                {
                    Coop = at.Coop,
                    Host = at.Coop && d.Room.IsHost,
                    Shift = at.Shift != 0,
                    Tutorial = at.World != 0 && at.Tutorial,
                    Daily = at.Shift != 0 && at.ShiftDaily && dailyRun != null ? dailyRun.Official ? "official" : "practice" : null,
                });
                if (bugOnPause) pauseUi.OpenBug(started);
                bugOnPause = false;
            }
            else
            {
                pauseUi.Hide();
                // Back to playing: a clip taken but not sent is dropped; recording carries on.
                pendingClip = null;
            }
        }
    }
}
