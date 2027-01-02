using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// Choices of the player that change how keys and mouse are read.
    public struct HandsPrefs
    {
        /// The full map, `Keys.Resolve`.
        public IReadOnlyDictionary<string, string> Keys;
        public bool InvertY, AimToggle;
    }
    /// What the keys ask of the call (packages/unity/bridge/front/hands.ts).
    public sealed class HandsFacts
    {
        public int Weapon;
        /// The long gun the officer carries, by its id, or null.
        public string LongGun;
        /// He stands at the trunk of a patrol car: the long guns in it. Null: he does not.
        public string[] Trunk;
        /// At the wheel of a moving car, where Space is the handbrake.
        public bool Rolling;
        public static HandsFacts Read(Json f) => new HandsFacts
        {
            Weapon = (int)f["weapon"].Number, LongGun = f["longGun"]?.Text, Trunk = f["trunk"]?.Items.Select(g => g.Text).ToArray(), Rolling = f["rolling"].IsTrue,
        };
    }
    /// What the hands need of the rest of the game.
    public sealed class HandsHooks
    {
        public Wheel Wheel;
        /// Of the call as it stands; both null when there is none.
        public Func<HandsFacts> World = () => null;
        public Func<WheelFacts> Orders = () => null;
        public Func<QuickFacts> Quick = () => null;
        /// Space: skips what dispatch is saying (true when there was something to skip).
        public Func<bool> Skip = () => false;
    }

    /// What the player does in one tick, as the rules take it (`PlayerInput` in packages/sim/src/types.ts).
    public sealed class HandsInput
    {
        public double MoveX, MoveZ, Yaw, Pitch, Lean;
        public bool Sprint, CrouchToggle, Aim, Fire, Reload, FlashlightToggle, Interact, Aid, Clear, Peek, Kick;
        // These are left out when they are not so, as the rules expect them.
        public bool Bandage, Shove, Jump, Notes, SkipStep, Siren, Answer, CarRadio, SpokenAsk, Firm;
        public int? Weapon;
        /// A long gun to take, or `return`.
        public string TrunkGun;
        /// An order, or a question of the call's story without its `ask:`.
        public string Command, Ask;

        public Json ToJson()
        {
            var j = Json.Object(("move", Json.Object(("x", MoveX), ("z", MoveZ))), ("yaw", Yaw), ("pitch", Pitch), ("sprint", Sprint), ("crouchToggle", CrouchToggle),
                ("aim", Aim), ("fire", Fire), ("reload", Reload), ("flashlightToggle", FlashlightToggle), ("interact", Interact), ("aid", Aid), ("clear", Clear),
                ("lean", Lean), ("peek", Peek), ("kick", Kick));
            foreach (var (name, on) in new[] { ("bandage", Bandage), ("shove", Shove), ("jump", Jump), ("notes", Notes), ("skipStep", SkipStep), ("siren", Siren), ("answer", Answer), ("carRadio", CarRadio) })
                if (on) j[name] = true;
            if (Weapon is { } w) j["weapon"] = w;
            if (TrunkGun != null) j["trunkGun"] = TrunkGun;
            if (Ask != null) j["ask"] = Ask;
            if (Command != null) j["command"] = Command;
            if (SpokenAsk) j["spokenAsk"] = true;
            if (Firm) j["firm"] = true;
            return j;
        }
    }

    /// Keyboard and mouse to what the player does, once a tick, and where he looks (packages/client/src/input.ts). Unity hands over what
    /// happens through `Button`, `Move`, `Scroll`, `Away` and `Loose`; keys come from the page (`Doc`), where a menu may want them first.
    /// `Held`: the game holds the mouse. Unity never refuses it, so what the browser game does then is not here.
    public sealed class Hands
    {
        /// The talk key (or the middle button) held longer than this opens the wheel; a shorter tap says the chosen line.
        const double HoldMs = 180;
        /// Held this long and let go without touching the wheel: the line is said firmly.
        const double FirmMs = 350;
        /// Hold L this long for the siren.
        const double SirenMs = 500;
        /// The mouse does not turn the view just after it was caught: catching it makes the cursor jump. In drawn pictures' time, not by
        /// the clock: a slow computer spends seconds building the shift before its first picture.
        const double LockWait = 0.25;
        const double PitchMost = 1.35;

        readonly Func<double> sens;
        readonly HandsHooks wh;
        readonly Func<HandsPrefs> prefs;
        readonly HashSet<string> keys = new HashSet<string>();
        /// Pressed since the last tick, by the names the rules have for them.
        struct Edges { public bool fire, answer, crouch, reload, light, siren, aid, clear, peek, kick, carRadio; }
        Edges edge;
        bool jumpHeld, aimHeld, active, lockGranted, horn, qHeld, shown, firm, lHeld, sirenSent;
        double yaw = Math.PI, pitch, pausedAt, qAt, lDown, lockWait;
        int? weapon;
        string trunkGun, command, spoken;

        public bool Paused { get; private set; }
        public bool ShowHelp = true;
        public bool ShowNotes { get; private set; }
        public bool Held { get; private set; }

        public Hands(Func<double> sens, HandsHooks hooks, Func<HandsPrefs> prefs)
        {
            (this.sens, wh, this.prefs) = (sens, hooks, prefs);
            Doc.On("mouseup", Up);
            Doc.On("wheel", e => { if (active && !Paused && !wh.Wheel.Open) wh.Wheel.Quick.Scroll(Math.Sign(e.DeltaY)); });
            Doc.On("mousemove", Moved);
            Doc.On("keydown", KeyDown);
            Doc.On("keyup", KeyUp);
            Doc.On("blur", _ => Blurred());
        }

        // ---- What Unity hands over ----
        /// 0 left, 1 middle, 2 right; on the picture, not on something of the page.
        public void Button(int button, bool down)
        {
            if (down) Clock.Safely(() => Down(button));
            Doc.Send(down ? "mousedown" : "mouseup", new Happening { Button = button });
        }
        public void Move(double dx, double dy) => Doc.Send("mousemove", new Happening { MovementX = dx, MovementY = dy });
        /// Down is more than 0.
        public void Scroll(double by) => Doc.Send("wheel", new Happening { DeltaY = by });
        /// Another window came to the front: every key is let go.
        public void Away() => Doc.Send("blur");
        /// The mouse got free without the game asking for it.
        public void Loose() => Free();

        bool Is(string action, string code) => Keys.Is(prefs().Keys, action, code);
        /// Is any key for this action held down?
        bool Holds(string action)
        {
            if (keys.Count == 0) return false;
            var map = prefs().Keys;
            foreach (var k in keys) if (Keys.Is(map, action, k)) return true;
            return false;
        }
        static double Clamp(double v) => Math.Max(-PitchMost, Math.Min(PitchMost, v));

        /// What the gear wheel gave: draws a weapon, puts it away, or switches the flashlight.
        void GearPick(int? p)
        {
            if (p == null) return;
            if (p == GearWheel.Light) edge.light = true;
            else if (p == 4) GearLongGun();
            else if (p != 3 || Locker.PepperUnlocked) weapon = p;
        }
        static readonly string[] LongGuns = { "beanbag", "shotgun", "rifle" };
        /// packages/sim/src/longGuns.ts `nextTrunkGun`: with nothing carried the first gun he may take, else the next one, and after the
        /// last `return`.
        static string NextTrunkGun(string carried, string[] inCar)
        {
            var order = LongGuns.Where(g => Locker.LongGunUnlocked(g) && inCar.Contains(g));
            if (carried == null) return order.FirstOrDefault();
            return order.FirstOrDefault(g => Array.IndexOf(LongGuns, g) > Array.IndexOf(LongGuns, carried)) ?? "return";
        }
        /// At a patrol car's trunk: take, swap or put back a long gun; anywhere else, draw or sling it.
        void LongGunKey()
        {
            var w = wh.World();
            if (w == null) return;
            if (w.Trunk != null) trunkGun = NextTrunkGun(w.LongGun, w.Trunk);
            else if (w.LongGun != null) weapon = w.Weapon == 4 ? 0 : 4;
        }
        /// The gear wheel's long gun: at the trunk with none carried it takes one; otherwise it draws yours.
        void GearLongGun()
        {
            var w = wh.World();
            if (w == null) return;
            if (w.LongGun == null) LongGunKey();
            else weapon = 4;
        }

        void WheelDown()
        {
            if (qHeld) return;
            qHeld = true;
            shown = false;
            qAt = Clock.Now;
        }
        /// The talk key was let go. A tap says the chosen line. So does opening the wheel and letting go without touching it (on a slow
        /// machine a picture can open it during a tap); held a moment longer than that, the same line is said firmly. Moving the
        /// cursor and letting go in the middle calls it off; a piece picked with a click or a number has closed the wheel already.
        void WheelUp()
        {
            if (!qHeld) return;
            qHeld = false;
            var (wheel, w) = (wh.Wheel, wh.Orders());
            if (w == null)
            {
                wheel.Close();
                return;
            }
            string id = null;
            if (!shown || wheel.Open && !wheel.Touched && wheel.Hover == null)
            {
                wheel.Close();
                id = wh.Quick() is { } q ? wheel.Quick.Take(q) : null;
                firm = shown && Clock.Now - qAt >= FirmMs;
            }
            else if (wheel.Open) id = wheel.Release(w);
            if (id != null) command = id;
        }

        // ---- The mouse, held or not ----
        void MarkPaused()
        {
            Paused = true;
            pausedAt = Clock.Now;
        }
        void Catch()
        {
            lockWait = LockWait;
            Held = lockGranted = true;
        }
        void Free()
        {
            if (!Held) return;
            Held = false;
            if (active && lockGranted) MarkPaused();
        }

        /// Esc, or a button on the pause screen. Frees the mouse and lets go of every key.
        public void Pause()
        {
            if (!active || Paused) return;
            MarkPaused();
            keys.Clear();
            aimHeld = qHeld = lHeld = false;
            Free();
        }
        /// Back into the call.
        public void Resume()
        {
            if (!active || !Paused) return;
            Paused = false;
            Catch();
        }

        // ---- What happens ----
        void Down(int button)
        {
            if (!active) return;
            if (Paused)
            {
                Resume();
                return;
            }
            if (!Held) Catch();
            var wheel = wh.Wheel;
            if (button == 1) WheelDown();
            else if (wheel.Gear.Open)
            {
                if (button == 0) GearPick(wheel.Gear.Select());
            }
            else if (wheel.Open)
            {
                if (button == 0 && wh.Orders() is { } w && wheel.Select(w) is { } id) command = id;
            }
            else if (button == 0) edge.fire = true;
            else if (button == 2) aimHeld = !prefs().AimToggle || !aimHeld;
        }
        void Up(Happening e)
        {
            if (e.Button == 2 && !prefs().AimToggle) aimHeld = false;
            if (e.Button == 1) WheelUp();
        }
        void Moved(Happening e)
        {
            if (!active || Paused || lockWait > 0) return;
            if (wh.Wheel.Gear.Open) wh.Wheel.Gear.Move(e.MovementX, e.MovementY);
            else if (wh.Wheel.Open) wh.Wheel.Move(e.MovementX, e.MovementY);
            else
            {
                var s = 0.0022 * sens();
                yaw -= e.MovementX * s;
                pitch = Clamp(pitch - e.MovementY * s * (prefs().InvertY ? -1 : 1));
            }
        }
        static readonly Regex Digit = new Regex(@"^Digit([1-9])\z");
        void KeyDown(Happening e)
        {
            if (!active) return;
            // Typing in a text box (the pause screen's bug report) is not playing.
            if (e.Target?.Closest("input, textarea") != null) return;
            var (code, wheel) = (e.Code, wh.Wheel);
            if (code == "Tab")
            {
                e.PreventDefault();
                ShowHelp = !ShowHelp;
                return;
            }
            if (code == "Escape")
            {
                // Esc closes an open wheel first; otherwise it pauses (or, on the pause screen, resumes).
                if (e.Repeat) return;
                if (Paused)
                {
                    if (Clock.Now - pausedAt > 250) Resume();
                    return;
                }
                if (!wheel.Open && !wheel.Gear.Open)
                {
                    Pause();
                    return;
                }
            }
            if (code == "Space" || code == "ArrowUp" || code == "ArrowDown" || code == "ArrowLeft" || code == "ArrowRight") e.PreventDefault();
            keys.Add(code);
            if (e.Repeat || Paused) return;
            // Space jumps; standing still while dispatch talks, it skips the radio line instead.
            if (code == "Space")
            {
                // (At the wheel of a moving car it is the handbrake, whatever is on the radio.)
                var still = !(wh.World() is { Rolling: true }) && !Holds("forward") && !Holds("back") && !Holds("left") && !Holds("right");
                jumpHeld = !(still && wh.Skip());
                return;
            }
            if (Is("talk", code) && !wheel.Gear.Open)
            {
                WheelDown();
                return;
            }
            if (Is("gear", code) && !wheel.Open)
            {
                wheel.Gear.Show();
                return;
            }
            var digit = Digit.Match(code) is { Success: true } m ? m.Groups[1].Value[0] - '0' : 0;
            if (wheel.Gear.Open)
            {
                if (digit >= 1 && digit <= 6) GearPick(wheel.Gear.Select(digit - 1));
                if (code == "Escape") wheel.Gear.Close();
                return;
            }
            if (wheel.Open)
            {
                if (digit > 0 && wh.Orders() is { } w && wheel.Select(w, digit - 1) is { } id) command = id;
                if (code == "Escape") wheel.Close();
                return;
            }
            if (digit == 1) weapon = 1;
            if (digit == 2) weapon = 2;
            if (digit == 3) weapon = 0;
            if (digit == 4 && Locker.PepperUnlocked) weapon = 3;
            if (digit == 5) weapon = 4;
            if (Is("longGun", code)) LongGunKey();
            if (Is("crouch", code)) edge.crouch = true;
            if (Is("reload", code)) edge.reload = true;
            if (Is("light", code)) (lDown, lHeld, sirenSent) = (Clock.Now, true, false);
            // The medical key (tap: aid them, hold: bandage yourself) is not the use key, or cuffing a bleeding suspect patched him up.
            if (Is("bandage", code)) edge.aid = true;
            if (Is("codeFour", code)) edge.clear = true;
            if (Is("peek", code)) edge.peek = true;
            if (Is("kick", code)) edge.kick = true;
            if (Is("answer", code)) edge.answer = true;
            if (Is("carRadio", code)) edge.carRadio = true;
            if (Is("horn", code)) horn = true;
            if (Is("notes", code))
            {
                ShowNotes = !ShowNotes;
                // The notebook sits where the help list does: opening it puts the list away.
                if (ShowNotes) ShowHelp = false;
            }
        }
        void KeyUp(Happening e)
        {
            keys.Remove(e.Code);
            if (e.Code == "Space") jumpHeld = false;
            if (!active) return;
            if (Is("talk", e.Code)) WheelUp();
            // A tap switches the flashlight (the light bar in a car); holding it switched the siren.
            if (Is("light", e.Code) && lHeld)
            {
                lHeld = false;
                if (!sirenSent) edge.light = true;
            }
            if (Is("gear", e.Code) && wh.Wheel.Gear.Open) GearPick(wh.Wheel.Gear.Release());
        }
        void Blurred()
        {
            keys.Clear();
            jumpHeld = qHeld = lHeld = aimHeld = false;
            wh.Wheel.Close();
            wh.Wheel.Gear.Close();
            if (active && lockGranted) MarkPaused();
        }

        // ---- For the game ----
        /// A call starts, and he looks this way.
        public void Begin(double startYaw)
        {
            active = true;
            Paused = false;
            yaw = startYaw;
            pitch = 0;
            // Keys still down when the last call ended: nobody heard here that they were let go.
            keys.Clear();
            aimHeld = jumpHeld = lHeld = horn = qHeld = false;
            Spend();
            wh.Wheel.Close();
            wh.Wheel.Gear.Close();
            Catch();
        }
        public void End()
        {
            active = Paused = false;
            Free();
        }
        void Spend()
        {
            edge = default;
            weapon = null;
            trunkGun = spoken = command = null;
        }
        /// Once a picture: opens the wheel once the talk key has been held long enough.
        public void Tick(double dt)
        {
            // One slow picture counts as a short one.
            lockWait -= Math.Min(dt, 0.05);
            var (w, q) = (wh.Orders(), wh.Quick());
            if (qHeld && !shown && Clock.Now - qAt > HoldMs)
            {
                shown = true;
                wh.Wheel.Show();
            }
            if (lHeld && !sirenSent && Clock.Now - lDown > SirenMs) sirenSent = edge.siren = true;
            if (w != null && q != null) wh.Wheel.Update(w, q, dt);
        }
        /// True once for every press of the horn. Only heard here, so it is not in what goes to the rules.
        public bool TakeHorn()
        {
            var h = horn;
            horn = false;
            return h;
        }
        /// The gun kicks the view (the rules own the spread; this owns where he looks).
        public void Kick(double dPitch, double dYaw)
        {
            pitch = Clamp(pitch + dPitch);
            yaw += dYaw;
        }
        /// Where the player looks this very moment, which the rules hear of with their next step.
        public (double yaw, double pitch) Looks => (yaw, pitch);
        /// Turns the view to where the rules want it (getting into a car faces the windshield).
        public void Face(double newYaw, double newPitch = 0) => (yaw, pitch) = (newYaw, newPitch);
        /// A line said out loud goes out with the next tick, like one from the wheel.
        public void Say(string id, bool spokenAlready = false)
        {
            if (command == null && spokenAlready) spoken = id;
            command ??= id;
        }
        /// "Copy", "en route", said out loud.
        public void AnswerRadio() => edge.answer = true;

        /// What goes into this tick. What was pressed once is spent with it.
        public HandsInput Build()
        {
            var turn = 2.2 * (1.0 / 30) * sens();
            if (keys.Contains("ArrowLeft")) yaw += turn;
            if (keys.Contains("ArrowRight")) yaw -= turn;
            if (keys.Contains("ArrowUp")) pitch = Clamp(pitch + turn * 0.7);
            if (keys.Contains("ArrowDown")) pitch = Clamp(pitch - turn * 0.7);
            int Way(string more, string less) => (Holds(more) ? 1 : 0) - (Holds(less) ? 1 : 0);
            var i = new HandsInput
            {
                MoveX = Way("right", "left"), MoveZ = Way("forward", "back"), Lean = Way("leanRight", "leanLeft"), Yaw = yaw, Pitch = pitch,
                Sprint = Holds("sprint"), Interact = Holds("use"), Bandage = Holds("bandage"), Shove = Holds("shove"), Aim = aimHeld, Jump = jumpHeld,
                CrouchToggle = edge.crouch, Fire = edge.fire, Reload = edge.reload, FlashlightToggle = edge.light, Aid = edge.aid, Clear = edge.clear,
                Peek = edge.peek, Kick = edge.kick, Siren = edge.siren, Answer = edge.answer, CarRadio = edge.carRadio, Notes = ShowNotes,
                // Held Backspace: the ride-along does its current step for you.
                SkipStep = keys.Contains("Backspace"), Weapon = weapon, TrunkGun = trunkGun, Firm = command != null && firm,
            };
            // A story line goes out as a question; anything else is an order.
            if (command != null && command.StartsWith("ask:", StringComparison.Ordinal))
            {
                i.Ask = command.Substring(4);
                i.SpokenAsk = i.Ask != "" && spoken == command;
            }
            else i.Command = command;
            firm = false;
            Spend();
            return i;
        }
    }
}
