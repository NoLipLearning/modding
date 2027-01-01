using System.Collections.Generic;

namespace PaidLeave.People
{
    /// Where each control of a face is in its list (`REST` in faceActing.ts, in that order).
    public static class FaceKey
    {
        public const int bl = 0, br = 1, tl = 2, tr = 3, el = 4, er = 5, gx = 6, gy = 7, white = 8, pupil = 9, sq = 10, puffL = 11, puffR = 12, nose = 13, smile = 14, wide = 15, open = 16,
            slant = 17, clench = 18, pucker = 19, bite = 20, sneer = 21, tongue = 22, tremble = 23, pitch = 24, yaw = 25, roll = 26, lean = 27, pop = 28, st = 29, tear = 30,
            sweat = 31, blush = 32, drunk = 33, gone = 34, cross = 35, side = 36, star = 37, heart = 38, vein = 39, snot = 40;
        public const int Count = 41;
    }

    /// Every feature of a face as a control of its own.
    public class FaceControls
    {
        /// Brow lift (l: the picture's right, side +1), brow tilt (+ worried, - angry), how open each eye is (past 1 the whites show), where the
        /// eyes look, whites, cheeks, nose, mouth, head, and what runs down or lights up.
        static readonly double[] rest =
        {
            0, 0, 0, 0, 0.92, 0.92, 0, 0, 0, 1, 0, 0, 0, 0, 0.08, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
        };
        public static readonly FaceControls Rest = new FaceControls();
        public readonly double[] v = new double[FaceKey.Count];
        public FaceControls() => ToRest();
        public void ToRest() => rest.CopyTo(v, 0);
        public FaceControls Copy(FaceControls o) { o.v.CopyTo(v, 0); return this; }
        /// What `part` says; the rest stays as it was.
        public FaceControls Put(FacePart part)
        {
            for (var i = 0; i < v.Length; i++) if (part.Has(i)) v[i] = part.v[i];
            return this;
        }
        public double bl { get => v[FaceKey.bl]; set => v[FaceKey.bl] = value; }
        public double br { get => v[FaceKey.br]; set => v[FaceKey.br] = value; }
        public double tl { get => v[FaceKey.tl]; set => v[FaceKey.tl] = value; }
        public double tr { get => v[FaceKey.tr]; set => v[FaceKey.tr] = value; }
        public double el { get => v[FaceKey.el]; set => v[FaceKey.el] = value; }
        public double er { get => v[FaceKey.er]; set => v[FaceKey.er] = value; }
        public double gx { get => v[FaceKey.gx]; set => v[FaceKey.gx] = value; }
        public double gy { get => v[FaceKey.gy]; set => v[FaceKey.gy] = value; }
        public double white { get => v[FaceKey.white]; set => v[FaceKey.white] = value; }
        public double pupil { get => v[FaceKey.pupil]; set => v[FaceKey.pupil] = value; }
        public double sq { get => v[FaceKey.sq]; set => v[FaceKey.sq] = value; }
        public double puffL { get => v[FaceKey.puffL]; set => v[FaceKey.puffL] = value; }
        public double puffR { get => v[FaceKey.puffR]; set => v[FaceKey.puffR] = value; }
        public double nose { get => v[FaceKey.nose]; set => v[FaceKey.nose] = value; }
        public double smile { get => v[FaceKey.smile]; set => v[FaceKey.smile] = value; }
        public double wide { get => v[FaceKey.wide]; set => v[FaceKey.wide] = value; }
        public double open { get => v[FaceKey.open]; set => v[FaceKey.open] = value; }
        public double slant { get => v[FaceKey.slant]; set => v[FaceKey.slant] = value; }
        public double clench { get => v[FaceKey.clench]; set => v[FaceKey.clench] = value; }
        public double pucker { get => v[FaceKey.pucker]; set => v[FaceKey.pucker] = value; }
        public double bite { get => v[FaceKey.bite]; set => v[FaceKey.bite] = value; }
        public double sneer { get => v[FaceKey.sneer]; set => v[FaceKey.sneer] = value; }
        public double tongue { get => v[FaceKey.tongue]; set => v[FaceKey.tongue] = value; }
        public double tremble { get => v[FaceKey.tremble]; set => v[FaceKey.tremble] = value; }
        public double pitch { get => v[FaceKey.pitch]; set => v[FaceKey.pitch] = value; }
        public double yaw { get => v[FaceKey.yaw]; set => v[FaceKey.yaw] = value; }
        public double roll { get => v[FaceKey.roll]; set => v[FaceKey.roll] = value; }
        public double lean { get => v[FaceKey.lean]; set => v[FaceKey.lean] = value; }
        public double pop { get => v[FaceKey.pop]; set => v[FaceKey.pop] = value; }
        public double st { get => v[FaceKey.st]; set => v[FaceKey.st] = value; }
        public double tear { get => v[FaceKey.tear]; set => v[FaceKey.tear] = value; }
        public double sweat { get => v[FaceKey.sweat]; set => v[FaceKey.sweat] = value; }
        public double blush { get => v[FaceKey.blush]; set => v[FaceKey.blush] = value; }
        public double drunk { get => v[FaceKey.drunk]; set => v[FaceKey.drunk] = value; }
        public double gone { get => v[FaceKey.gone]; set => v[FaceKey.gone] = value; }
        public double cross { get => v[FaceKey.cross]; set => v[FaceKey.cross] = value; }
        public double side { get => v[FaceKey.side]; set => v[FaceKey.side] = value; }
        public double star { get => v[FaceKey.star]; set => v[FaceKey.star] = value; }
        public double heart { get => v[FaceKey.heart]; set => v[FaceKey.heart] = value; }
        public double vein { get => v[FaceKey.vein]; set => v[FaceKey.vein] = value; }
        public double snot { get => v[FaceKey.snot]; set => v[FaceKey.snot] = value; }
    }

    /// A few of the controls. What isn't said is not a number.
    public sealed class FacePart
    {
        public readonly double[] v = new double[FaceKey.Count];
        public bool Has(int key) => !double.IsNaN(v[key]);
        public FacePart()
        {
            for (var i = 0; i < v.Length; i++) v[i] = double.NaN;
        }
        public double this[int key] { get => v[key]; set => v[key] = value; }
        public static FacePart Of(double? bl = null, double? br = null, double? tl = null, double? tr = null, double? el = null, double? er = null, double? gx = null, double? gy = null,
            double? white = null, double? pupil = null, double? sq = null, double? puffL = null, double? puffR = null, double? nose = null, double? smile = null, double? wide = null,
            double? open = null, double? slant = null, double? clench = null, double? pucker = null, double? bite = null, double? sneer = null, double? tongue = null,
            double? tremble = null, double? pitch = null, double? yaw = null, double? roll = null, double? lean = null, double? pop = null, double? st = null, double? tear = null,
            double? sweat = null, double? blush = null, double? drunk = null, double? gone = null, double? cross = null, double? side = null, double? star = null,
            double? heart = null, double? vein = null, double? snot = null)
        {
            var p = new FacePart();
            if (bl is { } _bl) p.v[FaceKey.bl] = _bl; if (br is { } _br) p.v[FaceKey.br] = _br; if (tl is { } _tl) p.v[FaceKey.tl] = _tl;
            if (tr is { } _tr) p.v[FaceKey.tr] = _tr; if (el is { } _el) p.v[FaceKey.el] = _el; if (er is { } _er) p.v[FaceKey.er] = _er;
            if (gx is { } _gx) p.v[FaceKey.gx] = _gx; if (gy is { } _gy) p.v[FaceKey.gy] = _gy; if (white is { } _white) p.v[FaceKey.white] = _white;
            if (pupil is { } _pupil) p.v[FaceKey.pupil] = _pupil; if (sq is { } _sq) p.v[FaceKey.sq] = _sq; if (puffL is { } _puffL) p.v[FaceKey.puffL] = _puffL;
            if (puffR is { } _puffR) p.v[FaceKey.puffR] = _puffR; if (nose is { } _nose) p.v[FaceKey.nose] = _nose; if (smile is { } _smile) p.v[FaceKey.smile] = _smile;
            if (wide is { } _wide) p.v[FaceKey.wide] = _wide; if (open is { } _open) p.v[FaceKey.open] = _open; if (slant is { } _slant) p.v[FaceKey.slant] = _slant;
            if (clench is { } _clench) p.v[FaceKey.clench] = _clench; if (pucker is { } _pucker) p.v[FaceKey.pucker] = _pucker; if (bite is { } _bite) p.v[FaceKey.bite] = _bite;
            if (sneer is { } _sneer) p.v[FaceKey.sneer] = _sneer; if (tongue is { } _tongue) p.v[FaceKey.tongue] = _tongue; if (tremble is { } _tremble) p.v[FaceKey.tremble] = _tremble;
            if (pitch is { } _pitch) p.v[FaceKey.pitch] = _pitch; if (yaw is { } _yaw) p.v[FaceKey.yaw] = _yaw; if (roll is { } _roll) p.v[FaceKey.roll] = _roll;
            if (lean is { } _lean) p.v[FaceKey.lean] = _lean; if (pop is { } _pop) p.v[FaceKey.pop] = _pop; if (st is { } _st) p.v[FaceKey.st] = _st;
            if (tear is { } _tear) p.v[FaceKey.tear] = _tear; if (sweat is { } _sweat) p.v[FaceKey.sweat] = _sweat; if (blush is { } _blush) p.v[FaceKey.blush] = _blush;
            if (drunk is { } _drunk) p.v[FaceKey.drunk] = _drunk; if (gone is { } _gone) p.v[FaceKey.gone] = _gone; if (cross is { } _cross) p.v[FaceKey.cross] = _cross;
            if (side is { } _side) p.v[FaceKey.side] = _side; if (star is { } _star) p.v[FaceKey.star] = _star; if (heart is { } _heart) p.v[FaceKey.heart] = _heart;
            if (vein is { } _vein) p.v[FaceKey.vein] = _vein; if (snot is { } _snot) p.v[FaceKey.snot] = _snot;
            return p;
        }
    }

    /// Where each control of a mouth is in its list.
    public static class MouthKey
    {
        public const int jaw = 0, open = 1, wide = 2, round = 3, shut = 4, bite = 5, teeth = 6, tongue = 7, loud = 8;
        public const int Count = 9;
    }
    /// The mouth as the sounds have it.
    public sealed class MouthPose
    {
        public readonly double[] v = new double[MouthKey.Count];
        public double jaw { get => v[MouthKey.jaw]; set => v[MouthKey.jaw] = value; }
        public double open { get => v[MouthKey.open]; set => v[MouthKey.open] = value; }
        public double wide { get => v[MouthKey.wide]; set => v[MouthKey.wide] = value; }
        public double round { get => v[MouthKey.round]; set => v[MouthKey.round] = value; }
        public double shut { get => v[MouthKey.shut]; set => v[MouthKey.shut] = value; }
        public double bite { get => v[MouthKey.bite]; set => v[MouthKey.bite] = value; }
        public double teeth { get => v[MouthKey.teeth]; set => v[MouthKey.teeth] = value; }
        public double tongue { get => v[MouthKey.tongue]; set => v[MouthKey.tongue] = value; }
        public double loud { get => v[MouthKey.loud]; set => v[MouthKey.loud] = value; }
    }
}
