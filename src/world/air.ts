/** Light and haze of the city, shared by the far buildings and the street. */
export const AIR = /* glsl */ `
  uniform vec3 uHorizon, uSun, uAmbient;
  uniform float uGain, uReady;
  varying vec3 vWorld;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  vec3 shine(vec3 n) {
    float side = max(dot(n, normalize(vec3(-0.62, 0.42, 0.5))), 0.0);
    // Streets are darker near the ground.
    float occlusion = mix(0.52, 1.0, smoothstep(0.0, 24.0, vWorld.y));
    return (uAmbient * (1.45 + 0.35 * n.y) + uSun * side) * occlusion;
  }

  vec3 throughAir(vec3 color) {
    float haze = 1.0 - exp(-pow(length(vWorld - cameraPosition) * 0.0043, 1.35));
    float low = exp(-max(vWorld.y, 0.0) * 0.022);
    color = mix(color, uHorizon * 0.92, clamp(max(haze * (0.62 + 0.5 * low), 1.0 - uReady), 0.0, 1.0));
    color *= uGain;
    // One step of noise hides banding in the dark sky and haze.
    return color + (hash(gl_FragCoord.xy) - 0.5) / 160.0;
  }
`;
