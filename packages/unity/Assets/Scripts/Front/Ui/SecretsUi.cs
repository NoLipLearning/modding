using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The jokes hidden in the town (ui/secrets.ts): the list in the personnel file, the note when one is found, and who looks whether
    /// the bodycam sees one. `secrets` is always `TOWN_SECRETS` of the rules: id, n, name, how, at, r, built.
    public static class SecretsUi
    {
        static IEnumerable<Json> Built(IReadOnlyList<Json> secrets) => secrets.Where(s => s["built"].IsTrue);
        static string Id(Json s) => s["id"].Text;

        /// How many of the ones that count are found, and how many there are.
        public static (int found, int total) Tally(IReadOnlyList<Json> secrets, IReadOnlyCollection<string> found) =>
            (Built(secrets).Count(s => found.Contains(Id(s))), Built(secrets).Count());

        /// The block in the personnel file: how many, then each by its name or "???".
        public static El Block(IReadOnlyList<Json> secrets, IReadOnlyCollection<string> found)
        {
            var box = Doc.El("div", "persSecrets");
            var (n, total) = Tally(secrets, found);
            box.Append(Doc.El("h2", "", $"Town secrets · {n} / {total} found"));
            var ul = Doc.El("ul", "items secretList");
            ul.Id = "secretList";
            foreach (var s in Built(secrets))
            {
                var known = found.Contains(Id(s));
                var li = Doc.El("li", known ? "found" : "", known ? s["name"].Text : "???");
                li.Data["n"] = Js.Str(s["n"].Number);
                ul.Append(li);
            }
            box.Append(ul);
            return box;
        }

        /// Watches where the bodycam looks on the patrol map: a secret held near the middle of the view from close by for a second is
        /// found. That changes this player's own save and nothing in play.
        public sealed class Watcher
        {
            /// How far off straight ahead (radians) still counts as looking at it, and for how many seconds.
            const double Cone = 0.32, LookTime = 1;
            readonly IReadOnlyList<Json> secrets;
            readonly Func<IReadOnlyCollection<string>> found;
            readonly Action<Json> onFound;
            string on;
            double held;
            public Watcher(IReadOnlyList<Json> secrets, Func<IReadOnlyCollection<string>> found, Action<Json> onFound) =>
                (this.secrets, this.found, this.onFound) = (secrets, found, onFound);

            /// The camera is at (x, z) and faces (dx, dz).
            public void Update(double dt, double x, double z, double dx, double dz)
            {
                var s = InView(x, z, dx, dz);
                if (s == null || Id(s) != on)
                {
                    (on, held) = (s == null ? null : Id(s), 0);
                    return;
                }
                held += dt;
                if (held < LookTime) return;
                (on, held) = (null, 0);
                onFound(s);
            }
            Json InView(double x, double z, double dx, double dz)
            {
                var have = found();
                var len = Math.Sqrt(dx * dx + dz * dz);
                if (len == 0) len = 1;
                foreach (var s in secrets)
                {
                    if (!s["built"].IsTrue || s["how"].Text != "look" || !(s["at"] is { IsObject: true } at) || have.Contains(Id(s))) continue;
                    var (ox, oz) = (at["x"].Number - x, at["z"].Number - z);
                    var d = Math.Sqrt(ox * ox + oz * oz);
                    if (d > (s["r"]?.Number ?? 9)) continue;
                    // Standing on top of it counts; otherwise it has to be near the middle of the view.
                    if (d < 1.5 || (ox * dx + oz * dz) / (d * len) >= Math.Cos(Cone)) return s;
                }
                return null;
            }
        }

        /// A small note in the corner: "Town secret found: Regret · 4 / 14".
        public static void ShowToast(IReadOnlyList<Json> secrets, Json s, IReadOnlyCollection<string> found)
        {
            Doc.ById("secretToast")?.Remove();
            var (n, total) = Tally(secrets, found);
            var t = Doc.El("div", "secretToast");
            t.Id = "secretToast";
            t.SetAttribute("role", "status");
            t.Append(Doc.El("div", "eyebrow", "Town secret found"), Doc.El("b", "", s["name"].Text), Doc.El("span", "", $"{n} / {total}"));
            Doc.Body.Append(t);
            Clock.SetTimeout(() => t.ClassList.Add("out"), 3800);
            Clock.SetTimeout(t.Remove, 4600);
        }
    }
}
