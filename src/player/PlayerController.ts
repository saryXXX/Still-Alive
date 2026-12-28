import RAPIER from '@dimforge/rapier3d-compat';
import { MOVEMENT as M } from '../balance/movement';
import { LAYER, WALK_QUERY, type Physics, type Vec3 } from '../physics/Physics';

export interface MoveInput {
  /** -1 left to 1 right. */
  side: number;
  /** -1 back to 1 forward. */
  forward: number;
  run: boolean;
  crouch: boolean;
  /** Held down. Every press is one jump. */
  jump?: boolean;
}

export const NO_INPUT: MoveInput = { side: 0, forward: 0, run: false, crouch: false };
const SKIN = 0.02;

/** Walks a capsule through the world. Knows nothing about keys or cameras. */
export class PlayerController {
  /** Point between the feet. */
  readonly position: { x: number; y: number; z: number };
  crouching = false;
  /** Height of the eyes above the feet, eased when crouching or climbing. */
  eyeHeight = M.standHeight - M.eyeDrop;
  /** Horizontal speed actually reached, after collisions. */
  speed = 0;
  /** The same as a direction, in metres per second. */
  readonly moving = { x: 0, z: 0 };
  /** Trying to run, whether or not something is in the way. */
  running = false;
  /** Off the ground after a jump, until the feet are down again. */
  airborne = false;
  /** How fast the feet came down in this moment, after a jump. 0 at any other time. */
  landed = 0;
  /** Lifted off in this moment. */
  leapt = false;
  /** How far the knees still give after landing. */
  private bent = 0;
  /** Whether steps are climbed now. Not from a jump until there is a real floor below again: from an edge, nobody climbs or jumps on. */
  private steps = true;
  private wantsJump = 0;
  private jumpHeld = false;
  /** Seconds since the feet were on the ground. */
  private sinceFloor = 0;
  private rising = 0;
  /** As the player faces: turning while walking changes the way at once, without sliding. */
  private pace = { side: 0, forward: 0 };
  private falling = 0;
  private grounded = false;
  /** Moments that the feet have been on a floor without a step. */
  private settled = 0;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;

  constructor(private readonly physics: Physics, start: Vec3) {
    this.position = { x: start[0], y: start[1] + SKIN, z: start[2] };
    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = physics.world.createCollider(
      RAPIER.ColliderDesc.capsule(this.halfHeight(M.standHeight), M.radius)
        .setCollisionGroups(((LAYER.player << 16) | 0) >>> 0),
      this.body,
    );
    this.controller = physics.world.createCharacterController(SKIN);
    this.useSteps(true);
    this.controller.setMaxSlopeClimbAngle(0.85);
    this.place();
    physics.step(1 / 60);
  }

  /** `yaw` is the direction faced, in radians. 0 looks toward negative Z. `pace` slows a loaded player. */
  update(input: MoveInput, yaw: number, seconds: number, pace = 1): void {
    this.setCrouch(input.crouch);
    const length = Math.max(1, Math.hypot(input.side, input.forward));
    const side = input.side / length;
    const forward = input.forward / length;
    // Running only makes sense forwards.
    this.running = input.run && forward > 0.1 && !this.crouching;
    const top = (this.crouching ? M.crouch : this.running ? M.run : M.walk) * pace;
    const own = this.pace, slower = Math.hypot(side, forward) * top < Math.hypot(own.side, own.forward);
    const blend = 1 - Math.exp(-(slower ? M.stop : M.start) * (this.airborne ? M.jump.steer : 1) * seconds);
    own.side += (side * top - own.side) * blend;
    own.forward += (forward * top - own.forward) * blend;
    this.falling = Math.max(this.falling - 9.81 * seconds, -25);
    this.leap(input.jump ?? false, seconds);

    const x = own.side * Math.cos(yaw) - own.forward * Math.sin(yaw), z = -own.side * Math.sin(yaw) - own.forward * Math.cos(yaw);
    // Someone who stands still stays where they are, also on a slope, down which the weight would push them bit by bit.
    this.settled = this.grounded && !side && !forward && Math.hypot(own.side, own.forward) < 0.03 ? this.settled + 1 : 0;
    // The first moments still let the feet come down to the floor.
    const resting = this.settled > 6 && this.hasFloor();
    const moved = resting ? { x: 0, y: 0, z: 0 } : this.move(x * seconds, this.falling * seconds, z * seconds);
    if (resting) this.falling = 0;
    else {
      // On the way up the floor is still close, but the feet have left it. A ceiling ends the jump.
      const up = this.airborne && this.falling > 0;
      if (up && moved.y < this.falling * seconds * 0.5) this.falling = 0;
      if (this.grounded = !up && this.controller.computedGrounded()) this.land();
    }
    this.sinceFloor = this.grounded ? 0 : this.sinceFloor + seconds;
    this.speed = Math.hypot(moved.x, moved.z) / seconds;
    this.moving.x = moved.x / seconds;
    this.moving.z = moved.z / seconds;

    this.bent *= Math.exp(-6 * seconds);
    const eye = (this.crouching ? M.crouchHeight : M.standHeight) - M.eyeDrop - this.bent;
    // Steps lift the feet at once, and even on a flat floor the body trembles by millimetres. The eyes follow both gently.
    if (!this.airborne && !this.landed && this.falling > -1 && Math.abs(moved.y) <= M.stepHeight + SKIN) this.eyeHeight -= moved.y;
    this.rising = Math.max(0, this.rising - seconds);
    this.eyeHeight += (eye - this.eyeHeight) * (1 - Math.exp(-(this.rising ? 2.2 : 11) * seconds));
  }

  private leap(pressed: boolean, seconds: number): void {
    this.landed = 0;
    this.leapt = false;
    this.wantsJump = pressed && !this.jumpHeld ? M.jump.early : this.wantsJump - seconds;
    this.jumpHeld = pressed;
    if (this.wantsJump <= 0 || !this.steps || this.crouching || this.sinceFloor > M.jump.late) return;
    this.wantsJump = 0;
    this.airborne = this.leapt = true;
    this.grounded = false;
    this.settled = 0;
    this.falling = Math.sqrt(2 * 9.81 * M.jump.height);
    // In the air nobody climbs a step, and the ground does not pull the feet back.
    this.useSteps(false);
  }

  private land(): void {
    if (this.airborne) {
      this.landed = Math.max(0.01, -this.falling);
      this.bent = Math.min(M.landing.most, this.landed * M.landing.give);
      this.airborne = false;
    }
    // Caught on an edge, nobody steps up from there. That would lift them onto things far higher than they can jump.
    this.falling = 0;
    if (this.steps) return;
    if (this.hasFloor()) return this.useSteps(true);
    // They slip off again instead of hanging there.
    const edge = this.edge(), { x, z } = edge ?? { x: 0, z: 0 };
    this.falling = -0.8;
    if (edge) this.move(x * 0.014, -0.004, z * 0.014);
  }

  private useSteps(on: boolean): void {
    this.steps = on;
    if (on) { this.controller.enableAutostep(M.stepHeight, 0.12, false); this.controller.enableSnapToGround(M.stepHeight); }
    else { this.controller.disableAutostep(); this.controller.disableSnapToGround(); }
  }

  /** Gets up slowly from lying at this eye height. */
  rise(from: number): void { this.eyeHeight = from; this.rising = 2.4; }

  /** Puts the player somewhere else at once. */
  stand([x, y, z]: Vec3, crouch = false): void {
    Object.assign(this.position, { x, y, z });
    this.pace = { side: 0, forward: 0 };
    this.falling = 0;
    this.grounded = false;
    this.settled = 0;
    this.airborne = this.leapt = false;
    this.landed = this.bent = this.wantsJump = this.sinceFloor = 0;
    this.useSteps(true);
    this.crouching = crouch;
    this.collider.setHalfHeight(this.halfHeight(this.height));
    this.eyeHeight = this.height - M.eyeDrop;
    this.rising = 0;
    this.place();
  }

  /** Pushes the player sideways, for example by a swinging door. Walls still stop them. */
  nudge(x: number, z: number): void { this.move(x, 0, z); }

  /** Goes up or down with the floor under the feet. The knees feel it stop. */
  carry(up: number): void { this.position.y += up; this.bent = 0.025; this.place(); }

  private move(x: number, y: number, z: number): RAPIER.Vector {
    this.controller.computeColliderMovement(this.collider, { x, y, z }, undefined, WALK_QUERY);
    let moved = this.controller.computedMovement();
    const wanted = Math.hypot(x, z), gone = Math.hypot(moved.x, moved.z);
    if (y < 0 && gone < wanted * 0.98) {
      const wall = this.wall();
      const again = (ax: number, ay: number, az: number): boolean => {
        this.controller.computeColliderMovement(this.collider, { x: ax, y: ay, z: az }, undefined, WALK_QUERY);
        const other = this.controller.computedMovement(), better = Math.hypot(other.x, other.z) > gone + 1e-5;
        if (better) moved = other;
        return better;
      };
      if (!wall) {
        // Pressed onto the floor, the physics engine sometimes gives up on a step that nothing blocks. Seen as a stutter while walking.
        // So it is tried again without the weight, and then a hair above the floor.
        if (!again(x, 0, z)) again(x, 0.004, z);
      } else {
        // It also gets caught on rounded contacts such as the edge of a door, where a body would slide past.
        const into = x * wall.x + z * wall.z, slideX = x - into * wall.x, slideZ = z - into * wall.z, slide = Math.hypot(slideX, slideZ);
        if (into < 0 && slide > wanted * 0.1 && gone < slide * 0.5) again(slideX + wall.x * 0.001, 0, slideZ + wall.z * 0.001);
      }
    }
    this.position.x += moved.x;
    this.position.y += moved.y;
    this.position.z += moved.z;
    this.place();
    return moved;
  }

  /** Which way leads off the edge that the feet have caught on. */
  private edge(): { x: number; z: number } | null {
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const normal = this.controller.computedCollision(i)?.normal1, flat = normal ? Math.hypot(normal.x, normal.z) : 0;
      if (normal && flat > 0.05) return { x: normal.x / flat, z: normal.z / flat };
    }
    return null;
  }

  /** Which way the upright thing faces that was in the way of the last move, if there was one. */
  private wall(): { x: number; z: number } | null {
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const normal = this.controller.computedCollision(i)?.normal1;
      if (!normal || Math.abs(normal.y) > 0.7) continue;
      const flat = Math.hypot(normal.x, normal.z);
      return { x: normal.x / flat, z: normal.z / flat };
    }
    return null;
  }

  private setCrouch(wanted: boolean): void {
    if (wanted === this.crouching || (!wanted && !this.canStand())) return;
    this.crouching = wanted;
    this.collider.setHalfHeight(this.halfHeight(this.height));
    this.place();
  }

  /** Something still carries the feet. */
  private hasFloor(): boolean {
    const { x, y, z } = this.position;
    return this.physics.floorBelow([x, y + 0.4, z], 0.4 + 2 * SKIN + M.radius * 0.3) !== null;
  }

  private canStand(): boolean {
    const centre = { x: this.position.x, y: this.position.y + M.standHeight / 2 + SKIN, z: this.position.z };
    const shape = new RAPIER.Capsule(this.halfHeight(M.standHeight), M.radius);
    return !this.physics.world.intersectionWithShape(centre, { x: 0, y: 0, z: 0, w: 1 }, shape, undefined, WALK_QUERY);
  }

  private get height(): number { return this.crouching ? M.crouchHeight : M.standHeight; }
  private halfHeight(height: number): number { return height / 2 - M.radius; }

  private place(): void {
    const { x, y, z } = this.position;
    this.body.setTranslation({ x, y: y + this.height / 2, z }, true);
    // Setting the body alone reaches its collider only on the next physics step.
    this.physics.world.propagateModifiedBodyPositionsToColliders();
  }
}
