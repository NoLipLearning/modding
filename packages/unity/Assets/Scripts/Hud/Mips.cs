using System;

namespace PaidLeave
{
    /// The smaller and smaller copies of a picture that a graphics card uses from further away, all in one row as Unity wants them. Made beside
    /// the game by whoever painted it: left to Unity it holds the game up, and a street full of faces is painted again all the time.
    public static class Mips
    {
        static readonly ushort[] light = new ushort[256];
        static readonly byte[] screen = new byte[65536];
        static Mips()
        {
            for (var i = 0; i < 256; i++)
            {
                var c = i / 255.0;
                light[i] = (ushort)Math.Round(65535 * (c <= 0.04045 ? c / 12.92 : Math.Pow((c + 0.055) / 1.055, 2.4)));
            }
            for (var i = 0; i < 65536; i++)
            {
                var c = i / 65535.0;
                screen[i] = (byte)Math.Round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.Pow(c, 1 / 2.4) - 0.055));
            }
        }

        /// How many bytes a picture has with all its copies, down to one dot.
        public static int Size(int w, int h)
        {
            var n = w * h * 4;
            while (w > 1 || h > 1) { (w, h) = (Math.Max(1, w / 2), Math.Max(1, h / 2)); n += w * h * 4; }
            return n;
        }

        /// The picture itself is at the front of `all`. `srgb`: its colours are mixed as light, as a graphics card does it.
        public static void Fill(byte[] all, int w, int h, bool srgb)
        {
            int from = 0, to = w * h * 4;
            while (w > 1 || h > 1)
            {
                int nw = Math.Max(1, w / 2), nh = Math.Max(1, h / 2), right = w > 1 ? 4 : 0, down = h > 1 ? w * 4 : 0;
                for (var y = 0; y < nh; y++)
                {
                    var a = from + y * 2 * w * 4 * (h > 1 ? 1 : 0);
                    var b = to + y * nw * 4;
                    for (var x = 0; x < nw; x++, a += 8, b += 4)
                    {
                        int r = a + right, d = a + down, e = d + right;
                        for (var c = 0; c < 3; c++)
                            all[b + c] = srgb ? screen[(light[all[a + c]] + light[all[r + c]] + light[all[d + c]] + light[all[e + c]] + 2) >> 2]
                                : (byte)((all[a + c] + all[r + c] + all[d + c] + all[e + c] + 2) >> 2);
                        all[b + 3] = (byte)((all[a + 3] + all[r + 3] + all[d + 3] + all[e + 3] + 2) >> 2);
                    }
                }
                from = to;
                (w, h) = (nw, nh);
                to += w * h * 4;
            }
        }
    }
}
