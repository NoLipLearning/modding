using System;
using PaidLeave.Three;
using PaidLeave.Views;
using Scene = PaidLeave.Three.Scene;

static partial class Program
{
    /// Whoever was left out because nobody would see them, and is in the picture after all, is moved right before it is drawn. Being moved may leave
    /// their face out in turn. That used to stop the whole picture ("Collection was modified", Eric's PC, Jan 1: six times in one horde).
    static int LeftOut()
    {
        var scene = new Scene();
        (Object3D root, Object3D neck) Somebody(double z)
        {
            Object3D root = new Group(), neck = new Group();
            root.Add(neck);
            scene.Add(root);
            root.position.Set(0, 0, z);
            root.UpdateMatrixWorld(true);
            return (root, neck);
        }
        Object3D first = new Group(), then = new Group();
        // The lens looks along -z: at first the other way, so that all of them are behind it.
        first.rotation.Set(0, Math.PI, 0);
        first.UpdateMatrixWorld(true);
        then.UpdateMatrixWorld(true);
        var (a, b, c) = (Somebody(-10), Somebody(-12), Somebody(-14));
        int posed = 0, faces = 0, last = 0;
        string wrong = null;
        for (var picture = 0; picture < 30 && wrong == null; picture++)
        {
            Unseen.Lens(first);
            if (!Unseen.Is(a.root, a.neck)) wrong = "somebody behind the lens counts as seen";
            Unseen.LeaveOut(a.root, a.neck, () => { posed++; Unseen.LeaveOut(a.root, a.neck, () => faces++); });
            Unseen.LeaveOut(b.root, b.neck, () => { posed++; Unseen.LeaveOut(b.root, b.neck, () => faces++); });
            Unseen.LeaveOut(c.root, c.neck, () => last++);
            try { Unseen.DrawnFrom(then); }
            catch (InvalidOperationException e) { wrong = $"the picture stops: {e.Message}"; }
        }
        if (wrong == null && (posed, faces, last) != (60, 60, 30)) wrong = $"posed {posed} of 60, faces {faces} of 60, the last one {last} of 30";
        Console.WriteLine(wrong == null ? "left out, and then seen after all: everybody and every face is moved" : "BAD  " + wrong);
        return wrong == null ? 0 : 1;
    }

    sealed class UsesKept : PaidLeave.Front.IHintStore
    {
        readonly System.Collections.Generic.Dictionary<string, int> uses = new System.Collections.Generic.Dictionary<string, int>();
        public int Written;
        public bool Enabled => true;
        public int Uses(string id) => uses.TryGetValue(id, out var n) ? n : 0;
        public void Use(string id) { uses[id] = Uses(id) + 1; Written++; }
    }
    /// Running used to write the whole save anew in every single picture, to count it for a hint.
    static int Hinted()
    {
        var store = new UsesKept();
        var hints = new PaidLeave.Front.Hints(store);
        var keys = new System.Collections.Generic.Dictionary<string, string>();
        for (var i = 0; i < 600; i++)
            hints.Update(new PaidLeave.Front.HintsFacts { World = 1, T = i / 60d, Done = new System.Collections.Generic.Dictionary<string, int>(), Alive = true, Pace = 6, State = "gone", Light = true }, 1 / 60d, keys, false, false);
        var right = store.Written == PaidLeave.Front.Hints.HintUses;
        Console.WriteLine($"{(right ? "" : "BAD  ")}ten seconds of running write the save {store.Written} times");
        return right ? 0 : 1;
    }
}
