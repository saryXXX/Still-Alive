import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../../core/random';
import type { Vec3 } from '../../physics/Physics';
import type { Builder } from '../apartment/Builder';
import { Site } from '../apartment/Site';
import { picture } from '../apartment/textures';
import { KERB } from './layout';
import { placeLit, type PlaceLight } from './light';

/** Limes in autumn: a trunk that forks, and clouds of single leaves. `seed` makes every one grow its own way. */
export function plantTrees(b: Builder, bark: THREE.Material, light: PlaceLight, trees: readonly { at: Vec3; high: number; turn: number }[], seed = 977): void {
  const leaves = Site.canDraw ? foliage(light) : null, cards = new THREE.BufferGeometry(), up = new THREE.Vector3(0, 1, 0);
  cards.copy(new THREE.PlaneGeometry(1, 1));
  // Lit as part of a round crown, not as single sheets.
  for (const [n, { at: [x, y, z], high, turn }] of trees.entries()) {
    const random = seeded(seed + n), tips: THREE.Vector3[] = [], wood: THREE.BufferGeometry[] = [];
    const limb = (from: THREE.Vector3, way: THREE.Vector3, long: number, thick: number, depth: number): void => {
      const to = from.clone().addScaledVector(way, long), bend = from.clone().lerp(to, 0.5).add(new THREE.Vector3((random() - 0.5) * long * 0.16, 0, (random() - 0.5) * long * 0.16)), geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, bend, to), depth ? 5 : 8, thick, depth > 1 ? 5 : 9), p = geometry.getAttribute('position'), v = new THREE.Vector3(), rings = depth ? 5 : 8, round = depth > 1 ? 6 : 10;
      const curve = new THREE.QuadraticBezierCurve3(from, bend, to);
      for (let i = 0; i < p.count; i++) { const t = Math.floor(i / round) / rings, c = curve.getPoint(t), flare = depth ? 1 : 1 + 0.55 * Math.exp(-t * 14); v.fromBufferAttribute(p, i).sub(c).multiplyScalar((1 - 0.38 * t) * flare).add(c); p.setXYZ(i, v.x, v.y, v.z); }
      geometry.computeVertexNormals();
      geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(0.13), 3));
      wood.push(geometry);
      if (depth >= 3) { tips.push(to); return; }
      if (depth === 2) tips.push(from.clone().lerp(to, 0.55));
      // From the trunk they leave at different heights, and one goes on upwards.
      const many = depth ? 3 : 7;
      for (let i = 0; i < many; i++) {
        const around = turn + i * 2.4 + random() * 0.6, leader = !depth && i === many - 1, lean = leader ? 0.12 : depth ? 0.5 + 0.4 * random() : 0.62 + 0.35 * random(), start = depth || leader ? to : curve.getPoint(0.62 + (0.38 * i) / many);
        limb(start, new THREE.Vector3(Math.cos(around) * lean, 1 - lean * 0.6, Math.sin(around) * lean).addScaledVector(way, depth ? 0.45 : 0.1).normalize(), long * (depth ? 0.66 : leader ? 0.62 : 0.5 - 0.02 * i) * (0.85 + 0.3 * random()), thick * (leader ? 0.72 : 0.5), depth + 1);
      }
    };
    limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.03, 1, 0.02).normalize(), high * 0.4, 0.13, 0);
    b.mesh(mergeGeometries(wood), bark, [x, y, z]);
    for (const geometry of wood) geometry.dispose();
    b.solid([x - 0.17, KERB, z - 0.17], [x + 0.17, 4, z + 0.17]); b.touch([x - 0.14, KERB, z - 0.14], [x + 0.14, 2.6, z + 0.14]);
    if (!leaves) continue;
    const middle = tips.reduce((sum, tip) => sum.add(tip), new THREE.Vector3()).divideScalar(tips.length), each = 4, mesh = new THREE.InstancedMesh(cards, leaves, tips.length * each), matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), tint = new THREE.Color();
    tips.forEach((tip, i) => {
      for (let k = 0; k < each; k++) {
        const s = 0.5 + 0.42 * random(), at = tip.clone().add(new THREE.Vector3(random() - 0.5, (random() - 0.5) * 0.7, random() - 0.5).multiplyScalar(0.6)), away = at.clone().sub(middle).normalize().addScaledVector(up, 0.35).add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5)).normalize();
        q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), away).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), random() * 6.28));
        mesh.setMatrixAt(i * each + k, matrix.compose(at, q, new THREE.Vector3(s, s, s)));
        mesh.setColorAt(i * each + k, tint.setHSL(0.075 + 0.06 * random(), 0.6 + 0.2 * random(), 0.34 + 0.16 * random()));
      }
    });
    mesh.position.set(x, y, z);
    mesh.computeBoundingSphere();
    b.root.add(mesh);
  }
}

/** A sprig with some leaves missing. */
function foliage(light: PlaceLight): THREE.Material {
  const map = picture(256, 256, (c) => {
    const random = seeded(31);
    c.clearRect(0, 0, 256, 256);
    c.strokeStyle = '#4a3a22'; c.lineWidth = 3;
    for (let i = 0; i < 9; i++) { const a = random() * 6.28; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104); c.stroke(); }
    for (let i = 0; i < 74; i++) {
      const a = random() * 6.28, r = 12 + 98 * Math.sqrt(random()), s = 9 + 7 * random();
      c.save(); c.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); c.rotate(random() * 6.28);
      c.fillStyle = `hsl(${40 + random() * 14} 20% ${62 + random() * 34}%)`;
      c.beginPath(); c.moveTo(0, -s); c.bezierCurveTo(s * 1.1, -s * 0.7, s * 0.8, s * 0.7, 0, s); c.bezierCurveTo(-s * 0.8, s * 0.7, -s * 1.1, -s * 0.7, 0, -s); c.fill();
      c.strokeStyle = 'rgb(70 50 20 / 0.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -s); c.lineTo(0, s); c.stroke();
      c.restore();
    }
  });
  return placeLit(new THREE.MeshStandardMaterial({ map, roughness: 0.8, side: THREE.DoubleSide, alphaTest: 0.45 }), light);
}
