using System.Collections.Generic;
using Godot;

namespace PaidLeave;

/// How everything is painted: flat colours in three steps of light, the night haze, the same numbers as today's game.
public static class Look
{
    static readonly Dictionary<string, Shader> shaders = new();

    /// Set once from the place's own lamps file.
    public static Color Sky = Colors.White, Ground = Colors.Black, Fog = Colors.Black;
    public static float Hemi = 2.7f, FogDensity = 0.017f;

    static Shader Paint(bool lit, bool add, bool clear, bool both)
    {
        var key = $"{lit}{add}{clear}{both}";
        if (shaders.TryGetValue(key, out var s)) return s;
        var modes = (both ? "cull_disabled" : "cull_back") + (add ? ", blend_add" : "") + (clear || add ? ", depth_draw_never" : "") + (lit ? "" : ", unshaded");
        s = new Shader
        {
            Code = $@"shader_type spatial;
render_mode {modes}, specular_disabled, ambient_light_disabled, fog_disabled;
uniform vec4 tint : source_color = vec4(1.0);
uniform sampler2D picture : source_color, filter_linear_mipmap_anisotropic, hint_default_white;
uniform vec4 glow : source_color = vec4(0.0,0.0,0.0,1.0);
uniform float glow_by = 0.0;
uniform vec3 sky; uniform vec3 ground; uniform float hemi; uniform vec3 haze; uniform float haze_by;
// This renderer wants colours as a screen shows them, adds the light up in true amounts, and never converts
// source_color by itself. Colours painted on the points (COLOR) are true amounts already.
vec3 lin(vec3 c) {{ return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThan(c, vec3(0.04045))); }}
vec3 enc(vec3 c) {{ return mix(1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThan(c, vec3(0.0031308))); }}
void fragment() {{
  vec4 t = texture(picture, UV);
  vec3 c = lin(tint.rgb) * lin(t.rgb) * COLOR.rgb;
  float a = tint.a * t.a;
  float d = length(VERTEX);
  float f = 1.0 - exp(-haze_by * haze_by * d * d);
{(lit ? @"
  float up = (INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).y * 0.5 + 0.5;
  ALBEDO = enc(c * (1.0 - f));
  EMISSION = enc((c * mix(ground, sky, up) * hemi / PI + lin(glow.rgb) * glow_by) * (1.0 - f) + haze * f);" : (add ? @"
  ALBEDO = enc(c * (1.0 - f));" : @"
  ALBEDO = enc(mix(c, haze, f));"))}
{(clear || add ? "  ALPHA = a;" : "")}
}}
{(lit ? @"void light() {
  float x = dot(NORMAL, LIGHT) * 0.5 + 0.5;
  float step3 = x < 0.3333 ? 0.0863 : (x < 0.6667 ? 0.549 : 0.8235);
  DIFFUSE_LIGHT += step3 * ATTENUATION * LIGHT_COLOR / (PI * PI);
}" : "")}
",
        };
        return shaders[key] = s;
    }

    public static Vector3 Linear(Color c) { var l = c.SrgbToLinear(); return new(l.R, l.G, l.B); }

    /// Repaints a model that came out of the browser game.
    public static void Dress(Node root)
    {
        foreach (var child in root.GetChildren()) Dress(child);
        if (root is not MeshInstance3D m || m.Mesh == null) return;
        for (var i = 0; i < m.Mesh.GetSurfaceCount(); i++)
        {
            if (m.GetActiveMaterial(i) is not BaseMaterial3D old) continue;
            var name = old.ResourceName;
            var mat = new ShaderMaterial { Shader = Paint(!name.StartsWith("raw"), name.Contains("_add"), old.Transparency != BaseMaterial3D.TransparencyEnum.Disabled, old.CullMode == BaseMaterial3D.CullModeEnum.Disabled) };
            mat.SetShaderParameter("tint", old.AlbedoColor);
            if (old.AlbedoTexture != null) mat.SetShaderParameter("picture", old.AlbedoTexture);
            if (old.EmissionEnabled)
            {
                mat.SetShaderParameter("glow", old.Emission);
                mat.SetShaderParameter("glow_by", old.EmissionEnergyMultiplier);
            }
            mat.SetShaderParameter("sky", Linear(Sky));
            mat.SetShaderParameter("ground", Linear(Ground));
            mat.SetShaderParameter("hemi", Hemi);
            mat.SetShaderParameter("haze", Linear(Fog));
            mat.SetShaderParameter("haze_by", FogDensity);
            m.SetSurfaceOverrideMaterial(i, mat);
        }
    }
}
