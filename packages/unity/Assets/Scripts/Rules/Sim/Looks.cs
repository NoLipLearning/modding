// From packages/sim/src/looks.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// How a person looks: colours, plus (plan C8) a build, an outfit and the things that can come off.
    /// The wear fields are optional: a look without them is a plain tee and jeans on an average build.
    /// </summary>
    public sealed partial class Look
    {
        public double skin;
        public double top;
        public double bottom;
        public double hair;
        public string outfit;
        public string build;
        public string hat;
        public bool? glasses;
        public string hairdo;
        public bool? old;
        public bool? barefoot;
        /// <summary>Man or woman (Eric, Dec 20): body shape, voice and grunts. Missing reads as a man.</summary>
        public string sex;
    }

    public sealed partial class CallLooksResult
    {
        public ILook driver;
        public List<ILook> civilians;
        public List<ILook> extras;
    }

    public sealed partial class InPictureOrderResult
    {
        public List<CivilianDef> defs;
        public List<ILook> looks;
    }

    public sealed partial class All
    {
        public CivilianDef d;
        public ILook look;
    }

    public static class Looks
    {
        /// <summary>
        /// Skin tones, light to deep. The brown and deep end is listed more than once so Black and brown
        /// people turn up often in every role (callers, victims, bystanders, suspects), not as a rarity.
        /// </summary>
        internal static readonly List<double> SKINS = new List<double> {
            0xf0c8a8,
            0xe0b896,
            0xd1a07e,
            0xc59374,
            0xa8775a,
            0x9a6a4a,
            0x8a5a3c,
            0x7a4e34,
            0x6e4630,
            0x5c3a26,
            0x4f3222,
            0x3d2618,
            0x8a5a3c,
            0x6e4630,
            0x4f3222,
            0x5c3a26,
        };

        internal static readonly List<double> TOPS = new List<double> {
            0x2d3138,
            0x6b2a2a,
            0x2f5d7a,
            0x8a7a52,
            0x3e5a36,
            0x5a2a5a,
            0xb8b4a8,
            0x1c1c20,
            0x8a3a2a,
            0x2a4a6e,
            0xa08a3a,
            0x4a4e56,
        };

        internal static readonly List<double> BOTTOMS = new List<double> {
            0x2b3552,
            0x24262c,
            0x3a3a44,
            0x4a3d2c,
            0x5a5a60,
            0x1d2230,
            0x3c4a5a,
        };

        internal static readonly List<double> HAIRS = new List<double> {
            0x14110f,
            0x0f0c0a,
            0x3b2618,
            0x8a6a3a,
            0x5a3a22,
            0x9a9a96,
            0x2a2018,
        };

        /// <summary>A small hash-based dice roller: looks never draw on the run's own dice, so nothing else changes.</summary>
        internal static Func<double> Dice(double seed, string salt)
        {
            var h = Js.Ushr(Js.Xor32(seed, 2654435769d), 0);
            for (int i = 0; i < salt.Length; i++) h = Js.Ushr(Js.Imul(Js.Xor32(h, salt.CodeAt(i)), 16777619), 0);
            return () =>
            {
                h = Js.Ushr(h + 0x6d2b79f5, 0);
                var t = h;
                t = Js.Imul(Js.Xor32(t, Js.Ushr(t, 15)), Js.Or32(t, 1));
                t = Js.Xor32(t, t + Js.Imul(Js.Xor32(t, Js.Ushr(t, 7)), Js.Or32(t, 61)));
                return Js.Ushr(Js.Xor32(t, Js.Ushr(t, 14)), 0) / 4294967296d;
            };
        }

        /// <summary>How often each build and outfit comes up (out of the sum).</summary>
        internal static readonly List<(string, double)> BUILD_ODDS = new List<(string, double)> {
            ("average", 40d),
            ("slim", 20d),
            ("heavy", 25d),
            ("stocky", 15d),
        };

        internal static readonly List<(string, double)> OUTFIT_ODDS = new List<(string, double)> {
            ("tee", 22d),
            ("hoodie", 12d),
            ("tank", 8d),
            ("polo", 8d),
            ("jogger", 7d),
            ("cardigan", 6d),
            ("hivis", 6d),
            ("apron", 6d),
            ("robe", 6d),
            ("suit", 6d),
            ("biker", 5d),
            ("bartender", 4d),
        };

        /// <summary>An outfit's own colours: [tops, bottoms] to pick from, or null to keep the rolled colours.</summary>
        internal static readonly Table<List<List<double>>> SCHEMES = new Table<List<List<double>>> {
            ["bartender"] = new List<List<double>> { new List<double> { 0xe8e6e0 }, new List<double> { 0x18181c } },
            ["tank"] = new List<List<double>> {
                new List<double> { 0xd8d0b8, 0xe4e0d4 },
                new List<double> { 0x2b3552, 0x5a5a60, 0x3c4a5a },
            },
            ["jogger"] = new List<List<double>> {
                new List<double> { 0xd23a3a, 0x2f7ad0, 0x30a060, 0xf0a020 },
                new List<double> { 0x24262c, 0x5a5a60 },
            },
            ["polo"] = new List<List<double>> {
                new List<double> { 0xa8d0e8, 0xf0c8d0, 0xe8e0b0, 0xffffff, 0x9ad0a0 },
                new List<double> { 0xc8b48a, 0x2b3552 },
            },
            ["robe"] = new List<List<double>> {
                new List<double> { 0xe8a0b8, 0x7aa0d8, 0xe8e0d0, 0x8a5a8a },
                new List<double> { 0x1d2230, 0x5a5a60 },
            },
            ["suit"] = new List<List<double>> {
                new List<double> { 0x23262e, 0x2a3450, 0x3a3a40 },
                new List<double> { 0x23262e, 0x2a3450, 0x3a3a40 },
            },
            ["cardigan"] = new List<List<double>> {
                new List<double> { 0x8a6a4a, 0x6a5a48, 0x9a8a6a, 0x5a3a3a },
                new List<double> { 0x4a3d2c, 0x5a5a60 },
            },
            ["biker"] = new List<List<double>> {
                new List<double> { 0x1c1c20, 0x2d3138 },
                new List<double> { 0x2b3552, 0x1d2230 },
            },
        };

        /// <summary>The chance of each hat with an outfit (the rest: a cap now and then).</summary>
        internal static readonly Table<(string, double)?> HAT_FOR = new Table<(string, double)?> {
            ["jogger"] = ("cap", 0.5),
            ["polo"] = ("cap", 0.3),
            ["hivis"] = ("hardhat", 0.5),
            ["tank"] = ("cap", 0.35),
            ["hoodie"] = ("beanie", 0.25),
        };

        /// <summary>How many of the rolled bystanders, callers and walkers are women.</summary>
        public const double WOMEN = 0.5;

        /// <summary>A look rolled from the run's seed for one person (`who` tells them apart).</summary>
        public static ILook RollLook(double seed, string who)
        {
            Func<double> r = Dice(seed, who);
            T Pick<T>(List<T> a) => a[(int)Math.Floor(r() * a.Count)];
            var look = new Look { skin = Pick(SKINS), top = Pick(TOPS), bottom = Pick(BOTTOMS), hair = Pick(HAIRS) };
            // Drawn after the colours, so the colours a seed gave before outfits existed stay the same.
            T Odds<T>(List<(T, double)> list)
            {
                var x = r() * list.Reduce(0d, (a, pair) => a + pair.Item2);
                foreach (var (v, w) in list) if ((x -= w) < 0) return v;
                return list[0].Item1;
            }
            look.build = Odds(BUILD_ODDS);
            look.outfit = Odds(OUTFIT_ODDS);
            var scheme = SCHEMES[look.outfit];
            var top = Pick(scheme?.At(0) ?? new List<double> { look.top });
            var bottom = Pick(scheme?.At(1) ?? new List<double> { look.bottom });
            look.top = top;
            look.bottom = bottom;
            var part1 = HAT_FOR[look.outfit] ?? ("cap", 0.12);
            var hat = part1.Item1;
            var chance = part1.Item2;
            var roll = r();
            if (roll < chance) look.hat = hat;
            else if (roll > 0.97) look.hat = "headlamp";
            var specs = look.outfit == "suit" || look.outfit == "cardigan" ? 0.45 : 0.2;
            if (r() < specs) look.glasses = true;
            // Drawn last, so every look a seed gave before men and women existed stays the same.
            look.sex = r() < WOMEN ? "f" : "m";
            return look;
        }

        /// <summary>
        /// Passers-by, dressed by hand (Eric, Dec 25: "more variety that fits"). Rolled ones never got a hairdo, grey
        /// hair or half the clothes, and two could come round the corner alike. Everyone on the street is somebody.
        /// </summary>
        internal static readonly Table<List<StreetEntry>> STREET = new Table<List<StreetEntry>> {
            ["f"] = new List<StreetEntry> {
                new StreetEntry {
                    outfit = "quilted",
                    top = 0xd0452f,
                    bottom = 0x2b3552,
                    hair = 0x9a9a96,
                    hairdo = "set",
                    old = true,
                    build = "heavy",
                },
                new StreetEntry {
                    outfit = "jogger",
                    top = 0x2f9ad0,
                    bottom = 0x24262c,
                    hair = 0x3b2618,
                    hairdo = "bun",
                    hat = "cap",
                    build = "slim",
                },
                new StreetEntry {
                    outfit = "cardigan",
                    top = 0xd8b04a,
                    bottom = 0x4a3d2c,
                    hair = 0x14110f,
                    hairdo = "curly",
                    glasses = true,
                },
                new StreetEntry {
                    outfit = "sweatshirt",
                    top = 0xe88ab0,
                    bottom = 0x3c4a5a,
                    hair = 0x8a6a3a,
                    hairdo = "long",
                },
                new StreetEntry {
                    outfit = "suit",
                    top = 0x3a5a4a,
                    bottom = 0x3a5a4a,
                    hair = 0x2a2018,
                    hairdo = "bob",
                    glasses = true,
                },
                new StreetEntry {
                    outfit = "workwear",
                    top = 0xc87a30,
                    bottom = 0x2d3138,
                    hair = 0x5a3a22,
                    hairdo = "bun",
                    build = "stocky",
                },
                new StreetEntry {
                    outfit = "tank",
                    top = 0x7a4ab0,
                    bottom = 0x5a5a60,
                    hair = 0x0f0c0a,
                    hairdo = "curly",
                    build = "heavy",
                },
                new StreetEntry {
                    outfit = "western",
                    top = 0xb8433a,
                    bottom = 0x2b3552,
                    hair = 0xb8b4a8,
                    hairdo = "long",
                    old = true,
                },
            },
            ["m"] = new List<StreetEntry> {
                new StreetEntry {
                    outfit = "cardigan",
                    top = 0x5a7a5a,
                    bottom = 0x5a5a60,
                    hair = 0xb8b4a8,
                    hairdo = "bald",
                    old = true,
                    glasses = true,
                },
                new StreetEntry {
                    outfit = "sweatshirt",
                    top = 0xe07a2a,
                    bottom = 0x24262c,
                    hair = 0x14110f,
                    hairdo = "curly",
                    build = "heavy",
                },
                new StreetEntry {
                    outfit = "western",
                    top = 0x3f6fb5,
                    bottom = 0x4a3d2c,
                    hair = 0x8a6a3a,
                    hairdo = "crop",
                    build = "slim",
                },
                new StreetEntry {
                    outfit = "workwear",
                    top = 0x8a7a52,
                    bottom = 0x2b3552,
                    hair = 0x3b2618,
                    hairdo = "short",
                    hat = "hardhat",
                    build = "stocky",
                },
                new StreetEntry {
                    outfit = "suit",
                    top = 0x6a5a78,
                    bottom = 0x6a5a78,
                    hair = 0x2a2018,
                    hairdo = "crop",
                    glasses = true,
                },
                new StreetEntry {
                    outfit = "hoodie",
                    top = 0x2fa39a,
                    bottom = 0x3a3a44,
                    hair = 0x5a3a22,
                    hairdo = "long",
                    hat = "beanie",
                    build = "slim",
                },
                new StreetEntry {
                    outfit = "quilted",
                    top = 0xa03a3a,
                    bottom = 0x4a4e56,
                    hair = 0x9a9a96,
                    hairdo = "short",
                    old = true,
                    build = "heavy",
                },
                new StreetEntry {
                    outfit = "polo",
                    top = 0xe8e0b0,
                    bottom = 0xc8b48a,
                    hair = 0x0f0c0a,
                    hairdo = "buzz",
                    hat = "cap",
                },
            },
        };

        /// <summary>What passer-by number `n` wears: the next one along for a man or a woman, so nobody meets their double.</summary>
        public static ILook StreetLook(double n)
        {
            lock (street)
            {
                while (street.Count <= n) street.Add(DressStreet(street.Count));
                return new Look(street[(int)n]);
            }
        }
        /// <summary>Number n's clothes depend on those before them, so they are worked out once, in a row. As many as the town has ever had people.</summary>
        static readonly List<ILook> street = new List<ILook>();
        static ILook DressStreet(double n)
        {
            ILook Own(double i) => RollLook(i * 7919 + 13, "walker");
            var part1 = Own(n);
            var skin = part1.skin;
            var sex = part1.sex ?? "m";
            double before = 0;
            for (int i = 0; i < n; i++) if (Own(i).sex == sex) before++;
            var list = STREET[sex];
            var look = new Look(list[(int)(before % list.Count)]) { skin = skin, sex = sex };
            // A crowd of more than sixteen: the second time round, in another top.
            if (before >= list.Count)
            {
                // Friends walk beside each other, and they have numbers next to each other: not the colour of the last few, nor the one these clothes had before.
                double was = look.top, round = Math.Floor(before / list.Count);
                var worn = new List<double> { was };
                for (var i = Math.Max(0, n - 4); i < n; i++) worn.Add(street[(int)i].top);
                look.top = Wardrobe.Fresh(worn, before * 5 + round * 3) ?? look.top;
                if (look.bottom == was) look.bottom = look.top;
            }
            return look;
        }

        /// <summary>The three at the roadworks (`WORKERS` in `roadwork.ts`): the same vest and hat, nothing else the same.</summary>
        internal static readonly List<ILook> WORK = new List<ILook> {
            new Look {
                outfit = "hivis",
                top = 0xf07a1c,
                bottom = 0x2b3552,
                skin = 0xc68a5c,
                hair = 0x1a120d,
                hairdo = "buzz",
                hat = "hardhat",
                build = "stocky",
                sex = "m",
            },
            new Look {
                outfit = "hivis",
                top = 0xc8e02a,
                bottom = 0x6a5a40,
                skin = 0xe8b48c,
                hair = 0x7a4a24,
                hairdo = "bald",
                hat = "beanie",
                build = "slim",
                sex = "m",
            },
            new Look {
                outfit = "hivis",
                top = 0xf07a1c,
                bottom = 0x4a4e48,
                skin = 0xe0a880,
                hair = 0x9a9a98,
                hairdo = "short",
                hat = "hardhat",
                glasses = true,
                sex = "m",
            },
        };

        public static ILook WorkLook(double job) => new Look(WORK[(int)(job % WORK.Count)]);

        /// <summary>How dispatch would describe a look's clothes ("hoodie, red cap").</summary>
        public static string DescribeWear(ILook l)
        {
            var @out = new List<string> { SharedOutfits.OUTFIT_WORDS[l.outfit ?? "tee"] };
            if (Js.Truthy(l.hat)) @out.Add(SharedOutfits.HAT_WORDS[l.hat]);
            if (l.glasses == true) @out.Add("glasses");
            return @out.Join(", ");
        }

        /// <summary>Light skin (the skinned character pack has a light and a dark texture).</summary>
        public static bool LightSkin(ILook l) => Js.And32(Js.Shr(l.skin, 16), 0xff) > 0xb0;

        /// <summary>
        /// How everyone on a call looks this run: the content's own look where it sets one (a suspect the
        /// dispatcher described, a named bystander), else rolled from the seed, so each run brings new faces.
        /// </summary>
        public static CallLooksResult CallLooks(IIncident incident, double seed)
        {
            // A call that pins the suspect's colours but names no outfit is describing plain clothes:
            // keep the dispatcher honest and leave the outfit's add-ons off.
            var pinned = incident.roles.driver.look;
            var rolled = RollLook(seed, "driver");
            if (pinned != null && (pinned.top != null || pinned.bottom != null) && !Js.Truthy(pinned.outfit))
                rolled.outfit = "tee";
            // A call that names the hairdo wants it seen: a rolled cap would sink into it, all but the brim.
            if (Js.Truthy(pinned?.hairdo)) rolled.hat = null;
            // The comic cast (plan 13): dress the suspect as one unless the call pins his clothes.
            var cast = Cast.CastFor(seed, "driver");
            // Every written call's suspect is a "he" (the dispatcher says "Male, forty-one"), so suspects are men
            // unless the call or their cast type says otherwise (the grandmother with a shotgun).
            rolled.sex = "m";
            var driver = cast != null
            && pinned == null
                ? (ILook)Cast.DressAs(rolled, cast, seed, "driver")
                : (ILook)Js.Make(new IncidentRolesExtrasLook(rolled), o1 =>
                {
                    o1.Assign(pinned);
                });
            // Dressed by hand (wardrobe.ts), and nobody may turn up in somebody else's top.
            var dressed = incident.real != null
                ? Js.ToTable<Wear>(new Tag())
                : Wardrobe.WARDROBE[incident.id] ?? new Table<Wear>();
            // Who gives way when two tops match: the later group changes. The suspect the call describes never does.
            var groups = new List<List<ILook>> {
                new List<ILook>(),
                new List<ILook>(),
                new List<ILook>(),
                new List<ILook>(),
            };
            ILook Mine(ILook look, IMineWear wear, double group)
            {
                var @out = Js.Make(new Look(look), o2 =>
                {
                    o2.Assign(wear);
                });
                if (wear != null && Js.Truthy(look.hat) && !Js.Truthy(wear.hat)) @out.hat = null;
                groups[(int)group].Add(@out);
                return @out;
            }
            var dressedDriver = Mine(driver, null, pinned?.top != null || cast != null && pinned == null ? 0 : 2);
            var extras = (incident.roles.extras ?? new List<IncidentRolesExtras>()).Map(
                (x, i) => Mine(
                    new Look((ILook)x.look ?? RollLook(seed, $"extra:{Js.Str(i)}")) { sex = x.look?.sex ?? "m" },
                    dressed[$"extra{Js.Str(i + 1)}"],
                    x.look != null || dressed[$"extra{Js.Str(i + 1)}"] != null ? 1 : 2
                )
            );
            // In a crowd (Mobs.cs) nobody wears what somebody else there does, and there are only so many vests in a town.
            // People who stand together have numbers next to each other (Gather.Plans).
            var seen = new List<ILook>();
            var vests = 0;
            ILook Crowd(string id)
            {
                // How much somebody in these clothes would look like somebody who is there.
                double Like(ILook l)
                {
                    double much = 0;
                    for (var i = 0; i < seen.Count; i++)
                    {
                        var (o, by) = (seen[i], seen.Count - i <= 15);
                        if (Wardrobe.Alike(o.top, l.top)) much += (by ? 4 : 0) + (seen.Count - i <= 6 ? 6 : 0) + (o.outfit == l.outfit ? 6 : 0);
                        else if (by && o.outfit == l.outfit) much += 0.5;
                    }
                    foreach (var g in groups) foreach (var o in g) if (Wardrobe.Alike(o.top, l.top)) much += o.outfit == l.outfit ? 10 : 3;
                    return much;
                }
                // A colour none of the last so many has: those nearest count most if there are not enough colours for all.
                double? Other(int last, int go) => Wardrobe.Fresh(seen.GetRange(Math.Max(0, seen.Count - last), Math.Min(last, seen.Count)).ConvertAll(o => o.top), seen.Count * 7 + go);
                ILook best = null;
                var least = double.PositiveInfinity;
                for (var go = 0; go < 40 && least > 0; go++)
                {
                    var l = RollLook(seed, go == 0 ? $"civ:{id}" : $"civ:{id}:{go}");
                    if (l.outfit == "hivis" && vests >= 3) continue;
                    for (var k = 0; k < 2; k++)
                    {
                        if (Like(l) is var like && like < least) (best, least) = (new Look(l), like);
                        // The same clothes in a colour nobody near them has. (A safety vest has its own.)
                        if (l.outfit == "hivis" || (Other(15, go) ?? Other(9, go) ?? Other(5, go)) is not { } top) break;
                        if (l.bottom == l.top) l.bottom = top;
                        l.top = top;
                    }
                }
                seen.Add(best);
                if (best.outfit == "hivis") vests++;
                return best;
            }
            var civilians = (incident.civilians ?? new List<CivilianDef>()).ConvertAll(
                c =>
                {
                    // Horde slots copy one bystander's look; the cast dresses each one fresh.
                    var t = Cast.CastFor(seed, c.id);
                    if (Mobs.Is(c.id)) return Crowd(c.id);
                    var own = RollLook(seed, $"civ:{c.id}");
                    if (t != null) return Mine(Cast.DressAs(own, t, seed, c.id), null, 0);
                    // A written bystander keeps their clothes; one the call didn't name a sex for gets a rolled one.
                    var sex = (c.sex ?? c.look?.sex) ?? own.sex;
                    var wear = dressed[c.id] ?? (incident.real != null
                    || c.look != null
                        ? null
                        : Wardrobe.WALK_ON_WARDROBE[c.id]);
                    return Mine(
                        c.look != null ? (ILook)new Look(c.look) { sex = sex } : new Look(own) { sex = sex },
                        wear,
                        Wardrobe.WALK_ON_WARDROBE[c.id] != null ? 3 : c.look != null || wear != null ? 1 : 2
                    );
                }
            );
            if (incident.real == null)
            {
                var worn = groups[0].ConvertAll(l => l.top);
                foreach (var l in new List<ILook> { Js.Spread(groups[1]), Js.Spread(groups[2]) })
                {
                    Wardrobe.OwnTop(l, worn);
                    worn.Add(l.top);
                }
                // Two walk-ons in one call are rare, so they only keep clear of the people who belong there.
                foreach (var l in groups[3]) Wardrobe.OwnTop(l, worn);
            }
            return new CallLooksResult { driver = dressedDriver, civilians = civilians, extras = extras };
        }

        /// <summary>
        /// The call's people and their looks in the order they stand in a picture of it: whoever is there first, as the
        /// world has them, then the rest. A picture knows people only by their place in line, and most walk-ons don't
        /// turn up: drawn in the order of the file, the stoner had the lawyer's body.
        /// </summary>
        public static InPictureOrderResult InPictureOrder(
            List<CivilianDef> defs,
            List<ILook> looks,
            List<ISceneCastIncCivilians> there
        )
        {
            var all = (defs ?? new List<CivilianDef>()).Map((d, i) => new All { d = d, look = looks[(int)i] });
            var first = (there ?? new List<ISceneCastIncCivilians>()).FlatMap(
                c => Js.ListOf<All>((object)all.Find(x => x.d.id == c.id) ?? new List<All>())
            );
            var line = new List<All>(first) { Js.Spread(all.FindAll(x => !first.Contains(x))) };
            return new InPictureOrderResult { defs = line.ConvertAll(x => x.d), looks = line.ConvertAll(x => x.look) };
        }
    }
}
