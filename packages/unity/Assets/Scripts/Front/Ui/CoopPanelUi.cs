using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// What the menus read of the connection (net/coop.ts).
    public interface ICoop
    {
        /// idle, connecting, lobby, playing, ended...
        string Status { get; }
        string Code { get; }
        /// This player's own id.
        string Id { get; }
        /// Everyone in the room, the host first.
        IReadOnlyList<(string id, string name)> Players { get; }
        bool IsHost { get; }
        /// A call is under way without this player, who can join it.
        bool CanStepIn { get; }
        /// A player's ping to the server, or null before one arrives.
        double? PingOf(string id);
        /// Every officer's name on the call, and the last ping.
        IReadOnlyList<string> Names { get; }
        double PingMs { get; }
        /// Where the game server is, and another one to use instead (null: the usual one again).
        string ServerUrl();
        void UseServer(string url);
        /// The link that brings a friend into this room.
        string JoinLink(string code);
        /// Asks a web address and says once whether it answered well.
        void Health(string url, Action<bool> then);
    }
    public interface ICoopActions : IVoiceControls
    {
        void Host(string name);
        void Join(string code, string name);
        void Start();
        /// Host only: a Patrol Shift, free roam or, once this computer has found the secret horde, Mandatory Overtime for the whole room.
        void StartShift();
        void StartRoam();
        void StartHorde();
        /// "Hot Air", the march in inflatable suits.
        void StartMarch();
        bool HordeFound();
        /// Back into the call the others are on.
        void StepIn();
        void Leave();
        void Save();
    }
    /// Whoever can run the co-op server on this very computer. `why`: null when it runs, else what went wrong.
    public interface ILanServer
    {
        void HostLan(Action<LanUi.Host, string> then);
        void StopLan();
    }

    /// The menu's co-op block: your name, host a room or join one by code, then the lobby with the code, an invite link, who is in,
    /// and (for the host) the start button.
    public sealed class CoopPanelUi
    {
        readonly ICoop coop;
        readonly Settings settings;
        readonly ICoopActions on;
        readonly El march;
        readonly ILanServer app;
        readonly El codeIn, statusEl, screen, players;
        readonly LobbyMicUi micTest;
        /// "Opening a room…" is up: it goes once you are in one.
        bool waiting;
        /// On this network (plan D5): the computer that runs the room, and whether it is this one.
        LanUi.Host lan;
        bool hostingLan;
        CoopOnlineUi online;

        static El Get(string id) => Doc.ById(id);
        /// `app`: null where this computer cannot run a server itself.
        public CoopPanelUi(ICoop coop, Settings settings, ICoopActions on, IMicInput mic, ILanServer app = null)
        {
            (this.coop, this.settings, this.on, this.app) = (coop, settings, on, app);
            var nameIn = Get("coopName");
            codeIn = Get("joinCode");
            statusEl = Get("coopStatus");
            players = Get("lobbyPlayers");
            nameIn.Value = settings.Name;
            nameIn.On("input", () =>
            {
                settings.Name = Js.Head(nameIn.Value, 16);
                on.Save();
            });
            Get("hostBtn").On("click", () =>
            {
                EndLan();
                Wait("Opening a room…");
                on.Host(Name);
            });
            var lanBtn = Get("lanHostBtn");
            if (app != null)
            {
                lanBtn.Hidden = false;
                Get("lanHostNote").Hidden = false;
                codeIn.Placeholder = "CODE or network code";
                lanBtn.On("click", HostHere);
            }
            Get("joinBtn").On("click", Join);
            codeIn.On("keydown", e => { if (e.Key == "Enter") Join(); });
            Get("copyLink").On("click", () =>
            {
                var link = lan != null ? LanUi.Code(lan, coop.Code) : coop.JoinLink(coop.Code);
                ClipUi.CopyText(link, ok => Status(!ok ? link
                    : lan != null ? "Code copied. Friends on your network type it under Join in their own game." : "Invite link copied. Send it to your partner."));
            });
            Get("coopStart").On("click", on.Start);
            Get("coopShift").On("click", on.StartShift);
            Get("coopRoam").On("click", on.StartRoam);
            Get("coopHorde").On("click", on.StartHorde);
            if (HotAirHud.Offered)
            {
                march = Doc.El("button", "btn2 wide", "Hot Air together");
                (march.Id, march.Type, march.Hidden) = ("coopMarch", "button", true);
                march.On("click", on.StartMarch);
                Get("coopHorde").After(march);
            }
            Get("coopBack").On("click", () =>
            {
                Wait("Getting you back in…");
                on.StepIn();
            });
            Get("leaveBtn").On("click", () =>
            {
                on.Leave();
                EndLan();
            });

            // Whether the co-op server is up, checked each time the Co-op screen opens. Who plays alone never asks.
            screen = Get("coopOnline").Closest("[data-screen]");
            if (screen != null) Watch.Attributes(screen, new[] { "hidden" }, OnShow);
            OnShow();
            micTest = new LobbyMicUi(Get("micTestBtn"), Get("micBar"), Get("micNote"), mic);
            Refresh();
            // Everyone's connection in the lobby, kept fresh while it shows (the server passes pings on every 2 s).
            Clock.SetInterval(() => { if (!Get("lobby").Hidden) VoiceUi.UpdatePings(players, coop.PingOf); }, 2000);
        }

        string Name => settings.Name.Trim() is var n && n != "" ? n : "Officer";
        public void Status(string text)
        {
            waiting = false;
            statusEl.TextContent = text;
        }
        void Wait(string text)
        {
            Status(text);
            waiting = true;
        }
        void EndLan()
        {
            if (hostingLan) app?.StopLan();
            hostingLan = false;
            lan = null;
            coop.UseServer(null);
        }
        void HostHere()
        {
            Status("Starting the game server on this computer…");
            app.HostLan((at, why) =>
            {
                if (at == null)
                {
                    Status("Could not host on this network: " + why);
                    return;
                }
                lan = at;
                hostingLan = true;
                // This computer talks to its own server directly; friends use the address in the code.
                coop.UseServer(LanUi.Ws(new LanUi.Host("127.0.0.1", at.Port)));
                Wait("Opening a room…");
                on.Host(Name);
            });
        }
        void Join()
        {
            var (room, host) = LanUi.ReadJoinCode(codeIn.Value);
            if (room == null)
            {
                Status("Type the 4-letter room code, or the longer network code from the host.");
                return;
            }
            EndLan();
            if (host != null)
            {
                lan = host;
                coop.UseServer(LanUi.Ws(host));
            }
            Wait($"Joining {room}…");
            on.Join(room, Name);
        }
        void OnShow()
        {
            if (screen == null || screen.Hidden) return;
            if (online == null) online = new CoopOnlineUi(Get("coopOnline"), coop.ServerUrl, coop.Health);
            else if (online.State != "ready" && online.State != "waking") online.Check();
        }

        /// Redraws the form, the lobby and the status line from the connection.
        public void Refresh()
        {
            var inRoom = coop.Status == "lobby" || coop.Status == "playing" || coop.Status == "ended";
            Get("coopForm").Hidden = inRoom;
            Get("lobby").Hidden = !inRoom;
            Get("coopNavNote").TextContent = inRoom ? "In room " + coop.Code : "Play with up to 5 officers";
            if (!inRoom)
            {
                micTest.Stop();
                return;
            }
            if (waiting && !coop.CanStepIn) Status("");
            Get("coopBack").Hidden = !coop.CanStepIn;
            var code = lan != null ? LanUi.Code(lan, coop.Code) : "";
            Get("lobbyCode").TextContent = code != "" ? code : coop.Code;
            players.ReplaceChildren(VoiceUi.TeammateRows(coop.Players, coop.Id, coop.Players.Count > 0 ? coop.Players[0].id : null, on).ToArray<Node>());
            VoiceUi.UpdatePings(players, coop.PingOf);
            var start = Get("coopStart");
            var no = start.Hidden = !coop.IsHost || coop.Status == "playing";
            start.TextContent = coop.Status == "lobby" ? "Start the call together" : "Run the call again";
            foreach (var id in new[] { "coopShift", "coopRoam", "coopCallField", "actPick" }) Get(id).Hidden = no;
            // The horde stays a secret: the button shows only for a host who has already found it.
            Get("coopHorde").Hidden = no || !on.HordeFound();
            if (march != null) march.Hidden = no;
            var alone = coop.Players.Count < 2;
            Get("coopAct").Disabled = alone;
            Get("actNeeds").Hidden = !alone;
            Get("lobbyNote").TextContent = coop.IsHost
                ? hostingLan
                    ? "This computer is running the game for your network. Friends on the same Wi-Fi type the code above into Join in their app, or open the copied link in a browser."
                    : "Up to 5 officers. Send your friends the invite link or the room code."
                : coop.Status == "playing" || coop.CanStepIn ? "A call is under way." : "Waiting for the host to start the call.";
        }
    }
}
