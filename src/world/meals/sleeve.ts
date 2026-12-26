import type * as THREE from 'three';
import { blend, length3, limb, patches, rgb, sculpt } from './sculpt';

const FLANNEL = rgb('#5b4030'), FLANNEL_DARK = rgb('#2b2320'), THREAD = rgb('#b08d5e');
/** 1 inside a stripe that repeats every `every`, 0 outside, soft at its edges. */
const stripe = (value: number, every: number, wide: number) => Math.min(1, Math.max(0, (wide - Math.abs(value - Math.round(value / every) * every)) / (wide * 0.35) ));

/** Sleeve along positive Z, from the wrist to behind the view. */
export function buildSleeve(): THREE.BufferGeometry {
  const wave = (x: number, y: number, z: number) => {
    const turn = Math.atan2(y, x);
    return z < 0.068 ? 0 : Math.sin(z * 95 + Math.sin(turn + z * 14) * 2.2) * 0.0026 * Math.min(1, (z - 0.068) * 24);
  };
  return sculpt((x, y, z) => {
    const cloth = limb(x * 0.92, y, z, [0, 0, 0.05], [0, 0.0, 0.46], 0.0345 + (z > 0.068 ? Math.min(0.006, (z - 0.068) * 0.3) : 0), 0.052) - wave(x, y, z);
    // Cut open at the cuff, so the arm goes in.
    const opening = length3(x * 0.92, y) - 0.0258;
    return Math.max(cloth, 0.036 - z, z < 0.062 ? -opening : -1);
  }, (x, y, z) => {
    // Checked flannel: wide dark bands both ways, with a thin light thread between them.
    const around = Math.atan2(y, x) * 0.04;
    const bands = (stripe(z, 0.042, 0.0115) + stripe(around, 0.0419, 0.0115)) * 0.5;
    const threads = Math.max(stripe(z - 0.021, 0.042, 0.0026), stripe(around - 0.021, 0.0419, 0.0026));
    return blend(blend(FLANNEL, FLANNEL_DARK, Math.min(1, Math.max(0, bands - wave(x, y, z) * 90 + patches(x, y, z, 0.012) * 0.12))), THREAD, threads * 0.55);
  }, [-0.075, -0.075, 0.02], [0.075, 0.075, 0.5], 0.0034);
}
