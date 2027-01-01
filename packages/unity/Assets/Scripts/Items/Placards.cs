using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.PartKits;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;

    /// Cardboard on a stick ("placard0" and up in `hold`). No party, no politician, nobody's real slogan: these people are against bosses, and a little
    /// against each other.
    public static class Placards
    {
        public static readonly string[] SAYS =
        {
            "NO\nBOSSES", "I USED\nPTO FOR THIS", "MY OTHER SUIT\nIS A SUIT", "NOT A\nHANDLE", "HONK IF\nYOU'RE SALARIED", "THIS IS\nMY BACK",
            "ASK ME ABOUT\nMY FAN", "I CAN'T\nSEE", "WRONG\nMARCH", "BOSSES\nARE PEOPLE TOO\n(NO)", "DO NOT\nSPRAY HOLE", "WE HAVE\nSNACKS",
        };
        static readonly (string ink, string board)[] PAINT = { ("#1d1b22", "#e6bf86"), ("#b3241c", "#f2efe6"), ("#1d1b22", "#f2d34a"), ("#1c4fa0", "#f2efe6") };
        public static string Kind(int i) => "placard" + i % SAYS.Length;

        /// How high its middle is when it lies flat in the road.
        public const double LIES = 0.012;

        /// The arm sticks out to the side in one of those suits; the stick stands up all the same.
        const double LEAN = 0.72;

        static Group Make(int i)
        {
            const double w = 0.5, h = 0.36;
            var g = new PartKit().Box(0xb98a55, (0.022, 0.86, 0.014), (0, 0.3, -0.008)).Box(0xa97c4a, (w, h, 0.01), (0, 0.84, 0)).Build("hold:placard");
            var (ink, board) = PAINT[i % PAINT.Length];
            foreach (var back in new[] { 0, 1 })
            {
                // The other side says the same: it was a long night with one marker.
                var m = new Mesh(new PlaneGeometry(w * 0.98, h * 0.97), TicketPlace.SignMat(SAYS[i], ink, board, w, h));
                m.castShadow = false;
                m.position.Set(0, 0.84, back == 0 ? 0.0062 : -0.0062);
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
            return t;
        }
        public static Table<Grips.HandHold> Holds()
        {
            var t = new Table<Grips.HandHold>();
            for (var i = 0; i < SAYS.Length; i++) t["placard" + i] = new Grips.HandHold { @as = "bar", r = 0.016, mid = (0, 0.0, -0.008), thumb = (Math.Sin(LEAN), Math.Cos(LEAN), 0), size = 1.5 };
            return t;
        }
    }
}
