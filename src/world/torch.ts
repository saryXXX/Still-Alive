import * as THREE from 'three';

/**
 * The beam of the torch in the player's hand. Every room and the street work it out themselves from these values,
 * so no lamp has to be added to the scene, which would make every material be built again.
 */
export const TORCH = {
  /** Where it is, and how bright. 0 is off. */
  uTorchAt: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** Where it points. */
  uTorchTo: { value: new THREE.Vector3(0, 0, -1) },
};

/** `torch(place, normal)` in world coordinates: a bright middle, a wide soft edge, and less with distance. */
export const TORCH_LIGHT = /* glsl */ `
  uniform vec4 uTorchAt; uniform vec3 uTorchTo;
  vec3 torch(vec3 p, vec3 n) {
    if (uTorchAt.w <= 0.0) return vec3(0.0);
    vec3 way = p - uTorchAt.xyz;
    float far = length(way), along = dot(way, uTorchTo) / max(far, 0.001);
    if (along < 0.7) return vec3(0.0);
    vec3 to = way / max(far, 0.001);
    float beam = 0.16 * smoothstep(0.76, 0.9, along) + 0.34 * smoothstep(0.88, 0.965, along) + 0.9 * smoothstep(0.962, 0.996, along);
    // The glass throws a faint ring around the middle, as cheap torches do.
    beam += 0.05 * smoothstep(0.012, 0.0, abs(along - 0.95));
    // The ground ahead is hit at a flat angle. It still has to be seen.
    float facing = pow(max(0.0, dot(n, -to)), 0.65);
    return vec3(1.0, 0.9, 0.72) * uTorchAt.w * beam * facing * 28.0 / (1.0 + 0.95 * far + 0.15 * far * far);
  }
`;
