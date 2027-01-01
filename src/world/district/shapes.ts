import * as THREE from 'three';

/** A flat plate with a half round opening in its lower edge, as wide as `r` allows. Its lower edge is at height 0. */
export function archPlate(x0: number, x1: number, high: number, r: number, deep: number): THREE.BufferGeometry {
  const plate = new THREE.Shape();
  plate.moveTo(x0, 0); plate.lineTo(-r, 0); plate.absarc(0, 0, r, Math.PI, 0, true); plate.lineTo(x1, 0); plate.lineTo(x1, high); plate.lineTo(x0, high); plate.closePath();
  return new THREE.ExtrudeGeometry(plate, { depth: deep, bevelEnabled: false, curveSegments: 28 });
}
