using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Core
{
    // The officer's own hands, and the few loose things only a call shows: what he swings, the bat, the bulge at an ankle.
    public sealed partial class Play
    {
        /// Our own last punch (wind-up time and hand) and shove, for the chest camera.
        (double t, string hand, string blow)? fistAt;
        double shoveAt = -1;
        /// The fight for the gun (Dec 18): when he last yanked it and which way.
        double yankAt = -1, yankSide = 1;
        /// The arm gesture playing now (`t` the time in the call it started).
        (string id, double t)? gest;
        static readonly List<HandPose> NoHands = new List<HandPose>();
        /// The hands on screen, and those that were when the move changed: one runs over into the next.
        List<HandPose> handsOn = NoHands;
        (List<HandPose> hands, double t)? handsFrom;
        string handsDoing = "";
        /// The arm they had hold of has gone: nothing is left to hold, so they go at once.
        bool letGo;
        /// Where the K9's head is this frame, for the hand that pets him.
        readonly Vector3 crownAt = new Vector3(0, 0, 0);
        /// When the hands last did anything, for the small habits of standing about.
        double handsBusyAt;
        bool gunSeen;

        void ForgetHands()
        {
            gest = null;
            handsFrom = null;
            handsOn = NoHands;
            handsDoing = "";
            handsBusyAt = 0;
        }
        static readonly HashSet<string> Calm = new HashSet<string> { "in_car", "standing", "kneeling", "prone", "down", "cuffed" };
        /// Nobody is talking, running or fighting: a moment to look at a watch.
        bool Peaceful(World w) =>
            w.officer.wound == null && d.gore?.Aiding() != true && !WorldRules.IsFinished(w) && !captions.Exists(c => c.Until > w.t) && Calm.Contains(w.driver.state);
        void StartGesture(string id, double t)
        {
            // A move under half done is finished first (a habit gives way to anything).
            if (gest is { } g && Array.IndexOf(PlayGestures.IDLES, g.id) < 0 && t - g.t < PlayGestures.GestureDur(g.id) * 0.5) return;
            gest = (PlayGestures.Varied(id, t), t);
        }

        /// The gesture hands this frame: cuffing follows the rules' progress, the rest their own clocks.
        List<HandPose> HandsNow(World w, OfficerFrame own)
        {
            var armed = own.weapon != 0;
            if (GestureHold is { } hold) return PlayGestures.GestureLook(hold.id, 0, armed, 0, hold.k);
            var next = NoHands;
            var doing = "";
            var bandage = w.officer.wound?.bandage ?? 0;
            if (gest is { } was && (w.t - was.t > PlayGestures.GestureDur(was.id) || w.t < was.t)) gest = null;
            if (!own.alive || own.seated == true) gest = null;
            var (cam, oi) = (d.views.Camera, w.officers.IndexOf(w.officer));
            var hauling = own.alive && own.seated != true ? d.holds?.Haul(oi, cam) : null;
            if (w.officer.cuffProg > 0)
            {
                // Cuffs that are about to come off somebody are still on them, not in his own hands.
                var off = w.walkers.Exists(x => x.stop?.phase == "cuffed" && x.stop.by == oi && SharedMath.Dist2d(x.pos, w.officer.pos) < 2.4);
                next = d.holds?.Hands(oi, cam) ?? (off ? NoHands : PlayGestures.CuffLook(w.officer.cuffProg, w.t));
                doing = "cuff";
            }
            else if (hauling != null)
            {
                next = armed ? hauling.Where(h => h.side == "L").ToList() : hauling;
                doing = "haul";
            }
            else if (bandage > 0)
            {
                next = PlayGestures.BandageLook(bandage / OfficerWounds.BANDAGE_S, w.t);
                doing = "bandage";
            }
            else if (gest is { } g)
            {
                next = PlayGestures.GestureLook(g.id, w.t - g.t, armed, g.t);
                if (g.id == "pet" && d.views.DogCrown(crownAt) is { } crown)
                {
                    cam.WorldToLocal(crown);
                    next = PlayGestures.PetAt(next, w.t - g.t, crown.x, crown.y, crown.z);
                }
                doing = $"{g.id}@{Js.Str(g.t)}";
            }
            // Standing about with nothing in hand: now and then a look at the watch, a tug at a glove.
            var still = !armed && own.alive && own.seated != true && V8.Hypot(own.vel.x, own.vel.z) < 0.2;
            if (doing != "" || !still || w.t < handsBusyAt) handsBusyAt = w.t;
            else
            {
                var idle = PlayGestures.IdleGesture(w.t - handsBusyAt, handsBusyAt);
                if (idle != null && Peaceful(w)) gest = (idle, w.t);
                else if (idle != null) handsBusyAt = w.t;
            }
            // With both hands on somebody there is none for the radio, and it does not come up afterwards, over the man who got away.
            if (doing is "cuff" or "haul") gest = null;
            if (doing != handsDoing)
            {
                handsFrom = handsOn.Count > 0 ? (handsOn, w.t) : ((List<HandPose>, double)?)null;
                letGo = handsDoing is "cuff" or "haul" && doing == "" && d.holds?.HasHands == true;
                handsDoing = doing;
            }
            if (handsFrom is { } from)
            {
                // Somebody about to be cuffed can be right in front of the lens: hands are out of his face at once.
                var k = (w.t - from.t) / (doing == "cuff" && d.holds?.HasHands == true || doing == "haul" || letGo ? 0.07 : PlayGestures.HAND_OVER_S);
                if (k >= 1 || k < 0 || !own.alive) handsFrom = null;
                else next = PlayGestures.BlendHands(from.hands, next, k);
            }
            handsOn = next;
            return next;
        }

        // ---- Loose things ----

        /// Plan 13 wildcard: the backup gun shows as a bulge at his right ankle once the tell starts; and the bat he keeps looking at.
        Mesh bulge, bat;
        /// Plan 13 step 11: things to swing in the horde arena, on the floor and in hand.
        readonly Dictionary<string, (BufferGeometry shape, Material paint)> propKinds = new Dictionary<string, (BufferGeometry shape, Material paint)>();
        readonly Dictionary<string, (Mesh mesh, string kind)> propMeshes = new Dictionary<string, (Mesh mesh, string kind)>();
        readonly Group heldProp = new Group { visible = false };
        string heldKind = "";

        void MakeProps()
        {
            static MeshStandardMaterial Paint(int hex, double rough, double metal = 0) => new MeshStandardMaterial { color = new Color((double)hex), roughness = rough, metalness = metal };
            bulge = new Mesh(new BoxGeometry(0.09, 0.13, 0.07), Paint(0x15161a, 0.8)) { visible = false };
            bat = new Mesh(new CylinderGeometry(0.025, 0.04, 0.85, 8), Paint(0x9a6a3a, 0.7)) { visible = false };
            bat.rotation.z = Math.PI / 2;
            d.views.Scene.Add(bulge, bat);
            propKinds["bottle"] = (new CylinderGeometry(0.035, 0.045, 0.3, 8), Paint(0x2f7a3a, 0.3, 0.1));
            propKinds["chair"] = (Chair(), Paint(0x7a4e2a, 0.8));
            propKinds["cue"] = (new CylinderGeometry(0.012, 0.02, 1.4, 6), Paint(0xc8a060, 0.5));
            d.views.Camera.Add(heldProp);
        }
        /// A bar chair, round its own middle: a seat on four legs, and a back. (It was a plain box: in the street it looked like a bin.)
        static BufferGeometry Chair()
        {
            static BufferGeometry Box(double w, double h, double d, double x, double y, double z) => new BoxGeometry(w, h, d).Translate(x, y - 0.425, z);
            var all = new List<BufferGeometry> { Box(0.42, 0.05, 0.42, 0, 0.45, 0), Box(0.42, 0.08, 0.04, 0, 0.81, -0.19), Box(0.34, 0.05, 0.03, 0, 0.65, -0.19) };
            foreach (var x in new[] { -0.185, 0.185 })
            {
                all.Add(Box(0.045, 0.43, 0.045, x, 0.215, 0.185));
                all.Add(Box(0.045, 0.82, 0.045, x, 0.41, -0.185));
            }
            return BufferGeometry.Merge(all);
        }
        Mesh Made(string kind) => new Mesh(propKinds[kind].shape, propKinds[kind].paint);

        void ShowProps(World w)
        {
            var props = w.horde?.props;
            if (props != null)
                foreach (var p in props)
                {
                    if (!propMeshes.TryGetValue(p.id, out var m) || m.kind != p.kind)
                    {
                        if (m.mesh != null) d.views.Scene.Remove(m.mesh);
                        propMeshes[p.id] = m = (Made(p.kind), p.kind);
                        d.views.Scene.Add(m.mesh);
                    }
                    m.mesh.visible = !p.gone;
                    m.mesh.position.Set(p.pos.x, p.kind == "chair" ? 0.42 : p.kind == "cue" ? 0.02 : 0.15, p.pos.z);
                    m.mesh.rotation.Set(p.kind == "cue" ? Math.PI / 2 : 0, Js.Num(p.id.Substring(1)) * 1.3, 0);
                }
            var own = w.officers.At(Me) ?? w.officer;
            var held = own.carry != null ? props?.Find(p => p.id == own.carry.id) : null;
            heldProp.visible = held != null && own.weapon == 0;
            if (held == null) return;
            if (heldKind != held.kind)
            {
                heldProp.Clear();
                var m = Made(held.kind);
                if (held.kind == "chair") m.scale.SetScalar(0.6);
                heldProp.Add(m);
                heldKind = held.kind;
            }
            // Swung like the hook: follows the punch path, held out to the right otherwise.
            var f = fistAt is { } fist ? PlayFist.Look(w.t - fist.t, fist.hand) : default;
            if (f.visible)
            {
                heldProp.position.Set(f.x, f.y + 0.12, f.z);
                heldProp.rotation.Set(-0.6, f.ry, f.rz);
            }
            else
            {
                heldProp.position.Set(0.3, -0.28, -0.5);
                heldProp.rotation.Set(-0.5, 0, -0.3);
            }
        }
        void ShowBulge(World w)
        {
            var wc = w.wildcard;
            bat.visible = wc != null && wc.id == "runsForWeapon" && wc.at != null && wc.taken != true;
            if (bat.visible) bat.position.Set(wc.at.x, 0.04, wc.at.z);
            bulge.visible = wc != null && wc.id == "secondGun" && wc.tellAt >= 0 && wc.firedAt < 0 && w.driver.ragdoll == null;
            if (!bulge.visible) return;
            var k = Raycast.DriverSkeleton(w);
            var (a, f) = (k.kneeR.p, k.footR.p);
            bulge.position.Set(a.x + (f.x - a.x) * 0.7, a.y + (f.y - a.y) * 0.7, a.z + (f.z - a.z) * 0.7);
            bulge.rotation.y = w.driver.yaw;
        }
    }
}
