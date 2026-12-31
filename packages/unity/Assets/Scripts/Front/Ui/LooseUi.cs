using System.Collections.Generic;

namespace PaidLeave.Front
{
    /// What the rules hand over as JSON, read as loosely as the old menus do.
    static class LooseUi
    {
        /// `if (x)`
        public static bool Yes(this Json j) =>
            j != null && (j.IsTrue || j.IsNumber && j.Number != 0 && !double.IsNaN(j.Number) || j.IsText && j.Text != "" || j.IsObject || j.IsList);
        /// `${x}`
        public static string Say(this Json j) =>
            j == null ? "undefined" : j.IsText ? j.Text : j.IsNumber ? Js.Str(j.Number) : j.IsTrue ? "true" : j.IsFalse ? "false" : j.ToString();
        /// A number; nothing counts as 0.
        public static double Num(this Json j) => j?.Number ?? 0;
        /// The things in it; none when there is no list.
        public static IReadOnlyList<Json> Each(this Json j) => j?.Items ?? System.Array.Empty<Json>();
    }
}
