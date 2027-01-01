// From packages/director/src/partnerCams.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CamCut : ICopy
    {
        public CamCut() { }
        public CamCut(CamCut o)
        {
            if (o == null) return;
            from = o.from;
            to = o.to;
            cam = o.cam;
        }
        public object Copy() => new CamCut(this);
    }

    public sealed partial class OfficerFrame : ICopy, IViewScoreO, IListAll, IWho2
    {
        public OfficerFrame() { }
        public OfficerFrame(OfficerFrame o)
        {
            if (o == null) return;
            pos = o.pos;
            vel = o.vel;
            yaw = o.yaw;
            pitch = o.pitch;
            crouch = o.crouch;
            weapon = o.weapon;
            aimBlend = o.aimBlend;
            recoil = o.recoil;
            fl = o.fl;
            alive = o.alive;
            hp = o.hp;
            lean = o.lean;
            seated = o.seated;
            perch = o.perch;
            lying = o.lying;
            body = o.body;
            lg = o.lg;
            bottle = o.bottle;
            wear = o.wear;
        }
        public object Copy() => new OfficerFrame(this);
        public OfficerFrame Assign(BodyFrameResult o)
        {
            if (o == null) return this;
            if (o.body != null) body = o.body;
            return this;
        }
        Vec3 IViewScoreO.pos { get => pos; set => pos = value; }
        double IViewScoreO.yaw { get => yaw; set => yaw = value; }
        bool IViewScoreO.alive { get => alive; set => alive = value; }
        double IViewScoreO.pitch { get => pitch; set => pitch = value; }
        bool? IViewScoreO.lying { get => lying; set => lying = value; }
        List<double> IListAll.body { get => body; set => body = value; }
        List<double> IListAll.ragdoll { get => default; set => Js.NoField("OfficerFrame", "ragdoll"); }
        Vec3 IWho2.pos { get => pos; set => pos = value; }
        List<double> IWho2.body { get => body; set => body = value; }
        List<double> IWho2.ragdoll { get => default; set => Js.NoField("OfficerFrame", "ragdoll"); }
    }

    public sealed partial class Who2 : ICopy, IWho2
    {
        public Who2() { }
        public Who2(Who2 o)
        {
            if (o == null) return;
            pos = o.pos;
            body = o.body;
            ragdoll = o.ragdoll;
        }
        public Who2(IWho2 o)
        {
            if (o == null) return;
            pos = o.pos;
            body = o.body;
            ragdoll = o.ragdoll;
        }
        public object Copy() => new Who2(this);
        Vec3 IWho2.pos { get => pos; set => pos = value; }
        List<double> IWho2.body { get => body; set => body = value; }
        List<double> IWho2.ragdoll { get => ragdoll; set => ragdoll = value; }
    }
    [OneOf(typeof(Who2))]
    public interface IWho2 : ICopy
    {
        Vec3 pos { get; set; }
        List<double> body { get; set; }
        List<double> ragdoll { get; set; }
    }

    public sealed partial class DirectorPartnerCamsMoment : ICopy
    {
        public DirectorPartnerCamsMoment() { }
        public DirectorPartnerCamsMoment(DirectorPartnerCamsMoment o)
        {
            if (o == null) return;
            e = o.e;
            from = o.from;
            to = o.to;
            worth = o.worth;
            on = o.on;
        }
        public object Copy() => new DirectorPartnerCamsMoment(this);
    }
}
