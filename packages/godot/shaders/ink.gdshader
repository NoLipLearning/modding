// Thin ink lines where one thing stands in front of another (from bodycamPass.ts).
shader_type spatial;
render_mode unshaded, depth_test_disabled, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform sampler2D depths : hint_depth_texture, filter_nearest, repeat_disable;
uniform vec3 ink : source_color = vec3(0.078, 0.102, 0.18);
uniform float thick = 1.0;
void vertex() { POSITION = vec4(VERTEX.xy * 2.0, 1.0, 1.0); }
float far(vec2 uv, mat4 inv) {
  float z = texture(depths, uv).x;
  vec4 v = inv * vec4(uv * 2.0 - 1.0, OUTPUT_IS_SRGB ? z * 2.0 - 1.0 : z, 1.0);
  return -v.z / v.w;
}
void fragment() {
  vec2 t = thick / VIEWPORT_SIZE;
  float c = far(SCREEN_UV, INV_PROJECTION_MATRIX);
  float l = far(SCREEN_UV - vec2(t.x, 0.0), INV_PROJECTION_MATRIX);
  float r = far(SCREEN_UV + vec2(t.x, 0.0), INV_PROJECTION_MATRIX);
  float u = far(SCREEN_UV + vec2(0.0, t.y), INV_PROJECTION_MATRIX);
  float d = far(SCREEN_UV - vec2(0.0, t.y), INV_PROJECTION_MATRIX);
  float zn = min(min(min(c, l), min(r, u)), d);
  float e = max(-(l + r - 2.0 * c), -(u + d - 2.0 * c)) / zn;
  ALBEDO = ink;
  ALPHA = smoothstep(0.07, 0.14, e) * (1.0 - smoothstep(45.0, 110.0, zn)) * 0.85;
}
