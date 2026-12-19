/**
 * Deform the print, keeping the physical rectangle pinned. All distances are
 * in short-side units. The larger sheet slides behind the viewport, carrying
 * its scored folds with it. Only the propagating load is tied to the contact.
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
out vec4 vCrease;
out vec4 vColor;

float mound(float x) {
  float h = max(0.0, 1.0 - x*x);
  return h*h;
}

// The front lifts the hills. A smaller trough drags them back. At the
// crest each half of a pleat tilts the other way, like a paper fan.
vec4 buckle(vec2 p, float score) {
  vec2 delta = p - uPulse.xy;
  float radius = length(delta);
  float ahead = radius - uPulse.z;
  float crest = mound(ahead * 4.25);
  float trough = mound((ahead + 0.26) * 3.34);
  float load = uPulse.w * (crest - 0.54 * trough);
  float folded = uPulse.w * max(crest, 0.68 * trough);
  float ridge = 4.0 * abs(fract(score) - 0.5) - 1.0;
  vec2 kick = vec2(0.0, 0.019) - delta * (0.046 / max(0.16, radius));
  vec2 crimp = vec2(0.023, 0.018) * ridge;
  return vec4(kick * load + crimp * folded, abs(folded), load * 0.047);
}

// The two hems of the wake run backwards from the pony's shoulders.
// Keep the horizontal pull even as one hem lifts and the other sinks.
vec3 billow(vec2 p) {
  vec2 tail = uWake.xy - p;
  float run = smoothstep(-0.15, 0.1, tail.x) * (1.0 - smoothstep(0.16, 0.82, tail.x));
  float span = 0.088 + tail.x * 0.24;
  float seam = abs(tail.y) - span;
  float hem = mound(seam * 8.0);
  float sway = sin(tail.x * 17.0 - uWake.z);
  float force = uWake.w * run * hem;
  vec2 pull = vec2(0.038 + sway * 0.012, 0.019 * sway + tail.y * 0.054);
  float lip = mound((seam - 0.05) * 16.0) - mound((seam + 0.016) * 16.0);
  float glint = force * (0.043 + 0.037 * sway) + lip * (0.072 * run * uWake.w);
  return vec3(pull * force, glint);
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
  vec4 fold = vec4(0.0);
  float score = 0.0;
  if (uPulse.w != 0.0) {
    float kink = abs(fract(printAt.y * 1.2 + printAt.x * 0.14) - 0.5);
    score = printAt.x * 3.46 + kink * 0.72 + 0.074 * sin(dot(printAt, vec2(5.3, 7.5)));
    fold = buckle(viewport, score);
  }
  vec3 air = uWake.w > 0.0 ? billow(viewport) : vec3(0.0);
  vec2 edge = max(vec2(0.0), min(source, 1.0 - source) * sheetSize);
  vec2 hold = smoothstep(vec2(0.0), vec2(0.11), edge);
  vec2 limit = edge * 0.82;
  vec2 warp = clamp((fold.xy + air.xy) * hold, -limit, limit) / sheetSize;
  vec2 base=clamp(source + warp, uPlane.zw, 1.0 - uPlane.zw);
  vPaint = base;
  float shadow = uCloud.y > 0.0 ? squall(printAt) : 0.0;
  vCrease = vec4(score, fold.z, fold.w + air.z, shadow);
  vLight = castLight(viewport);
}
`;

/**
 * A narrow cream rim, blue-grey crease and a displaced red printing plate.
 * The plate is the only extra sample, gated uniformly per draw. No gradients,
 * scene copy, filter or precision-dependent noise.
 */
export const PAPER_FRAGMENT = `
in vec2 vPaint;
in vec4 vCrease;
in vec2 vLight;
in vec4 vColor;
uniform sampler2D uTexture;
uniform vec4 uInk;
out vec4 finalColor;

void main() {
  vec2 at = vPaint;
  vec4 ink = texture(uTexture, at);
  if (uInk.x > 0.5) {
    float strength = vCrease.y;
    if (uInk.x > 1.5) {
      vec2 offset = vec2(min(uInk.z, at.x + uInk.y * strength), at.y);
      vec4 plate = texture(uTexture, offset);
      ink.rb = mix(ink.rb, plate.rb, vec2(0.89, 0.27));
    }
    float leaf = fract(vCrease.x);
    float spine = abs(leaf * 2.0 - 1.0);
    float lip = smoothstep(1.0 - uInk.w, 1.0, spine);
    float groove = 1.0 - smoothstep(0.0, 0.23, spine);
    float tilt = (smoothstep(0.455, 0.545, leaf) - 0.5) * (1.0 - lip);
    float trim = smoothstep(0.66, 1.0, spine) * (1.0 - lip);
    ink.rgb *= 1.0 + strength * (0.26 * tilt - 0.27 * groove - 0.21 * trim);
    vec3 paper = vec3(1.0, 0.958, 0.77) * ink.a;
    ink.rgb = mix(ink.rgb, paper, min(0.97, strength * lip));
  }
  ink.rgb += vec3(1.0, 0.94, 0.72) * (vCrease.z * ink.a);
  if (vCrease.w > 0.0) {
    float wash = dot(ink.rgb, vec3(0.22, 0.64, 0.14));
    vec3 midnight = ink.rgb * vec3(0.15, 0.32, 0.4);
    midnight += vec3(0.02, 0.16, 0.18) * wash + vec3(0.022, 0.055, 0.096) * ink.a;
    ink.rgb = mix(ink.rgb, midnight, vCrease.w);
  }
  vec3 fire = vec3(.68,.20,.034)*vLight.y;
  vec3 arc = vec3(.25,.45,.79)*max(0.0,vLight.x);
  arc += vec3(.57,.24,.87)*max(0.0,-vLight.x);
  ink.rgb += (fire + arc)*(ink.a - .42*ink.rgb);
  finalColor = vec4(clamp(ink.rgb, 0.0, ink.a), ink.a) * vColor;
}
`;
