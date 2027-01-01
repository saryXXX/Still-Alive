import { WEAPONS, blowsFor } from '../balance/weapons';
import { ITEMS, type ItemKind, type WearSlot } from '../balance/items';
import { MINUTES_PER_DAY } from '../core/GameClock';
import type { Run } from '../core/Run';
import { en } from '../i18n/en';
import { bagOf, inside, wearing, type MealRefusal, type Refusal } from '../inventory/Belongings';
import { dishState, isHot, portionOf, freshness, infoOf, portionsIn, sizeOf, under, type Spot, type Stack, type Store } from '../inventory/Store';
import { el, keycap, type Screen } from './dom';
import { icon as sign, type IconName } from './icons';
import { NeedsPanel } from './NeedsPanel';

interface Options {
  run: Run;
  /** Container opened beside the player's own things. */
  storage: string | null;
  /** Something was sent to the other side. */
  onTransfer: () => void;
  icon: (kind: ItemKind) => string;
  drop: (uid: number) => void;
  /** Plays the movement and uses up a portion. Resolves to the reason when it is refused. */
  consume: (uid: number, portions?: number) => Promise<MealRefusal | null>;
  /** The player from outside, as large as asked for, turned by so many radians. */
  figure: (turn: number, width: number, height: number) => HTMLCanvasElement | null;
  /** Runs this once, just before the next picture of the game is drawn. Returns how to call it off. */
  beforePicture: (run: () => void) => () => void;
  onClose: () => void;
  /** Holds it under the tap in view. */
  fill: (uid: number) => void;
  /** Closes the inventory and lights the candle. */
  kindle: (uid: number) => void;
  /** Closes the inventory and opens what can be made and repaired. */
  craft: () => void;
  /** Closes the inventory and packs up the workbench, or shows where a packed one could stand. */
  packUp: () => void;
  setUp: () => void;
  /** Puts a small stove down where the player looks. */
  stand: (uid: number) => void;
}
export interface InventoryView extends Screen { readonly needs: NeedsPanel; dispose(): void; }

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const DRAG_FROM = 5;
/** Pixels of the smallest cell. */
const SMALLEST = 14;

/** Beside the figure, from top to bottom. */
const LEFT: readonly WearSlot[] = ['head', 'eyes', 'face', 'body', 'vest', 'hands'], RIGHT: readonly WearSlot[] = ['back', 'shoulder', 'waist', 'belt', 'legs', 'feet'];
const SIGNS: Partial<Record<WearSlot, IconName>> = { back: 'packOutline', eyes: 'eye', vest: 'shield' };

/** The belt on the left, bags and an open container in the middle, and the player with everything they wear on the right. Time keeps running. */
export function inventoryScreen({ run, storage, onTransfer, icon, drop, consume: eat, figure, beforePicture, onClose, fill, kindle, craft, packUp, setUp, stand }: Options): InventoryView {
  const { belongings } = run;
  let selected: number | null = null;
  /** A bag that nobody wears, looked into. */
  let opened: number | null = null;
  let message = '';
  /** What the pointer is over, for the number keys. */
  let pointed: number | null = null;
  let hover = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let drag: { uid: number; turned: boolean; ghost: HTMLElement; x: number; y: number; target: { place: string; spot: Spot } | { bag: number } | 'body' | 'hand' | null } | null = null;

  const panels = el('div', { className: 'bag-panels' });
  const belt = el('section', { className: 'bag-belt' });
  const you = el('section', { className: 'bag-you' });
  const picture = el('canvas', { className: 'figure', role: 'img', ariaLabel: en.bag.you });
  const detail = el('section', { className: 'bag-detail' });
  const status = el('p', { className: 'bag-status', role: 'status' });
  const load = el('div', { className: 'bag-load' });
  const needs = new NeedsPanel(run.needs);
  const close = el('button', { type: 'button', className: 'button', onclick: onClose }, en.bag.close, keycap('Tab'));
  const element = el('main', { className: 'screen bag-screen' },
    el('header', { className: 'bag-head' }, el('h1', {}, sign('backpack'), en.bag.title), status, el('button', { type: 'button', className: 'button', onclick: craft }, sign('gears'), en.craft.open, keycap('B')), close),
    el('div', { className: 'bag' }, belt, panels, you, el('div', { className: 'bag-foot' }, detail, el('div', { className: 'bag-side' }, needs.element, load))),
    el('p', { className: 'bag-help' }, ...(storage
      ? [sign('swap'), en.bag.quick.move, keycap('Shift'), en.bag.quick.stack]
      : [en.bag.help[0]!, keycap('R'), en.bag.help[1]!])));

  const say = (text: string) => { message = text; status.textContent = text; };
  const refuse = (reason: Refusal) => say(en.refusals[reason]);
  const cellOf = (grid: HTMLElement) => grid.getBoundingClientRect().width / Number(grid.dataset.columns);
  const tileOf = (uid: number | string) => element.querySelector<HTMLElement>(`[data-uid="${uid}"]`);

  /** The bags the player has on, and the one that is open. */
  const ownBags = (): Store[] => [...belongings.bags, ...(opened === null ? [] : [belongings.store(inside(opened))])];
  /** Where one click sends something from this place, or null when nothing is open. */
  const across = (place: string): Store[] | null => {
    const bag = opened === null ? null : inside(opened);
    if (place === storage || place === bag) return belongings.bags;
    return storage ? [belongings.store(storage)] : bag ? [belongings.store(bag)] : null;
  };
  function look(uid: number | null): void { opened = uid; say(''); draw(); }

  // ---------------------------------------------------------------- drawing

  function draw(): void {
    const focused = (document.activeElement as HTMLElement | null)?.dataset.uid;
    if (opened !== null && (!belongings.opens(opened) || (belongings.find(opened)!.place !== storage && !belongings.isCarried(belongings.find(opened)!.place)))) opened = null;
    if (selected !== null) {
      const place = belongings.find(selected)?.place;
      if (!place || (place !== storage && !(opened !== null && place === inside(opened)) && !belongings.isCarried(place))) selected = null;
    }
    const own = ownBags(), bag = opened === null ? null : belongings.find(opened)!.stack;
    panels.replaceChildren(
      ...(storage ? [el('div', { className: 'bag-other' }, panel(capital(run.nameOf(storage)), belongings.store(storage), 'door', takeAllButton()))] : []),
      el('div', { className: 'bag-own' },
        ...own.map((store) => (bag && store.id === inside(bag.uid) ? panel(en.bag.inside(en.items[bag.kind].name), store, 'backpack', el('button', { type: 'button', className: 'button take-all', onclick: () => look(null) }, en.bag.shut)) : panel(en.bag.bags[store.id as keyof typeof en.bag.bags], store, store.id === 'pockets' ? 'pocket' : 'backpack'))),
        belongings.pack ? null : el('p', { className: 'bag-wish' }, el('span', {}, en.bag.noPack), sign('packOutline'))));
    drawBelt();
    drawYou();
    fit();
    drawDetail();
    drawLoad();
    if (focused) tileOf(focused)?.focus({ preventScroll: true });
  }

  /**
   * The cells are as large as the room allows. The bags stand in one, two or three columns, whichever leaves the largest cells:
   * the backpack first, and the small ones below each other. Nothing here scrolls: a scrollbar takes room, which changes the cells,
   * which takes the scrollbar away again, in every picture.
   */
  function fit(): void {
    const { clientWidth: wide, clientHeight: high } = panels, own = panels.querySelector<HTMLElement>('.bag-own');
    if (!wide || !own) return;
    // Six places with their names have to fit beside the figure, above what the clothes are worth.
    const beside = you.querySelector<HTMLElement>('.you-body')?.clientHeight ?? 0;
    if (beside) element.style.setProperty('--slot', `${Math.floor(Math.max(30, Math.min(72, (beside - 10) / LEFT.length - 17)))}px`);
    const HEAD = 38, GAP = 26, sizes = ownBags().map(({ width, height }) => ({ width, height })), other = storage ? belongings.store(storage) : null;
    const sections = [...own.querySelectorAll<HTMLElement>('.bag-panel')], wish = own.querySelector<HTMLElement>('.bag-wish');
    let best = { cell: 0, columns: [sizes.map((_, i) => i)] };
    for (let many = 1; many <= Math.min(3, sizes.length); many++) {
      // Cut the row of bags so that the highest column is as low as possible.
      const cuts = many === 1 ? [[]] : many === 2 ? sizes.slice(1).map((_, i) => [i + 1]) : sizes.slice(1).flatMap((_, i) => sizes.slice(i + 2).map((__, k) => [i + 1, i + 2 + k]));
      for (const at of cuts) {
        const columns = [0, ...at].map((from, i) => sizes.map((_, k) => k).slice(from, at[i] ?? sizes.length));
        const across = columns.reduce((sum, list) => sum + Math.max(...list.map((k) => sizes[k]!.width)), 0) + (other?.width ?? 0);
        const gaps = GAP * (columns.length - 1 + (other ? 1 : 0)) + 6;
        const heights = columns.map((list) => (high - list.length * HEAD - (list.length - 1) * 14 - 4) / list.reduce((sum, k) => sum + sizes[k]!.height, 0));
        if (other) heights.push((high - HEAD - 4 - 12 * (other.height / other.shelfRows - 1)) / other.height);
        const cell = Math.min((wide - gaps) / across, ...heights);
        if (cell > best.cell + 0.5) best = { cell, columns };
      }
    }
    // The hint about a backpack stands below the last one.
    const shape = best.columns.map((list) => list.length).join();
    if (own.dataset.shape !== shape) {
      own.dataset.shape = shape;
      own.replaceChildren(...best.columns.map((list, i) => el('div', { className: 'bag-column' }, ...list.map((k) => sections[k]!), i === best.columns.length - 1 ? wish : null)));
    }
    // Names and buttons above the bags need room as well. They are measured instead of guessed.
    let cell = Math.floor(Math.max(SMALLEST, Math.min(86, best.cell)));
    const size = () => element.style.setProperty('--cell', `${cell}px`), spills = () => panels.scrollWidth > panels.clientWidth || panels.scrollHeight > panels.clientHeight;
    for (size(); cell > SMALLEST && spills(); size()) cell--;
  }

  function packBench(): void { if (belongings.store(storage!).stacks.length) say(en.bag.packFull); else packUp(); }
  function takeAllButton(): HTMLElement {
    const button = el('button', { type: 'button', className: 'button take-all', onclick: takeAll, disabled: !belongings.store(storage!).stacks.length }, en.bag.takeAll, keycap('F'));
    if (run.workshop.isBench(storage)) return el('span', { className: 'take-both' }, button, el('button', { type: 'button', className: 'button', onclick: packBench }, en.bag.packUp, keycap('X')));
    const box = bagOf(storage!), found = box === null ? null : belongings.find(box);
    if (!found || ITEMS[found.stack.kind].stands) return button;
    // A box on the floor is picked up with everything in it.
    const lift = el('button', { type: 'button', className: 'button', onclick: () => {
      const result = belongings.take(box!);
      if (typeof result === 'number') { onTransfer(); onClose(); } else say(result === 'noRoom' && !belongings.pack ? en.refusals.noRoomPockets : en.refusals[result]);
    } }, en.bag.pickUp);
    return el('span', { className: 'take-both' }, button, lift);
  }

  /** One place for one thing, whatever its size: on the belt or on the body. */
  function slot(store: Store, x: number, name: string, mark: IconName | null): HTMLElement {
    const stack = store.stacks.find((one) => one.x === x), box = el('div', { className: `slot${stack ? '' : ' free'}`, title: stack ? '' : name, data: { store: store.id, x: String(x) } });
    if (stack) { const one = tile(stack, 0, store.id, true); one.ariaLabel = `${name}: ${one.ariaLabel}`; box.append(one); }
    else if (mark) box.append(sign(mark));
    return box;
  }

  function drawBelt(): void {
    const { heldPlace } = belongings;
    belt.replaceChildren(el('h2', {}, en.bag.belt), ...Array.from({ length: belongings.belt.width }, (_, x) => el('div', { className: `belt-place${heldPlace === x ? ' held' : ''}` }, keycap(String(x + 1)), slot(belongings.belt, x, en.bag.beltFree(x + 1), null))));
    belt.title = en.bag.beltHint;
  }

  function drawYou(): void {
    const side = (slots: readonly WearSlot[]) => el('div', { className: 'you-side' }, ...slots.map((name) => el('div', { className: 'you-place' }, slot(belongings.worn[name], 0, en.bag.slots[name], SIGNS[name] ?? null), el('span', {}, en.bag.slots[name]))));
    const held = belongings.inHand, { warmth, wetThrough, airThrough } = belongings;
    const hand = el('div', { className: `slot hand${held ? '' : ' free'}`, data: { hand: '' } });
    if (held) {
      const button = el('button', { type: 'button', className: 'tile fills', ariaLabel: `${en.bag.hand}: ${en.items[held.kind].name}. ${en.bag.fromHand}`, title: en.bag.fromHand, onclick: () => belongings.hold(null) }, ...face(held, false));
      hand.append(button);
    }
    const share = (value: number) => Math.round(value * 100), worth = [[en.bag.dressedLabels.warm, en.bag.dressed.warm(Math.round(warmth * 10) / 10)], [en.bag.dressedLabels.dry, en.bag.dressed.dry(share(1 - wetThrough))], [en.bag.dressedLabels.air, en.bag.dressed.air(share(1 - airThrough))]];
    you.replaceChildren(el('h2', {}, sign('person'), en.bag.you), el('div', { className: 'you-body' }, side(LEFT), el('div', { className: 'you-figure' }, picture, el('div', { className: 'you-hand' }, hand, el('span', {}, held ? capital(en.items[held.kind].name) : en.bag.handFree))), side(RIGHT)),
      el('dl', { className: 'you-worth' }, ...worth.map(([name, value]) => el('div', {}, el('dt', {}, name!), el('dd', {}, value!)))));
    queuePicture();
  }

  // The figure is drawn again when something changes, when it is turned, and when its place changes its size.
  // It is photographed on the screen of the game, so this has to happen before the game draws over it. Afterwards it would flash up in the corner.
  let turned = 0.42, queued: (() => void) | null = null, shown = '';
  function queuePicture(): void { queued ??= beforePicture(() => { queued = null; drawPicture(); }); }
  function drawPicture(): void {
    const place = picture.parentElement, box = place?.getBoundingClientRect();
    if (!box?.width || !element.isConnected) return;
    const ratio = Math.min(2, devicePixelRatio), high = Math.round(Math.max(120, picture.clientHeight) * ratio), wide = Math.round(picture.clientWidth * ratio);
    const same = [turned, wide, high, belongings.inHand?.kind, ...Object.values(belongings.worn).flatMap(({ stacks }) => stacks.map(({ kind }) => kind))].join();
    if (same === shown) return;
    const drawn = figure(turned, wide, high);
    if (!drawn) return;
    shown = same;
    Object.assign(picture, { width: drawn.width, height: drawn.height });
    picture.getContext('2d')!.drawImage(drawn, 0, 0);
  }
  picture.addEventListener('pointerdown', (event) => {
    let x = event.clientX;
    picture.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => { turned += (e.clientX - x) * 0.012; x = e.clientX; queuePicture(); };
    const end = () => { picture.removeEventListener('pointermove', move); picture.removeEventListener('pointerup', end); picture.removeEventListener('pointercancel', end); };
    picture.addEventListener('pointermove', move); picture.addEventListener('pointerup', end); picture.addEventListener('pointercancel', end);
  });

  function panel(title: string, store: Store, mark: IconName, more: HTMLElement | null = null): HTMLElement {
    const shelves: HTMLElement[] = [];
    for (let row = 0; row < store.height; row += store.shelfRows) {
      const grid = el('div', { className: 'grid', data: { store: store.id, row: String(row), columns: String(store.width) } });
      grid.style.setProperty('--columns', String(store.width));
      grid.style.setProperty('--rows', String(store.shelfRows));
      grid.append(...store.stacks.filter((s) => Math.floor(s.y / store.shelfRows) * store.shelfRows === row)
        .sort((a, b) => a.y - b.y || a.x - b.x).map((stack) => tile(stack, row, store.id)));
      shelves.push(grid);
    }
    return el('section', { className: 'bag-panel', data: { bag: store.id } }, el('h2', {}, sign(mark), title, more), ...shelves);
  }

  function face(stack: Stack, turned: boolean): HTMLElement[] {
    const image = el('img', { src: icon(stack.kind), alt: '', draggable: false });
    const [w, h] = ITEMS[stack.kind].size;
    image.style.setProperty('--w', String(w));
    image.style.setProperty('--h', String(h));
    if (turned) image.classList.add('turned');
    return [image, ...(stack.count > 1 ? [el('span', { className: 'count' }, String(stack.count))] : [])];
  }

  function tile(stack: Stack, firstRow: number, place: string, fills = false): HTMLElement {
    const [w, h] = sizeOf(stack.kind, stack.turned);
    const state = freshness(stack);
    const button = el('button', {
      type: 'button', className: 'tile', data: { uid: String(stack.uid) }, ariaPressed: String(stack.uid === selected),
      ariaLabel: `${en.items[stack.kind].name}${stack.count > 1 ? `, ${stack.count}` : ''}${state && state !== 'fresh' ? `, ${en.bag.freshness[state]}` : ''}`,
    }, ...face(stack, stack.turned));
    if (state && state !== 'fresh') button.append(el('span', { className: `state ${state}` }));
    const { length: within } = belongings.contents(stack.uid);
    if (within) { button.append(el('span', { className: 'within' }, sign('pocket'), String(within))); button.ariaLabel += `, ${en.bag.within(within)}`; }
    if (stack.dish) { button.append(el('span', { className: 'within' }, sign('meal'), String(stack.dish.left))); button.ariaLabel += `, ${en.cook.potOf(stack.dish.id, dishState(stack.dish))}`; }
    if (stack.uid === opened) button.classList.add('opened');
    const { portions } = infoOf(stack);
    if (portions && stack.left !== portions) {
      const bar = el('span', { className: 'portions' });
      bar.style.setProperty('--left', String((stack.left ?? 0) / portions));
      button.append(bar);
      if (stack.count > 1) button.classList.add('begun');
    }
    for (const [name, value] of Object.entries({ x: stack.x, y: stack.y - firstRow, w, h })) button.style.setProperty(`--${name}`, String(value));
    if (fills) button.classList.add('fills');
    button.addEventListener('pointerenter', () => { pointed = stack.uid; });
    button.addEventListener('pointerleave', () => { if (pointed === stack.uid) pointed = null; });
    button.addEventListener('contextmenu', (event) => { event.preventDefault(); clearTimeout(hover); if (!drag) openMenu(stack.uid, event); });
    // What is worn or on the belt is only looked at. One wrong click must not undress anybody.
    if (across(place) && !fills && stack.uid !== opened) {
      button.classList.add('sends');
      button.title = `${place === storage || place === (opened === null ? null : inside(opened)) ? en.bag.sendHint.take : en.bag.sendHint.store}: ${en.items[stack.kind].name}`;
      button.append(el('span', { className: 'across' }, sign('swap')));
      button.addEventListener('click', (event) => transfer(stack.uid, event.shiftKey ? Infinity : 1));
      button.addEventListener('pointerenter', () => { clearTimeout(hover); if (!menu && !drag) hover = window.setTimeout(() => { if (belongings.find(stack.uid) && button.isConnected) select(stack.uid, false); }, 70); });
      button.addEventListener('pointerleave', () => clearTimeout(hover));
      button.addEventListener('focus', () => { if (!menu && selected !== stack.uid && button.matches(':focus-visible')) select(stack.uid); });
    } else {
      // In a narrow window the description is further down.
      button.addEventListener('click', () => { select(stack.uid); detail.scrollIntoView({ block: 'nearest' }); });
      button.addEventListener('dblclick', () => actionsFor(stack.uid)[0]?.act());
    }
    button.addEventListener('pointerdown', (event) => lift(event, stack));
    return button;
  }

  function select(uid: number, quiet = true): void {
    selected = uid;
    // Only passing over a thing does not wipe away what was just said.
    if (quiet) say('');
    for (const other of element.querySelectorAll<HTMLElement>('.tile[data-uid]')) { other.ariaPressed = String(Number(other.dataset.uid) === uid);  }
    drawDetail();
  }

  function drawDetail(): void {
    const found = selected === null ? null : belongings.find(selected);
    if (!found) { detail.replaceChildren(el('h2', {}, sign('target'), en.bag.empty)); return; }
    const { stack } = found;
    const info = infoOf(stack), text = en.items[stack.kind], state = freshness(stack);
    const { dish } = stack, gives = dish ? portionOf(dish) : info.drink ?? info.food;
    const kg = (value: number) => `${value.toFixed(2)} ${en.bag.kg}`;
    const facts = [
      stack.count > 1 ? `${kg(belongings.heft(stack))} (${kg(belongings.heft(stack, 1))} ${en.bag.each})` : kg(belongings.heft(stack)),
      found.place.startsWith('wear-') ? en.bag.light : null,
      belongings.contents(stack.uid).length ? capital(en.bag.within(belongings.contents(stack.uid).length)) : null,
      info.wears && !dish ? en.bag.lasts(stack.left!, info.portions!) : info.shines ? en.bag.charge(stack.left ?? 0, info.portions!) : info.burns ? en.bag.burns(stack.left!) : info.heats ? (stack.left ? en.cook.lasts[info.heats](stack.left) : en.bag.emptied) : stack.kind === 'matches' ? en.bag.matches(portionsIn(stack)) : dish ? `${capital(en.cook.potOf(dish.id, dishState(dish)))}, ${isHot(dish) ? en.cook.hot : en.cook.cold}` : info.portions ? (stack.left ? en.bag.left(stack.left, info.portions) : en.bag.emptied) : null,
      stack.cloudy ? en.cloudy.fact : null,
      info.teaches ? (run.cookbook.knows(info.teaches) ? en.book.knows : en.book.news) : null,
      dish ? en.cook.left(dish.left) : null,
      gives ? [gives.kcal ? `${Math.round(gives.kcal)} ${en.bag.gives.kcal}` : '', gives.ml ? `${Math.round(gives.ml)} ${en.bag.gives.ml}` : ''].filter(Boolean).join(', ') + (info.portions || dish ? ` ${en.bag.gives.per}` : '') : null,
      ...worthOf(stack.kind),
    ].filter((fact) => fact !== null);
    const action = (label: string, run_: () => void, primary = false) =>
      el('button', { type: 'button', className: `button${primary ? ' primary' : ''}`, onclick: run_, data: { action: label } }, label);
    const { uid } = stack;
    const again = (document.activeElement as HTMLElement | null)?.dataset.action;
    detail.replaceChildren(
      el('img', { className: 'bag-picture', src: icon(stack.kind), alt: '', draggable: false }),
      el('div', { className: 'bag-words' }, el('h2', {}, capital(text.name), el('span', { className: `quality ${info.quality}` }, en.qualities[info.quality])),
      el('p', {}, text.about),
      el('ul', { className: 'facts' }, ...facts.map((fact) => el('li', {}, fact)), state ? el('li', { className: state }, en.bag.freshness[state]) : null, keepsUntil(stack.uid))),
      el('div', { className: 'bag-actions' }, ...actionsFor(uid).map(({ label, act }, i) => action(label, act, i === 0))));
    if (again) detail.querySelector<HTMLElement>(`[data-action="${again}"]`)?.focus({ preventScroll: true });
  }

  /** What clothes, bags and tools are good for. */
  function worthOf(kind: ItemKind): string[] {
    const { warm, dry, filters, grip, holds, belt: places, eases, shines, pries, cuts, opensTins, weapon } = ITEMS[kind], { worn, does, weapons } = en.bag, arm = WEAPONS[kind], window = arm && blowsFor(kind, 'window'), door = arm && blowsFor(kind, 'door'), share = (value: number) => Math.round(value * 100);
    return [
      warm && worn.warm(warm), dry && worn.dry(share(dry)), filters && worn.filters(share(filters)), grip && worn.grip(share(grip)), holds && worn.holds(holds[0] * holds[1]), places && worn.belt(places), eases && worn.eases(eases),
      shines && does.shines, pries && does.pries, cuts && does.cuts, opensTins && does.opensTins,
      arm && weapons.classes[arm.class], arm && weapons.damage(arm.damage), arm && weapons.tires(share(arm.tires)), window && weapons.window(window), door && weapons.door(door), weapon && does.weapon,
    ].filter((one): one is string => !!one);
  }

  /** More than one portion at once, when that makes sense. */
  function toTheFull(uid: number): Deed | null {
    const { stack } = belongings.find(uid)!, info = infoOf(stack), { there, full } = run.helpings(uid), { bag } = en;
    if (full < 2 || info.raw || !(stack.dish || info.food || info.drink)) return null;
    const drink = !!info.drink || stack.dish?.id === 'water', label = there === full ? (drink ? bag.drinkAll : bag.eatAll) : drink ? bag.drinkFull : bag.eatFull;
    return { label: label(full), act: () => { void consume(uid, full); } };
  }

  interface Deed { label: string; act: () => void; }
  /** Everything that can be done with it where it is now. What people want most often comes first. */
  function actionsFor(uid: number): Deed[] {
    const found = belongings.find(uid);
    if (!found) return [];
    const { stack, place } = found, info = infoOf(stack), { bag } = en, carried = belongings.isCarried(place), onBelt = place === belongings.belt.id, onBody = place.startsWith('wear-');
    const deeds: (Deed | string | null | boolean | undefined)[] = [
      info.teaches && { label: en.book.read, act: () => { if (run.cookbook.learn(info.teaches!, 'card')) say(en.book.learned.card(en.cook.dishes[info.teaches!])); else say(en.book.already); drawDetail(); } },
      belongings.opens(uid) && (opened === uid ? { label: bag.shut, act: () => look(null) } : { label: bag.look, act: () => look(uid) }),
      (stack.dish || ((info.food || info.drink) && !info.raw)) && { label: info.drink || stack.dish?.id === 'water' ? bag.drink : bag.eat, act: () => { void consume(uid); } },
      toTheFull(uid),
      info.empty !== undefined && !!info.drink && carried && stack.left! < info.portions! && run.canFill && { label: bag.fill, act: () => { if (belongings.roomIn(stack)) fill(uid); else say(en.refusals.tooHeavy); } },
      info.burns && (stack.lit ? { label: bag.putOut, act: () => { belongings.snuff(uid); say(''); } } : { label: bag.kindle, act: () => { if (belongings.matches) kindle(uid); else say(en.candle.noMatches); } }),
      stack.kind === 'benchKit' && carried && { label: bag.setUp, act: () => { if (run.benchRoom) setUp(); else say(en.craft.trouble.notHere); } },
      info.heats === 'camp' && carried && { label: en.hearth.stand, act: () => stand(uid) },
      !!stack.dish && { label: bag.pourAway, act: () => { belongings.pourAway(uid); say(en.cook.poured(en.items[stack.kind].name)); } },
      info.worn && !onBody && { label: bag.wear, act: () => settle(belongings.wear(uid)) },
      onBody && { label: bag.takeOff, act: () => settle(belongings.takeOff(uid)) },
      info.tool && (belongings.inHand?.uid === uid ? { label: bag.fromHand, act: () => { belongings.hold(null); say(''); } } : { label: bag.toHand, act: () => takeInHand(uid) }),
      info.tool && (onBelt ? { label: bag.takeOff, act: () => settle(belongings.takeOff(uid)) } : { label: bag.toBelt, act: () => settle(belongings.sling(uid)) }),
      !!belongings.torchFor(uid) && { label: bag.reload, act: () => { belongings.reload(uid); say(''); } },
      !carried ? { label: bag.take, act: () => sendAcross(uid) } : storage && { label: bag.store, act: () => sendAcross(uid) },
      !onBelt && !onBody && info.size[0] !== info.size[1] && { label: bag.turn, act: () => turn(uid) },
      stack.count > 1 && { label: bag.split, act: () => settle(belongings.split(uid)) },
      { label: bag.drop, act: () => putDown(uid) },
    ];
    return deeds.filter((one): one is Deed => !!one && typeof one === 'object');
  }

  function takeInHand(uid: number): void {
    const result = belongings.sling(uid);
    if (typeof result !== 'number') return refuse(result);
    const place = belongings.find(uid)!.stack.x;
    if (belongings.heldPlace !== place) belongings.hold(place);
    say('');
  }

  // ---------------------------------------------------------------- the menu of the right button

  let menu: HTMLElement | null = null;
  function closeMenu(): void { menu?.remove(); menu = null; }
  function openMenu(uid: number, event: MouseEvent): void {
    closeMenu();
    select(uid);
    const deeds = actionsFor(uid), from = tileOf(uid)?.getBoundingClientRect();
    if (!deeds.length || !from) return;
    menu = el('div', { className: 'bag-menu', role: 'menu', ariaLabel: capital(en.items[belongings.find(uid)!.stack.kind].name) },
      ...deeds.map(({ label, act }, i) => el('button', { type: 'button', role: 'menuitem', className: i ? '' : 'first', onclick: () => { closeMenu(); act(); } }, label)));
    element.append(menu);
    // A key opens it without a place of its own.
    const x = event.clientX || from.left + from.width / 2, y = event.clientY || from.top + from.height / 2, { width, height } = menu.getBoundingClientRect();
    Object.assign(menu.style, { left: `${Math.min(x, innerWidth - width - 8)}px`, top: `${Math.min(y, innerHeight - height - 8)}px` });
    (menu.firstElementChild as HTMLElement).focus({ preventScroll: true });
  }
  element.addEventListener('pointerdown', (event) => { if (menu && !menu.contains(event.target as Node)) closeMenu(); }, { capture: true });
  element.addEventListener('contextmenu', (event) => event.preventDefault());

  /** Expiry date where the item lies now. It changes when the item is moved into or out of the cold. */
  function keepsUntil(uid: number): HTMLElement | null {
    const hours = belongings.goodFor(uid);
    if (hours === null || hours === 0) return null;
    const { stack, place } = belongings.find(uid)!;
    if (hours === Infinity) return el('li', {}, infoOf(stack).keeps ? en.bag.frozen : en.bag.forever);
    const day = Math.floor((run.clock.totalMinutes + hours * 60) / MINUTES_PER_DAY) + 1;
    const cold = belongings.powered && belongings.store(place).climate !== 'room';
    return el('li', {}, en.bag.until(day) + (cold ? `, ${en.bag.whileCold}` : ''));
  }

  function drawLoad(): void {
    const { weight, overloaded } = belongings;
    const bar = el('div', { className: `bar${overloaded ? ' heavy' : ''}` });
    bar.style.setProperty('--load', String(Math.min(1, weight / belongings.most)));
    bar.style.setProperty('--comfortable', String(belongings.comfortable / belongings.most));
    load.replaceChildren(bar,
      el('p', {}, en.bag.weight(weight.toFixed(1), belongings.comfortable, belongings.most)),
      ...(overloaded ? [el('p', { className: 'heavy' }, en.bag.heavy)] : []),
      el('p', {}, en.bag.today(run.today.kcal, (run.today.ml / 1000).toFixed(2))));
  }

  // ---------------------------------------------------------------- acting

  function settle(result: number | Refusal): void { if (typeof result === 'number') say(''); else refuse(result); }

  /** One click: over to the other side at once, onto a started stack if there is one. */
  function transfer(uid: number, count: number): void {
    const found = belongings.find(uid);
    const to = found && across(found.place);
    if (!found || !to || drag) return;
    const { stack, place } = found, taking = to[0] === belongings.bags[0];
    const button = tileOf(uid), from = button?.getBoundingClientRect();
    // For keyboards: afterwards the next item on the same side is ready, not the one that left.
    const beside = [button?.nextElementSibling, button?.previousElementSibling].map((node) => (node as HTMLElement | null | undefined)?.dataset.uid).find(Boolean);
    const before = new Map(to.flatMap((store) => store.stacks.map((one) => [one.uid, one.count])));
    message = '';
    const result = belongings.send(uid, to, count);
    if (typeof result !== 'number') {
      say(result === 'tooHeavy' || result === 'fullBag' ? en.refusals[result] : taking ? (belongings.pack ? en.refusals.noRoom : en.refusals.noRoomPockets) : en.bag.full(run.nameOf(to[0]!.id)));
      shake(uid);
      return;
    }
    say('');
    onTransfer();
    const landed = to.flatMap((store) => store.stacks).find((one) => one.count > (before.get(one.uid) ?? 0));
    if (!landed || !from) return;
    select(landed.uid);
    if (beside && belongings.find(uid)?.place !== place) tileOf(beside)?.focus({ preventScroll: true });
    fly(stack, from, landed.uid);
  }

  /** The item is seen to move, so nobody has to search for where it went. */
  function fly(stack: Stack, from: DOMRect, uid: number): void {
    const target = tileOf(uid);
    if (!target) return;
    target.animate([{ filter: 'brightness(1.9)' }, { filter: 'brightness(1)' }], { duration: 420, easing: 'ease-out' });
    if (calm.matches) return;
    const to = target.getBoundingClientRect();
    const ghost = el('img', { className: 'flying', src: icon(stack.kind), alt: '' });
    Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    element.append(ghost);
    const moved = `translate(${to.left + to.width / 2 - from.left - from.width / 2}px, ${to.top + to.height / 2 - from.top - from.height / 2}px)`;
    ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `${moved} scale(1.06)`, opacity: 0.95, offset: 0.85 }, { transform: moved, opacity: 0 }], { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
      .finished.then(() => ghost.remove(), () => ghost.remove());
  }

  /** Refused: the item stays, and says so. */
  function shake(uid: number): void {
    const button = tileOf(uid);
    button?.animate(calm.matches ? [{ filter: 'brightness(1.7) hue-rotate(-30deg)' }, { filter: 'none' }] : [0, -5, 5, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 260 });
    status.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 200 });
  }

  /** Everything that fits, at once. */
  function takeAll(): void {
    if (!storage || drag || !belongings.store(storage).stacks.length) return;
    closeMenu();
    const { taken, left, refusal } = belongings.takeAll(storage);
    if (taken) onTransfer();
    say([taken ? en.bag.tookAll(taken) : '', left ? en.bag.tookSome[refusal === 'tooHeavy' ? 'tooHeavy' : 'noRoom'] : ''].filter(Boolean).join(' '));
    if (left) status.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 200 });
    if (!element.contains(document.activeElement)) close.focus({ preventScroll: true });
  }

  function sendAcross(uid: number): void {
    const place = belongings.find(uid)?.place;
    if (!place) return;
    if (!belongings.isCarried(place)) settle(belongings.take(uid));
    else if (storage) settle(belongings.send(uid, [belongings.store(storage)]));
    else settle(belongings.send(uid, belongings.bags.filter((bag) => bag.id !== place)));
  }

  /** Steps aside while the player eats, then comes back. */
  async function consume(uid: number, portions = 1): Promise<void> {
    if (element.inert) return;
    say('');
    const refusal = belongings.mealRefusal(uid);
    if (refusal) return say(en.refusals[refusal]);
    element.classList.add('aside');
    element.inert = true;
    const late = await eat(uid, portions);
    element.classList.remove('aside');
    element.inert = false;
    if (late) say(en.refusals[late]);
    drawLoad();
    const next = detail.querySelector<HTMLElement>('.primary') ?? close;
    if (element.isConnected) next.focus({ preventScroll: true });
  }

  function turn(uid: number): void {
    const { stack, place } = belongings.find(uid)!;
    settle(belongings.place(uid, place, { x: stack.x, y: stack.y, turned: !stack.turned }));
  }

  function putDown(uid: number): void {
    say('');
    drop(uid);
    // A full bag stays where it is.
    if (belongings.isCarried(belongings.find(uid)?.place ?? '')) { refuse('notEmpty'); shake(uid); }
  }

  // ---------------------------------------------------------------- dragging

  function lift(event: PointerEvent, stack: Stack): void {
    if (event.button !== 0) return;
    const from = { x: event.clientX, y: event.clientY };
    const move = (e: PointerEvent) => {
      if (!drag) {
        if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_FROM || !belongings.find(stack.uid)) return;
        select(stack.uid);
        const ghost = el('div', { className: 'ghost' }, ...face(stack, stack.turned));
        element.append(ghost);
        element.classList.add('dragging');
        closeMenu();
        tileOf(stack.uid)?.classList.add('lifted');
        drag = { uid: stack.uid, turned: stack.turned, ghost, x: 0, y: 0, target: null };
      }
      drag.x = e.clientX; drag.y = e.clientY;
      aim();
    };
    const end = (e: PointerEvent) => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      if (!drag) return;
      const { uid, target, x, y } = drag;
      stopDrag();
      if (e.type === 'pointercancel' || !belongings.find(uid)) return;
      if (target === 'body') settle(belongings.wear(uid));
      else if (target === 'hand') takeInHand(uid);
      else if (target && 'bag' in target) settle(belongings.packInto(uid, target.bag));
      else if (target) exchange(uid, target.place, target.spot);
      else if (!document.elementFromPoint(x, y)?.closest('.bag')) putDown(uid);
      draw();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }

  /** Finds the cells under the dragged item and shows whether it fits. */
  function aim(): void {
    if (!drag) return;
    const { uid, turned, ghost, x, y } = drag;
    const found = belongings.find(uid);
    if (!found) return stopDrag();
    const [w, h] = sizeOf(found.stack.kind, turned);
    const below = document.elementFromPoint(x, y), grid = below?.closest<HTMLElement>('.grid') ?? null, slotBelow = below?.closest<HTMLElement>('.slot') ?? null;
    const cell = cellOf(grid ?? panels.querySelector<HTMLElement>('.grid')!);
    ghost.style.setProperty('--cell', `${cell}px`);
    ghost.style.setProperty('--w', String(w));
    ghost.style.setProperty('--h', String(h));
    ghost.style.transform = `translate(${x - (w * cell) / 2}px, ${y - (h * cell) / 2}px)`;
    drag.target = null;
    clearAim();
    ghost.classList.toggle('outside', !below?.closest('.bag'));
    const { stack } = found, info = infoOf(stack);
    if (slotBelow) {
      const hand = slotBelow.dataset.hand !== undefined, spot: Spot = { x: Number(slotBelow.dataset.x ?? 0), y: 0, turned: false };
      drag.target = hand ? 'hand' : { place: slotBelow.dataset.store!, spot };
      slotBelow.classList.add('aimed', (hand ? info.tool : belongings.canPlace(uid, slotBelow.dataset.store!, spot)) ? 'fits' : 'refused');
      return;
    }
    if (below?.closest('.you-body') && info.worn) {
      // Anywhere on the figure: it goes where it belongs.
      drag.target = 'body';
      you.querySelector(`[data-store="${wearing(info.worn)}"]`)?.classList.add('aimed', 'fits');
      return;
    }
    // Dropped on a bag, things go into it. Bags change places instead.
    const bag = below?.closest<HTMLElement>('.tile[data-uid]'), into = Number(bag?.dataset.uid);
    if (bag && into !== uid && !info.holds && belongings.opens(into) && belongings.contentsFit(uid, into)) {
      drag.target = { bag: into };
      bag.classList.add('aimed', 'fits');
      return;
    }
    if (!grid) return;
    const box = grid.getBoundingClientRect();
    const store = belongings.store(grid.dataset.store!), row = Number(grid.dataset.row);
    const clamp = (value: number, most: number) => Math.max(0, Math.min(most, value));
    const spot: Spot = {
      x: clamp(Math.round((x - box.left) / cell - w / 2), Math.max(0, store.width - w)),
      y: row + clamp(Math.round((y - box.top) / cell - h / 2), Math.max(0, store.shelfRows - h)),
      turned,
    };
    const fits = belongings.canPlace(uid, store.id, spot);
    // Something of the same size lies there: the two change places.
    const swaps = fits && [...under(store, stack.kind, spot)].some((one) => one.uid !== uid);
    const mark = el('div', { className: `aim${fits ? '' : ' refused'}${swaps ? ' swaps' : ''}` }, swaps ? sign('swap') : null);
    for (const [name, value] of Object.entries({ x: spot.x, y: spot.y - row, w, h })) mark.style.setProperty(`--${name}`, String(value));
    grid.append(mark);
    // Letting go on a refused place explains why and leaves the item where it was.
    drag.target = { place: store.id, spot };
  }

  /** Puts it there. When two things change places, the other one is seen to go, and it is said. */
  function exchange(uid: number, place: string, spot: Spot): void {
    const { stack } = belongings.find(uid)!, others = [...under(belongings.store(place), stack.kind, spot)].filter((one) => one.uid !== uid), other = others.length === 1 ? others[0]! : null;
    const from = other && tileOf(other.uid)?.getBoundingClientRect(), was = other && { place, x: other.x, y: other.y };
    settle(belongings.place(uid, place, spot));
    const now = other && belongings.find(other.uid);
    if (!was || !now || (now.place === was.place && now.stack.x === was.x && now.stack.y === was.y)) return;
    say(en.bag.swapped(en.items[stack.kind].name, en.items[now.stack.kind].name));
    if (from) requestAnimationFrame(() => fly(now.stack, from, now.stack.uid));
  }

  function clearAim(): void {
    panels.querySelector('.aim')?.remove();
    for (const one of element.querySelectorAll('.aimed')) one.classList.remove('aimed', 'fits', 'refused');
  }

  function stopDrag(): void {
    drag?.ghost.remove();
    drag = null;
    element.classList.remove('dragging');
    clearAim();
    element.querySelector('.lifted')?.classList.remove('lifted');
  }

  // ---------------------------------------------------------------- keys

  function key(event: KeyboardEvent): void {
    if (element.inert) return;
    const free = !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !drag;
    if (event.code === 'KeyF' && free) return takeAll();
    if (event.code === 'KeyB' && free) return craft();
    if (event.code === 'KeyX' && free && run.workshop.isBench(storage)) return packBench();
    if (/^Digit[1-6]$/.test(event.code) && free) return toBelt(Number(event.code[5]) - 1);
    if (event.code === 'KeyR' && !event.repeat) {
      if (drag) {
        drag.turned = !drag.turned;
        const kind = belongings.find(drag.uid)!.stack;
        drag.ghost.replaceChildren(...face(kind, drag.turned));
        aim();
      } else if (selected !== null && ITEMS[belongings.find(selected)!.stack.kind].size[0] !== ITEMS[belongings.find(selected)!.stack.kind].size[1]) turn(selected);
    }
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction || drag) return;
    event.preventDefault();
    const all = [...(menu ?? element).querySelectorAll<HTMLElement>('button:not(:disabled)')];
    const centre = (node: Element) => { const b = node.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] as const; };
    const now = all.find((node) => node === document.activeElement);
    if (!now) return all[0]?.focus();
    const [x, y] = centre(now);
    let best: HTMLElement | null = null, least = Infinity;
    for (const node of all) {
      const [nx, ny] = centre(node);
      const ahead = (nx - x) * direction[0]! + (ny - y) * direction[1]!;
      if (ahead < 4) continue;
      const aside = Math.abs((nx - x) * direction[1]!) + Math.abs((ny - y) * direction[0]!);
      if (ahead + aside * 2.5 < least) { least = ahead + aside * 2.5; best = node; }
    }
    best?.focus();
  }

  /** A number key: the tool under the pointer, or the chosen one, gets this place on the belt. Without one, the tool there comes to hand. */
  function toBelt(place: number): void {
    if (place >= belongings.belt.width) return;
    const uid = [pointed, selected].find((one) => one !== null && belongings.find(one) && infoOf(belongings.find(one)!.stack).tool), found = uid ? belongings.find(uid) : null;
    if (found && !(found.place === belongings.belt.id && found.stack.x === place)) settle(belongings.place(uid!, belongings.belt.id, { x: place, y: 0, turned: false }));
    else { belongings.hold(place); say(''); }
  }

  addEventListener('keydown', key);
  const resized = new ResizeObserver(() => { fit(); queuePicture(); });
  resized.observe(panels); resized.observe(you);
  // Only once it could be drawn: nothing may stay behind that cannot be drawn.
  draw();
  const unlisten = belongings.listen(() => { if (!drag) { closeMenu(); draw(); status.textContent = message; } });
  return {
    element, needs, focus: panels.querySelector<HTMLElement>('.tile') ?? close, onEscape: () => { if (!menu) return onClose(); closeMenu(); if (selected !== null) tileOf(selected)?.focus({ preventScroll: true }); },
    dispose() { clearTimeout(hover); queued?.(); resized.disconnect(); closeMenu(); stopDrag(); removeEventListener('keydown', key); unlisten(); },
  };
}
