import * as THREE from 'three';
import { LAYERS } from './layers';

/** Everything solid, once for things seen from one side and once for things seen from both. */
const { oneSided: ONE_SIDED, twoSided: TWO_SIDED } = LAYERS;
// A hair further away than the thing itself: two programs of the graphics card may round the same corner differently, and then a surface would hide itself here and there.
const plain = (side: THREE.Side) => new THREE.MeshBasicMaterial({ side, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 4 });
const PASSES = [[ONE_SIDED, plain(THREE.FrontSide)], [TWO_SIDED, plain(THREE.DoubleSide)]] as const;

/** Marks what hides everything behind it. Things added later are still drawn, they only save no time. */
export function markSolid(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
    const { transparent, depthWrite, alphaTest, polygonOffset, side } = object.material as THREE.Material;
    if (!(object.material instanceof THREE.MeshStandardMaterial || object.material instanceof THREE.MeshBasicMaterial)) return;
    if (transparent || !depthWrite || alphaTest > 0 || polygonOffset || side === THREE.BackSide) return;
    object.layers.enable(side === THREE.DoubleSide ? TWO_SIDED : ONE_SIDED);
  });
}

/** Draws a scene. How far away everything is comes first, without colours, so that light is only worked out for what is really seen. */
export function drawWorld(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eyes: THREE.PerspectiveCamera): void {
  const { autoClear } = renderer, { background } = scene, { mask } = eyes.layers;
  for (const [layer, material] of PASSES) {
    eyes.layers.set(layer);
    scene.overrideMaterial = material;
    renderer.render(scene, eyes);
    renderer.autoClear = false;
    // Nothing moves between here and the last pass, so places are only worked out once.
    scene.matrixWorldAutoUpdate = false;
    scene.background = null;
  }
  scene.overrideMaterial = null;
  eyes.layers.mask = mask;
  renderer.render(scene, eyes);
  scene.matrixWorldAutoUpdate = true;
  renderer.autoClear = autoClear;
  scene.background = background;
}
