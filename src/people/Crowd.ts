import * as THREE from 'three';
import type { Run } from '../core/Run';
import { seeded } from '../core/random';
import { HOME } from '../world/district/layout';
import type { PlaceLight } from '../world/district/light';
import { BODIES, has, JOINTS, PARTS, pictures, ready, restOf, shapes, type BodyName } from './bodies';
import type { Person } from './Person';
import { OWN } from './OwnBody';
import { COVERED, HEM, PART_OF } from './Outfit';
import { applyPose, makePose, groundOf, poseOf, stand, undoOf, type Motion } from './pose';
import { lit as lightBy, type AnyLight } from '../world/apartment/materials';
import { CASTS_LIVING, OUTLINE } from '../world/sun';
import { streetAt, type Outside } from '../geo/places';
import { quarterOf } from './Ways';

const ease = (from: number, to: number, seconds: number, quickness: number) => from + (to - from) * (1 - Math.exp(-quickness * seconds));
/** Metres from which on the simpler shape is enough. */
const FAR = 13;
/** Most people have found some kind of mask. */
const MASKS = ['#a9c3cf', '#a9c3cf', '#c9cbc6', '#c9cbc6', '#2b2d30', '#6d7a66', '#7d3f3a'] as const;

type Joints = { value: THREE.Matrix4[] };
/** What only the player's own body has: joints that are not drawn, and what is worn over each part. */
export interface Own { hidden: { value: number[] }; worn: { value: THREE.Vector4[] }; }
const BENDS = `attribute vec4 skinIndex, skinWeight;\nuniform mat4 uJoints[${JOINTS.length}];`;
const JOINT = 'mat4 joint = uJoints[int(skinIndex.x)] * skinWeight.x + uJoints[int(skinIndex.y)] * skinWeight.y + uJoints[int(skinIndex.z)] * skinWeight.z + uJoints[int(skinIndex.w)] * skinWeight.w;';

/** Lights a material by its place and bends it around a skeleton. The joints are sent with each drawing, as for the hands. */
function bent(material: THREE.MeshStandardMaterial, light: AnyLight | null, joints: Joints, part: (typeof PARTS)[number], own?: Own): THREE.MeshStandardMaterial {
  // A film set has lamps of its own.
  if (light) lightBy(material, light);
  const lit = material.onBeforeCompile, key = light ? material.customProgramCacheKey() : 'film';
  material.onBeforeCompile = (shader, renderer) => {
    lit.call(material, shader, renderer);
    shader.uniforms.uJoints = joints;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${BENDS}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${JOINT}\nobjectNormal = mat3(joint) * objectNormal;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (joint * vec4(position, 1.0)).xyz;');
    if (own) {
      Object.assign(shader.uniforms, { uHidden: own.hidden, uWorn: own.worn });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float uHidden[${JOINTS.length}];\nuniform vec4 uWorn[${COVERED.length}];\nconst int PART_OF[${JOINTS.length}] = int[](${PART_OF.join()});\nvarying float vHidden, vTall, vSide;\nvarying vec3 vParts;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          // How much of this place belongs to the arms, the hands and the feet. The rest is told apart by height.
          vParts = vec3(0.0); vTall = position.y; vSide = abs(position.x);
          for (int i = 0; i < 4; i++) { int part = PART_OF[int(skinIndex[i])]; if (part == 1) vParts.x += skinWeight[i]; else if (part == 2) vParts.y += skinWeight[i]; else if (part == 4) vParts.z += skinWeight[i]; }
          float rest = 1.0 - vParts.x - vParts.y - vParts.z, up = smoothstep(${(HEM - 0.03).toFixed(3)}, ${(HEM + 0.01).toFixed(3)}, position.y);
          float thick = uWorn[1].w * vParts.x + uWorn[2].w * vParts.y + uWorn[4].w * vParts.z + rest * mix(uWorn[3].w, uWorn[0].w, up);
          // The head is the right half of the picture. No jacket covers it.
          if (uv.x > 0.5) thick = 0.0;
          transformed += mat3(joint) * normal * thick;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHidden = uHidden[int(skinIndex.x)] * skinWeight.x + uHidden[int(skinIndex.y)] * skinWeight.y + uHidden[int(skinIndex.z)] * skinWeight.z + uHidden[int(skinIndex.w)] * skinWeight.w;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vHidden, vTall, vSide;\nvarying vec3 vParts;\nuniform vec4 uWorn[${COVERED.length}];`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHidden > 0.5) discard;');
      // Folds and seams of the clothes below still show, in the colour of what is worn over them.
      if (part === 'body') shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        if (vMapUv.x <= 0.5) {
          vec4 cloth = vParts.y > 0.62 ? uWorn[2] : vSide > 0.18 + 0.26 * max(0.0, 1.3 - vTall) && vTall > 0.6 ? uWorn[1] : vTall < 0.135 ? uWorn[4] : vTall > ${HEM.toFixed(3)} ? uWorn[0] : uWorn[3];
          float below = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), weave = 0.94 + 0.06 * sin(vMapUv.x * 2600.0) * sin(vMapUv.y * 2600.0);
          if (cloth.w > 0.0) diffuseColor.rgb = cloth.rgb * weave * (0.72 + 0.5 * smoothstep(0.0, 0.25, below));
        }`);
    }
    // The right half of the picture is the head: skin shines a little, clothes do not.
    if (part === 'body') shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = vMapUv.x > 0.5 ? 0.56 : 0.86;');
  };
  material.customProgramCacheKey = () => `person-${part}-${key}-${own ? 'own' : ''}`;
  return material;
}

/** The same body for the sun, which only asks where it is. */
export function silhouette(joints: Joints): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial(OUTLINE);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uJoints = joints;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${BENDS}`)
      .replace('#include <begin_vertex>', `${JOINT}\nvec3 transformed = (joint * vec4(position, 1.0)).xyz;`);
  };
  material.customProgramCacheKey = () => 'silhouette';
  return material;
}

/** The place whose light falls on somebody. */
const placeOf = ({ on, spot }: Person): Outside => (on === 'north' ? streetAt(...spot) : on);
export function dress(name: BodyName, part: (typeof PARTS)[number], cloth: string, light: AnyLight | null, joints: Joints, own?: Own): THREE.MeshStandardMaterial {
  const { colour, folds, hair } = pictures()[name];
  return bent(new THREE.MeshStandardMaterial(part === 'body' ? { map: colour, normalMap: folds } : part === 'hair' ? { map: hair, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.6 } : { color: cloth, side: THREE.DoubleSide, roughness: 0.92 }), light, joints, part, own);
}

/** One person as seen: a body with clothes, in the light of the place where they are. */
class PersonView {
  readonly object = new THREE.Group();
  /** Pictures since they came. */
  known = 0;
  private readonly joints = { value: JOINTS.map(() => new THREE.Matrix4()) };
  private readonly undo: THREE.Matrix4[];
  private readonly pose = makePose();
  private readonly ground: number;
  /** Near and far. */
  private readonly levels: { group: THREE.Group; meshes: { part: (typeof PARTS)[number]; mesh: THREE.Mesh }[] }[];
  private readonly outline: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly made = new Map<Outside, Partial<Record<(typeof PARTS)[number], THREE.Material>>>();
  private readonly motion: Motion;
  private readonly at = new THREE.Vector3();
  private readonly cloth: string;
  private yaw: number;
  private back = 0;

  constructor(readonly person: Person, readonly body: BodyName, private readonly light: (place: Outside) => PlaceLight, private readonly shadow: THREE.Mesh) {
    const { traits, life } = person, random = seeded(traits.look), masked = random() < 0.85;
    this.cloth = MASKS[Math.floor(random() * MASKS.length)]!;
    this.undo = undoOf(restOf(body));
    this.ground = groundOf(this.undo);
    this.levels = shapes[body].map((level) => {
      const group = new THREE.Group(), meshes = PARTS.filter((part) => has(body, part) && (part !== 'mask' || masked)).map((part) => ({ part, mesh: new THREE.Mesh(level[part]) }));
      for (const { mesh } of meshes) { mesh.userData.shared = true; group.add(mesh); }
      this.object.add(group);
      return { group, meshes };
    });
    this.outline = new THREE.Mesh(shapes[body][1]!.body, silhouette(this.joints));
    this.outline.layers.set(CASTS_LIVING);
    this.object.add(this.outline, shadow);
    this.object.scale.setScalar(0.965 + random() * 0.06);
    this.motion = { speed: 0, walked: person.walked, weak: traits.weak, sit: life.doing === 'sit' ? 1 : 0, ask: 0, search: 0, cough: 0, speak: 0, sinceCough: 99, look: 0, nod: 0, time: traits.look % 100 };
    this.at.set(...life.at);
    this.yaw = life.yaw;
    this.wear(placeOf(person));
  }

  private wear(floor: Outside): void {
    let set = this.made.get(floor);
    if (!set) this.made.set(floor, set = Object.fromEntries(this.levels[0]!.meshes.map(({ part }) => [part, dress(this.body, part, this.cloth, this.light(floor), this.joints)])));
    for (const { meshes } of this.levels) for (const { part, mesh } of meshes) mesh.material = set[part]!;
  }

  refresh(seconds: number, eye: readonly [number, number, number], back: number): void {
    const { person, motion: m, object, at } = this, { life, sinceCough } = person;
    this.wear(placeOf(person));
    if (Math.hypot(life.at[0] - at.x, life.at[2] - at.z) > 1.5) at.set(...life.at);
    at.set(ease(at.x, life.at[0], seconds, 14), ease(at.y, life.at[1], seconds, 9), ease(at.z, life.at[2], seconds, 14));
    this.yaw += Math.atan2(Math.sin(life.yaw - this.yaw), Math.cos(life.yaw - this.yaw)) * (1 - Math.exp(-10 * seconds));
    const near = Math.hypot(at.x - eye[0], at.z - eye[2]) < FAR;
    this.levels[0]!.group.visible = near; this.levels[1]!.group.visible = !near;
    m.time += seconds;
    m.speed = ease(m.speed, person.speed, seconds, 8);
    m.walked = ease(m.walked, person.walked, seconds, 14);
    m.sit = ease(m.sit, life.doing === 'sit' && person.speed < 0.1 ? 1 : 0, seconds, 2.6);
    m.ask = ease(m.ask, person.waiting || person.speaking || (life.doing === 'ask' && life.given) ? 1 : 0, seconds, 4);
    m.speak = ease(m.speak, person.speaking ? 1 : 0, seconds, 5);
    m.search = ease(m.search, life.doing === 'search' && !person.looking && person.speed < 0.1 ? 1 : 0, seconds, 2.6);
    m.sinceCough = sinceCough;
    m.cough = ease(m.cough, sinceCough < 1.7 ? 1 : 0, seconds, sinceCough < 1.7 ? 9 : 3);
    // Eyes first, then the body.
    const to = Math.atan2(at.x - eye[0], at.z - eye[2]), aside = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw));
    m.look = ease(m.look, person.looking && Math.abs(aside) < 1.9 ? aside : 0, seconds, 4);
    m.nod = ease(m.nod, person.looking ? 0.04 - m.sit * 0.35 : 0, seconds, 4);
    this.back = ease(this.back, back * m.sit, seconds, 5);
    applyPose(stand(poseOf(m, person.traits.voice, this.pose), restOf(this.body), m, this.ground), this.undo, this.joints.value);
    object.position.set(at.x + Math.sin(this.yaw) * this.back, at.y, at.z + Math.cos(this.yaw) * this.back);
    object.rotation.y = this.yaw;
    // Under a sitting body and the legs in front of it.
    this.shadow.position.z = -0.25 * m.sit;
    this.shadow.scale.set(1 + 0.3 * m.sit, 1, 1 + 0.75 * m.sit);
  }

  /** The shapes and pictures stay for the next one who looks like this. */
  dispose(): void { this.outline.material.dispose(); for (const set of this.made.values()) for (const one of Object.values(set)) one.dispose(); }
}

/** Draws everybody who can be seen. */
export class Crowd {
  readonly root = new THREE.Group();
  private readonly views = new Map<Person, PersonView>();
  private readonly shade = new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2);
  private readonly dark = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz / 0.42; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vAt; void main() { float d = length(vAt); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.5 * pow(max(0.0, 1.0 - d), 1.4)); }',
  });

  /** People who have just come, for the graphics card to get to know before they are seen. */
  readonly fresh: THREE.Object3D[] = [];
  private pause = 0;
  /** One of each material, so the graphics card knows them before the first person comes round a corner or into a shop. */
  private models: THREE.Group | null = null;

  constructor(private readonly run: Run) {}

  private prepare(): THREE.Group {
    const models = new THREE.Group(), none = { value: JOINTS.map(() => new THREE.Matrix4()) }, body = BODIES[0]!;
    for (const floor of ['street', 'block', 'avenue', 'park', 'grocery'] as const) for (const part of PARTS) models.add(new THREE.Mesh(shapes[body][1]![part], dress(body, part, MASKS[0], this.run.district.lightOf(floor), none)));
    const outline = new THREE.Mesh(shapes[body][1]!.body, silhouette(none));
    models.add(outline);
    models.visible = false;
    this.root.add(models);
    this.fresh.push(models);
    return models;
  }

  /** Nobody meets the same person twice at once, as long as there is somebody else. */
  private bodyFor({ traits }: Person): BodyName {
    const all = BODIES.filter((name) => name.startsWith(traits.voice) && name !== OWN), used = new Set([...this.views.values()].map((view) => view.body));
    for (let i = 0; i < all.length; i++) { const name = all[(traits.look + i) % all.length]!; if (!used.has(name)) return name; }
    return all[traits.look % all.length]!;
  }

  refresh(seconds: number): void {
    this.pause -= seconds;
    const { run, views } = this, { people, district } = run;
    if (!ready()) return;
    this.models ??= this.prepare();
    for (const [person, view] of views) if (!people.all.includes(person)) { this.root.remove(view.object); view.dispose(); views.delete(person); }
    for (const person of people.all) {
      const site = district.siteAt([person.life.at[0] - HOME[0], person.life.at[1] + 0.5 - HOME[1], person.life.at[2] - HOME[2]]);
      let view = views.get(person);
      if (!view) {
        // One after the other, and already while nobody can see them: getting dressed takes a moment.
        if (this.pause > 0) continue;
        this.pause = 0.12;
        const shadow = new THREE.Mesh(this.shade, this.dark);
        shadow.position.y = 0.012;
        view = new PersonView(person, this.bodyFor(person), (floor) => district.lightOf(floor), shadow);
        views.set(person, view);
        this.root.add(view.object);
        this.fresh.push(view.object);
      }
      // Not drawn before the graphics card has got to know them. They appear far away or out of sight anyway.
      view.object.visible = !!site?.visible && ++view.known > 12;
      if (!site?.visible) continue;
      view.refresh(seconds, run.eye, person.life.doing === 'sit' ? people.waysIn(quarterOf(person.on)).behind(person.spot) : 0);
    }
  }

  dispose(): void { for (const view of this.views.values()) view.dispose(); this.models?.children.forEach((one) => ((one as THREE.Mesh).material as THREE.Material).dispose()); this.shade.dispose(); this.dark.dispose(); this.root.removeFromParent(); }
}
