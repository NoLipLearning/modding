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
}
