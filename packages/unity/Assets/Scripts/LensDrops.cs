using System;

namespace PaidLeave
{
    public sealed class LensDrops
    {
        public readonly float[] Data = new float[24];
        public LensDrops() => Reset();

        public void Reset()
        {
            for (int i = 3; i < Data.Length; i += 4) Data[i] = -1;
        }

        static double Sample(uint seed, int i)
        {
            unchecked
            {
                uint h = seed ^ ((uint)(i+1)*0x9e3779b1u);
                h = (h ^ (h >> 16))*0x85ebca6bu;
                h = (h ^ (h >> 13))*0xc2b2ae35u;
                return (h ^ (h >> 16))/4294967296d;
            }
        }

        public int Hit(double distance, uint seed, double amount)
        {
            if (amount <= 0 || distance > 1.5) return 0;
            int count = Math.Max(1,(int)Math.Floor((2+2*(1-distance/1.5))*Math.Min(1,amount)+.5));
            for (int k = 0; k < count; k++)
            {
                int slot = 0;
                float oldest = float.NegativeInfinity;
                for (int i = 0; i < Data.Length; i += 4)
                {
                    float age = Data[i+3], rank = age < 0 ? float.PositiveInfinity : age;
                    if (rank > oldest) { oldest = rank; slot = i; }
                }
                Data[slot] = (float)(.12+Sample(seed,3*k)*.76);
                Data[slot+1] = (float)(.3+Sample(seed,3*k+1)*.6);
                Data[slot+2] = (float)(.012+Sample(seed,3*k+2)*.016);
                Data[slot+3] = 0;
            }
            return count;
        }

        public void Update(double dt)
        {
            for (int i = 3; i < Data.Length; i += 4)
                if (Data[i] >= 0) Data[i] = Data[i]+dt >= 9 ? -1 : (float)(Data[i]+dt);
        }
    }
}
