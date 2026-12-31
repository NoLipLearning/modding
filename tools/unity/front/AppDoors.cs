using System;
using System.Collections.Generic;
using System.Reflection;
using PaidLeave.Core;
using PaidLeave.Front;

/// The other half of the game (Core/Doors.cs) for a check without it: every door says nothing and does nothing, unless the check
/// gives an answer by its name.
public class QuietDoor : DispatchProxy
{
    public readonly Dictionary<string, Func<object[], object>> Say = new Dictionary<string, Func<object[], object>>();

    public static T Make<T>(params (string name, Func<object[], object> say)[] says) where T : class
    {
        var door = Create<T, QuietDoor>();
        foreach (var (name, say) in says) ((QuietDoor)(object)door).Say[name] = say;
        return door;
    }
    protected override object Invoke(MethodInfo m, object[] args)
    {
        if (Say.TryGetValue(m.Name, out var f)) return f(args);
        var t = m.ReturnType;
        return t == typeof(void) || !t.IsValueType ? null : Activator.CreateInstance(t);
    }
}

/// Doors for `new Menus(...)`: a game at its title screen, in no room. `inside`: what it has to play (it needs a call or more).
static class AppDoors
{
    public static readonly PlayState Now = new PlayState();

    public static MenuDoors Quiet(Contents inside)
    {
        var mode = "menu";
        return new MenuDoors
        {
            Calls = QuietDoor.Make<ICalls>(("get_Now", _ => Now), ("get_Mode", _ => mode), ("set_Mode", a => mode = (string)a[0]), ("get_Graphics", _ => QualityPreset.Of("high"))),
            Sounds = QuietDoor.Make<ISounds>(), Voice = QuietDoor.Make<IRoomVoice>(), Videos = QuietDoor.Make<IVideos>(), Films = QuietDoor.Make<IFilms>(),
            Room = QuietDoor.Make<ICoopRoom>(("get_Status", _ => "idle"), ("get_Names", _ => Array.Empty<string>()), ("get_Players", _ => Array.Empty<(string, string)>()),
                ("ServerUrl", _ => ""), ("Lag", _ => Json.Object(("verdict", "good")))),
            Reports = QuietDoor.Make<IReports>(("get_Build", _ => "a check"), ("get_System", _ => "a check")),
            Contents = inside, Mic = QuietDoor.Make<IMicInput>(), DrawLivery = (a, l) => { },
            MicTest = new MicUi.Hooks { CreateCapture = () => QuietDoor.Make<IMicCapture>(), ReplayVoice = () => "real", SetReplayVoice = v => { }, DeleteAll = () => { } },
        };
    }
}
