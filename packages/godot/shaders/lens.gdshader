// The chest camera's lens: fisheye, coloured edges, grain, dark corners (from bodycamPass.ts).
shader_type canvas_item;
uniform sampler2D scene : hint_screen_texture, filter_linear_mipmap, repeat_disable;
uniform float bend = 0.34;
uniform float grain = 0.055;
uniform float saturation = 0.86;
uniform float zap = 0.0;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 barrel(vec2 uv, float k, float a) {
  vec2 p = uv - 0.5; p.x *= a;
  float r2 = dot(p, p);
  p *= (1.0 + k * r2) / (1.0 + k * 0.5);
  p.x /= a;
  return p + 0.5;
}
vec3 seen(vec2 uv, float lod) {
  vec3 c = textureLod(scene, uv, lod).rgb;
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThan(c, vec3(0.04045)));
}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
// How bright the view is, the middle counting most: the camera opens or closes to suit it. (The screen can
// only be read here, not in vertex(): the driver refuses it there and the whole lens silently goes missing.)
float exposed() {
  float sum = 0.0;
  float all = 0.0;
  for (int y = 0; y < 3; y++)
    for (int x = 0; x < 5; x++) {
      float l = dot(seen(vec2((float(x) + 0.5) / 5.0, (float(y) + 0.5) / 3.0), 5.5), vec3(0.2126, 0.7152, 0.0722));
      float w = 1.6 - length(vec2((float(x) - 2.0) / 2.5, (float(y) - 1.0) / 1.5));
      sum += log(l + 0.002) * w;
      all += w;
    }
  return clamp(0.15 / exp(sum / all), 0.35, 4.0);
}
void fragment() {
  float a = SCREEN_PIXEL_SIZE.y / SCREEN_PIXEL_SIZE.x;
  vec2 uv = SCREEN_UV;
  vec2 g = barrel(uv, bend, a);
  float s = 0.035 + zap * 0.08;
  vec3 c = vec3(seen(barrel(uv, bend * (1.0 + s), a), 0.0).r, seen(g, 0.0).g, seen(barrel(uv, bend * (1.0 - s), a), 0.0).b);
  // Glow round bright things: two blurred copies.
  vec3 b1 = seen(g, 3.2);
  vec3 b2 = seen(g, 4.8);
  float l1 = dot(b1, vec3(0.299, 0.587, 0.114));
  float l2 = dot(b2, vec3(0.299, 0.587, 0.114));
  c += b1 * (max(l1 - 0.5, 0.0) / max(l1, 0.001)) * 0.3 + b2 * (max(l2 - 0.4, 0.0) / max(l2, 0.001)) * 0.32;
  // Half of the brightness squeeze keeps the colour as it is, so lit skin gets lighter, not yellow.
  c *= exposed();
  float top = max(max(c.r, c.g), max(c.b, 0.0001));
  c = mix(aces(c), c * aces(vec3(top)).r / top, 0.5);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, saturation);
  c *= vec3(0.97, 1.02, 0.99);
  c = pow(c, vec3(1.0 / 2.2));
  c = (c - 0.5) * 1.08 + 0.5;
  c += (hash(FRAGCOORD.xy + fract(TIME * 7.0) * 91.0) - 0.5) * grain * (1.15 - l);
  vec2 q = uv - 0.5;
  c *= mix(1.0, smoothstep(0.95, 0.28, length(q * vec2(1.1, 1.0))), 0.85);
  if (g.x < 0.0 || g.x > 1.0 || g.y < 0.0 || g.y > 1.0) c = vec3(0.0);
  // The screen is kept in true amounts of light (hdr_2d), so hand it back that way.
  c = max(c, vec3(0.0));
  COLOR = vec4(mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThan(c, vec3(0.04045))), 1.0);
}
