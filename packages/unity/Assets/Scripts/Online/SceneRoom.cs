using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.CarPaint;
using PaidLeave.Front;
using PaidLeave.People;

namespace PaidLeave.Online
{
    using Json = PaidLeave.Front.Json;

    /// What the pictures of a co-op call tell each other past the rules: where torn-off car parts lie (Cars/Paint/SprungCars.cs) and where
    /// what somebody fell over came to rest (People/Poses/Ragdolls.cs). It travels as voice set-up data does, and is for the eye only
    /// (`elsewhere.room` and `elsewhere.heard` in client/src/app.ts).
    public sealed class SceneRoom : ICarRoom
    {
        readonly Coop coop;
        readonly Func<bool> on;
        SprungCars cars;
        Ragdolls falls;

        /// `on`: a co-op call is on the screen.
        public SceneRoom(Room room, Func<bool> on)
        {
            (coop, this.on) = (room.Coop, on);
            room.Heard = Heard;
        }

        bool Here => on() && coop.Me >= 0;

        /// Connects the cars of the views on show (`Views.Springs`) and their falls; null: none.
        public void Connect(SprungCars cars, Ragdolls falls)
        {
            (this.cars, this.falls) = (cars, falls);
            if (cars != null) cars.room = () => Here ? this : null;
        }

        /// For whoever makes the falls: the room as they ask for it.
        public CoopRoom Falls() => !Here ? null : new CoopRoom
        {
            me = coop.Me,
            all = coop.Players.Select(p => new CoopMate { id = p.Id, seat = p.Oi }).ToList(),
            tell = (id, t) => coop.Signal(id, Json.Object(("limp", t.limp), ("seat", t.seat), ("t", t.t), ("at", Rows(t.at)))),
        };

        int ICarRoom.Me => coop.Me;
        IReadOnlyList<(string id, int seat)> ICarRoom.All => coop.Players.Select(p => (p.Id, p.Oi)).ToList();
        void ICarRoom.Tell(string id, CarsTold t) => coop.Signal(id, Json.Object(("cars", t.cars), ("seat", t.seat), ("t", t.t), ("at", Rows(t.at))));

        static Json Rows(IEnumerable<IEnumerable<double>> at) => Json.List(at.Select(a => Json.List(a.Select(v => (Json)v))));

        /// From a friend's computer, so anything may be in it. True: it was for a scene, and not for the voices.
        bool Heard(Json d)
        {
            if (d == null || !d.IsObject) return false;
            if (d["cars"]?.IsText == true)
            {
                if (cars == null || d["seat"]?.IsNumber != true || d["t"]?.IsNumber != true || d["at"]?.IsList != true) return true;
                var seat = d["seat"].Number;
                if (seat != Math.Floor(seat) || Math.Abs(seat) > 99) return true;
                cars.Heard(new CarsTold
                {
                    cars = d["cars"].Text, seat = (int)seat, t = d["t"].Number,
                    // A row with anything but numbers in it is no row.
                    at = d["at"].Items.Where(a => a.IsList && a.Items.All(v => v.IsNumber)).Select(a => a.Items.Select(v => v.Number).ToArray()).ToArray(),
                });
                return true;
            }
            return d["limp"]?.IsText == true && (falls == null || falls.Heard(Sim.Json.Read(d.ToString())));
        }
    }
}
