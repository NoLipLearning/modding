#if UNITY_STANDALONE_WIN || UNITY_EDITOR_WIN
using System;
using System.IO;
using System.Runtime.InteropServices;

namespace PaidLeave
{
    /// Windows writes the film: Media Foundation's sink writer, spoken to without a plug-in. Every call goes through the
    /// table of functions the object has, by the number it has in Microsoft's mfobjects.h and mfreadwrite.h.
    public sealed class FilmWindows : FilmFile
    {
        [DllImport("mfplat.dll")] static extern int MFStartup(uint version, uint how);
        [DllImport("mfplat.dll")] static extern int MFShutdown();
        [DllImport("mfplat.dll")] static extern int MFCreateMediaType(out IntPtr made);
        [DllImport("mfplat.dll")] static extern int MFCreateAttributes(out IntPtr made, uint size);
        [DllImport("mfplat.dll")] static extern int MFCreateSample(out IntPtr made);
        [DllImport("mfplat.dll")] static extern int MFCreateMemoryBuffer(uint size, out IntPtr made);
        [DllImport("mfreadwrite.dll", CharSet = CharSet.Unicode)] static extern int MFCreateSinkWriterFromURL(string path, IntPtr stream, IntPtr how, out IntPtr made);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Plain(IntPtr me);
        [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int SetNumber(IntPtr me, ref Guid key, uint v);
        [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int SetLong(IntPtr me, ref Guid key, ulong v);
        [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int SetGuid(IntPtr me, ref Guid key, ref Guid v);
        [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int AddStream(IntPtr me, IntPtr type, out uint stream);
        [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int SetInput(IntPtr me, uint stream, IntPtr type, IntPtr how);
        [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Write(IntPtr me, uint stream, IntPtr sample);
        [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Time(IntPtr me, long v);
        [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Give(IntPtr me, IntPtr what);
        [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Lock(IntPtr me, out IntPtr at, out uint most, out uint now);
        [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int Length(IntPtr me, uint n);

        static T On<T>(IntPtr it, int number) => Marshal.GetDelegateForFunctionPointer<T>(Marshal.ReadIntPtr(Marshal.ReadIntPtr(it), number * IntPtr.Size));
        static void Good(int said) { if (said < 0) throw new InvalidOperationException($"Windows said {said:X8}"); }
        static void Drop(ref IntPtr it) { if (it != IntPtr.Zero) Marshal.Release(it); it = IntPtr.Zero; }

        // IMFAttributes: SetUINT32 21, SetUINT64 22, SetGUID 24.
        static void Put(IntPtr it, Guid key, uint v) => Good(On<SetNumber>(it, 21)(it, ref key, v));
        static void Put(IntPtr it, Guid key, uint high, uint low) => Good(On<SetLong>(it, 22)(it, ref key, (ulong)high << 32 | low));
        static void Put(IntPtr it, Guid key, Guid v) => Good(On<SetGuid>(it, 24)(it, ref key, ref v));

        /// The kinds of picture and sound all have the same end to their name.
        static Guid Media(uint first) => new(first, 0, 0x10, 0x80, 0, 0, 0xaa, 0, 0x38, 0x9b, 0x71);
        static uint Four(string s) => (uint)(s[0] | s[1] << 8 | s[2] << 16 | s[3] << 24);
        static readonly Guid Major = new("48eba18e-f8c9-4687-bf11-0a74c9f96a8f"), Sub = new("f7e34c9a-42e8-4714-b74b-cb29d72c35e5"),
            Bitrate = new("20332624-fb0d-4d9e-bd0d-cbf6786c102e"), Interlace = new("e2724bb8-e676-4806-b4b2-a8d6efb44ccd"),
            Size = new("1652c33d-d6b2-4012-b834-72030849a37d"), Speed = new("c459a2e8-3d2c-4e44-b132-fee5156c7bb0"),
            Square = new("c6376a1e-8d0a-4027-be45-6d9a0ad39bb6"), Stride = new("644b4e48-1e02-4516-b0eb-c01ca9d49ac6"),
            Channels = new("37e48bf5-645e-4c5b-89de-ada9e29b696a"), Samples = new("5faeeae7-0290-4c31-9e8a-c534f68d9dba"),
            Bits = new("f2deb57f-40fa-4764-aa33-ed4f2d1ff669"), Block = new("322de230-9eeb-43bd-ab7a-ff412251541d"),
            Bytes = new("1aab75c8-cfef-451c-ab95-ac034b8e1731"), Chip = new("a634a91c-822b-41b9-a494-4de4643612b0"),
            Unhurried = new("08b845d8-2b74-4afe-9d53-be16d2d5ae4f");

        IntPtr writer;
        uint pictures, sounds;
        bool started;

        static IntPtr Kind(uint major, uint sub)
        {
            Good(MFCreateMediaType(out var t));
            Put(t, Major, Media(major));
            Put(t, Sub, Media(sub));
            return t;
        }
        IntPtr Seen(uint sub)
        {
            var t = Kind(Four("vids"), sub);
            Put(t, Interlace, 2);
            Put(t, Size, (uint)Wide, (uint)High);
            Put(t, Speed, (uint)Fps, 1);
            Put(t, Square, 1, 1);
            return t;
        }
        IntPtr Heard(uint sub)
        {
            var t = Kind(Four("auds"), sub);
            Put(t, Channels, 2);
            Put(t, Samples, (uint)Rate);
            Put(t, Bits, 16);
            return t;
        }

        // IMFSinkWriter: AddStream 3, SetInputMediaType 4, BeginWriting 5, WriteSample 6, Finalize 11.
        uint Stream(IntPtr goes, IntPtr comes)
        {
            Good(On<AddStream>(writer, 3)(writer, goes, out var stream));
            Good(On<SetInput>(writer, 4)(writer, stream, comes, IntPtr.Zero));
            Drop(ref goes);
            Drop(ref comes);
            return stream;
        }

        public override void Begin()
        {
            Good(MFStartup(0x20070, 1));
            started = true;
            File.Delete(Path);
            Good(MFCreateAttributes(out var how, 2));
            Put(how, Chip, 1);
            // A film that is made faster or slower than it plays must not be held up.
            Put(how, Unhurried, 1);
            Good(MFCreateSinkWriterFromURL(Path, IntPtr.Zero, how, out writer));
            Drop(ref how);
            var goes = Seen(Four("H264"));
            Put(goes, Bitrate, (uint)PictureBits);
            // 22 is RGB32: blue, green, red and one byte that nobody looks at, from the top.
            var comes = Seen(22);
            Put(comes, Stride, (uint)(Wide * 4));
            pictures = Stream(goes, comes);
            if (HasSound)
            {
                goes = Heard(0x1610);
                // It only takes 96, 128, 160 or 192 thousand bits a second.
                Put(goes, Bytes, SoundBits <= 96000 ? 12000u : 16000u);
                comes = Heard(1);
                Put(comes, Block, 4);
                Put(comes, Bytes, (uint)Rate * 4);
                sounds = Stream(goes, comes);
            }
            Good(On<Plain>(writer, 5)(writer));
        }

        // IMFMediaBuffer: Lock 3, Unlock 4, SetCurrentLength 6. IMFSample: SetSampleTime 36, SetSampleDuration 38, AddBuffer 42.
        void Hand(uint stream, int size, Action<IntPtr> fill, double at, double lasts)
        {
            IntPtr buffer = IntPtr.Zero, sample = IntPtr.Zero;
            try
            {
                Good(MFCreateMemoryBuffer((uint)size, out buffer));
                Good(On<Lock>(buffer, 3)(buffer, out var to, out _, out _));
                fill(to);
                Good(On<Plain>(buffer, 4)(buffer));
                Good(On<Length>(buffer, 6)(buffer, (uint)size));
                Good(MFCreateSample(out sample));
                Good(On<Give>(sample, 42)(sample, buffer));
                Good(On<Time>(sample, 36)(sample, (long)(at * 1e7)));
                Good(On<Time>(sample, 38)(sample, (long)(lasts * 1e7)));
                Good(On<Write>(writer, 6)(writer, stream, sample));
            }
            finally { Drop(ref sample); Drop(ref buffer); }
        }

        public override void Picture(byte[] bgra, double at) => Hand(pictures, Wide * High * 4, to => Marshal.Copy(bgra, 0, to, Wide * High * 4), at, 1.0 / Fps);

        short[] whole = Array.Empty<short>();
        public override void Sound(float[] pairs, int n, double at)
        {
            if (whole.Length < n * 2) whole = new short[n * 2];
            for (var i = 0; i < n * 2; i++) whole[i] = (short)(Math.Max(-1, Math.Min(1, pairs[i])) * 32767);
            Hand(sounds, n * 4, to => Marshal.Copy(whole, 0, to, n * 2), at, (double)n / Rate);
        }

        public override void Finish() => Good(On<Plain>(writer, 11)(writer));

        public override void Dispose()
        {
            Drop(ref writer);
            if (started) MFShutdown();
            started = false;
        }
    }
}
#endif
