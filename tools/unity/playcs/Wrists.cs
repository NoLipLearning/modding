using System;
using PaidLeave.People;
using PaidLeave.Three;

/// `playcs wrists`: limp arms lying and falling every way there is. No hand may fold sideways at the wrist, end up deep in the floor, or
/// jump from one picture to the next. Eric, Jan 1: "how some of their hands and fingers lean doesn't make sense".
static class Wrists
{
    /// How far over the thumb (or the little finger) a hand is folded, and how far altogether (degrees).
    static (double side, double all) Bent(Quaternion q)
    {
        var d = new Vector3(0, -1, 0).ApplyQuaternion(q);
        // The thumb's way in the hand as it is turned: what of the fold goes along it.
        var thumb = new Vector3(0, 0, 1).ApplyQuaternion(q);
        var side = Math.Asin(Math.Min(1, Math.Abs(thumb.y))) * 180 / Math.PI;
        return (side, Math.Acos(Math.Max(-1, Math.Min(1, -d.y))) * 180 / Math.PI);
    }

    /// In the air: how far a hand is bent towards its back, or further than it hangs by itself (degrees; 0: neither). Round three's were.
    static double Hooked(Quaternion q, int side, double all)
    {
        var palm = new Vector3(side == 0 ? -1 : 1, 0, 0).ApplyQuaternion(q);
        // Folded towards the palm, the palm looks back up the arm (+y).
        if (palm.y < -Math.Sin(3 * Math.PI / 180)) return all;
        return all > 25 ? all : 0;
    }

    public static int Run()
    {
        var dice = new Random(7);
        double before = 0, after = 0, most = 0, deep = 0, deepWas = 0, jump = 0;
        int badBefore = 0, bad = 0, jumps = 0, sunk = 0, pictures = 0, flying = 0, hooked = 0;
        var hook = 0.0;
        int stays = 0, stuck = 0;
        for (var n = 0; n < 4000; n++)
        {
            var side = n % 2;
            var points = side == 0 ? OffFloor.HAND_POINTS_L : OffFloor.HAND_POINTS_R;
            var el = new Object3D();
            el.scale.SetScalar(Rig.Scale);
            var from = new Quaternion(dice.NextDouble() - 0.5, dice.NextDouble() - 0.5, dice.NextDouble() - 0.5, dice.NextDouble() - 0.5).Normalize();
            var axis = new Vector3(dice.NextDouble() - 0.5, dice.NextDouble() - 0.5, dice.NextDouble() - 0.5).Normalize();
            var at = new Vector3(0, -Rig.ForeArm, 0);
            var high = 0.05 + dice.NextDouble() * 0.9;
            Quaternion was = null;
            var row = 0;
            var hang = new OffFloor.Hang();
            // Coming down for half a second, turning as it goes.
            for (var i = 0; i < 30; i++)
            {
                el.quaternion.Copy(new Quaternion().SetFromAxisAngle(axis, i * 0.05)).Multiply(from);
                el.position.Set(0, 0, 0);
                el.UpdateMatrixWorld(true);
                var wrist = at.Clone().ApplyMatrix4(el.matrixWorld);
                // The wrist is never lower than it is thick, nor the elbow.
                el.position.y = Math.Max(0.05, high - i * 0.03) - Math.Min(0, wrist.y);
                el.UpdateMatrixWorld(true);
                wrist = at.Clone().ApplyMatrix4(el.matrixWorld);
                var old = new Quaternion();
                OffFloor.BendOut(el, at, old, points);
                var (s0, _) = Bent(old);
                var q = new Quaternion();
                OffFloor.LimpHand(el, at, q, side, 1, Array.Empty<Solid>(), hang, i == 0 ? 0 : 1 / 60.0);
                var (s1, a1) = Bent(q);
                // Nothing within reach of it, and it had time to let go of the floor: nothing pushes, so nothing bends it back or far.
                if (wrist.y > 0.45) { flying++; hook = Math.Max(hook, Hooked(q, side, a1)); if (Hooked(q, side, a1) > 0) hooked++; }
                pictures++;
                (before, after, most) = (Math.Max(before, s0), Math.Max(after, s1), Math.Max(most, a1));
                if (s0 > 30) badBefore++;
                if (s1 > 30) bad++;
                double Under(Quaternion h)
                {
                    var worst = 0.0;
                    foreach (var p in points) worst = Math.Max(worst, -p.Clone().ApplyQuaternion(h).Add(at).ApplyMatrix4(el.matrixWorld).y);
                    return worst;
                }
                (deepWas, deep) = (Math.Max(deepWas, Under(old)), Math.Max(deep, Under(q)));
                if (Under(q) > 0.05) { sunk++; stays = Math.Max(stays, ++row); if (row == 7) stuck++; } else row = 0;
                if (was != null)
                {
                    var j = was.AngleTo(q) * 180 / Math.PI;
                    jump = Math.Max(jump, j);
                    if (j > 60) jumps++;
                }
                was = q;
            }
        }
        var ok = bad == 0 && hooked == 0 && most < 80 && sunk < pictures / 50 && stuck < 40 && jumps < pictures / 1000;
        Console.WriteLine($"{(ok ? "ok " : "BAD")} wrists, {pictures} pictures: folded sideways over 30 degrees {badBefore} before, {bad} now (worst {before:0} and {after:0}); folded at most {most:0}; "
            + $"in the floor at most {deepWas * 100:0.0} cm before, {deep * 100:0.0} now, over 5 cm in {sunk} (at most {stays} pictures in a row, {stuck} of 4000 falls for over a tenth of a second); jumps over 60 degrees {jumps} (most {jump:0}); hooked in the air {hooked} of {flying} (worst {hook:0})");
        return ok ? 0 : 1;
    }
}
