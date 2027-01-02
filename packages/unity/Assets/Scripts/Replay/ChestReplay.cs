using System;
using System.Collections.Generic;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// The hands and tools in the bodycam's view (`ChestRig` in client/src/render/viewmodel.ts), as far as the video moves them.
    public interface IChestRig
    {
        /// `weapon`: 0 holstered, 1 pistol, 2 taser, 3 pepper spray, 4 a long gun. `dt`: seconds since the last picture; null: there at once.
        void Set(int weapon, double aim, double recoil, double bobX, double bobY, bool flashlight, double reload, double? dt);
        void PistolState(bool empty);
        void Shot(double groundY);
        void Settle();
        void DryFire();
        void TaserState(bool armed, bool linked, double left);
        void TaserFired();
        void SprayState(int charges);
        void SprayPressed();
        void LongGunLook(string id);
        void Moving(double yaw, double pitch, double speed, double wall, double fx);
        /// Where the front of the tool in the hand is, in the world.
        V3 MuzzleWorld();
        /// How far up the spray's guard is (0..1), whether the taser's arc shows, and how many cases have landed.
        double SprayGuard { get; }
        bool TaserArc { get; }
        int PistolLanded { get; }
    }

    /// Where one officer's taser wires end this picture. No `muzzle`: that end falls. No `target`: the probes are in nobody.
    public struct WireEnds { public V3? muzzle, target; public bool live; public double ground; }

    /// The taser wires in the world (client/src/render/taserWires.ts).
    public interface ITaserWires
    {
        void Fired(int oi, V3 from, V3 to, bool hit, bool air, double ground);
        void Update(double dt, Func<int, WireEnds> ends);
        /// Officer `oi` has wires that are still in a suspect.
        bool Attached(int oi);
        int Lying { get; }
        void Clear();
    }

    /// Something wet on its way (Flecks/Squirts.cs).
    public struct Stream
    {
        /// Out of `nozzle` (on a straight way from `eye`) to `to`, where the ground is `floor` high.
        public V3 nozzle, eye, to;
        public double floor;
        /// It lands on somebody; or else it goes on until it is out of push.
        public bool hit;
        /// For so many seconds; half as thick as it gets (m); 0xrrggbb.
        public double flow, wide;
        public int color;
        /// Where the nozzle is by now, while it runs. None: it stays where it was.
        public Func<V3> held;
        /// Where whatever it was aimed at is by then, seen from that nozzle. None: it stays where it was.
        public Func<V3, V3> onto;
        /// What comes out of the can: as the riot gear's big one, or the one on everybody's belt.
        public const int PEPPER = 0xe87a1c;
        public static Stream Spray(V3 nozzle, V3 eye, V3 to, bool hit, bool big, double floor, Func<V3> held) =>
            new Stream { nozzle = nozzle, eye = eye, to = to, hit = hit, floor = floor, held = held, color = PEPPER, flow = big ? 0.4 : 0.55, wide = big ? 0.036 : 0.021 };
    }

    /// The clouds of spray and powder (client/src/render/sprayMist.ts). `powder`: a colour, null for pepper; `thick` goes with it.
    public interface ISprayMist
    {
        /// A stream of something wet. `range` and `cone`: where it stings whoever walks into it; no range: it doesn't.
        void Squirt(Stream s, double range = 0, double cone = 0);
        void Fired(V3 nozzle, V3 eye, V3 dir, double range, double cone, int? powder, double? thick);
        void Update(double dt, V3 camera);
        void Clear();
    }

    /// The people on the picture, by where a spot on them is now; null when there is nobody.
    public interface IReplayPeople
    {
        /// The front of the tool that another officer holds, and that of the one with the camera, seen from outside.
        V3? TeammateTip(int oi);
        V3? OfficerTip();
        /// The spine of suspect `si`.
        V3? Spine(int si);
        V3 Camera { get; }
    }

    /// The recording keeps where the officer looked and what happened, not the state of the tools. This rebuilds that state
    /// from the events (rounds fired, reloads, taser cartridges, spray bursts), so the incident video shows the same slide,
    /// case, readout, wires and mist as the call did (client/src/video/chestReplay.ts).
    public sealed class ChestReplay : IChestReplay
    {
        const double Never = double.PositiveInfinity;
        /// What comes out of a fire extinguisher (`DRY` in sprayMist.ts), and how thick.
        const int Dry = 0xeef0ee;
        const double DryThick = 0.1;

        /// What the recording's events say about one officer's tools at a moment of the video.
        sealed class Kit
        {
            public int ammo, pepper;
            /// When a reload began (call seconds), and when the fresh magazine or cartridge counts.
            public double reloadAt = -Never, refillAt = Never, taserReloadAt = -Never, rearmAt = Never;
            public bool taserArmed = true;
            /// The suspect the probes are in (-1 none), and until when the cycle runs.
            public int stuck = -1;
            public double liveUntil = -Never;
        }

        readonly IChestRig chest;
        readonly IReplayPeople people;
        readonly ITaserWires wires;
        readonly ISprayMist mist;
        readonly ChestKit eq;
        readonly ChestCues cues;
        readonly Dictionary<int, Kit> kits = new Dictionary<int, Kit>();
        Func<double, double, string> surfaceAt;
        bool snap = true;
        Officer lastFo;

        /// `wires` and `mist` may be null.
        public ChestReplay(IChestRig chest, IReplayPeople people, IToolSounds sounds, ITaserWires wires = null, ISprayMist mist = null, ChestKit eq = null)
        {
            (this.chest, this.people, this.wires, this.mist) = (chest, people, wires, mist);
            this.eq = eq ?? new ChestKit();
            cues = new ChestCues(chest, sounds);
        }

        /// The officer's kit, brought up to time `t` (a reload that has finished by then counts).
        Kit KitOf(int oi, double t)
        {
            if (!kits.TryGetValue(oi, out var k)) kits[oi] = k = new Kit { ammo = eq.pistolRounds, pepper = eq.sprayBursts };
            if (t >= k.refillAt) (k.ammo, k.refillAt) = (eq.pistolRounds, Never);
            if (t >= k.rearmAt) (k.taserArmed, k.rearmAt) = (true, Never);
            return k;
        }
        double ReloadOf(Kit k, int weapon, double t)
        {
            var p = weapon == 2 ? (t - k.taserReloadAt) / eq.taserReload : (t - k.reloadAt) / eq.pistolReload;
            return (weapon == 1 || weapon == 2) && p > 0 && p < 1 ? p : 0;
        }
        static Officer Who(Frame f, int oi) => oi == 0 ? f.officer : f.others != null && oi <= f.others.Count ? f.others[oi - 1] : null;
        static V3? Spot(Ev e, string name) => e.Other(name) is JObject p ? new V3((double)p["x"], (double)p["y"], (double)p["z"]) : (V3?)null;
        static bool Yes(Ev e, string name) => e.Other(name) is JValue v && v.Type == JTokenType.Boolean && (bool)v;

        /// The ground at (x, z) of the level on show ("road", "grass": `surfaceAt` of the rules).
        public void SetLevel(VideoCall call) => surfaceAt = call.surfaceAt;

        /// Back to the start of a recording (also before a seek replays the events).
        public void Reset()
        {
            kits.Clear();
            wires?.Clear();
            mist?.Clear();
            cues.Reset();
            chest.Settle();
            snap = true;
        }

        /// Every event of the recording, in order. `live` when it plays now (not while seeking).
        public void Event(Ev e, bool live, int camIdx)
        {
            var oi = e.oi ?? 0;
            var own = oi == camIdx;
            var ground = lastFo?.pos.y ?? 0;
            // Another officer's spray or taser starts at the tool in their hand, or else where the rules had it.
            V3 Tip(V3 a) => own ? chest.MuzzleWorld() : people.TeammateTip(oi) ?? a;
            switch (e.type)
            {
                case "shot" when e.by == "officer" && string.IsNullOrEmpty(e.OtherText("gun")):
                {
                    var k = KitOf(oi, e.t);
                    k.ammo = Math.Max(0, k.ammo - 1);
                    if (live && own) chest.Shot(ground);
                    break;
                }
                case "reload":
                {
                    var k = KitOf(oi, e.t);
                    if (e.OtherText("weapon") == "pistol") (k.reloadAt, k.refillAt) = (e.t, e.t + eq.pistolReady);
                    else (k.taserReloadAt, k.rearmAt, k.stuck) = (e.t, e.t + eq.taserReady, -1);
                    break;
                }
                case "dryFire":
                    if (!live || !own) return;
                    chest.DryFire();
                    if (lastFo?.weapon == 3) chest.SprayPressed();
                    break;
                case "taser":
                {
                    var k = KitOf(oi, e.t);
                    var hit = Yes(e, "hit");
                    k.taserArmed = false;
                    if (hit) (k.stuck, k.liveUntil) = (e.si ?? 0, e.t + eq.tasedFor);
                    if (!live) return;
                    if (own) chest.TaserFired();
                    V3 a = Spot(e, "a").Value, b = Spot(e, "b").Value;
                    var from = Tip(a);
                    // Another cycle down wires that are already in him: nothing new flies.
                    if (wires != null && !(hit && wires.Attached(oi)))
                        wires.Fired(oi, from, b, hit, !hit && (b - a).Length() > eq.taserRange - 0.05, ground);
                    break;
                }
                case "getUp": case "cuffed": case "down":
                    foreach (var k in kits.Values) if (k.stuck == (e.si ?? 0)) k.stuck = -1;
                    break;
                case "spray":
                {
                    var k = KitOf(oi, e.t);
                    k.pepper = Math.Max(0, k.pepper - 1);
                    if (!live || mist == null) return;
                    if (own) chest.SprayPressed();
                    V3 a = Spot(e, "a").Value, b = Spot(e, "b").Value;
                    mist.Squirt(Stream.Spray(Tip(a), a, b, e.Flag("hit"), e.OtherText("big") != null, a.y - 1.45, () => Tip(a)), eq.sprayRange, eq.sprayCone);
                    break;
                }
                case "suit" when live && mist != null && Spot(e, "at") is V3 at:
                    foreach (var p in PaidLeave.Views.SuitPuffs.Of(e.OtherText("phase"), at, e.OtherNumber("ry") ?? 0, e.OtherText("big") != null ? 2 : 1))
                        mist.Fired(p.from, p.from, p.way, p.range, p.cone, PaidLeave.Views.SuitPuffs.INK, p.thick);
                    foreach (var s in PaidLeave.Views.SuitPuffs.Wet(e.OtherText("phase"), at, e.OtherNumber("ry") ?? 0, e.OtherText("big") != null ? 2 : 1)) mist.Squirt(s);
                    break;
                case "extinguisher" when e.OtherText("phase") == "puff" && live && mist != null && Spot(e, "a") is V3 a:
                {
                    var nozzle = own ? chest.MuzzleWorld() : a;
                    if (Spot(e, "b") is V3 b) mist.Fired(nozzle, a, b - a, (b - a).Length(), eq.powderCone, Dry, DryThick);
                    break;
                }
            }
        }

        /// Poses the bodycam's hands for this picture. `dt` is video seconds since the last one (0 while frozen).
        public void Pose(Officer fo, int camIdx, double t, double bobX, double bobY, double dt)
        {
            lastFo = fo;
            var k = KitOf(camIdx, t);
            var seated = fo.seated == true;
            var weapon = fo.alive && !seated ? fo.weapon : 0;
            var reload = ReloadOf(k, weapon, t);
            var left = k.stuck >= 0 ? Math.Max(0, k.liveUntil - t) : 0;
            chest.PistolState(k.ammo == 0);
            chest.TaserState(k.taserArmed, k.stuck >= 0, left);
            chest.SprayState(k.pepper);
            chest.LongGunLook(fo.lg);
            chest.Moving(fo.yaw, fo.pitch, Num.Hypot(fo.vel.x, fo.vel.z), Never, 1);
            // The first picture after a seek snaps into place; after that the hands move at the video's pace.
            chest.Set(weapon, fo.aimBlend, fo.recoil, bobX, bobY, fo.fl && !seated, reload, snap ? (double?)null : dt);
            cues.Update(new CueState
            {
                weapon = weapon, reload = reload, empty = k.ammo == 0, left = left, lying = wires?.Lying ?? 0,
                surface = surfaceAt != null ? surfaceAt(fo.pos.x, fo.pos.z) : "road",
            }, snap || dt <= 0);
            snap = false;
        }

        /// Moves the wires and the mist. `firstPerson` is false while the picture orbits or sits on the dashcam.
        public void Update(Frame f, int camIdx, double t, double dt, bool firstPerson)
        {
            wires?.Update(dt, oi =>
            {
                var o = Who(f, oi);
                var k = KitOf(oi, t);
                if (o == null) return new WireEnds();
                // The wires leave the taser with the spent cartridge: on a reload, a holster or a fresh one.
                var held = o.alive && o.weapon == 2 && !k.taserArmed && ReloadOf(k, 2, t) <= 0.06;
                var muzzle = !held ? null : oi != camIdx ? people.TeammateTip(oi) : firstPerson ? chest.MuzzleWorld() : people.OfficerTip();
                var target = k.stuck >= 0 ? people.Spine(k.stuck) : null;
                return new WireEnds { muzzle = muzzle, target = target, live = target != null && t < k.liveUntil, ground = o.pos.y };
            });
            mist?.Update(dt, people.Camera);
        }

        /// Test only: what the events say the bodycam officer's tools hold.
        public (int ammo, double reload, bool taserArmed, int pepper) Look(int camIdx, double t)
        {
            var k = KitOf(camIdx, t);
            return (k.ammo, ReloadOf(k, 1, t), k.taserArmed, k.pepper);
        }
    }
}
