using System.Linq;
using System.Text.Json;
using Godot;

namespace PaidLeave;

/// The words over the picture: who is saying what, what you can say, what the job is.
public partial class Hud : CanvasLayer
{
    public CanvasLayer Lens = null!;
    public Label Help = null!;
    Label who = null!, words = null!, goals = null!, hint = null!, stamp = null!, end = null!;
    RichTextLabel talk = null!;
    ColorRect dot = null!, title = null!;
    double until;
    double now;

    static Font Face(string f) => GD.Load<Font>($"res://generated/fonts/{f}.woff2");

    Label Put(string font, int size, Color c, float l, float t, float r, float b, HorizontalAlignment h, VerticalAlignment v = VerticalAlignment.Top)
    {
        var x = new Label { AnchorLeft = l, AnchorTop = t, AnchorRight = r, AnchorBottom = b, HorizontalAlignment = h, VerticalAlignment = v, AutowrapMode = TextServer.AutowrapMode.WordSmart, MouseFilter = Control.MouseFilterEnum.Ignore };
        x.AddThemeFontOverride("font", Face(font));
        x.AddThemeFontSizeOverride("font_size", size);
        x.AddThemeColorOverride("font_color", c);
        x.AddThemeColorOverride("font_outline_color", new(0.02f, 0.03f, 0.08f, 0.9f));
        x.AddThemeConstantOverride("outline_size", 7);
        AddChild(x);
        return x;
    }

    public override void _Ready()
    {
        Layer = 2;
        AddChild(Lens = new CanvasLayer { Layer = 1 });
        var white = new Color(0.96f, 0.97f, 1);
        var gold = new Color(1, 0.8f, 0.3f);
        // Top left, over the sky: lower down they covered his shoes, his face on the ground and the taser hand.
        who = Put("bold", 19, gold, 0.055f, 0.06f, 0.5f, 0.095f, HorizontalAlignment.Left);
        words = Put("text", 25, white, 0.055f, 0.095f, 0.5f, 0.24f, HorizontalAlignment.Left);
        goals = Put("bold", 19, white, 0.66f, 0.13f, 0.945f, 0.4f, HorizontalAlignment.Right);
        stamp = Put("bold", 19, white, 0.6f, 0.05f, 0.945f, 0.12f, HorizontalAlignment.Right);
        hint = Put("bold", 23, gold, 0.25f, 0.62f, 0.75f, 0.68f, HorizontalAlignment.Center);
        end = Put("bold", 40, white, 0.15f, 0.3f, 0.85f, 0.6f, HorizontalAlignment.Center, VerticalAlignment.Center);
        Help = Put("bold", 19, white, 0.055f, 0.26f, 0.4f, 0.56f, HorizontalAlignment.Left);
        Help.Text = "WASD  walk     Mouse  look     Shift  run\nT  say the marked line     Wheel  pick another\n2  taser     3  put it away     Left mouse  fire\nF (hold)  handcuff     L  flashlight     C  crouch\nTab  hide this     Esc  let go of the mouse";
        talk = new RichTextLabel { BbcodeEnabled = true, FitContent = true, ScrollActive = false, AnchorLeft = 0.055f, AnchorRight = 0.36f, AnchorTop = 0.6f, AnchorBottom = 0.76f, MouseFilter = Control.MouseFilterEnum.Ignore };
        talk.AddThemeFontOverride("normal_font", Face("bold"));
        talk.AddThemeFontSizeOverride("normal_font_size", 22);
        talk.AddThemeColorOverride("font_outline_color", new(0.02f, 0.03f, 0.08f, 0.9f));
        talk.AddThemeConstantOverride("outline_size", 7);
        AddChild(talk);
        AddChild(dot = new ColorRect { Color = new(1, 0.35f, 0.3f), AnchorLeft = 0.5f, AnchorTop = 0.5f, AnchorRight = 0.5f, AnchorBottom = 0.5f, OffsetLeft = -2, OffsetTop = -2, OffsetRight = 2, OffsetBottom = 2, MouseFilter = Control.MouseFilterEnum.Ignore });
        AddChild(title = new ColorRect { Color = new(0.03f, 0.04f, 0.09f, 0.82f), AnchorRight = 1, AnchorBottom = 1, Visible = false, MouseFilter = Control.MouseFilterEnum.Ignore });
        var name = new Label { Text = "PAID LEAVE PD\n", AnchorRight = 1, AnchorBottom = 0.9f, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        name.AddThemeFontOverride("font", Face("bold"));
        name.AddThemeFontSizeOverride("font_size", 96);
        title.AddChild(name);
        var sub = new Label { Text = "Desktop test: one traffic stop\n\nPress any key", AnchorTop = 0.52f, AnchorRight = 1, AnchorBottom = 0.75f, HorizontalAlignment = HorizontalAlignment.Center };
        sub.AddThemeFontOverride("font", Face("text"));
        sub.AddThemeFontSizeOverride("font_size", 28);
        title.AddChild(sub);
    }

    public void Title(bool on) => title.Visible = on;
    public void Clear() { until = 0; who.Text = words.Text = ""; }
    public void Caption(string name, string text, double seconds) { who.Text = name.ToUpperInvariant(); words.Text = text; until = now + seconds; }

    public void Show(JsonElement v, int pick)
    {
        var lines = v.GetProperty("lines").EnumerateArray().ToArray();
        var at = lines.Length == 0 ? 0 : Mathf.PosMod(pick, lines.Length);
        talk.Text = string.Join("\n", lines.Select((l, i) => i == at ? $"[color=#ffcc4d][T] {l.GetProperty("label").GetString()}[/color]" : $"[color=#c9d2ea]      {l.GetProperty("label").GetString()}[/color]"));
        goals.Text = string.Join("\n", v.GetProperty("goals").EnumerateArray().Select(g => (g[1].GetString() == "done" ? "DONE  " : g[1].GetString() == "failed" ? "MISSED  " : "") + g[0].GetString()));
        var t = 2 * 3600 + 14 * 60 + (int)v.GetProperty("t").GetDouble();
        stamp.Text = $"2026-11-25  {t / 3600:00}:{t / 60 % 60:00}:{t % 60:00}   REC\nUNIT 12";
        hint.Text = v.GetProperty("cuff").GetBoolean() ? "Hold F to handcuff" : "";
        dot.Visible = v.GetProperty("weapon").GetInt32() == 2;
    }

    public void Tell(double clock, double endedAt, bool playing)
    {
        now = clock;
        if (clock > until) who.Text = words.Text = "";
        end.Text = endedAt >= 0 ? "Stop over\nPress N for the next driver" : "";
        if (!playing) Help.Visible = false;
    }
}
