import { TIME } from '../balance/time';
import type { DifficultyProfile } from '../balance/difficulty';
import { MOVEMENT } from '../balance/movement';
import { Physics, type Vec3 } from '../physics/Physics';
import { PlayerController, type MoveInput } from '../player/PlayerController';
import { APARTMENT_ORIGIN, Apartment, START } from '../world/apartment/Apartment';
import type { Interactable, UseResult } from '../world/apartment/interactables';
import type { Materials, RoomLight } from '../world/apartment/materials';
import { EventBus } from './EventBus';
import { GameClock } from './GameClock';

/** One playthrough: its rules and everything that changes while playing. */
export class Run {
  readonly bus = new EventBus();
  readonly clock = new GameClock(TIME, this.bus);
  readonly physics = new Physics();
  readonly apartment: Apartment;
  readonly player: PlayerController;
  /** What the player is looking at and can use. */
  focus: Interactable | null = null;

  constructor(readonly difficulty: DifficultyProfile, materials: Materials, light: RoomLight) {
    this.apartment = new Apartment(this.physics, materials, light);
    this.player = new PlayerController(this.physics, [0, 1, 2].map((i) => APARTMENT_ORIGIN[i]! + START[i]!) as unknown as Vec3);
  }

  update(step: number, input: MoveInput, yaw: number, pitch: number): void {
    this.clock.advanceSeconds(step);
    this.physics.step(step);
    this.apartment.update(step, this.player);
    this.player.update(input, yaw, step);
    this.focus = this.lookingAt(yaw, pitch);
  }

  use(): UseResult { return this.focus?.use(this.player) ?? null; }

  get eye(): Vec3 {
    const { x, y, z } = this.player.position;
    return [x, y + this.player.eyeHeight, z];
  }

  private lookingAt(yaw: number, pitch: number): Interactable | null {
    const direction: Vec3 = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const hit = this.physics.look(this.eye, direction, MOVEMENT.reach);
    return (hit?.owner as { thing?: Interactable } | undefined)?.thing ?? null;
  }

  dispose(): void {
    this.apartment.dispose();
    this.physics.dispose();
  }
}

