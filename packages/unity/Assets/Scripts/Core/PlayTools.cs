using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;
using PaidLeave.Three;
using S = PaidLeave.GameSound;

namespace PaidLeave.Core
{
    /// Joins the rules' taser state to what is drawn: the wires run from each officer's taser to the spot the probes hit for exactly as long
    /// as the rules say they reach, and the readout on your own taser counts the rules' cycle down (client/src/taserScene.ts).
    public sealed class PlayTasers
    {
        readonly IPlayViews views;
        readonly IPlayChest chest;
        /// Null: no wires are drawn.
        public IPlayWires Wires { get; }
        /// Per officer: the suspect and body part the probes are in.
        readonly Dictionary<int, (int si, int part)> stuck = new Dictionary<int, (int si, int part)>();
        readonly Func<int, PlayWireEnds> ends;
        World w;
        readonly Action<PaidLeave.Views.WirePath> clip;
        readonly Action<PaidLeave.Sim.Box> visit;
        PaidLeave.Sim.Aabb area = new PaidLeave.Sim.Aabb();
        PaidLeave.Views.WirePath strand;
        List<PaidLeave.Sim.Box> solids, shut;

        public PlayTasers(IPlayViews views, IPlayChest chest, IPlayWires wires)
        {
            (this.views, this.chest, Wires) = (views, chest, wires);
            ends = Ends;
            clip = Clip;
            visit = Visit;
        }

        static Vector3 V(Vec3 p) => new Vector3(p.x, p.y, p.z);
        static Vector3 Mid(Vec3 a, Vec3 b) => new Vector3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
        Vector3 MuzzleOf(World w, int oi)
        {
            var o = w.officers[oi];
            if (o == w.officer && chest != null) return Play.V(chest.MuzzleWorld());
            return Play.Of(views?.Teammates, oi)?.Tip() ?? new Vector3(o.pos.x, o.pos.y + 1.2, o.pos.z);
        }

        /// A taser was fired (yours or a teammate's): the wires fly.
        public void Fired(World w, SimEvent e)
        {
            var oi = (int)(e.oi ?? 0);
            if (oi >= w.officers.Count) return;
            var o = w.officers[oi];
            if (o == w.officer) chest?.TaserFired();
            if (Wires == null) return;
            var si = (int)(e.si ?? 0);
            var s = Suspects.SuspectAt(w, si);
            var (a, to) = ((Vec3)e.a, V(e.b));
            var hit = Js.Truthy(e.hit);
            if (hit && s != null && !Wires.Attached(oi))
            {
                // The probes stay in the part of him they landed nearest.
                var part = 0;
                var best = double.PositiveInfinity;
                var all = SkeletonRules.HitVolumes(Raycast.SuspectSkeleton(s), Trip.Tripping(w));
                for (var i = 0; i < all.Count; i++)
                {
                    var d2 = Mid(all[i].a, all[i].b).DistanceToSquared(to);
                    if (d2 < best) (best, part) = (d2, i);
                }
                stuck[oi] = (si, part);
            }
            var reach = V8.Hypot(e.b.x - a.x, e.b.y - a.y, e.b.z - a.z);
            var air = !hit && reach > w.equipment.taser.range - 0.05;
            Wires.Fired(oi, MuzzleOf(w, oi), to, hit, air, o.pos.y);
        }
        /// Before the hands are posed: tells your taser what the rules say (cartridge, wires, seconds left). Gives those seconds.
        public double Before(World w)
        {
            var o = w.officer;
            var link = Combat.TaserLinkOf(w, o);
            var s = link >= 0 ? Suspects.SuspectAt(w, link) : null;
            var left = s?.state == "tased" ? Math.Max(0, w.equipment.taser.tasedFor - s.t) : 0;
            chest?.TaserState(o.taser > 0, link >= 0, left);
            return left;
        }
        /// After the hands are posed: moves every officer's wires.
        public void After(World w, double dt)
        {
            this.w = w;
            var renderer = (Wires as WiresLink)?.Renderer;
            if (renderer == null)
            {
                Wires?.Update(dt, ends, w.t);
                return;
            }
            // Replays share this renderer. Only a live update owns this world's geometry.
            renderer.Clip = clip;
            try { Wires.Update(dt, ends, w.t); }
            finally
            {
                renderer.Clip = null;
                strand = null;
                solids = shut = null;
            }
        }

        void Clip(PaidLeave.Views.WirePath path)
        {
            // Ask once per picture, only when there are wires on screen.
            if (solids == null)
            {
                solids = StopCar.GeometryNow(w).colliders;
                shut = LimpCars.ShutDoors(w);
            }
            strand = path;
            area.minX = path.minX;
            area.maxX = path.maxX;
            area.minZ = path.minZ;
            area.maxZ = path.maxZ;
            ColliderGrid.EachBoxOver(solids, area, visit);
            foreach (var door in shut) Visit(door);
        }

        void Visit(PaidLeave.Sim.Box box)
        {
            var c = box.center;
            var h = box.half;
            strand.Box(c.x, c.y, c.z, h.x, h.y, h.z);
        }
        PlayWireEnds Ends(int oi)
        {
            if (oi >= w.officers.Count) return default;
            var o = w.officers[oi];
            // The wires leave the taser with the spent cartridge: on a reload, a holster or a fresh one.
            var tz = w.equipment.taser;
            var reloading = o.reloadUntil > w.t && 1 - (o.reloadUntil - w.t) / tz.reloadTime > 0.06;
            var held = o.alive && o.weapon == 2 && o.taser == 0 && !reloading;
            var muzzle = held ? MuzzleOf(w, oi) : null;
            var link = Combat.TaserLinkOf(w, o);
            var there = stuck.TryGetValue(oi, out var at);
            var s = link >= 0 && there && at.si == link ? Suspects.SuspectAt(w, link) : null;
            if (s == null) return new PlayWireEnds { muzzle = muzzle, ground = o.pos.y };
            var h = SkeletonRules.HitVolumes(Raycast.SuspectSkeleton(s), Trip.Tripping(w))[at.part];
            var target = Mid(h.a, h.b);
            // On his skin, on the side the officer is.
            var outward = new Vector3(o.pos.x - target.x, 0, o.pos.z - target.z);
            if (outward.LengthSq() > 1e-6) target.AddScaledVector(outward.Normalize(), h.r * 0.8);
            return new PlayWireEnds { muzzle = muzzle, target = target, live = s.state == "tased", ground = o.pos.y };
        }
        public void Reset()
        {
            Wires?.Clear();
            stuck.Clear();
        }
    }

    /// Has the handful of likely answers read in when the topic changes, so nobody waits for his voice. A queued reply always goes first
    /// (client/src/audio/predict.ts).
    public sealed class PlayVoiceWarmer
    {
        World last;
        double next;
        int count = -1;
        /// All that can be said during a drone flight, and how far down that list everything is asked for.
        List<SimEvent> flight;
        int asked;
        /// So many lines of it at a time: each has to be unpacked, and a whole flight at once holds the picture up.
        const int Each = 4;
        static readonly string[] Theirs = { "open", "detail", "listen", "close", "help", "heard" }, Ours = { "question", "afterDetail", "afterListen" };

        public void Warm(World w, S.VoiceClips clips)
        {
            if (clips == null || w.floor == null) return;
            if (w == last && w.t < next && next - w.t < 0.6 && count == w.floor.waiting.Count) return;
            count = w.floor.waiting.Count;
            if (w != last || !FpvRules.FpvFlying(w)) flight = null;
            last = w;
            next = w.t + 0.22;
            string id = w.incident.id, who = w.driver.personality?.id;
            for (var i = 0; i < Math.Min(4, w.floor.waiting.Count); i++)
            {
                var e = w.floor.waiting[i].e;
                clips.Soon(e.text, DialogueFloor.VoiceOf(e), SharedVoiceCast.SpeakerSlot(id, e, who));
            }
            // A scripted scene (the Real Calls) knows what it says next, nearest first.
            if (FpvRules.FpvFlying(w))
            {
                // In the air anything can be next. The list stays the same, so every line is asked for once.
                if (flight == null) (flight, asked) = (SceneRules.SceneAhead(w), 0);
                for (var i = 0; i < Each && asked < flight.Count; i++, asked++)
                    clips.Soon(flight[asked].text, DialogueFloor.VoiceOf(flight[asked]), SharedVoiceCast.SpeakerSlot(id, flight[asked], who), Play.How(flight[asked]));
            }
            else foreach (var e in SceneRules.SceneAhead(w)) clips.Soon(e.text, DialogueFloor.VoiceOf(e), SharedVoiceCast.SpeakerSlot(id, e, who), Play.How(e));
            if (w.opts.patrol == true || w.mission.ended || V8.Hypot(w.officer.pos.x - w.driver.pos.x, w.officer.pos.z - w.driver.pos.z) > 14) return;
            var slot = SharedVoiceCast.SuspectSlot(id, 0, who);
            var t = DialogueCheckin.TopicFor(w);
            if (t != null)
            {
                foreach (var k in Theirs) if (t[k] is { } text) clips.Soon(text, "driver", slot);
                foreach (var k in Ours) if (t[k] is { } text) clips.Soon(text, "officer");
            }
            foreach (var a in DialogueUnasked.BackAnswers(w)) if (!string.IsNullOrEmpty(a.reply)) clips.Soon(a.reply, "driver", slot);
            foreach (var action in Menu.QuickLines(w))
            {
                var text = Menu.LineText(w, action);
                if (!string.IsNullOrEmpty(text)) clips.Soon(text, "officer");
            }
        }
    }

    /// What the talk has to know of the call, about the suspect the officer is facing right now (Talk/Conversation.cs).
    public sealed class PlayTalk : Talk.ITalkRules
    {
        World w;
        public PlayTalk Of(World world) { w = world; return this; }
        public IReadOnlyList<(string label, string say)> BackAnswers => DialogueUnasked.BackAnswers(w).Select(a => (a.label, a.say)).ToList();
        public IReadOnlyList<string> ConversationTurns => DialogueCheckin.Choices(w);
        public string LineLabel(string id) => Menu.LineLabel(w, id);
        public string LineText(string id) => Menu.LineText(w, id);
        public bool MicLineEnabled(string id) => Menu.MicLineEnabled(w, id);
    }
}
