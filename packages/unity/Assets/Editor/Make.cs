using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace PaidLeave
{
    /// Puts the scene together and makes the versions to play: the Paid Leave PD menu, or from the command line.
    public static class Make
    {
        const string Kept = "Assets/Settings", Scene = "Assets/TrafficStop.unity";

        [MenuItem("Paid Leave PD/Put the scene together")]
        public static void Place()
        {
            Directory.CreateDirectory(Kept);
            Settings();
            Plugins();
            var lens = Saved(new Material(Shader.Find("PaidLeave/Lens")), "Lens.mat");
            Pipeline(lens);

            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene);
            var game = new GameObject("Game").AddComponent<Game>();
            // The town, its lamps and the flashlight all come from the game's own code (Stage.cs); this one is the moon or sun.
            var moon = new GameObject("Moon").AddComponent<Light>();
            (moon.type, moon.shadows, moon.renderMode) = (LightType.Directional, LightShadows.None, LightRenderMode.ForcePixel);
            game.moon = moon;

            var eye = new GameObject("Camera") { tag = "MainCamera" };
            var cam = eye.AddComponent<Camera>();
            eye.AddComponent<AudioListener>();
            eye.transform.SetPositionAndRotation(new(2, 1.5f, -1), Quaternion.identity);
            cam.fieldOfView = 74;
            cam.nearClipPlane = 0.03f;
            cam.farClipPlane = 400;
            cam.clearFlags = CameraClearFlags.Skybox;
            var extra = cam.GetUniversalAdditionalCameraData();
            extra.renderPostProcessing = false; // the lens does all of it
            extra.antialiasing = AntialiasingMode.None;
            game.eye = cam;
            game.paint = Shader.Find("PaidLeave/Paint");

            var sky = new Material(Shader.Find("PaidLeave/Sky"));
            foreach (var (n, c) in new[] { ("uZenith", 0x03050f), ("uHorizon", 0x131a33), ("uGlow", 0x46302f), ("uRidge", 0x080b18), ("uMoon", 0xdfe6ff) }) sky.SetColor(n, Hex(c));
            var way = new Vector3(-30, 40, -20).normalized;
            way.y = Math.Min(way.y, 0.42f);
            sky.SetVector("uMoonDir", way.normalized);
            RenderSettings.skybox = Saved(sky, "Sky.mat");
            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.ambientLight = Color.black;
            RenderSettings.fog = false;
            RenderSettings.defaultReflectionMode = DefaultReflectionMode.Custom;

            EditorSceneManager.SaveScene(scene, Scene);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(Scene, true) };
            AssetDatabase.SaveAssets();
            Debug.Log("PLACED");
        }

        static Color Hex(int rgb) => new Color32((byte)(rgb >> 16), (byte)(rgb >> 8 & 255), (byte)(rgb & 255), 255);

        static T Saved<T>(T thing, string file) where T : UnityEngine.Object
        {
            var path = $"{Kept}/{file}";
            if (AssetDatabase.LoadAssetAtPath<T>(path) is { } old)
            {
                EditorUtility.CopySerialized(thing, old);
                old.name = Path.GetFileNameWithoutExtension(file);
                return old;
            }
            AssetDatabase.CreateAsset(thing, path);
            return thing;
        }

        static void Pipeline(Material lens)
        {
            const string rp = Kept + "/Renderer.asset", pp = Kept + "/Pipeline.asset";
            AssetDatabase.DeleteAsset(rp);
            AssetDatabase.DeleteAsset(pp);
            var renderer = ScriptableObject.CreateInstance<UniversalRendererData>();
            AssetDatabase.CreateAsset(renderer, rp);
            ResourceReloader.ReloadAllNullIn(renderer, UniversalRenderPipelineAsset.packagePath);
            renderer.postProcessData = AssetDatabase.LoadAssetAtPath<PostProcessData>("Packages/com.unity.render-pipelines.universal/Runtime/Data/PostProcessData.asset");
            renderer.renderingMode = RenderingMode.ForwardPlus;
            var glass = ScriptableObject.CreateInstance<LensFeature>();
            (glass.name, glass.lens) = ("Lens", lens);
            AssetDatabase.AddObjectToAsset(glass, renderer);
            renderer.rendererFeatures.Add(glass);
            typeof(ScriptableRendererData).GetMethod("ValidateRendererFeatures", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)?.Invoke(renderer, null);
            EditorUtility.SetDirty(renderer);
            var asset = UniversalRenderPipelineAsset.Create(renderer);
            asset.supportsHDR = true;
            asset.hdrColorBufferPrecision = HDRColorBufferPrecision._64Bits; // the see-through part marks people for the lens
            asset.msaaSampleCount = 4;
            asset.supportsCameraDepthTexture = true;
            asset.shadowDistance = 50;
            asset.shadowCascadeCount = 2;
            var so = new SerializedObject(asset);
            so.FindProperty("m_AdditionalLightsRenderingMode").intValue = (int)LightRenderingMode.PerPixel;
            so.FindProperty("m_AdditionalLightShadowsSupported").boolValue = true;
            so.FindProperty("m_AdditionalLightsShadowmapResolution").intValue = 2048;
            so.FindProperty("m_AdditionalLightsShadowResolutionTierHigh").intValue = 2048;
            so.FindProperty("m_AdditionalLightsShadowResolutionTierMedium").intValue = 2048;
            so.FindProperty("m_MainLightShadowsSupported").boolValue = true;
            so.FindProperty("m_MainLightShadowmapResolution").intValue = 4096;
            so.FindProperty("m_SoftShadowsSupported").boolValue = true;
            so.ApplyModifiedPropertiesWithoutUndo();
            AssetDatabase.CreateAsset(asset, pp);
            GraphicsSettings.defaultRenderPipeline = asset;
            for (var i = 0; i < QualitySettings.names.Length; i++) { QualitySettings.SetQualityLevel(i); QualitySettings.renderPipeline = asset; }
        }

        static void Settings()
        {
            PlayerSettings.companyName = "Paid Leave PD";
            PlayerSettings.productName = "Paid Leave PD Unity test";
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.fullScreenMode = FullScreenMode.FullScreenWindow;
            PlayerSettings.defaultScreenWidth = 1920;
            PlayerSettings.defaultScreenHeight = 1080;
            PlayerSettings.runInBackground = true;
            PlayerSettings.resizableWindow = true;
            PlayerSettings.macOS.microphoneUsageDescription = "To talk to suspects and to your friends with your own voice.";
            PlayerSettings.SetScriptingBackend(UnityEditor.Build.NamedBuildTarget.Standalone, ScriptingImplementation.Mono2x);
            PlayerSettings.SetManagedStrippingLevel(UnityEditor.Build.NamedBuildTarget.Standalone, ManagedStrippingLevel.Disabled);
            PlayerSettings.SetApplicationIdentifier(UnityEditor.Build.NamedBuildTarget.Standalone, "com.paidleavepd.unitytest");
            var so = new SerializedObject(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/ProjectSettings.asset")[0]);
            so.FindProperty("activeInputHandler").intValue = 1;
            so.ApplyModifiedPropertiesWithoutUndo();
        }

        /// Each computer gets only its own copy of the engine that runs the rules.
        static void Plugins()
        {
            foreach (var (file, mac) in new[] { ("mac/ClearScriptV8.osx-arm64.dylib", true), ("win/ClearScriptV8.win-x64.dll", false), ("mac/libSkiaSharp.dylib", true), ("win/libSkiaSharp.dll", false), ("mac/libHarfBuzzSharp.dylib", true), ("win/libHarfBuzzSharp.dll", false), ("mac/libonnxruntime.dylib", true), ("win/onnxruntime.dll", false) })
            {
                if (AssetImporter.GetAtPath("Assets/Plugins/ClearScript/" + file) is not PluginImporter p) throw new Exception("missing " + file);
                p.SetCompatibleWithAnyPlatform(false);
                p.SetCompatibleWithEditor(true);
                p.SetEditorData("OS", mac ? "OSX" : "Windows");
                p.SetEditorData("CPU", mac ? "ARM64" : "x86_64");
                p.SetCompatibleWithPlatform(BuildTarget.StandaloneOSX, mac);
                p.SetCompatibleWithPlatform(BuildTarget.StandaloneWindows64, !mac);
                if (mac) p.SetPlatformData(BuildTarget.StandaloneOSX, "CPU", "ARM64");
                else p.SetPlatformData(BuildTarget.StandaloneWindows64, "CPU", "x86_64");
                p.SaveAndReimport();
            }
        }

        [MenuItem("Paid Leave PD/Make the Mac version")]
        public static void Mac()
        {
#if UNITY_EDITOR_OSX // comes with Unity's Mac part, which a Windows PC does not have
            UnityEditor.OSXStandalone.UserBuildSettings.architecture = UnityEditor.Build.OSArchitecture.ARM64;
#endif
            Build(BuildTarget.StandaloneOSX, "Paid Leave PD Unity test.app");
        }

        [MenuItem("Paid Leave PD/Make the Windows version")]
        public static void Windows()
        {
            // --name: a version to try beside the one somebody plays. Unity keeps saves by the game's name, so it gets its own.
            var args = Environment.GetCommandLineArgs();
            var at = Array.IndexOf(args, "--name");
            var usual = PlayerSettings.productName;
            var name = at < 0 ? usual : args[at + 1];
            PlayerSettings.productName = name;
            try { Build(BuildTarget.StandaloneWindows64, $"{name}/{name}.exe"); }
            finally { PlayerSettings.productName = usual; }
        }

        static void Build(BuildTarget target, string file)
        {
            var args = Environment.GetCommandLineArgs();
            var at = Array.IndexOf(args, "--to");
            var to = Path.Combine(at < 0 ? "../../../builds" : args[at + 1], file);
            // --native: the C# made into machine code ahead of time (IL2CPP), to time beside the usual one. Only for `--csharp`: the script engine makes code while it runs.
            var native = Array.IndexOf(args, "--native") >= 0;
            var all = UnityEditor.Build.NamedBuildTarget.Standalone;
            var (backend, strip, cpp) = (PlayerSettings.GetScriptingBackend(all), PlayerSettings.GetManagedStrippingLevel(all), PlayerSettings.GetIl2CppCompilerConfiguration(all));
            // --development: the only kind of build in which Unity lets `--trace-states` write anything down. It listens for the editor on the network, so Windows may ask about its firewall.
            var options = Array.IndexOf(args, "--development") >= 0 ? BuildOptions.Development : BuildOptions.None;
            BuildReport r;
            try
            {
                if (native)
                {
                    PlayerSettings.SetScriptingBackend(all, ScriptingImplementation.IL2CPP);
                    PlayerSettings.SetManagedStrippingLevel(all, ManagedStrippingLevel.Minimal);
                    // All the compiler can do, across all files at once. It takes longer to make; --quick-native: as Unity does it by itself, to try something out.
                    PlayerSettings.SetIl2CppCompilerConfiguration(all, Array.IndexOf(args, "--quick-native") >= 0 ? Il2CppCompilerConfiguration.Release : Il2CppCompilerConfiguration.Master);
                }
                r = BuildPipeline.BuildPlayer(new BuildPlayerOptions { scenes = new[] { Scene }, target = target, locationPathName = to, options = options });
            }
            finally
            {
                if (native)
                {
                    PlayerSettings.SetScriptingBackend(all, backend);
                    PlayerSettings.SetManagedStrippingLevel(all, strip);
                    PlayerSettings.SetIl2CppCompilerConfiguration(all, cpp);
                }
            }
            if (r.summary.result != BuildResult.Succeeded) throw new Exception($"{target}: {r.summary.result}");
            var data = target == BuildTarget.StandaloneOSX ? to + "/Contents/Resources/Data" : Path.ChangeExtension(to, null) + "_Data";
            Directory.CreateDirectory(data);
            Copy(Path.GetFullPath("generated/streaming"), Path.GetFullPath(data) + "/StreamingAssets");
            // What the graphics card can make ahead (Core/ReadyUnity.cs).
            if (Directory.Exists("states")) Copy(Path.GetFullPath("states"), Path.GetFullPath(data) + "/StreamingAssets/states");
            Debug.Log($"BUILT {to} {r.summary.totalSize / 1048576} MB in {r.summary.totalTime.TotalSeconds:0} s");
        }

        /// The recordings, into the finished game. On a Mac the copy takes no room of its own.
        static void Copy(string from, string to)
        {
            var mac = Application.platform == RuntimePlatform.OSXEditor;
            // With "/.", or a game that is made a second time gets them in a folder of their own, where nobody looks.
            Directory.CreateDirectory(to);
            using var copy = mac
                ? System.Diagnostics.Process.Start("/bin/cp", $"-Rc \"{from}/.\" \"{to}\"")
                : System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("robocopy", $"\"{from}\" \"{to}\" /E /MT:16 /R:2 /W:1 /NFL /NDL /NJH /NP") { UseShellExecute = false, CreateNoWindow = true });
            copy.WaitForExit();
            // robocopy says 0 to 7 when all is well, and 8 or more when a file is missing.
            if (copy.ExitCode >= (mac ? 1 : 8)) throw new Exception("the recordings were not copied");
        }

        /// The rules inside the editor itself, without a window.
        public static void Check()
        {
            using var rules = new Rules();
            rules.Start("traffic-stop", 7);
            Debug.Log("RULES " + rules.Raw("{\"yaw\":3,\"pitch\":0}")[..120]);
        }
    }
}
