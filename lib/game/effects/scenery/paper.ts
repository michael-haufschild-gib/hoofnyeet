/**
 * The landscape is painted on rubber. Its rectangle stays pinned, and every
 * blow sends a swell through the hills. All distances are in short-side
 * units.
 */
export const PAPER_VERTEX = `
in vec2 aPosition;
in vec2 aUV;
uniform mat3 uTransformMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uProjectionMatrix;
uniform vec4 uColor;
uniform vec4 uWorldColorAlpha;

uniform vec4 uSheet;
uniform vec4 uPlane;
uniform vec4 uPulse;
uniform vec4 uWake;
uniform vec3 uCloud;
uniform vec4 uChannel;
uniform vec4 uEmber;
out vec2 vLight;
out vec2 vPaint;
out float vShade;
out vec4 vColor;

float mound(float x) {
  float h = max(0.0, 1.0 - x*x);
  return h*h;
}

// The front lifts the hills. A smaller trough drags them back, and a
// last shiver runs behind both.
vec2 buckle(vec2 p) {
  vec2 delta = p - uPulse.xy;
  float radius = length(delta);
  float ahead = radius - uPulse.z;
  float load = mound(ahead * 3.4) - 0.62 * mound((ahead + 0.31) * 3.1);
  load += 0.3 * mound((ahead + 0.62) * 3.4);
  vec2 kick = vec2(0.0, 0.031) - delta * (0.067 / max(0.16, radius));
  return kick * (load * uPulse.w);
}

// The two hems of the wake run backwards from the pony's shoulders.
// Keep the horizontal pull even as one hem lifts and the other sinks.
vec2 billow(vec2 p) {
  vec2 tail = uWake.xy - p;
  float run = smoothstep(-0.15, 0.1, tail.x) * (1.0 - smoothstep(0.16, 0.82, tail.x));
  float span = 0.088 + tail.x * 0.24;
  float seam = abs(tail.y) - span;
  float hem = mound(seam * 8.0);
  float sway = sin(tail.x * 17.0 - uWake.z);
  float force = uWake.w * run * hem;
  vec2 pull = vec2(0.038 + sway * 0.012, 0.019 * sway + tail.y * 0.054);
  return pull * force;
}

// A slow, scalloped cloud shadow leaves sunny strips between the squalls.
float squall(vec2 printAt) {
  float t = uCloud.x;
  float flow = printAt.x * 3.7 + printAt.y * 1.35 - t;
  float curl = sin(flow) + 0.43 * sin(flow * 2.0 + printAt.y * 5.0);
  float scallop = abs(sin(printAt.x * 8.4 - t * 2.0));
  float bank = smoothstep(-0.83, 1.0, curl + 0.48 * scallop);
  return uCloud.y * (0.63 + 0.37 * bank);
}

// Diffuse light on the canvas comes from the nearest point along the
// discharge. The small grid is dense enough for these soft penumbras.
vec2 castLight(vec2 p) {
  vec2 light = vec2(0.0);
  if (uEmber.z != 0.0) {
    vec2 ray = uChannel.zw-uChannel.xy;
    vec2 rel = p-uChannel.xy;
    float z = clamp(dot(rel,ray)/max(.0001,dot(ray,ray)),0.0,1.0);
    vec2 point = rel-ray*z;
    light.x = uEmber.z*mound(length(point)*3.26)*(.72+.27*z);
  }
  if (uEmber.w > 0.0) {
    vec2 flame = p-uEmber.xy;
    light.y = uEmber.w*mound(length(flame*vec2(3.5,4.7)));
  }
  return light;
}

void main() {
  // Collapse only whole rows behind the road. The last visible triangles
  // keep their original vertices, folds and interpolated paint coordinates.
  vec2 pin = vec2(aPosition.x, min(aPosition.y, uCloud.z));
  vec3 local = uTransformMatrix * vec3(pin, 1.0);
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * local).xy, 0.0, 1.0);
  vColor = uWorldColorAlpha * uColor;
  vec2 viewport = aUV * uPlane.xy;
  vec2 source = uSheet.xy + aUV * uSheet.zw;
  vec2 sheetSize = uPlane.xy / uSheet.zw;
  vec2 printAt = source * sheetSize;
  vec2 swell = uPulse.w != 0.0 ? buckle(viewport) : vec2(0.0);
  if (uWake.w > 0.0) swell += billow(viewport);
  vec2 edge = max(vec2(0.0), min(source, 1.0 - source) * sheetSize);
  vec2 hold = smoothstep(vec2(0.0), vec2(0.11), edge);
  vec2 limit = edge * 0.82;
  vec2 warp = clamp(swell * hold, -limit, limit) / sheetSize;
  vec2 base=clamp(source + warp, uPlane.zw, 1.0 - uPlane.zw);
  vPaint = base;
  vShade = uCloud.y > 0.0 ? squall(printAt) : 0.0;
  vLight = castLight(viewport);
}
`;

/** One sample of the painting, under the squall and the lightning. */
export const PAPER_FRAGMENT = `
in vec2 vPaint;
in float vShade;
in vec2 vLight;
in vec4 vColor;
uniform sampler2D uTexture;
uniform vec4 uHigh;
uniform vec4 uLow;
uniform vec4 uGlow;
out vec4 finalColor;

// Another time of day. The light changes from the zenith to the horizon,
// lamps and windows stay on, and the last of it hangs over the ground.
vec3 dusk(vec3 paint, float a) {
  float down = smoothstep(0.0, 1.0, vPaint.y / uLow.a);
  vec3 dim = paint * mix(uHigh.rgb, uLow.rgb, down);
  float lamp = smoothstep(0.66, 0.97, paint.r) * smoothstep(0.12, 0.5, paint.r - paint.b);
  dim = mix(dim, paint, lamp * uHigh.a * smoothstep(0.3, 0.7, down));
  float far = (vPaint.y - uLow.a) * 3.4;
  return dim + uGlow.rgb * exp(-far * far) * (a - 0.6 * dim);
}

void main() {
  vec4 ink = texture(uTexture, vPaint);
  if (uGlow.a > 0.0) ink.rgb = dusk(ink.rgb, ink.a);
  if (vShade > 0.0) {
    float wash = dot(ink.rgb, vec3(0.22, 0.64, 0.14));
    vec3 midnight = ink.rgb * vec3(0.15, 0.32, 0.4);
    midnight += vec3(0.02, 0.16, 0.18) * wash + vec3(0.022, 0.055, 0.096) * ink.a;
    ink.rgb = mix(ink.rgb, midnight, vShade);
  }
  vec3 fire = vec3(.68,.20,.034)*vLight.y;
  vec3 arc = vec3(.25,.45,.79)*max(0.0,vLight.x);
  arc += vec3(.57,.24,.87)*max(0.0,-vLight.x);
  ink.rgb += (fire + arc)*(ink.a - .42*ink.rgb);
  finalColor = vec4(clamp(ink.rgb, 0.0, ink.a), ink.a) * vColor;
}
`;
