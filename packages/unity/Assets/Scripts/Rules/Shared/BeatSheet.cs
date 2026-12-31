// From packages/shared/src/beatSheet.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Beat sheets: the owner writes down a public incident video second by second in a plain
    /// Markdown file (see docs/beat-sheet-template.md), and this turns it into a draft incident
    /// template. Whatever the sheet can't say is filled with the usual defaults and listed in
    /// `notes`; whatever is wrong is listed in `errors` (the incident schema's own checks included).
    /// </summary>
    public sealed partial class BeatSheetResult
    {
        /// <summary>The draft incident, as plain JSON (check `errors` before using it).</summary>
        public Table<object> incident;
        /// <summary>Defaults that were filled in, and timeline rows that only became notes.</summary>
        public List<string> notes;
        /// <summary>Problems to fix in the sheet. Empty when the draft is a valid incident.</summary>
        public List<string> errors;
    }

    public sealed partial class Shape
    {
        public string @event;
        public Where where;
    }

    public sealed partial class Where
    {
        public string group;
    }

    public sealed partial class ShapeWhere
    {
        public bool dead;
    }

    public sealed partial class SectionsResult
    {
        public List<string> head;
        public JsMap<string, List<string>> parts;
    }

    public sealed partial class ShapeNot
    {
        public string @event;
    }

    public sealed partial class Shape4
    {
        public string radio;
    }

    public sealed partial class Civilians
    {
        public string id;
        public string name;
        public string start;
        public string exit;
        public Table<double?> odds;
        public string asHappened;
    }

    /// <summary>Why some JSON does not fit its schema.</summary>
    public sealed partial class Unfit
    {
        public List<UnfitIssues> issues;
    }

    public sealed partial class UnfitIssues
    {
        public string path;
        public string message;
    }

    public static class SharedBeatSheet
    {
        /// <summary>The objectives a sheet can name by keyword ("- contact: Make contact with the driver").</summary>
        internal static readonly Table<Func<string, string, Table<object>>> STANDARD = new Table<Func<string, string, Table<object>>> {
            ["contact"] = (text, _1) => new Table<object> {
                ["id"] = "contact",
                ["text"] = text,
                ["done"] = new Table<object> {
                    ["any"] = new List<Shape> {
                        new Shape { @event = "cmd", where = new Where { group = "order" } },
                        new Shape { @event = "cmd", where = new Where { group = "talk" } },
                    },
                },
            },
            ["custody"] = (text, _2) => new Table<object> {
                ["id"] = "custody",
                ["text"] = text,
                ["done"] = new Table<object> { ["event"] = "cuffed" },
                ["failed"] = new Table<object> {
                    ["any"] = new List<Shape2> {
                        new Shape2 { @event = "escaped" },
                        new Shape2 { @event = "down", where = new ShapeWhere { dead = true } },
                        new Shape2 { @event = "bledOut" },
                        new Shape2 { @event = "officerDown" },
                    },
                },
            },
            ["search"] = (text, _3) => new Table<object> {
                ["id"] = "search",
                ["text"] = text,
                ["optional"] = true,
                ["done"] = new Table<object> { ["event"] = "search" },
                ["failed"] = new Table<object> {
                    ["any"] = new List<Shape2> {
                        new Shape2 { @event = "escaped" },
                        new Shape2 { @event = "down", where = new ShapeWhere { dead = true } },
                        new Shape2 { @event = "officerDown" },
                    },
                },
            },
            ["clear"] = (text, arg) => new Table<object> {
                ["id"] = "clear",
                ["text"] = text,
                ["optional"] = true,
                ["done"] = new Table<object> { ["event"] = "roomCleared", ["count"] = Js.Num((object)arg ?? 1d) },
                ["failed"] = new Table<object> { ["event"] = "officerDown" },
            },
            ["victim"] = (text, arg) => new Table<object> {
                ["id"] = $"victim-{(arg ?? "")}",
                ["text"] = text,
                ["done"] = new Table<object> {
                    ["event"] = "civilianLeft",
                    ["where"] = new Table<object> { ["id"] = arg },
                },
                ["failed"] = new Table<object> {
                    ["event"] = "civilianHit",
                    ["where"] = new Table<object> { ["id"] = arg },
                },
            },
            ["home"] = (text, _4) => new Table<object> {
                ["id"] = "home",
                ["text"] = text,
                ["done"] = new Table<object> { ["event"] = "end" },
                ["failed"] = new Table<object> { ["event"] = "officerDown" },
            },
        };

        internal static readonly JsSet<string> SUSPECT_LINES = new JsSet<string>(new List<string> {
            "agit",
            "gunOut",
            "reach",
            "recording",
            "stall",
            "refuse",
            "yelled",
            "calmOk",
            "calmMeh",
            "explainOk",
            "explainNo",
        });

        internal static bool Yes(string v) => Js.Truthy(v) && Js.Re(@"^(yes|true|y)$", "i").IsMatch(v.Trim());

        internal static string Unquote(string s) => s.Trim().Replace1(Js.Re(@"^[""“](.*)[""”]$", ""), "$1");

        /// <summary>"6-11" or "6" → [6, 11] / [6, 6].</summary>
        internal static List<double> Range(string v)
        {
            var m = Js.Exec(Js.Re(@"^\s*(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?\s*$", ""), v);
            if (m == null) return null;
            var a = Js.Num(m.At(1));
            return new List<double> { a, Js.Truthy(m.At(2)) ? Js.Num(m[2]) : a };
        }

        /// <summary>"fight 40, comply 35, flee 25" → odds that sum to 1. Percentages or fractions both work.</summary>
        internal static Table<double?> Odds(string v)
        {
            var @out = new Table<double?>();
            foreach (var m in Js.MatchAll(v, Js.Re(@"([a-zA-Z]+)\s+(\d+(?:\.\d+)?)", "g")))
                @out[m[1]] = Js.Num(m.At(2));
            var sum = @out.Values().Reduce(0d, (a, b) => a + b.Value);
            if (sum > 1.5) foreach (var k in @out.Keys()) @out[k] = @out[k].Value / 100;
            return @out;
        }

        /// <summary>"m:ss", "1:05" or plain seconds → seconds.</summary>
        internal static double? Seconds(string v)
        {
            var m = Js.Exec(Js.Re(@"^\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*s?\s*$", ""), v);
            return m != null ? Js.Num((object)m.At(1) ?? 0d) * 60 + Js.Num(m.At(2)) : (double?)null;
        }

        /// <summary>Splits the sheet into its header (before the first `##`) and named sections.</summary>
        internal static SectionsResult Sections(string md)
        {
            var head = new List<string>();
            var parts = new JsMap<string, List<string>>();
            var cur = head;
            foreach (var raw in md.SplitBy(Js.Re(@"\r?\n", "")))
            {
                var line = raw.TrimEnd();
                var h = Js.Exec(Js.Re(@"^##\s+(.+)$", ""), line);
                if (h != null)
                {
                    cur = new List<string>();
                    parts.Set(h[1].Trim().ToLowerInvariant(), cur);
                }
                else cur.Add(line);
            }
            return new SectionsResult { head = head, parts = parts };
        }

        internal static List<string> Items(List<string> lines = null)
        {
            lines ??= new List<string>();
            return lines.ConvertAll(
                l => Js.Exec(Js.Re(@"^\s*[-*]\s+(.+)$", ""), l)?.At(1)?.Trim()
            ).FindAll(x => Js.Truthy(x));
        }

        public static BeatSheetResult ParseBeatSheet(string md)
        {
            var notes = new List<string>();
            var errors = new List<string>();
            // Anything above a "---" line is the template's own instructions.
            var body = md.SplitBy(Js.Re(@"^---\s*$", "m"));
            var part1 = Sections(body[body.Count - 1]);
            var head = part1.head;
            var parts = part1.parts;
            var title = head.ConvertAll(
                l => Js.Exec(Js.Re(@"^#\s+(.+)$", ""), l)?.At(1)
            ).Find(x => Js.Truthy(x))?.Trim();
            var kv = new JsMap<string, string>();
            foreach (var l in head.Each())
            {
                var m = Js.Exec(Js.Re(@"^([a-zA-Z][\w ]*?)\s*:\s*(.+)$", ""), l);
                if (m != null) kv.Set(m[1].Trim().ToLowerInvariant(), m[2].Trim());
            }
            string Need(string k)
            {
                var v = kv.Get(k);
                if (!Js.Truthy(v)) errors.Add($"missing \"{k}:\" line at the top");
                return v ?? "";
            }
            if (!Js.Truthy(title)) errors.Add("missing the \"# Title\" line");

            var id = Need("id");
            var exit = Range(kv.Get("suspect exits") ?? "0");
            var onFoot = kv.Has("on foot") ? Yes(kv.Get("on foot")) : true;
            var driver = new Table<object> {
                ["exitAfter"] = exit ?? new List<double> { 0, 0 },
                ["seat"] = kv.Get("suspect start") ?? (onFoot ? "suspectStart" : "driverSeat"),
                ["label"] = kv.Get("suspect") ?? "Suspect",
            };
            if (onFoot) driver["onFoot"] = true;
            if (kv.Has("flees to")) driver["fleeTo"] = kv.Get("flees to");
            if (Yes(kv.Get("on sight"))) driver["onSight"] = true;
            if (kv.Has("escape radio")) driver["escapeRadio"] = Unquote(kv.Get("escape radio"));

            var intents = Odds(kv.Get("odds") ?? "");
            if (!kv.Has("odds"))
            {
                notes.Add("No \"odds:\" line: the suspect fights, complies or flees a third of the time each.");
                intents.Merge(new Table<double?> { ["fight"] = 1d / 3, ["comply"] = 1d / 3, ["flee"] = 1d / 3 });
            }
            var total = new List<string> { "fight", "comply", "flee" }.Reduce(
                0d,
                (a, k) => a + (intents[k] ?? double.NaN)
            );
            if (!(Math.Abs(total - 1) < 1e-6)) errors.Add("odds: give fight, comply and flee, adding up to 100");
            var weapon = (kv.Get("weapon") ?? "gun").ToLowerInvariant();
            if (weapon != "gun" && weapon != "knife") errors.Add($"weapon must be gun or knife, not \"{weapon}\"");

            var twists = (kv.Get("twists") ?? "").SplitBy(";").ConvertAll(
                t => t.Trim()
            ).FindAll(x => Js.Truthy(x)).ConvertAll(
                t =>
                {
                    // "pullAway 30 fight flee" or "stall 25 all"
                    var part2 = t.SplitBy(Js.Re(@"\s+", ""));
                    var tid = part2.At(0);
                    var pct = part2.At(1);
                    var who = part2.Slice(2);
                    var all = who.Count == 0
                    || who.Contains("all");
                    return new IncidentTwists {
                        id = tid,
                        odds = Js.Num(pct) > 1 ? Js.Num(pct) / 100 : Js.Num(pct),
                        intents = all ? new List<string> { "fight", "comply", "flee" } : who,
                    };
                }
            );

            var rows = Items(parts.Get("briefing")).ConvertAll(
                l =>
                {
                    var m = Js.Exec(Js.Re(@"^([^:]+):\s*(.+)$", ""), l);
                    if (m == null) errors.Add($"briefing line \"{l}\" needs a \"Key: value\" form");
                    return new IncidentBriefingRows { k = m?.At(1)?.Trim() ?? l, v = m?.At(2)?.Trim() ?? "" };
                }
            );

            // The timeline: | time | who | what |
            var dispatch = new List<IncidentDispatch>();
            var triggers = new List<Table<object>>();
            var lines = new Table<List<string>>();
            var beats = new List<Table<object>>();
            foreach (var l in parts.Get("timeline") ?? new List<string>())
            {
                var cells = l.SplitBy("|").ConvertAll(c => c.Trim());
                if (cells.Count < 4
                    || Js.Re(@"^-+$", "").IsMatch(cells.At(1) ?? "")
                    || Js.Re(@"^(t|time)$", "i").IsMatch(cells.At(1) ?? ""))
                    continue;
                var at = cells.At(1);
                var who = cells.At(2);
                var what = cells.At(3);
                var t = Seconds(at);
                if (t == null)
                {
                    errors.Add($"timeline time \"{at}\" isn't seconds or m:ss");
                    continue;
                }
                var kind = who.ToLowerInvariant();
                if (kind == "dispatch") dispatch.Add(new IncidentDispatch { at = t.Value, text = Unquote(what) });
                else if (kind == "radio")
                    triggers.Add(
                        new Table<object> {
                            ["id"] = $"radio-{Js.Str(Js.Round(t.Value))}",
                            ["when"] = new Table<object> {
                                ["all"] = new List<Shape3> {
                                    new Shape3 { after = t },
                                    new Shape3 { not = new ShapeNot { @event = "end" } },
                                },
                            },
                            ["do"] = new List<Shape4> { new Shape4 { radio = Unquote(what) } },
                        }
                    );
                else if (kind == "reach")
                    beats.Add(
                        new Table<object> {
                            ["id"] = "reach",
                            ["after"] = new List<double> { Math.Max(0, t.Value - 2), t.Value + 3 },
                            ["requires"] = new Table<object> {
                                ["states"] = new List<string> { "standing", "hands_up" },
                                ["maxCompliance"] = 70d,
                            },
                        }
                    );
                else if (kind.Starts("suspect"))
                {
                    var moment = who.SplitBy(Js.Re(@"\s+", "")).At(1) ?? "agit";
                    if (!SUSPECT_LINES.Has(moment))
                        errors.Add(
                            $"\"{who}\": the suspect's moments are {new List<string>(SUSPECT_LINES).Join(", ")}"
                        );
                    else (lines[moment] ??= new List<string>()).Add(Unquote(what));
                }
                else notes.Add($"{at} {who}: {what} (a note only; script it by hand if it should happen in game)");
            }
            if (dispatch.Count == 0) errors.Add("the timeline needs at least one \"dispatch\" row");
            if (beats.Count == 0) notes.Add("No \"reach\" row: the suspect never reaches for anything on his own.");

            var civilians = Items(parts.Get("people")).ConvertAll(
                l =>
                {
                    // "kara | Kara | victimStart | hallExit | calm 35 freeze 35 panic 30 | freeze"
                    var part3 = l.SplitBy("|").ConvertAll(x => x.Trim());
                    var cid = part3.At(0);
                    var name = part3.At(1);
                    var start = part3.At(2);
                    var @out = part3.At(3);
                    var o = part3.At(4);
                    var @as = part3.At(5);
                    if (!Js.Truthy(cid)
                        || !Js.Truthy(name)
                        || !Js.Truthy(start)
                        || !Js.Truthy(@out)
                        || !Js.Truthy(o)
                        || !Js.Truthy(@as))
                        errors.Add($"people line \"{l}\" needs six parts");
                    return new Civilians {
                        id = cid,
                        name = name,
                        start = start,
                        exit = @out,
                        odds = Odds(o ?? ""),
                        asHappened = @as,
                    };
                }
            );

            var objectives = Items(parts.Get("objectives")).ConvertAll(
                l =>
                {
                    // "contact: Make contact with the driver" or "victim kara: Get Kara out"
                    var m = Js.Exec(Js.Re(@"^(\w+)(?:\s+(\S+))?\s*:\s*(.+)$", ""), l);
                    Func<string, string, Table<object>> make = m != null ? STANDARD[m[1]] : null;
                    if (make == null)
                    {
                        errors.Add($"objective \"{l}\" must start with one of: {STANDARD.Keys().Join(", ")}");
                        return (Table<object>)null;
                    }
                    return make(m[3].Trim(), m.At(2));
                }
            );
            if (objectives.Count == 0) notes.Add("No objectives: the HUD shows none and the review grades none.");

            var grading = GradingFrom(Items(parts.Get("grading")), errors);

            var incident = Js.Make(new Table<object> {
                ["id"] = id,
                ["title"] = title ?? "",
                ["mission"] = Js.Num((object)kv.Get("mission") ?? 99d),
                ["site"] = new Table<object> { ["kind"] = Need("kind") },
            }, o4 =>
            {
                if (kv.Has("clock")) {
                    o4["clock"] = kv.Get("clock");
                }
                o4["level"] = Need("level");
                o4["briefing"] = new Table<object> {
                    ["rows"] = rows,
                    ["caption"] = (kv.Get("caption") ?? title) ?? "",
                };
                o4["roles"] = new Table<object> { ["driver"] = driver };
                o4["intents"] = intents;
                o4["asHappened"] = new Table<object> {
                    ["intent"] = kv.Get("as happened") ?? "fight",
                    ["twists"] = new List<object>(),
                };
                if (twists.Count != 0) {
                    o4["twists"] = twists;
                    o4["maxTwists"] = Js.Num((object)kv.Get("max twists") ?? 1d);
                }
                o4["beats"] = beats;
                o4["reachItem"] = new Table<object> { ["fight"] = weapon, ["comply"] = "phone", ["flee"] = "phone" };
                o4["dispatch"] = dispatch;
                if (lines.Keys().Count != 0) {
                    o4["lines"] = lines;
                }
                if (civilians.Count != 0) {
                    o4["civilians"] = civilians;
                }
                if (objectives.Count != 0) {
                    o4["objectives"] = objectives.FindAll(x => x != null);
                }
                if (triggers.Count != 0) {
                    o4["triggers"] = triggers;
                }
                if (grading != null) {
                    o4["grading"] = grading;
                }
                o4["intro"] = Unquote(kv.Get("intro") ?? "");
            });
            if (!kv.Has("intro")) errors.Add("missing \"intro:\" line (the incident video's opening narration)");
            if (!kv.Has("mission")) notes.Add("No \"mission:\" number: it sorts last on the menu (99).");
            if (lines.Keys().Count == 0) notes.Add("No suspect lines: he says the traffic stop's lines.");
            var parsed = Schemas.SafeParse<IIncident>(Schemas.IncidentSchema, incident);
            if (!parsed.success)
                foreach (var i in ((Unfit)parsed.error).issues) errors.Add($"{Js.Or(i.path, "incident")}: {i.message}");
            return new BeatSheetResult {
                incident = incident,
                notes = notes,
                errors = new List<string>(new JsSet<string>(errors)),
            };
        }

        /// <summary>
        /// The optional "## Grading" section: `skip: search, weapons`, `endings: cuffed, aided`,
        /// `wording: explained = Explained why you were there`, `bonus: cmd id=ems | Called E.M.S. | 4`
        /// (an event, an optional field=value, the review line, the points; `penalty:` works the same,
        /// and `absent` after the event means "when it never happened").
        /// </summary>
        internal static Table<object> GradingFrom(List<string> lines, List<string> errors)
        {
            var g = new Table<object>();
            List<string> List(string v) => v.SplitBy(Js.Re(@"[\s,]+", "")).FindAll(x => Js.Truthy(x));
            foreach (var l in lines.Each())
            {
                var m = Js.Exec(Js.Re(@"^(skip|endings|wording|bonus|penalty)\s*:\s*(.+)$", ""), l);
                if (m == null)
                {
                    errors.Add($"grading line \"{l}\" must start with skip, endings, wording, bonus or penalty");
                    continue;
                }
                var key = m.At(1);
                var val = m.At(2);
                if (key == "skip")
                {
                    g["procedure"] = Js.Make(new Table<object>((Table<object>)g["procedure"]), o1 =>
                    {
                        o1.Merge(new Table<object>(List(val).ConvertAll(k => ((string, object))(k, false))));
                    });
                }
                else if (key == "endings") g["goodEndings"] = List(val);
                else if (key == "wording")
                {
                    var w = Js.Exec(Js.Re(@"^(\w+)\s*=\s*(.+)$", ""), val);
                    if (w != null)
                        g["wording"] = new Table<object>((Table<object>)g["wording"]) { [w[1]] = w[2].Trim() };
                    else errors.Add($"grading wording \"{val}\" needs \"item = text\"");
                }
                else
                {
                    var part2 = val.SplitBy("|").ConvertAll(x => x.Trim());
                    var what = part2.At(0);
                    var text = part2.At(1);
                    var pts = part2.At(2);
                    var part3 = List(what ?? "");
                    var @event = part3.At(0);
                    var rest = part3.Slice(1);
                    var n = Js.Num(pts);
                    if (!Js.Truthy(@event) || !Js.Truthy(text) || !Js.IsFinite(n))
                    {
                        errors.Add($"grading {key} \"{val}\" needs \"event | text | points\"");
                        continue;
                    }
                    var where = new Table<string>(rest.FindAll(
                        r => r.Contains("=")
                    ).ConvertAll(r => (r.SplitBy("=")[0], r.SplitBy("=")[1])));
                    g["extras"] ??= new List<object>();
                    ((List<object>)g["extras"]).Add(
                        Js.Make(new Table<object> { ["event"] = @event }, o4 =>
                        {
                            if (where.Keys().Count != 0) {
                                o4["where"] = where;
                            }
                            if (rest.Contains("absent")) {
                                o4["absent"] = true;
                            }
                            o4["text"] = text;
                            o4["pts"] = key == "penalty" ? -Math.Abs(n) : Math.Abs(n);
                        })
                    );
                }
            }
            return g.Keys().Count != 0 ? g : null;
        }

        /// <summary>The draft as an incident, once it has no errors.</summary>
        public static IIncident IncidentFromBeatSheet(string md)
        {
            var r = ParseBeatSheet(md);
            if (r.errors.Count != 0) throw new Exception(r.errors.Join("\n"));
            return Schemas.Parse<IIncident>(Schemas.IncidentSchema, r.incident);
        }
    }
}
