namespace PaidLeave.Front
{
    /// How many raccoons are left, at the top of the picture, once they have had enough of you (packages/client/src/raccoonHud.ts).
    public sealed class RaccoonHud
    {
        readonly El el = Doc.Create("div");
        string shown = "";
        public RaccoonHud()
        {
            el.Id = "raccoonHud";
            el.Style.CssText = "position:fixed;top:92px;left:50%;transform:translateX(-50%);z-index:30;font:700 20px/1.25 sans-serif;" +
                "color:#ffd23f;text-shadow:0 2px 4px #000;text-align:center;pointer-events:none;display:none";
            Doc.Body.Append(el);
        }
        /// `left`: packages/unity/bridge/front/raccoonHud.ts. 0: nobody is counting.
        public void Update(double left)
        {
            var text = left > 0 ? $"{Js.Str(left)} raccoon{(left == 1 ? "" : "s")} left" : "";
            if (text == shown) return;
            shown = text;
            el.TextContent = text;
            if (text != "")
            {
                var tip = Doc.Create("div");
                tip.Style.CssText = "font-size:13px;color:#fff";
                tip.TextContent = "Ammo and bandages are at your car";
                el.Append(tip);
            }
            el.Style["display"] = text != "" ? "block" : "none";
        }
    }
}
