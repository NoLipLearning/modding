#if UNITY_STANDALONE_OSX || UNITY_EDITOR_OSX
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace PaidLeave
{
    /// macOS writes the film: AVAssetWriter, spoken to without a plug-in.
    public sealed class FilmMac : FilmFile
    {
        const string Objc = "/usr/lib/libobjc.dylib", Cf = "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation",
            Cv = "/System/Library/Frameworks/CoreVideo.framework/CoreVideo", Cm = "/System/Library/Frameworks/CoreMedia.framework/CoreMedia";
        [StructLayout(LayoutKind.Sequential)] struct Moment { public long value; public int scale; public uint flags; public long epoch; }
        [StructLayout(LayoutKind.Sequential)] struct Pcm { public double rate; public uint id, flags, packet, frames, frame, wide, bits, reserved; }

        [DllImport(Objc)] static extern IntPtr objc_getClass(string name);
        [DllImport(Objc)] static extern IntPtr sel_registerName(string name);
        [DllImport(Objc)] static extern IntPtr objc_autoreleasePoolPush();
        [DllImport(Objc)] static extern void objc_autoreleasePoolPop(IntPtr pool);
        [DllImport(Objc, EntryPoint = "objc_msgSend")] static extern IntPtr Ask(IntPtr on, IntPtr what);
        [DllImport(Objc, EntryPoint = "objc_msgSend")] static extern IntPtr Ask(IntPtr on, IntPtr what, IntPtr a);
        [DllImport(Objc, EntryPoint = "objc_msgSend")] static extern IntPtr Ask(IntPtr on, IntPtr what, IntPtr a, IntPtr b);
        [DllImport(Objc, EntryPoint = "objc_msgSend")] static extern IntPtr Ask(IntPtr on, IntPtr what, IntPtr a, IntPtr b, ref IntPtr c);
        [DllImport(Objc, EntryPoint = "objc_msgSend")] static extern IntPtr Text(IntPtr on, IntPtr what, [MarshalAs(UnmanagedType.LPUTF8Str)] string a);
        [DllImport(Objc, EntryPoint = "objc_msgSend")] static extern IntPtr Number(IntPtr on, IntPtr what, long a);
        [DllImport(Objc, EntryPoint = "objc_msgSend")] static extern void Set(IntPtr on, IntPtr what, [MarshalAs(UnmanagedType.I1)] bool a);
        [DllImport(Objc, EntryPoint = "objc_msgSend")][return: MarshalAs(UnmanagedType.I1)] static extern bool Is(IntPtr on, IntPtr what);
        [DllImport(Objc, EntryPoint = "objc_msgSend")][return: MarshalAs(UnmanagedType.I1)] static extern bool Is(IntPtr on, IntPtr what, IntPtr a);
        [DllImport(Objc, EntryPoint = "objc_msgSend")][return: MarshalAs(UnmanagedType.I1)] static extern bool Add(IntPtr on, IntPtr what, IntPtr picture, Moment at);
        [DllImport(Objc, EntryPoint = "objc_msgSend")] static extern void From(IntPtr on, IntPtr what, Moment at);
        [DllImport("/usr/lib/libSystem.dylib")] static extern IntPtr dlopen(string path, int how);
        [DllImport("/usr/lib/libSystem.dylib")] static extern IntPtr dlsym(IntPtr lib, string name);
        [DllImport(Cf)] static extern void CFRelease(IntPtr what);
        [DllImport(Cv)] static extern int CVPixelBufferCreate(IntPtr by, IntPtr wide, IntPtr high, uint kind, IntPtr how, out IntPtr made);
        [DllImport(Cv)] static extern int CVPixelBufferLockBaseAddress(IntPtr p, ulong how);
        [DllImport(Cv)] static extern int CVPixelBufferUnlockBaseAddress(IntPtr p, ulong how);
        [DllImport(Cv)] static extern IntPtr CVPixelBufferGetBaseAddress(IntPtr p);
        [DllImport(Cv)] static extern IntPtr CVPixelBufferGetBytesPerRow(IntPtr p);
        [DllImport(Cm)] static extern int CMAudioFormatDescriptionCreate(IntPtr by, ref Pcm how, IntPtr a, IntPtr b, IntPtr c, IntPtr d, IntPtr e, out IntPtr made);
        [DllImport(Cm)] static extern int CMBlockBufferCreateWithMemoryBlock(IntPtr by, IntPtr memory, IntPtr length, IntPtr from, IntPtr own, IntPtr at, IntPtr size, uint flags, out IntPtr made);
        [DllImport(Cm)] static extern int CMBlockBufferReplaceDataBytes(float[] from, IntPtr to, IntPtr at, IntPtr length);
        [DllImport(Cm)] static extern int CMAudioSampleBufferCreateReadyWithPacketDescriptions(IntPtr by, IntPtr data, IntPtr kind, IntPtr n, Moment at, IntPtr packets, out IntPtr made);

        static readonly IntPtr av = dlopen("/System/Library/Frameworks/AVFoundation.framework/AVFoundation", 1);
        static IntPtr S(string name) => sel_registerName(name);
        static IntPtr C(string name) => objc_getClass(name);
        static IntPtr Key(string name) => dlsym(av, name) is var p && p != IntPtr.Zero ? Marshal.ReadIntPtr(p) : throw new InvalidOperationException("no " + name);
        static IntPtr Str(string s) => Text(C("NSString"), S("stringWithUTF8String:"), s);
        static IntPtr Num(long n) => Number(C("NSNumber"), S("numberWithLongLong:"), n);
        static IntPtr All(params IntPtr[] pairs)
        {
            var d = Ask(C("NSMutableDictionary"), S("dictionary"));
            for (var i = 0; i < pairs.Length; i += 2) Ask(d, S("setObject:forKey:"), pairs[i + 1], pairs[i]);
            return d;
        }
        static uint Four(string s) => (uint)(s[0] << 24 | s[1] << 16 | s[2] << 8 | s[3]);
        static Moment At(double t, int scale) => new() { value = (long)Math.Round(t * scale), scale = scale, flags = 1 };

        IntPtr writer, pictures, adaptor, sounds, kind;

        /// What the system hands out lives until the pool it is in is emptied.
        static void Pool(Action a) { var p = objc_autoreleasePoolPush(); try { a(); } finally { objc_autoreleasePoolPop(p); } }
        static IntPtr Keep(IntPtr x) => x != IntPtr.Zero ? Ask(x, S("retain")) : throw new InvalidOperationException("the Mac gave no film to write in");

        public override void Begin() => Pool(() =>
        {
            File.Delete(Path);
            var wrong = IntPtr.Zero;
            writer = Keep(Ask(C("AVAssetWriter"), S("assetWriterWithURL:fileType:error:"), Ask(C("NSURL"), S("fileURLWithPath:"), Str(Path)), Key("AVFileTypeMPEG4"), ref wrong));
            // The index goes to the front, so a film starts at once wherever it is posted.
            Set(writer, S("setShouldOptimizeForNetworkUse:"), true);
            pictures = Input("AVMediaTypeVideo", All(Key("AVVideoCodecKey"), Key("AVVideoCodecTypeH264"), Key("AVVideoWidthKey"), Num(Wide), Key("AVVideoHeightKey"), Num(High),
                Key("AVVideoCompressionPropertiesKey"), All(Key("AVVideoAverageBitRateKey"), Num(PictureBits), Key("AVVideoMaxKeyFrameIntervalKey"), Num(Fps * 2), Key("AVVideoExpectedSourceFrameRateKey"), Num(Fps))));
            adaptor = Keep(Ask(C("AVAssetWriterInputPixelBufferAdaptor"), S("assetWriterInputPixelBufferAdaptorWithAssetWriterInput:sourcePixelBufferAttributes:"), pictures, IntPtr.Zero));
            if (HasSound)
            {
                sounds = Input("AVMediaTypeAudio", All(Str("AVFormatIDKey"), Num(Four("aac ")), Str("AVSampleRateKey"), Num(Rate), Str("AVNumberOfChannelsKey"), Num(2), Str("AVEncoderBitRateKey"), Num(SoundBits)));
                var pcm = new Pcm { rate = Rate, id = Four("lpcm"), flags = 9, packet = 8, frames = 1, frame = 8, wide = 2, bits = 32 };
                Good(CMAudioFormatDescriptionCreate(IntPtr.Zero, ref pcm, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, out kind));
            }
            if (!Is(writer, S("startWriting"))) throw Wrong();
            From(writer, S("startSessionAtSourceTime:"), At(0, 600));
        });
        IntPtr Input(string what, IntPtr how)
        {
            var i = Keep(Ask(C("AVAssetWriterInput"), S("assetWriterInputWithMediaType:outputSettings:"), Key(what), how));
            // Pictures and sound do not come evenly mixed; it must not wait for one before it takes the other.
            Set(i, S("setExpectsMediaDataInRealTime:"), true);
            Ask(writer, S("addInput:"), i);
            return i;
        }
        static void Good(int said) { if (said != 0) throw new InvalidOperationException("the Mac said " + said); }
        Exception Wrong()
        {
            var e = Ask(writer, S("error"));
            var s = e == IntPtr.Zero ? IntPtr.Zero : Ask(Ask(e, S("localizedDescription")), S("UTF8String"));
            return new InvalidOperationException(s == IntPtr.Zero ? "the Mac could not write the film" : Marshal.PtrToStringUTF8(s));
        }
        void Room(IntPtr input)
        {
            for (var i = 0; !Is(input, S("isReadyForMoreMediaData")); i++) if (i < 1000) Thread.Sleep(2); else throw Wrong();
        }

        public override void Picture(byte[] bgra, double at) => Pool(() =>
        {
            Room(pictures);
            Good(CVPixelBufferCreate(IntPtr.Zero, (IntPtr)Wide, (IntPtr)High, Four("BGRA"), IntPtr.Zero, out var p));
            try
            {
                Good(CVPixelBufferLockBaseAddress(p, 0));
                var (to, step) = (CVPixelBufferGetBaseAddress(p), (int)CVPixelBufferGetBytesPerRow(p));
                for (var y = 0; y < High; y++) Marshal.Copy(bgra, y * Wide * 4, to + y * step, Wide * 4);
                CVPixelBufferUnlockBaseAddress(p, 0);
                if (!Add(adaptor, S("appendPixelBuffer:withPresentationTime:"), p, At(at, 60000))) throw Wrong();
            }
            finally { CFRelease(p); }
        });

        public override void Sound(float[] pairs, int n, double at) => Pool(() =>
        {
            Room(sounds);
            IntPtr size = (IntPtr)(n * 8), data = IntPtr.Zero, sample = IntPtr.Zero;
            try
            {
                Good(CMBlockBufferCreateWithMemoryBlock(IntPtr.Zero, IntPtr.Zero, size, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, size, 1, out data));
                Good(CMBlockBufferReplaceDataBytes(pairs, data, IntPtr.Zero, size));
                Good(CMAudioSampleBufferCreateReadyWithPacketDescriptions(IntPtr.Zero, data, kind, (IntPtr)n, At(at, Rate), IntPtr.Zero, out sample));
                if (!Is(sounds, S("appendSampleBuffer:"), sample)) throw Wrong();
            }
            finally { if (sample != IntPtr.Zero) CFRelease(sample); if (data != IntPtr.Zero) CFRelease(data); }
        });

        public override void Finish() => Pool(() =>
        {
            Ask(pictures, S("markAsFinished"));
            if (sounds != IntPtr.Zero) Ask(sounds, S("markAsFinished"));
            if (!Is(writer, S("finishWriting"))) throw Wrong();
        });

        public override void Dispose() => Pool(() =>
        {
            // 1: still writing.
            if (writer != IntPtr.Zero && (long)Ask(writer, S("status")) == 1) Ask(writer, S("cancelWriting"));
            foreach (var x in new[] { adaptor, pictures, sounds, writer }) if (x != IntPtr.Zero) Ask(x, S("release"));
            if (kind != IntPtr.Zero) CFRelease(kind);
            writer = pictures = adaptor = sounds = kind = IntPtr.Zero;
        });
    }
}
#endif
