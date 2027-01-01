// From packages/sim/src/rideAlong.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Sites
    {
        public Site s;
        public Vec3 p;
        public double d;
    }

    public static class RideAlong
    {
        /// <summary>
        /// The ride-along, run as a short guided Patrol Shift in the town (plan W3): Sgt. Dozer's steps
        /// (the incident's `tutorial`) start in the station lot and go on through the call itself. The
        /// patrol world and the call world share one step counter, so the steps carry across.
        ///
        /// Each tick this sets the flags the steps' conditions read, on whichever world is current:
        /// did:nearCar, did:seated, did:lights, shift:offered, shift:answered, shift:onScene. When the
        /// "answer" step comes up, dispatch puts out the ride-along's call at a roadside site a couple of
        /// blocks away. Holding the skip key for a second does the current step for you.
        /// </summary>
        /// <summary>Seconds the skip key is held before the step is done for you.</summary>
        public const double SKIP_HOLD = 1;

        /// <summary>The ride-along's call goes to the nearest roadside site at least this far from the station (m).</summary>
        internal const double MIN_CALL_DIST = 40;

        internal static Vehicle UnitCar(World w) => w.cars.Find(c => c.ai == null && c.police);

        /// <summary>The current step's id, or null once the script is over.</summary>
        public static string RideAlongStep(Shift shift)
        {
            var w = shift.call ?? shift.patrol;
            var tut = w.mission.tut;
            return tut != null ? w.incident.tutorial?.At(tut.step)?.id : null;
        }

        /// <summary>Runs before the shift steps its world; returns the inputs to step it with (a skip adds to them).</summary>
        public static List<PlayerInput> RideAlongTick(Shift shift, List<PlayerInput> inputs)
        {
            var tutInc = shift.opts.tutorial;
            if (tutInc == null) return inputs;
            var w = shift.call ?? shift.patrol;
            var o = w.officers[0];
            var car = UnitCar(w);
            var c = shift.calls.At(0);
            if (VehicleRules.SeatOf(w, 0) != null) Tutorial.SetFlag(w, "did:seated");
            if (VehicleRules.SeatOf(w, 0) != null
                || car != null
                && V8.Hypot(car.pos.x - o.pos.x, car.pos.z - o.pos.z) < 3.6)
                Tutorial.SetFlag(w, "did:nearCar");
            if (car?.lights == true) Tutorial.SetFlag(w, "did:lights");
            if (c != null) Tutorial.SetFlag(w, "shift:offered");
            if (c != null && c.state != "offered") Tutorial.SetFlag(w, "shift:answered");
            if (shift.call != null) Tutorial.SetFlag(w, "shift:onScene");
            var id = RideAlongStep(shift);
            if (id == "answer" && c == null) OfferRideAlongCall(shift);

            var inp = inputs.At(0);
            shift.skipHeld = inp?.skipStep == true ? (shift.skipHeld ?? 0) + Types.DT : 0;
            if (inp == null || !Js.Truthy(id) || shift.skipHeld.Value < SKIP_HOLD) return inputs;
            shift.skipHeld = -9999;
            return new List<PlayerInput> { Skip(shift, w, id, new PlayerInput(inp)), Js.Spread(inputs.Slice(1)) };
        }

        /// <summary>Does the step for the player: moves things where the step needs them, or gives the order.</summary>
        internal static PlayerInput Skip(Shift shift, World w, string id, PlayerInput inp)
        {
            var o = w.officers[0];
            var car = UnitCar(w);
            var c = shift.calls.At(0);
            var tut = w.mission.tut;
            void Next()
            {
                tut.step += 1;
                tut.at = -1;
            }
            switch (id)
            {
                case "walk":
                case "getIn":
                    if (car != null && VehicleRules.SeatOf(w, 0) == null)
                    {
                        o.pos = VehicleRules.CarPoint(car, VehicleRules.DOORS[0]);
                        VehicleRules.UseCar(w);
                    }
                    break;
                case "answer":
                    inp.answer = true;
                    break;
                case "lights":
                    if (car != null) car.lights = true;
                    break;
                case "drive":
                    if (car != null && c != null && c.state == "enRoute")
                    {
                        car.pos = new Vec3 { x = c.at.x + 3, y = 0, z = c.at.z };
                        car.speed = 0;
                    }
                    break;
                case "approach":
                {
                    // The stop's own door spot (the town map has none of its own).
                    var door = Points.PointAt(w, "driverDoor");
                    if (door != null) o.pos = new Vec3 { x = door.x + 1.4, y = 0, z = door.z };
                    break;
                }
                case "out":
                    inp.command = "out";
                    break;
                case "knees":
                    inp.command = "knees";
                    break;
                case "cuff":
                    o.pos = new Vec3 { x = w.driver.pos.x + 1, y = 0, z = w.driver.pos.z };
                    o.autoCuff = true;
                    break;
                case "search":
                    o.pos = new Vec3 { x = w.driver.pos.x + 1, y = 0, z = w.driver.pos.z };
                    inp.command = "search";
                    break;
                case "clear":
                    inp.clear = true;
                    break;
                default:
                    Next();
                    break;
            }
            return inp;
        }

        /// <summary>Dispatch's call for the ride-along: the incident at the nearest roadside site past the lot.</summary>
        internal static void OfferRideAlongCall(Shift shift)
        {
            var inc = shift.opts.tutorial;
            var start = shift.patrol.officers[0].pos;
            var sites = WorldRules.MatchingSites(shift.level, inc).ConvertAll(
                s =>
                {
                    var p = s.points?["playerStart"] ?? shift.level.points["playerStart"];
                    return new Sites { s = s, p = p, d = V8.Hypot(p.x - start.x, p.z - start.z) };
                }
            ).FindAll(x => x.d >= MIN_CALL_DIST).SortJs((a, b) => a.d - b.d);
            var pick = sites.At(0);
            if (pick == null) return;
            var address = pick.s.address ?? pick.s.id;
            var call = new ShiftCall {
                n = 1,
                incidentId = inc.id,
                siteId = pick.s.id,
                kind = "Traffic stop",
                place = address,
                address = address,
                seed = Math.Floor(shift.rng.Next() * V8.Pow(2, 31)),
                state = "offered",
                offeredAt = shift.t,
                at = new Vec3(pick.p),
            };
            shift.calls.Add(call);
            shift.radio.Add(
                new ShiftLine {
                    t = shift.t,
                    who = "dispatch",
                    text = $"{shift.patrol.officers[0].name}, gray sedan blew the stop sign on {address}. Can you take it?",
                }
            );
        }
    }
}
