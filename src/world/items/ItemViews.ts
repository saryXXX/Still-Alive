import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { HOB, ONE_POT } from '../../balance/cooking';
import { ITEMS, ITEM_KINDS, type ItemKind } from '../../balance/items';
import { en } from '../../i18n/en';
import { GROUND, bagOf, inside, type Belongings } from '../../inventory/Belongings';
import { dishState, sizeOf, type Stack, type Store } from '../../inventory/Store';
import { LAYER, type Physics, type Vec3 } from '../../physics/Physics';
import type { Builder } from '../apartment/Builder';
import type { Shelf } from '../apartment/Frame';
import { Interactable, type Touch, type UseResult } from '../apartment/interactables';
import { lit, type AnyLight } from '../apartment/materials';
import { candleScale } from './candle';
import { BoardBench, BoardBuild, type Folding } from './folding';
import { Ghost } from './Ghost';
import { LOOKS, buildItem } from './looks';
import { FireLay, firewood } from './campfire';
import { MealPrep, type Prep } from './cooking';
import { PAN, POT, fareKey, fareOf, filling, levelIn, surface, volumeOf } from './pot';

/** A stove or a fire, where a pot is for cooking. */
function isHeat(place: string | null, belongings: Belongings): boolean {
  const bag = place ? bagOf(place) : null;
  return place === HOB || (bag !== null && !!ITEMS[belongings.find(bag)?.stack.kind ?? 'pot'].heats);
}
/** From the way somebody faces the heat to the way the pan is turned. */
export const PAN_TURN = Math.PI * 0.75;

/** An item that can be seen and picked up. */
export class ItemThing extends Interactable {
  constructor(private readonly stack: Stack, place: string, private readonly belongings: Belongings) {
    super(`item-${stack.uid}`, 'item');
    // A box that stands somewhere is opened there.
    this.storage = place === GROUND ? (this.isBox || ITEMS[stack.kind].heats ? inside(stack.uid) : null) : place;
  }

  override get label(): string { if (this.stack.dish) return en.cook.potOf(this.stack.dish.id, dishState(this.stack.dish)); return en.items[this.stack.kind].name + (this.stack.count > 1 ? ` (${this.stack.count})` : ''); }
  private get isBox(): boolean { const { holds, worn } = ITEMS[this.stack.kind]; return !!holds && !worn; }
  /** On the stove it is for cooking. Tab still takes it away. */
  private get cooks(): boolean {
    return isHeat(this.storage, this.belongings);
  }
  get verb(): string { return this.cooks ? (ITEMS[this.stack.kind].heats ? en.verbs.cookAt : this.stack.dish ? en.verbs.lookAt : en.verbs.cookIn) : ITEMS[this.stack.kind].stands ? en.verbs.search : this.isBox && this.storage === inside(this.stack.uid) ? en.verbs.open : en.verbs.take; }
  override get touch(): Touch | null { return this.cooks ? null : 'pick'; }
  get kind(): ItemKind { return this.stack.kind; }
  get uid(): number { return this.stack.uid; }

  use(): UseResult {
    const { belongings, stack } = this;
    if (this.cooks) return { cook: this.storage! };
    if (this.isBox && this.storage === inside(stack.uid)) return { search: true };
    const { name } = en.items[stack.kind];
    // What burns goes into the hand, or it would go out.
    if (stack.lit && belongings.pickUp(stack.uid)) return { say: `${en.took} ${name}` };
    const result = belongings.take(stack.uid);
    if (typeof result === 'number') return { say: `${en.took} ${name}${result > 1 ? ` (${result})` : ''}` };
    return { say: result === 'noRoom' && !belongings.pack ? en.refusals.noRoomPockets : en.refusals[result] };
  }
}

interface View { key: string; group: THREE.Group; pile: THREE.Group; collider: RAPIER.Collider; at: Vec3; /** What stops people walking through furniture. */ solid?: RAPIER.Collider; /** A pot can stand on it. */ carries?: true; }

/** Shows every item lying around or standing in furniture, exactly as the inventory has it. */
export class ItemViews {
  private readonly shapes = new Map<ItemKind, THREE.Group>();
  private readonly views = new Map<string, Map<number, View>>();
  private readonly shelves = new Map<string, Shelf[]>();
  /** From which side somebody cooks at a small stove or a fire. */
  readonly facing = new Map<string, number>();
  private readonly labels = new Map<THREE.Texture, THREE.Material>();

  constructor(
    private readonly b: Builder, private readonly physics: Physics, private readonly belongings: Belongings,
    private readonly light: AnyLight, private readonly moved: (at: Vec3) => void,
    /** Where things on the ground lie as seen from here. Null for those that lie somewhere else. */
    private readonly ground: (at: Vec3) => Vec3 | null = (at) => at,
  ) {
    belongings.listen((place) => { if (place) this.sync(place); });
    this.sync(GROUND);
  }

  addShelves(place: string, shelves: Shelf[]): void {
    this.shelves.set(place, shelves);
    this.sync(place);
  }

  /** The shape of one item. Clone it before use. */
  shape(kind: ItemKind): THREE.Group {
    let shape = this.shapes.get(kind);
    if (!shape) {
      shape = buildItem(this.b, kind, (map) => this.label(map));
      this.shapes.set(kind, shape);
    }
    return shape;
  }

  /** What is about to be built, shown where furniture stands. */
  ghost(kind: ItemKind): Ghost { return new Ghost(this.shape(kind), this.b.root); }

  /** A bench in pieces, for packing it up, setting it up or building it from boards. */
  folding(how: 'fold' | 'build' | 'fire'): Folding {
    const make = (build: (b: Builder) => void) => this.b.detached(() => build(this.b)), bench = how === 'fire' ? new FireLay(make) : how === 'build' ? new BoardBuild(make) : new BoardBench(make).tie();
    this.b.root.add(bench.root);
    return bench;
  }
  /** Everything that is needed to prepare a meal at the stove, moved by hand. */
  cooking(prep: Prep): Folding {
    const work = new MealPrep((build) => this.b.detached(() => build(this.b)), (kind) => this.shape(kind).clone(), prep);
    this.b.root.add(work.root);
    return work;
  }
  /** Hides something that stands or lies in the room while it is in pieces. Returns the way to put it back. */
  veil(uid: number): () => void {
    const view = [...this.views.values()].map((known) => known.get(uid)).find((one) => one);
    if (!view) return () => {};
    view.group.visible = false;
    this.moved(view.at);
    return () => { view.group.visible = true; this.moved(view.at); };
  }
  /** Something moves there, so its shadow is drawn again. */
  stir(at: Vec3): void { this.moved(at); }

  private readonly specials = new Map<string, THREE.Group>();

  /** Something held in the hand: an item, an item without its cap, or a shape of its own. Built once, returned as a copy. */
  special(name: string, what: ItemKind | 'open' | ((b: Builder) => void)): THREE.Group {
    let group = this.specials.get(name);
    if (!group) {
      group = new THREE.Group();
      if (what === 'open') group.add(buildItem(this.b, 'water', (map) => this.label(map), true));
      else if (typeof what === 'string') group.add(this.shape(what).clone());
      else group.add(this.b.detached(() => what(this.b)));
      this.specials.set(name, group);
    }
    return group.clone();
  }

  private label(map: THREE.Texture): THREE.Material {
    const material = this.labels.get(map) ?? lit(new THREE.MeshStandardMaterial({ map, roughness: 0.75 }), this.light);
    this.labels.set(map, material);
    return material;
  }

  /** Builds every shape now, so finding a new item never causes a stutter. */
  prepare(): void { for (const kind of ITEM_KINDS) this.shape(kind); }

  /** Hides one piece of this item while it is in the hand. Returns the way to put it back. */
  hold(uid: number): () => void {
    for (const known of this.views.values()) {
      const view = known.get(uid);
      if (!view) continue;
      // Shelves wrap the pile in one more group, for laying tall things down.
      const pile = view.pile, one = pile.children.length > 1 ? pile.children.at(-1)! : pile;
      const show = (visible: boolean) => { one.visible = visible; this.moved(view.at); };
      show(false);
      return () => show(true);
    }
    return () => {};
  }

  private sync(place: string): void {
    const shelves = this.shelves.get(place);
    if (!shelves && place !== GROUND) return;
    const known = this.views.get(place) ?? new Map<number, View>();
    this.views.set(place, known);
    const current = new Map<number, () => View>();
    if (shelves) {
      const store = this.belongings.store(place);
      for (const stack of store.stacks) current.set(stack.uid, () => this.stand(stack, store, shelves));
    } else for (const { stack, at, turn } of this.belongings.loose.values()) {
      const here = this.ground(at);
      if (here) current.set(stack.uid, () => this.lay(stack, here, turn));
    }

    for (const [uid, view] of known) {
      const stack = this.belongings.find(uid);
      if (stack && current.has(uid) && view.key === keyOf(stack.stack)) { current.delete(uid); continue; }
      view.group.removeFromParent();
      this.physics.removeBox(view.collider);
      if (view.solid || view.carries) this.clearAway(uid, view.solid);
      known.delete(uid);
      this.moved(view.at);
    }
    for (const [uid, build] of current) {
      const view = build();
      known.set(uid, view);
      this.moved(view.at);
    }
  }

  private lay(stack: Stack, at: Vec3, turn: number): View {
    if (ITEMS[stack.kind].heats) return this.stove(stack, at, turn);
    if (ITEMS[stack.kind].stands) return this.furnish(stack, at, turn);
    const [w, h, d] = LOOKS[stack.kind].size;
    // Nobody builds towers of soap: a few stand for all of them.
    const count = Math.min(stack.count, 3), group = this.pile(stack, count);
    group.position.set(...at);
    group.rotation.y = turn;
    this.b.root.add(group);
    // A generous box, so small things are easy to point at.
    const c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
    return this.view(stack, GROUND, group, group, at, [w * c + d * s, h * count, w * s + d * c], null);
  }

  /** A small stove or a fire, with the pot on top. */
  private stove(stack: Stack, at: Vec3, turn: number): View {
    const [w, h, d] = LOOKS[stack.kind].size, group = this.pile(stack, 1), s = Math.sin(turn), c = Math.cos(turn), [across, forward] = ONE_POT.map((n) => n * 0.09) as [number, number];
    group.position.set(...at);
    group.rotation.y = turn;
    this.b.root.add(group);
    const view = this.view(stack, GROUND, group, group, at, [w, h, d], null, turn), x = -across / 2, z = -forward / 2;
    this.addShelves(inside(stack.uid), [{ corner: [at[0] + x * c + z * s, at[1] + h, at[2] - x * s + z * c], across: [across * c, -across * s], forward: [forward * s, forward * c], clear: 0.5, part: null }]);
    return { ...view, carries: true };
  }

  /** Something that was built here. What is on it stands there to be seen, and what is under it can still be reached. */
  private furnish(stack: Stack, at: Vec3, turn: number): View {
    const [w, h, d] = LOOKS[stack.kind].size, group = this.pile(stack, 1), s = Math.sin(turn), c = Math.cos(turn), [ox, oy, oz] = this.b.origin, under = h - 0.2;
    group.position.set(...at);
    group.rotation.y = turn;
    this.b.root.add(group);
    const view = this.view(stack, GROUND, group, group, [at[0], at[1] + under, at[2]], [w, h - under, d], null, turn);
    const solid = this.physics.addBox([at[0] + ox - w / 2, at[1] + oy, at[2] + oz - d / 2], [at[0] + ox + w / 2, at[1] + oy + h, at[2] + oz + d / 2], LAYER.walk, undefined, undefined, turned(turn));
    const across = w - 0.16, forward = d - 0.14, x = -across / 2, z = -forward / 2;
    this.addShelves(inside(stack.uid), [{ corner: [at[0] + x * c + z * s, at[1] + h, at[2] - x * s + z * c], across: [across * c, -across * s], forward: [forward * s, forward * c], clear: 0.5, part: null }]);
    return { ...view, at, solid };
  }

  private clearAway(uid: number, solid?: RAPIER.Collider): void {
    if (solid) this.physics.removeBox(solid);
    const place = inside(uid);
    for (const { group, collider } of this.views.get(place)?.values() ?? []) { group.removeFromParent(); this.physics.removeBox(collider); }
    this.views.delete(place);
    this.shelves.delete(place);
  }

  private stand(stack: Stack, store: Store, shelves: Shelf[]): View {
    const shelf = shelves[Math.floor(stack.y / store.shelfRows)]!;
    const [gw, gh] = sizeOf(stack.kind, stack.turned);
    const u = (stack.x + gw / 2) / store.width, v = ((stack.y % store.shelfRows) + gh / 2) / store.shelfRows;
    const at: Vec3 = [
      shelf.corner[0] + shelf.across[0] * u + shelf.forward[0] * v,
      shelf.corner[1],
      shelf.corner[2] + shelf.across[1] * u + shelf.forward[1] * v,
    ];
    let [w, h, d] = LOOKS[stack.kind].size;
    const flat = h > shelf.clear;
    const count = flat ? 1 : Math.max(1, Math.min(stack.count, Math.floor(shelf.clear / h)));
    const pile = this.pile(stack, count);
    const group = new THREE.Group();
    group.add(pile);
    if (flat) {
      // Too tall for this shelf: laid down with its top toward the front.
      pile.rotation.x = Math.PI / 2;
      pile.position.set(0, d / 2, -h / 2);
      [h, d] = [d, h];
    }
    const front = Math.atan2(shelf.forward[0], shelf.forward[1]);
    group.rotation.y = front + (stack.turned ? Math.PI / 2 : 0);
    // On the heat stands the bowl of the pan, and the handle points to the left and towards whoever cooks.
    if (stack.kind === 'pan' && isHeat(store.id, this.belongings)) {
      group.rotation.y = (this.facing.get(store.id) ?? front) + PAN_TURN;
      pile.position.z = -PAN.ahead;
      group.position.set(at[0], at[1], at[2]);
      this.b.root.add(group);
      return this.view(stack, store.id, group, pile, at, [PAN.radius * 2, h, PAN.radius * 2], shelf);
    }
    const pivot = shelf.part?.pivot ?? [0, 0, 0];
    group.position.set(at[0] - pivot[0], at[1] - pivot[1], at[2] - pivot[2]);
    (shelf.part?.group ?? this.b.root).add(group);
    // On furniture that stands askew, the box that can be touched stands askew as well.
    if (Math.min(Math.abs(shelf.forward[0]), Math.abs(shelf.forward[1])) > 0.01) return this.view(stack, store.id, group, pile, at, [w, h * count, d], shelf, group.rotation.y);
    if (stack.turned !== Math.abs(shelf.forward[0]) > Math.abs(shelf.forward[1])) [w, d] = [d, w];
    return this.view(stack, store.id, group, pile, at, [w, h * count, d], shelf);
  }

  private view(stack: Stack, place: string, group: THREE.Group, pile: THREE.Group, at: Vec3, [w, h, d]: Vec3, shelf: Shelf | null, turn = 0): View {
    const p = [0, 1, 2].map((i) => at[i]! - (shelf?.part ? shelf.part.pivot[i]! : -this.b.origin[i]!));
    const grow = shelf ? 0.004 : 0.012;
    const collider = this.physics.addBox(
      [p[0]! - w / 2 - grow, p[1]!, p[2]! - d / 2 - grow], [p[0]! + w / 2 + grow, p[1]! + h + grow, p[2]! + d / 2 + grow],
      LAYER.touch, { thing: new ItemThing(stack, place, this.belongings) }, shelf?.part?.body, turn ? turned(turn) : undefined,
    );
    return { key: keyOf(stack), group, pile, collider, at };
  }

  private pile({ kind, left, dish }: Stack, count: number): THREE.Group {
    const group = new THREE.Group();
    // Nothing is left in it that could burn.
    if (kind === 'campfire' && !left) { group.add(this.special('burnt fire', (b) => firewood(b, true))); return group; }
    for (let i = 0; i < count; i++) {
      const one = this.shape(kind).clone();
      one.position.y = i * LOOKS[kind].size[1];
      one.rotation.y = i * 0.5 * (LOOKS[kind].size[0] === LOOKS[kind].size[2] ? 1 : 0.1);
      // The open one lies on top.
      if (kind === 'candle' && i === count - 1) one.scale.y = candleScale(left);
      group.add(one);
    }
    if (dish) {
      const fare = fareOf(dish), food = this.special(`${kind} of ${fareKey(fare)}`, (b) => { if (kind === 'foodBox') filling(b, fare); else surface(b, fare, kind === 'pan' ? PAN.inside : POT.inside); });
      food.position.set(0, levelIn(kind, volumeOf(dish)), kind === 'pan' ? PAN.ahead : 0);
      group.add(food);
    }
    return group;
  }

  dispose(): void {
    for (const shape of [...this.shapes.values(), ...this.specials.values()]) shape.traverse((object) => {
      if (object instanceof THREE.Mesh && !object.userData.shared) object.geometry.dispose();
    });
    for (const material of this.labels.values()) { (material as THREE.MeshStandardMaterial).map?.dispose(); material.dispose(); }
  }
}

const turned = (turn: number) => ({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) });
const keyOf = ({ kind, left, x, y, turned, count, dish }: Stack) => `${x},${y},${turned},${count}${dish ? `,${fareKey(fareOf(dish))},${dish.left}` : ''}${kind === 'candle' ? `,${Math.floor(left! / 24)}` : kind === 'campfire' ? `,${left ? 'wood' : 'burnt'}` : ''}`;
