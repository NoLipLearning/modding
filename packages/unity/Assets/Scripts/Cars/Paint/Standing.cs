using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.CarPaint
{
    /// The cars, ambulances and stretchers that stand about as part of a place: what the town asks for (`Loose`), made of the painted cars here.
    public static class Standing
    {
        /// The town draws these cars from now on.
        public static void Hook()
        {
            Loose.car = Car;
            Loose.ambulance = (into, plain) => Of(PaintedCars.Ambulance(into, plain));
            Loose.gurney = into => PaintedCars.Gurney(into);
        }

        static Town.CarView Car(CarParams p, Object3D into) => Of(PaintedCars.Car(new CarLook
        {
            color = p.color, police = p.police ?? false, headOn = p.headOn ?? false, tailOn = p.tailOn ?? false, door = p.door ?? false,
            plate = p.plate, type = p.type, was = p.was,
        }, into));

        static Town.CarView Of(CarView c)
        {
            var strips = c.strips == null ? null : new List<Object3D>(c.strips);
            return new Town.CarView
            {
                group = c.group, door = c.door, rearDoor = c.rearDoor, openCab = c.openCab, setWindow = c.setWindow,
                openBack = c.openBack == null ? (Action<double, double?>)null : (l, r) => c.openBack(l, r ?? l),
                setGlass = c.setGlass == null ? (Action<double>)null : bits => c.setGlass((int)bits),
                trunk = c.lid == null ? null : new CarViewTrunk { lid = c.lid, inside = c.inside, strips = strips },
                lightMats = c.red == null ? null : new CarViewLightMats { red = c.red, blue = c.blue },
                lamps = c.head == null ? null : new CarViewLamps { head = c.head, tail = c.tail },
            };
        }
    }
}
