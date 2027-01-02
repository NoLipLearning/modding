using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Core;

namespace PaidLeave.Front
{
    /// Co-op: the room on the menu, the line over a call, the voices on the pause screen, and what the room does to this player.
    /// The server steps the call, this side plays its copy as one of the officers.
    public sealed partial class Menus
    {
        CoopPanelUi panel;
        El coopHud, lagWrap, lagBox, copyLag, pauseVoice;
        double lagShownAt = double.NegativeInfinity, watchClock;

        /// What the co-op screen's buttons do.
        sealed class ForRoom : ICoopActions
        {
            readonly Menus m;
            public ForRoom(Menus menus) => m = menus;
            public void Mute(string id, bool on) => m.d.Voice.Mute(id, on);
            public bool Muted(string id) => m.d.Voice.Muted(id);
            public void SetVolume(string id, double v) => m.d.Voice.SetVolume(id, v);
            public double Volume(string id) => m.d.Voice.Volume(id);
            public void Host(string name) => m.d.Room.Host(name, m.CoopPick());
            public void Join(string code, string name) => m.d.Room.Join(code, name);
            public void Start() => m.d.Room.Start(m.CoopPick());
            public void StartShift()
            {
                var shift = Json.Object();
                Mutators(shift);
                if (m.Settings.LongShift) shift["length"] = LongShift;
                Shift(shift);
            }
            public void StartRoam()
            {
                var shift = Json.Object(("freeRoam", true));
                Mutators(shift);
                Shift(shift);
            }
            void Mutators(Json shift)
            {
                if (m.Settings.Mutators.Count > 0) shift["mods"] = Texts(m.Settings.Mutators);
            }
            void Shift(Json shift)
            {
                var pick = m.CoopPick();
                pick["shift"] = shift;
                m.d.Room.Start(pick);
            }
            public void StartHorde() => m.d.Room.Start(m.HordePick());
            public void StartMarch() => m.d.Room.Start(m.MarchPick());
            public bool HordeFound() => HordeHud.HordeFound();
            public void StepIn() => m.d.Room.StepIn();
            public void Leave() => m.LeaveRoom();
            public void Save() => m.Settings.Save();
        }

        partial void BindRoom()
        {
            coopHud = Doc.ById("coopHud");
            // The pause screen's connection box, and the report that is pasted after a laggy session.
            lagWrap = Doc.ById("pauseLag");
            lagBox = Doc.ById("pauseLagBox");
            copyLag = Doc.ById("copyLagBtn");
            copyLag.On("click", () => ClipUi.CopyText(d.Room.LagReport(), ok =>
            {
                copyLag.TextContent = ok ? "Copied" : "Copy failed";
                Clock.SetTimeout(() => copyLag.TextContent = "Copy lag report", 1600);
            }));
            pauseVoice = Doc.ById("pauseVoice");
            panel = new CoopPanelUi(d.Room, Settings, new ForRoom(this), d.Mic, d.Lan);
        }

        /// The page was closed in the middle of a co-op game: straight back in, unless the link is for another room.
        partial void TakeSeatAgain()
        {
            var invited = AddressUi.Get("room")?.ToUpperInvariant();
            var seat = d.Room.SavedSeat;
            if (seat != null && (string.IsNullOrEmpty(invited) || invited == seat) && d.Room.ComeBack())
            {
                menu.Go("coop");
                RoomSays("Your seat is saved. Getting you back in.");
            }
        }

        partial void LeaveRoom()
        {
            if (d.Room.Status == "idle") return;
            d.Voice.Stop();
            d.Room.Leave();
            panel.Refresh();
            panel.Status("");
        }

        partial void RoomSays(string text) => panel?.Status(text);

        /// After a co-op call only the host can run the next one: the others' button says where it goes.
        partial void LabelAgain()
        {
            var b = Doc.ById("againBtn");
            if (b?.FirstChild == null || !(d.Room.HasWorld || d.Room.HasShift)) return;
            b.Data["own"] ??= b.FirstChild.TextContent ?? "";
            var runs = d.Room.IsHost && d.Room.Status != "closed";
            b.FirstChild.TextContent = runs ? b.Data["own"] : d.Room.Status == "closed" ? "Back to co-op " : "Back to the lobby ";
            if (!runs) b.RemoveAttribute("title");
        }

        void ShowCoopHud(bool lost)
        {
            // The pause card has its own connection box (and its title sits where this line is).
            // A line from dispatch has the same place at the top: the status waits, or goes under it when it matters.
            var radio = Draw.RadioStrip();
            var waits = radio != null && !lost && !d.Voice.Talking;
            coopHud.Hidden = Mode != "play" || !Now.Coop || pauseUi.Visible || waits;
            var top = "";
            if (radio != null && !coopHud.Hidden)
            {
                var r = calls.Picture;
                top = Js.Str(Js.Round(r.top + radio.Bottom / 720 * r.height + 8) / UiScaleUi.Now) + "px";
            }
            coopHud.Style["top"] = top;
            coopHud.ClassList.Toggle("lost", lost);
            coopHud.Data["lag"] = lost ? "bad" : d.Room.Lag()["grade"].Say();
            coopHud.TextContent = lost ? "Connection lost. Your seat is saved. Getting you back in. Esc: leave" : CoopHudUi.Text(d.Room, d.Voice);
        }

        /// The pause screen's team voices: a volume and mute per teammate, and what is wrong if anything.
        void ShowPauseVoice()
        {
            if (pauseVoice == null) return;
            var mates = d.Room.Players.Where(p => p.id != d.Room.Id).ToList();
            pauseVoice.Hidden = !Now.Coop || mates.Count == 0;
            if (pauseVoice.Hidden) return;
            var host = d.Room.Players.Count > 0 ? d.Room.Players[0].id : null;
            Doc.ById("pauseMates").ReplaceChildren(VoiceUi.TeammateRows(mates, d.Room.Id, host, d.Voice).ToArray<Node>());
            Doc.ById("pauseVoiceNote").TextContent = d.Voice.Trouble();
        }

        partial void TurnRoom(PlayState now)
        {
            if (Mode == "play")
            {
                if (!now.Coop)
                {
                    coopHud.Hidden = true;
                    return;
                }
                // Out of the room with its call still on the screen: nothing moves it any more.
                if (d.Room.Status == "idle")
                {
                    pauseUi.Hide();
                    StopPlay();
                    ToCoop();
                    RoomSays("You left the room.");
                    return;
                }
                d.Voice.Update();
                ShowCoopHud(d.Room.Status != "playing" && d.Room.Status != "ended");
                if (pauseUi.Visible && now.Now - lagShownAt > 500)
                {
                    lagShownAt = now.Now;
                    LagPanelUi.Render(lagBox, d.Room.Lag());
                }
                return;
            }
            coopHud.Hidden = true;
            if (Mode == "video") SendWatch(now);
        }

        /// The host's video, for the others: every change at once, and a beat for late arrivals and clients coming back from stalls.
        void SendWatch(PlayState now)
        {
            if (!HostingWatch || d.Videos.ShowsBest) return;
            watchClock += now.Dt;
            var state = d.Videos.WatchState();
            static double Or0(Json s, string name) => s[name] is { IsNumber: true } v ? v.Number : 0;
            bool Changed(string name) => sentWatch[name].Say() != state[name].Say();
            var hold = state["holdIndex"] is { IsNumber: true } h ? h.Number : -1;
            if (sentWatch == null
                || watchClock >= (state["phase"].Say() == "play" && !state["paused"].Yes() ? 0.1 - 1e-8 : 0.25)
                || Changed("phase") || Changed("dispatch") || Changed("holdIndex")
                || hold >= 0 && Or0(sentWatch, "elapsed") < 1.5 && Or0(state, "elapsed") >= 1.5
                || Changed("paused") || Changed("seekId")
                || Math.Abs(sentWatch["t"].Num() - state["t"].Num()) > 1)
            {
                watchClock = 0;
                sentWatch = state;
                var told = state.Copy();
                if (watchN is { } n) told["n"] = n;
                d.Room.Watch(told);
            }
        }

        partial void RoomChanged()
        {
            panel.Refresh();
            LabelAgain();
            d.Voice.Sync();
        }

        /// A co-op call or shift starts (or you joined one under way): first what is in its way goes.
        partial void CoopStarting()
        {
            sounds.Wake();
            MakeWayUi.MakeWay(Mode == "video", d.Videos.Exit, ReviewUi.Hide, () => HideSceneCard());
            declined = false;
        }

        partial void CoopStarted(bool shift, int me, IReadOnlyList<string> mods)
        {
            d.Voice.Start();
            Playing();
            var names = d.Room.Names;
            RoomSays($"On the {(shift ? "shift" : "call")} as {(me >= 0 && me < names.Count ? names[me] : null) ?? "an officer"}.");
            if (shift && mods != null && mods.Count > 0)
                DailyUi.ShowShiftCard("Mutators on", "Your rules. Your fault.", "The host's shift, the host's mutators.", mods.ToList());
        }

        partial void RoomClosed()
        {
            d.Voice.Stop();
            RoomSays(d.Room.Rejoining
                ? "Connection lost. Your seat is saved. Getting you back in."
                : "Disconnected from the co-op server.");
            if (Mode == "play" && Now.Coop) ShowCoopHud(true);
            panel.Refresh();
            LabelAgain();
        }

        /// The host ended the call early: whoever is still on it goes back to the lobby. A call that finished normally shows its
        /// review instead (the play gets there first).
        partial void RoomEnded()
        {
            var (callShift, callWorld) = (Now.Shift, Now.World);
            Clock.SetTimeout(() =>
            {
                var at = Now;
                if (Mode != "play" || !at.Coop) return;
                // A new call started in the meantime: this end belongs to the old one.
                if (at.Shift != callShift || callShift == 0 && at.World != callWorld) return;
                if (at.Over) return;
                // A scene of their own: the friend reads where the film went.
                if (callWorld != 0 && at.World == callWorld && at.Act != null) EndScene(at.Act);
                else
                {
                    StopPlay();
                    ToMenu();
                }
                RoomSays("The host ended the call. Back in the lobby.");
            }, 400);
        }

        /// The call on screen can't go on: never leave the player looking at a frozen one.
        partial void RoomStranded(string why)
        {
            if (why == "back")
            {
                RoomSays("You are back in the room.");
                return;
            }
            var text = why == "over"
                ? "The call ended while you were away. Back in the lobby."
                : why == "reopened"
                    ? "Your room had closed. It is open again with the same code, so start the call again."
                    : "The room is gone, so the call could not go on. Host a new one or join a friend.";
            if (why == "gone") LeaveRoom();
            if (Mode == "play" && Now.Coop)
            {
                StopPlay();
                ToCoop();
            }
            RoomSays(text);
        }

        /// Watching together: the host's video drives everyone's.
        partial void RoomWatch(Json state)
        {
            var on = state?["on"];
            if (on == null || !(on.IsTrue || on.IsFalse)) return;
            if (on.IsFalse)
            {
                if (Mode == "video" && Following) d.Videos.Exit();
                declined = false;
                return;
            }
            if (declined) return;
            // Open the same video the host opened: after a shift that is the call they picked.
            var n = state["n"];
            bool Same() => n == null ? watchN == null : n.IsNumber && watchN == n.Number;
            var sameCall = n == null || Same();
            if (Mode == "review" || Mode == "video" && Following && !sameCall)
            {
                if (n != null && lastShift != null) WatchShift(n.Number);
                else if (lastCall != null && lastReview != null) WatchCall();
                Following = Mode == "video";
            }
            if (Mode != "video" || !Following) return;
            if (Same()) d.Videos.Follow(state);
        }
    }
}
