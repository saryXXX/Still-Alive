import * as THREE from 'three';
import { LIMITS, THUMB, type Pose } from './skeleton';

/** What the fingers do by themselves besides holding. */
export interface Play {
  /** 0 holds something, so the fingers may only open. 1 is empty and free to swing. */
  loose?: number;
  /** Fingertips walk along what they press down: one whole walk for every 1. */
  walk?: number;
  /** 0 to 1: the outer fingers give, as on a handle that is swung back before a blow. */
  slack?: number;
  /** The thumb rubs over the fingertips: radians of that circle. */
  rub?: number;
}

const { PI, sin, exp, max, min } = Math;
/** How fast each finger follows, from the first to the little one, then the thumb. The hand closes from the first finger on, as a wave. */
const QUICK = [36, 31, 26.5, 22.5, 33] as const;
/** The joints of a finger, from its side movement to the tip: the tip comes last. */
const PARTS = [1, 1, 0.86, 0.72] as const, THUMB_PARTS = [1, 1, 1, 0.9, 0.78] as const;
/** Up and down again once, while `t` goes from 0 to 1. */
const bump = (t: number): number => (t <= 0 || t >= 1 ? 0 : sin(PI * t) ** 2);
/** The same order of numbers every time, so that a film of it can be repeated. */
const chance = (n: number): number => { const x = sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/**
 * The life in one hand. Wherever the grip wants the joints to be, they get there one after another, trail behind when the hand moves,
 * and shift on what they hold. A held thing is never entered: around it the fingers only open.
 */
export class Fingers {
  private readonly bend: number[] = [];
  private readonly speed: number[] = [];
  private readonly last = new THREE.Vector3();
  private readonly moving = new THREE.Vector3();
  private sway = 0;
  private time = 0;
  private count: number;
  /** When the next shift of the grip begins, and how it goes. */
  private next: number;

  constructor(private readonly seed: number) { this.count = seed * 17; this.next = 0.7 + chance(this.count); }

  /** Begins again at the wanted grip, for a hand that comes from out of sight. */
  reset(): void { this.bend.length = 0; }

  /** The hand as it is after `seconds`. `at` is where it is and `turn` how it is turned, both as the eyes see it. */
  step(goal: Pose, seconds: number, at: THREE.Vector3, turn: THREE.Quaternion, left: boolean, { loose = 0, slack = 0, walk, rub }: Play, wrist: readonly number[]): Pose {
    if (!this.bend.length || seconds > 0.3) {
      this.bend.splice(0, this.bend.length, ...goal.bend);
      this.speed.splice(0, this.speed.length, ...goal.bend.map(() => 0));
      this.last.copy(at); this.moving.set(0, 0, 0); this.sway = 0;
    }
    const dt = seconds;
    this.time += dt;
    if (dt > 0) {
      // Metres a second, as the resting hand feels it: its palm looks along negative X.
      const now = at.clone().sub(this.last).divideScalar(dt).clampLength(0, 2.5).applyQuaternion(turn.clone().invert());
      if (left) now.x = -now.x;
      now.applyQuaternion(new THREE.Quaternion().fromArray(goal.turn).invert());
      this.moving.lerp(now, 1 - exp(-14 * dt));
      this.last.copy(at);
    }
    const drag = max(-0.45, min(0.45, this.moving.x * 0.6)) * loose;
    if (this.time > this.next + 0.75) { this.count++; this.next = this.time + 1.3 + 2.2 * chance(this.count); }
    const since = this.time - this.next, first = chance(this.count + 0.5) > 0.5, strong = 0.75 + 0.5 * chance(this.count + 0.2);
    const t = this.time + this.seed * 3.1;
    const bend = goal.bend.map((v, i) => {
      const thumb = i >= THUMB, f = thumb ? 4 : i >> 2, part = thumb ? i - THUMB : i % 4, quick = QUICK[f]! * (thumb ? THUMB_PARTS[part]! : PARTS[part]!);
      // Critically damped: it arrives without swinging past, so nothing is squeezed into a held thing.
      const off = this.bend[i]! - v, push = this.speed[i]! + quick * off, fade = exp(-quick * dt);
      this.bend[i] = v + (off + push * dt) * fade;
      this.speed[i] = (this.speed[i]! - quick * push * dt) * fade;
      let more = 0;
      const curls = thumb ? part >= 3 : part > 0, late = thumb ? 0 : f * 0.55;
      if (curls) {
        const share = thumb ? 0.5 : part === 1 ? 0.75 : part === 2 ? 1 : 0.6;
        // An empty hand: fingers trail behind and never rest at exactly the same place.
        more += loose * share * (drag * (1 + f * 0.12) + 0.1 * sin(t * 1.25 - late) + 0.055 * sin(t * 2.3 - late * 1.7 + 1));
        // A full one: a finger after the other lets go a little and takes hold again.
        const turnOf = thumb ? 2.4 : first ? f : 3 - f;
        more -= (1 - loose) * share * strong * (thumb ? 0.13 : 0.34) * bump((since - turnOf * 0.075) / 0.36);
        more -= (1 - loose) * share * 0.018 * (1 + sin(t * 1.6 - late));
        if (!thumb) more -= slack * share * (0.12 + 0.13 * f);
        if (walk !== undefined && !thumb) more -= share * 0.42 * bump((((walk - f * 0.16) % 1) + 1) % 1 / 0.45);
      } else if (!thumb) more += loose * 0.035 * sin(t * 0.8 + f);
      if (rub !== undefined) {
        if (thumb) more += part === 0 ? 0.1 * sin(rub) : part === 1 ? 0.13 * Math.cos(rub) : part >= 3 ? 0.12 * sin(rub + 0.6) : 0;
        else if (f < 2 && curls) more += 0.1 * sin(rub + PI + f * 0.5);
      }
      const [low, high] = LIMITS[i]!;
      return max(low - 0.05, min(high + 0.05, this.bend[i]! + more));
    });
    if (!loose) return { ...goal, bend };
    // An empty hand also gives at the wrist. The arm stays where it is, so the hand turns around it.
    this.sway += (max(-0.4, min(0.4, this.moving.x * 0.5)) - this.sway) * (1 - exp(-11 * dt));
    const turned = new THREE.Quaternion().fromArray(goal.turn), pivot = new THREE.Vector3().fromArray(wrist, 12), was = pivot.clone().applyQuaternion(turned);
    turned.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.03 * sin(t * 0.9) * loose, 0, -(this.sway + 0.045 * sin(t * 1.1)) * loose)));
    return { at: new THREE.Vector3().fromArray(goal.at).add(was).sub(pivot.applyQuaternion(turned)).toArray(), turn: turned.toArray(), bend };
  }
}
