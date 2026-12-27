using System;
using System.IO;
using System.Linq;
using Newtonsoft.Json.Linq;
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
            var ink = Saved(new Material(Shader.Find("PaidLeave/Ink")), "Ink.mat");
            var lens = Saved(new Material(Shader.Find("PaidLeave/Lens")), "Lens.mat");
            Pipeline(ink, lens);

            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene);
            var game = new GameObject("Game").AddComponent<Game>();
            var lamps = JObject.Parse(File.ReadAllText("Assets/Resources/lights.json.txt"));
            var haze = Hex((int)lamps["fog"]["color"]).linear;
            var place = new GameObject("Lamps").transform;
            var look = game.gameObject.AddComponent<Look>();
            look.haze = new(haze.r, haze.g, haze.b, (float)lamps["fog"]["density"]);
            foreach (var l in lamps["lamps"])
            {
                var power = (float)l["intensity"];
                var color = Hex((int)l["color"]);
                switch ((string)l["type"])
                {
                    case "HemisphereLight":
                        look.sky = (Vector4)(color.linear * power);
                        look.ground = (Vector4)(Hex((int)l["ground"]).linear * power);
                        break;
                    case "DirectionalLight":
                        var moon = Lamp("Moon", place, LightType.Directional, color, power, 0);
                        game.moon = moon;
                        moon.transform.SetParent(null);
                        moon.transform.rotation = Quaternion.LookRotation(-Flip.Point(l["pos"]));
                        break;
                    case "PointLight":
                        Lamp("Street lamp", place, LightType.Point, color, power, (float)l["distance"]).transform.position = Flip.Point(l["pos"]);
                        break;
                }
            }
            var street = Model("street", null);
            var patrol = Model("patrol", null);
            patrol.position = new(4.4f, 0, -3);
            game.bar.blue = Lamp("Bar blue", patrol, LightType.Point, Hex(0x2a50ff), 60, 26);
            game.bar.blue.transform.localPosition = new(-0.3f, 1.95f, -0.2f);
            game.bar.red = Lamp("Bar red", patrol, LightType.Point, Hex(0xff2020), 60, 26);
            game.bar.red.transform.localPosition = new(0.3f, 1.95f, -0.2f);
            var heads = Lamp("Headlights", patrol, LightType.Spot, Hex(0xfff4e0), 90, 45, 64);
            heads.transform.localPosition = new(0, 0.8f, 2.3f);
            heads.transform.localRotation = Quaternion.Euler(4, 0, 0);
            var car = Model("car", null);
            car.position = new(4.6f, 0, 7);
            game.route9 = new[] { place.gameObject, street.gameObject, patrol.gameObject, car.gameObject };
            game.door = car.GetComponentsInChildren<Transform>().First(t => t.name == "door");

            var eye = new GameObject("Camera") { tag = "MainCamera" };
            var cam = eye.AddComponent<Camera>();
            eye.AddComponent<AudioListener>();
            eye.transform.SetPositionAndRotation(new(2, 1.5f, -1), Quaternion.identity);
            cam.fieldOfView = 74;
            cam.nearClipPlane = 0.03f;
            cam.farClipPlane = 400;
            cam.clearFlags = CameraClearFlags.Skybox;
            var extra = cam.GetUniversalAdditionalCameraData();
            extra.renderPostProcessing = true;
            extra.antialiasing = AntialiasingMode.None;
            game.eye = cam;
            game.torch = Lamp("Flashlight", eye.transform, LightType.Spot, Hex(0xf2f4ff), 4.5f, 30, 41.2f);
            game.torch.transform.localPosition = new(0.08f, -0.1f, 0.62f);
            game.torch.shadows = LightShadows.Soft;
            game.torch.shadowNearPlane = 0.2f;
            game.spill = Lamp("Flashlight spill", eye.transform, LightType.Spot, Hex(0xe6ebff), 2, 16, 91.6f);
            game.spill.transform.localPosition = game.torch.transform.localPosition;
            game.paint = Shader.Find("PaidLeave/Paint");
            game.lens = lens;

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

            var film = new GameObject("Film look").AddComponent<Volume>();
            film.isGlobal = true;
            var profile = Saved(ScriptableObject.CreateInstance<VolumeProfile>(), "FilmLook.asset");
            foreach (var old in profile.components) UnityEngine.Object.DestroyImmediate(old, true);
            profile.components.Clear();
            T Effect<T>() where T : VolumeComponent
            {
                var v = profile.Add<T>(true);
                v.SetAllOverridesTo(false);
                AssetDatabase.AddObjectToAsset(v, profile);
                return v;
            }
            // The lens (Lens.shader) turns light into a picture, so nothing may burn out before it gets there.
            var glow = Effect<Bloom>();
            glow.threshold.Override(0.5f);
            glow.intensity.Override(0.16f);
            glow.scatter.Override(0.6f);
            EditorUtility.SetDirty(profile);
            film.sharedProfile = profile;

            EditorSceneManager.SaveScene(scene, Scene);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(Scene, true) };
            AssetDatabase.SaveAssets();
            Debug.Log("PLACED");
        }

        static Color Hex(int rgb) => new Color32((byte)(rgb >> 16), (byte)(rgb >> 8 & 255), (byte)(rgb & 255), 255);

        static Transform Model(string name, Transform on)
        {
            var o = (GameObject)PrefabUtility.InstantiatePrefab(AssetDatabase.LoadAssetAtPath<GameObject>($"Assets/Generated/{name}.glb"));
            if (on) o.transform.SetParent(on, false);
            return o.transform;
        }

        static Light Lamp(string name, Transform on, LightType type, Color color, float power, float range, float angle = 30)
        {
            var o = new GameObject(name);
            o.transform.SetParent(on, false);
            var l = o.AddComponent<Light>();
            l.type = type;
            l.color = color;
            l.intensity = power;
            if (type != LightType.Directional) l.range = range;
            if (type == LightType.Spot) { l.spotAngle = angle; l.innerSpotAngle = angle * 0.55f; }
            l.shadows = LightShadows.None;
            l.renderMode = LightRenderMode.ForcePixel;
            return l;
        }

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

        static void Pipeline(Material ink, Material lens)
        {
            const string rp = Kept + "/Renderer.asset", pp = Kept + "/Pipeline.asset";
            AssetDatabase.DeleteAsset(rp);
            AssetDatabase.DeleteAsset(pp);
            var renderer = ScriptableObject.CreateInstance<UniversalRendererData>();
            AssetDatabase.CreateAsset(renderer, rp);
            ResourceReloader.ReloadAllNullIn(renderer, UniversalRenderPipelineAsset.packagePath);
            renderer.postProcessData = AssetDatabase.LoadAssetAtPath<PostProcessData>("Packages/com.unity.render-pipelines.universal/Runtime/Data/PostProcessData.asset");
            renderer.renderingMode = RenderingMode.ForwardPlus;
            void Pass(string name, Material m, FullScreenPassRendererFeature.InjectionPoint at, bool fetch, ScriptableRenderPassInput needs)
            {
                var f = ScriptableObject.CreateInstance<FullScreenPassRendererFeature>();
                f.name = name;
                f.passMaterial = m;
                f.injectionPoint = at;
                f.fetchColorBuffer = fetch;
                f.requirements = needs;
                AssetDatabase.AddObjectToAsset(f, renderer);
                renderer.rendererFeatures.Add(f);
            }
            Pass("Ink", ink, FullScreenPassRendererFeature.InjectionPoint.BeforeRenderingPostProcessing, false, ScriptableRenderPassInput.Depth);
            Pass("Lens", lens, FullScreenPassRendererFeature.InjectionPoint.AfterRenderingPostProcessing, true, ScriptableRenderPassInput.None);
            typeof(ScriptableRendererData).GetMethod("ValidateRendererFeatures", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)?.Invoke(renderer, null);
            EditorUtility.SetDirty(renderer);
            var asset = UniversalRenderPipelineAsset.Create(renderer);
            asset.supportsHDR = true;
            asset.hdrColorBufferPrecision = HDRColorBufferPrecision._64Bits; // the see-through part marks people for the lens
            asset.msaaSampleCount = 4;
            asset.supportsCameraDepthTexture = true;
            asset.shadowDistance = 30;
            var so = new SerializedObject(asset);
            so.FindProperty("m_AdditionalLightsRenderingMode").intValue = (int)LightRenderingMode.PerPixel;
            so.FindProperty("m_AdditionalLightShadowsSupported").boolValue = true;
            so.FindProperty("m_AdditionalLightsShadowmapResolution").intValue = 2048;
            so.FindProperty("m_AdditionalLightsShadowResolutionTierHigh").intValue = 2048;
            so.FindProperty("m_AdditionalLightsShadowResolutionTierMedium").intValue = 2048;
            so.FindProperty("m_MainLightShadowsSupported").boolValue = false;
            so.FindProperty("m_AllowPostProcessAlphaOutput").boolValue = true;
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
            foreach (var (file, mac) in new[] { ("mac/ClearScriptV8.osx-arm64.dylib", true), ("win/ClearScriptV8.win-x64.dll", false), ("mac/libSkiaSharp.dylib", true), ("win/libSkiaSharp.dll", false), ("mac/libHarfBuzzSharp.dylib", true), ("win/libHarfBuzzSharp.dll", false) })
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
            UnityEditor.OSXStandalone.UserBuildSettings.architecture = UnityEditor.Build.OSArchitecture.ARM64;
            Build(BuildTarget.StandaloneOSX, "Paid Leave PD Unity test.app");
        }

        [MenuItem("Paid Leave PD/Make the Windows version")]
        public static void Windows() => Build(BuildTarget.StandaloneWindows64, "Paid Leave PD Unity test/Paid Leave PD Unity test.exe");

        static void Build(BuildTarget target, string file)
        {
            var args = Environment.GetCommandLineArgs();
            var at = Array.IndexOf(args, "--to");
            var to = Path.Combine(at < 0 ? "../../../builds" : args[at + 1], file);
            var r = BuildPipeline.BuildPlayer(new BuildPlayerOptions { scenes = new[] { Scene }, target = target, locationPathName = to });
            if (r.summary.result != BuildResult.Succeeded) throw new Exception($"{target}: {r.summary.result}");
            Debug.Log($"BUILT {to} {r.summary.totalSize / 1048576} MB in {r.summary.totalTime.TotalSeconds:0} s");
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
