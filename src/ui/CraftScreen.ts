import { RECIPES, RECIPE_IDS, type RecipeId } from '../balance/crafting';
import { ITEMS, type ItemKind } from '../balance/items';
import type { Run } from '../core/Run';
import { keyOf, type Job, type WorkEnd } from '../core/Workshop';
import { en } from '../i18n/en';
import { el, keycap, type Screen } from './dom';
import { icon as sign } from './icons';

interface Options {
  run: Run;
  icon: (kind: ItemKind) => string;
  /** Begins the chosen work. Time runs faster until it is finished or put aside. */
  onStart: () => void;
  /** The player wants to choose where the new workbench stands. */
  /** Work that is done before the player's eyes. True when it has taken over, and this screen is closed. */
  onPerform: (id: RecipeId) => boolean;
  onPlace: (id: RecipeId) => void;
  onBook: () => void;
  /** Work that begins at once, because its place has just been chosen. */
  first?: Job;
  onClose: () => void;
}
export interface CraftView extends Screen { /** Every picture while the hands are busy. */ refresh(): void; ended(how: WorkEnd): void; dispose(): void; }

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** What can be made and repaired on the left, and what it takes on the right. */
export function craftScreen({ run, icon, onStart, onPlace, onPerform, onBook, first, onClose }: Options): CraftView {
  const { workshop, belongings } = run;
  const jobs = (): Job[] => [...RECIPE_IDS.map((id) => ({ id })), ...workshop.worn.map(({ uid }) => ({ repair: uid }))];
  const kindOf = (job: Job): ItemKind => ('id' in job ? RECIPES[job.id].makes : belongings.find(job.repair)!.stack.kind);
  /** Long things lie across their picture, or nobody would recognise them. */
  const picture = (kind: ItemKind) => el('img', { src: icon(kind), alt: '', draggable: false, className: ITEMS[kind].size[1] > ITEMS[kind].size[0] * 1.5 ? 'long' : '' });
  const ready = (job: Job) => { const look = workshop.outlook(job); return !!look && (look.ready || look.placeable); };
  let chosen: Job = first ?? jobs().find((job) => (workshop.outlook(job)?.spent ?? 0) > 0) ?? jobs().find(ready) ?? jobs()[0]!;

  const list = el('div', { className: 'craft-list' });
  const detail = el('section', { className: 'craft-detail', ariaLive: 'off' });
  const status = el('p', { className: 'bag-status', role: 'status' });
  const clock = el('p', { className: 'craft-clock' });
  const bar = el('div', { className: 'craft-bar', role: 'progressbar', ariaLabel: en.craft.progress, ariaValueMin: '0', ariaValueMax: '100' }, el('i'));
  const act = el('button', { type: 'button', className: 'button primary', onclick: () => toggle() });
  const close = el('button', { type: 'button', className: 'button', onclick: () => leave() }, en.bag.close, keycap('B'));
  const element = el('main', { className: 'screen bag-screen craft-screen' },
    el('header', { className: 'bag-head' }, el('h1', {}, sign('gears'), en.craft.title), status, el('div', { className: 'take-both' }, el('button', { type: 'button', className: 'button', onclick: () => { workshop.stop(); onBook(); } }, sign('book'), en.book.tab), close)),
    el('div', { className: 'bag craft' }, list, el('div', { className: 'craft-side' }, detail, el('div', { className: 'craft-work' }, bar, el('div', { className: 'craft-act' }, act, clock)))));

  function toggle(): void {
    if (workshop.current) { workshop.stop(); status.textContent = en.craft.stopped; draw(); return; }
    if ('id' in chosen && workshop.outlook(chosen)?.placeable) return onPlace(chosen.id);
    if ('id' in chosen && workshop.outlook(chosen)?.ready && onPerform(chosen.id)) return;
    if (!workshop.begin(chosen)) return draw();
    status.textContent = '';
    onStart();
    draw();
  }
  function leave(): void { workshop.stop(); onClose(); }

  function row(job: Job): HTMLElement {
    const look = workshop.outlook(job)!, key = keyOf(job), kind = kindOf(job), share = look.spent / look.minutes;
    const button = el('button', { type: 'button', className: `craft-row${ready(job) ? ' ready' : ''}`, data: { job: key }, ariaPressed: String(key === keyOf(chosen)), disabled: !!workshop.current && key !== keyOf(chosen) },
      picture(kind), el('span', {}, workshop.nameOf(job)),
      el('small', {}, share ? en.craft.begun(Math.floor(share * 100)) : ready(job) ? en.craft.ready : ''));
    button.addEventListener('click', () => { chosen = job; status.textContent = ''; draw(); });
    return button;
  }

  function draw(): void {
    const all = jobs(), focused = (document.activeElement as HTMLElement | null)?.dataset.job;
    if (!all.some((job) => keyOf(job) === keyOf(chosen))) chosen = all[0]!;
    const make = all.filter((job) => 'id' in job), repair = all.filter((job) => 'repair' in job), top = list.scrollTop;
    list.replaceChildren(el('h2', {}, en.craft.make), ...make.map(row), el('h2', {}, en.craft.mend), ...(repair.length ? repair.map(row) : [el('p', { className: 'craft-none' }, en.craft.noneWorn)]));
    list.scrollTop = top;
    if (focused) list.querySelector<HTMLElement>(`[data-job="${focused}"]`)?.focus({ preventScroll: true });
    drawDetail();
  }

  function drawDetail(): void {
    const look = workshop.outlook(chosen)!, kind = kindOf(chosen), stack = 'repair' in chosen ? belongings.find(chosen.repair)!.stack : null, count = 'id' in chosen ? RECIPES[chosen.id].count : 1;
    const line = (ok: boolean, what: ItemKind | null, text: string, note = '') => el('li', { className: ok ? 'has' : 'lacks' }, what ? picture(what) : sign('gears'), el('span', {}, text), el('small', {}, note));
    detail.replaceChildren(
      el('header', {}, el('img', { className: 'bag-picture', src: icon(kind), alt: '', draggable: false }), el('div', {}, el('h2', {}, capital(workshop.nameOf(chosen))),
        el('p', {}, stack ? en.bag.lasts(stack.left!, ITEMS[kind].portions!) : count > 1 ? en.craft.gives(count, en.items[kind].name) : en.items[kind].about))),
      el('h3', {}, en.craft.needs),
      el('ul', { className: 'craft-parts' },
        ...look.parts.map(({ kind: part, need, have }) => line(have >= need, part, capital(en.craft.parts[part] ?? en.items[part].name), en.craft.have(have, need))),
        ...look.tools.map(({ work, kind: tool }) => line(!!tool, tool, tool ? capital(en.items[tool].name) : en.craft.tools[work], tool ? en.craft.tool : en.craft.lacking)),
        look.bench === null ? null : line(look.bench, null, en.craft.bench, look.bench ? en.craft.here : en.craft.benchWhere),
        look.floor === null ? null : line(look.floor === 'free' || look.floor === 'choose', null, 'id' in chosen && chosen.id === 'fire' ? en.craft.ground : en.craft.floor, en.craft.floors[look.floor])),
      el('p', { className: 'craft-time' }, en.craft.time(look.minutes), look.spent ? `, ${en.craft.leftOver(Math.ceil(look.minutes - look.spent))}` : ''));
    act.disabled = !workshop.current && !ready(chosen);
    act.replaceChildren(sign(workshop.current ? 'back' : 'gears'), workshop.current ? en.craft.stop : look.placeable ? en.craft.place : look.spent ? en.craft.goOn : 'repair' in chosen ? en.craft.startRepair : en.craft.start);
    refresh();
  }

  function refresh(): void {
    const look = workshop.outlook(chosen), share = look ? Math.min(1, look.spent / look.minutes) : 0;
    bar.style.setProperty('--done', String(share));
    bar.ariaValueNow = String(Math.round(share * 100));
    clock.textContent = `${en.day} ${run.clock.day}, ${run.clock.label}`;
    element.classList.toggle('working', !!workshop.current);
  }

  const key = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key], rows = [...list.querySelectorAll<HTMLButtonElement>('.craft-row:not(:disabled)')];
    if (!step || !rows.length) return;
    event.preventDefault();
    const now = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next = rows[(now + step + rows.length) % rows.length]!;
    next.focus(); next.click(); list.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  };
  addEventListener('keydown', key);
  draw();
  const unlisten = belongings.listen(() => draw());
  if (first) toggle();
  return {
    element, focus: act.disabled ? list.querySelector<HTMLElement>('.craft-row') ?? close : act, refresh,
    onEscape: () => { if (workshop.current) toggle(); else leave(); },
    ended(how) {
      status.textContent = how === 'done' ? en.craft.done : how === 'missing' ? en.craft.missing : en.craft.body;
      draw();
      act.focus({ preventScroll: true });
    },
    dispose() { workshop.stop(); workshop.plan = null; removeEventListener('keydown', key); unlisten(); },
  };
}
