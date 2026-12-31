using System;
using PaidLeave.Sculpting;

namespace PaidLeave.Views
{
    /// One officer for every seat in co-op, so friends can tell each other apart from across a street (render/officerLooks.ts).
    /// The first is the officer from before. The second seat is also Unit 14 when somebody alone calls for backup.
    public static class OfficerLooks
    {
        public const int Count = 5;

        /// What the officer in seat `i` looks like (nobody's seat, a watcher's: the first). A new one each time.
        public static Look OfficerLook(int i)
        {
            var seat = Math.Max(0, i) % Count;
            var l = new Look { top = 0x1b2234, bottom = 0x1b2234, vest = true, gloves = true };
            switch (seat)
            {
                case 0: l.skin = 0xc59374; l.hair = 0x2a2018; break;
                case 1: l.skin = 0x5c3a26; l.hair = 0x14110f; l.build = "heavy"; l.hat = "cap"; l.hairdo = "buzz"; break;
                case 2: l.skin = 0xe0b896; l.hair = 0xb8b4a8; l.build = "slim"; l.old = true; l.top = 0x5f7f9c; break;
                case 3: l.skin = 0xd1a07e; l.hair = 0x8a4a22; l.build = "stocky"; l.hairdo = "curly"; break;
                default: l.skin = 0x8a5a3c; l.hair = 0x14110f; l.hat = "beanie"; l.top = 0x5f7f9c; break;
            }
            return l;
        }

        /// Whether seat `i` wears glasses.
        public static bool Glasses(int i) => Math.Max(0, i) % Count == 2;
    }
}
