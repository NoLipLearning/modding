// client/src/taserScene.ts
using System;
using System.Collections.Generic;
using PaidLeave.Core;
using PaidLeave.Replay;
using PaidLeave.Sim;

namespace PaidLeave.Views
{
    using TaserState = PaidLeave.Items.TaserState;

    /// Joins the sim's taser state to what is drawn: the wires run from each officer's taser to the
    /// spot the probes hit for exactly as long as the sim says they reach, and the readout on your own
    /// taser counts the sim's cycle down.
    public sealed class TaserScene
    {
        public readonly TaserWires wires;

        readonly IViews views;
        readonly IChestRig chest;
        /// Per officer: the suspect and body part the probes are in.
        readonly Dictionary<int, (double si, int part)> stuck = new Dictionary<int, (double si, int part)>();
        readonly Func<int, WireEnds> ends;
        World world;

        public TaserScene(IViews views, IChestRig chest)
        {
            (this.views, this.chest) = (views, chest);
            wires = new TaserWires(views.scene);
            ends = Ends;
        }

        V3 MuzzleOf(World w, int oi)
        {
            var o = w.officers[oi];
            if (o == w.officer) return chest.MuzzleWorld();
            var mate = oi < views.teammates.Count ? views.teammates[oi] : null;
            if (mate == null) return new V3(o.pos.x, o.pos.y + 1.2, o.pos.z);
            var tip = mate.Dressed.tools.Tip();
            return new V3(tip.x, tip.y, tip.z);
        }
        static V3 Mid(Vec3 a, Vec3 b) => new V3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);

        /// A taser was fired (yours or a teammate's): the wires fly.
        public void Fired(World w, SimEvent e)
        {
            var oi = (int)(e.oi ?? 0);
            if (oi < 0 || oi >= w.officers.Count || w.officers[oi] == null) return;
            var o = w.officers[oi];
            if (o == w.officer) chest.TaserFired();
            var si = e.si ?? 0;
            var s = Suspects.SuspectAt(w, si);
            var to = new V3(e.b.x, e.b.y, e.b.z);
            var hit = Js.Truthy(e.hit);
            var already = wires.Attached(oi);
            if (hit && s != null && !already)
            {
                // The probes stay in the part of him they landed nearest.
                var part = 0;
                var best = double.PositiveInfinity;
                var volumes = SkeletonRules.HitVolumes(Raycast.SuspectSkeleton(s), Trip.Tripping(w));
                for (var i = 0; i < volumes.Count; i++)
                {
                    var d = Mid(volumes[i].a, volumes[i].b) - to;
                    var d2 = V3.Dot(d, d);
                    if (d2 < best) (best, part) = (d2, i);
                }
                stuck[oi] = (si, part);
            }
            var a = (Vec3)e.a;
            var dx = e.b.x - a.x;
            var dy = e.b.y - a.y;
            var dz = e.b.z - a.z;
            var reach = Math.Sqrt(dx * dx + dy * dy + dz * dz);
            var air = !hit && reach > w.equipment.taser.range - 0.05;
            wires.Fired(oi, MuzzleOf(w, oi), to, hit, air, o.pos.y);
        }

        /// Before the hands are posed: tells your taser what the sim says (cartridge, wires, seconds left).
        public TaserState Before(World w)
        {
            var o = w.officer;
            var link = Combat.TaserLinkOf(w, o);
            var s = link >= 0 ? Suspects.SuspectAt(w, link) : null;
            var left = s?.state == "tased" ? Math.Max(0, w.equipment.taser.tasedFor - s.t) : 0;
            var state = new TaserState { armed = o.taser > 0, linked = link >= 0, left = left };
            chest.TaserState(state.armed, state.linked, state.left);
            return state;
        }

        WireEnds Ends(int oi)
        {
            var w = world;
            var o = oi >= 0 && oi < w.officers.Count ? w.officers[oi] : null;
            if (o == null) return new WireEnds();
            // The wires leave the taser with the spent cartridge: on a reload, a holster or a fresh one.
            var tz = w.equipment.taser;
            var reloading = o.reloadUntil > w.t && 1 - (o.reloadUntil - w.t) / tz.reloadTime > 0.06;
            var held = o.alive && o.weapon == 2 && o.taser == 0 && !reloading;
            V3? muzzle = held ? MuzzleOf(w, oi) : (V3?)null;
            var link = Combat.TaserLinkOf(w, o);
            var found = stuck.TryGetValue(oi, out var at);
            var s = link >= 0 && found && at.si == link ? Suspects.SuspectAt(w, link) : null;
            if (s == null) return new WireEnds { muzzle = muzzle, ground = o.pos.y };
            var h = SkeletonRules.HitVolumes(Raycast.SuspectSkeleton(s), Trip.Tripping(w))[at.part];
            var target = Mid(h.a, h.b);
            // On his skin, on the side the officer is.
            var away = new V3(o.pos.x - target.x, 0, o.pos.z - target.z);
            if (V3.Dot(away, away) > 1e-6) target += away.Unit() * (h.r * 0.8);
            return new WireEnds { muzzle = muzzle, target = target, live = s.state == "tased", ground = o.pos.y };
        }

        /// After the hands are posed: moves every officer's wires.
        public void After(World w, double dt)
        {
            world = w;
            wires.Update(dt, ends);
        }

        public void Reset()
        {
            wires.Clear();
            stuck.Clear();
        }
    }
}
