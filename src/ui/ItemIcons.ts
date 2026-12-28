import * as THREE from 'three';
import { LAYERS } from '../world/layers';
import { ITEMS, type ItemKind } from '../balance/items';
import { lit, type RoomLight } from '../world/apartment/materials';
import { TORCH } from '../world/torch';
import { LOOKS } from '../world/items/looks';

const LAYER = LAYERS.icons;
/** Pixels per grid cell. */
const CELL = 112;

/** Photographs the real 3D items for the inventory, once each. */
export class ItemIcons {
  private readonly pictures = new Map<ItemKind, string>();
  private readonly camera = new THREE.OrthographicCamera();

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly light: RoomLight) { this.camera.layers.set(LAYER); }

  /** `scene` is the running game: using its lights avoids building every material a second time. */
  get(kind: ItemKind, scene: THREE.Scene, shape: () => THREE.Group): string {
    const known = this.pictures.get(kind);
    if (known) return known;
    const picture = this.take(kind, scene, shape().clone());
    this.pictures.set(kind, picture);
    return picture;
  }

  private take(kind: ItemKind, scene: THREE.Scene, object: THREE.Group): string {
    const { camera, light } = this;
    const { size: [w, h, d], above } = LOOKS[kind];
    const [columns, rows] = ITEMS[kind].size;
    const width = columns * CELL, height = rows * CELL;

    // Held up in the middle of the living room, lit from the window side.
    const middle = light.uOrigin.value.clone().add(new THREE.Vector3(5.7, 1.4, 2));
    object.position.copy(middle).sub(new THREE.Vector3(0, h / 2, 0));
    object.rotation.y = Math.PI;
    const view = above ? new THREE.Vector3(0, 1, -0.0001) : new THREE.Vector3(-0.3, 0.32, -1);
    camera.up.set(0, above ? 0 : 1, above ? 1 : 0);
    camera.position.copy(middle).addScaledVector(view.normalize(), 2);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
    // Fits the box around the item into the picture.
    let x = 0, y = 0;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const corner = middle.clone().add(new THREE.Vector3((sx * w) / 2, (sy * h) / 2, (sz * d) / 2)).applyMatrix4(camera.matrixWorldInverse);
      x = Math.max(x, Math.abs(corner.x)); y = Math.max(y, Math.abs(corner.y));
    }
    const half = Math.max(y, (x * height) / width) * 1.14;
    Object.assign(camera, { left: (-half * width) / height, right: (half * width) / height, top: half, bottom: -half, near: 0.1, far: 4 });
    camera.updateProjectionMatrix();

    return this.shoot(scene, object, camera, width, height).toDataURL('image/webp', 0.9);
  }

  /** Pixels of the largest picture that can be taken now. */
  get most(): readonly [number, number] { const { width, height } = this.renderer.domElement; return [width, height]; }

  /** Photographs one object as the camera sees it, cut out, in the even light of a studio. It is in the scene only for that moment. */
  shoot(scene: THREE.Scene, object: THREE.Object3D, camera: THREE.Camera, width: number, height: number): HTMLCanvasElement {
    const { renderer, light } = this;
    camera.layers.set(LAYER);
    object.traverse((child) => child.layers.set(LAYER));
    scene.add(object);
    const lamps: { lamp: THREE.Light; intensity: number }[] = [];
    scene.traverse((child) => {
      if (!(child instanceof THREE.Light)) return;
      child.layers.enable(LAYER);
      lamps.push({ lamp: child, intensity: child.intensity });
      child.intensity = 0;
    });
    light.uAway.value.w = 0;
    const torch = TORCH.uTorchAt.value.w;
    TORCH.uTorchAt.value.w = 0;
    const flames = TORCH.uFlameAt.value.map(({ w }) => w);
    for (const at of TORCH.uFlameAt.value) at.w = 0;
    // The room light is worked out again before the next frame, so it needs no restoring.
    light.uRoom.value.forEach((v) => v.set(0.75, 0.735, 0.71));
    light.uWindow.value.forEach((v) => v.set(1.7, 1.75, 1.85));

    const ratio = renderer.getPixelRatio();
    const full = renderer.getSize(new THREE.Vector2());
    const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    const background = scene.background;
    scene.background = null;
    renderer.setScissorTest(true);
    renderer.setViewport(0, 0, width / ratio, height / ratio);
    renderer.setScissor(0, 0, width / ratio, height / ratio);
    // This camera sees only the item, so the shadows of the room must not be redrawn now.
    const { autoUpdate, needsUpdate } = renderer.shadowMap;
    Object.assign(renderer.shadowMap, { autoUpdate: false, needsUpdate: false });
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const paper = canvas.getContext('2d', { willReadFrequently: true })!;
    const on = (colour: string) => {
      renderer.setClearColor(colour, 1);
      renderer.render(scene, camera);
      paper.drawImage(renderer.domElement, 0, renderer.domElement.height - height, width, height, 0, 0, width, height);
      return paper.getImageData(0, 0, width, height);
    };
    // The page has no see-through canvas. What differs between a black and a white ground is not the item.
    const cut = on('#000000'), white = on('#ffffff').data, { data } = cut;
    for (let i = 0; i < data.length; i += 4) {
      const solid = 255 - Math.min(255, Math.max(0, white[i + 1]! - data[i + 1]!));
      if (solid) for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, (data[i + c]! * 255) / solid);
      data[i + 3] = solid;
    }
    paper.putImageData(cut, 0, 0);
    Object.assign(renderer.shadowMap, { autoUpdate, needsUpdate });

    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, full.x, full.y);
    renderer.setClearColor(clear, alpha);
    scene.background = background;
    lamps.forEach(({ lamp, intensity }) => { lamp.intensity = intensity; });
    scene.remove(object);
    TORCH.uTorchAt.value.w = torch;
    TORCH.uFlameAt.value.forEach((at, i) => { at.w = flames[i]!; });
    return canvas;
  }

  /** Plain cloth in the light of the photographs. */
  cloth(colour: string, light: RoomLight): THREE.Material { return lit(new THREE.MeshStandardMaterial({ color: colour, roughness: 0.85, side: THREE.DoubleSide }), light); }
}
