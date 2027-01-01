import * as THREE from 'three';
import { LAYERS } from './layers';

/** Pieces and pictures that are sent to the graphics card before each drawing. */
const EACH = { meshes: 5, corners: 60_000 } as const;

/** Sends places nobody has seen yet to the graphics card, a little before each drawing, so that the first look at them does not stutter. */
export class Warmer {
  private readonly textures: THREE.Texture[] = [];
  private readonly meshes: THREE.Mesh[] = [];
  private readonly eyes = new THREE.PerspectiveCamera();

  private readonly known = new Set<unknown>();
  /** Pieces whose surfaces the graphics card is building beside the game. Drawn before that is done, they would stop the picture for up to a second each. */
  private building: { meshes: THREE.Mesh[]; ready: boolean } | null = null;

  constructor(roots: readonly THREE.Object3D[], later: readonly THREE.Object3D[] = []) {
    this.eyes.layers.set(LAYERS.warm);
    this.add(roots, new Set(later));
  }

  /** Something new that will soon be seen. */
  add(roots: readonly THREE.Object3D[], later?: ReadonlySet<THREE.Object3D>): void {
    const { known } = this;
    const all = (object: THREE.Object3D, use: (object: THREE.Object3D) => void): void => { if (later?.has(object)) return; use(object); for (const child of object.children) all(child, use); };
    for (const root of roots) all(root, (object) => {
      if (!(object instanceof THREE.Mesh) || Array.isArray(object.material)) return;
      for (const value of Object.values(object.material as object)) if (value instanceof THREE.Texture && !known.has(value)) { known.add(value); this.textures.push(value); }
      // Shapes and materials that are used in many places are only sent once.
      if (known.has(object.geometry) && known.has(object.material)) return;
      known.add(object.geometry).add(object.material);
      this.meshes.push(object);
    });
  }

  /** Something that left the graphics card and has to be sent again before it is seen the next time. Its materials stay. */
  forget(roots: readonly THREE.Object3D[]): void {
    const gone = new Set<THREE.Object3D>();
    for (const root of roots) root.traverse((object) => { if (object instanceof THREE.Mesh) { gone.add(object); if (!object.userData.shared) this.known.delete(object.geometry); const map = (object.material as THREE.MeshStandardMaterial).map; if (map instanceof THREE.CanvasTexture) this.known.delete(map); } });
    for (let i = this.meshes.length - 1; i >= 0; i--) if (gone.has(this.meshes[i]!)) this.meshes.splice(i, 1);
  }

  get done(): boolean { return !this.textures.length && !this.meshes.length && !this.building; }

  /** Call right before a drawing that clears what this leaves behind in one corner. */
  step(renderer: THREE.WebGLRenderer, scene: THREE.Scene, target: THREE.WebGLRenderTarget | null): void {
    const texture = this.textures.pop();
    if (texture) return void renderer.initTexture(texture);
    if (this.building && !this.building.ready) return;
    const built = this.building;
    this.building = null;
    const now: THREE.Mesh[] = built?.meshes ?? [];
    let corners = 0;
    while (!built && this.meshes.length && now.length < EACH.meshes && corners < EACH.corners) {
      const mesh = this.meshes.pop()!;
      corners += mesh.geometry.getAttribute('position')?.count ?? 0;
      now.push(mesh);
    }
    if (!now.length) return;
    const before = now.map(({ layers, frustumCulled }) => ({ mask: layers.mask, frustumCulled })), shown = new Map<THREE.Object3D, boolean>();
    // The same lamps as in the real drawing, or everything would be built a second time for a room without them.
    const lamps: THREE.Light[] = [];
    scene.traverse((object) => { if (object instanceof THREE.Light) { lamps.push(object); object.layers.enable(LAYERS.warm); } });
    now.forEach((mesh) => {
      mesh.layers.enable(LAYERS.warm);
      mesh.frustumCulled = false;
      for (let up: THREE.Object3D | null = mesh; up; up = up.parent) if (!shown.has(up)) { shown.set(up, up.visible); up.visible = true; }
    });
    const { shadowMap } = renderer, { autoUpdate, needsUpdate } = shadowMap, { background } = scene, view = renderer.getViewport(new THREE.Vector4()), old = renderer.getRenderTarget();
    Object.assign(shadowMap, { autoUpdate: false, needsUpdate: false });
    scene.background = null;
    renderer.setRenderTarget(target);
    if (target) target.viewport.set(0, 0, 2, 2); else renderer.setViewport(0, 0, 2, 2);
    renderer.setRenderTarget(target);
    if (built) renderer.render(scene, this.eyes);
    else {
      const next: NonNullable<Warmer["building"]> = { meshes: now, ready: false }, done = () => { next.ready = true; };
      this.building = next;
      // For the same lamps and the same target as in the drawing that follows.
      Promise.all(now.map((mesh) => renderer.compileAsync(mesh, this.eyes, scene))).then(done, done);
    }
    if (target) target.viewport.set(0, 0, target.width, target.height); else renderer.setViewport(view);
    renderer.setRenderTarget(old);
    scene.background = background;
    Object.assign(shadowMap, { autoUpdate, needsUpdate });
    shown.forEach((visible, object) => { object.visible = visible; });
    lamps.forEach((lamp) => lamp.layers.disable(LAYERS.warm));
    now.forEach((mesh, i) => { mesh.layers.mask = before[i]!.mask; mesh.frustumCulled = before[i]!.frustumCulled; });
  }
}
