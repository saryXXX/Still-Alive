import * as THREE from 'three';
import type { Run } from '../core/Run';
import { HOME } from '../world/district/layout';
import type { Materials } from '../world/apartment/materials';
import { JOINTS, makeFigure, type Figure } from './figure';
import type { Person } from './Person';
import { applyStance, stanceOf, type Motion } from './pose';
import { CASTS_LIVING, OUTLINE } from '../world/sun';
import type { Floor } from './Ways';

const ease = (from: number, to: number, seconds: number, quickness: number) => from + (to - from) * (1 - Math.exp(-quickness * seconds));

/** Bends a material of a place around a skeleton. The joints are sent with each drawing, as for the hands. */
function bent(base: THREE.MeshStandardMaterial, joints: { value: THREE.Matrix4[] }): THREE.MeshStandardMaterial {
  const material = base.clone(), light = base.onBeforeCompile, key = base.customProgramCacheKey();
  material.toneMapped = base.toneMapped;
  material.onBeforeCompile = (shader, renderer) => {
    light.call(base, shader, renderer);
    shader.uniforms.uJoints = joints;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 skinIndex, skinWeight;\nuniform mat4 uJoints[${JOINTS.length}];`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        mat4 joint = uJoints[int(skinIndex.x)] * skinWeight.x + uJoints[int(skinIndex.y)] * skinWeight.y + uJoints[int(skinIndex.z)] * skinWeight.z + uJoints[int(skinIndex.w)] * skinWeight.w;
        objectNormal = mat3(joint) * objectNormal;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (joint * vec4(position, 1.0)).xyz;');
  };
  material.customProgramCacheKey = () => `person-${key}`;
  return material;
}

/** The same body for the sun, which only asks where it is. */
function silhouette(joints: { value: THREE.Matrix4[] }): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial(OUTLINE);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uJoints = joints;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 skinIndex, skinWeight;\nuniform mat4 uJoints[${JOINTS.length}];`)
      .replace('#include <begin_vertex>', `mat4 joint = uJoints[int(skinIndex.x)] * skinWeight.x + uJoints[int(skinIndex.y)] * skinWeight.y + uJoints[int(skinIndex.z)] * skinWeight.z + uJoints[int(skinIndex.w)] * skinWeight.w;
        vec3 transformed = (joint * vec4(position, 1.0)).xyz;`);
  };
  material.customProgramCacheKey = () => 'silhouette';
  return material;
}

/** One person as seen: a body with clothes, in the light of the place where they are. */
class PersonView {
  readonly object = new THREE.Group();
  private readonly joints = { value: JOINTS.map(() => new THREE.Matrix4()) };
  private readonly figure: Figure;
  private readonly cloth: THREE.Mesh;
  private readonly skin: THREE.Mesh;
  private readonly outline: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly made = new Map<Floor, [THREE.Material, THREE.Material]>();
  private readonly motion: Motion;
  private readonly at = new THREE.Vector3();
  private yaw: number;
  private back = 0;

  constructor(readonly person: Person, private readonly materials: (floor: Floor) => Materials, private readonly shadow: THREE.Mesh) {
    const { traits, life } = person;
    this.figure = makeFigure(traits.look, traits.voice);
    this.cloth = new THREE.Mesh(this.figure.cloth);
    this.skin = new THREE.Mesh(this.figure.skin);
    this.outline = new THREE.Mesh(this.figure.cloth, silhouette(this.joints));
    this.outline.layers.set(CASTS_LIVING);
    this.object.add(this.cloth, this.skin, this.outline, shadow);
    this.object.scale.setScalar((traits.voice === 'f' ? 0.94 : 1.01) + ((traits.look % 13) / 13) * 0.05);
    this.motion = { speed: 0, walked: person.walked, weak: traits.weak, sit: life.doing === 'sit' ? 1 : 0, ask: 0, search: 0, cough: 0, look: 0, nod: 0, time: traits.look % 100 };
    this.at.set(...life.at);
    this.yaw = life.yaw;
  }

  refresh(seconds: number, eye: readonly [number, number, number], back: number): void {
    const { person, motion: m, object, at } = this, { life, sinceCough } = person;
    let set = this.made.get(person.on);
    if (!set) { const { wool, matte } = this.materials(person.on); this.made.set(person.on, set = [bent(wool as THREE.MeshStandardMaterial, this.joints), bent(matte as THREE.MeshStandardMaterial, this.joints)]); }
    this.cloth.material = set[0]; this.skin.material = set[1];
    if (Math.hypot(life.at[0] - at.x, life.at[2] - at.z) > 1.5) at.set(...life.at);
    at.set(ease(at.x, life.at[0], seconds, 14), ease(at.y, life.at[1], seconds, 9), ease(at.z, life.at[2], seconds, 14));
    this.yaw += Math.atan2(Math.sin(life.yaw - this.yaw), Math.cos(life.yaw - this.yaw)) * (1 - Math.exp(-10 * seconds));
    m.time += seconds;
    m.speed = ease(m.speed, person.speed, seconds, 8);
    m.walked = ease(m.walked, person.walked, seconds, 14);
    m.sit = ease(m.sit, life.doing === 'sit' && person.speed < 0.1 ? 1 : 0, seconds, 2.6);
    m.ask = ease(m.ask, person.waiting || (life.doing === 'ask' && life.given) ? 1 : 0, seconds, 4);
    m.search = ease(m.search, life.doing === 'search' && !person.looking ? 1 : 0, seconds, 3);
    m.cough = ease(m.cough, sinceCough < 1.3 ? 1 : 0, seconds, sinceCough < 1.3 ? 11 : 4);
    // Eyes first, then the body.
    const to = Math.atan2(at.x - eye[0], at.z - eye[2]), aside = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw));
    m.look = ease(m.look, person.looking && Math.abs(aside) < 1.9 ? aside : 0, seconds, 4);
    m.nod = ease(m.nod, person.looking ? 0.08 + m.sit * 0.22 : 0, seconds, 4);
    this.back = ease(this.back, back * m.sit, seconds, 5);
    applyStance(stanceOf(m), this.joints.value);
    object.position.set(at.x + Math.sin(this.yaw) * this.back, at.y, at.z + Math.cos(this.yaw) * this.back);
    object.rotation.y = this.yaw;
    // Under a sitting body and the legs in front of it.
    this.shadow.position.z = -0.3 * m.sit;
    this.shadow.scale.set(1 + 0.3 * m.sit, 1, 1 + 0.75 * m.sit);
  }

  dispose(): void { this.outline.material.dispose(); this.figure.cloth.dispose(); this.figure.skin.dispose(); for (const pair of this.made.values()) for (const one of pair) one.dispose(); }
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

  /** One of each material, so the graphics card knows them before the first person comes round a corner. */
  private readonly models: THREE.Mesh[] = [];
  private readonly none = { value: JOINTS.map(() => new THREE.Matrix4()) };
  private pause = 0;

  constructor(private readonly run: Run) {
    const { cloth } = makeFigure(1, 'm');
    for (const floor of ['street', 'grocery', 'pharmacy'] as const) for (const name of ['wool', 'matte'] as const) {
      const model = new THREE.Mesh(cloth, bent(run.district.made(floor)[name] as THREE.MeshStandardMaterial, this.none));
      model.visible = false;
      this.models.push(model);
      this.root.add(model);
    }
  }

  refresh(seconds: number): void {
    this.pause -= seconds;
    const { run, views } = this, { people, district } = run;
    for (const [person, view] of views) if (!people.all.includes(person)) { this.root.remove(view.object); view.dispose(); views.delete(person); }
    for (const person of people.all) {
      const site = district.siteAt([person.life.at[0] - HOME[0], person.life.at[1] + 0.5 - HOME[1], person.life.at[2] - HOME[2]]);
      let view = views.get(person);
      if (!view) {
        // One after the other, and already while nobody can see them: making clothes takes a moment.
        if (this.pause > 0) continue;
        this.pause = 0.12;
        const shadow = new THREE.Mesh(this.shade, this.dark);
        shadow.position.y = 0.012;
        view = new PersonView(person, (floor) => district.made(floor), shadow);
        views.set(person, view);
        this.root.add(view.object);
      }
      view.object.visible = !!site?.visible;
      if (!site?.visible) continue;
      view.refresh(seconds, run.eye, person.life.doing === 'sit' ? people.ways.behind(person.spot) : 0);
    }
  }

  dispose(): void { for (const view of this.views.values()) view.dispose(); this.models[0]!.geometry.dispose(); for (const { material } of this.models) (material as THREE.Material).dispose(); this.shade.dispose(); this.dark.dispose(); this.root.removeFromParent(); }
}
