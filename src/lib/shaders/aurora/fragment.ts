export const FRAGMENT_SHADER = `
precision highp float;
uniform vec3 iResolution;
uniform float iTime;
uniform vec3 uBase00;
uniform vec3 uAccent[8];

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

mat2 Rot(float a) {
  float s = sin(a);
  float c = cos(a);
  return mat2(c, -s, s, c);
}

float pingPong(float t) {
  return 0.5 - 0.5 * cos(6.2831853 * t);
}

vec3 vivid(vec3 c) {
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return clamp(mix(vec3(luma), c, 1.3), 0.0, 1.0);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  float ratio = iResolution.x / iResolution.y;
  vec2 tuv = uv - 0.5;

  float degree = vnoise(vec2(iTime * 0.03, tuv.x * tuv.y));
  tuv.y *= 1.0 / ratio;
  tuv *= Rot(radians((degree - 0.5) * 720.0 + 180.0));
  tuv.y *= ratio;

  float phase = iTime * 0.5;
  tuv.x += sin(tuv.y * 5.0 + phase) / 30.0;
  tuv.y += sin(tuv.x * 7.5 + phase) / 15.0;

  float driftX = pingPong(iTime * 0.013 + 0.25) - 0.5;
  float driftY = pingPong(iTime * 0.017 + 0.25) - 0.5;
  float tilt = radians(-5.0)
    + (pingPong(iTime * 0.009 + 0.21) - 0.5) * radians(50.0);
  vec2 g = tuv * Rot(tilt);

  float width1 = 0.5 * (0.65 + 0.7 * pingPong(iTime * 0.008 + 0.11));
  float width2 = 0.5 * (0.65 + 0.7 * pingPong(iTime * 0.012 + 0.47));
  float lo1 = -0.05 - width1 * 0.5;
  float hi1 = -0.05 + width1 * 0.5;
  float lo2 = -0.05 - width2 * 0.5;
  float hi2 = -0.05 + width2 * 0.5;

  vec3 layer1 = mix(
    vivid(uAccent[2]),
    vivid(uAccent[5]),
    smoothstep(lo1, hi1, g.x + driftX)
  );
  vec3 layer2 = mix(
    vivid(uAccent[0]),
    vivid(uAccent[4]),
    smoothstep(lo2, hi2, g.x + driftX * 0.7)
  );
  vec3 col = mix(layer1, layer2, smoothstep(0.5 + driftY, -0.3 + driftY, g.y));

  float lumBase = dot(uBase00, vec3(0.2126, 0.7152, 0.0722));
  float lightTheme = smoothstep(0.45, 0.75, lumBase);
  float colLum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float away = mix(colLum, 1.0 - colLum, lightTheme);
  col = mix(col, uBase00, clamp(away * 0.75, 0.0, 0.6));

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}

void main() {
  mainImage(gl_FragColor, gl_FragCoord.xy);
}
`
