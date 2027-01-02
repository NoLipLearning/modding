using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.PartKits;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;

    /// Cardboard on a stick ("placard0" and up in `hold`). No party, no politician, nobody's real slogan: these people want paid leave like the department has,
    /// and a little less of each other.
    public static class Placards
    {
        public static readonly string[] SAYS =
        {
            "PAID\nLEAVE\nFOR ALL", "I USED\nPTO FOR\nTHIS", "MY OTHER\nSUIT IS\nA SUIT", "NOT A\nHANDLE", "HONK IF\nSALARIED", "THIS IS\nMY BACK",
            "ASK ME\nABOUT\nMY FAN", "I CAN'T\nSEE", "WRONG\nMARCH", "THE COPS\nGET IT!", "DO NOT\nSPRAY\nHOLE", "WE HAVE\nSNACKS",
        };
        static readonly (string ink, string board)[] PAINT = { ("#16141a", "#f6dfb4"), ("#b3241c", "#f2efe6"), ("#1d1b22", "#f2d34a"), ("#1c4fa0", "#f2efe6") };
        public static string Kind(int i) => "placard" + i % SAYS.Length;

        /// How high its middle is when it lies flat in the road.
        public const double LIES = 0.012;

        /// The arm sticks out to the side in one of those suits; the stick stands up all the same.
        const double LEAN = 0.72;

        static Group Make(int i)
        {
            const double w = 0.6, h = 0.46;
            var g = new PartKit().Box(0xb98a55, (0.022, 0.86, 0.014), (0, 0.3, -0.008)).Box(0xa97c4a, (w, h, 0.01), (0, 0.88, 0)).Build("hold:placard");
            var (ink, board) = PAINT[i % PAINT.Length];
            foreach (var back in new[] { 0, 1 })
            {
                // The other side says the same: it was a long night with one marker.
                var m = new Mesh(new PlaneGeometry(w * 0.98, h * 0.97), TicketPlace.SignMat(SAYS[i], ink, board, w, h));
                m.castShadow = false;
                m.position.Set(0, 0.88, back == 0 ? 0.0062 : -0.0062);
                m.rotation.y = back * Math.PI;
                g.Add(m);
            }
            return g;
        }
        public static readonly Table<Func<Group>> PLACARDS = All();
        static Table<Func<Group>> All()
        {
            var t = new Table<Func<Group>>();
            for (var i = 0; i < SAYS.Length; i++) { var n = i; t["placard" + i] = () => Make(n); }
            t["boombox"] = Boombox;
            return t;
        }
        /// What they line up for in the road. Stands on its own feet.
        static Group Boombox()
        {
            const double w = 0.62, h = 0.3, d = 0.17;
            var k = new PartKit().Box(0x2b2d33, (w, h, d), (0, h / 2 + 0.02, 0)).Box(0xb9bcc4, (w * 0.96, 0.07, d + 0.012), (0, h - 0.03, 0)).Box(0x17181c, (0.17, 0.11, d + 0.016), (0, 0.13, 0))
                .Box(0xff7a3c, (0.12, 0.018, d + 0.022), (0, 0.165, 0)).Box(0x6ad0e8, (0.2, 0.022, d + 0.02), (0, h - 0.03, 0))
                .Box(0x8f939c, (0.022, 0.12, 0.022), (-0.24, h + 0.06, 0)).Box(0x8f939c, (0.022, 0.12, 0.022), (0.24, h + 0.06, 0)).Box(0x8f939c, (0.502, 0.026, 0.026), (0, h + 0.12, 0));
            foreach (var x in new[] { -0.2, 0.2 }) k.Tube(0xb9bcc4, (0.108, 0.108, d + 0.014), (x, 0.13, 0), (Math.PI / 2, 0, 0)).Tube(0x17181c, (0.09, 0.09, d + 0.024), (x, 0.13, 0), (Math.PI / 2, 0, 0)).Tube(0x6a6e78, (0.035, 0.045, d + 0.034), (x, 0.13, 0), (Math.PI / 2, 0, 0));
            return k.Build("hold:boombox");
        }
        public static Table<Grips.HandHold> Holds()
        {
            var t = new Table<Grips.HandHold>();
            for (var i = 0; i < SAYS.Length; i++) t["placard" + i] = new Grips.HandHold { @as = "bar", r = 0.016, mid = (0, 0.0, -0.008), thumb = (Math.Sin(LEAN), Math.Cos(LEAN), 0), size = 1.5 };
            t["boombox"] = new Grips.HandHold { @as = "bar", r = 0.016, mid = (0, 0.42, 0), thumb = (1, 0, 0), fingers = (0, -1, 0), size = 1, hangs = true };
            return t;
        }
    }
}
