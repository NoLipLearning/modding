using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Items
{
    /// What the call has put on somebody's feet ("sock", "sandal", "flipflop"), or null.
    public sealed class Feet { public string L, R; }

    /// The things one body carries and wears for a call (`createCarry` in carryKit.ts). Models are built when they first change, never per frame.
    public sealed class Carry
    {
        internal sealed class Lie { public Vector3 p; public Quaternion q; public double s; }
        public sealed class Held
        {
            public string kind;
            internal Lie start, to;
            public Group g;
            public Object3D spot;
            internal double from;
            internal bool leaving;
            internal HeldMotion.Swing swing;
            /// How it sits in the hand.
            public Quaternion rest;
            List<Vector3> shell;
            /// The bag in the crook of the arm, against the chest.
            public bool Hugged => swing == null;
            /// Points all over it, in its spot's space.
            public List<Vector3> Shell => shell ??= Bags.ShellOf(spot, swing != null ? -0.05 : double.PositiveInfinity);
        }
        sealed class On { public Group g; public Action<Group, double> update; }

        readonly Object3D hand;
        readonly Func<string, Object3D> at;
        readonly Action<Feet, bool> onBody;
        readonly Func<string, BodyFit> fitOf;
        readonly Func<double> handSize;

        const double PocketS = 0.25;
        /// The phone is one phone, however it is held, and the bag is one bag.
        static string ModelOf(string kind) => kind == "phoneEar" || kind == "phoneUp" ? "phone" : kind == "foodBagArm" ? "foodBag" : kind;
        static double SizeOf(string kind) => Grips.GRIPS[kind]?.size ?? 1;

        /// What is in the hand, and what is just leaving it.
        readonly List<Held> things = new List<Held>();
        string asked, heldKind;
        bool phoneOut;
        double? clock;

        /// `at`: the joint a worn thing hangs from. `onBody`: something worn changes the body itself, other feet, or hair pressed under a strap.
        /// `fitOf`: the body as it is now, in a joint's space. `handSize`: how big this body's hands are (1: a man's).
        public Carry(Object3D hand, Func<string, Object3D> at, Action<Feet, bool> onBody = null, Func<string, BodyFit> fitOf = null, Func<double> handSize = null) =>
            (this.hand, this.at, this.onBody, this.fitOf, this.handSize) = (hand, at, onBody, fitOf ?? (_ => BodyFits.NO_BODY), handSize ?? (() => 1));

        void Change()
        {
            var kind = phoneOut ? "phone" : asked;
            if (kind == heldKind) return;
            heldKind = kind;
            var before = things.Find(h => !h.leaving);
            bool same = before != null && kind != null && ModelOf(before.kind) == ModelOf(kind);
            foreach (var h in things)
                if (!h.leaving)
                {
                    h.leaving = true;
                    // A phone goes down to the pocket in the hand.
                    h.from = (clock ?? double.NegativeInfinity) + (ModelOf(h.kind) == "phone" ? PocketS : 0);
                }
            var g = kind != null ? Carried.InFist(kind, handSize()) : null;
            if (g == null) return;
            hand.Add(g);
            var spot = g.GetObjectByName("spot") ?? g.children[0];
            var now = new Held
            {
                // Seen for the first time: they had it all along.
                kind = kind, g = g, spot = spot, from = clock ?? double.NegativeInfinity, rest = spot.quaternion.Clone(),
                swing = Grips.GRIPS[kind]?.hangs == true ? new HeldMotion.Swing(spot) : null,
            };
            if (same)
            {
                // The same phone, held another way: it turns over in the hand.
                now.to = new Lie { p = spot.position.Clone(), q = spot.quaternion.Clone(), s = 1 };
                now.start = new Lie { p = before.spot.position.Clone(), q = before.spot.quaternion.Clone(), s = SizeOf(before.kind) / SizeOf(kind) };
                before.from = double.NegativeInfinity;
            }
            things.Add(now);
        }

        readonly List<On> worn = new List<On>();
        List<string> kindsNow = new List<string>();
        string wornKey = "";
        Feet shod;
        bool strapped, hooded;
        /// A riot shield is in the left fist.
        public bool Shielded { get; private set; }
        /// Inside a blow-up suit.
        public bool Suited { get; private set; }
        /// Something closed goes over the whole head (a suit, a riot helmet): no hair of theirs fits beside it.
        public Action<bool> OnHood;
        void Dress()
        {
            // (The shapes of a blow-up suit belong to everybody in the same one.)
            foreach (var w in worn) if (Inflatable.Shares(w.g)) w.g.RemoveFromParent(); else PartKits.DropModel(w.g);
            worn.Clear();
            foreach (var k in kindsNow)
                if (Carried.WEARS[k] is Worn def)
                {
                    Put(def, def.update);
                    if (def.more != null) foreach (var part in def.more) Put(part, null);
                }
        }
        void Put(Worn part, Action<Group, double> update)
        {
            var g = part.make(fitOf(part.on));
            at(part.on).Add(g);
            worn.Add(new On { g = g, update = update });
        }
        /// Everything worn now, the shapes that hang from the joints.
        public IEnumerable<Group> Worn { get { foreach (var w in worn) yield return w.g; } }

        /// What is in the right hand (null: nothing).
        public void Hold(string kind) { asked = kind; Change(); }
        /// Their phone is out: it takes the place of whatever they hold.
        public void Phone(bool isOut) { phoneOut = isOut; Change(); }
        public string Kind => heldKind;
        /// False while something is on its way into the hand.
        public bool Settled => things.TrueForAll(h => h.leaving || (clock ?? 0) - h.from >= Math.Max(HeldMotion.TAKE_S, HeldMotion.TURN_S));
        /// What hangs from the fist now, or is hugged.
        public Held Hanging => things.Find(h => !h.leaving && (h.swing != null || h.kind == "foodBagArm"));
        /// What is in the right hand that the left one takes hold of too.
        public Held InBoth => things.Find(h => !h.leaving && Grips.GRIPS[h.kind]?.other != null);

        public void Wear(List<string> kinds)
        {
            kinds ??= new List<string>();
            var key = string.Join(",", kinds);
            if (key == wornKey) return;
            wornKey = key;
            Feet now = null;
            foreach (var k in kinds)
                if (Carried.ON_FOOT[k] is Feet f)
                {
                    now ??= new Feet();
                    now.L = f.L ?? now.L;
                    now.R = f.R ?? now.R;
                }
            bool strap = kinds.Exists(Brawl.PRESSES), hood = kinds.Exists(Inflatable.Hoods);
            Shielded = kinds.Contains("riotShield");
            Suited = Inflatable.KindOf(kinds) != null;
            kindsNow = new List<string>(kinds);
            if (hood != hooded) OnHood?.Invoke(hooded = hood);
            // Only when the body changes: it builds the whole of it again.
            if (now?.L != shod?.L || now?.R != shod?.R || strap != strapped) onBody?.Invoke(shod = now, strapped = strap);
            Dress();
        }
        /// The body has another shape: what lies on it is made again to fit.
        public void Refit() { if (worn.Count != 0) Dress(); }

        /// `by`: who carries it, once `Bags` has made room for it.
        public void Update(double t, Carrier by = null)
        {
            // A cut or a rewind shows things where they end up.
            bool cut = clock.HasValue && (t < clock || t - clock > 0.5);
            clock = t;
            for (var i = 0; i < things.Count; i++)
            {
                var h = things[i];
                if (cut) h.from = double.NegativeInfinity;
                double s = t - h.from;
                if (h.leaving && s >= HeldMotion.LEAVE_S)
                {
                    PartKits.DropModel(h.g);
                    things.RemoveAt(i--);
                    continue;
                }
                if (h.start != null && !h.leaving)
                {
                    double k = HeldMotion.Turned(s);
                    h.spot.position.LerpVectors(h.start.p, h.to.p, k);
                    h.spot.quaternion.Copy(h.start.q).Slerp(h.to.q, k);
                    h.spot.scale.SetScalar(h.start.s + (1 - h.start.s) * k);
                }
                else h.spot.scale.SetScalar(HeldMotion.Taken(s, h.leaving));
                h.swing?.Move(t, by);
            }
            foreach (var w in worn) w.update?.Invoke(w.g, t);
        }
    }

    /// Something put down or dropped, lying where the rules say.
    public struct Litter { public string item; public double x, y, z, ry; }

    /// Things people put down or dropped (`createLitter`).
    public sealed class LitterView
    {
        readonly Object3D scene;
        readonly List<Group> models = new List<Group>();
        List<Litter> shown = new List<Litter>();
        public LitterView(Object3D scene) => this.scene = scene;

        public void Apply(List<Litter> list)
        {
            list ??= new List<Litter>();
            if (Same(list)) return;
            // What lies where it lay stays: in a march something is dropped every few seconds.
            var n = 0;
            while (n < list.Count && n < shown.Count && list[n].Equals(shown[n])) n++;
            for (var i = n; i < models.Count; i++)
                if (models[i] is { } gone) { if (Inflatable.Shares(gone)) gone.RemoveFromParent(); else PartKits.DropModel(gone); }
            models.RemoveRange(n, models.Count - n);
            shown = new List<Litter>(list);
            for (var i = n; i < list.Count; i++)
            {
                var m = Lay(list[i]);
                if (m != null) scene.Add(m);
                models.Add(m);
            }
        }
        static Group Lay(Litter l)
        {
            var m = l.item.StartsWith(Inflatable.LIMP, StringComparison.Ordinal) ? Inflatable.Limp(l.item) : Carried.BuildHold(l.item);
            if (m == null) return null;
            m.position.Set(l.x, l.y, l.z);
            m.rotation.y = l.ry;
            if (l.item == "lostShoe") m.scale.SetScalar(1.45);
            var sign = l.item.StartsWith("placard", StringComparison.Ordinal);
            if (sign) m.scale.SetScalar(Grips.GRIPS[l.item]?.size ?? 1);
            var lies = sign ? Placards.LIES : Brawl.LIES[l.item];
            if (lies != 0)
            {
                m.rotation.Set(Math.PI / 2, l.ry, l.item == "bigFish" ? Math.PI / 2 : 0, "YXZ");
                m.position.y += lies;
            }
            return m;
        }
        bool Same(List<Litter> list)
        {
            if (list.Count != shown.Count) return false;
            for (var i = 0; i < list.Count; i++) if (!list[i].Equals(shown[i])) return false;
            return true;
        }
    }
}
