using Newtonsoft.Json.Linq;
using PaidLeave.Front;
using PaidLeave.Replay;

class clipCards : IPart
{
    readonly Sheet page = FilmPen.Sheet(1280, 720);
    public object Run(string name, JToken input)
    {
        var kind = (string)input["kind"]!;
        if (kind == "tall") return Tall(input);
        if (kind == "cuts")
        {
            page.Pen.Font = "20px x";
            return input["cuts"]!.Select(c => Vertical.WrapLines(page.Pen, (string)c["text"]!, (double)c["width"]!, (int)c["max"]!)).ToList();
        }
        Scale.SetTextScale((double)input["size"]!);
        var (info, total) = (input["info"]!, (double)input["total"]!);
        Action<double> draw = kind switch
        {
            "title" => p => ClipCards.DrawClipTitle(page.Pen, info.ToObject<ClipCardInfo>(), p),
            "end" => p => ClipCards.DrawClipEnd(page.Pen, info.ToObject<ClipEndInfo>(), p),
            "reel" => p => ClipCards.DrawReelCard(page.Pen, info.ToObject<ReelCardInfo>(), p, total),
            "awards" => p => ClipCards.DrawAwardsCard(page.Pen, info.ToObject<AwardsCardInfo>(), p, total),
            _ => throw new Exception(kind),
        };
        if (kind == "title" && total != ClipCards.TitleS || kind == "end" && total != ClipCards.EndS) throw new Exception("another length");
        return input["ps"]!.Select(p =>
        {
            page.Orders.Clear();
            draw((double)p);
            return FilmPen.Orders(page);
        }).ToList();
    }
    static object Tall(JToken input)
    {
        double w = (double)input["w"]!, h = (double)input["h"]!;
        var from = FilmPen.Sheet(w, h);
        var size = Vertical.VerticalSize(h);
        var rect = Vertical.FrameRect(size.w, size.h, w, h);
        var tall = FilmPen.Sheet(size.w, size.h);
        Vertical.DrawVertical(tall.Pen, from, (string)input["title"]!, (string)input["footer"]!);
        return new { size = new { size.w, size.h }, rect = new { rect.x, rect.y, rect.w, rect.h }, page = FilmPen.Orders(tall, (from, "screen")) };
    }
}
