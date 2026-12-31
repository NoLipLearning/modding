using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Core
{
    /// The level on show: a whole one as built, and a call's few additions standing on it, if any (`withExtras` in views.ts).
    public sealed class LevelOnShow
    {
        public readonly LevelView whole, extra;
        public LevelOnShow(LevelView whole, LevelView extra = null) => (this.whole, this.extra) = (whole, extra);

        public Group root => whole.root;
        public SpareLamps lamps => whole.lamps;
        public Group groundGun => whole.groundGun;
        public Group groundKnife => whole.groundKnife;
        public Table<Group> groundBig => whole.groundBig;
        public List<Group> doors => whole.doors;
        public Group sedanDoor => extra?.sedanDoor ?? whole.sedanDoor;
        public double shadowMapSize => whole.shadowMapSize;

        public void PlaceStopCar(Three.Vector3 pos, double yaw, double window = 0, double glass = 0) =>
            (extra?.sedanDoor != null ? extra : whole).PlaceStopCar(pos, yaw, window, glass);
        public void BreakGlass(Table<double> broken) { whole.BreakGlass(broken); extra?.BreakGlass(broken); }
        public void ApplyPieces(Table<PieceState> state, double t) { whole.ApplyPieces(state, t); extra?.ApplyPieces(state, t); }
        /// Everything that goes by the clock (`strobe` in the old code).
        public void Update(double t) { whole.Update(t); extra?.Update(t); }
        public void ShiftAt(double? k) => whole.ShiftAt(k);
        public void SetShadowMapSize(double size) { whole.SetShadowMapSize(size); extra?.SetShadowMapSize(size); }
        /// Just before a picture is drawn from `eye`; `now` is the real time in ms.
        public void BeforeDraw(Three.Vector3 eye, double now) { whole.BeforeDraw(eye, now); extra?.BeforeDraw(eye, now); }
        public IEnumerable<Object3D> Moving()
        {
            foreach (var o in whole.Moving()) yield return o;
            if (extra != null) foreach (var o in extra.Moving()) yield return o;
        }
    }
}
