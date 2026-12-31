import * as THREE from 'three';
import type { Builder } from '../apartment/Builder';

/** Where a hand holds a handle, in metres behind the bolt that the two halves turn around. */
export const CUTTER_GRIP = 0.45;
/** How far each handle stands aside there while the jaws are shut. */
export const CUTTER_WIDE = 0.043;
/** One half of the bolt cutters, shut: the bolt is the origin, the jaws point to negative Z and the handles to positive Z. `side` is where its handle lies. */
export function cutterHalf(b: Builder, side: 1 | -1): void {
  const jaw = new THREE.Shape(), s = -side;
  // The jaw is on the other side of the bolt than its handle.
  ([[0, 0.014], [s * 0.021, 0.008], [s * 0.026, -0.03], [s * 0.019, -0.062], [s * 0.004, -0.072], [s * 0.0006, -0.066], [s * 0.0006, -0.024], [0, -0.012]] as const).forEach(([x, z], i) => { if (i) jaw.lineTo(x, z); else jaw.moveTo(x, z); });
  b.shape('metal', '#70716e', new THREE.ExtrudeGeometry(jaw, { depth: 0.011, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.0015, bevelSegments: 1 }).rotateX(Math.PI / 2), [0, 0.0055, 0]);
  const line = new THREE.CatmullRomCurve3([[side * 0.008, 0, 0.004], [side * 0.019, 0, 0.07], [side * 0.028, 0, 0.13], [side * 0.036, 0, 0.26], [side * CUTTER_WIDE, 0, CUTTER_GRIP], [side * 0.047, 0, 0.56]].map((v) => new THREE.Vector3(...v)));
  b.shape('gloss', '#a5342a', new THREE.TubeGeometry(line, 30, 0.0088, 10), [0, 0, 0]);
  const from = line.getPointAt(0.62), to = line.getPointAt(1), long = from.distanceTo(to), middle = from.clone().add(to).multiplyScalar(0.5);
  b.tube('matte', '#1c1c1b', [middle.x, 0, middle.z], long, 0.0125, 0.0125, { touch: false, turn: [Math.PI / 2, 0, -Math.atan2(to.x - from.x, to.z - from.z)], segments: 14 });
  b.ball('matte', '#1c1c1b', [to.x, 0, to.z], [0.0135, 0.0135, 0.008]);
  // Steel at the head, with bolts.
  b.box('metal', '#8b8c88', [Math.min(0, side * 0.024), -0.009, -0.006], [Math.max(0, side * 0.024), -0.0055, 0.085], { round: 0.002, touch: false, turn: [0, side * 0.2, 0] });
  if (side > 0) for (const [x, z, r] of [[0, 0, 0.0095], [0.017, 0.06, 0.006], [-0.017, 0.06, 0.006]] as const) b.tube('metal', '#b0b0aa', [x, 0, z], 0.021, r, r, { touch: false, segments: 6 });
}
