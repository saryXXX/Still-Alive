/** Seen from above: a window or doorway from one end to the other, in world coordinates. */
export type Gap = readonly [ax: number, az: number, bx: number, bz: number];
/** What can be seen from one point: the middle of the view, and how far it reaches to each side, in radians. */
export interface View { x: number; z: number; middle: number; half: number; }

const turn = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** The view that is left through this opening, or null when it lies outside of it. */
export function through(view: View, [ax, az, bx, bz]: Gap): View | null {
  // Somebody who stands in the opening sees everything behind it.
  const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((view.x - ax) * dx + (view.z - az) * dz) / (dx * dx + dz * dz)));
  if (Math.hypot(ax + dx * t - view.x, az + dz * t - view.z) < 0.35) return view;
  const a = Math.atan2(ax - view.x, az - view.z), wide = turn(Math.atan2(bx - view.x, bz - view.z) - a), middle = turn(a + wide / 2 - view.middle), half = Math.abs(wide) / 2;
  const from = Math.max(-view.half, middle - half), to = Math.min(view.half, middle + half);
  return from >= to ? null : { ...view, middle: turn(view.middle + (from + to) / 2), half: (to - from) / 2 };
}

/** How far to the side a camera sees when it also looks up or down. */
export function sideways(fov: number, aspect: number, pitch: number): number {
  const up = Math.tan((fov * Math.PI) / 360), ahead = Math.cos(pitch) - up * Math.abs(Math.sin(pitch));
  return ahead <= 0.05 ? Math.PI : Math.min(Math.PI, Math.atan((up * aspect) / ahead) + 0.08);
}
