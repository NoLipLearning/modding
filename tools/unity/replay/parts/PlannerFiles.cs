using System.Security.Cryptography;
using System.Text;
using Newtonsoft.Json.Linq;
using PaidLeave.Planner;
using Js = PaidLeave.Front.Json;

static class Levels
{
    public static string Sha(string s) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s))).ToLowerInvariant();
    public static Js Load(string file) => FromRules.LoadLevel(Js.Parse(File.ReadAllText("../../../content/levels/" + file)));
    public static JToken Of(Pick? p)
    {
        if (p == null) return JValue.CreateNull();
        if (p.T != "point") return new JObject { ["t"] = p.T, ["i"] = p.I };
        var o = new JObject { ["t"] = "point", ["name"] = p.Name };
        if (p.Site != null) o["site"] = p.Site;
        return o;
    }
}

class planfile : IPart
{
    public object Run(string name, JToken input)
    {
        try
        {
            var text = FromRules.SaveLevel(FromRules.LoadLevel(Js.Parse((string)input!)));
            var o = new JObject { ["ok"] = true, ["sha"] = Levels.Sha(text) };
            if (text.Length < 3000) o["text"] = text;
            return o;
        }
        catch (LevelFault e) { return new JObject { ["ok"] = false, ["says"] = e.Message.Split('\n')[0] }; }
    }
}

class planops : IPart
{
    public object Run(string name, JToken input)
    {
        var s = new EditState(Levels.Load((string)input["file"]!));
        Pick? pick = null;
        Js? List(string t) => t switch { "furniture" => s.Level["interior"]?["furniture"], "prop" => s.Level["props"], "wall" => s.Level["interior"]?["walls"], "place" => s.Level["place"], _ => null };
        var o = new JArray();
        var i = 0;
        foreach (var t in input["todo"]!)
        {
            double N(int k) => (double)t[k]!;
            JToken? said = null;
            try
            {
                switch ((string)t[0]!)
                {
                    case "pick": pick = Ops.PickAt(s.Level, N(1), N(2), N(3)); break;
                    case "take": pick = new Pick((string)t[1]!, (int)t[2]!); break;
                    case "takePoint": pick = new Pick((string)t[1]!, (string?)t[2]); break;
                    case "undo": said = Ops.Undo(s); break;
                    case "furniture": pick = Ops.AddFurniture(s, (string)t[1]!, N(2), N(3)); break;
                    case "wall": pick = Ops.AddWall(s, N(1), N(2)); break;
                    case "block": pick = Ops.AddBlock(s, N(1), N(2)); break;
                    case "move": if (pick != null) Ops.MovePick(s, pick, N(1), N(2)); break;
                    case "rotate": if (pick != null) Ops.RotatePick(s, pick); break;
                    case "remove": if (pick != null) said = Ops.RemovePick(s, pick); break;
                }
            }
            catch (Exception e) when (e is ArgumentOutOfRangeException or NullReferenceException) { said = "broke"; }
            var row = new JObject { ["pick"] = Levels.Of(pick), ["undo"] = s.Undo.Count, ["size"] = new JArray(new[] { "furniture", "prop", "wall", "place" }.Select(k => List(k)?.Items.Count ?? -1)) };
            if (said != null) row["said"] = said;
            if (pick != null)
            {
                row["label"] = Ops.PickLabel(s.Level, pick);
                row["at"] = Ops.PickPos(s.Level, pick) is { } at ? new JObject { ["x"] = at.x, ["z"] = at.z } : JValue.CreateNull();
                var list = List(pick.T);
                row["it"] = Levels.Sha(list is not null && pick.I < list.Items.Count ? list.Items[pick.I].ToString() : "null");
            }
            if (i++ % 40 == 39) row["all"] = Levels.Sha(s.Level.ToString());
            o.Add(row);
        }
        var end = Levels.Sha(FromRules.SaveLevel(s.Level));
        var undos = 0;
        while (Ops.Undo(s)) undos++;
        return new JObject { ["out"] = o, ["end"] = end, ["undos"] = undos, ["first"] = Levels.Sha(s.Level.ToString()) };
    }
}
