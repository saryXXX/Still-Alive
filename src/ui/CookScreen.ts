import { GLASS, COOKING, POTTABLE, recipeOf, type DishId } from '../balance/cooking';
import type { ItemKind } from '../balance/items';
import type { CookEnd, CookLook, Order } from '../core/Kitchen';
import type { Run } from '../core/Run';
import type { WorkEnd } from '../core/Workshop';
import { en } from '../i18n/en';
import type { MealRefusal } from '../inventory/Belongings';
import { dishState, freshness, isHot, portionOf } from '../inventory/Store';
import { el, keycap, type Screen } from './dom';
import { icon as sign } from './icons';

interface Options {
  run: Run;
  icon: (kind: ItemKind) => string;
  /** The hands begin. True when it is done before the player's eyes, and this screen is closed. */
  onCook: (order: Order) => boolean;
  /** The player waits beside the pot for so many minutes. */
  onWait: () => void;
  consume: (uid: number, portions?: number) => Promise<MealRefusal | null>;
  onClose: () => void;
}
export interface CookView extends Screen { /** Every picture while time passes. */ refresh(): void; ended(how: CookEnd | WorkEnd): void; dispose(): void; }

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const PICTURE: Record<DishId, ItemKind> = { water: 'jug', tin: 'beans', soup: 'carrot', porridge: 'oats', tomatoSoup: 'tomatoes', beanStew: 'onion', riceBeans: 'rice', lentilStew: 'lentils', pasta: 'pasta', fried: 'potato', leftovers: 'pot' };
/** What any of these are called together. */
export const nameOf = (any: readonly ItemKind[]): string => (any.length >= POTTABLE.length ? en.cook.foods : any.length > 2 ? en.cook.vegetables : en.cook.any(any.map((kind) => en.items[kind].name)));

/** The dishes that the player knows and what stands on the stove on the left, what it takes on the right. */
export function cookScreen({ run, icon, onCook, onWait, consume, onClose }: Options): CookView {
  const { kitchen, belongings } = run;
  let chosen: DishId | 'stove' = kitchen.dish ? 'stove' : run.cookbook.dishes.find((id) => kitchen.outlook({ id, amount: 1 }).ready) ?? 'water';
  let amount: 1 | 2 = 1, picks: number[] = [], eating = false;

  const list = el('div', { className: 'craft-list' });
  const detail = el('section', { className: 'craft-detail', ariaLive: 'off' });
  const status = el('p', { className: 'bag-status', role: 'status' });
  const clock = el('p', { className: 'craft-clock' });
  const bar = el('div', { className: 'craft-bar', role: 'progressbar', ariaLabel: en.cook.progress, ariaValueMin: '0', ariaValueMax: '100' }, el('i'));
  const acts = el('div', { className: 'craft-act' });
  const close = el('button', { type: 'button', className: 'button', onclick: () => leave() }, en.bag.close, keycap('Tab'));
  const element = el('main', { className: 'screen bag-screen craft-screen cook-screen' },
    el('header', { className: 'bag-head' }, el('h1', {}, sign('meal'), en.cook.title), status, close),
    el('div', { className: 'bag craft' }, list, el('div', { className: 'craft-side' }, detail, el('div', { className: 'craft-work' }, bar, acts))));

  const kind = () => kitchen.heat?.kind ?? 'stove';
  const busy = () => kitchen.waiting || !!kitchen.current;
  const order = (): Order => ({ id: chosen as DishId, amount, picks });
  function leave(): void { kitchen.stop(); onClose(); }
  function choose(id: DishId | 'stove'): void { chosen = id; picks = []; status.textContent = ''; draw(); }

  /** Everything that is still missing, by name. */
  function missing({ takes, water, tools, pot, power }: CookLook, fries: boolean): string[] {
    const { short } = en.cook;
    return [
      ...takes.filter(({ chosen: goes, need }) => goes.length < need).map(({ any }) => nameOf(any)),
      water && water.have < water.need ? short.water : '', ...tools.filter(({ kind: tool }) => !tool).map(({ work }) => short[work]),
      typeof pot === 'object' ? '' : fries ? short.panEmpty : short.potEmpty, power ? '' : short.heat[kind()],
    ].filter(Boolean);
  }
  /** In the list there is room for one reason: the one that holds for every dish first. */
  function reason(look: CookLook, fries: boolean): string {
    const { short } = en.cook, [first] = missing(look, fries);
    return look.ready || !first ? '' : !look.power ? short.off[kind()] : typeof look.pot !== 'object' ? (look.pot === 'none' && fries ? short.noPan : short[look.pot]) : en.cook.lacksOne(first);
  }

  function row(id: DishId | 'stove'): HTMLElement {
    const look = id === 'stove' ? null : kitchen.outlook({ id, amount: 1 }), ready = !!look?.ready, { dish } = kitchen;
    const button = el('button', { type: 'button', className: `craft-row${ready || id === 'stove' ? ' ready' : ''}`, data: { job: id }, ariaPressed: String(id === chosen), disabled: busy() && id !== chosen },
      el('img', { src: icon(id === 'stove' ? kitchen.pot!.kind : PICTURE[id]), alt: '', draggable: false }),
      el('span', {}, id !== 'stove' ? en.cook.dishes[id] : dish ? en.cook.dishes[dish.id] : en.cook.emptyPot),
      el('small', {}, look ? (ready ? en.craft.ready : reason(look, id !== 'stove' && !!recipeOf(id).fries)) : dish ? (dishState(dish) === 'raw' ? '' : en.cook.states[dishState(dish)].split(':')[0]!) : ''));
    button.addEventListener('click', () => choose(id));
    return button;
  }

  function draw(): void {
    if (chosen === 'stove' && !kitchen.dish) chosen = 'water';
    const focused = (document.activeElement as HTMLElement | null)?.dataset.job;
    list.replaceChildren(...(kitchen.dish ? [el('h2', {}, en.cook.onStove[kind()]), row('stove')] : []), el('h2', {}, en.cook.dishesTitle), ...run.cookbook.dishes.map(row), ...(run.cookbook.unknown.length ? [el('p', { className: 'craft-none' }, en.cook.more(run.cookbook.unknown.length))] : []));
    if (focused) list.querySelector<HTMLElement>(`[data-job="${focused}"]`)?.focus({ preventScroll: true });
    if (chosen === 'stove') drawPot(); else drawDish(chosen);
    refresh();
  }

  const button = (label: string, act: () => void, primary = false, disabled = false) => el('button', { type: 'button', className: `button${primary ? ' primary' : ''}`, onclick: act, disabled, data: { act: label } }, label);
  function setActs(...all: (HTMLElement | null)[]): void {
    const again = (document.activeElement as HTMLElement | null)?.dataset.act;
    acts.replaceChildren(...all.filter((one): one is HTMLElement => !!one), clock);
    if (again) acts.querySelector<HTMLElement>(`[data-act="${again}"]`)?.focus({ preventScroll: true });
  }

  /** What is in the pot now, and what can be done with it. */
  function drawPot(): void {
    const { dish, pot, heat, works } = kitchen, on = !!heat && kitchen.burns(heat), fire = heat?.kind === 'fire', state = dishState(dish!), gives = portionOf(dish!), age = freshness(pot!);
    detail.replaceChildren(
      el('header', {}, el('img', { className: 'bag-picture', src: icon(pot!.kind), alt: '', draggable: false }), el('div', {}, el('h2', {}, capital(en.cook.dishes[dish!.id])), el('p', { className: 'cook-state' }))),
      el('ul', { className: 'facts' }, el('li', {}, en.cook.left(dish!.left)),
        el('li', {}, [gives.kcal ? `${Math.round(gives.kcal)} ${en.bag.gives.kcal}` : '', gives.ml ? `${Math.round(gives.ml)} ${en.bag.gives.ml}` : ''].filter(Boolean).join(', ') + ` ${en.bag.gives.per}`),
        age && state !== 'raw' ? el('li', { className: age }, en.bag.freshness[age]) : null),
      el('p', { className: 'craft-time' }, en.cook.takeAway));
    if (kitchen.waiting) return setActs(button(en.cook.stopWait, () => { kitchen.stop(); draw(); }, true));
    const refusal = belongings.mealRefusal(pot!.uid), { there, full } = run.helpings(pot!.uid);
    setActs(
      state !== 'raw' ? button(dish!.id === 'water' ? en.cook.drink : en.cook.eat, () => { void eat(); }, true, eating || refusal !== null) : null,
      state !== 'raw' && full > 1 && refusal === null ? button((dish!.id === 'water' ? (full === there ? en.bag.drinkAll : en.bag.drinkFull) : full === there ? en.bag.eatAll : en.bag.eatFull)(full), () => { void eat(full); }, false, eating) : null,
      state === 'raw' && kitchen.heating ? button(en.cook.wait, () => { kitchen.waiting = true; status.textContent = ''; onWait(); draw(); }, true) : null,
      fire ? (heat.stack && belongings.canFeed(heat.stack.uid) ? button(en.cook.feed, () => { belongings.feed(heat.stack!.uid); run.bus.emit('sound', { name: 'putDown', at: null, gain: 0.6 }); draw(); }) : null) : on ? button(en.cook.off, () => turn(false)) : works ? button(en.cook.on, () => turn(true), state === 'raw') : null,
      state !== 'raw' && dish!.id === 'water' ? button(en.cook.bottle, () => {
        const ml = belongings.bottle(pot!.uid);
        if (ml) { run.bus.emit('sound', { name: 'pour', at: null, gain: 0.6 }); if (!kitchen.dish) kitchen.turn(false); }
        status.textContent = ml ? en.cook.bottled((ml / 1000).toFixed(2)) : en.cook.noBottle;
        draw();
      }) : null,
      state !== 'raw' && state !== 'ruined' && dish!.id !== 'water' ? button(en.cook.box, () => {
        const n = kitchen.boxUp();
        if (n) { run.bus.emit('sound', { name: 'transfer', at: null, gain: 0.7 }); if (!kitchen.dish) kitchen.turn(false); }
        status.textContent = n ? en.cook.boxed(n) : en.cook.noBox;
        draw();
      }) : null,
      state === 'raw' ? null : button(en.cook.empty, () => { const { name } = en.items[pot!.kind]; belongings.pourAway(pot!.uid); kitchen.turn(false); status.textContent = en.cook.poured(name); draw(); }),
    );
  }
  function turn(on: boolean): void { kitchen.turn(on); run.bus.emit('sound', { name: 'click', at: null, gain: 0.8 }); draw(); }
  async function eat(portions = 1): Promise<void> {
    if (eating) return;
    eating = true;
    draw();
    element.classList.add('eating');
    const refusal = await consume(kitchen.pot!.uid, portions);
    element.classList.remove('eating');
    eating = false;
    status.textContent = refusal ? en.refusals[refusal] : '';
    draw();
  }

  function drawDish(id: DishId): void {
    const recipe = recipeOf(id), look = kitchen.outlook(order()), { water, tools, pot, gives } = look, fries = !!recipe.fries, lacking = missing(look, fries);
    const line = (ok: boolean, what: ItemKind | null, text: string, note = '') => el('li', { className: ok ? 'has' : 'lacks' }, what ? el('img', { src: icon(what), alt: '', draggable: false }) : sign('bolt'), el('span', {}, text), el('small', {}, note));
    const litres = (glasses: number) => (glasses * GLASS) / 1000;
    detail.replaceChildren(
      el('header', {}, el('img', { className: 'bag-picture', src: icon(PICTURE[id]), alt: '', draggable: false }), el('div', {}, el('h2', {}, capital(en.cook.dishes[id])), el('p', {}, en.cook.about[id]))),
      el('div', { className: 'cook-needs' }, el('h3', {}, en.cook.needs), el('div', { className: 'cook-amount', role: 'group', ariaLabel: en.cook.amount }, ...([1, 2] as const).map((n) => el('button', { type: 'button', className: 'cook-chip', ariaPressed: String(n === amount), disabled: busy(), data: { job: `amount-${n}` }, onclick: () => { amount = n; picks = []; draw(); refocus(`amount-${n}`); } }, en.cook.amounts[n - 1]!)))),
      el('ul', { className: 'craft-parts' },
        ...look.takes.map(({ any, need, chosen: goes, units }) => line(goes.length >= need, goes[0]?.kind ?? any[0]!, capital(nameOf(any)), en.craft.have(units.length, need))),
        water && line(water.have >= water.need, water.from === 'milk' ? 'milk' : water.from === 'tap' ? 'jug' : 'water', run.utilities.cloudy && water.from === 'tap' ? en.cloudy.tap : water.from === 'bottles' && [...belongings.along].some(({ stacks }) => stacks.some(({ cloudy }) => cloudy)) ? en.cloudy.bottles : en.cook.water[water.from], en.cook.litres(litres(water.need), water.from === 'tap' ? null : litres(water.have))),
        ...tools.filter(({ kind: tool }, i) => !tool || tools.findIndex((one) => one.kind === tool) === i).map(({ work, kind: tool }) => line(!!tool, tool ?? (work === 'blade' ? 'knife' : 'opener'), tool ? capital(en.items[tool].name) : en.cook.tools[work], tool ? en.cook.pots.ready : en.craft.lacking)),
        line(typeof pot === 'object', fries ? 'pan' : 'pot', fries ? en.cook.pan : en.cook.pot, en.cook.pots[typeof pot === 'object' ? 'ready' : pot]),
        look.power ? (look.fuel === null || kind() === 'stove' ? null : line(look.fuel >= look.heat, null, en.cook.power[kind()], en.cook.fuel[kind() as 'camp' | 'fire'](look.fuel, look.heat))) : line(false, null, en.cook.power[kind()], en.cook.powers[kind()])),
      ...look.takes.filter(({ any }) => any.length > 1).map((one) => chips(one)).filter((one) => one !== null),
      el('p', { className: 'craft-time' }, `${capital(en.cook.time(recipe.prepare, look.heat))}. ${capital(en.cook.gives(gives.portions, gives.kcal, gives.ml))}.`));
    setActs(kitchen.current ? button(en.craft.stop, () => { kitchen.stop(); status.textContent = en.cook.stopped; draw(); }, true)
      : button(en.cook.start, () => { status.textContent = ''; if (onCook(order())) return; draw(); }, true, !look.ready),
      kitchen.current ? null : el('p', { className: `cook-verdict ${look.ready ? 'has' : 'lacks'}` }, look.ready ? en.cook.everything : lacking.length ? en.cook.lacks(lacking) : ''));
  }
  function refocus(job: string): void { element.querySelector<HTMLElement>(`[data-job="${job}"]`)?.focus({ preventScroll: true }); }

  /** Every kind there is, and how many of it go in. A click takes one more of it, or leaves it out. */
  function chips({ units, chosen: goes, need, most: limit }: CookLook['takes'][number]): HTMLElement | null {
    const kinds = [...new Set(units.map(({ kind }) => kind))], free = limit > need;
    if (kinds.length < (free ? 1 : 2)) return null;
    const count = (all: typeof units, kind: ItemKind) => all.filter((unit) => unit.kind === kind).length;
    const change = (kind: ItemKind): void => {
      const now = count(goes, kind), full = now >= Math.min(limit, count(units, kind)) || (free && goes.length >= limit);
      const most = kinds.filter((one) => one !== kind).sort((a, b) => count(goes, b) - count(goes, a))[0];
      let next = [...goes];
      if (full) { next = goes.filter((unit) => unit.kind !== kind); next.push(...without(units.filter((unit) => unit.kind !== kind), goes).slice(0, Math.max(0, need - next.length))); }
      else {
        if (next.length >= limit && most) next.splice(next.map((unit) => unit.kind).lastIndexOf(most), 1);
        next.push(units.filter((unit) => unit.kind === kind)[now]!);
      }
      picks = next.slice(0, limit).map(({ uid }) => uid);
      draw();
      refocus(`chip-${kind}`);
    };
    return el('div', { className: 'cook-choice' }, el('p', {}, free ? en.cook.chooseMany(goes.length, need, limit) : en.cook.choose), el('div', {}, ...kinds.map((kind) => {
      const n = count(goes, kind);
      return el('button', { type: 'button', className: 'cook-chip', ariaPressed: String(n > 0), disabled: busy(), data: { job: `chip-${kind}` }, onclick: () => change(kind) }, el('img', { src: icon(kind), alt: '', draggable: false }), capital(en.items[kind].name), el('small', {}, en.cook.chip(n, count(units, kind))));
    })));
  }
  /** What is left of these when those are taken away, one by one. */
  function without<T extends { uid: number }>(all: readonly T[], taken: readonly T[]): T[] {
    const rest = [...all];
    for (const { uid } of taken) { const i = rest.findIndex((one) => one.uid === uid); if (i >= 0) rest.splice(i, 1); }
    return rest;
  }

  let shown = '';
  function refresh(): void {
    const { dish, current, heating, heat, works } = kitchen, words = en.cook.heat[kind()], state = dish && dishState(dish);
    const share = current ? Math.min(1, kitchen.spent / recipeOf(current.id).prepare) : chosen === 'stove' && dish ? Math.min(1, dish.heated / dish.needs) : 0;
    bar.style.setProperty('--done', String(share));
    bar.ariaValueNow = String(Math.round(share * 100));
    bar.hidden = !current && chosen !== 'stove';
    clock.textContent = `${en.day} ${run.clock.day}, ${run.clock.label}`;
    element.classList.toggle('working', busy());
    const line = detail.querySelector('.cook-state');
    if (line && dish) line.textContent = [
      `${dish.id === 'water' && state === 'raw' ? en.cook.notBoiling : dish.id === 'water' && state === 'burnt' ? en.cook.boiledAway : en.cook.states[state!]}${state === 'done' || state === 'burnt' ? `, ${isHot(dish) ? en.cook.hot : en.cook.cold}` : ''}.`,
      state === 'raw' && heating ? `${capital(en.cook.toGo(Math.max(1, Math.ceil(kitchen.untilDone ?? 1))))}.` : state === 'done' && heating && dish.id !== 'water' ? `${en.cook.burnsIn(Math.max(1, Math.ceil(dish.needs + COOKING.burns - dish.heated)))}.` : '',
      `${heating ? words.on : works ? words.off : words.dead}.`,
      heat?.stack && heat.kind !== 'stove' && heat.stack.left ? `${en.cook.lasts[heat.kind](heat.stack.left)}.` : '',
    ].filter(Boolean).join(' ');
    // Done or burnt while the player looks on: other things can be done with it now.
    const key = `${state}${heating}${works}`;
    if (shown && shown !== key && chosen === 'stove') { shown = key; draw(); }
    shown = key;
  }

  const key = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key], rows = [...list.querySelectorAll<HTMLButtonElement>('.craft-row:not(:disabled)')];
    if (!step || !rows.length) return;
    event.preventDefault();
    const next = rows[(rows.indexOf(document.activeElement as HTMLButtonElement) + step + rows.length) % rows.length]!;
    next.focus(); next.click();
  };
  addEventListener('keydown', key);
  draw();
  const unlisten = belongings.listen(() => { if (!eating) draw(); });
  return {
    element, focus: acts.querySelector<HTMLElement>('.button:not(:disabled)') ?? list.querySelector<HTMLElement>('.craft-row') ?? close, refresh,
    onEscape: () => { if (busy()) { kitchen.stop(); draw(); } else leave(); },
    ended(how) {
      if (kitchen.dish) chosen = 'stove';
      const { dish } = kitchen;
      status.textContent = how === 'missing' ? en.cook.missing : how === 'needs' ? en.cook.body : dish && dishState(dish) === 'raw' ? (kitchen.heating ? en.cook.began : en.cook.noPower) : '';
      draw();
      acts.querySelector<HTMLElement>('.button:not(:disabled)')?.focus({ preventScroll: true });
    },
    dispose() { kitchen.stop(); removeEventListener('keydown', key); unlisten(); },
  };
}
