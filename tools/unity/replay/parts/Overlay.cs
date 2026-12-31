using Newtonsoft.Json.Linq;
using PaidLeave.Front;
using PaidLeave.Replay;
using Json = PaidLeave.Replay.Json;

class overlay : IPart
{
    public object Run(string name, JToken input)
    {
        var plan = Json.Read<Plan>(input["plan"]!.ToString(Newtonsoft.Json.Formatting.None));
        FromHud.Out = (double)input["out"]!;
        var page = FilmPen.Sheet(FromHud.W * FromHud.Out, FromHud.H * FromHud.Out);
        Overlay.DrawFpvHud = (ctx, f, t, play) => ctx.FillText($"FPV {f.ToString(Newtonsoft.Json.Formatting.None)} {Js.Str(t)} {Js.Str(play)}", 0, 0);
        return input["states"]!.Select(s =>
        {
            FromHud.Random = FilmPen.Row((double)s["seed"]!);
            FromHud.TextScale = (double)s["textScale"]!;
            var state = Json.Read<OverlayState>(s.ToString(Newtonsoft.Json.Formatting.None));
            state.plan = plan;
            var lens = s["lens"]!;
            state.camera = OverlayState.Lens.At(lens["at"]!.ToObject<V3>(), lens["turn"]!.ToObject<double[]>()!, (double)lens["fov"]!, 1280.0 / 720, (double)lens["near"]!, (double)lens["far"]!);
            var spots = (JObject)s["spots"]!;
            state.spot = (part, si) => spots[$"{part} {(si == null ? "none" : si)}"] is JObject p ? p.ToObject<V3>() : null;
            state.dots = (x, y, w, h) =>
            {
                var data = new byte[w * h * 4];
                for (int j = 0, i = 0; j < h; j++) for (var k = 0; k < w; k++) for (var c = 0; c < 4; c++) data[i++] = (byte)((x + k) * 31 + (y + j) * 17 + c * 71);
                return data;
            };
            FromHud.LowCanvas?.Orders.Clear();
            var blurred = Overlay.DrawVideoOverlay(page.Pen, state);
            var low = FromHud.LowCanvas;
            var small = low == null || low.Orders.Count == 0 ? null : FilmPen.Orders(low, (page, "page"));
            return new JObject
            {
                ["blurred"] = blurred, ["face"] = state.face == null ? JValue.CreateNull() : JObject.FromObject(state.face),
                ["page"] = JArray.FromObject(FilmPen.Orders(page, (page, "page"), (low!, "low"))),
                ["small"] = small == null ? JValue.CreateNull() : JArray.FromObject(small),
            };
        }).Aggregate(new JArray(), (a, o) => { a.Add(o); return a; });
    }
}
