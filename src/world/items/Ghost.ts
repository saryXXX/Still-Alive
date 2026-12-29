import * as THREE from 'three';
import type { Vec3 } from '../../physics/Physics';

const GOOD = '#8fd08a', BAD = '#ff7a66';

/** What is about to be built, see-through, where it would stand. It takes no light, so it is as plain at night as by day. */
export class Ghost {
  readonly group: THREE.Group;
  private readonly material = new THREE.ShaderMaterial({
    uniforms: { uColour: { value: new THREE.Color(GOOD) } }, transparent: true,
    vertexShader: 'varying vec3 vN; void main() { vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColour; varying vec3 vN; void main() { gl_FragColor = vec4(uColour * (0.3 + 0.3 * abs(vN.y) + 0.12 * abs(vN.x)), 0.62); }',
  });

  constructor(shape: THREE.Group, private readonly parent: THREE.Object3D) {
    this.group = shape.clone();
    this.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.material = this.material;
      object.castShadow = object.receiveShadow = false;
      object.renderOrder = 5;
    });
    parent.add(this.group);
  }

  show(at: Vec3, turn: number, good: boolean): void {
    this.group.position.set(...at);
    this.group.rotation.y = turn;
    (this.material.uniforms.uColour!.value as THREE.Color).set(good ? GOOD : BAD);
  }

  /** The shape itself belongs to the items and stays. */
  dispose(): void { this.parent.remove(this.group); this.material.dispose(); }
}
