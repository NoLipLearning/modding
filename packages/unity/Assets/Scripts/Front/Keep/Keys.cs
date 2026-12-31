using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// Keys the player can change (packages/client/src/keys.ts), by the names a browser gives them: `KeyW`, `ShiftLeft`.
    /// The player's own choices lie over the defaults. A few actions keep a fixed second key.
    public static class Keys
    {
        public static readonly (string action, string label, string code)[] Actions =
        {
            ("forward", "Move forward", "KeyW"),
            ("back", "Move back", "KeyS"),
            ("left", "Move left", "KeyA"),
            ("right", "Move right", "KeyD"),
            ("sprint", "Sprint", "ShiftLeft"),
            ("crouch", "Crouch", "KeyC"),
            ("leanLeft", "Lean left", "KeyQ"),
            ("leanRight", "Lean right", "KeyE"),
            ("use", "Use (doors, cuff, search)", "KeyF"),
            ("peek", "Peek door", "KeyG"),
            ("kick", "Kick door", "KeyV"),
            ("talk", "Talk (tap) / wheel (hold)", "KeyT"),
            ("gear", "Gear wheel (hold)", "KeyB"),
            ("light", "Flashlight (hold: siren)", "KeyL"),
            ("reload", "Reload", "KeyR"),
            ("codeFour", "Code 4, scene clear", "KeyZ"),
            ("answer", "Answer dispatch", "KeyY"),
            ("notes", "Notebook", "KeyJ"),
            ("bandage", "Medical: tap to render aid, hold to bandage yourself", "KeyX"),
            ("longGun", "Long gun (at the trunk: take, swap, put back)", "KeyH"),
            ("carRadio", "Car radio (in a patrol car)", "KeyK"),
            ("horn", "Car horn (in a car; heard by you)", "KeyO"),
            ("shove", "Shove (click with nothing drawn: punch)", "KeyU"),
            ("mic", "Mic mode: hold to talk (solo; on co-op calls N is the radio)", "KeyN"),
        };
        static readonly Dictionary<string, string[]> Extra = new Dictionary<string, string[]>
        {
            ["codeFour"] = new[] { "Enter" }, ["crouch"] = new[] { "ControlLeft" }, ["sprint"] = new[] { "ShiftRight" },
        };
        /// What the game uses for something fixed; not for the player to give away.
        public static readonly HashSet<string> Reserved = new HashSet<string>
        {
            "Escape", "Tab", "Space", "Enter", "Backspace", "Backquote", "KeyN", "KeyM",
            // The bug report, and a browser's own keys.
            "F5", "F8", "F11", "F12", "MetaLeft", "MetaRight", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
            "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8",
        };
        static readonly Dictionary<string, string> defaults = Actions.ToDictionary(a => a.action, a => a.code);
        public static IReadOnlyDictionary<string, string> Defaults => defaults;

        /// May this action have this key? Fixed ones are out, except an action's own default (the mic's N).
        public static bool CanBind(string action, string code) => !Reserved.Contains(code) || defaults[action] == code;
        /// The full map: defaults with the player's choices on top.
        public static Dictionary<string, string> Resolve(IReadOnlyDictionary<string, string> own)
        {
            var map = new Dictionary<string, string>(defaults);
            foreach (var (a, _, _) in Actions)
                if (own.TryGetValue(a, out var k) && !string.IsNullOrEmpty(k) && !Reserved.Contains(k)) map[a] = k;
            return map;
        }
        /// Does this key do this action? A fixed second key gives way once the player gives it to another action.
        public static bool Is(IReadOnlyDictionary<string, string> map, string action, string code)
        {
            if (map[action] == code) return true;
            if (map[action] != defaults[action] || !Extra.TryGetValue(action, out var also) || !also.Contains(code)) return false;
            return !Actions.Any(a => map[a.action] == code);
        }
        /// Gives an action a key; if another had it, the two swap. What comes back is what to save: only what differs.
        public static Dictionary<string, string> Rebind(IReadOnlyDictionary<string, string> own, string action, string code)
        {
            var map = Resolve(own);
            var other = Actions.FirstOrDefault(a => a.action != action && map[a.action] == code).action;
            if (other != null)
            {
                // The key given up may be one only this action can have (the mic's N): the other then gets its own default if that
                // is free, else the first letter nobody uses.
                var spare = new[] { map[action], defaults[other] }.Concat("PIOUQWERTYASDFGHJKLZXCVB".Select(l => "Key" + l));
                map[other] = spare.FirstOrDefault(c => c != code && CanBind(other, c) && !Actions.Any(a => a.action != other && a.action != action && map[a.action] == c));
            }
            map[action] = code;
            var all = new Dictionary<string, string>();
            foreach (var (a, _, _) in Actions) if (map[a] != defaults[a]) all[a] = map[a];
            return all;
        }
        static readonly Regex Side = new Regex("(Left|Right)$");
        /// A short name for the screen: KeyW is W, ShiftLeft is Shift, Digit5 is 5.
        public static string Label(string code)
        {
            if (code.StartsWith("Key", StringComparison.Ordinal)) return code.Substring(3);
            if (code.StartsWith("Digit", StringComparison.Ordinal)) return code.Substring(5);
            if (code.StartsWith("Numpad", StringComparison.Ordinal)) return "Num " + code.Substring(6);
            return code switch
            {
                "ShiftLeft" => "Shift", "ShiftRight" => "Right Shift", "ControlLeft" => "Ctrl", "ControlRight" => "Right Ctrl",
                "AltLeft" => "Alt", "AltRight" => "Right Alt", "Space" => "Space", "Backquote" => "`", "CapsLock" => "Caps Lock",
                _ => Side.Replace(code.StartsWith("Arrow", StringComparison.Ordinal) ? code.Substring(5) : code, " $1"),
            };
        }
    }
}
