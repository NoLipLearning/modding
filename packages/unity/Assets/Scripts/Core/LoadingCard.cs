using System;
using PaidLeave.Front;

namespace PaidLeave.Core
{
    using Sheet = PaidLeave.Front.Sheet;

    /// What the player sees while a call's or shift's place is got ready (`App.Loads`): a stripe that keeps moving, so that it is plain the game has not hung.
    public sealed class LoadingCard
    {
        static readonly string[] Lines =
        {
            "Finding the keys.", "Filling in the form that says you read the form.", "Waiting for the coffee to clear Internal Affairs.",
            "Wiping something off the back seat.", "Turning the camera on. Turning it on again.",
        };
        readonly Sheet on = new Sheet(new Book()) { Width = PaidLeave.Front.Draw.W, Height = PaidLeave.Front.Draw.H };
        double t;
        int line;

        public void Again() => (t, line) = (0, line + 1);

        /// Nothing but its dark: behind the menus, which have words of their own.
        public void Dark(Action<double[], string, bool> display)
        {
            on.Book.Empty();
            on.Pen.ClearRect(0, 0, on.Width, on.Height);
            on.Pen.FillStyle = "#04060b";
            on.Pen.FillRect(0, 0, on.Width, on.Height);
            display?.Invoke(on.Orders.ToArray(), string.Join("\u0001", on.Book.List), true);
        }
        public void Draw(double dt, Action<double[], string, bool> display)
        {
            t += dt;
            on.Book.Empty();
            var pen = on.Pen;
            pen.ClearRect(0, 0, on.Width, on.Height);
            pen.FillStyle = "#04060b";
            pen.FillRect(0, 0, PaidLeave.Front.Draw.W, PaidLeave.Front.Draw.H);
            const double Wide = 320, Stripe = 90;
            double x = PaidLeave.Front.Draw.W / 2 - Wide / 2, y = PaidLeave.Front.Draw.H / 2;
            PaidLeave.Front.Draw.Txt(pen, "GOING 10-8", PaidLeave.Front.Draw.W / 2, y - 34, 34, "#f2f2f2", "center", PaidLeave.Front.Draw.Display, "700");
            pen.FillStyle = "#1a2233";
            pen.FillRect(x, y, Wide, 5);
            // Comes in on the left and leaves on the right.
            var from = t * 260 % (Wide + Stripe) - Stripe;
            double left = Math.Max(0, from), right = Math.Min(Wide, from + Stripe);
            pen.FillStyle = "#c9a85a";
            if (right > left) pen.FillRect(x + left, y, right - left, 5);
            PaidLeave.Front.Draw.Txt(pen, Lines[line % Lines.Length], PaidLeave.Front.Draw.W / 2, y + 44, 18, "#cfd3da", "center", PaidLeave.Front.Draw.Display, "500");
            display?.Invoke(on.Orders.ToArray(), string.Join("\u0001", on.Book.List), true);
        }
    }
}
