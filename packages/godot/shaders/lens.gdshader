// The chest camera's lens: fisheye, coloured edges, grain, dark corners (from bodycamPass.ts).
shader_type canvas_item;
uniform sampler2D scene : hint_screen_texture, filter_linear, repeat_disable;
uniform float bend = 0.34;
uniform float grain = 0.045;
uniform float saturation = 0.95;
uniform float zap = 0.0;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 barrel(vec2 uv, float k, float a) {
  vec2 p = uv - 0.5; p.x *= a;
  float r2 = dot(p, p);
  p *= (1.0 + k * r2) / (1.0 + k * 0.5);
  p.x /= a;
  return p + 0.5;
}
void fragment() {
  float a = SCREEN_PIXEL_SIZE.y / SCREEN_PIXEL_SIZE.x;
  vec2 uv = SCREEN_UV;
  vec2 g = barrel(uv, bend, a);
  float s = 0.035 + zap * 0.08;
  vec3 c = vec3(texture(scene, barrel(uv, bend * (1.0 + s), a)).r, texture(scene, g).g, texture(scene, barrel(uv, bend * (1.0 - s), a)).b);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, saturation);
  c = (c - 0.5) * 1.08 + 0.5;
  c += (hash(FRAGCOORD.xy + fract(TIME * 7.0) * 91.0) - 0.5) * grain * (1.15 - l);
  vec2 q = uv - 0.5;
  c *= mix(1.0, smoothstep(0.95, 0.28, length(q * vec2(1.1, 1.0))), 0.85);
  if (g.x < 0.0 || g.x > 1.0 || g.y < 0.0 || g.y > 1.0) c = vec3(0.0);
  COLOR = vec4(c, 1.0);
}
