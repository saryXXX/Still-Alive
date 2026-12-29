import { GLASS, recipeOf, type DishId } from '../balance/cooking';
import type { ItemKind } from '../balance/items';
import type { Run } from '../core/Run';
import { en } from '../i18n/en';
import { PICTURE, nameOf } from './CookScreen';
import { el, keycap, type Screen } from './dom';
import { icon as sign } from './icons';

interface Options { run: Run; icon: (kind: ItemKind) => string; onCraft: () => void; onClose: () => void; }

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Every dish that the player knows: what it takes, what of that is there, and what it gives. */
export function bookScreen({ run, icon, onCraft, onClose }: Options): Screen & { dispose(): void } {
  const { kitchen, cookbook } = run, { book, cook } = en;
  let chosen: DishId = cookbook.dishes[0]!;
  const list = el('div', { className: 'craft-list' }), detail = el('section', { className: 'craft-detail', ariaLive: 'off' });
  const close = el('button', { type: 'button', className: 'button', onclick: onClose }, en.bag.close, keycap('B'));
  const element = el('main', { className: 'screen bag-screen craft-screen cook-screen book-screen' },
    el('header', { className: 'bag-head' }, el('h1', {}, sign('book'), book.tab), el('div', { className: 'take-both' }, el('button', { type: 'button', className: 'button', onclick: onCraft }, sign('gears'), en.craft.title), close)),
    el('div', { className: 'bag craft' }, list, el('div', { className: 'craft-side' }, detail)));

  /** What is missing of the food. A stove, a pot and water are looked for where it is cooked. */
  function lacks(id: DishId): string[] { return kitchen.outlook({ id, amount: 1 }).takes.filter(({ chosen: goes, need }) => goes.length < need).map(({ any }) => nameOf(any)); }

  function row(id: DishId): HTMLElement {
    const [first] = lacks(id), button = el('button', { type: 'button', className: `craft-row${first ? '' : ' ready'}`, data: { job: id }, ariaPressed: String(id === chosen), onclick: () => { chosen = id; draw(); } },
      el('img', { src: icon(PICTURE[id]), alt: '', draggable: false }), el('span', {}, cook.dishes[id]), el('small', {}, first ? book.lack(first) : ''));
    return button;
  }

  function draw(): void {
    const focused = (document.activeElement as HTMLElement | null)?.dataset.job, { length: hidden } = cookbook.unknown, top = list.scrollTop;
    list.replaceChildren(el('h2', {}, book.known), ...cookbook.dishes.map(row), el('h2', {}, book.unknown), el('p', { className: 'craft-none' }, hidden ? `${book.hidden(hidden)} ${book.hint}` : book.none));
    list.scrollTop = top;
    if (focused) list.querySelector<HTMLElement>(`[data-job="${focused}"]`)?.focus({ preventScroll: true });
    const recipe = recipeOf(chosen), { takes, water, gives } = kitchen.outlook({ id: chosen, amount: 1 }), works = recipe.tools ?? [];
    const line = (ok: boolean | null, what: ItemKind, text: string, note = '') => el('li', { className: ok === null ? '' : ok ? 'has' : 'lacks' }, el('img', { src: icon(what), alt: '', draggable: false }), el('span', {}, text), el('small', {}, note));
    detail.replaceChildren(
      el('header', {}, el('img', { className: 'bag-picture', src: icon(PICTURE[chosen]), alt: '', draggable: false }), el('div', {}, el('h2', {}, capital(cook.dishes[chosen])), el('p', {}, cook.about[chosen]))),
      el('h3', {}, book.withYou),
      el('ul', { className: 'craft-parts' },
        ...takes.map(({ any, need, chosen: goes, units }) => line(goes.length >= need, goes[0]?.kind ?? any[0]!, capital(nameOf(any)), en.craft.have(units.length, need))),
        water && line(null, recipe.milk ? 'milk' : 'jug', capital(recipe.milk ? book.milk : book.water), `${((water.need * GLASS) / 1000).toFixed(2)} l`),
        ...works.map((work) => line(null, work === 'blade' ? 'knife' : 'opener', cook.tools[work])),
        line(null, recipe.fries ? 'pan' : 'pot', recipe.fries ? cook.pan : cook.pot)),
      el('p', { className: 'craft-time' }, `${capital(cook.time(recipe.prepare, recipe.heat[0]))}. ${capital(cook.gives(gives.portions, gives.kcal, gives.ml))}.`),
      el('p', { className: 'craft-time' }, book.about));
  }

  const key = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key], rows = [...list.querySelectorAll<HTMLButtonElement>('.craft-row')];
    if (!step) return;
    event.preventDefault();
    const next = rows[(rows.indexOf(document.activeElement as HTMLButtonElement) + step + rows.length) % rows.length]!;
    next.focus(); next.click();
  };
  addEventListener('keydown', key);
  draw();
  return { element, focus: list.querySelector<HTMLElement>('.craft-row') ?? close, onEscape: onClose, dispose() { removeEventListener('keydown', key); } };
}
