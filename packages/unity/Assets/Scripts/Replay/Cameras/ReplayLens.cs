using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// All a lens needs to know of one moment of the video (client/src/video/replayLens.ts). The director still owns the
    /// cuts, whose camera it is, and the clock.
    public sealed class ShotInput
    {
        public Lens cam;
        public ILensRoom level;
        public Frame f;
        public IReadOnlyList<Frame> frames;
        public Func<Frame, Officer> camOf;
        public double t;
        public BulletPose bullet;
        public Orbit orbit;
        public FixedShot screen;
        public DogMount? dog;
        public Dash dash;
        /// The `fpv` of the frame, for a pilot.
        public JToken drone;
        public CamOffLook? camOff;
        public sealed class Orbit { public V3 origin, impact; public double u; }
        public sealed class Dash { public V3 at; public double yaw; }
    }

    /// The level as the lens feels it.
    public interface ILensRoom
    {
        /// Middle and half size of everything solid, then of the glass: six numbers a box (`levelGeometry` of the rules).
        float[] Walls { get; }
        double HeightAt(double x, double z);
    }

    public static class ReplayLens
    {
        /// Puts the camera where it belongs and gives back how wide it sees. Null: the player's own cameras do it.
        /// `new DesktopLens().Place` is the one of the desktop game.
        public static Func<ShotInput, double> Place;
    }

    /// The desktop game's lens (packages/unity/bridge/replayCamera.ts): packs the moment into one row of numbers for
    /// ReplayCamera.Place, which keeps the lens out of walls and people.
    public sealed class DesktopLens
    {
        float[] data = new float[256];
        int n;
        /// The row as it was last sent, and how much of it counts.
        public float[] Row => data;
        public int Used => n;

        void Put(int i, params double[] v) { for (var k = 0; k < v.Length; k++) data[i + k] = (float)v[k]; }
        void Put(int i, V3 p) => Put(i, p.x, p.y, p.z);
        static double Height(Officer p) => p.seated == true ? 1.22 + (p.perch ?? 0) : p.crouch ? 0.92 : 1.35;

        public double Place(ShotInput s)
        {
            Pack(s);
            ReplayCamera.Place(data, n, s.level.Walls);
            return Laid(s.cam);
        }

        /// Lays what ReplayCamera.Place left in the row over the camera; gives back how wide it sees.
        public double Laid(Lens cam)
        {
            cam.pos = new V3(data[0], data[1], data[2]);
            cam.turn = Quat.YXZ(data[3], data[4], data[5]);
            return data[6];
        }

        /// Fills the row. ReplayCamera.cs says what stands where.
        public void Pack(ShotInput s)
        {
            var f = s.f;
            var o = s.camOf(f);
            Array.Clear(data, 0, 32);
            data[1] = (float)s.t;
            if (s.bullet != null)
            {
                data[0] = 9;
                Put(2, s.bullet.look);
                Put(5, s.bullet.eye);
                data[8] = (float)s.bullet.fov;
            }
            else if (s.orbit != null)
            {
                data[0] = 1;
                Put(2, s.orbit.origin);
                Put(5, s.orbit.impact);
                data[8] = (float)s.orbit.u;
            }
            else if (s.screen != null)
            {
                data[0] = 2;
                Put(2, s.screen.pos);
                Put(5, s.screen.look);
            }
            else if (s.dash != null)
            {
                data[0] = 3;
                Put(2, s.dash.at);
                data[5] = (float)s.dash.yaw;
            }
            else if (s.dog is DogMount dog)
            {
                data[0] = 4;
                Put(2, dog.x, 0, dog.z, dog.look, dog.yaw, dog.run);
            }
            else if (s.drone != null) Drone(s);
            else if (!o.alive || o.lying == true)
            {
                data[0] = 7;
                Put(2, o.pos);
                data[5] = (float)o.yaw;
                if (o.body != null)
                {
                    var c = FromRulesCameras.Spine(o.body);
                    data[0] = 8;
                    Put(2, c.p);
                    Put(5, c.x.x, c.y.x, c.z.x, c.x.y, c.y.y, c.z.y, c.x.z, c.y.z, c.z.z);
                }
            }
            else
            {
                Put(2, o.pos);
                Put(5, o.yaw, o.pitch, o.recoil, o.lean ?? 0, FromRules.LeanOffset, s.camOff?.pitch ?? 0, s.camOff?.roll ?? 0);
                // Two samples near this moment, so the chest lags the same after a seek.
                var index = Frames.Index(s.frames, s.t);
                for (var k = 0; k < 2; k++)
                {
                    var frame = s.frames[Math.Max(0, index - 1 + k)];
                    var p = s.camOf(frame);
                    Put(12 + 6 * k, frame.t, p.yaw, p.pitch, p.vel.x, p.vel.z, Height(p));
                }
                var next = s.camOf(s.frames[Math.Min(s.frames.Count - 1, index + 1)]);
                Put(24, next.vel.x, next.vel.z, index + 1 < s.frames.Count ? s.frames[index + 1].t : s.t, o.seated == true ? 1 : 0, Height(next));
            }
            data[29] = (float)s.level.HeightAt(data[2], data[4]);
            n = 32;
            People(f, o);
        }

        void Drone(ShotInput s)
        {
            var d = s.drone;
            double N(string name) => (double)d[name];
            if ((string)d["phase"] == "open")
            {
                var crew = FpvCam.CrewSpots(s.f);
                var z = crew.Aggregate(0.0, (sum, p) => sum + p.z) / crew.Count;
                data[0] = 6;
                Put(2, crew[0].x, crew[0].y, z, crew.Max(p => Math.Abs(p.z - z)), s.t - N("at"));
                return;
            }
            data[0] = 5;
            Put(2, (double)d["pos"]["x"], (double)d["pos"]["y"], (double)d["pos"]["z"], N("pitch"), N("yaw"), N("roll"), N("throttle"), N("snow"), N("speed"));
        }

        void Body(double x, double y, double z, double half, double radius = 0.36)
        {
            if (n + 6 > data.Length) Array.Resize(ref data, data.Length * 2);
            Put(n, x, y + half, z, radius, half, radius);
            n += 6;
        }

        /// A box for everybody, or one for every joint of somebody limp. Not for whoever wears this camera.
        void People(Frame f, Officer wearer)
        {
            void One(V3 p, double[] body)
            {
                if (body == null) { Body(p.x, p.y, p.z, 0.98); return; }
                for (var j = 0; j < body.Length; j += 3) Body(body[j], body[j + 1] - 0.18, body[j + 2], 0.18, 0.21);
            }
            var own = data[0] == 0 || data[0] >= 7;
            foreach (var p in new[] { f.officer }.Concat(f.others ?? new List<Officer>())) if (!(own && ReferenceEquals(p, wearer))) One(p.pos, p.body);
            // A suspect's limp body is called `ragdoll`, which the old code does not look at: one box where they are.
            One(f.driver.pos, null);
            foreach (var p in f.extras ?? new List<Suspect>()) One(p.pos, null);
            foreach (var p in f.civilians ?? new List<Civilian>()) if (!p.gone) One(p.pos, p.body);
            foreach (var p in f.walkers ?? new List<Walker>()) One(p.pos, p.body);
            foreach (var p in f.ems?.medics ?? new List<Ems.Medic>()) One(p.pos, p.body);
            foreach (var p in f.fireCrew?.men ?? new List<FireCrew.Man>()) Body(p.x, p.y ?? 0, p.z, 0.98);
        }
    }
}
