import { CARRY, ITEMS, type ItemKind } from '../balance/items';
import { MINUTES_PER_DAY } from '../core/GameClock';
import type { Run } from '../core/Run';
import { en } from '../i18n/en';
import type { MealRefusal, Refusal } from '../inventory/Belongings';
import { freshness, infoOf, sizeOf, weightOf, type Spot, type Stack, type Store } from '../inventory/Store';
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
  consume: (uid: number) => Promise<MealRefusal | null>;
  onClose: () => void;
}
export interface InventoryView extends Screen { readonly needs: NeedsPanel; dispose(): void; }

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const DRAG_FROM = 5;

/** Backpack, pockets and an open container side by side. Time keeps running. */
export function inventoryScreen({ run, storage, onTransfer, icon, drop, consume: eat, onClose }: Options): InventoryView {
  const { belongings } = run;
  let selected: number | null = null;
  let message = '';
  /** Kept by a right click. Other items can then be passed over without changing the description. */
  let kept = false;
  let hover = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let drag: { uid: number; turned: boolean; ghost: HTMLElement; x: number; y: number; target: { place: string; spot: Spot } | null } | null = null;

  const panels = el('div', { className: 'bag-panels' });
  const detail = el('section', { className: 'bag-detail' });
  const status = el('p', { className: 'bag-status', role: 'status' });
  const load = el('div', { className: 'bag-load' });
  const needs = new NeedsPanel(run.needs);
  const close = el('button', { type: 'button', className: 'button', onclick: onClose }, en.bag.close, keycap('Tab'));
  const element = el('main', { className: 'screen bag-screen' },
    el('header', { className: 'bag-head' }, el('h1', {}, sign('backpack'), en.bag.title), close),
    el('div', { className: 'bag' }, panels, el('div', { className: 'bag-side' }, detail, status, el('div', { className: 'divider' }), needs.element, load)),
    storage
      ? el('p', { className: 'bag-help' }, sign('swap'), en.bag.quick.move, keycap('Shift'), en.bag.quick.stack)
      : el('p', { className: 'bag-help' }, en.bag.help[0]!, keycap('R'), en.bag.help[1]!));

  const say = (text: string) => { message = text; status.textContent = text; };
  const refuse = (reason: Refusal) => say(en.refusals[reason]);
  const cellOf = (grid: HTMLElement) => grid.clientWidth / Number(grid.dataset.columns);

  // ---------------------------------------------------------------- drawing

  function draw(): void {
    const focused = (document.activeElement as HTMLElement | null)?.dataset.uid;
    if (selected !== null) {
      const place = belongings.find(selected)?.place;
      if (!place || (place !== storage && !belongings.isCarried(place))) selected = null;
    }
    // The cells are as large as the window allows for everything that is open.
    const own = [belongings.pockets, ...(belongings.pack ? [belongings.pack] : [])], open = storage ? [belongings.store(storage)] : [];
    const widest = (stores: Store[]) => Math.max(0, ...stores.map((store) => store.width));
    element.style.setProperty('--across', String(widest(own) + widest(open)));
    element.style.setProperty('--sides', String(open.length ? 2 : 1));
    // Each side has its rows, and headings and gaps that keep their size.
    const rows = (stores: Store[]) => stores.reduce((sum, store) => sum + store.height, 0);
    const rest = (stores: Store[]) => stores.reduce((sum, store) => sum + 42 + 12 * (store.height / store.shelfRows - 1), 20 * (stores.length - 1));
    const high = (stores: Store[], more = 0) => `(100vh - var(--around) - ${rest(stores) + more}px) / ${rows(stores)}`;
    element.style.setProperty('--fit', `min(${[high(own, belongings.pack ? 0 : 120), ...(open.length ? [high(open)] : [])].join()}, 104px)`);
    panels.replaceChildren(
      ...(storage ? [panel(capital(run.apartment.things.find((t) => t.id === storage)!.label), belongings.store(storage), 'door')] : []),
      el('div', { className: 'bag-own' },
        ...(belongings.pack ? [panel(en.bag.pack, belongings.pack, 'backpack')] : []),
        panel(en.bag.pockets, belongings.pockets, 'pocket'),
        belongings.pack ? null : el('p', { className: 'bag-wish' }, el('span', {}, en.bag.noPack), sign('packOutline'))));
    drawDetail();
    drawLoad();
    if (focused) panels.querySelector<HTMLElement>(`[data-uid="${focused}"]`)?.focus({ preventScroll: true });
  }

  function panel(title: string, store: Store, picture: IconName): HTMLElement {
    const shelves: HTMLElement[] = [];
    for (let row = 0; row < store.height; row += store.shelfRows) {
      const grid = el('div', { className: 'grid', data: { store: store.id, row: String(row), columns: String(store.width) } });
      grid.style.setProperty('--columns', String(store.width));
      grid.style.setProperty('--rows', String(store.shelfRows));
      grid.append(...store.stacks.filter((s) => Math.floor(s.y / store.shelfRows) * store.shelfRows === row)
        .sort((a, b) => a.y - b.y || a.x - b.x).map((stack) => tile(stack, row, store.id)));
      shelves.push(grid);
    }
    return el('section', { className: 'bag-panel' }, el('h2', {}, sign(picture), title), ...shelves);
  }

  function face(stack: Stack, turned: boolean): HTMLElement[] {
    const image = el('img', { src: icon(stack.kind), alt: '', draggable: false });
    const [w, h] = ITEMS[stack.kind].size;
    image.style.setProperty('--w', String(w));
    image.style.setProperty('--h', String(h));
    if (turned) image.classList.add('turned');
    return [image, ...(stack.count > 1 ? [el('span', { className: 'count' }, String(stack.count))] : [])];
  }

  function tile(stack: Stack, firstRow: number, place: string): HTMLElement {
    const [w, h] = sizeOf(stack.kind, stack.turned);
    const state = freshness(stack);
    const button = el('button', {
      type: 'button', className: 'tile', data: { uid: String(stack.uid) }, ariaPressed: String(stack.uid === selected),
      ariaLabel: `${en.items[stack.kind].name}${stack.count > 1 ? `, ${stack.count}` : ''}${state && state !== 'fresh' ? `, ${en.bag.freshness[state]}` : ''}`,
    }, ...face(stack, stack.turned));
    if (state && state !== 'fresh') button.append(el('span', { className: `state ${state}` }));
    const { portions } = infoOf(stack);
    if (portions && stack.left !== portions) {
      const bar = el('span', { className: 'portions' });
      bar.style.setProperty('--left', String((stack.left ?? 0) / portions));
      button.append(bar);
    }
    for (const [name, value] of Object.entries({ x: stack.x, y: stack.y - firstRow, w, h })) button.style.setProperty(`--${name}`, String(value));
    if (storage) {
      button.classList.add('sends');
      button.title = `${place === storage ? en.bag.sendHint.take : en.bag.sendHint.store}: ${en.items[stack.kind].name}`;
      button.append(el('span', { className: 'across' }, sign('swap')));
      button.addEventListener('click', (event) => transfer(stack.uid, event.shiftKey ? Infinity : 1));
      button.addEventListener('pointerenter', () => { clearTimeout(hover); if (!kept && !drag) hover = window.setTimeout(() => { if (belongings.find(stack.uid) && button.isConnected) select(stack.uid); }, 70); });
      button.addEventListener('pointerleave', () => clearTimeout(hover));
      button.addEventListener('focus', () => { if (!kept && selected !== stack.uid && button.matches(':focus-visible')) select(stack.uid); });
      button.addEventListener('contextmenu', (event) => { event.preventDefault(); clearTimeout(hover); kept = !(kept && selected === stack.uid); select(stack.uid); });
    } else {
      // In a narrow window the description is further down.
      button.addEventListener('click', () => { select(stack.uid); detail.scrollIntoView({ block: 'nearest' }); });
      button.addEventListener('dblclick', () => sendAcross(stack.uid));
    }
    button.addEventListener('pointerdown', (event) => lift(event, stack));
    return button;
  }

  function select(uid: number): void {
    selected = uid;
    say('');
    for (const other of panels.querySelectorAll<HTMLElement>('.tile')) { other.ariaPressed = String(Number(other.dataset.uid) === uid); other.classList.toggle('kept', kept && Number(other.dataset.uid) === uid); }
    drawDetail();
  }

  function drawDetail(): void {
    const found = selected === null ? null : belongings.find(selected);
    if (!found) { detail.replaceChildren(el('h2', {}, sign('target'), en.bag.empty)); return; }
    const { stack, place } = found;
    const info = infoOf(stack), text = en.items[stack.kind], state = freshness(stack);
    const gives = info.drink ?? info.food;
    const kg = (value: number) => `${value.toFixed(2)} ${en.bag.kg}`;
    const facts = [
      stack.count > 1 ? `${kg(weightOf(stack))} (${kg(weightOf(stack, 1))} ${en.bag.each})` : kg(weightOf(stack)),
      info.portions ? (stack.left ? en.bag.left(stack.left, info.portions) : en.bag.emptied) : null,
      gives ? [gives.kcal ? `${gives.kcal} ${en.bag.gives.kcal}` : '', gives.ml ? `${gives.ml} ${en.bag.gives.ml}` : ''].filter(Boolean).join(', ') + (info.portions ? ` ${en.bag.gives.per}` : '') : null,
    ].filter((fact) => fact !== null);
    const action = (label: string, run_: () => void, primary = false) =>
      el('button', { type: 'button', className: `button${primary ? ' primary' : ''}`, onclick: run_, data: { action: label } }, label);
    const { uid } = stack;
    const carried = belongings.isCarried(place);
    const again = (document.activeElement as HTMLElement | null)?.dataset.action;
    detail.replaceChildren(
      el('h2', {}, sign('target'), capital(text.name)),
      el('img', { className: 'bag-picture', src: icon(stack.kind), alt: '', draggable: false }),
      el('p', { className: `quality ${info.quality}` }, en.qualities[info.quality]),
      el('p', {}, text.about),
      el('ul', { className: 'facts' }, ...facts.map((fact) => el('li', {}, fact)), state ? el('li', { className: state }, en.bag.freshness[state]) : null, keepsUntil(stack.uid)),
      el('div', { className: 'bag-actions' },
        gives ? action(info.drink ? en.bag.drink : en.bag.eat, () => { void consume(uid); }, true) : null,
        !carried ? action(en.bag.take, () => sendAcross(uid)) : storage ? action(en.bag.store, () => sendAcross(uid)) : null,
        info.size[0] !== info.size[1] ? action(en.bag.turn, () => turn(uid)) : null,
        stack.count > 1 ? action(en.bag.split, () => settle(belongings.split(uid))) : null,
        action(en.bag.drop, () => putDown(uid))));
    if (again) detail.querySelector<HTMLElement>(`[data-action="${again}"]`)?.focus({ preventScroll: true });
  }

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
    bar.style.setProperty('--load', String(Math.min(1, weight / CARRY.most)));
    bar.style.setProperty('--comfortable', String(CARRY.comfortable / CARRY.most));
    load.replaceChildren(bar,
      el('p', {}, en.bag.weight(weight.toFixed(1), CARRY.comfortable, CARRY.most)),
      ...(overloaded ? [el('p', { className: 'heavy' }, en.bag.heavy)] : []),
      el('p', {}, en.bag.today(run.today.kcal, (run.today.ml / 1000).toFixed(2))));
  }

  // ---------------------------------------------------------------- acting

  function settle(result: number | Refusal): void { if (typeof result === 'number') say(''); else refuse(result); }

  /** One click: over to the other side at once, onto a started stack if there is one. */
  function transfer(uid: number, count: number): void {
    const found = belongings.find(uid);
    if (!found || !storage || drag) return;
    const { stack, place } = found, taking = place === storage;
    const to = taking ? belongings.carried : [belongings.store(storage)];
    const button = panels.querySelector<HTMLElement>(`[data-uid="${uid}"]`), from = button?.getBoundingClientRect();
    // For keyboards: afterwards the next item on the same side is ready, not the one that left.
    const beside = [button?.nextElementSibling, button?.previousElementSibling].map((node) => (node as HTMLElement | null | undefined)?.dataset.uid).find(Boolean);
    const before = new Map(to.flatMap((store) => store.stacks.map((one) => [one.uid, one.count])));
    kept = false;
    message = '';
    const result = belongings.send(uid, to, count);
    if (typeof result !== 'number') {
      say(result === 'tooHeavy' ? en.refusals.tooHeavy : taking ? (belongings.pack ? en.refusals.noRoom : en.refusals.noRoomPockets) : en.bag.full(run.apartment.things.find((t) => t.id === storage)!.label));
      shake(uid);
      return;
    }
    say('');
    onTransfer();
    const landed = to.flatMap((store) => store.stacks).find((one) => one.count > (before.get(one.uid) ?? 0));
    if (!landed || !from) return;
    select(landed.uid);
    if (belongings.find(uid)?.place !== place) panels.querySelector<HTMLElement>(`[data-uid="${beside}"]`)?.focus({ preventScroll: true });
    fly(stack, from, landed.uid);
  }

  /** The item is seen to move, so nobody has to search for where it went. */
  function fly(stack: Stack, from: DOMRect, uid: number): void {
    const target = panels.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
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
    const button = panels.querySelector<HTMLElement>(`[data-uid="${uid}"]`);
    button?.animate(calm.matches ? [{ filter: 'brightness(1.7) hue-rotate(-30deg)' }, { filter: 'none' }] : [0, -5, 5, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 260 });
    status.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 200 });
  }

  function sendAcross(uid: number): void {
    const place = belongings.find(uid)?.place;
    if (!place) return;
    if (!belongings.isCarried(place)) settle(belongings.take(uid));
    else if (storage) settle(belongings.send(uid, [belongings.store(storage)]));
    else if (belongings.pack) settle(belongings.send(uid, [place === 'pack' ? belongings.pockets : belongings.pack]));
  }

  /** Steps aside while the player eats, then comes back. */
  async function consume(uid: number): Promise<void> {
    if (element.inert) return;
    say('');
    const refusal = belongings.mealRefusal(uid);
    if (refusal) return say(en.refusals[refusal]);
    element.classList.add('aside');
    element.inert = true;
    const late = await eat(uid);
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

  function putDown(uid: number): void { say(''); drop(uid); }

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
        panels.querySelector(`[data-uid="${stack.uid}"]`)?.classList.add('lifted');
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
      if (target) settle(belongings.place(uid, target.place, target.spot));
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
    const grid = document.elementFromPoint(x, y)?.closest<HTMLElement>('.grid') ?? null;
    const cell = cellOf(grid ?? panels.querySelector<HTMLElement>('.grid')!);
    ghost.style.setProperty('--cell', `${cell}px`);
    ghost.style.setProperty('--w', String(w));
    ghost.style.setProperty('--h', String(h));
    ghost.style.transform = `translate(${x - (w * cell) / 2}px, ${y - (h * cell) / 2}px)`;
    drag.target = null;
    panels.querySelector('.aim')?.remove();
    ghost.classList.toggle('outside', !document.elementFromPoint(x, y)?.closest('.bag'));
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
    const mark = el('div', { className: `aim${fits ? '' : ' refused'}` });
    for (const [name, value] of Object.entries({ x: spot.x, y: spot.y - row, w, h })) mark.style.setProperty(`--${name}`, String(value));
    grid.append(mark);
    // Letting go on a refused place explains why and leaves the item where it was.
    drag.target = { place: store.id, spot };
  }

  function stopDrag(): void {
    drag?.ghost.remove();
    drag = null;
    element.classList.remove('dragging');
    panels.querySelector('.aim')?.remove();
    panels.querySelector('.lifted')?.classList.remove('lifted');
  }

  // ---------------------------------------------------------------- keys

  function key(event: KeyboardEvent): void {
    if (element.inert) return;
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
    const all = [...element.querySelectorAll<HTMLElement>('button')];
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

  addEventListener('keydown', key);
  const unlisten = belongings.listen(() => { if (!drag) { draw(); status.textContent = message; } });
  draw();
  return {
    element, needs, focus: panels.querySelector<HTMLElement>('.tile') ?? close, onEscape: onClose,
    dispose() { clearTimeout(hover); stopDrag(); removeEventListener('keydown', key); unlisten(); },
  };
}
