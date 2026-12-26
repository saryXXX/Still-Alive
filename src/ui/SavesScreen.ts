import type { DifficultyProfile } from '../balance/difficulty';
import { en } from '../i18n/en';
import type { Cause } from '../player/Needs';
import type { Entry } from '../save/SaveBook';
import { el, type Screen } from './dom';
import { icon, LEVEL_ICONS } from './icons';

const pad = (n: number) => String(n).padStart(2, '0');
const when = (at: number) => (at ? new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export function describe({ summary }: Entry): string {
  if (!summary) return en.saves.unreadable;
  const { day, minute, level, survivor } = summary;
  return `${en.day} ${day}, ${pad(Math.floor(minute / 60))}:${pad(minute % 60)}. ${en.levels[level]?.name ?? ''}${survivor > 1 ? `, ${en.saves.survivor(survivor)}` : ''}`;
}

/** Rows of saves with load and delete. Deleting asks once more on the same button. */
export function saveList(entries: Entry[], onLoad: (entry: Entry) => void, onDelete: ((entry: Entry) => Promise<void>) | null): HTMLElement {
  const list = el('ul', { className: 'saves' });
  for (const entry of entries) {
    const load = el('button', { type: 'button', className: 'button', onclick: () => onLoad(entry) }, icon('play'), en.saves.load);
    load.ariaLabel = `${en.saves.load}: ${describe(entry)}`;
    const level = entry.summary?.level;
    const row = el('li', {}, icon((level && LEVEL_ICONS[level]) ?? 'disk'),
      el('div', {}, el('p', {}, describe(entry)), el('p', { className: 'saves-note' }, [en.saves.slots[entry.slot] ?? '', when(entry.savedAt)].filter(Boolean).join(', '))),
      load);
    if (onDelete) {
      let sure = false;
      const say = el('span', {}, en.saves.remove);
      const remove = el('button', { type: 'button', className: 'button quiet' }, icon('trash'), say);
      remove.addEventListener('click', () => {
        if (!sure) { sure = true; say.textContent = en.saves.sure; return; }
        remove.disabled = true;
        onDelete(entry).then(() => {
          const next = (row.nextElementSibling ?? row.previousElementSibling)?.querySelector('button');
          row.remove();
          next?.focus();
        }, () => { remove.disabled = false; sure = false; say.textContent = en.saves.notRemoved; });
      });
      remove.addEventListener('blur', () => { if (!remove.disabled) { sure = false; say.textContent = en.saves.remove; } });
      row.append(remove);
    }
    list.append(row);
  }
  return list;
}

export function loadScreen(entries: Entry[], onLoad: (entry: Entry) => void, onDelete: (entry: Entry) => Promise<void>, onBack: () => void): Screen {
  const back = el('button', { type: 'button', className: 'button', onclick: onBack }, icon('back'), en.back);
  const list = saveList(entries, onLoad, onDelete);
  return {
    element: el('main', { className: 'screen load-screen' }, el('h1', {}, en.saves.title), el('div', { className: 'panel' }, el('p', { className: 'rule' }, en.saves.where), list), el('div', { className: 'actions' }, back)),
    focus: list.querySelector('button') ?? back, onEscape: onBack,
  };
}

/** A save that cannot be used. The game stays usable. */
export function brokenSaveScreen(reason: 'damaged' | 'newer', detail: string, onBack: () => void): Screen {
  const back = el('button', { type: 'button', className: 'button primary', onclick: onBack }, icon('back'), en.back);
  return {
    element: el('main', { className: 'screen failed-screen', role: 'alert' }, el('h1', {}, en.saves.broken[reason].title), el('p', {}, en.saves.broken[reason].text), el('p', { className: 'detail' }, detail), back),
    focus: back, onEscape: onBack,
  };
}

interface DeathOptions {
  cause: Cause;
  days: number;
  hours: number;
  rule: DifficultyProfile['values']['death'];
  /** False when the rule could not be written to the save. */
  settled: Promise<boolean>;
  /** Saves that may be loaded, for the rule that allows it. */
  entries: Promise<Entry[]>;
  onLoad: (entry: Entry) => void;
  onSleep: () => void;
  onSuccessor: () => void;
  onAgain: () => void;
  onQuit: () => void;
}

export function deathScreen({ cause, days, hours, rule, settled, entries, onLoad, onSleep, onSuccessor, onAgain, onQuit }: DeathOptions): Screen {
  const { title, causes, lasted, rules, actions } = en.died;
  const next = { reload: null, lastSleep: onSleep, newSurvivor: onSuccessor, permadeath: onAgain }[rule];
  const main = next && el('button', { type: 'button', className: 'button primary', onclick: next }, icon('play'), actions[rule as Exclude<typeof rule, 'reload'>]);
  const quit = el('button', { type: 'button', className: 'button', onclick: onQuit }, icon('door'), en.quit);
  const status = el('p', { className: 'rule', role: 'status' });
  const saves = el('div', {});
  if (main) {
    // Leaving before the rule is written would leave the wrong save behind.
    main.disabled = quit.disabled = true;
    void settled.then((ok) => {
      main.disabled = quit.disabled = false;
      if (!ok) status.textContent = en.saves.failed;
      if (main.isConnected) main.focus({ preventScroll: true });
    });
  } else {
    entries.then((list) => {
      saves.append(saveList(list, onLoad, null));
      saves.querySelector('button')?.focus({ preventScroll: true });
    }, () => { status.textContent = en.saves.unavailable; });
  }
  return {
    element: el('main', { className: 'screen death-screen' }, el('h1', {}, title), el('p', {}, causes[cause]), el('p', {}, lasted(days, hours)),
      el('p', { className: 'rule' }, rules[rule]), status, saves, el('div', { className: 'actions' }, main, quit)),
    focus: main ?? quit,
  };
}
