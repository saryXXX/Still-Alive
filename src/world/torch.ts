import * as THREE from 'three';

/** How many flames give light at once, the nearest first. The one in the hand is always among them. More than these are still seen burning. */
export const FLAMES = 6;
/** Open doors through which the light of one flame falls. */
export const WAYS = 4;
const many = <T>(n: number, make: () => T) => ({ value: Array.from({ length: n }, make) });

/**
 * The beam of the torch in the player's hand, and the light of every candle. Every room and the street work it out themselves
 * from these values, so no lamp has to be added to the scene, which would make every material be built again.
 */
export const TORCH = {
  /** Where it is, and how bright. 0 is off. */
  uTorchAt: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** Where it points. */
  uTorchTo: { value: new THREE.Vector3(0, 0, -1) },
  /** Where each flame is, and how bright. 0 is out. */
  uFlameAt: many(FLAMES, () => new THREE.Vector4()),
  /** The walls around it. */
  uFlameMin: many(FLAMES, () => new THREE.Vector3()), uFlameMax: many(FLAMES, () => new THREE.Vector3()),
  /** Height of what it stands on, which keeps the light from what is below. */
  uFlameBase: many(FLAMES, () => 0),
  /** Open doors in those walls: where the wall is, from where to where, and how open. More than 2 for a wall across X. */
  uFlameWay: many(FLAMES * WAYS, () => new THREE.Vector4()),
};

/** `torch(place, normal)` in world coordinates: a bright middle, a wide soft edge, and less with distance. Then the candles. */
export const TORCH_LIGHT = /* glsl */ `
  uniform vec4 uTorchAt; uniform vec3 uTorchTo;
  uniform vec4 uFlameAt[${FLAMES}]; uniform vec3 uFlameMin[${FLAMES}]; uniform vec3 uFlameMax[${FLAMES}]; uniform float uFlameBase[${FLAMES}]; uniform vec4 uFlameWay[${FLAMES * WAYS}];
  vec3 beam(vec3 p, vec3 n) {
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
  vec3 torch(vec3 p, vec3 n) {
    float sum = 0.0;
    for (int i = 0; i < ${FLAMES}; i++) {
      vec4 flame = uFlameAt[i];
      if (flame.w <= 0.0) continue;
      vec3 way = flame.xyz - p;
      float far = length(way), seen = 1.0;
      if (far > 11.0) continue;
      if (any(lessThan(p, uFlameMin[i])) || any(greaterThan(p, uFlameMax[i]))) {
        // Behind a wall: only what comes through an open door.
        seen = 0.0;
        for (int j = 0; j < ${WAYS}; j++) {
          vec4 door = uFlameWay[i * ${WAYS} + j];
          if (door.w <= 0.0) continue;
          bool x = door.w > 2.0;
          float here = x ? p.x : p.z, there = x ? flame.x : flame.z, share = (door.x - here) / (there - here);
          if (!(share > 0.0 && share < 1.0)) continue;
          vec3 at = p + way * share;
          float side = x ? at.z : at.x, soft = 0.03 + 0.1 * share;
          float gap = door.y + (door.z - door.y) * clamp(door.w - (x ? 2.0 : 0.0), 0.0, 1.0);
          seen = max(seen, smoothstep(door.y - soft, door.y + soft, side) * (1.0 - smoothstep(gap - soft, gap + soft, side)));
        }
        if (seen <= 0.0) continue;
      }
      // A table keeps the light from the floor around its legs.
      float base = uFlameBase[i];
      if (p.y < base - 0.05) seen *= smoothstep(0.12, 0.5, length(way.xz) * (flame.y - base) / max(flame.y - p.y, 0.01));
      sum += seen * flame.w * (0.88 * max(0.0, dot(n, way / max(far, 0.001))) + 0.12) * (1.0 - smoothstep(8.0, 11.0, far)) * 4.2 / (0.35 + 0.5 * far + 0.55 * far * far);
    }
    return vec3(1.0, 0.56, 0.24) * sum + beam(p, n);
  }
`;
