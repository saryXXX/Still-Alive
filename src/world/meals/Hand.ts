import { download } from '../../core/download';
import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';
import { KINDS, type GraspName } from './grasps';
import POSES from './poses.json';
import { Skeleton, mix, readHand, type HandData, type Pose } from './skeleton';

export async function loadHand(): Promise<HandData> {
  return readHand((await download('world/hand.mesh')).buffer);
}

/** How the hand holds something of this size. Between two sizes that were worked out, the joints are in between too. */
export function grasp(name: GraspName, size = 0): Pose {
  const list = POSES[name] as readonly (Pose & { size: number })[], sizes = KINDS[name].sizes;
  if (list.length !== sizes.length) throw new Error(`Run tools/solve-hands.mjs: ${name} is missing.`);
  // Thin things can be held in more than one way, and there is no way in between.
  if (name === 'pinch') return list.reduce((a, b) => (Math.abs(b.size - size) < Math.abs(a.size - size) ? b : a));
  let i = 0;
  while (i < list.length - 2 && list[i + 1]!.size < size) i++;
  const a = list[i]!, b = list[i + 1];
  return b ? mix(a, b, Math.max(0, Math.min(1, (size - a.size) / (b.size - a.size)))) : a;
}

/** Shared by all hands: the surface, sent to the graphics card once. */
export class HandShape {
  readonly geometry = new THREE.BufferGeometry();
  readonly skeleton: Skeleton;
  readonly undone: THREE.Matrix4[];

  constructor(data: HandData) {
    this.skeleton = new Skeleton(data);
    this.undone = this.skeleton.undone.map((m) => new THREE.Matrix4().fromArray(m));
    const { geometry } = this;
    geometry.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(data.joint, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(data.weight, 4, true));
    geometry.setIndex(new THREE.BufferAttribute(data.index, 1));
    geometry.computeVertexNormals();
  }
}

const HAND = 0, FOREARM = 25;
/** How far a wrist bends without pain, in radians: towards the palm or the back of the hand, and to the side. */
export const WRIST = { fold: 0.95, side: 0.5 } as const;
/** How far the wrist would have to bend for a forearm that comes from the direction `to`, given as the resting hand sees it. */
export const wristFor = (to: THREE.Vector3): { fold: number; side: number } => ({ fold: Math.atan2(to.x, to.y), side: Math.asin(Math.max(-1, Math.min(1, to.z / (to.length() || 1)))) });
const BACK = new THREE.Vector3(0, 1, 0);

/** One hand with its forearm. It bends at its joints and is placed beside whatever it holds. */
export class Hand {
  readonly object = new THREE.Group();
  /** Where the sleeve belongs: at the wrist, along positive Z towards the elbow. */
  readonly sleeve = new THREE.Group();
  private readonly mesh: THREE.Mesh;
  /** How every joint has moved from its rest. Sent with each drawing: a texture that changes every frame can be read half finished. */
  private readonly moved: THREE.Matrix4[];

  constructor(private readonly shape: HandShape, skin: THREE.Material, left = false) {
    this.moved = shape.undone.map(() => new THREE.Matrix4());
    this.mesh = new THREE.Mesh(shape.geometry, skin);
    // Its size is not known until it is bent, and it is always near the eyes.
    this.mesh.frustumCulled = false;
    this.mesh.onBeforeRender = () => {
      const joints = skin.userData.uJoints as { value: THREE.Matrix4[] } | undefined;
      if (joints) joints.value = this.moved;
    };
    this.object.add(this.mesh, this.sleeve);
    // A left hand is a right hand in the mirror.
    if (left) this.object.scale.x = -1;
  }

  /** `elbow` is the place of the elbow, in the space of the held thing (for a left hand: mirrored). */
  pose({ at, turn, bend }: Pose, elbow: THREE.Vector3): void {
    const { mesh, moved, sleeve } = this, { skeleton, undone } = this.shape;
    mesh.position.fromArray(at);
    mesh.quaternion.fromArray(turn);
    const joints = skeleton.joints(bend);
    joints.forEach((m, i) => moved[i]!.fromArray(m).multiply(undone[i]!));
    // The forearm turns towards the elbow around the wrist, as far as a wrist can.
    const wrist = new THREE.Vector3().fromArray(joints[HAND]!, 12);
    const to = elbow.clone().sub(mesh.position).applyQuaternion(mesh.quaternion.clone().invert()).sub(wrist).normalize();
    const { fold, side } = wristFor(to), soft = (v: number, most: number) => most * Math.tanh(v / most), f = soft(fold, WRIST.fold), s = soft(side, WRIST.side);
    const swing = new THREE.Quaternion().setFromUnitVectors(BACK, new THREE.Vector3(Math.sin(f) * Math.cos(s), Math.cos(f) * Math.cos(s), Math.sin(s)));
    moved[FOREARM]!.makeRotationFromQuaternion(swing).setPosition(wrist).multiply(new THREE.Matrix4().makeTranslation(-wrist.x, -wrist.y, -wrist.z));
    mesh.updateMatrix();
    sleeve.position.copy(wrist).applyMatrix4(mesh.matrix);
    sleeve.quaternion.copy(mesh.quaternion).multiply(swing).multiply(ALONG);
  }
}
const ALONG = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), BACK);

// ---------------------------------------------------------------- skin

const list = (values: readonly (readonly number[])[]) => `vec3[](${values.map((v) => `vec3(${v.map((x) => x.toFixed(5)).join()})`).join()})`;

/**
 * One for each side, because its joints are sent once for each material and picture.
 * Skin on top of the lighting the rooms use. Everything is worked out from where a point of the hand rests, so it stays in place when the
 * hand moves: pores, folds at every joint, lines in the palm, veins, redder knuckles and fingertips, and nails.
 */
/** Red, green and blue of the gloves, and 1 while some are worn. */
export const GLOVES = { value: new THREE.Vector4() };

/** What is worn over the flannel shirt, as with the gloves. */
export const JACKET = { value: new THREE.Vector4() };
/** The sleeve in front of the eyes: checked flannel, or plain cloth of the jacket over it. */
export function makeSleeve(base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const sleeve = base.clone(), light = base.onBeforeCompile;
  sleeve.onBeforeCompile = (shader, renderer) => {
    light.call(base, shader, renderer);
    shader.uniforms.uJacket = JACKET;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uJacket;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (uJacket.w > 0.5) diffuseColor.rgb = uJacket.rgb * (0.85 + 1.4 * dot(diffuseColor.rgb, vec3(0.333)));');
  };
  sleeve.customProgramCacheKey = () => 'sleeve';
  return sleeve;
}

export function makeSkin(base: THREE.MeshStandardMaterial, data: HandData): THREE.MeshStandardMaterial {
  const skin = base.clone(), light = base.onBeforeCompile;
  const uJoints = { value: data.rest.map(() => new THREE.Matrix4()) };
  skin.userData.uJoints = uJoints;
  skin.vertexColors = false;
  skin.roughness = 0.6;
  const column = (j: number, c: number): Vec3 => data.rest[j]!.slice(c * 4, c * 4 + 3) as unknown as Vec3;
  const bending = [2, 3, 6, 7, 8, 11, 12, 13, 16, 17, 18, 21, 22, 23], ends = [3, 8, 13, 18, 23];
  const long = (j: number) => Math.hypot(...column(j, 3).map((v, k) => v - column(j + 1, 3)[k]!));
  const FUNCTIONS = /* glsl */ `
    varying vec3 vRest, vRestNormal;
    const vec3 J_AT[14] = ${list(bending.map((j) => column(j, 3)))};
    const vec3 J_BACK[14] = ${list(bending.map((j) => column(j, 2)))};
    const vec3 J_UP[14] = ${list(bending.map((j) => column(j, 1)))};
    const vec3 E_AT[5] = ${list(ends.map((j) => column(j + 1, 3)))};
    const vec3 E_BACK[5] = ${list(ends.map((j) => column(j, 2)))};
    const vec3 E_UP[5] = ${list(ends.map((j) => column(j, 1)))};
    const float E_WIDE[5] = float[](${ends.map((j) => (j === 3 ? 0.0069 : j === 23 ? 0.0045 : 0.0055).toFixed(4)).join()});
    const float E_LONG[5] = float[](${ends.map((j) => Math.min(0.0125, long(j) * 0.95).toFixed(4)).join()});
    float sHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float sNoise(vec3 p) {
      vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(sHash(i), sHash(i + vec3(1, 0, 0)), f.x), mix(sHash(i + vec3(0, 1, 0)), sHash(i + vec3(1, 1, 0)), f.x), f.y),
        mix(mix(sHash(i + vec3(0, 0, 1)), sHash(i + vec3(1, 0, 1)), f.x), mix(sHash(i + vec3(0, 1, 1)), sHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }
    /** Small cells with grooves between them, like skin seen closely. */
    float sCells(vec3 p) {
      vec3 i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
        vec3 g = vec3(x, y, z), q = i + g; vec3 r = g + 0.2 + 0.6 * vec3(sHash(q), sHash(q + 17.0), sHash(q + 41.0)) - f;
        float d = dot(r, r); if (d < a) { b = a; a = d; } else b = min(b, d);
      }
      return sqrt(b) - sqrt(a);
    }
    /** Metres in one pixel. A line that is thinner becomes wider and weaker, instead of breaking into dots. */
    float sPixel = 0.0;
    float sLine(float d, float wide) { float w = max(wide, sPixel * 0.85); return exp(-d * d / (w * w)) * wide / w; }
    /** A line in the palm, given by three points along the hand (y) and across it (z). */
    float sBow(vec2 p, vec2 a, vec2 b, vec2 c, float wide) {
      float best = 1.0;
      for (int i = 0; i < 6; i++) { float t = float(i) / 6.0, u = t + 1.0 / 6.0; vec2 q = mix(mix(a, b, t), mix(b, c, t), t), r = mix(mix(a, b, u), mix(b, c, u), u) - q; best = min(best, length(p - q - r * clamp(dot(p - q, r) / dot(r, r), 0.0, 1.0))); }
      return sLine(best, wide);
    }
    /** Fills in height (metres), redness, nail, and how deep a fold is. */
    void skinAt(vec3 p, vec3 n, float pixel, out float height, out float warm, out float nail, out float fold, out float moon) {
      float back = smoothstep(-0.25, 0.4, n.x);
      sPixel = pixel;
      height = 0.0; fold = 0.0; warm = 0.0; nail = 0.0; moon = 0.0;
      float wander = sNoise(p * 420.0) - 0.5;
      for (int i = 0; i < 14; i++) {
        vec3 q = p - J_AT[i]; float d = dot(q, J_BACK[i]), up = dot(q, J_UP[i]), off = length(q - J_BACK[i] * d);
        if (abs(d) > 0.014 || off > 0.0155) continue;
        float top = smoothstep(-0.25, 0.5, dot(n, J_UP[i])), under = smoothstep(-0.1, 0.55, -dot(n, J_UP[i])), knuckle = (i == 2 || i == 5 || i == 8 || i == 11) ? 1.0 : 0.0;
        float w = d + wander * 0.0011;
        // On top: a bundle of short wrinkles. Below: one or two deep folds.
        float wrinkles = (sLine(w, 0.00034) + 0.8 * sLine(w - 0.0017, 0.0003) + 0.8 * sLine(w + 0.0016, 0.0003) + 0.5 * sLine(w - 0.0034, 0.00028) + 0.5 * sLine(w + 0.0032, 0.00028)) * top * (1.0 - 0.75 * knuckle);
        float folds = (sLine(w + 0.0006, 0.00042) + 0.55 * sLine(w - 0.0016, 0.00034)) * under * (1.0 - knuckle);
        height -= 0.00016 * wrinkles + 0.00034 * folds;
        fold = max(fold, max(wrinkles * 0.45, folds * 0.9));
        warm = max(warm, top * sLine(d, 0.0062) * (0.62 - 0.12 * knuckle));
      }
      for (int i = 0; i < 5; i++) {
        vec3 q = p - E_AT[i]; float along = dot(q, E_BACK[i]), up = dot(q, E_UP[i]);
        if (along > 0.02 || along < -0.012 || length(q) > 0.022) continue;
        vec3 side = cross(E_UP[i], E_BACK[i]); float s = dot(q, side);
        warm = max(warm, 0.75 * (1.0 - smoothstep(0.004, 0.013, along)));
        // The nail: straight sides, round at its root and at its tip.
        float tip = -0.0052, root = tip + E_LONG[i], middle = (tip + root) * 0.5, half_ = (root - tip) * 0.5;
        vec2 e = abs(vec2(s, along - middle)) - vec2(E_WIDE[i], half_) + 0.0034;
        float edge = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.0034, faces = smoothstep(0.12, 0.3, dot(n, E_UP[i]));
        if (edge < 0.004 && faces > 0.0) {
          float in_ = smoothstep(max(0.00018, pixel * 0.6), -max(0.00018, pixel * 0.6), edge) * faces;
          nail = max(nail, in_);
          // The skin stands up around it like a frame.
          height += faces * (0.00026 * sLine(edge - 0.00075, 0.0007) - 0.0003 * sLine(edge, 0.00026));
          fold = max(fold, faces * 0.55 * sLine(edge, 0.0003));
          moon = max(moon, in_ * smoothstep(0.0024, 0.0016, length(vec2(s * 0.62, along - root))));
          moon = max(moon, in_ * 0.55 * smoothstep(tip + 0.001 + pixel, tip + 0.0004, along - s * s * 34.0));
        }
      }
      float flat_ = 1.0 - nail, palm = 1.0 - back;
      // The three large lines of a palm.
      if (palm > 0.05 && p.y > -0.045 && p.y < 0.05) {
        float lines = max(max(sBow(p.yz, vec2(-0.018, -0.032), vec2(-0.004, 0.012), vec2(0.044, 0.004), 0.0006), sBow(p.yz, vec2(-0.016, -0.03), vec2(0.0, 0.004), vec2(0.012, 0.046), 0.0005)), sBow(p.yz, vec2(-0.034, 0.002), vec2(-0.008, 0.02), vec2(-0.004, 0.054), 0.0005));
        height -= 0.0002 * lines * palm; fold = max(fold, 0.42 * lines * palm);
      }
      // Tendons and veins on the back of the hand.
      if (back > 0.05 && p.y > -0.03) {
        float vein = sLine(sNoise(vec3(p.y * 26.0, p.z * 58.0, 3.0)) - 0.5, 0.055) * smoothstep(-0.03, -0.005, p.y);
        height += 0.00022 * vein * back;
        moon -= 0.6 * vein * back;
      }
      // Pores only where a pixel is smaller than they are; further away they would be noise.
      float near_ = clamp((0.00042 - pixel) / 0.00026, 0.0, 1.0);
      if (near_ > 0.0) height += flat_ * near_ * 0.00004 * smoothstep(0.0, 0.32, sCells(p * 1050.0));
      warm += 0.34 * palm * (0.4 + sNoise(p * 95.0)) + 0.26 * (sNoise(p * 62.0) - 0.4);
    }
  `;
  skin.onBeforeCompile = (shader, renderer) => {
    light.call(base, shader, renderer);
    Object.assign(shader.uniforms, { uJoints, uGloves: GLOVES });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest, vRestNormal;\nattribute vec4 skinIndex, skinWeight;\nuniform mat4 uJoints[${data.rest.length}];`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        mat4 joint = uJoints[int(skinIndex.x)] * skinWeight.x + uJoints[int(skinIndex.y)] * skinWeight.y + uJoints[int(skinIndex.z)] * skinWeight.z + uJoints[int(skinIndex.w)] * skinWeight.w;
        vRest = position; vRestNormal = normal; objectNormal = mat3(joint) * objectNormal;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (joint * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec4 uGloves;\n${FUNCTIONS}`)
      .replace('#include <color_fragment>', /* glsl */ `
        float sHeight, sWarm, sNail, sFold, sMoon;
        skinAt(vRest, normalize(vRestNormal), length(fwidth(vRest)), sHeight, sWarm, sNail, sFold, sMoon);
        float sVein = max(0.0, -sMoon), sPale = max(0.0, sMoon);
        vec3 tone = mix(vec3(0.475, 0.262, 0.172), vec3(0.47, 0.196, 0.13), clamp(sWarm, 0.0, 1.0));
        tone *= 0.94 + 0.12 * sNoise(vRest * 170.0);
        tone = mix(tone, vec3(0.33, 0.235, 0.2), 0.42 * sVein);
        tone = mix(tone, vec3(0.2, 0.074, 0.046), 0.62 * sFold);
        tone = mix(tone, mix(vec3(0.56, 0.31, 0.245), vec3(0.66, 0.5, 0.42), sPale), sNail);
        if (uGloves.w > 0.5) {
          // Leather: grain instead of pores, darker in the folds, and no nails.
          tone = uGloves.rgb * (0.86 + 0.22 * sNoise(vRest * 240.0) + 0.1 * sNoise(vRest * 60.0)) * (1.0 - 0.45 * sFold);
          sNail = 0.0; sHeight *= 0.6;
        }
        diffuseColor.rgb = tone;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + 0.12 * sFold, 0.3, sNail);')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          // Slopes of the height, faded out where the details are smaller than a pixel.
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx);
          float det = dot(dx, r1), fine = clamp(0.0009 / max(length(dx), 1e-6), 0.0, 1.0);
          vec3 slope = sign(det) * (dFdx(sHeight) * r1 + dFdy(sHeight) * r2) * fine;
          normal = normalize(abs(det) * normal - slope * faceDirection);
        }`)
      // Light goes a little way through skin: shadows on it have a warm edge.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (uGloves.w < 0.5) reflectedLight.indirectDiffuse += reflectedLight.directDiffuse * vec3(0.12, 0.035, 0.02) + reflectedLight.indirectDiffuse * vec3(0.1, 0.02, 0.01);');
  };
  skin.customProgramCacheKey = () => 'hand';
  return skin;
}
