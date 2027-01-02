using System;

namespace PaidLeave.Front
{
    /// Colours of the shirt, the trousers and the sleeve seen in first person; `Shirt` and `Trim` for the locker picture.
    public sealed class Uniform
    {
        public readonly string Id;
        public readonly string Name;
        public readonly string Blurb;
        public readonly int Rank;
        public readonly int Top;
        public readonly int Bottom;
        public readonly int Sleeve;
        public readonly string Shirt;
        public readonly string Trim;
        public Uniform(string id, string name, string blurb, int rank, int top, int bottom, int sleeve, string shirt, string trim) =>
            (Id, Name, Blurb, Rank, Top, Bottom, Sleeve, Shirt, Trim) = (id, name, blurb, rank, top, bottom, sleeve, shirt, trim);
    }
    /// A patrol car's paint, and the picture on its doors.
    public sealed class Livery
    {
        public readonly string Id;
        public readonly string Name;
        public readonly string Blurb;
        public readonly int Rank;
        public readonly int Paint;
        public readonly int Door;
        public readonly string Ground;
        public readonly string Ink;
        public readonly string Accent;
        public readonly string Badge;
        public readonly string Name1;
        public readonly string Name2;
        public readonly string Tag;
        public readonly string Motto1;
        public readonly string Motto2;
        public readonly string Footer;
        public Livery(string id, string name, string blurb, int rank, int paint, int door, string ground, string ink, string accent, string badge, string name1, string name2, string tag, string motto1, string motto2, string footer) =>
            (Id, Name, Blurb, Rank, Paint, Door, Ground, Ink, Accent, Badge, Name1, Name2, Tag, Motto1, Motto2, Footer) = (id, name, blurb, rank, paint, door, ground, ink, accent, badge, name1, name2, tag, motto1, motto2, footer);
    }
    /// Gear the ranks hand out.
    public sealed class Gear
    {
        public readonly string Id;
        public readonly string Name;
        public readonly string Blurb;
        public readonly int Rank;
        public readonly bool Ready;
        public Gear(string id, string name, string blurb, int rank, bool ready) =>
            (Id, Name, Blurb, Rank, Ready) = (id, name, blurb, rank, ready);
    }

    /// What ranks unlock (packages/client/src/cosmetics.ts). Chosen and drawn on this computer only.
    public static class Locker
    {
        public static readonly Uniform[] Uniforms =
        {
            new Uniform("navy", "Standard Issue Navy", "Hides stains. All of them.", 0, 0x1b2234, 0x1b2234, 0x203a96, "#1d2a52", "#f2b61c"),
            new Uniform("powder", "Sunday Best Powder Blue", "For press conferences and funerals. Same energy.", 2, 0x5f86bd, 0x2a3a5c, 0x6a92cc, "#6f97d0", "#ffffff"),
            new Uniform("tactical", "Tactical Black (Looks Scary, Is Not)", "Eleven pockets. Ten of them empty.", 4, 0x17181c, 0x17181c, 0x2a2c33, "#25272e", "#8b8f99"),
            new Uniform("gold", "Gold-Plated Dress Uniform", "Paid for by the very same surplus.", 7, 0x8a6a1c, 0x2a2208, 0xc99a1c, "#c9a02a", "#fff1b0"),
        };
        public static readonly Livery[] Liveries =
        {
            new Livery("classic", "Classic Black and White", "Serving. Snoozing.", 0, 0x171b26, 0xf2f3f6, "#ffffff", "#10131c", "#1a3f9a", "#f2b61c", "PAID LEAVE", "POLICE DEPT.", "SERVING  •  SNOOZING", "To Protect", "and Pause", "EMERGENCIES: PLEASE HOLD"),
            new Livery("retro", "Retro Pursuit", "1974 called. It would like its budget back.", 3, 0x8a5a2b, 0xe9dcc0, "#eadfc4", "#3a2410", "#c2561d", "#c2561d", "PAID LEAVE", "SHERIFF-ISH", "EST. 1974  •  NAP TIME", "Keep Calm", "and Cruise On", "NO SIREN BEFORE NOON"),
            new Livery("gold", "Gold-Plated Budget Surplus", "Money left in the account. It had to go somewhere.", 6, 0xd1a42a, 0xf4dc84, "#f6e39a", "#2c1d00", "#7a5200", "#ffffff", "PAID LEAVE", "GOLD EDITION", "USE IT OR LOSE IT", "To Protect", "and Plate", "FUNDED BY LEFTOVER BUDGET"),
            new Livery("unmarked", "Undercover (Obviously)", "Nobody will suspect a thing.", 8, 0x6c7075, 0x80858b, "#848990", "#101216", "#101216", "#d8dce2", "NOT A", "POLICE CAR", "DEFINITELY A SEDAN", "Nothing to", "see here", "PLEASE IGNORE THE LIGHT BAR"),
        };
        public const int PepperRank = 0;
        public static readonly Gear[] Gears =
        {
            new Gear("pepper", "Pepper Spray", "Short range, five bursts. Everyone in the stream cries. Key 4 or the gear wheel.", 0, true),
            new Gear("beanbag", "Bean-Bag Shotgun", "Less-lethal, more-lethal-than-advertised. In the trunk.", 0, true),
            new Gear("shotgun", "Shotgun", "Close range, one pump, a lot of paperwork. In the trunk.", 2, true),
            new Gear("rifle", "Patrol Rifle", "Goes through doors, and then the paperwork goes through you. In the trunk.", 4, true),
        };
        public static Uniform UniformOf(string id) => Array.Find(Uniforms, u => u.Id == id) ?? Uniforms[0];
        public static Livery LiveryOf(string id) => Array.Find(Liveries, l => l.Id == id) ?? Liveries[0];

        /// The rank the player holds now, set whenever XP changes.
        public static int RankNow;
        public static bool PepperUnlocked => RankNow >= PepperRank;
        /// Whether the locker lets this officer take a long gun from the trunk.
        public static bool LongGunUnlocked(string id) => Array.Find(Gears, g => g.Id == id) is { } g2 && g2.Ready && RankNow >= g2.Rank;
        /// What the player may really wear: anything not unlocked falls back to the standard.
        public static (string uniform, string livery) Wearable((string uniform, string livery) c, int rank)
        {
            var (u, l) = (UniformOf(c.uniform), LiveryOf(c.livery));
            return (u.Rank <= rank ? u.Id : Uniforms[0].Id, l.Rank <= rank ? l.Id : Liveries[0].Id);
        }
        /// "Rank 3 · Senior Officer of Record" for a lock label.
        public static string RankLabel(int rank) => $"Rank {rank + 1} · {(rank >= 0 && rank < Rank.All.Length ? Rank.All[rank].Title : "")}";
    }
}
