// The following is adapted from fdlibm (http://www.netlib.org/fdlibm).
//
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunSoft, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
//
// The original source code covered by the above license above has been
// modified significantly by Google Inc.
// Copyright 2016 the V8 project authors. All rights reserved.

// C# adaptation of Node v24.24.0 deps/v8/src/base/ieee754.cc. The licence is in packages/native-sim/V8-LICENSE.txt.
using System;

namespace PaidLeave.Sim
{
/// <summary>Sines, roots and powers that give the same last digit on every computer, and as the browser game.</summary>
public static partial class V8
{
    private static readonly int[] two_over_pi = {
      0xA2F983, 0x6E4E44, 0x1529FC, 0x2757D1, 0xF534DD, 0xC0DB62, 0x95993C,
      0x439041, 0xFE5163, 0xABDEBB, 0xC561B7, 0x246E3A, 0x424DD2, 0xE00649,
      0x2EEA09, 0xD1921C, 0xFE1DEB, 0x1CB129, 0xA73EE8, 0x8235F5, 0x2EBB44,
      0x84E99C, 0x7026B4, 0x5F7E41, 0x3991D6, 0x398353, 0x39F49C, 0x845F8B,
      0xBDF928, 0x3B1FF8, 0x97FFDE, 0x05980F, 0xEF2F11, 0x8B5A0A, 0x6D1F6D,
      0x367ECF, 0x27CB09, 0xB74F46, 0x3F669E, 0x5FEA2D, 0x7527BA, 0xC7EBE5,
      0xF17B3D, 0x0739F7, 0x8A5292, 0xEA6BFB, 0x5FB11F, 0x8D5D08, 0x560330,
      0x46FC7B, 0x6BABF0, 0xCFBC20, 0x9AF436, 0x1DA9E3, 0x91615E, 0xE61B08,
      0x659985, 0x5F14A0, 0x68408D, 0xFFD880, 0x4D7327, 0x310606, 0x1556CA,
      0x73A8C9, 0x60E27B, 0xC08C6B,
  };
    private static readonly int[] npio2_hw = {
      0x3FF921FB, 0x400921FB, 0x4012D97C, 0x401921FB, 0x401F6A7A, 0x4022D97C,
      0x4025FDBB, 0x402921FB, 0x402C463A, 0x402F6A7A, 0x4031475C, 0x4032D97C,
      0x40346B9C, 0x4035FDBB, 0x40378FDB, 0x403921FB, 0x403AB41B, 0x403C463A,
      0x403DD85A, 0x403F6A7A, 0x40407E4C, 0x4041475C, 0x4042106C, 0x4042D97C,
      0x4043A28C, 0x40446B9C, 0x404534AC, 0x4045FDBB, 0x4046C6CB, 0x40478FDB,
      0x404858EB, 0x404921FB,
  };
    private static readonly int[] init_jk = { 2, 3, 4, 6 };
    private static readonly double[] PIo2 = {
      1.57079625129699707031e+00,
      7.54978941586159635335e-08,
      5.39030252995776476554e-15,
      3.28200341580791294123e-22,
      1.27065575308067607349e-29,
      1.22933308981111328932e-36,
      2.73370053816464559624e-44,
      2.16741683877804819444e-51,
  };
    private static readonly double[] xxx = {
      3.33333333333334091986e-01,
      1.33333333333201242699e-01,
      5.39682539762260521377e-02,
      2.18694882948595424599e-02,
      8.86323982359930005737e-03,
      3.59207910759131235356e-03,
      1.45620945432529025516e-03,
      5.88041240820264096874e-04,
      2.46463134818469906812e-04,
      7.81794442939557092300e-05,
      7.14072491382608190305e-05,
      -1.85586374855275456654e-05,
      2.59073051863633712884e-05,
       1.00000000000000000000e+00,
       7.85398163397448278999e-01,
       3.06161699786838301793e-17
  };
    private static readonly double[] atanhi = {
      4.63647609000806093515e-01,
      7.85398163397448278999e-01,
      9.82793723247329054082e-01,
      1.57079632679489655800e+00,
  };
    private static readonly double[] atanlo = {
      2.26987774529616870924e-17,
      3.06161699786838301793e-17,
      1.39033110312309984516e-17,
      6.12323399573676603587e-17,
  };
    private static readonly double[] aT = {
      3.33333333333329318027e-01,
      -1.99999999998764832476e-01,
      1.42857142725034663711e-01,
      -1.11111104054623557880e-01,
      9.09088713343650656196e-02,
      -7.69187620504482999495e-02,
      6.66107313738753120669e-02,
      -5.83357013379057348645e-02,
      4.97687799461593236017e-02,
      -3.65315727442169155270e-02,
      1.62858201153657823623e-02,
  };
    private static readonly double[] halF = { 0.5, -0.5 };
    private static readonly double[] ln2HI = {6.93147180369123816490e-01,
                  -6.93147180369123816490e-01};
    private static readonly double[] ln2LO = {1.90821492927058770002e-10,
                  -1.90821492927058770002e-10};
    static int HIGH(double x) => (int)(BitConverter.DoubleToInt64Bits(x) >> 32);
    static int LOW(double x) => (int)BitConverter.DoubleToInt64Bits(x);
    static double Words(int hi, int lo) => BitConverter.Int64BitsToDouble(((long)hi << 32) | (uint)lo);
    private static int __ieee754_rem_pio2(double x, Span<double> y)
    {


        double
            zero = 0.00000000000000000000e+00,
            half = 5.00000000000000000000e-01,
            two24 = 1.67772160000000000000e+07,
            invpio2 = 6.36619772367581382433e-01,
            pio2_1 = 1.57079632673412561417e+00,
            pio2_1t = 6.07710050650619224932e-11,
            pio2_2 = 6.07710050630396597660e-11,
            pio2_2t = 2.02226624879595063154e-21,
            pio2_3 = 2.02226624871116645580e-21,
            pio2_3t = 8.47842766036889956997e-32;
        double z, w, t, r, fn;
        Span<double> tx = stackalloc double[3];
        int e0, i, j, nx, n, ix, hx;
        int low;
        z = 0;
        hx = HIGH(x);
        ix = hx & 0x7FFFFFFF;
        if (ix <= 0x3FE921FB)
        {
            y[0] = x;
            y[1] = 0;
            return 0;
        }
        if (ix < 0x4002D97C)
        {
            if (hx > 0)
            {
                z = x - pio2_1;
                if (ix != 0x3FF921FB)
                {
                    y[0] = z - pio2_1t;
                    y[1] = (z - y[0]) - pio2_1t;
                }
                else
                {
                    z -= pio2_2;
                    y[0] = z - pio2_2t;
                    y[1] = (z - y[0]) - pio2_2t;
                }
                return 1;
            }
            else
            {
                z = x + pio2_1;
                if (ix != 0x3FF921FB)
                {
                    y[0] = z + pio2_1t;
                    y[1] = (z - y[0]) + pio2_1t;
                }
                else
                {
                    z += pio2_2;
                    y[0] = z + pio2_2t;
                    y[1] = (z - y[0]) + pio2_2t;
                }
                return -1;
            }
        }
        if (ix <= 0x413921FB)
        {
            t = Math.Abs(x);
            n = (int)(t * invpio2 + half);
            fn = (double)(n);
            r = t - fn * pio2_1;
            w = fn * pio2_1t;
            if (n < 32 && ix != npio2_hw[n - 1])
            {
                y[0] = r - w;
            }
            else
            {
                int high;
                j = ix >> 20;
                y[0] = r - w;
                high = HIGH(y[0]);
                i = j - ((high >> 20) & 0x7FF);
                if (i > 16)
                {
                    t = r;
                    w = fn * pio2_2;
                    r = t - w;
                    w = fn * pio2_2t - ((t - r) - w);
                    y[0] = r - w;
                    high = HIGH(y[0]);
                    i = j - ((high >> 20) & 0x7FF);
                    if (i > 49)
                    {
                        t = r;
                        w = fn * pio2_3;
                        r = t - w;
                        w = fn * pio2_3t - ((t - r) - w);
                        y[0] = r - w;
                    }
                }
            }
            y[1] = (r - y[0]) - w;
            if (hx < 0)
            {
                y[0] = -y[0];
                y[1] = -y[1];
                return -n;
            }
            else
            {
                return n;
            }
        }
        if (ix >= 0x7FF00000)
        {
            y[0] = y[1] = x - x;
            return 0;
        }
        low = LOW(x);
        e0 = (ix >> 20) - 1046;
        z = Words(ix - (e0 << 20), low);
        for (i = 0; i < 2; i++)
        {
            tx[i] = (double)((int)(z));
            z = (z - tx[i]) * two24;
        }
        tx[2] = z;
        nx = 3;
        while (tx[nx - 1] == zero) nx--;
        n = __kernel_rem_pio2(tx, y, e0, nx, 2, two_over_pi);
        if (hx < 0)
        {
            y[0] = -y[0];
            y[1] = -y[1];
            return -n;
        }
        return n;
    }
    private static double __kernel_cos(double x, double y)
    {
        double
            one = 1.00000000000000000000e+00,
            C1 = 4.16666666666666019037e-02,
            C2 = -1.38888888888741095749e-03,
            C3 = 2.48015872894767294178e-05,
            C4 = -2.75573143513906633035e-07,
            C5 = 2.08757232129817482790e-09,
            C6 = -1.13596475577881948265e-11;
        double a, iz, z, r, qx;
        int ix;
        ix = HIGH(x);
        ix &= 0x7FFFFFFF;
        if (ix < 0x3E400000)
        {
            if ((int)(x) == 0) return one;
        }
        z = x * x;
        r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
        if (ix < 0x3FD33333)
        {
            return one - (0.5 * z - (z * r - x * y));
        }
        else
        {
            if (ix > 0x3FE90000)
            {
                qx = 0.28125;
            }
            else
            {
                qx = Words(ix - 0x00200000, 0);
            }
            iz = 0.5 * z - qx;
            a = one - qx;
            return a - (iz - (z * r - x * y));
        }
    }
    private static int __kernel_rem_pio2(Span<double> x, Span<double> y, int e0, int nx, int prec,
                          int[] ipio2)
    {


        double
            zero = 0.0,
            one = 1.0,
            two24 = 1.67772160000000000000e+07,
            twon24 = 5.96046447753906250000e-08;
        int jz, jx, jv, jp, jk, carry, n, i, j, k, m, q0, ih;
        double z, fw; Span<int> iq = stackalloc int[20]; Span<double> f = stackalloc double[20], fq = stackalloc double[20], q = stackalloc double[20];
        jk = init_jk[prec];
        jp = jk;
        jx = nx - 1;
        jv = (e0 - 3) / 24;
        if (jv < 0) jv = 0;
        q0 = e0 - 24 * (jv + 1);
        j = jv - jx;
        m = jx + jk;
        for (i = 0; i <= m; i++, j++)
        {
            f[i] = (j < 0) ? zero : (double)(ipio2[j]);
        }
        for (i = 0; i <= jk; i++)
        {
            for (j = 0, fw = 0.0; j <= jx; j++) fw += x[j] * f[jx + i - j];
            q[i] = fw;
        }
        jz = jk;
    recompute:
        for (i = 0, j = jz, z = q[jz]; j > 0; i++, j--)
        {
            fw = (double)((int)(twon24 * z));
            iq[i] = (int)(z - two24 * fw);
            z = q[j - 1] + fw;
        }
        z = ScaleB(z, q0);
        z -= 8.0 * Math.Floor(z * 0.125);
        n = (int)(z);
        z -= (double)(n);
        ih = 0;
        if (q0 > 0)
        {
            i = (iq[jz - 1] >> (24 - q0));
            n += i;
            iq[jz - 1] -= i << (24 - q0);
            ih = iq[jz - 1] >> (23 - q0);
        }
        else if (q0 == 0)
        {
            ih = iq[jz - 1] >> 23;
        }
        else if (z >= 0.5)
        {
            ih = 2;
        }
        if (ih > 0)
        {
            n += 1;
            carry = 0;
            for (i = 0; i < jz; i++)
            {
                j = iq[i];
                if (carry == 0)
                {
                    if (j != 0)
                    {
                        carry = 1;
                        iq[i] = 0x1000000 - j;
                    }
                }
                else
                {
                    iq[i] = 0xFFFFFF - j;
                }
            }
            if (q0 > 0)
            {
                switch (q0)
                {
                    case 1:
                        iq[jz - 1] &= 0x7FFFFF;
                        break;
                    case 2:
                        iq[jz - 1] &= 0x3FFFFF;
                        break;
                }
            }
            if (ih == 2)
            {
                z = one - z;
                if (carry != 0) z -= ScaleB(one, q0);
            }
        }
        if (z == zero)
        {
            j = 0;
            for (i = jz - 1; i >= jk; i--) j |= iq[i];
            if (j == 0)
            {
                for (k = 1; jk >= k && iq[jk - k] == 0; k++)
                {
                }
                for (i = jz + 1; i <= jz + k; i++)
                {
                    f[jx + i] = ipio2[jv + i];
                    for (j = 0, fw = 0.0; j <= jx; j++) fw += x[j] * f[jx + i - j];
                    q[i] = fw;
                }
                jz += k;
                goto recompute;
            }
        }
        if (z == 0.0)
        {
            jz -= 1;
            q0 -= 24;
            while (iq[jz] == 0)
            {
                jz--;
                q0 -= 24;
            }
        }
        else
        {
            z = ScaleB(z, -q0);
            if (z >= two24)
            {
                fw = (double)((int)(twon24 * z));
                iq[jz] = (int)(z - two24 * fw);
                jz += 1;
                q0 += 24;
                iq[jz] = (int)(fw);
            }
            else
            {
                iq[jz] = (int)(z);
            }
        }
        fw = ScaleB(one, q0);
        for (i = jz; i >= 0; i--)
        {
            q[i] = fw * iq[i];
            fw *= twon24;
        }
        for (i = jz; i >= 0; i--)
        {
            for (fw = 0.0, k = 0; k <= jp && k <= jz - i; k++) fw += PIo2[k] * q[i + k];
            fq[jz - i] = fw;
        }
        switch (prec)
        {
            case 0:
                fw = 0.0;
                for (i = jz; i >= 0; i--) fw += fq[i];
                y[0] = (ih == 0) ? fw : -fw;
                break;
            case 1:
            case 2:
                fw = 0.0;
                for (i = jz; i >= 0; i--) fw += fq[i];
                y[0] = (ih == 0) ? fw : -fw;
                fw = fq[0] - fw;
                for (i = 1; i <= jz; i++) fw += fq[i];
                y[1] = (ih == 0) ? fw : -fw;
                break;
            case 3:
                for (i = jz; i > 0; i--)
                {
                    fw = fq[i - 1] + fq[i];
                    fq[i] += fq[i - 1] - fw;
                    fq[i - 1] = fw;
                }
                for (i = jz; i > 1; i--)
                {
                    fw = fq[i - 1] + fq[i];
                    fq[i] += fq[i - 1] - fw;
                    fq[i - 1] = fw;
                }
                for (fw = 0.0, i = jz; i >= 2; i--) fw += fq[i];
                if (ih == 0)
                {
                    y[0] = fq[0];
                    y[1] = fq[1];
                    y[2] = fw;
                }
                else
                {
                    y[0] = -fq[0];
                    y[1] = -fq[1];
                    y[2] = -fw;
                }
                break;
        }
        return n & 7;
    }
    private static double __kernel_sin(double x, double y, int iy)
    {
        double
            half = 5.00000000000000000000e-01,
            S1 = -1.66666666666666324348e-01,
            S2 = 8.33333333332248946124e-03,
            S3 = -1.98412698298579493134e-04,
            S4 = 2.75573137070700676789e-06,
            S5 = -2.50507602534068634195e-08,
            S6 = 1.58969099521155010221e-10;
        double z, r, v;
        int ix;
        ix = HIGH(x);
        ix &= 0x7FFFFFFF;
        if (ix < 0x3E400000)
        {
            if ((int)(x) == 0) return x;
        }
        z = x * x;
        v = z * x;
        r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
        if (iy == 0)
        {
            return x + v * (S1 + z * r);
        }
        else
        {
            return x - ((z * (half * y - v * r) - y) - v * S1);
        }
    }
    private static double __kernel_tan(double x, double y, int iy)
    {
        double one = 1, pio4 = Math.PI / 4, pio4lo = 3.06161699786838301793e-17;
        double z, r, v, w, s;
        int ix, hx;
        hx = HIGH(x);
        ix = hx & 0x7FFFFFFF;
        if (ix < 0x3E300000)
        {
            if ((int)(x) == 0)
            {
                int low;
                low = LOW(x);
                if (((ix | low) | (iy + 1)) == 0)
                {
                    return one / Math.Abs(x);
                }
                else
                {
                    if (iy == 1)
                    {
                        return x;
                    }
                    else
                    {
                        double a, t;
                        z = w = x + y;
                        z = Words(HIGH(z), 0);
                        v = y - (z - x);
                        t = a = -one / w;
                        t = Words(HIGH(t), 0);
                        s = one + t * z;
                        return t + a * (s + t * v);
                    }
                }
            }
        }
        if (ix >= 0x3FE59428)
        {
            if (hx < 0)
            {
                x = -x;
                y = -y;
            }
            z = pio4 - x;
            w = pio4lo - y;
            x = z + w;
            y = 0.0;
        }
        z = x * x;
        w = z * z;
        r = xxx[1] + w * (xxx[3] + w * (xxx[5] + w * (xxx[7] + w * (xxx[9] + w * xxx[11]))));
        v = z *
            (xxx[2] + w * (xxx[4] + w * (xxx[6] + w * (xxx[8] + w * (xxx[10] + w * xxx[12])))));
        s = z * x;
        r = y + z * (s * (r + v) + y);
        r += xxx[0] * s;
        w = x + r;
        if (ix >= 0x3FE59428)
        {
            v = iy;
            return (1 - ((hx >> 30) & 2)) * (v - 2.0 * (x - (w * w / (w + v) - r)));
        }
        if (iy == 1)
        {
            return w;
        }
        else
        {
            double a, t;
            z = w;
            z = Words(HIGH(z), 0);
            v = r - (z - x);
            t = a = -1.0 / w;
            t = Words(HIGH(t), 0);
            s = 1.0 + t * z;
            return t + a * (s + t * v);
        }
    }
    public static double Atan(double x)
    {



        double one = 1.0, huge = 1.0e300;
        double w, s1, s2, z;
        int ix, hx, id;
        hx = HIGH(x);
        ix = hx & 0x7FFFFFFF;
        if (ix >= 0x44100000)
        {
            int low;
            low = LOW(x);
            if (ix > 0x7FF00000 || (ix == 0x7FF00000 && (low != 0)))
                return x + x;
            if (hx > 0)
                return atanhi[3] + atanlo[3];
            else
                return -atanhi[3] - atanlo[3];
        }
        if (ix < 0x3FDC0000)
        {
            if (ix < 0x3E400000)
            {
                if (huge + x > one) return x;
            }
            id = -1;
        }
        else
        {
            x = Math.Abs(x);
            if (ix < 0x3FF30000)
            {
                if (ix < 0x3FE60000)
                {
                    id = 0;
                    x = (2.0 * x - one) / (2.0 + x);
                }
                else
                {
                    id = 1;
                    x = (x - one) / (x + one);
                }
            }
            else
            {
                if (ix < 0x40038000)
                {
                    id = 2;
                    x = (x - 1.5) / (one + 1.5 * x);
                }
                else
                {
                    id = 3;
                    x = -1.0 / x;
                }
            }
        }
        z = x * x;
        w = z * z;
        s1 = z * (aT[0] +
                  w * (aT[2] + w * (aT[4] + w * (aT[6] + w * (aT[8] + w * aT[10])))));
        s2 = w * (aT[1] + w * (aT[3] + w * (aT[5] + w * (aT[7] + w * aT[9]))));
        if (id < 0)
        {
            return x - x * (s1 + s2);
        }
        else
        {
            z = atanhi[id] - ((x * (s1 + s2) - atanlo[id]) - x);
            return (hx < 0) ? -z : z;
        }
    }
    public static double Atan2(double y, double x)
    {
        double tiny = 1.0e-300;
        double
            zero = 0.0,
            pi_o_4 = 7.8539816339744827900E-01,
            pi_o_2 = 1.5707963267948965580E+00,
            pi = 3.1415926535897931160E+00;
        double pi_lo =
            1.2246467991473531772E-16;
        double z;
        int k, m, hx, hy, ix, iy;
        int lx, ly;
        hx = HIGH(x); lx = LOW(x);
        ix = hx & 0x7FFFFFFF;
        hy = HIGH(y); ly = LOW(y);
        iy = hy & 0x7FFFFFFF;
        if (((ix | ((lx | -(lx)) >> 31)) > 0x7FF00000) ||
            ((iy | ((ly | -(ly)) >> 31)) > 0x7FF00000))
        {
            return x + y;
        }
        if (((hx - 0x3FF00000) | lx) == 0)
        {
            return Atan(y);
        }
        m = ((hy >> 31) & 1) | ((hx >> 30) & 2);
        if ((iy | ly) == 0)
        {
            switch (m)
            {
                case 0:
                case 1:
                    return y;
                case 2:
                    return pi + tiny;
                case 3:
                    return -pi - tiny;
            }
        }
        if ((ix | lx) == 0) return (hy < 0) ? -pi_o_2 - tiny : pi_o_2 + tiny;
        if (ix == 0x7FF00000)
        {
            if (iy == 0x7FF00000)
            {
                switch (m)
                {
                    case 0:
                        return pi_o_4 + tiny;
                    case 1:
                        return -pi_o_4 - tiny;
                    case 2:
                        return 3.0 * pi_o_4 + tiny;
                    case 3:
                        return -3.0 * pi_o_4 - tiny;
                }
            }
            else
            {
                switch (m)
                {
                    case 0:
                        return zero;
                    case 1:
                        return -zero;
                    case 2:
                        return pi + tiny;
                    case 3:
                        return -pi - tiny;
                }
            }
        }
        if (iy == 0x7FF00000) return (hy < 0) ? -pi_o_2 - tiny : pi_o_2 + tiny;
        k = (iy - ix) >> 20;
        if (k > 60)
        {
            z = pi_o_2 + 0.5 * pi_lo;
            m &= 1;
        }
        else if (hx < 0 && k < -60)
        {
            z = 0.0;
        }
        else
        {
            z = Atan(Math.Abs(y / x));
        }
        switch (m)
        {
            case 0:
                return z;
            case 1:
                return -z;
            case 2:
                return pi - (z - pi_lo);
            default:
                return (z - pi_lo) - pi;
        }
    }
    /// The everyday part of __ieee754_rem_pio2 (up to 16 turns or so), step for step the same but without a list for its two answers: turning
    /// angles into directions is asked thousands of times a step. False: ask the long one.
    static bool Near_pio2(double x, int hx, int ix, out int n, out double y0, out double y1)
    {
        const double half = 0.5, invpio2 = 6.36619772367581382433e-01, pio2_1 = 1.57079632673412561417e+00, pio2_1t = 6.07710050650619224932e-11;
        n = 0; y0 = y1 = 0;
        if (ix > 0x413921FB) return false;
        if (ix < 0x4002D97C)
        {
            if (ix == 0x3FF921FB) return false;
            if (hx > 0)
            {
                var z = x - pio2_1;
                y0 = z - pio2_1t;
                y1 = (z - y0) - pio2_1t;
                n = 1;
            }
            else
            {
                var z = x + pio2_1;
                y0 = z + pio2_1t;
                y1 = (z - y0) + pio2_1t;
                n = -1;
            }
            return true;
        }
        var t = Math.Abs(x);
        n = (int)(t * invpio2 + half);
        if (n >= 32 || ix == npio2_hw[n - 1]) return false;
        double fn = n;
        var r = t - fn * pio2_1;
        var w = fn * pio2_1t;
        y0 = r - w;
        y1 = (r - y0) - w;
        if (hx < 0) { y0 = -y0; y1 = -y1; n = -n; }
        return true;
    }
    public static double Cos(double x)
    {
        var hx = HIGH(x);
        var ix = hx & 0x7FFFFFFF;
        if (ix <= 0x3FE921FB) return __kernel_cos(x, 0.0);
        if (!Near_pio2(x, hx, ix, out var n, out var a, out var b)) return FarCos(x);
        switch (n & 3)
        {
            case 0: return __kernel_cos(a, b);
            case 1: return -__kernel_sin(a, b, 1);
            case 2: return -__kernel_cos(a, b);
            default: return __kernel_sin(a, b, 1);
        }
    }
    static double FarCos(double x)
    {
        Span<double> y = stackalloc double[2]; double z = 0.0;
        int n, ix;
        ix = HIGH(x);
        ix &= 0x7FFFFFFF;
        if (ix <= 0x3FE921FB)
        {
            return __kernel_cos(x, z);
        }
        else if (ix >= 0x7FF00000)
        {
            return x - x;
        }
        else
        {
            n = __ieee754_rem_pio2(x, y);
            switch (n & 3)
            {
                case 0:
                    return __kernel_cos(y[0], y[1]);
                case 1:
                    return -__kernel_sin(y[0], y[1], 1);
                case 2:
                    return -__kernel_cos(y[0], y[1]);
                default:
                    return __kernel_sin(y[0], y[1], 1);
            }
        }
    }
    public static double Exp(double x)
    {
        double
            one = 1.0; double
            o_threshold = 7.09782712893383973096e+02,
            u_threshold = -7.45133219101941108420e+02;
        double invln2 = 1.44269504088896338700e+00,
      P1 = 1.66666666666666019037e-01,
      P2 = -2.77777777770155933842e-03,
      P3 = 6.61375632143793436117e-05,
      P4 = -1.65339022054652515390e-06,
      P5 = 4.13813679705723846039e-08,
      E = 2.718281828459045;
        double
            huge = 1.0e+300,
            twom1000 = 9.33263618503218878990e-302,
            two1023 = 8.988465674311579539e307;
        double y, hi = 0.0, lo = 0.0, c, t, twopk;
        int k = 0, xsb;
        int hx;
        hx = HIGH(x);
        xsb = (hx >> 31) & 1;
        hx &= 0x7FFFFFFF;
        if (hx >= 0x40862E42)
        {
            if (hx >= 0x7FF00000)
            {
                int lx;
                lx = LOW(x);
                if (((hx & 0xFFFFF) | lx) != 0)
                    return x + x;
                else
                    return (xsb == 0) ? x : 0.0;
            }
            if (x > o_threshold) return huge * huge;
            if (x < u_threshold) return twom1000 * twom1000;
        }
        if (hx > 0x3FD62E42)
        {
            if (hx < 0x3FF0A2B2)
            {
                if (x == 1.0) return E;
                hi = x - ln2HI[xsb];
                lo = ln2LO[xsb];
                k = 1 - xsb - xsb;
            }
            else
            {
                k = (int)(invln2 * x + halF[xsb]);
                t = k;
                hi = x - t * ln2HI[0];
                lo = t * ln2LO[0];
            }
            x = hi - lo;
        }
        else if (hx < 0x3E300000)
        {
            if (huge + x > one) return one + x;
        }
        else
        {
            k = 0;
        }
        t = x * x;
        if (k >= -1021)
        {
            twopk = Words(
                0x3FF00000 + (int)((int)(k) << 20), 0);
        }
        else
        {
            twopk = Words(0x3FF00000 + ((int)(k + 1000) << 20),
                         0);
        }
        c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
        if (k == 0)
        {
            return one - ((x * c) / (c - 2.0) - x);
        }
        else
        {
            y = one - ((lo - (x * c) / (2.0 - c)) - hi);
        }
        if (k >= -1021)
        {
            if (k == 1024) return y * 2.0 * two1023;
            return y * twopk;
        }
        else
        {
            return y * twopk * twom1000;
        }
    }
    public static double Sin(double x)
    {
        var hx = HIGH(x);
        var ix = hx & 0x7FFFFFFF;
        if (ix <= 0x3FE921FB) return __kernel_sin(x, 0.0, 0);
        if (!Near_pio2(x, hx, ix, out var n, out var a, out var b)) return FarSin(x);
        switch (n & 3)
        {
            case 0: return __kernel_sin(a, b, 1);
            case 1: return __kernel_cos(a, b);
            case 2: return -__kernel_sin(a, b, 1);
            default: return -__kernel_cos(a, b);
        }
    }
    static double FarSin(double x)
    {
        Span<double> y = stackalloc double[2]; double z = 0.0;
        int n, ix;
        ix = HIGH(x);
        ix &= 0x7FFFFFFF;
        if (ix <= 0x3FE921FB)
        {
            return __kernel_sin(x, z, 0);
        }
        else if (ix >= 0x7FF00000)
        {
            return x - x;
        }
        else
        {
            n = __ieee754_rem_pio2(x, y);
            switch (n & 3)
            {
                case 0:
                    return __kernel_sin(y[0], y[1], 1);
                case 1:
                    return __kernel_cos(y[0], y[1]);
                case 2:
                    return -__kernel_sin(y[0], y[1], 1);
                default:
                    return -__kernel_cos(y[0], y[1]);
            }
        }
    }
    public static double Tan(double x)
    {
        Span<double> y = stackalloc double[2]; double z = 0.0;
        int n, ix;
        ix = HIGH(x);
        ix &= 0x7FFFFFFF;
        if (ix <= 0x3FE921FB)
        {
            return __kernel_tan(x, z, 1);
        }
        else if (ix >= 0x7FF00000)
        {
            return x - x;
        }
        else
        {
            n = __ieee754_rem_pio2(x, y);
            return __kernel_tan(y[0], y[1], 1 - ((n & 1) << 1));
        }
    }

    public static double Acos(double x)
    {
        double
            one = 1.00000000000000000000e+00,     /* 0x3FF00000, 0x00000000 */
            pi = 3.14159265358979311600e+00,      /* 0x400921FB, 0x54442D18 */
            pio2_hi = 1.57079632679489655800e+00, /* 0x3FF921FB, 0x54442D18 */
            pio2_lo = 6.12323399573676603587e-17, /* 0x3C91A626, 0x33145C07 */
            pS0 = 1.66666666666666657415e-01,     /* 0x3FC55555, 0x55555555 */
            pS1 = -3.25565818622400915405e-01,    /* 0xBFD4D612, 0x03EB6F7D */
            pS2 = 2.01212532134862925881e-01,     /* 0x3FC9C155, 0x0E884455 */
            pS3 = -4.00555345006794114027e-02,    /* 0xBFA48228, 0xB5688F3B */
            pS4 = 7.91534994289814532176e-04,     /* 0x3F49EFE0, 0x7501B288 */
            pS5 = 3.47933107596021167570e-05,     /* 0x3F023DE1, 0x0DFDF709 */
            qS1 = -2.40339491173441421878e+00,    /* 0xC0033A27, 0x1C8A2D4B */
            qS2 = 2.02094576023350569471e+00,     /* 0x40002AE5, 0x9C598AC8 */
            qS3 = -6.88283971605453293030e-01,    /* 0xBFE6066C, 0x1B8D0159 */
            qS4 = 7.70381505559019352791e-02;     /* 0x3FB3B8C5, 0xB12E9282 */

        double z, p, q, r, w, s, c, df;
        int hx, ix;
        hx = HIGH(x);
        ix = hx & 0x7FFFFFFF;
        if (ix >= 0x3FF00000)
        { /* |x| >= 1 */
            int lx;
            lx = LOW(x);
            if (((ix - 0x3FF00000) | lx) == 0)
            { /* |x|==1 */
                if (hx > 0)
                    return 0.0; /* Acos(1) = 0  */
                else
                    return pi + 2.0 * pio2_lo; /* Acos(-1)= pi */
            }
            return double.NaN;  // Acos(|x|>1) is NaN
        }
        if (ix < 0x3FE00000)
        {                            /* |x| < 0.5 */
            if (ix <= 0x3C600000) return pio2_hi + pio2_lo; /*if|x|<2**-57*/
            z = x * x;
            p = z * (pS0 + z * (pS1 + z * (pS2 + z * (pS3 + z * (pS4 + z * pS5)))));
            q = one + z * (qS1 + z * (qS2 + z * (qS3 + z * qS4)));
            r = p / q;
            return pio2_hi - (x - (pio2_lo - x * r));
        }
        else if (hx < 0)
        { /* x < -0.5 */
            z = (one + x) * 0.5;
            p = z * (pS0 + z * (pS1 + z * (pS2 + z * (pS3 + z * (pS4 + z * pS5)))));
            q = one + z * (qS1 + z * (qS2 + z * (qS3 + z * qS4)));
            s = Math.Sqrt(z);
            r = p / q;
            w = r * s - pio2_lo;
            return pi - 2.0 * (s + w);
        }
        else
        { /* x > 0.5 */
            z = (one - x) * 0.5;
            s = Math.Sqrt(z);
            df = s;
            df = Words(HIGH(df), 0);
            c = (z - df * df) / (s + df);
            p = z * (pS0 + z * (pS1 + z * (pS2 + z * (pS3 + z * (pS4 + z * pS5)))));
            q = one + z * (qS1 + z * (qS2 + z * (qS3 + z * qS4)));
            r = p / q;
            w = r * s + c;
            return 2.0 * (df + w);
        }
    }

    public static double Asin(double x)
    {
        const double pio2_hi = 1.57079632679489655800e+00, pio2_lo = 6.12323399573676603587e-17,
            pio4_hi = 7.85398163397448278999e-01, pS0 = 1.66666666666666657415e-01, pS1 = -3.25565818622400915405e-01,
            pS2 = 2.01212532134862925881e-01, pS3 = -4.00555345006794114027e-02, pS4 = 7.91534994289814532176e-04,
            pS5 = 3.47933107596021167570e-05, qS1 = -2.40339491173441421878e+00, qS2 = 2.02094576023350569471e+00,
            qS3 = -6.88283971605453293030e-01, qS4 = 7.70381505559019352791e-02;
        var hx = HIGH(x);
        var ix = hx & 0x7FFFFFFF;
        if (ix >= 0x3FF00000)
        {
            if (((ix - 0x3FF00000) | LOW(x)) == 0) return x * pio2_hi + x * pio2_lo;
            return double.NaN;
        }
        double t, p, q, w;
        if (ix < 0x3FE00000)
        {
            if (ix < 0x3E400000) return x;
            t = x * x;
            p = t * (pS0 + t * (pS1 + t * (pS2 + t * (pS3 + t * (pS4 + t * pS5)))));
            q = 1 + t * (qS1 + t * (qS2 + t * (qS3 + t * qS4)));
            return x + x * (p / q);
        }
        w = 1 - Math.Abs(x);
        t = w * 0.5;
        p = t * (pS0 + t * (pS1 + t * (pS2 + t * (pS3 + t * (pS4 + t * pS5)))));
        q = 1 + t * (qS1 + t * (qS2 + t * (qS3 + t * qS4)));
        var s = Math.Sqrt(t);
        if (ix >= 0x3FEF3333)
        {
            w = p / q;
            t = pio2_hi - (2.0 * (s + s * w) - pio2_lo);
        }
        else
        {
            w = Words(HIGH(s), 0);
            var c = (t - w * w) / (s + w);
            var r = p / q;
            p = 2.0 * s * r - (pio2_lo - 2.0 * c);
            q = pio4_hi - 2.0 * w;
            t = pio4_hi - (p - q);
        }
        return hx > 0 ? t : -t;
    }

    /// <summary>x to the power y, as V8 has it: not what `Math.Pow` gives, which is also another one on Windows and Mac.</summary>
    public static double Pow(double x, double y)
    {
        if (y == 2) return x * x;
        if (y == 0) return 1;
        if (double.IsNaN(x) || double.IsNaN(y)) return double.NaN;
        if ((x == 1 || x == -1) && double.IsInfinity(y)) return double.NaN;
        if (x == 0 || double.IsInfinity(x) || double.IsInfinity(y)) return Math.Pow(x, y);
        long bx = BitConverter.DoubleToInt64Bits(x), by = BitConverter.DoubleToInt64Bits(y);
        int hx = (int)(bx >> 32), hy = (int)(by >> 32);
        uint lx = (uint)bx, ly = (uint)by;
        int ix = hx & 0x7fffffff, iy = hy & 0x7fffffff;

        // Whether y is a whole number: 0 no, 1 odd, 2 even. Only asked for a negative x.
        var whole = 0;
        if (hx < 0)
        {
            if (iy >= 0x43400000) whole = 2;
            else if (iy >= 0x3ff00000)
            {
                var k = (iy >> 20) - 0x3ff;
                if (k > 20)
                {
                    var j = ly >> (52 - k);
                    if (j << (52 - k) == ly) whole = 2 - (int)(j & 1);
                }
                else if (ly == 0)
                {
                    var j = iy >> (20 - k);
                    if (j << (20 - k) == iy) whole = 2 - (j & 1);
                }
            }
        }
        if (ly == 0)
        {
            if (iy == 0x3ff00000) return hy < 0 ? 1 / x : x;
            if (hy == 0x3fe00000 && hx >= 0) return Math.Sqrt(x);
        }
        var ax = Math.Abs(x);
        if (lx == 0 && ix == 0x3ff00000) return hx < 0 ? whole == 0 ? double.NaN : whole == 1 ? -1 : 1 : 1;
        if (hx < 0 && whole == 0) return double.NaN;
        var s = hx < 0 && whole == 1 ? -1.0 : 1.0;

        double t1, t2, t, u, v, w;
        if (iy > 0x41e00000)
        {
            if (iy > 0x43f00000)
            {
                if (ix <= 0x3fefffff) return hy < 0 ? double.PositiveInfinity : 0;
                if (ix >= 0x3ff00000) return hy > 0 ? double.PositiveInfinity : 0;
            }
            if (ix < 0x3fefffff) return hy < 0 ? s * double.PositiveInfinity : s * 0.0;
            if (ix > 0x3ff00000) return hy > 0 ? s * double.PositiveInfinity : s * 0.0;
            t = ax - 1;
            w = t * t * (0.5 - t * (0.3333333333333333333333 - t * 0.25));
            u = 1.44269502162933349609e+00 * t;
            v = t * 1.92596299112661746887e-08 - w * 1.44269504088896338700e+00;
            t1 = LowGone(u + v);
            t2 = v - (t1 - u);
        }
        else
        {
            var n = 0;
            if (ix < 0x00100000)
            {
                ax *= 9007199254740992.0;
                n -= 53;
                ix = (int)(BitConverter.DoubleToInt64Bits(ax) >> 32);
            }
            n += (ix >> 20) - 0x3ff;
            var j = ix & 0x000fffff;
            ix = j | 0x3ff00000;
            int k;
            if (j <= 0x3988E) k = 0;
            else if (j < 0xBB67A) k = 1;
            else
            {
                k = 0;
                n += 1;
                ix -= 0x00100000;
            }
            ax = WithHigh(ax, ix);
            double bp = k == 0 ? 1 : 1.5, dpH = k == 0 ? 0 : 5.84962487220764160156e-01, dpL = k == 0 ? 0 : 1.35003920212974897128e-08;
            u = ax - bp;
            v = 1 / (ax + bp);
            var ss = u * v;
            var sH = LowGone(ss);
            var tH = WithHigh(0, ((ix >> 1) | 0x20000000) + 0x00080000 + (k << 18));
            var tL = ax - (tH - bp);
            var sL = v * (u - sH * tH - sH * tL);
            var s2 = ss * ss;
            var r = s2 * s2 * (5.99999999999994648725e-01 + s2 * (4.28571428578550184252e-01 + s2 * (3.33333329818377432918e-01
                + s2 * (2.72728123808534006489e-01 + s2 * (2.30660745775561754067e-01 + s2 * 2.06975017800338417784e-01)))));
            r += sL * (sH + ss);
            s2 = sH * sH;
            tH = LowGone(3.0 + s2 + r);
            tL = r - (tH - 3.0 - s2);
            u = sH * tH;
            v = sL * tH + tL * ss;
            var pH = LowGone(u + v);
            var pL = v - (pH - u);
            var zH = 9.61796700954437255859e-01 * pH;
            var zL = -7.02846165095275826516e-09 * pH + pL * 9.61796693925975554329e-01 + dpL;
            t = n;
            t1 = LowGone(zH + zL + dpH + t);
            t2 = zL - (t1 - t - dpH - zH);
        }

        var y1 = LowGone(y);
        var p = (y - y1) * t1 + y * t2;
        var q = y1 * t1;
        var z = p + q;
        var bz = BitConverter.DoubleToInt64Bits(z);
        var jj = (int)(bz >> 32);
        var ii = (int)bz;
        if (jj >= 0x40900000)
        {
            if (((jj - 0x40900000) | ii) != 0 || p + 8.0085662595372944372e-0017 > z - q) return s * double.PositiveInfinity;
        }
        else if ((jj & 0x7fffffff) >= 0x4090cc00)
        {
            if (((jj - unchecked((int)0xc090cc00)) | ii) != 0 || p <= z - q) return s * 0.0;
        }
        var i = jj & 0x7fffffff;
        var kk = (i >> 20) - 0x3ff;
        var m = 0;
        if (i > 0x3fe00000)
        {
            m = jj + (0x00100000 >> (kk + 1));
            kk = ((m & 0x7fffffff) >> 20) - 0x3ff;
            t = WithHigh(0, m & ~(0x000fffff >> kk));
            m = ((m & 0x000fffff) | 0x00100000) >> (20 - kk);
            if (jj < 0) m = -m;
            q -= t;
        }
        t = LowGone(p + q);
        u = t * 6.93147182464599609375e-01;
        v = (p - (t - q)) * 6.93147180559945286227e-01 + t * -1.90465429995776804525e-09;
        z = u + v;
        w = v - (z - u);
        t = z * z;
        t1 = z - t * (1.66666666666666019037e-01 + t * (-2.77777777770155933842e-03 + t * (6.61375632143793436117e-05
            + t * (-1.65339022054652515390e-06 + t * 4.13813679705723846039e-08))));
        // The last bracket belongs outside the division; V8 has it inside, and so do all the numbers of the old game.
        var last = z * t1 / (t1 - 2.0 - (w + z * w));
        z = 1.0 - (last - z);
        jj = (int)(BitConverter.DoubleToInt64Bits(z) >> 32) + (m << 20);
        z = jj >> 20 <= 0 ? ScaleB(z, m) : WithHigh(z, jj);
        return s * z;
    }

    private static double LowGone(double x) => BitConverter.Int64BitsToDouble(BitConverter.DoubleToInt64Bits(x) & unchecked((long)0xffffffff00000000));

    private static double WithHigh(double x, int high) => BitConverter.Int64BitsToDouble(((long)high << 32) | (BitConverter.DoubleToInt64Bits(x) & 0xffffffffL));

    public static double Hypot(double x, double y)
    {
        x = Math.Abs(x);
        y = Math.Abs(y);
        // (Hundreds of thousands a second: with `Math.Max` and a question for each this cost a crowd of falling people dearly. What is no
        // number still comes out as none, by the division below.)
        var m = x > y ? x : y;
        if (!(m > 0 && m < double.PositiveInfinity)) return Odd(x, y, 0);
        x /= m;
        y /= m;
        return Math.Sqrt(x * x + y * y) * m;
    }

    public static double Hypot(double x, double y, double z)
    {
        x = Math.Abs(x);
        y = Math.Abs(y);
        z = Math.Abs(z);
        var m = x > y ? x : y;
        if (z > m) m = z;
        if (!(m > 0 && m < double.PositiveInfinity)) return Odd(x, y, z);
        x /= m;
        y /= m;
        z /= m;
        double a = x * x, b = y * y, c = z * z;
        var sum = a + b;
        var lost = sum - a - b;
        return Math.Sqrt(sum + (c - lost)) * m;
    }

    /// <summary>Nothing at all, something endless, or no number.</summary>
    private static double Odd(double x, double y, double z) =>
        double.IsInfinity(x) || double.IsInfinity(y) || double.IsInfinity(z) ? double.PositiveInfinity : Math.Max(x, Math.Max(y, z));

    public static double Hypot(double x) => Math.Abs(x);

    public static double HypotOf(System.Collections.Generic.List<double> all)
    {
        double m = 0;
        foreach (var x in all) m = Math.Max(m, Math.Abs(x));
        if (m == 0 || double.IsInfinity(m)) return m;
        double sum = 0, lost = 0;
        foreach (var x in all)
        {
            var n = Math.Abs(x) / m;
            var part = n * n - lost;
            var to = sum + part;
            lost = to - sum - part;
            sum = to;
        }
        return Math.Sqrt(sum) * m;
    }

    /// <summary>x times two to the n.</summary>
    private static double ScaleB(double x, int n)
    {
        if (n > 1023)
        {
            x *= 8.98846567431158E+307;
            n -= 1023;
            if (n > 1023)
            {
                x *= 8.98846567431158E+307;
                n = Math.Min(n - 1023, 1023);
            }
        }
        else if (n < -1022)
        {
            x *= 2.2250738585072014E-308 * 9007199254740992.0;
            n += 1022 - 53;
            if (n < -1022)
            {
                x *= 2.2250738585072014E-308 * 9007199254740992.0;
                n = Math.Max(n + 1022 - 53, -1022);
            }
        }
        return x * BitConverter.Int64BitsToDouble((long)(0x3ff + n) << 52);
    }
}
}
