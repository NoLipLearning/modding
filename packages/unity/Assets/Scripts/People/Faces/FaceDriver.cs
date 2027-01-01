using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// Hands everybody's faces to `FaceMotion` in one go, after everybody is posed (packages/unity/bridge/faceMotion.ts without the bridge).
    public sealed class FaceDriver : IFaceMotion
    {
        const int Stride = FaceMotion.Stride, Mouth = FaceKey.Count, Rest = Mouth + MouthKey.Count, Skull = Rest + 12, Kick = Skull + 3;
        readonly FaceMotion motion = new FaceMotion();
        readonly List<FaceRequest> waiting = new List<FaceRequest>();
        readonly Dictionary<Object3D, int> at = new Dictionary<Object3D, int>(), slots = new Dictionary<Object3D, int>();
        readonly FaceControls pose = new FaceControls(), under = new FaceControls();
        readonly MouthPose mouth = new MouthPose();
        float[] rows = new float[0];
        int seed, tick;

        public void Begin(int seed, int tick)
        {
            waiting.Clear();
            at.Clear();
            (this.seed, this.tick) = (seed, tick);
        }
        public void Add(FaceRequest r)
        {
            if (at.TryGetValue(r.root, out var i)) { waiting[i] = r; return; }
            at[r.root] = waiting.Count;
            waiting.Add(r);
        }

        /// Once a picture, before the world matrices are worked out. `people`: everybody's root, each at their own number (null: nobody there).
        public void Finish(IReadOnlyList<Object3D> people)
        {
            if (waiting.Count == 0) return;
            slots.Clear();
            for (var i = 0; i < people.Count; i++) if (people[i] != null) slots[people[i]] = i;
            if (rows.Length < waiting.Count * Stride) rows = new float[Stride * Math.Max(16, waiting.Count * 2)];
            for (var n = 0; n < waiting.Count; n++) Write(waiting[n], n);
            motion.Move(seed, tick, waiting.Count, rows);
            for (var n = 0; n < waiting.Count; n++)
            {
                var r = waiting[n];
                if (r.Gone) continue;
                var b = n * Stride;
                for (var k = 0; k < FaceKey.Count; k++) r.frame.v[k] = rows[b + k];
                for (var k = 0; k < MouthKey.Count; k++) r.frame.lip.v[k] = rows[b + Mouth + k];
                (r.frame.shake, r.frame.talk, r.frame.t) = (rows[b + Rest], rows[b + Rest + 1], tick / 30.0);
                r.offset.Set(rows[b + Rest + 2], rows[b + Rest + 3], rows[b + Rest + 4]);
                r.Show();
            }
            waiting.Clear();
            at.Clear();
        }

        void Write(FaceRequest r, int n)
        {
            var b = n * Stride;
            var i = r.input;
            FaceActing.AimInto(pose, i.mood, r.rest);
            if (i.under != i.mood)
            {
                FaceActing.AimInto(under, i.under, r.rest);
                for (var k = 0; k < FaceKey.Count; k++) pose.v[k] = under.v[k] + (pose.v[k] - under.v[k]) * i.level;
                if (i.under == "drunk") pose.drunk = under.drunk;
            }
            var track = i.lips;
            var isOut = i.mood == "out";
            var on = track != null && i.at >= -0.15 && i.at < track.n / 100.0 && !isOut;
            var rough = isOut ? 0 : i.rough;
            Array.Clear(mouth.v, 0, mouth.v.Length);
            (mouth.jaw, mouth.open, mouth.loud) = (rough * 0.75, rough * 0.85, rough);
            if (on)
                for (var k = 0; k < MouthKey.Count; k++) mouth.v[k] = FaceMouth.Read(track.sounds[k], Math.Max(0, i.at)) * Math.Min(1, 1 + i.at / 0.15);
            var how = FaceActing.MannerOf(i.mood);
            if (how < 0) how = FaceActing.MannerOf(i.under);
            if (how >= 0 && (on || rough != 0)) FaceActing.SayAs(mouth, pose, how, Math.Min(1, i.level), tick / 30.0);
            var (often, slow) = FaceActing.Blinks(i.mood);
            for (var k = 0; k < FaceKey.Count; k++) rows[b + k] = (float)pose.v[k];
            for (var k = 0; k < MouthKey.Count; k++) rows[b + Mouth + k] = (float)mouth.v[k];
            var o = b + Rest;
            rows[o] = slots.TryGetValue(r.root, out var slot) ? slot : -1 - n;
            rows[o + 1] = (float)i.look;
            rows[o + 2] = (float)i.lookY;
            rows[o + 3] = (float)often;
            rows[o + 4] = (float)slow;
            rows[o + 5] = i.shock ? 1 : 0;
            rows[o + 6] = i.blind ? 1 : 0;
            rows[o + 7] = (float)i.hurtL;
            rows[o + 8] = (float)i.hurtR;
            rows[o + 9] = isOut ? 1 : 0;
            rows[o + 10] = on || rough > 0 ? 1 : 0;
            rows[o + 11] = i.mood == "eyeRoll" ? 1 : 0;
            (rows[b + Skull], rows[b + Skull + 1], rows[b + Skull + 2]) = ((float)r.position.x, (float)r.position.y, (float)r.position.z);
            (rows[b + Kick], rows[b + Kick + 1], rows[b + Kick + 2]) = ((float)r.kick.x, (float)r.kick.y, (float)r.kick.z);
            r.kick.SetScalar(0);
        }
    }
}
